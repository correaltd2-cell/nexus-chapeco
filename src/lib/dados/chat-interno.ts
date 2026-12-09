'use client';
/* O chat interno no navegador (09/12/2026): ouvir os chats e as mensagens e mandar pelo
   servidor. Pelo banco, o navegador só lê (as regras recusam a escrita); quem grava é
   /api/chat-interno. Na demonstração e na simulação tudo fica na base em memória.
   As consultas vão já filtradas, porque o Firestore recusa a consulta inteira quando ela
   poderia trazer um direto de outra pessoa: os canais pedem publico == true, e os diretos
   e os grupos, membros contém o uid. */
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { ref as refArquivo, uploadBytes } from 'firebase/storage';
import type { User } from 'firebase/auth';
import { arquivos, bd } from '@/lib/firebase/cliente';
import { assina, busca, cria, define, atualiza, APAGAR, modoDemo, type Doc } from './fonte';
import {
  idDoGrupo, leContato, leIdDoChat, limpaTexto, naoLidasDoGrupo, pastaDoChat, planoDoGrupo, podeLerChat, previaDaMensagem,
  problemaDaMensagem, quemRecebe,
  type ArquivoNoChat, type ChatInterno, type ContatoNoChat, type ConversaNoChat, type MensagemInterna, type MudancaNoGrupo,
} from '@/lib/dominio/chat-interno';
import type { Perfil } from '@/lib/dominio/tipos';

/** Quantas mensagens a tela pede de cada chat (as últimas). */
export const MENSAGENS_NA_TELA = 300;

/** Os canais, os diretos e os grupos desta pessoa, juntos e ao vivo. */
export function assinaChats(uid: string, cb: (chats: ChatInterno[]) => void, aoFalhar?: (codigo: string) => void): () => void {
  if (!uid) { cb([]); return () => {}; }
  if (modoDemo) {
    return assina('chats', (docs) => cb((docs as unknown as ChatInterno[])
      .filter((c) => c.publico || (c.membros || []).includes(uid))));
  }
  let canais: ChatInterno[] = [];
  let diretos: ChatInterno[] = [];
  let prontos = 0;
  const junta = () => { if (prontos >= 2) cb([...canais, ...diretos]); };
  const le = (s: { docs: { id: string; data: () => unknown }[] }) => s.docs.map((d) => ({ ...(d.data() as object), id: d.id }) as ChatInterno);
  const falha = aoFalhar ? (e: { code: string }) => aoFalhar(e.code) : undefined;
  const a = onSnapshot(query(collection(bd(), 'chats'), where('publico', '==', true)), (s) => {
    canais = le(s); if (prontos < 2) prontos += 1; junta();
  }, falha);
  const b = onSnapshot(query(collection(bd(), 'chats'), where('membros', 'array-contains', uid)), (s) => {
    diretos = le(s); if (prontos < 2) prontos += 1; junta();
  }, falha);
  return () => { a(); b(); };
}

/** As últimas mensagens de um chat, da mais antiga para a mais nova. */
export function assinaMensagens(chatId: string, cb: (m: MensagemInterna[]) => void, aoFalhar?: (codigo: string) => void): () => void {
  const ordena = (l: MensagemInterna[]) => l.sort((x, y) => x.criadaEm.localeCompare(y.criadaEm));
  if (modoDemo) return assina(`chats/${chatId}/mensagens`, (docs) => cb(ordena(docs as unknown as MensagemInterna[]).slice(-MENSAGENS_NA_TELA)));
  return onSnapshot(
    query(collection(bd(), 'chats', chatId, 'mensagens'), orderBy('criadaEm', 'desc'), limit(MENSAGENS_NA_TELA)),
    (s) => cb(ordena(s.docs.map((d) => ({ ...(d.data() as object), id: d.id }) as MensagemInterna))),
    aoFalhar ? (e) => aoFalhar(e.code) : undefined,
  );
}

export interface PedidoDoChat {
  acao: 'enviar' | 'lida' | 'editar' | 'apagar' | 'grupo';
  chatId: string;
  mensagemId?: string;
  texto?: string;
  conversa?: ConversaNoChat;       // a tela manda o id; o retrato é só para a demonstração
  contato?: ContatoNoChat;
  arquivo?: ArquivoNoChat;
  grupo?: MudancaNoGrupo;
}

/** `id`: no grupo novo, o id do chat criado, para a tela abrir. */
type Resposta = { ok: boolean; erro?: string; id?: string };

/** Fala com o servidor (ou com a base em memória, na demonstração). */
export async function chamaChat(usuario: User | null, pedido: PedidoDoChat, eu: Pick<Perfil, 'id' | 'nome'>, perfis: Perfil[]): Promise<Resposta> {
  if (modoDemo) return naMemoria(pedido, eu, perfis);
  if (!usuario) return { ok: false, erro: 'Faça login de novo.' };
  try {
    const token = await usuario.getIdToken();
    const r = await fetch('/api/chat-interno', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({
        acao: pedido.acao, chatId: pedido.chatId, mensagemId: pedido.mensagemId, texto: pedido.texto,
        conversaId: pedido.conversa?.conversaId, contato: pedido.contato, arquivo: pedido.arquivo, grupo: pedido.grupo,
      }),
    });
    const j = (await r.json().catch(() => ({ ok: false, erro: 'O servidor não respondeu direito.' }))) as Resposta;
    return r.ok && j.ok ? { ok: true, id: j.id } : { ok: false, erro: j.erro || 'Não consegui agora. Tente de novo.' };
  } catch {
    return { ok: false, erro: 'Não consegui falar com o servidor. Confira a internet e tente de novo.' };
  }
}

let sequencia = 0;
/**
 * Sobe o arquivo para a pasta do chat e devolve o que vai na mensagem. O áudio gravado
 * leva a duração. Na demonstração o arquivo fica só no navegador (um link blob:).
 */
export async function sobeArquivo(chatId: string, f: File, duracao?: number): Promise<ArquivoNoChat> {
  const limpo = f.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '_').slice(-80) || 'arquivo';
  sequencia += 1;
  const mime = f.type || 'application/octet-stream';
  const caminho = modoDemo ? URL.createObjectURL(f) : `${pastaDoChat(chatId)}/${Date.now()}-${sequencia}-${limpo}`;
  if (!modoDemo) await uploadBytes(refArquivo(arquivos(), caminho), f, { contentType: mime });
  return {
    caminho, nome: f.name.slice(0, 120) || 'arquivo', mime: mime.split(';')[0], tamanho: f.size,
    ...(typeof duracao === 'number' ? { duracao: Math.round(duracao) } : {}),
  };
}

/* ---------- a demonstração: o mesmo que o servidor faria, em memória ---------- */
async function naMemoria(p: PedidoDoChat, eu: Pick<Perfil, 'id' | 'nome'>, perfis: Perfil[]): Promise<Resposta> {
  const chats = (await busca('chats', [])) as unknown as ChatInterno[];
  if (p.acao === 'grupo' && p.grupo) return grupoNaMemoria(p.chatId, p.grupo, chats, eu, perfis);
  const lido = leIdDoChat(p.chatId);
  if (!lido) return { ok: false, erro: 'Esse chat não existe.' };
  const chat = chats.find((c) => c.id === p.chatId);
  if (lido.tipo === 'grupo' && !podeLerChat(eu.id, 'admin', p.chatId, chat?.membros)) return { ok: false, erro: 'Você não está mais neste grupo.' };
  const nomeMsgs = `chats/${p.chatId}/mensagens`;
  if (p.acao === 'lida') {
    if (chat) await define('chats', p.chatId, { naoLidas: { ...(chat.naoLidas || {}), [eu.id]: 0 } });
    return { ok: true };
  }
  if (p.acao === 'editar' || p.acao === 'apagar') {
    const msgs = (await busca(nomeMsgs, [])) as unknown as MensagemInterna[];
    const m = msgs.find((x) => x.id === p.mensagemId);
    if (!m || m.autorId !== eu.id || m.apagada) return { ok: false, erro: 'Só quem escreveu muda ou apaga a mensagem.' };
    const agora = new Date().toISOString();
    const campos = p.acao === 'editar'
      ? { texto: limpaTexto(p.texto), editadaEm: agora }
      : { apagada: true, texto: '', editadaEm: agora, conversa: APAGAR, contato: APAGAR, arquivo: APAGAR };
    await atualiza(nomeMsgs, m.id, campos);
    if (chat?.ultimaId === m.id) await define('chats', p.chatId, { ultimaPrevia: previaDaMensagem({ ...m, ...(p.acao === 'editar' ? { texto: limpaTexto(p.texto) } : { apagada: true }) }) });
    return { ok: true };
  }
  const texto = limpaTexto(p.texto);
  const contato = p.contato ? leContato(p.contato) : null;
  const problema = problemaDaMensagem({ texto, conversa: p.conversa, contato, arquivo: p.arquivo });
  if (problema) return { ok: false, erro: problema };
  const agora = new Date().toISOString();
  const mensagem: Record<string, unknown> = {
    autorId: eu.id, autorNome: eu.nome || 'Equipe', texto, criadaEm: agora,
    ...(p.conversa ? { conversa: p.conversa } : {}), ...(contato ? { contato } : {}), ...(p.arquivo ? { arquivo: p.arquivo } : {}),
  };
  const id = await cria(nomeMsgs, mensagem);
  const recebem = quemRecebe(p.chatId, eu.id, perfis, chat?.participantes || [], chat?.membros || []);
  const naoLidas: Record<string, number> = { ...(chat?.naoLidas || {}), [eu.id]: 0 };
  for (const uid of recebem) naoLidas[uid] = (naoLidas[uid] || 0) + 1;
  await define('chats', p.chatId, {
    ...(lido.tipo === 'grupo' ? { ultimaSistema: false } : { tipo: lido.tipo, publico: lido.tipo !== 'direto' }),
    ...(lido.setor ? { setor: lido.setor } : {}), ...(lido.membros ? { membros: lido.membros } : {}),
    participantes: [...new Set([...(chat?.participantes || []), eu.id])],
    ultimaId: id, ultimaEm: agora, ultimaPrevia: previaDaMensagem(mensagem as unknown as MensagemInterna),
    ultimaDe: eu.id, ultimaDeNome: eu.nome || 'Equipe', naoLidas,
  });
  return { ok: true };
}

/** O grupo na demonstração: as mesmas regras do servidor, em memória. */
async function grupoNaMemoria(
  chatId: string, mudanca: MudancaNoGrupo, chats: ChatInterno[], eu: Pick<Perfil, 'id' | 'nome'>, perfis: Perfil[],
): Promise<Resposta> {
  const id = mudanca.acao === 'criar' ? idDoGrupo(`demo${Date.now().toString(36)}`) : chatId;
  const chat = mudanca.acao === 'criar' ? null : chats.find((c) => c.id === id) || null;
  if (mudanca.acao !== 'criar' && !chat) return { ok: false, erro: 'Esse grupo não existe mais.' };
  const plano = planoDoGrupo(chat, { uid: eu.id, nome: eu.nome || 'Equipe' }, mudanca, perfis);
  if (plano.erro) return { ok: false, erro: plano.erro };
  if (plano.nada) return { ok: true, id };
  const agora = new Date().toISOString();
  const msg = await cria(`chats/${id}/mensagens`, { autorId: eu.id, autorNome: eu.nome || 'Equipe', texto: plano.aviso, criadaEm: agora, sistema: true });
  await define('chats', id, {
    ...(chat ? {} : { tipo: 'grupo', publico: false, criadoEm: agora, participantes: [] }),
    nome: plano.nome, membros: plano.membros, donoId: plano.donoId, naoLidas: naoLidasDoGrupo(chat?.naoLidas, plano, eu.id),
    ultimaId: msg, ultimaEm: agora, ultimaPrevia: plano.aviso, ultimaDe: eu.id, ultimaDeNome: eu.nome || 'Equipe', ultimaSistema: true,
  });
  return { ok: true, id };
}

export type { Doc };
