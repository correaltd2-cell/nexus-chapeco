/* O chat interno da equipe (09/12/2026, pedido do cliente: "um chat interno dos usuários
   para ter uma comunicação entre os setores, para conseguir mandar contatos, informações
   sobre alunos, bem detalhado").
   Três tipos de chat, todos com o id dizendo quem lê, para as regras do banco não
   precisarem ler outro documento:
   - Geral (`geral`): a equipe inteira lê e escreve.
   - Canal do setor (`setor-financeiro`): a equipe inteira lê e escreve; quem atende o
     setor é avisado, e quem já escreveu ali também (assim a Recepção que perguntou ao
     Financeiro fica sabendo da resposta).
   - Direto (`dm_{uidA}_{uidB}`, os dois uids em ordem): só os dois leem. Nem a gestão.
   - Grupo (`grupo-{chave}`, desde 09/12/2026, pedido do cliente: "a opção de criar
     grupos"): só quem está em `membros` lê, nem a gestão. Aqui as regras do banco leem
     o próprio documento do chat, porque o id não diz quem está.
   O professor não usa (não tem tela no sistema desde 03/12/2026).
   A mensagem pode levar texto, a conversa de um contato (o retrato com nome, número,
   setor, etiquetas e a leitura da IA), um contato avulso (nome e número) e um arquivo.
   Puro, para valer igual na tela e no servidor. Prova:
   node --experimental-strip-types testes/chat-interno.ts */

import type { Conversa, Papel, Perfil, Setor } from './tipos';
import { setoresQueAtende } from './avisos.ts';
import { celularParaChamar } from './contato.ts';

export type TipoDoChat = 'geral' | 'setor' | 'direto' | 'grupo';

export const ID_GERAL = 'geral';
const SETORES_DO_CHAT: Setor[] = ['recepcao', 'financeiro', 'coordenacao', 'kids', 'suporte'];
const NOMES: Record<Setor, string> = {
  recepcao: 'Recepção', financeiro: 'Financeiro', coordenacao: 'Coordenação', kids: 'Coordenação Kids', suporte: 'Suporte',
};

export const idDoCanal = (s: Setor) => `setor-${s}`;
/** O direto entre duas pessoas: sempre o mesmo id, quem quer que comece. */
export const idDoDireto = (a: string, b: string) => `dm_${[a, b].sort().join('_')}`;

const ID_DO_GRUPO = /^grupo-[A-Za-z0-9]{6,40}$/;
/** O grupo novo: a chave é o id que o banco sorteia. */
export const idDoGrupo = (chave: string) => `grupo-${chave}`;

/** Os canais, na ordem da lista: o Geral e um por setor. */
export const CANAIS: string[] = [ID_GERAL, ...SETORES_DO_CHAT.map(idDoCanal)];

export interface IdLido { tipo: TipoDoChat; setor?: Setor; membros?: [string, string] }

/** O que o id diz do chat; null quando não é um id de chat. */
export function leIdDoChat(id: string): IdLido | null {
  if (id === ID_GERAL) return { tipo: 'geral' };
  if (ID_DO_GRUPO.test(id)) return { tipo: 'grupo' };
  if (id.startsWith('setor-')) {
    const s = id.slice(6) as Setor;
    return SETORES_DO_CHAT.includes(s) ? { tipo: 'setor', setor: s } : null;
  }
  const partes = id.split('_');
  if (partes.length === 3 && partes[0] === 'dm' && partes[1] && partes[2] && partes[1] < partes[2]
      && /^[A-Za-z0-9-]{1,128}$/.test(partes[1]) && /^[A-Za-z0-9-]{1,128}$/.test(partes[2])) {
    return { tipo: 'direto', membros: [partes[1], partes[2]] };
  }
  return null;
}

/** Quem usa o chat interno: quem atende. O professor fica de fora. */
export const usaOChat = (papel: Papel | undefined) =>
  papel === 'admin' || papel === 'gestor' || papel === 'recepcao' || papel === 'coordenacao';

/**
 * Pode ler (e escrever) neste chat. O direto é só dos dois e o grupo só de quem está nele
 * (`membros`, lido do documento do chat); nem a gestão lê.
 */
export function podeLerChat(uid: string, papel: Papel | undefined, chatId: string, membros?: string[]) {
  if (!uid || !usaOChat(papel)) return false;
  const lido = leIdDoChat(chatId);
  if (!lido) return false;
  if (lido.tipo === 'grupo') return Array.isArray(membros) && membros.includes(uid);
  return lido.tipo !== 'direto' || (lido.membros as string[]).includes(uid);
}

/** O outro do direto. */
export function outroDoDireto(chatId: string, uid: string): string {
  const lido = leIdDoChat(chatId);
  if (lido?.tipo !== 'direto' || !lido.membros) return '';
  return lido.membros[0] === uid ? lido.membros[1] : lido.membros[0];
}

/** O nome que aparece na lista e no alto do chat. */
export function nomeDoChat(
  chatId: string, uid: string, perfis: Pick<Perfil, 'id' | 'nome'>[], chat?: Pick<ChatInterno, 'nome'>,
): string {
  const lido = leIdDoChat(chatId);
  if (!lido) return 'Chat';
  if (lido.tipo === 'grupo') return chat?.nome || 'Grupo';
  if (lido.tipo === 'geral') return 'Geral';
  if (lido.tipo === 'setor') return NOMES[lido.setor as Setor];
  const outro = outroDoDireto(chatId, uid);
  return perfis.find((p) => p.id === outro)?.nome || 'Alguém que saiu da equipe';
}

type PerfilDoChat = Pick<Perfil, 'id' | 'papel' | 'setores' | 'ativo'>;

/**
 * Quem é avisado da mensagem nova (e ganha o número de não lidas): no Geral, a equipe
 * toda; no canal do setor, quem atende o setor e quem já escreveu ali; no direto, o outro;
 * no grupo, quem está nele. Nunca quem escreveu, quem está inativo nem o professor.
 */
export function quemRecebe(
  chatId: string, autorId: string, perfis: PerfilDoChat[], participantes: string[] = [], membros: string[] = [],
): string[] {
  const lido = leIdDoChat(chatId);
  if (!lido) return [];
  const pode = perfis.filter((p) => p.ativo && usaOChat(p.papel) && p.id !== autorId);
  if (lido.tipo === 'geral') return pode.map((p) => p.id);
  if (lido.tipo === 'grupo') return pode.filter((p) => membros.includes(p.id)).map((p) => p.id);
  if (lido.tipo === 'direto') {
    const outro = outroDoDireto(chatId, autorId);
    return pode.filter((p) => p.id === outro).map((p) => p.id);
  }
  return pode
    .filter((p) => setoresQueAtende(p).includes(lido.setor as Setor) || participantes.includes(p.id))
    .map((p) => p.id);
}

/* ---------- o que a mensagem leva ---------- */

/** O retrato da conversa de um contato, como estava quando foi mandada. */
export interface ConversaNoChat {
  conversaId: string;
  nome: string;
  waId: string;
  setor: Setor;
  etiquetas?: string[];
  observacao?: string;
  ultima?: string;       // o que se falou por último na conversa
  ultimaEm?: string;
  /* a leitura da IA, quando já leu */
  assunto?: string;
  situacao?: string;     // resolvida, pendente, sem_resposta
  resumo?: string;
  problema?: string;
}

export interface ContatoNoChat { nome: string; numero: string }

/** O arquivo no Storage. O áudio gravado na hora leva a duração em segundos. */
export interface ArquivoNoChat { caminho: string; nome: string; mime: string; tamanho: number; duracao?: number }

export interface MensagemInterna {
  id: string;
  autorId: string;
  autorNome: string;
  texto: string;
  criadaEm: string;
  conversa?: ConversaNoChat;
  contato?: ContatoNoChat;
  arquivo?: ArquivoNoChat;
  editadaEm?: string;
  apagada?: boolean;
  /** Aviso do próprio grupo ("Nadi pôs Jaziel no grupo"): sai no meio, sem bolha. */
  sistema?: boolean;
}

export interface ChatInterno {
  id: string;
  tipo: TipoDoChat;
  setor?: Setor;
  membros?: string[];          // no direto, os dois; no grupo, quem está nele
  nome?: string;               // só no grupo
  donoId?: string;             // só no grupo: quem cuida (tira pessoas)
  criadoEm?: string;
  ultimaSistema?: boolean;     // a última foi um aviso do grupo, sem "Fulano:" na frente
  participantes?: string[];    // quem já escreveu (no canal do setor, também é avisado)
  publico?: boolean;           // Geral e canais: a lista pede por aqui
  ultimaId?: string;
  ultimaEm?: string;
  ultimaPrevia?: string;
  ultimaDe?: string;
  ultimaDeNome?: string;
  naoLidas?: Record<string, number>;
}

export const MAXIMO_DO_TEXTO = 4000;
export const MAXIMO_DO_ARQUIVO = 20 * 1024 * 1024;   // o mesmo limite do Storage
export const MAXIMO_DO_AUDIO = 15 * 60;              // segundos de gravação
export const MAXIMO_DO_NOME_DO_GRUPO = 50;
export const MAXIMO_DE_MEMBROS = 30;

const linha = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** O texto como vai ser gravado: sem espaço sobrando nas pontas, quebras de linha mantidas. */
export const limpaTexto = (t: unknown) =>
  (typeof t === 'string' ? t.replace(/\r\n?/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim() : '');

/** O que impede de mandar; vazio quando pode. */
export function problemaDaMensagem(m: { texto?: string; conversa?: unknown; contato?: unknown; arquivo?: unknown }): string {
  const texto = limpaTexto(m.texto);
  if (!texto && !m.conversa && !m.contato && !m.arquivo) return 'Escreva a mensagem ou anexe alguma coisa.';
  if (texto.length > MAXIMO_DO_TEXTO) return `A mensagem passou de ${MAXIMO_DO_TEXTO.toLocaleString('pt-BR')} letras. Divida em duas.`;
  return '';
}

/** O contato avulso, limpo: o número vira o celular para chamar (55, DDD e o número). */
export function leContato(bruto: unknown): ContatoNoChat | null {
  if (!bruto || typeof bruto !== 'object') return null;
  const b = bruto as Record<string, unknown>;
  const numero = celularParaChamar(typeof b.numero === 'string' ? b.numero : '');
  if (!numero) return null;
  return { nome: linha(b.nome, 80) || `+${numero}`, numero };
}

/** O arquivo só vale dentro da pasta deste chat, com nome, tipo e tamanho que fazem sentido. */
export function leArquivo(chatId: string, bruto: unknown): ArquivoNoChat | null {
  if (!bruto || typeof bruto !== 'object') return null;
  const b = bruto as Record<string, unknown>;
  const caminho = typeof b.caminho === 'string' ? b.caminho : '';
  if (!caminho.startsWith(`${pastaDoChat(chatId)}/`) || caminho.includes('..') || caminho.length > 300) return null;
  const tamanho = typeof b.tamanho === 'number' && Number.isFinite(b.tamanho) ? Math.round(b.tamanho) : -1;
  if (tamanho < 0 || tamanho > MAXIMO_DO_ARQUIVO) return null;
  /* o tipo, sem o codec que o gravador do navegador põe ("audio/webm;codecs=opus") */
  const tipo = /^([\w.+-]+\/[\w.+-]+)(\s*;\s*codecs=[\w.,"-]+)?$/.exec(linha(b.mime, 100) || 'application/octet-stream');
  if (!tipo) return null;
  const mime = tipo[1];
  const a: ArquivoNoChat = { caminho, nome: linha(b.nome, 120) || 'arquivo', mime, tamanho };
  const duracao = typeof b.duracao === 'number' && Number.isFinite(b.duracao) ? Math.round(b.duracao) : -1;
  if (mime.startsWith('audio/') && duracao >= 0 && duracao <= MAXIMO_DO_AUDIO) a.duracao = duracao;
  return a;
}

/** A pasta do Storage com os arquivos do chat. */
export const pastaDoChat = (chatId: string) => `chat-interno/${chatId}`;

/** O retrato da conversa que vai no chat: o que a equipe precisa saber do aluno. */
export function retratoDaConversa(
  c: Pick<Conversa, 'id' | 'nome' | 'waId' | 'setor' | 'etiquetas' | 'observacao' | 'analise'> & Partial<Pick<Conversa, 'ultimaPreviaTexto' | 'ultimaEm'>>,
): ConversaNoChat {
  const r: ConversaNoChat = { conversaId: c.id, nome: linha(c.nome, 80) || `+${c.waId}`, waId: c.waId, setor: c.setor };
  const etiquetas = (c.etiquetas || []).filter((e) => typeof e === 'string' && e).slice(0, 6);
  if (etiquetas.length) r.etiquetas = etiquetas;
  const obs = linha(c.observacao, 300);
  if (obs) r.observacao = obs;
  const ultima = linha(c.ultimaPreviaTexto, 200);
  if (ultima) { r.ultima = ultima; if (c.ultimaEm) r.ultimaEm = c.ultimaEm; }
  const a = c.analise;
  if (a && !a.semContato) {
    if (a.assunto) r.assunto = String(a.assunto);
    if (a.situacao) r.situacao = String(a.situacao);
    const resumo = linha(a.resumo, 300);
    if (resumo) r.resumo = resumo;
    const problema = linha(a.problema, 300);
    if (problema) r.problema = problema;
  }
  return r;
}

const formata = (n: number) => `${(n / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
/** O tamanho do arquivo para a tela: "320 KB", "2,4 MB". */
export const tamanhoLegivel = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : formata(n));

/** A linha da lista de chats e o corpo do aviso. */
export function previaDaMensagem(m: Pick<MensagemInterna, 'texto' | 'conversa' | 'contato' | 'arquivo' | 'apagada'>): string {
  if (m.apagada) return 'Mensagem apagada';
  const texto = limpaTexto(m.texto).replace(/\s+/g, ' ');
  if (texto) return texto.length > 120 ? `${texto.slice(0, 119)}…` : texto;
  if (m.conversa) return `💬 Conversa: ${m.conversa.nome}`;
  if (m.contato) return `📇 Contato: ${m.contato.nome}`;
  if (m.arquivo) return previaDoArquivo(m.arquivo);
  return 'Mensagem';
}

/** "0:42", "12:05": a duração do áudio. */
export const duracaoDoAudio = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, Math.round(s)) % 60).padStart(2, '0')}`;

/** O áudio gravado diz a duração; a foto diz "Foto"; o resto, o nome do arquivo. */
export function previaDoArquivo(a: Pick<ArquivoNoChat, 'nome' | 'mime' | 'duracao'>): string {
  if (a.mime.startsWith('audio/') && typeof a.duracao === 'number') return `🎤 Áudio (${duracaoDoAudio(a.duracao)})`;
  if (a.mime.startsWith('image/')) return '📷 Foto';
  return `📎 ${a.nome}`;
}

/** Quem escreveu pode mudar o texto e apagar; ninguém mexe na mensagem dos outros. */
export const podeMexer = (m: Pick<MensagemInterna, 'autorId' | 'apagada' | 'sistema'>, uid: string) =>
  Boolean(uid) && m.autorId === uid && !m.apagada && !m.sistema;

/** As não lidas desta pessoa num chat. */
export const naoLidasDe = (c: Pick<ChatInterno, 'naoLidas'> | undefined, uid: string) =>
  Math.max(0, Number(c?.naoLidas?.[uid] || 0));

/** O total do menu: todas as não lidas da pessoa. */
export const totalNaoLidas = (chats: Pick<ChatInterno, 'naoLidas'>[], uid: string) =>
  chats.reduce((s, c) => s + naoLidasDe(c, uid), 0);

/** As pessoas da lista de diretos: quem conversou por último primeiro, depois por nome. */
export function pessoasDoChat<P extends Pick<Perfil, 'id' | 'nome' | 'papel' | 'ativo'>>(
  perfis: P[], uid: string, chats: Pick<ChatInterno, 'id' | 'ultimaEm'>[],
): (P & { chatId: string; ultimaEm: string })[] {
  const quando = new Map(chats.map((c) => [c.id, c.ultimaEm || '']));
  return perfis
    .filter((p) => p.id !== uid && p.ativo && usaOChat(p.papel))
    .map((p) => {
      const chatId = idDoDireto(uid, p.id);
      return { ...p, chatId, ultimaEm: quando.get(chatId) || '' };
    })
    .sort((a, b) => (b.ultimaEm.localeCompare(a.ultimaEm)) || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** O aviso no aparelho: no direto, o nome de quem mandou; no canal, o canal e quem mandou. */
export function avisoDoChat(chatId: string, nomeDoCanal: string, autorNome: string, previa: string) {
  const lido = leIdDoChat(chatId);
  const corpo = previa.length > 140 ? `${previa.slice(0, 139)}…` : previa || 'Mensagem nova';
  return {
    titulo: lido?.tipo === 'direto' ? `${autorNome} (chat interno)` : lido?.tipo === 'grupo' && !autorNome ? nomeDoCanal : `${nomeDoCanal}: ${autorNome}`,
    corpo,
    link: `/chat?c=${encodeURIComponent(chatId)}`,
    tag: `chat-${chatId}`,
  };
}

/* ---------- os grupos ---------- */

/** "Nadi", "Nadi e Jaziel", "Nadi, Jaziel e Natan". */
export function listaDeNomes(nomes: string[]): string {
  if (nomes.length <= 1) return nomes[0] || '';
  return `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}

export type MudancaNoGrupo =
  | { acao: 'criar'; nome: string; membros: string[] }
  | { acao: 'renomear'; nome: string }
  | { acao: 'por'; membros: string[] }
  | { acao: 'tirar'; uid: string };

export interface PlanoDoGrupo {
  erro: string;
  /** nada muda (mesmo nome, por exemplo): não grava nem avisa */
  nada?: boolean;
  nome: string;
  membros: string[];
  donoId: string;
  /** o aviso que fica no meio do grupo */
  aviso: string;
  /** quem entra agora (é avisado) e quem sai (perde o grupo da lista) */
  ganham: string[];
  saem: string[];
}

type PerfilDoGrupo = PerfilDoChat & Pick<Perfil, 'nome'>;

/** O nome do grupo como vai ser gravado; vazio quando não serve. */
export const nomeDoGrupo = (v: unknown) => linha(v, MAXIMO_DO_NOME_DO_GRUPO);

/**
 * O que muda no grupo e o aviso que fica nele. Quem está no grupo muda o nome e põe
 * gente; tirar alguém é de quem cuida do grupo (quem criou, ou quem ficou no lugar);
 * sair, qualquer um. Quem cuida e sai passa o grupo para o próximo da lista.
 * Só entra quem usa o chat e está ativo.
 */
export function planoDoGrupo(
  chat: Pick<ChatInterno, 'nome' | 'membros' | 'donoId'> | null,
  quem: { uid: string; nome: string },
  mudanca: MudancaNoGrupo,
  perfis: PerfilDoGrupo[],
): PlanoDoGrupo {
  const nomeDe = (uid: string) => perfis.find((p) => p.id === uid)?.nome || 'alguém';
  const valido = (uid: string) => perfis.some((p) => p.id === uid && p.ativo && usaOChat(p.papel));
  const quemNome = quem.nome || nomeDe(quem.uid);
  const base: PlanoDoGrupo = {
    erro: '', nome: chat?.nome || '', membros: [...(chat?.membros || [])], donoId: chat?.donoId || '', aviso: '', ganham: [], saem: [],
  };
  const recusa = (erro: string): PlanoDoGrupo => ({ ...base, erro });

  if (mudanca.acao === 'criar') {
    if (chat) return recusa('Esse grupo já existe.');
    const nome = nomeDoGrupo(mudanca.nome);
    if (!nome) return recusa('Dê um nome ao grupo.');
    const outros = [...new Set(mudanca.membros)].filter((u) => u !== quem.uid && valido(u));
    if (!outros.length) return recusa('Escolha pelo menos uma pessoa para o grupo.');
    if (outros.length + 1 > MAXIMO_DE_MEMBROS) return recusa(`O grupo cabe até ${MAXIMO_DE_MEMBROS} pessoas.`);
    return {
      ...base, nome, membros: [quem.uid, ...outros], donoId: quem.uid, ganham: outros,
      aviso: `${quemNome} criou o grupo "${nome}"`,
    };
  }

  if (!chat || !base.membros.includes(quem.uid)) return recusa('Você não está mais neste grupo.');

  if (mudanca.acao === 'renomear') {
    const nome = nomeDoGrupo(mudanca.nome);
    if (!nome) return recusa('Dê um nome ao grupo.');
    if (nome === chat.nome) return { ...base, nada: true };
    return { ...base, nome, aviso: `${quemNome} mudou o nome do grupo para "${nome}"` };
  }

  if (mudanca.acao === 'por') {
    const novos = [...new Set(mudanca.membros)].filter((u) => !base.membros.includes(u) && valido(u));
    if (!novos.length) return recusa('Escolha alguém que ainda não está no grupo.');
    if (base.membros.length + novos.length > MAXIMO_DE_MEMBROS) return recusa(`O grupo cabe até ${MAXIMO_DE_MEMBROS} pessoas.`);
    return {
      ...base, membros: [...base.membros, ...novos], ganham: novos,
      aviso: `${quemNome} pôs ${listaDeNomes(novos.map(nomeDe))} no grupo`,
    };
  }

  /* tirar: a própria pessoa sai; os outros, só quem cuida tira (ou qualquer um, se quem
     cuidava saiu da equipe) */
  const alvo = mudanca.uid;
  if (!base.membros.includes(alvo)) return recusa('Essa pessoa já não está no grupo.');
  const saindo = alvo === quem.uid;
  const donoAtivo = base.membros.includes(base.donoId) && valido(base.donoId);
  if (!saindo && base.donoId !== quem.uid && donoAtivo) {
    return recusa(`Só quem cuida do grupo tira alguém. Peça para ${nomeDe(base.donoId)}.`);
  }
  const membros = base.membros.filter((u) => u !== alvo);
  const donoId = membros.includes(base.donoId) ? base.donoId : (membros.find(valido) || membros[0] || '');
  return {
    ...base, membros, donoId, saem: [alvo],
    aviso: saindo ? `${quemNome} saiu do grupo` : `${quemNome} tirou ${nomeDe(alvo)} do grupo`,
  };
}

/** O pedido de mudança que chega da tela, limpo; null quando não faz sentido. */
export function leMudancaDoGrupo(bruto: unknown): MudancaNoGrupo | null {
  if (!bruto || typeof bruto !== 'object') return null;
  const b = bruto as Record<string, unknown>;
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && /^[A-Za-z0-9-]{1,128}$/.test(x)).slice(0, 60) : []);
  if (b.acao === 'criar') return { acao: 'criar', nome: String(b.nome ?? ''), membros: ids(b.membros) };
  if (b.acao === 'renomear') return { acao: 'renomear', nome: String(b.nome ?? '') };
  if (b.acao === 'por') return { acao: 'por', membros: ids(b.membros) };
  if (b.acao === 'tirar' && typeof b.uid === 'string' && b.uid) return { acao: 'tirar', uid: b.uid };
  return null;
}

/** O aviso no aparelho de quem entra no grupo. */
export const avisoDeQuemEntra = (chatId: string, grupo: string, quemPos: string, criou: boolean) =>
  avisoDoChat(chatId, grupo, '', criou ? `${quemPos} criou o grupo com você` : `${quemPos} pôs você no grupo`);

/**
 * As não lidas do grupo depois da mudança: quem entra ganha 1 (o grupo aparece com o
 * número), quem saiu some do mapa, quem mexeu fica com zero, os outros como estavam.
 */
export function naoLidasDoGrupo(antes: Record<string, number> | undefined, plano: Pick<PlanoDoGrupo, 'membros' | 'ganham'>, quem: string) {
  const n: Record<string, number> = {};
  for (const u of plano.membros) n[u] = u === quem ? 0 : Math.max(0, Number(antes?.[u] || 0)) + (plano.ganham.includes(u) ? 1 : 0);
  return n;
}
