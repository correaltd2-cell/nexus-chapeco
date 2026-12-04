/* Respostas rápidas: criar, mudar e apagar (04/12/2026). A lista mora em
   config/respostas_rapidas, que pelo banco só a gestão escreve; por isso quem é da
   equipe (recepção e coordenação também) passa por aqui. As regras moram em
   src/lib/dominio/respostas.ts. */
import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { adminBd, quemChamou } from '@/lib/firebase/admin';
import {
  ID_DAS_RESPOSTAS, comResposta, leRespostas, podeCuidarDasRespostas, problemaDaResposta, semResposta,
  type RespostaRapida,
} from '@/lib/dominio/respostas';
import { descreveErro, falhou } from '@/lib/saude';
import type { Papel } from '@/lib/dominio/tipos';

export const dynamic = 'force-dynamic';

const erro = (texto: string, status = 400) => NextResponse.json({ ok: false, erro: texto }, { status });

export async function POST(req: Request) {
  const quem = await quemChamou(req);
  if (!quem) return erro('Faça login de novo.', 401);
  if (!podeCuidarDasRespostas(quem.papel as Papel)) return erro('Seu acesso não mexe nas respostas rápidas.', 403);

  const corpo = (await req.json().catch(() => ({}))) as { acao?: string; id?: string; atalho?: string; texto?: string };
  const ref = adminBd().doc(`config/${ID_DAS_RESPOSTAS}`);
  try {
    const resultado = await adminBd().runTransaction(async (t) => {
      const snap = await t.get(ref);
      const lista = leRespostas(snap.exists ? (snap.data() as { itens?: unknown }) : null);
      let nova: RespostaRapida[];
      if (corpo.acao === 'apagar') {
        if (!corpo.id || !lista.some((r) => r.id === corpo.id)) return { erro: 'Essa resposta já não existe.' };
        nova = semResposta(lista, corpo.id);
      } else if (corpo.acao === 'salvar') {
        const pedido = { id: corpo.id || undefined, atalho: String(corpo.atalho || ''), texto: String(corpo.texto || '') };
        if (pedido.id && !lista.some((r) => r.id === pedido.id)) return { erro: 'Essa resposta foi apagada por outra pessoa.' };
        const problema = problemaDaResposta(pedido, lista);
        if (problema) return { erro: problema };
        nova = comResposta(lista, pedido, quem.nome || 'Equipe', new Date().toISOString(), randomUUID().slice(0, 12));
      } else {
        return { erro: 'Não entendi o que fazer.' };
      }
      t.set(ref, { itens: nova, atualizadoPor: quem.nome || 'Equipe', atualizadoEm: new Date().toISOString() });
      return { erro: '' };
    });
    if (resultado.erro) return erro(resultado.erro);
    return NextResponse.json({ ok: true });
  } catch (e) {
    await falhou('colecao', `respostas rápidas: ${descreveErro(e)}`);
    return erro('Não consegui salvar agora. Tente de novo.', 500);
  }
}
