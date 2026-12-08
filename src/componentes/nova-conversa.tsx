'use client';
/* Chamar um contato que ainda não escreveu (08/12/2026). Dois passos: quem é (celular com
   DDD, nome e, para quem atende mais de um, o setor) e qual modelo aprovado vai. Sem
   janela de 24 horas, só modelo; quem cria a conversa é o servidor, depois de a Meta
   aceitar (/api/conversas/nova). Na simulação, tudo fica em memória. */
import { useState, type FormEvent } from 'react';
import { cria, modoDemo } from '@/lib/dados/fonte';
import { useSessao } from '@/componentes/sessao';
import { Ic } from '@/componentes/icones';
import { EscolheModelo } from '@/componentes/modelos';
import { celularParaChamar } from '@/lib/dominio/contato';
import { celularDaPlanilha } from '@/lib/dominio/disparos';
import { preenche, type ModeloParaEnviar } from '@/lib/dominio/modelos';
import { NOME_SETOR } from '@/lib/dominio/acessos';
import type { Setor } from '@/lib/dominio/tipos';

export function NovaConversa({ setores, aoFechar, aoCriar }: {
  setores: Setor[];
  aoFechar: () => void;
  aoCriar: (conversaId: string, existia: boolean) => void;
}) {
  const { perfil, usuario } = useSessao();
  const [passo, setPasso] = useState<'contato' | 'modelo'>('contato');
  const [telefone, setTelefone] = useState('');
  const [nome, setNome] = useState('');
  const [setor, setSetor] = useState<Setor>(setores.includes('recepcao') ? 'recepcao' : setores[0] || 'recepcao');
  const [erro, setErro] = useState('');

  const numero = celularParaChamar(telefone);

  function segue(e: FormEvent) {
    e.preventDefault();
    if (!numero) { setErro('Escreva o celular com DDD, por exemplo (49) 99123-4567.'); return; }
    setErro('');
    setPasso('modelo');
  }

  async function envia(m: ModeloParaEnviar, valores: string[]) {
    setErro('');
    if (modoDemo) {
      const agora = new Date().toISOString();
      const texto = preenche(m.situacao.corpo, valores);
      const id = await cria('conversas', {
        waId: numero, nome: nome.trim() || celularDaPlanilha(numero), alunoId: null, setor,
        estado: 'aberta', agenteAtivo: false, naoLidas: 0, etiquetas: [], etapa: 'gente',
        ultimaEm: agora, ultimaPreviaTexto: texto, criadaEm: agora,
      });
      await cria('mensagens', {
        conversaId: id, direcao: 'saida', autor: 'humano', autorNome: perfil?.nome || 'Equipe',
        texto, template: m.situacao.nome, ...(m.situacao.respostas.length ? { botoes: m.situacao.respostas } : {}),
        entregueEm: agora, criadaEm: agora,
      });
      aoCriar(id, false);
      return true;
    }
    if (!usuario) return false;
    try {
      const token = await usuario.getIdToken();
      const r = await fetch('/api/conversas/nova', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ telefone: numero, nome: nome.trim(), setor, modelo: m.situacao.id, valores }),
      });
      const resposta = (await r.json()) as { ok?: boolean; erro?: string; conversaId?: string; existia?: boolean };
      if (!r.ok || !resposta.ok || !resposta.conversaId) {
        setErro(resposta.erro || 'Não consegui enviar agora. Tente de novo.');
        return false;
      }
      aoCriar(resposta.conversaId, Boolean(resposta.existia));
      return true;
    } catch {
      setErro('Não consegui falar com o servidor. Confira a internet e tente de novo.');
      return false;
    }
  }

  return (
    <div className="nc-fundo" onClick={(e) => { if (e.target === e.currentTarget) aoFechar(); }}>
      <div className="nc" role="dialog" aria-modal="true" aria-label="Nova conversa">
        {passo === 'contato' ? (
          <form onSubmit={segue}>
            <div className="mdl-h">
              <span className="mdl-t"><b>Nova conversa</b><small>Chame um contato que ainda não escreveu para a escola</small></span>
              <button type="button" className="ib" title="Fechar" aria-label="Fechar" onClick={aoFechar}><Ic n="x" /></button>
            </div>
            <div className="nc-campos">
              <label>
                <span>Celular com DDD</span>
                <input className="cx" type="tel" inputMode="tel" autoComplete="off" autoFocus required
                       placeholder="(49) 99123-4567" value={telefone} maxLength={24}
                       onChange={(e) => setTelefone(e.target.value)} />
              </label>
              <label>
                <span>Nome (opcional)</span>
                <input className="cx" autoComplete="off" placeholder="Como vai aparecer na lista" value={nome}
                       maxLength={80} onChange={(e) => setNome(e.target.value)} />
              </label>
              {setores.length > 1 && (
                <label>
                  <span>Setor que atende</span>
                  <select className="cx" value={setor} onChange={(e) => setSetor(e.target.value as Setor)}>
                    {setores.map((s) => <option key={s} value={s}>{NOME_SETOR[s]}</option>)}
                  </select>
                </label>
              )}
            </div>
            {erro && <p className="nc-erro" role="alert">{erro}</p>}
            <div className="acoes">
              <p className="obs">
                Sem conversa aberta, o WhatsApp só deixa mandar modelo aprovado pela Meta. Quando o contato
                responder, dá para escrever livre.
              </p>
              <button type="submit" className="btn p">Escolher modelo</button>
            </div>
          </form>
        ) : (
          <>
            <div className="nc-para">
              <span>Para <b>{nome.trim() || celularDaPlanilha(numero)}</b>{nome.trim() ? ` · ${celularDaPlanilha(numero)}` : ''} · {NOME_SETOR[setor]}</span>
              <button type="button" className="btn" onClick={() => { setErro(''); setPasso('contato'); }}>Trocar</button>
            </div>
            {erro && <p className="nc-erro" role="alert">{erro}</p>}
            <EscolheModelo nomeDoContato={nome.trim()} janela={false} aoFechar={aoFechar} aoEnviar={envia} />
          </>
        )}
      </div>
    </div>
  );
}
