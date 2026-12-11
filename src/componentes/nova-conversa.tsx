'use client';
/* Chamar um contato que ainda não escreveu (08/12/2026). Dois passos: quem é (o aluno da
   base, buscado pelo nome, ou o celular com DDD; e, para quem atende mais de um, o setor)
   e qual modelo aprovado vai. Sem janela de 24 horas, só modelo; quem cria a conversa é o
   servidor, depois de a Meta aceitar (/api/conversas/nova). Na simulação, tudo fica em
   memória e a base é a de mentira. */
import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { cria, modoDemo } from '@/lib/dados/fonte';
import { CONTATOS_DA_BASE } from '@/lib/dados/exemplo';
import { buscaNaBase, chaveDoCelular } from '@/lib/dominio/nomes-dos-contatos';
import { useSessao } from '@/componentes/sessao';
import { Ic } from '@/componentes/icones';
import { EscolheModelo } from '@/componentes/modelos';
import { celularParaChamar } from '@/lib/dominio/contato';
import { iniciais } from '@/lib/dominio/formato';
import { celularDaPlanilha } from '@/lib/dominio/disparos';
import { preenche, type ModeloParaEnviar } from '@/lib/dominio/modelos';
import { NOME_SETOR } from '@/lib/dominio/acessos';
import type { Setor } from '@/lib/dominio/tipos';

interface DaBase { chave: string; nome: string }

export function NovaConversa({ setores, aoFechar, aoCriar, inicial }: {
  setores: Setor[];
  aoFechar: () => void;
  /* foraDaLista: o número já conversa com um setor que a pessoa não atende; o modelo foi
     nessa conversa, que continua lá (e não abre aqui). trouxe: a conversa estava com outro
     setor e veio para o de quem chamou */
  aoCriar: (conversaId: string, existia: boolean, foraDaLista?: string, trouxe?: string) => void;
  /* o número e o nome que já vêm preenchidos (o cartão de contato que chegou na conversa) */
  inicial?: { numero: string; nome: string };
}) {
  const { perfil, usuario } = useSessao();
  const [passo, setPasso] = useState<'contato' | 'modelo'>('contato');
  /* a base de alunos (Configurações, Nomes dos contatos): null enquanto carrega */
  const [base, setBase] = useState<DaBase[] | null>(modoDemo ? CONTATOS_DA_BASE : null);
  const [baseFalhou, setBaseFalhou] = useState(false);
  const [texto, setTexto] = useState(inicial ? celularDaPlanilha(inicial.numero) || inicial.numero : '');
  const [escolhido, setEscolhido] = useState<DaBase | null>(null);
  const [ativo, setAtivo] = useState(0);
  const [nome, setNome] = useState(inicial?.nome || '');
  const [setor, setSetor] = useState<Setor>(setores.includes('recepcao') ? 'recepcao' : setores[0] || 'recepcao');
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (modoDemo || !usuario) return;
    let vivo = true;
    (async () => {
      try {
        const token = await usuario.getIdToken();
        const r = await fetch('/api/contatos', { headers: { authorization: `Bearer ${token}` } });
        const j = (await r.json()) as { ok?: boolean; contatos?: DaBase[] };
        if (!vivo) return;
        if (r.ok && j.ok && Array.isArray(j.contatos)) setBase(j.contatos);
        else setBaseFalhou(true);
      } catch {
        if (vivo) setBaseFalhou(true);
      }
    })();
    return () => { vivo = false; };
  }, [usuario]);

  const sugestoes = !escolhido && base ? buscaNaBase(base, texto) : [];
  const digitado = escolhido ? '' : celularParaChamar(texto);
  /* o celular escrito à mão que já está na base vem com o nome dela */
  const doNumero = digitado && base ? base.find((c) => c.chave === chaveDoCelular(digitado)) : undefined;
  const numero = escolhido ? celularParaChamar(escolhido.chave) || escolhido.chave : digitado;
  /* o número que está na base vai com o nome dela, como numa conversa nova que chega */
  const nomeFinal = escolhido ? escolhido.nome : doNumero?.nome || nome.trim() || '';
  const aberta = sugestoes.length > 0;

  function escolhe(c: DaBase) {
    setEscolhido(c);
    setErro('');
    /* quem atende um setor só já vai para o modelo */
    if (setores.length <= 1) setPasso('modelo');
  }

  function troca() {
    setEscolhido(null);
    setTexto('');
    setAtivo(0);
    setErro('');
  }

  function teclas(e: KeyboardEvent<HTMLInputElement>) {
    if (!aberta) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setAtivo((i) => Math.min(i + 1, sugestoes.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAtivo((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); escolhe(sugestoes[Math.min(ativo, sugestoes.length - 1)]); }
    else if (e.key === 'Escape') { e.preventDefault(); setTexto(''); setAtivo(0); }
  }

  function segue(e: FormEvent) {
    e.preventDefault();
    if (!numero) {
      setErro(texto.trim()
        ? 'Escolha o aluno na lista ou escreva o celular com DDD, por exemplo (49) 99123-4567.'
        : 'Busque o aluno pelo nome ou escreva o celular com DDD.');
      return;
    }
    setErro('');
    setPasso('modelo');
  }

  let dica = '';
  if (!escolhido) {
    if (baseFalhou) dica = 'Não consegui carregar a lista dos alunos agora. Escreva o celular com DDD.';
    else if (!base) dica = 'Carregando a lista dos alunos…';
    else if (!base.length) dica = 'A lista dos alunos aparece aqui quando a administração subir a planilha em Configurações, Nomes dos contatos. Por enquanto, escreva o celular com DDD.';
    else if (texto.trim() && !aberta && !digitado) dica = 'Nenhum aluno com esse nome na base. Confira o nome ou escreva o celular com DDD.';
  }

  async function envia(m: ModeloParaEnviar, valores: string[]) {
    setErro('');
    if (modoDemo) {
      const agora = new Date().toISOString();
      const texto = preenche(m.situacao.corpo, valores);
      const id = await cria('conversas', {
        waId: numero, nome: nomeFinal || celularDaPlanilha(numero), alunoId: null, setor,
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
        body: JSON.stringify({ telefone: numero, nome: nomeFinal, setor, modelo: m.situacao.id, valores }),
      });
      const resposta = (await r.json()) as { ok?: boolean; erro?: string; conversaId?: string; existia?: boolean; foraDaLista?: string; trouxe?: string };
      if (!r.ok || !resposta.ok || (!resposta.conversaId && !resposta.foraDaLista)) {
        setErro(resposta.erro || 'Não consegui enviar agora. Tente de novo.');
        return false;
      }
      aoCriar(resposta.conversaId || '', Boolean(resposta.existia), resposta.foraDaLista, resposta.trouxe);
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
              <span className="mdl-t"><b>Nova conversa</b><small>Chame um aluno ou um contato que ainda não escreveu para a escola</small></span>
              <button type="button" className="ib" title="Fechar" aria-label="Fechar" onClick={aoFechar}><Ic n="x" /></button>
            </div>
            <div className="nc-campos">
              {escolhido ? (
                <div className="nc-escolhido">
                  <span className="nc-av" aria-hidden="true">{iniciais(escolhido.nome)}</span>
                  <span className="nc-quem"><b>{escolhido.nome}</b><small className="num">{celularDaPlanilha(escolhido.chave)}</small></span>
                  <button type="button" className="btn" onClick={troca}>Trocar</button>
                </div>
              ) : (
                <div className="nc-busca">
                  <label htmlFor="nc-texto"><span>Aluno ou celular</span></label>
                  <input id="nc-texto" className="cx" autoComplete="off" autoFocus spellCheck={false}
                         placeholder="Busque pelo nome ou escreva o celular com DDD" value={texto} maxLength={80}
                         role="combobox" aria-autocomplete="list" aria-expanded={aberta} aria-controls="nc-sug"
                         aria-activedescendant={aberta ? `nc-sug-${Math.min(ativo, sugestoes.length - 1)}` : undefined}
                         onChange={(e) => { setTexto(e.target.value); setAtivo(0); setErro(''); }}
                         onKeyDown={teclas} />
                  {aberta && (
                    <ul id="nc-sug" className="nc-sug" role="listbox" aria-label="Alunos da base">
                      {sugestoes.map((c, i) => (
                        <li key={c.chave} id={`nc-sug-${i}`} role="option" aria-selected={i === ativo}
                            className={i === ativo ? 'at' : undefined}
                            onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setAtivo(i)}
                            onClick={() => escolhe(c)}>
                          <span>{c.nome}</span>
                          <small className="num">{celularDaPlanilha(c.chave)}</small>
                        </li>
                      ))}
                    </ul>
                  )}
                  {dica && <p className="nc-dica">{dica}</p>}
                </div>
              )}
              {!escolhido && digitado && !aberta && (
                doNumero ? (
                  <p className="nc-dica">Este número é de <b>{doNumero.nome}</b>, da base de alunos.</p>
                ) : (
                  <label>
                    <span>Nome (opcional)</span>
                    <input className="cx" autoComplete="off" placeholder="Como vai aparecer na lista" value={nome}
                           maxLength={80} onChange={(e) => setNome(e.target.value)} />
                  </label>
                )
              )}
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
              <span>Para <b>{nomeFinal || celularDaPlanilha(numero)}</b>{nomeFinal ? ` · ${celularDaPlanilha(numero)}` : ''} · {NOME_SETOR[setor]}</span>
              <button type="button" className="btn" onClick={() => { setErro(''); setPasso('contato'); }}>Trocar</button>
            </div>
            {erro && <p className="nc-erro" role="alert">{erro}</p>}
            <EscolheModelo nomeDoContato={nomeFinal} janela={false} aoFechar={aoFechar} aoEnviar={envia} />
          </>
        )}
      </div>
    </div>
  );
}
