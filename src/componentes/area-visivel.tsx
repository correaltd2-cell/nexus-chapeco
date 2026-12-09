'use client';
/* A casca do celular do tamanho da área que se vê (09/12/2026, pedido do cliente:
   "segure a barra de escrever fixa embaixo para não ficar subindo").
   No iPhone, e mais ainda no aplicativo instalado, o teclado não encolhe a página: ele
   cobre a parte de baixo, e o navegador empurra a tela inteira para cima para mostrar o
   campo, levando o alto da conversa junto e às vezes deixando ela deslocada depois que o
   teclado fecha. Aqui a casca (.app) ganha a altura e o topo da área visível
   (visualViewport), então a barra de escrever fica logo acima do teclado e o alto da
   conversa continua no lugar. O CSS só usa isso no celular (globals.css, "área visível").
   Com zoom de pinça a conta não vale (a área encolhe de propósito): volta ao normal. */
import { useEffect } from 'react';

const CAMPOS = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=file]), textarea, [contenteditable="true"]';

export default function AreaVisivel() {
  useEffect(() => {
    const vv = window.visualViewport;
    const raiz = document.documentElement;
    if (!vv) return;
    let quadro = 0;

    const ajusta = () => {
      quadro = 0;
      if (Math.abs(vv.scale - 1) > 0.01) {
        raiz.style.removeProperty('--altura-visivel');
        raiz.style.removeProperty('--topo-visivel');
        return;
      }
      raiz.style.setProperty('--altura-visivel', `${Math.round(vv.height)}px`);
      raiz.style.setProperty('--topo-visivel', `${Math.max(0, Math.round(vv.pageTop))}px`);
    };
    const pede = () => { if (!quadro) quadro = requestAnimationFrame(ajusta); };

    /* escrevendo num campo: as abas de baixo saem, para a barra de escrever encostar no teclado */
    const foco = () => {
      const el = document.activeElement;
      raiz.classList.toggle('escrevendo', Boolean(el && el.matches(CAMPOS)));
      pede();
    };

    ajusta();
    vv.addEventListener('resize', pede);
    vv.addEventListener('scroll', pede);
    window.addEventListener('scroll', pede, { passive: true });
    document.addEventListener('focusin', foco);
    document.addEventListener('focusout', foco);
    return () => {
      if (quadro) cancelAnimationFrame(quadro);
      vv.removeEventListener('resize', pede);
      vv.removeEventListener('scroll', pede);
      window.removeEventListener('scroll', pede);
      document.removeEventListener('focusin', foco);
      document.removeEventListener('focusout', foco);
      raiz.style.removeProperty('--altura-visivel');
      raiz.style.removeProperty('--topo-visivel');
      raiz.classList.remove('escrevendo');
    };
  }, []);
  return null;
}
