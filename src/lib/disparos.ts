/* O envio dos Disparos (03/12/2026). As regras (quem recebe, para que número, o
   andamento) moram em src/lib/dominio/disparos.ts; aqui fica o que fala com o banco, o
   Storage e a Meta.
   Como anda: `criaDisparo` confere o modelo, monta a lista de quem recebe, sobe o PDF na
   Meta uma vez só e grava o disparo com cada envio "pendente". Depois `mandaLote` manda
   de LOTE_DO_DISPARO em LOTE_DO_DISPARO, segurando uma trava para a tela e o relógio
   (/api/cron/agendadas) não mandarem o mesmo envio duas vezes. A tela chama lote atrás
   de lote enquanto está aberta; se fecharem a aba, o relógio termina.
   Cada envio que sai entra na conversa do contato (ou numa conversa nova, encerrada, na
   Recepção), com o PDF, para a equipe ver o que foi quando o aluno responder. */
import 'server-only';
import type { Firestore } from 'firebase-admin/firestore';
import { adminArquivos } from '@/lib/firebase/admin';
import { mandaTemplate, sobeMidia, temConfig } from '@/lib/whatsapp/cloud';
import { leModelo } from '@/lib/whatsapp/modelos';
import { IDIOMA, idDoModelo, limpaValor, modeloDaBiblioteca, preenche, NOME_DO_ESTADO } from '@/lib/dominio/modelos';
import { variantesDoTelefone } from '@/lib/dominio/contato';
import {
  LOTE_DO_DISPARO, MODELO_DO_MATERIAL, TRAVA_DO_LOTE_MS, destinatariosDoDisparo, estadoDepoisDoLote, leLista,
  podeComecarLote, primeiroNome, problemaDoArquivo, proximosDoLote, resumoDoDisparo,
  type AlunoDoDisparo, type Disparo, type EnvioDoDisparo,
} from '@/lib/dominio/disparos';
import { descreveErro, falhou } from '@/lib/saude';

type Quem = { uid: string; nome: string };
type Resultado<T> = ({ ok: true } & T) | { ok: false; erro: string };

/** O texto do modelo como o aluno lê, para gravar na conversa. */
function textoDoMaterial(nome: string, assunto: string) {
  const m = modeloDaBiblioteca(MODELO_DO_MATERIAL);
  return m ? preenche(m.corpo, [primeiroNome(nome), assunto], m.campos) : `Material de ${assunto}`;
}

/** O telefone da conversa ligada a cada aluno: vale quando o cadastro não tem número. */
async function fonesDasConversas(bd: Firestore) {
  const snap = await bd.collection('conversas').where('alunoId', '!=', null).select('alunoId', 'waId').get();
  const fones: Record<string, string> = {};
  for (const d of snap.docs) {
    const { alunoId, waId } = d.data() as { alunoId?: string; waId?: string };
    if (alunoId && waId && !fones[alunoId]) fones[alunoId] = waId;
  }
  return fones;
}

export async function criaDisparo(bd: Firestore, p: {
  listaIds: string[];
  assunto: string;
  arquivo: { caminho: string; nome: string };
  quem: Quem;
}): Promise<Resultado<{ id: string; total: number; fora: number }>> {
  if (!temConfig()) return { ok: false, erro: 'O WhatsApp ainda não está conectado.' };

  const modelo = await leModelo(bd, idDoModelo(MODELO_DO_MATERIAL));
  if (!modelo || modelo.estado !== 'aprovado') {
    const como = modelo ? NOME_DO_ESTADO[modelo.estado].toLowerCase() : 'ainda não foi criado na Meta';
    return {
      ok: false,
      erro: `O modelo "Material da semana (PDF)" está ${como}. O disparo só sai com ele aprovado; confira em Configurações, Modelos de mensagem.`,
    };
  }

  const assunto = limpaValor(p.assunto).slice(0, 60);
  if (!assunto) return { ok: false, erro: 'Escreva do que é o material, por exemplo conversation.' };
  const ids = [...new Set(p.listaIds.filter((x) => /^[\w-]{1,128}$/.test(x)))];
  if (!ids.length) return { ok: false, erro: 'Escolha pelo menos uma lista.' };
  if (!/^disparos\/[\w-]{1,128}\/[^/]{1,120}$/.test(p.arquivo.caminho)) return { ok: false, erro: 'O PDF não subiu direito. Escolha o arquivo de novo.' };

  const docs = await bd.getAll(...ids.map((id) => bd.doc(`listas_disparo/${id}`)));
  const listas = docs.filter((d) => d.exists).map((d) => leLista({ id: d.id, ...(d.data() as Record<string, unknown>) }));
  if (!listas.length) return { ok: false, erro: 'As listas escolhidas não existem mais.' };

  const alunos = (await bd.collection('alunos').get()).docs
    .map((d) => ({ ...(d.data() as AlunoDoDisparo), id: d.id }));
  const membros = destinatariosDoDisparo(listas, alunos, await fonesDasConversas(bd));
  if (!membros.destinatarios.length) {
    return { ok: false, erro: 'Ninguém das listas escolhidas tem telefone para receber. Confira as listas.' };
  }

  /* o PDF que a tela subiu: confere e manda para a Meta uma vez só */
  const arquivo = adminArquivos().bucket().file(p.arquivo.caminho);
  const [existe] = await arquivo.exists();
  if (!existe) return { ok: false, erro: 'O PDF não está mais no sistema. Escolha o arquivo de novo.' };
  const [bytes] = await arquivo.download();
  const problema = problemaDoArquivo(p.arquivo.nome, 'application/pdf', bytes.length);
  if (problema) return { ok: false, erro: problema };
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') return { ok: false, erro: 'O arquivo não é um PDF de verdade.' };
  const midia = await sobeMidia(new Uint8Array(bytes), 'application/pdf', p.arquivo.nome);
  if (!midia.ok) return { ok: false, erro: `A Meta não aceitou o PDF: ${midia.erro}` };

  const agora = new Date().toISOString();
  const envios: EnvioDoDisparo[] = membros.destinatarios.map((d) => ({ ...d, estado: 'pendente' }));
  const disparo: Omit<Disparo, 'id'> = {
    assunto,
    listas: listas.map((l) => ({ id: l.id, nome: l.nome })),
    arquivo: { caminho: p.arquivo.caminho, nome: p.arquivo.nome, tamanho: bytes.length },
    modelo: MODELO_DO_MATERIAL,
    mediaId: midia.id,
    envios,
    fora: membros.fora,
    estado: 'enviando',
    criadoPor: p.quem,
    criadoEm: agora,
  };
  const ref = await bd.collection('disparos').add(semIndefinidos(disparo));
  return { ok: true, id: ref.id, total: envios.length, fora: membros.fora.length };
}

/* o Firestore do servidor recusa campo undefined, inclusive dentro das listas */
function semIndefinidos<T>(o: T): T {
  return JSON.parse(JSON.stringify(o)) as T;
}

/** Acha a conversa do número, com ou sem o 9, ou abre uma encerrada na Recepção. */
async function conversaDoEnvio(bd: Firestore, waId: string, e: EnvioDoDisparo, agora: string) {
  const achada = await bd.collection('conversas').where('waId', 'in', variantesDoTelefone(waId)).limit(1).get();
  if (!achada.empty) return achada.docs[0].id;
  /* encerrada: não entra na fila de ninguém; a resposta do aluno reabre na Recepção */
  const nova = await bd.collection('conversas').add({
    waId,
    nome: e.nome,
    alunoId: e.alunoId || null,
    setor: 'recepcao',
    estado: 'encerrada',
    encerradaEm: agora,
    agenteAtivo: true,
    naoLidas: 0,
    etiquetas: [],
    ultimaEm: agora,
    ultimaPreviaTexto: '',
    etapa: 'inicio',
    criadaEm: agora,
  });
  return nova.id;
}

async function mandaUm(bd: Firestore, d: Disparo, e: EnvioDoDisparo): Promise<EnvioDoDisparo> {
  const r = await mandaTemplate(
    e.telefone, d.modelo, IDIOMA, [primeiroNome(e.nome), d.assunto], undefined, undefined,
    { id: d.mediaId || '', nome: d.arquivo.nome },
  );
  const agora = new Date().toISOString();
  if (!r.ok) return { ...e, estado: 'falhou', erro: r.erro || 'A Meta recusou o envio.', em: agora };

  /* saiu: daqui para baixo, erro só deixa de gravar na conversa, o envio continua valendo */
  const enviado: EnvioDoDisparo = { ...e, estado: 'enviado', em: agora, ...(r.waMessageId ? { waMessageId: r.waMessageId } : {}) };
  try {
    const conversaId = await conversaDoEnvio(bd, r.waId || e.telefone, e, agora);
    await bd.collection('mensagens').add({
      conversaId,
      direcao: 'saida',
      autor: 'humano',
      autorNome: d.criadoPor.nome || 'Equipe',
      texto: textoDoMaterial(e.nome, d.assunto),
      template: d.modelo,
      midiaPath: d.arquivo.caminho,
      midiaMime: 'application/pdf',
      midiaNome: d.arquivo.nome,
      disparoId: d.id,
      waMessageId: r.waMessageId || null,
      falhouEm: null,
      falhaMotivo: null,
      criadaEm: agora,
    });
    await bd.doc(`conversas/${conversaId}`).update({ ultimaEm: agora, ultimaPreviaTexto: `📄 ${d.arquivo.nome}` });
    return { ...enviado, conversaId };
  } catch (erro) {
    await falhou('disparo', `Um material saiu mas não entrou na conversa: ${descreveErro(erro)}`);
    return enviado;
  }
}

export interface ResultadoDoLote {
  ok: true;
  ocupado?: boolean;
  estado: Disparo['estado'];
  total: number;
  enviados: number;
  falhas: number;
  pendentes: number;
}

/** Manda o próximo lote do disparo. Se outra chamada está com ele, só diz como está. */
export async function mandaLote(bd: Firestore, id: string): Promise<Resultado<Omit<ResultadoDoLote, 'ok'>>> {
  if (!/^[\w-]{1,128}$/.test(id)) return { ok: false, erro: 'Disparo inválido.' };
  const ref = bd.doc(`disparos/${id}`);
  const inicio = Date.now();

  const pego = await bd.runTransaction(async (t) => {
    const s = await t.get(ref);
    if (!s.exists) return null;
    const d = { ...(s.data() as Omit<Disparo, 'id'>), id: s.id };
    if (!podeComecarLote(d, new Date())) return { d, pegou: false };
    t.update(ref, { travaAte: new Date(Date.now() + TRAVA_DO_LOTE_MS).toISOString() });
    return { d, pegou: true };
  });
  if (!pego) return { ok: false, erro: 'Esse disparo não existe mais.' };
  const { d } = pego;
  if (!pego.pegou) return { ok: true, ocupado: d.estado === 'enviando', estado: d.estado, ...resumoDoDisparo(d.envios) };

  /* Um por um: antes de cada envio confere se ninguém tocou em Parar, e depois de cada
     um grava o andamento. Se a rota cair no meio, no máximo o envio em curso se perde,
     e nenhum que já saiu volta como "pendente" para sair de novo quando a trava vencer.
     Só quem tem a trava escreve `envios`; Parar e Retomar só mexem no estado. */
  const envios = [...d.envios];
  for (const i of proximosDoLote(envios, LOTE_DO_DISPARO)) {
    if (Date.now() - inicio > 40_000) break;     // folga para gravar antes dos 60 s da rota
    const agora = await ref.get();
    if ((agora.data() as Partial<Disparo> | undefined)?.estado !== 'enviando') break;
    envios[i] = await mandaUm(bd, d, envios[i]);
    try {
      await ref.update({ envios: semIndefinidos(envios), travaAte: new Date(Date.now() + TRAVA_DO_LOTE_MS).toISOString() });
    } catch (e) {
      await falhou('disparo', `O andamento do disparo não foi gravado: ${descreveErro(e)}`);
      break;
    }
  }

  const estado = await bd.runTransaction(async (t) => {
    const s = await t.get(ref);
    const atual = (s.data() || {}) as Partial<Disparo>;
    const depois = estadoDepoisDoLote({ estado: atual.estado || d.estado }, envios);
    t.update(ref, {
      envios: semIndefinidos(envios),
      estado: depois,
      travaAte: null,
      ...(depois === 'concluido' ? { terminadoEm: new Date().toISOString() } : {}),
    });
    return depois;
  });
  return { ok: true, estado, ...resumoDoDisparo(envios) };
}

/** Parar no meio: quem já recebeu fica, quem falta não recebe até alguém retomar. */
export async function mudaDisparo(bd: Firestore, id: string, para: 'parado' | 'enviando'): Promise<Resultado<{ estado: Disparo['estado'] }>> {
  if (!/^[\w-]{1,128}$/.test(id)) return { ok: false, erro: 'Disparo inválido.' };
  const ref = bd.doc(`disparos/${id}`);
  return bd.runTransaction(async (t) => {
    const s = await t.get(ref);
    if (!s.exists) return { ok: false as const, erro: 'Esse disparo não existe mais.' };
    const d = s.data() as Omit<Disparo, 'id'>;
    if (d.estado === 'concluido') return { ok: true as const, estado: d.estado };
    const estado = para === 'enviando' && !d.envios.some((e) => e.estado === 'pendente') ? 'concluido' : para;
    t.update(ref, { estado });
    return { ok: true as const, estado };
  });
}

/** O relógio termina o que a tela deixou pela metade (aba fechada no meio do envio). */
export async function continuaDisparos(bd: Firestore) {
  const abertos = await bd.collection('disparos').where('estado', '==', 'enviando').limit(5).get();
  let lotes = 0;
  for (const doc of abertos.docs) {
    if (lotes >= 2) break;
    try {
      const r = await mandaLote(bd, doc.id);
      if (r.ok && !r.ocupado) lotes += 1;
    } catch (e) {
      await falhou('disparo', descreveErro(e));
    }
  }
  return lotes;
}
