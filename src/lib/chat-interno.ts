/* O chat interno no servidor (09/12/2026): grava a mensagem, conta as não lidas de quem
   recebe e manda o aviso no aparelho. Pelo banco, ninguém grava em `chats` (as regras
   recusam): tudo passa pela rota /api/chat-interno, que confere quem chamou.
   As regras puras (quem lê, quem é avisado, o que a mensagem leva) moram em
   src/lib/dominio/chat-interno.ts. */
import 'server-only';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { adminArquivos } from '@/lib/firebase/admin';
import { mandaAviso } from '@/lib/avisos';
import { veSetor } from '@/lib/dominio/acessos';
import {
  avisoDoChat, leArquivo, leContato, leIdDoChat, limpaTexto, nomeDoChat, podeLerChat, podeMexer, previaDaMensagem,
  problemaDaMensagem, quemRecebe, retratoDaConversa,
  type ChatInterno, type ConversaNoChat, type MensagemInterna,
} from '@/lib/dominio/chat-interno';
import type { Conversa, Papel, Perfil, Setor } from '@/lib/dominio/tipos';

export interface QuemChama { uid: string; papel: Papel; nome: string; setores: Setor[] }

export interface PedidoDeMensagem {
  chatId: string;
  texto?: string;
  conversaId?: string;
  contato?: unknown;
  arquivo?: unknown;
}

type Resultado = { erro: string; status?: number } | { erro: ''; id: string };

const NAO_PODE = { erro: 'Você não participa desse chat.', status: 403 };

/** O documento do chat, do jeito que a lista da tela pede (publico, membros). */
function baseDoChat(chatId: string) {
  const lido = leIdDoChat(chatId);
  if (!lido) return null;
  if (lido.tipo === 'direto') return { tipo: 'direto', publico: false, membros: lido.membros };
  if (lido.tipo === 'setor') return { tipo: 'setor', publico: true, setor: lido.setor };
  return { tipo: 'geral', publico: true };
}

export async function mandaNoChat(bd: Firestore, quem: QuemChama, pedido: PedidoDeMensagem): Promise<Resultado> {
  const chatId = String(pedido.chatId || '');
  if (!podeLerChat(quem.uid, quem.papel, chatId)) return NAO_PODE;
  const base = baseDoChat(chatId);
  if (!base) return NAO_PODE;

  const texto = limpaTexto(pedido.texto);
  const contato = pedido.contato ? leContato(pedido.contato) : null;
  if (pedido.contato && !contato) return { erro: 'O número do contato não parece um celular daqui. Confira o DDD.' };
  const arquivo = pedido.arquivo ? leArquivo(chatId, pedido.arquivo) : null;
  if (pedido.arquivo && !arquivo) return { erro: 'O arquivo não chegou inteiro. Anexe de novo.' };

  /* a conversa vai como retrato, e só se quem manda pode ver aquela conversa */
  let conversa: ConversaNoChat | null = null;
  if (pedido.conversaId) {
    const snap = await bd.doc(`conversas/${String(pedido.conversaId)}`).get();
    if (!snap.exists) return { erro: 'Essa conversa não existe mais.' };
    const c = { ...(snap.data() as Conversa), id: snap.id };
    if (!veSetor(quem.papel, quem.setores, c.setor)) return { erro: 'Essa conversa é de um setor que você não atende.', status: 403 };
    conversa = retratoDaConversa(c);
  }

  const problema = problemaDaMensagem({ texto, conversa, contato, arquivo });
  if (problema) return { erro: problema };

  const agora = new Date().toISOString();
  const mensagem: Omit<MensagemInterna, 'id'> = {
    autorId: quem.uid, autorNome: quem.nome || 'Equipe', texto, criadaEm: agora,
    ...(conversa ? { conversa } : {}), ...(contato ? { contato } : {}), ...(arquivo ? { arquivo } : {}),
  };

  const chatRef = bd.doc(`chats/${chatId}`);
  const [chatSnap, perfisSnap] = await Promise.all([chatRef.get(), bd.collection('perfis').where('ativo', '==', true).get()]);
  const chat = (chatSnap.data() || {}) as ChatInterno;
  const perfis = perfisSnap.docs.map((d) => ({ ...(d.data() as Perfil), id: d.id }));
  const recebem = quemRecebe(chatId, quem.uid, perfis, chat.participantes || []);

  const msgRef = chatRef.collection('mensagens').doc();
  const previa = previaDaMensagem(mensagem);
  const naoLidas: Record<string, unknown> = { [quem.uid]: 0 };
  for (const uid of recebem) naoLidas[uid] = FieldValue.increment(1);
  const lote = bd.batch();
  lote.set(msgRef, mensagem);
  lote.set(chatRef, {
    ...base,
    participantes: FieldValue.arrayUnion(quem.uid),
    ultimaId: msgRef.id, ultimaEm: agora, ultimaPrevia: previa, ultimaDe: quem.uid, ultimaDeNome: mensagem.autorNome,
    naoLidas,
  }, { merge: true });
  await lote.commit();

  /* o aviso no aparelho não segura a resposta se falhar */
  try {
    const nome = nomeDoChat(chatId, recebem[0] || '', perfis);
    await mandaAviso(bd, recebem, avisoDoChat(chatId, nome, mensagem.autorNome, previa));
  } catch (e) {
    console.error('[chat-interno] aviso', chatId, e instanceof Error ? e.message : e);
  }
  return { erro: '', id: msgRef.id };
}

/** Abriu o chat: zera as não lidas desta pessoa. */
export async function marcaLido(bd: Firestore, quem: QuemChama, chatId: string): Promise<Resultado> {
  if (!podeLerChat(quem.uid, quem.papel, chatId)) return NAO_PODE;
  const ref = bd.doc(`chats/${chatId}`);
  const snap = await ref.get();
  if (!snap.exists) return { erro: '', id: '' };
  await ref.update({ [`naoLidas.${quem.uid}`]: 0 });
  return { erro: '', id: '' };
}

/** Quem escreveu muda o texto ou apaga. A apagada fica como "Mensagem apagada". */
export async function mexeNaMensagem(
  bd: Firestore, quem: QuemChama, chatId: string, mensagemId: string, acao: 'editar' | 'apagar', textoNovo?: string,
): Promise<Resultado> {
  if (!podeLerChat(quem.uid, quem.papel, chatId)) return NAO_PODE;
  const chatRef = bd.doc(`chats/${chatId}`);
  const ref = chatRef.collection('mensagens').doc(String(mensagemId || 'x'));
  const snap = await ref.get();
  if (!snap.exists) return { erro: 'Essa mensagem não existe mais.' };
  const m = { ...(snap.data() as MensagemInterna), id: snap.id };
  if (!podeMexer(m, quem.uid)) return { erro: 'Só quem escreveu muda ou apaga a mensagem.', status: 403 };

  const agora = new Date().toISOString();
  let campos: Record<string, unknown>;
  let previa: string;
  if (acao === 'editar') {
    const texto = limpaTexto(textoNovo);
    const problema = problemaDaMensagem({ ...m, texto });
    if (problema) return { erro: problema };
    if (texto === m.texto) return { erro: '', id: m.id };
    campos = { texto, editadaEm: agora };
    previa = previaDaMensagem({ ...m, texto });
  } else {
    campos = {
      apagada: true, texto: '', editadaEm: agora,
      conversa: FieldValue.delete(), contato: FieldValue.delete(), arquivo: FieldValue.delete(),
    };
    previa = previaDaMensagem({ texto: '', apagada: true });
    if (m.arquivo?.caminho) {
      try { await adminArquivos().bucket().file(m.arquivo.caminho).delete({ ignoreNotFound: true }); } catch (e) {
        console.error('[chat-interno] apagar arquivo', e instanceof Error ? e.message : e);
      }
    }
  }
  const lote = bd.batch();
  lote.update(ref, campos);
  const chat = (await chatRef.get()).data() as ChatInterno | undefined;
  if (chat?.ultimaId === m.id) lote.update(chatRef, { ultimaPrevia: previa });
  await lote.commit();
  return { erro: '', id: m.id };
}
