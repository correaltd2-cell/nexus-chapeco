'use client';
/* Respostas rápidas (04/12/2026): a lista que abre com "/" na caixa de escrever e o
   cadastro delas (na própria conversa, em "Gerenciar", e em Configurações). As regras
   moram em src/lib/dominio/respostas.ts; quem grava é /api/respostas (na demonstração,
   a base em memória). O texto ganha emoji pelo mesmo seletor da caixa de escrever
   (08/12/2026). */
import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { define, modoDemo } from '@/lib/dados/fonte';
import { useSessao } from '@/componentes/sessao';
import { Ic } from '@/componentes/icones';
import { avisa } from '@/componentes/aviso';
import { SeletorDeEmojis } from '@/componentes/emojis';
import { insereNoCursor } from '@/lib/dominio/emojis';
import {
  ID_DAS_RESPOSTAS, TAMANHO_DO_ATALHO, TAMANHO_DO_TEXTO, comResposta, filtraRespostas, limpaAtalho, preencheResposta,
  problemaDaResposta, semResposta, type RespostaRapida,
} from '@/lib/dominio/respostas';

type Pedido = { acao: 'salvar'; id?: string; atalho: string; texto: string } | { acao: 'apagar'; id: string };

/** Grava pelo servidor (ou na base da demonstração). Devolve o erro, ou vazio. */
function useGravaRespostas(lista: RespostaRapida[]) {
  const { usuario, perfil } = useSessao();
  return async (p: Pedido): Promise<string> => {
    if (modoDemo) {
      if (p.acao === 'salvar') {
        const problema = problemaDaResposta(p, lista);
        if (problema) return problema;
      }
      const nova = p.acao === 'apagar'
        ? semResposta(lista, p.id)
        : comResposta(lista, p, perfil?.nome || 'Você', new Date().toISOString(), `d${Date.now()}`);
      await define('config', ID_DAS_RESPOSTAS, { itens: nova });
      return '';
    }
    if (!usuario) return 'Faça login de novo.';
    try {
      const token = await usuario.getIdToken();
      const r = await fetch('/api/respostas', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify(p),
      });
      const resposta = (await r.json()) as { ok?: boolean; erro?: string };
      return r.ok && resposta.ok ? '' : resposta.erro || 'Não consegui salvar agora.';
    } catch {
      return 'Não consegui falar com o servidor. Confira a internet e tente de novo.';
    }
  };
}

/* o clique na lista não pode tirar o cursor da caixa de escrever */
const naoTiraOFoco = (e: MouseEvent) => e.preventDefault();

/** A lista que aparece em cima da caixa quando a pessoa digita "/". */
export function MenuDeRespostas({ itens, termo, ativo, primeiroNome, aoMarcar, aoEscolher, aoGerenciar }: {
  itens: RespostaRapida[]; termo: string; ativo: number; primeiroNome: string;
  aoMarcar: (i: number) => void; aoEscolher: (r: RespostaRapida) => void; aoGerenciar: (novoAtalho?: string) => void;
}) {
  useEffect(() => {
    document.getElementById(`rr-op-${ativo}`)?.scrollIntoView({ block: 'nearest' });
  }, [ativo]);
  const novo = limpaAtalho(termo);
  return (
    <div className="rr-menu" aria-label="Respostas rápidas">
      <div className="rr-cab">
        <b>Respostas rápidas</b>
        <small>↑ ↓ escolhe, Enter põe na caixa, Esc fecha</small>
        <button type="button" className="tx-btn" onMouseDown={naoTiraOFoco} onClick={() => aoGerenciar()}>Gerenciar</button>
      </div>
      {itens.length ? (
        <div className="rr-lista" role="listbox" id="rr-lista" aria-label="Respostas rápidas">
          {itens.map((r, i) => (
            <div key={r.id} id={`rr-op-${i}`} role="option" aria-selected={i === ativo}
                 className={i === ativo ? 'rr-it at' : 'rr-it'}
                 onMouseDown={naoTiraOFoco} onMouseMove={() => { if (i !== ativo) aoMarcar(i); }} onClick={() => aoEscolher(r)}>
              <b>/{r.atalho}</b>
              {/* já com o nome do contato, como vai ficar na caixa */}
              <span>{preencheResposta(r.texto, primeiroNome)}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="rr-vazio">
          Nenhuma resposta com /{termo}.{' '}
          <button type="button" className="tx-btn" onMouseDown={naoTiraOFoco} onClick={() => aoGerenciar(novo)}>
            {novo ? `Criar /${novo}` : 'Criar uma resposta'}
          </button>
        </p>
      )}
    </div>
  );
}

/** O cadastro: a lista com busca, mudar e apagar, e o formulário. */
export function CadastroDeRespostas({ itens, novoAtalho, podeMexer }: {
  itens: RespostaRapida[]; novoAtalho?: string; podeMexer: boolean;
}) {
  const grava = useGravaRespostas(itens);
  const [editando, setEditando] = useState<string | null>(null);
  const [atalho, setAtalho] = useState(novoAtalho || '');
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState('');
  const [indo, setIndo] = useState(false);
  const [busca, setBusca] = useState('');
  const [apagando, setApagando] = useState<string | null>(null);
  const vistas = useMemo(() => (busca.trim() ? filtraRespostas(itens, busca) : itens), [itens, busca]);
  const [aberto, setAberto] = useState(Boolean(novoAtalho));
  const [comEmojis, setComEmojis] = useState(false);
  const caixa = useRef<HTMLTextAreaElement>(null);
  /* onde estava o cursor do texto, para o emoji entrar ali mesmo depois de buscar */
  const cursor = useRef<[number, number] | null>(null);

  function limpa() { setEditando(null); setAtalho(''); setTexto(''); setErro(''); setAberto(false); setComEmojis(false); cursor.current = null; }
  function muda(r: RespostaRapida) { setEditando(r.id); setAtalho(r.atalho); setTexto(r.texto); setErro(''); setAberto(true); cursor.current = null; }

  function poeEmoji(e: string) {
    const el = caixa.current;
    const atual = el ? el.value : texto;
    const [inicio, fim] = cursor.current || [atual.length, atual.length];
    const novo = insereNoCursor(atual, inicio, fim, e);
    setTexto(novo.texto);
    cursor.current = [novo.cursor, novo.cursor];
    if (el && document.activeElement === el) requestAnimationFrame(() => el.setSelectionRange(novo.cursor, novo.cursor));
  }

  async function salva(e: FormEvent) {
    e.preventDefault();
    const pedido = { id: editando || undefined, atalho, texto };
    const problema = problemaDaResposta(pedido, itens);
    if (problema) { setErro(problema); return; }
    setIndo(true);
    const falha = await grava({ acao: 'salvar', ...pedido });
    setIndo(false);
    if (falha) { setErro(falha); return; }
    avisa(editando ? `/${limpaAtalho(atalho)} mudada` : `/${limpaAtalho(atalho)} criada`);
    limpa();
  }

  async function apaga(r: RespostaRapida) {
    if (apagando !== r.id) { setApagando(r.id); return; }
    setApagando(null);
    const falha = await grava({ acao: 'apagar', id: r.id });
    if (falha) avisa(falha); else avisa(`/${r.atalho} apagada`);
    if (editando === r.id) limpa();
  }

  return (
    <div className="rr-cad">
      {podeMexer && (aberto ? (
        <form className="rr-form" onSubmit={(e) => void salva(e)}>
          <div className="rr-form-l">
            <label className="cmp-l" htmlFor="rr-atalho">Atalho</label>
            <span className="rr-atalho-cx">
              <span aria-hidden="true">/</span>
              <input id="rr-atalho" className="cx" value={atalho} maxLength={TAMANHO_DO_ATALHO + 1} autoComplete="off"
                     placeholder="horario" autoFocus={!editando}
                     onChange={(e) => setAtalho(limpaAtalho(e.target.value))} />
            </span>
          </div>
          <div className="rr-form-l">
            <label className="cmp-l" htmlFor="rr-texto">Texto</label>
            <textarea id="rr-texto" ref={caixa} className="cx" rows={4} value={texto} maxLength={TAMANHO_DO_TEXTO}
                      placeholder="O texto que vai para a caixa de escrever"
                      onSelect={(e) => { cursor.current = [e.currentTarget.selectionStart, e.currentTarget.selectionEnd]; }}
                      onChange={(e) => { setTexto(e.target.value); cursor.current = [e.target.selectionStart, e.target.selectionEnd]; }} />
            <div className="rr-ferr">
              <button type="button" className={comEmojis ? 'btn rr-emo at' : 'btn rr-emo'} aria-expanded={comEmojis}
                      onMouseDown={(e) => e.preventDefault()} onClick={() => setComEmojis((v) => !v)}>
                <Ic n="emoji" />{comEmojis ? 'Fechar emojis' : 'Emojis'}
              </button>
              <p className="obs">Escreva {'{primeiro_nome}'} onde vai o nome do contato. O texto vai para a caixa, e quem envia é você.</p>
            </div>
            {comEmojis && (
              <div className="rr-emojis" role="dialog" aria-label="Emojis para o texto">
                <SeletorDeEmojis aoEmoji={poeEmoji} />
              </div>
            )}
          </div>
          {erro && <p className="erro" role="alert">{erro}</p>}
          <div className="acoes">
            <button type="button" className="btn" onClick={limpa} disabled={indo}>Cancelar</button>
            <button type="submit" className="btn p" disabled={indo}>{indo ? 'Salvando...' : editando ? 'Salvar mudança' : 'Criar resposta'}</button>
          </div>
        </form>
      ) : (
        <button type="button" className="btn p rr-nova" onClick={() => { limpa(); setAberto(true); }}>
          <Ic n="mais" />Nova resposta rápida
        </button>
      ))}

      {itens.length > 8 && (
        <label className="rr-busca">
          <Ic n="busca" />
          <input value={busca} placeholder="Buscar pelo atalho ou pelo texto" aria-label="Buscar resposta rápida"
                 onChange={(e) => setBusca(e.target.value)} />
        </label>
      )}

      {vistas.length ? (
        <ul className="rr-itens">
          {vistas.map((r) => (
            <li key={r.id} className={editando === r.id ? 'at' : undefined}>
              <span className="rr-co">
                <b>/{r.atalho}</b>
                <span>{r.texto}</span>
                {(r.mexidaPor || r.criadaPor) && <small>{r.mexidaPor ? `mudada por ${r.mexidaPor}` : `criada por ${r.criadaPor}`}</small>}
              </span>
              {podeMexer && (
                <span className="rr-bts">
                  <button type="button" className="btn" onClick={() => muda(r)}>Mudar</button>
                  <button type="button" className={apagando === r.id ? 'btn perigo' : 'btn'} onBlur={() => setApagando(null)}
                          onClick={() => void apaga(r)}>
                    {apagando === r.id ? 'Confirmar' : 'Apagar'}
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="vz">{busca.trim() ? 'Nenhuma resposta com essa busca.' : 'Nenhuma resposta rápida ainda. Crie a primeira: o atalho é o que vem depois do /.'}</p>
      )}
    </div>
  );
}

/** O cadastro aberto por cima da conversa ("Gerenciar" na lista do "/"). */
export function JanelaDeRespostas({ itens, novoAtalho, podeMexer, aoFechar }: {
  itens: RespostaRapida[]; novoAtalho?: string; podeMexer: boolean; aoFechar: () => void;
}) {
  useEffect(() => {
    const fecha = (e: KeyboardEvent) => { if (e.key === 'Escape') aoFechar(); };
    window.addEventListener('keydown', fecha);
    return () => window.removeEventListener('keydown', fecha);
  }, [aoFechar]);
  return (
    <div className="mod" onMouseDown={(e) => { if (e.target === e.currentTarget) aoFechar(); }}>
      <div className="mod-c rr-mod" role="dialog" aria-modal="true" aria-label="Respostas rápidas">
        <header className="rr-mod-h">
          <span>
            <b>Respostas rápidas</b>
            <small>Na conversa, digite / e o atalho. Valem para toda a equipe.</small>
          </span>
          <button type="button" className="ib" aria-label="Fechar" onClick={aoFechar}><Ic n="x" /></button>
        </header>
        <CadastroDeRespostas itens={itens} novoAtalho={novoAtalho} podeMexer={podeMexer} />
      </div>
    </div>
  );
}
