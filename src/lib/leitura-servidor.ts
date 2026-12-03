/* A IA em modo leitura, no servidor (regras em dominio/leitura.ts). O relógio
   /api/cron/leitura chama de 5 em 5 minutos: pega as conversas paradas que mudaram
   desde a última leitura, manda cada uma para a IA e grava a análise na conversa.
   O assunto vira etiqueta (só acrescenta, nunca tira a que gente pôs à mão).
   Nada aqui fala com o contato. */
import 'server-only';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import type { Conversa, Mensagem } from '@/lib/dominio/tipos';
import {
  DIAS_PARA_TRAS, analiseSemContato, analiseValida, etiquetaDaAnalise, filaDeLeitura, promptDaLeitura, transcricao,
  type AnaliseDaConversa,
} from '@/lib/dominio/leitura';
import { comReserva } from '@/lib/firebase/indice';
import { iaLigada, leConversa } from '@/lib/ia/claude';

type ParaLer = Pick<Conversa, 'id' | 'ultimaEm' | 'estado' | 'nome' | 'setor' | 'etiquetas'> & { analise?: Partial<AnaliseDaConversa> | null };

async function mensagensDe(bd: Firestore, conversaId: string, desde: string): Promise<Mensagem[]> {
  return comReserva('mensagens da leitura',
    async () => (await bd.collection('mensagens').where('conversaId', '==', conversaId)
      .where('criadaEm', '>=', desde).orderBy('criadaEm').get()).docs.map((d) => d.data() as Mensagem),
    async () => (await bd.collection('mensagens').where('conversaId', '==', conversaId).get())
      .docs.map((d) => d.data() as Mensagem).filter((m) => (m.criadaEm || '') >= desde));
}

/** Uma rodada: devolve quantas leu e se a IA parou no meio. */
export async function rodaLeitura(bd: Firestore, agora = new Date()) {
  if (!iaLigada()) return { lidas: 0, desligada: true };
  const piso = new Date(agora.getTime() - DIAS_PARA_TRAS * 86_400_000).toISOString();
  const snap = await bd.collection('conversas').where('ultimaEm', '>=', piso)
    .select('ultimaEm', 'estado', 'nome', 'setor', 'etiquetas', 'analise.ate').get();
  const todas = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ParaLer, 'id'>) }));
  const fila = filaDeLeitura(todas, agora);
  let lidas = 0;
  /* de 3 em 3, para a rodada caber no tempo da Vercel sem martelar a IA */
  for (let i = 0; i < fila.length; i += 3) {
    const lote = fila.slice(i, i + 3);
    const feitas = await Promise.all(lote.map((c) => leUma(bd, c, agora)));
    lidas += feitas.filter((f) => f === 'lida').length;
    if (feitas.includes('ia_parou')) return { lidas, fila: fila.length, iaParou: true };
  }
  return { lidas, fila: fila.length };
}

async function leUma(bd: Firestore, c: ParaLer, agora: Date): Promise<'lida' | 'ia_parou'> {
  /* a última semana basta para o atendimento de agora; a transcrição corta no fim */
  const desde = new Date(Date.parse(c.ultimaEm) - 7 * 86_400_000).toISOString();
  const mensagens = await mensagensDe(bd, c.id, desde);
  const ate = mensagens.reduce((m, x) => (x.criadaEm > m ? x.criadaEm : m), c.ultimaEm);
  const em = agora.toISOString();
  const ref = bd.collection('conversas').doc(c.id);
  if (!mensagens.some((m) => m.autor === 'cliente')) {
    await ref.update({ analise: analiseSemContato(ate, em) });
    return 'lida';
  }
  const r = await leConversa(promptDaLeitura(c, transcricao(mensagens)));
  if (!r) return 'ia_parou';
  const analise = analiseValida(r, ate, em);
  if (!analise) return 'ia_parou';
  const etiqueta = etiquetaDaAnalise(analise);
  await ref.update(etiqueta
    ? { analise, etiquetas: FieldValue.arrayUnion(etiqueta) }
    : { analise });
  return 'lida';
}
