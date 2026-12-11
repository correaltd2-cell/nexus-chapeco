'use client';
/* Saiu versão nova do sistema? (11/12/2026, depois de o Nathan ver "Não consegui enviar"
   com o modelo saindo de verdade: o aplicativo dele estava aberto desde antes da
   publicação, com a tela antiga falando com o servidor novo.)
   Desde 09/12 o aplicativo instalado fica aberto e conectado por dias, então a tela
   pergunta ao servidor qual é a versão no ar (/api/versao) ao abrir, a cada 5 minutos e
   quando volta para a frente. Com versão nova: a faixa com Atualizar e, se o sistema
   ficou pelo menos 1 minuto em segundo plano, recarrega sozinho ao voltar (ninguém está
   no meio de uma mensagem nessa hora). Sem versão (na máquina de quem programa), nada. */
import { useEffect, useState } from 'react';

const ESTA = process.env.NEXT_PUBLIC_VERSAO || '';
const A_CADA = 5 * 60_000;
const FORA_POR = 60_000;

export default function NovaVersao() {
  const [nova, setNova] = useState(false);

  useEffect(() => {
    if (!ESTA) return;
    let temNova = false;
    let foiParaTrasEm = 0;
    async function confere() {
      try {
        const r = await fetch('/api/versao', { cache: 'no-store' });
        const { versao } = (await r.json()) as { versao?: string };
        if (versao && versao !== ESTA) { temNova = true; setNova(true); }
      } catch { /* sem internet agora: confere na próxima */ }
    }
    function mudouAVista() {
      if (document.visibilityState === 'hidden') { foiParaTrasEm = Date.now(); return; }
      if (temNova && foiParaTrasEm && Date.now() - foiParaTrasEm >= FORA_POR) { window.location.reload(); return; }
      void confere();
    }
    void confere();
    const relogio = window.setInterval(() => void confere(), A_CADA);
    document.addEventListener('visibilitychange', mudouAVista);
    return () => { window.clearInterval(relogio); document.removeEventListener('visibilitychange', mudouAVista); };
  }, []);

  if (!nova) return null;
  return (
    <div className="fita-versao" role="status">
      <span>Saiu uma versão nova do sistema.</span>
      <button type="button" onClick={() => window.location.reload()}>Atualizar</button>
    </div>
  );
}
