'use client';
/* A lista de mensagens que fica no fim quando a área encolhe (o teclado abriu, a caixa de
   escrever cresceu): se a pessoa estava lendo o fim, continua no fim; se tinha subido para
   ler coisa antiga, fica onde estava. Rola só a própria lista, nunca a página: o
   scrollIntoView rolava também a tela inteira no iPhone e a barra de escrever "subia". */
import { useEffect, type RefObject } from 'react';

const PERTO = 80;

export function rolaParaOFim(el: HTMLElement | null) {
  if (el) el.scrollTop = el.scrollHeight;
}

/** `chave` muda quando a lista troca (outra conversa aberta), para ouvir o elemento novo. */
export function useFicaNoFim(ref: RefObject<HTMLElement | null>, chave: unknown) {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let noFim = true;
    const olha = () => { noFim = el.scrollHeight - el.scrollTop - el.clientHeight < PERTO; };
    const obs = new ResizeObserver(() => { if (noFim) rolaParaOFim(el); });
    el.addEventListener('scroll', olha, { passive: true });
    obs.observe(el);
    return () => { el.removeEventListener('scroll', olha); obs.disconnect(); };
  }, [ref, chave]);
}
