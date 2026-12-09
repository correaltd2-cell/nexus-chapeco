'use client';
/* O chat interno na casca (09/12/2026): uma escuta só dos chats da pessoa, que alimenta
   o número de não lidas do menu e a tela do chat, e toca o aviso quando chega mensagem
   num chat que não está aberto. O push com o sistema fechado vem do servidor
   (src/lib/chat-interno.ts); aqui é o aviso com o sistema aberto, como o das conversas. */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { assinaChats } from '@/lib/dados/chat-interno';
import { avisoDoChat, naoLidasDe, nomeDoChat, totalNaoLidas, usaOChat, type ChatInterno } from '@/lib/dominio/chat-interno';
import { useSessao } from '@/componentes/sessao';
import { useAvisos } from '@/componentes/preferencias';
import { tocaAviso } from '@/componentes/avisos';
import { assina } from '@/lib/dados/fonte';
import type { Perfil } from '@/lib/dominio/tipos';

/* ---------- o que a casca sabe dos chats ---------- */
let chats: ChatInterno[] = [];
let carregou = false;
const ouvintes = new Set<() => void>();
const muda = (novos: ChatInterno[]) => { chats = novos; carregou = true; ouvintes.forEach((f) => f()); };
const ouve = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
const VAZIO: ChatInterno[] = [];

/** Os chats da pessoa (canais, diretos e grupos), ao vivo; null enquanto a primeira leitura não chega. */
export function useChatsDaEquipe(): ChatInterno[] | null {
  return useSyncExternalStore(ouve, () => (carregou ? chats : null), () => null);
}

/** O chat aberto na tela agora (a tela do chat conta), para não tocar o aviso dele. */
let chatNaTela: string | null = null;
export const marcaChatNaTela = (id: string | null) => { chatNaTela = id; };

/** O número do menu. */
export function NaoLidasDoChat() {
  const { perfil } = useSessao();
  const lista = useSyncExternalStore(ouve, () => chats, () => VAZIO);
  const n = perfil ? totalNaoLidas(lista, perfil.id) : 0;
  if (!n) return null;
  return <span className="nav-badge num" aria-label={`${n} não lidas no chat interno`}>{n > 99 ? '99+' : n}</span>;
}

/** Montado uma vez na casca: ouve os chats e avisa. */
export function ChatNaCasca() {
  const { perfil } = useSessao();
  const [preferencia] = useAvisos();
  const antes = useRef<Map<string, number> | null>(null);
  const perfis = useRef<Pick<Perfil, 'id' | 'nome'>[]>([]);
  const uid = perfil && usaOChat(perfil.papel) ? perfil.id : '';
  const quer = useRef(preferencia);
  useEffect(() => { quer.current = preferencia; }, [preferencia]);

  useEffect(() => {
    if (!uid) return;
    return assina('perfis', (docs) => { perfis.current = docs as unknown as Perfil[]; });
  }, [uid]);

  useEffect(() => {
    if (!uid) { muda([]); return; }
    antes.current = null;
    carregou = false;
    return assinaChats(uid, (lista) => {
      const anterior = antes.current;
      antes.current = new Map(lista.map((c) => [c.id, naoLidasDe(c, uid)]));
      muda(lista);
      if (!anterior || quer.current !== 'ligados') return;
      for (const c of lista) {
        const agora = naoLidasDe(c, uid);
        if (agora <= (anterior.get(c.id) || 0) || c.ultimaDe === uid) continue;
        if (document.visibilityState === 'visible' && chatNaTela === c.id) continue;   /* já está lendo */
        const nome = nomeDoChat(c.id, uid, perfis.current, c);
        tocaAviso(avisoDoChat(c.id, nome, c.ultimaSistema ? '' : c.ultimaDeNome || 'Equipe', c.ultimaPrevia || ''));
      }
    }, () => muda([]));
  }, [uid]);

  return null;
}
