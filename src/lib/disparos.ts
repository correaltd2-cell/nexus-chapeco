/* O envio dos Disparos (03/12/2026). As regras (quem recebe, para que número, o
   andamento) moram em src/lib/dominio/disparos.ts; aqui fica o que fala com o banco, o
   Storage e a Meta.
   Como anda: `criaDisparo` confere o modelo, monta a lista de quem recebe, sobe o PDF na
   Meta uma vez só e grava o disparo com cada envio "pendente". Depois `mandaLote` manda
   de LOTE_DO_DISPARO em LOTE_DO_DISPARO, segurando uma trava para a tela e o relógio
   (/api/cron/agendadas) não mandarem o mesmo envio duas vezes. A tela chama lote atrás
   de lote enquanto está aberta; se fecharem a aba, o relógio termina.
   Cada envio que sai entra na conversa do contato (ou numa conversa nova, encerrada, na
   Recepção), com o PDF, para a equipe ver o que foi quando o aluno responder.
   Desde 04/12/2026 quem recebe sai só das listas (os contatos que a recepção subiu pelo
   Excel ou digitou), nunca da planilha de marcação; e o envio de sábado
   (`disparaSabado`, chamado pelo relógio /api/cron/disparos) cria sozinho o disparo da
   semana com o PDF que alguém deixou em config/disparo_sabado.
   Desde 15/12/2026 o Enviar agora também manda outro modelo aprovado, sem PDF (o aviso
   das férias): o disparo guarda o texto e os campos (`mensagem`), e cada um recebe o
   próprio primeiro nome. */
import 'server-only';
import type { Firestore } from 'firebase-admin/firestore';
import { adminArquivos } from '@/lib/firebase/admin';
import { mandaTemplate, sobeMidia, temConfig } from '@/lib/whatsapp/cloud';
import { leModelo } from '@/lib/whatsapp/modelos';
import { IDIOMA, idDoModelo, limpaValor, modelosParaEnviar, NOME_DO_ESTADO } from '@/lib/dominio/modelos';
import { variantesDoTelefone } from '@/lib/dominio/contato';
import {
  CRIANDO_VENCE_MS, ID_DO_SABADO, LOTE_DO_DISPARO, MODELO_DO_MATERIAL, TRAVA_DO_LOTE_MS, destinatariosDoDisparo, diaCurto,
  diaEmChapeco, ehSabado, estadoDepoisDoLote, horaDoSabadoValida, leEnvioDeSabado, leLista, mensagemDoDisparo, nomeDoArquivo,
  oQueFazNoSabado, podeComecarLote, problemaDoArquivo, proximosDoLote, resumoDoDisparo, semanaAberta, semanasParaGuardar,
  textoDoEnvio, valoresDoEnvio, vezDoSabado,
  type Disparo, type EnvioDeSabado, type EnvioDoDisparo, type MensagemDoDisparo, type SemanaProgramada,
} from '@/lib/dominio/disparos';
import { descreveErro, falhou } from '@/lib/saude';

type Quem = { uid: string; nome: string };
type Resultado<T> = ({ ok: true } & T) | { ok: false; erro: string };

/** O outro modelo aprovado (sem PDF) que a tela escolheu: o texto vem do banco, nunca
    do navegador, e só vale o que a conversa também poderia mandar. */
async function mensagemDoPedido(bd: Firestore, pedido: { id: string; valores: string[] }): Promise<Resultado<{ nome: string; mensagem: MensagemDoDisparo }>> {
  const situacao = await leModelo(bd, pedido.id);
  const [m] = situacao ? modelosParaEnviar([situacao]) : [];
  if (!m) return { ok: false, erro: 'Esse modelo não está aprovado pela Meta ou não sai pelo Disparos. Escolha outro.' };
  const r = mensagemDoDisparo(m, pedido.valores);
  return r.ok ? { ok: true, nome: m.situacao.nome, mensagem: r.mensagem } : r;
}

export async function criaDisparo(bd: Firestore, p: {
  listaIds: string[];
  assunto: string;
  /** o PDF do material; sem ele, vai `modelo` */
  arquivo?: { caminho: string; nome: string };
  /** outro modelo aprovado, sem PDF (15/12/2026): o id dele e os campos */
  modelo?: { id: string; valores: string[] };
  quem: Quem;
  /** o sábado (AAAA-MM-DD), quando é o envio de sábado */
  sabado?: string;
}): Promise<Resultado<{ id: string; total: number; fora: number }>> {
  if (!temConfig()) return { ok: false, erro: 'O WhatsApp ainda não está conectado.' };
  if (p.modelo) return criaDisparoDeModelo(bd, { ...p, modelo: p.modelo });
  if (!p.arquivo) return { ok: false, erro: 'Escolha o PDF do material ou um modelo.' };
  const pdf = p.arquivo;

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
  if (!/^disparos\/[\w-]{1,128}\/[^/]{1,120}$/.test(pdf.caminho)) return { ok: false, erro: 'O PDF não subiu direito. Escolha o arquivo de novo.' };

  const quemRecebe = await membrosDasListas(bd, ids);
  if (!quemRecebe.ok) return quemRecebe;
  const { listas, membros } = quemRecebe;

  /* o PDF que a tela subiu: confere e manda para a Meta uma vez só */
  const arquivo = adminArquivos().bucket().file(pdf.caminho);
  const [existe] = await arquivo.exists();
  if (!existe) return { ok: false, erro: 'O PDF não está mais no sistema. Escolha o arquivo de novo.' };
  const [bytes] = await arquivo.download();
  const problema = problemaDoArquivo(pdf.nome, 'application/pdf', bytes.length);
  if (problema) return { ok: false, erro: problema };
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') return { ok: false, erro: 'O arquivo não é um PDF de verdade.' };
  const midia = await sobeMidia(new Uint8Array(bytes), 'application/pdf', pdf.nome);
  if (!midia.ok) return { ok: false, erro: `A Meta não aceitou o PDF: ${midia.erro}` };

  const agora = new Date().toISOString();
  const envios: EnvioDoDisparo[] = membros.destinatarios.map((d) => ({ ...d, estado: 'pendente' }));
  const disparo: Omit<Disparo, 'id'> = {
    assunto,
    listas: listas.map((l) => ({ id: l.id, nome: l.nome })),
    arquivo: { caminho: pdf.caminho, nome: pdf.nome, tamanho: bytes.length },
    modelo: MODELO_DO_MATERIAL,
    mediaId: midia.id,
    envios,
    fora: membros.fora,
    estado: 'enviando',
    criadoPor: p.quem,
    criadoEm: agora,
    ...(p.sabado ? { sabado: p.sabado } : {}),
  };
  const ref = await bd.collection('disparos').add(semIndefinidos(disparo));
  return { ok: true, id: ref.id, total: envios.length, fora: membros.fora.length };
}

/** Quem recebe pelas listas escolhidas, ou o porquê de ninguém. */
async function membrosDasListas(bd: Firestore, ids: string[]) {
  const docs = await bd.getAll(...ids.map((id) => bd.doc(`listas_disparo/${id}`)));
  const listas = docs.filter((d) => d.exists).map((d) => leLista({ id: d.id, ...(d.data() as Record<string, unknown>) }));
  if (!listas.length) return { ok: false as const, erro: 'As listas escolhidas não existem mais.' };
  /* só as listas: a planilha de marcação (alunos) não entra no disparo desde 04/12/2026 */
  const membros = destinatariosDoDisparo(listas);
  if (!membros.destinatarios.length) {
    return { ok: false as const, erro: 'Ninguém das listas escolhidas tem celular para receber. Confira as listas.' };
  }
  return { ok: true as const, listas, membros };
}

/** O disparo com outro modelo aprovado, sem PDF: o aviso das férias, por exemplo. */
async function criaDisparoDeModelo(bd: Firestore, p: {
  listaIds: string[]; modelo: { id: string; valores: string[] }; quem: Quem;
}): Promise<Resultado<{ id: string; total: number; fora: number }>> {
  const escolhido = await mensagemDoPedido(bd, {
    id: String(p.modelo.id || ''),
    valores: Array.isArray(p.modelo.valores) ? p.modelo.valores.map((v) => String(v ?? '')) : [],
  });
  if (!escolhido.ok) return escolhido;
  const ids = [...new Set(p.listaIds.filter((x) => /^[\w-]{1,128}$/.test(x)))];
  if (!ids.length) return { ok: false, erro: 'Escolha pelo menos uma lista.' };
  const quemRecebe = await membrosDasListas(bd, ids);
  if (!quemRecebe.ok) return quemRecebe;
  const { listas, membros } = quemRecebe;

  const envios: EnvioDoDisparo[] = membros.destinatarios.map((d) => ({ ...d, estado: 'pendente' }));
  const disparo: Omit<Disparo, 'id'> = {
    assunto: escolhido.mensagem.titulo,
    listas: listas.map((l) => ({ id: l.id, nome: l.nome })),
    modelo: escolhido.nome,
    mensagem: escolhido.mensagem,
    envios,
    fora: membros.fora,
    estado: 'enviando',
    criadoPor: p.quem,
    criadoEm: new Date().toISOString(),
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
  const valores = valoresDoEnvio(d, e.nome);
  const r = d.mensagem || !d.arquivo
    ? await mandaTemplate(e.telefone, d.modelo, d.mensagem?.idioma || IDIOMA, valores)
    : await mandaTemplate(e.telefone, d.modelo, IDIOMA, valores, undefined, undefined, { id: d.mediaId || '', nome: d.arquivo.nome });
  const agora = new Date().toISOString();
  if (!r.ok) return { ...e, estado: 'falhou', erro: r.erro || 'A Meta recusou o envio.', em: agora };

  /* saiu: daqui para baixo, erro só deixa de gravar na conversa, o envio continua valendo */
  const enviado: EnvioDoDisparo = { ...e, estado: 'enviado', em: agora, ...(r.waMessageId ? { waMessageId: r.waMessageId } : {}) };
  try {
    const conversaId = await conversaDoEnvio(bd, r.waId || e.telefone, e, agora);
    const texto = textoDoEnvio(d, e.nome);
    await bd.collection('mensagens').add({
      conversaId,
      direcao: 'saida',
      autor: 'humano',
      autorNome: d.criadoPor.nome || 'Equipe',
      texto,
      template: d.modelo,
      ...(d.arquivo ? { midiaPath: d.arquivo.caminho, midiaMime: 'application/pdf', midiaNome: d.arquivo.nome } : {}),
      ...(d.mensagem?.respostas.length ? { botoes: d.mensagem.respostas } : {}),
      disparoId: d.id,
      waMessageId: r.waMessageId || null,
      falhouEm: null,
      falhaMotivo: null,
      criadaEm: agora,
    });
    await bd.doc(`conversas/${conversaId}`).update({ ultimaEm: agora, ultimaPreviaTexto: d.arquivo ? `📄 ${d.arquivo.nome}` : texto });
    return { ...enviado, conversaId };
  } catch (erro) {
    await falhou('disparo', `Um disparo saiu mas não entrou na conversa: ${descreveErro(erro)}`);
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

/** Manda o próximo lote do disparo. Se outra chamada está com ele, só diz como está.
    `ate` é a hora (em ms) em que o lote para de começar envios novos, para caber na rota. */
export async function mandaLote(bd: Firestore, id: string, ate = Date.now() + 40_000): Promise<Resultado<Omit<ResultadoDoLote, 'ok'>>> {
  if (!/^[\w-]{1,128}$/.test(id)) return { ok: false, erro: 'Disparo inválido.' };
  const ref = bd.doc(`disparos/${id}`);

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
    if (Date.now() > ate) break;                 // folga para gravar antes dos 60 s da rota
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

/** O relógio termina o que a tela deixou pela metade (aba fechada no meio do envio, ou
    o envio de sábado, que ninguém está olhando). Para antes de `ate`. */
export async function continuaDisparos(bd: Firestore, ate = Date.now() + 45_000) {
  const abertos = await bd.collection('disparos').where('estado', '==', 'enviando').limit(5).get();
  let lotes = 0;
  for (const doc of abertos.docs) {
    if (Date.now() > ate - 10_000) break;
    try {
      const r = await mandaLote(bd, doc.id, Math.min(ate, Date.now() + 40_000));
      if (r.ok && !r.ocupado) lotes += 1;
    } catch (e) {
      await falhou('disparo', descreveErro(e));
    }
  }
  return lotes;
}

/* ================= o envio de sábado (04/12/2026) ================= */

const refDoSabado = (bd: Firestore) => bd.doc(`config/${ID_DO_SABADO}`);

/** Muda a configuração dentro de uma transação, guardando só as semanas recentes. */
async function mexeNoSabado<T>(
  bd: Firestore,
  muda: (cfg: EnvioDeSabado) => { cfg: EnvioDeSabado; volta: T } | { erro: string },
): Promise<Resultado<{ volta: T }>> {
  const ref = refDoSabado(bd);
  return bd.runTransaction(async (t) => {
    const cfg = leEnvioDeSabado((await t.get(ref)).data());
    const r = muda(cfg);
    if ('erro' in r) return { ok: false as const, erro: r.erro };
    t.set(ref, semIndefinidos({ ...r.cfg, semanas: semanasParaGuardar(r.cfg.semanas, new Date()) }));
    return { ok: true as const, volta: r.volta };
  });
}

/** Liga, pausa e escolhe listas, hora e assunto do envio de sábado. */
export async function programaSabado(bd: Firestore, p: {
  ligado: boolean; hora: string; listaIds: string[]; assunto: string; quem: Quem;
}): Promise<Resultado<{ volta: null }>> {
  if (!horaDoSabadoValida(p.hora)) return { ok: false, erro: 'Escolha uma hora entre 7h e 20h.' };
  const assunto = limpaValor(p.assunto).slice(0, 60);
  if (!assunto) return { ok: false, erro: 'Escreva do que é o material, por exemplo conversation.' };
  const ids = [...new Set(p.listaIds.filter((x) => /^[\w-]{1,128}$/.test(x)))];
  if (p.ligado && !ids.length) return { ok: false, erro: 'Escolha pelo menos uma lista para o envio de sábado.' };
  if (ids.length) {
    const docs = await bd.getAll(...ids.map((id) => bd.doc(`listas_disparo/${id}`)));
    if (docs.some((d) => !d.exists)) return { ok: false, erro: 'Uma das listas não existe mais. Escolha de novo.' };
  }
  return mexeNoSabado<null>(bd, (cfg) => ({
    cfg: { ...cfg, ligado: p.ligado, hora: p.hora, listaIds: ids, assunto, atualizadoPor: p.quem.nome, atualizadoEm: new Date().toISOString() },
    volta: null,
  }));
}

/** O PDF da semana (ou tirar o PDF), e pular ou não aquele sábado. */
export async function mudaSemana(bd: Firestore, p: {
  semana: string; pdf?: { caminho: string; nome: string } | null; pular?: boolean; quem: Quem;
}): Promise<Resultado<{ volta: null }>> {
  if (!ehSabado(p.semana)) return { ok: false, erro: 'Esse dia não é sábado.' };
  if (p.semana < diaEmChapeco(new Date())) return { ok: false, erro: 'Esse sábado já passou.' };

  let pdf: SemanaProgramada['pdf'] | null | undefined;
  if (p.pdf) {
    const caminho = String(p.pdf.caminho || '');
    if (!new RegExp(`^disparos/sabado-${p.semana}/[^/]{1,120}$`).test(caminho)) return { ok: false, erro: 'O PDF não subiu direito. Escolha o arquivo de novo.' };
    const arquivo = adminArquivos().bucket().file(caminho);
    const [existe] = await arquivo.exists();
    if (!existe) return { ok: false, erro: 'O PDF não chegou ao sistema. Escolha o arquivo de novo.' };
    const [meta] = await arquivo.getMetadata();
    const tamanho = Number(meta.size) || 0;
    const nome = nomeDoArquivo(p.pdf.nome);
    const problema = problemaDoArquivo(nome, 'application/pdf', tamanho);
    if (problema) return { ok: false, erro: problema };
    const [comeco] = await arquivo.download({ start: 0, end: 4 });
    if (new TextDecoder().decode(comeco.subarray(0, 5)) !== '%PDF-') return { ok: false, erro: 'O arquivo não é um PDF de verdade.' };
    pdf = { caminho, nome, tamanho, por: p.quem.nome, em: new Date().toISOString() };
  } else if (p.pdf === null) pdf = null;

  return mexeNoSabado<null>(bd, (cfg) => {
    const atual = cfg.semanas[p.semana] || {};
    if (!semanaAberta(atual)) return { erro: 'O material deste sábado já saiu. Para mandar outro, use Enviar agora.' };
    const nova: SemanaProgramada = { ...atual };
    if (pdf) nova.pdf = pdf;
    if (pdf === null) delete nova.pdf;
    if (typeof p.pular === 'boolean') { if (p.pular) nova.pular = true; else delete nova.pular; }
    /* o que não saiu por falta de PDF ou de lista tenta de novo no mesmo sábado */
    if (nova.estado && nova.estado !== 'enviado') { delete nova.estado; delete nova.motivo; }
    return { cfg: { ...cfg, semanas: { ...cfg.semanas, [p.semana]: nova } }, volta: null };
  });
}

export type ResultadoDoSabado = { semana: string; estado: SemanaProgramada['estado']; disparoId?: string; motivo?: string };

/**
 * O envio de sábado. O relógio chama de 2 em 2 minutos: no sábado, da hora marcada às
 * 21h, cria o disparo da semana com o PDF que deixaram. Com `semana`, é a pessoa pedindo
 * na tela ("Enviar agora") num sábado que não saiu.
 * Não manda em dobro: a semana fica "criando" numa transação antes, e o disparo leva a
 * marca `sabado`; se a rodada cair no meio, a próxima acha o disparo pela marca.
 */
export async function disparaSabado(bd: Firestore, agora: Date, pedido?: { semana: string; quem: Quem }): Promise<ResultadoDoSabado | null> {
  const ref = refDoSabado(bd);
  const cfg = leEnvioDeSabado((await ref.get()).data());
  const semana = pedido ? pedido.semana : vezDoSabado(cfg, agora);
  if (!semana) return null;
  if (pedido && (!ehSabado(semana) || semana > diaEmChapeco(agora))) {
    return { semana, estado: undefined, motivo: 'Esse sábado ainda não chegou. Ele sai sozinho na hora marcada.' };
  }

  const anota = (s: SemanaProgramada) => mexeNoSabado<null>(bd, (c) => ({
    cfg: { ...c, semanas: { ...c.semanas, [semana]: { ...(c.semanas[semana] || {}), ...s } } }, volta: null,
  }));

  const plano = oQueFazNoSabado(cfg, semana);
  if (plano.faz !== 'enviar') {
    const antes = cfg.semanas[semana]?.estado;
    if (antes !== plano.faz) {
      await anota({ estado: plano.faz, motivo: plano.motivo, em: agora.toISOString() });
      if (plano.faz !== 'pulado') await falhou('disparo', `O envio de sábado ${diaCurto(semana)} não saiu: ${plano.motivo}`);
    }
    return { semana, estado: plano.faz, motivo: plano.motivo };
  }

  /* pega a semana: só uma rodada cria o disparo */
  const pegou = await bd.runTransaction(async (t) => {
    const c = leEnvioDeSabado((await t.get(ref)).data());
    const s = c.semanas[semana] || {};
    if (s.estado === 'enviado') return false;
    if (s.estado === 'criando' && s.em && agora.getTime() - new Date(s.em).getTime() < CRIANDO_VENCE_MS) return false;
    t.set(ref, semIndefinidos({ ...c, semanas: { ...c.semanas, [semana]: { ...s, estado: 'criando', em: agora.toISOString() } } }));
    return true;
  });
  if (!pegou) return { semana, estado: 'criando' };

  const ja = await bd.collection('disparos').where('sabado', '==', semana).limit(1).get();
  if (!ja.empty) {
    await anota({ estado: 'enviado', disparoId: ja.docs[0].id, em: agora.toISOString() });
    return { semana, estado: 'enviado', disparoId: ja.docs[0].id };
  }

  const r = await criaDisparo(bd, {
    listaIds: cfg.listaIds,
    assunto: cfg.assunto,
    arquivo: { caminho: plano.pdf.caminho, nome: plano.pdf.nome },
    quem: pedido?.quem || { uid: 'sabado', nome: 'Envio de sábado' },
    sabado: semana,
  });
  if (!r.ok) {
    await anota({ estado: 'falhou', motivo: r.erro, em: agora.toISOString() });
    await falhou('disparo', `O envio de sábado ${diaCurto(semana)} não saiu: ${r.erro}`);
    return { semana, estado: 'falhou', motivo: r.erro };
  }
  await anota({ estado: 'enviado', disparoId: r.id, em: agora.toISOString() });
  return { semana, estado: 'enviado', disparoId: r.id };
}
