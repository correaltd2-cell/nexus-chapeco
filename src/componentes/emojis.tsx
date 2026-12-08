'use client';
/* O painel de emojis e figurinhas da caixa de escrever (04/12/2026).
   Emojis: todos, por categoria, com busca em português e os recentes do aparelho; o
   painel fica aberto e cada toque põe um emoji onde está o cursor.
   Figurinhas: as que chegaram nesta conversa e a coleção da escola; tocar manda na
   hora, como no WhatsApp. "Criar figurinha" transforma uma foto em figurinha (o
   navegador recorta em 512 por 512 e salva em WebP).
   As regras moram em src/lib/dominio/emojis.ts e src/lib/dominio/figurinhas.ts.
   O mesmo seletor de emojis (SeletorDeEmojis) abre no "+" da reação e no cadastro das
   respostas rápidas. */
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { ref as refArquivo, uploadBytes } from 'firebase/storage';
import { arquivos } from '@/lib/firebase/cliente';
import { define, modoDemo } from '@/lib/dados/fonte';
import { useSessao } from '@/componentes/sessao';
import { Ic } from '@/componentes/icones';
import { avisa } from '@/componentes/aviso';
import { enderecoDaMidia } from '@/componentes/midia';
import {
  CATEGORIAS, RECENTES_DE_INICIO, buscaEmojis, comRecente, leCategoria, type Emoji, type IdDaCategoria,
} from '@/lib/dominio/emojis';
import {
  ID_DAS_FIGURINHAS, LIMITE_PARADA, QUALIDADES_DO_WEBP, caminhoDaColecao, comFigurinha, encaixeNoQuadrado, infoDoWebp,
  problemaDaFigurinha, semFigurinha, LADO_DA_FIGURINHA, type Figurinha,
} from '@/lib/dominio/figurinhas';

/* ---------------- o que fica no aparelho ---------------- */

const CHAVE_RECENTES = 'nexus-emojis-recentes';
const CHAVE_ABA = 'nexus-emojis-aba';

function leLocal(chave: string): string | null {
  try { return localStorage.getItem(chave); } catch { return null; }
}
function gravaLocal(chave: string, valor: string) {
  try { localStorage.setItem(chave, valor); } catch { /* sem armazenamento, segue */ }
}
function recentesDoAparelho(): string[] {
  try {
    const lista = JSON.parse(leLocal(CHAVE_RECENTES) || '[]') as unknown;
    return Array.isArray(lista) && lista.length ? lista.filter((x): x is string => typeof x === 'string') : RECENTES_DE_INICIO;
  } catch {
    return RECENTES_DE_INICIO;
  }
}

/* ---------------- figurinhas: fazer, guardar, tirar ---------------- */

/** A foto vira figurinha: 512 por 512, sem cortar, fundo transparente, WebP até 100 KB.
    WebP que já está no tamanho certo vai como está (e continua animada, se for). */
export async function fazFigurinha(arquivo: File): Promise<Blob> {
  if (arquivo.type === 'image/webp') {
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    if (!problemaDaFigurinha(infoDoWebp(bytes), bytes.length)) return arquivo;
  }
  if (!arquivo.type.startsWith('image/')) throw new Error('Escolha uma imagem (JPG, PNG ou WebP).');
  let imagem: ImageBitmap;
  try { imagem = await createImageBitmap(arquivo); } catch { throw new Error('Não consegui abrir essa imagem. Tente outra.'); }
  const tela = document.createElement('canvas');
  tela.width = LADO_DA_FIGURINHA; tela.height = LADO_DA_FIGURINHA;
  const pincel = tela.getContext('2d');
  if (!pincel) throw new Error('Este navegador não desenha a figurinha. Use o Chrome ou o Edge.');
  const { x, y, l, a } = encaixeNoQuadrado(imagem.width, imagem.height);
  pincel.drawImage(imagem, x, y, l, a);
  imagem.close();
  for (const q of QUALIDADES_DO_WEBP) {
    const blob = await new Promise<Blob | null>((ok) => tela.toBlob(ok, 'image/webp', q));
    if (!blob || blob.type !== 'image/webp') {
      throw new Error('Este navegador não salva figurinha (falta o formato WebP). Use o Chrome ou o Edge.');
    }
    if (blob.size <= LIMITE_PARADA) return blob;
  }
  throw new Error('A figurinha ficou pesada demais. Tente uma imagem mais simples.');
}

/** Guardar e tirar figurinhas da coleção da escola. Devolve o erro, ou vazio. */
export function useColecaoDeFigurinhas(colecao: Figurinha[]) {
  const { usuario, perfil } = useSessao();
  async function chama(corpo: Record<string, unknown>): Promise<string> {
    if (!usuario) return 'Faça login de novo.';
    try {
      const token = await usuario.getIdToken();
      const r = await fetch('/api/figurinhas', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify(corpo),
      });
      const resposta = (await r.json()) as { ok?: boolean; erro?: string };
      return r.ok && resposta.ok ? '' : resposta.erro || 'Não consegui salvar a figurinha agora.';
    } catch {
      return 'Não consegui falar com o servidor. Confira a internet e tente de novo.';
    }
  }
  async function guardaNaDemo(caminho: string) {
    const nova = comFigurinha(colecao, { id: `d${Date.now()}`, caminho, salvaPor: perfil?.nome || 'Você', salvaEm: new Date().toISOString() });
    if (!nova) return 'A coleção está cheia. Tire alguma antes.';
    await define('config', ID_DAS_FIGURINHAS, { itens: nova });
    return '';
  }
  return {
    /** Uma figurinha que chegou numa conversa entra na coleção. */
    async salva(caminho: string) {
      return modoDemo ? guardaNaDemo(caminho) : chama({ acao: 'salvar', caminho });
    },
    /** Uma foto escolhida vira figurinha da coleção. */
    async cria(arquivo: File) {
      let blob: Blob;
      try { blob = await fazFigurinha(arquivo); } catch (e) { return (e as Error).message; }
      if (modoDemo) return guardaNaDemo(URL.createObjectURL(blob));
      const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
      try {
        await uploadBytes(refArquivo(arquivos(), caminhoDaColecao(id)), blob, { contentType: 'image/webp' });
      } catch {
        return 'Não consegui subir a figurinha. Confira a internet e tente de novo.';
      }
      return chama({ acao: 'salvar', caminho: caminhoDaColecao(id) });
    },
    async tira(id: string) {
      if (modoDemo) { await define('config', ID_DAS_FIGURINHAS, { itens: semFigurinha(colecao, id) }); return ''; }
      return chama({ acao: 'tirar', id });
    },
  };
}

/** Uma figurinha na grade (o link do Storage vem quando ela aparece). */
export function ImagemDaFigurinha({ caminho, alt = 'Figurinha' }: { caminho: string; alt?: string }) {
  const [url, setUrl] = useState<{ de: string; url: string } | null>(null);
  useEffect(() => {
    let vivo = true;
    enderecoDaMidia(caminho).then((u) => { if (vivo) setUrl({ de: caminho, url: u }); }).catch(() => undefined);
    return () => { vivo = false; };
  }, [caminho]);
  if (!url || url.de !== caminho) return <span className="fg-espera" aria-hidden="true" />;
  // eslint-disable-next-line @next/next/no-img-element -- link do Storage, fora do otimizador
  return <img src={url.url} alt={alt} loading="lazy" draggable={false} />;
}

/* ---------------- o painel ---------------- */

type Aba = 'emojis' | 'figurinhas';
/* o clique no painel não tira o cursor da caixa de escrever */
const naoTiraOFoco = (e: MouseEvent) => e.preventDefault();

export function PainelDeEmojis({ aoEmoji, aoFigurinha, daConversa, colecao, podeGuardar, aoFechar }: {
  aoEmoji: (e: string) => void;
  aoFigurinha: (caminho: string) => void;
  daConversa: string[];
  colecao: Figurinha[];
  podeGuardar: boolean;
  aoFechar: () => void;
}) {
  const [aba, setAba] = useState<Aba>(() => (leLocal(CHAVE_ABA) === 'figurinhas' ? 'figurinhas' : 'emojis'));
  const trocaAba = (a: Aba) => { setAba(a); gravaLocal(CHAVE_ABA, a); };
  const painel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fecha = (e: KeyboardEvent) => { if (e.key === 'Escape') aoFechar(); };
    window.addEventListener('keydown', fecha);
    return () => window.removeEventListener('keydown', fecha);
  }, [aoFechar]);

  return (
    <div className="emo" ref={painel} role="dialog" aria-label="Emojis e figurinhas">
      <div className="emo-abas" role="tablist">
        <button type="button" role="tab" aria-selected={aba === 'emojis'} onMouseDown={naoTiraOFoco} onClick={() => trocaAba('emojis')}>
          <Ic n="emoji" />Emojis
        </button>
        <button type="button" role="tab" aria-selected={aba === 'figurinhas'} onMouseDown={naoTiraOFoco} onClick={() => trocaAba('figurinhas')}>
          <Ic n="figurinha" />Figurinhas
        </button>
        <button type="button" className="ib emo-x" aria-label="Fechar" onMouseDown={naoTiraOFoco} onClick={aoFechar}><Ic n="x" /></button>
      </div>
      {aba === 'emojis'
        ? <SeletorDeEmojis aoEmoji={aoEmoji} />
        : <AbaDeFigurinhas aoFigurinha={aoFigurinha} daConversa={daConversa} colecao={colecao} podeGuardar={podeGuardar} />}
    </div>
  );
}

/** Todos os emojis, com busca, categorias e recentes. Usado na caixa de escrever, na
    reação a uma mensagem e no cadastro das respostas rápidas (08/12/2026). */
export function SeletorDeEmojis({ aoEmoji }: { aoEmoji: (e: string) => void }) {
  const [dados, setDados] = useState<Record<string, Emoji[]> | null>(null);
  const [erro, setErro] = useState(false);
  const [recentes, setRecentes] = useState<string[]>(recentesDoAparelho);
  const [busca, setBusca] = useState('');
  const [categoria, setCategoria] = useState<IdDaCategoria>('recentes');
  const rolo = useRef<HTMLDivElement>(null);

  /* os 1.800 emojis só vêm quando o painel abre */
  useEffect(() => {
    let vivo = true;
    import('@/lib/dominio/emojis-dados')
      .then(({ EMOJIS_POR_CATEGORIA }) => {
        if (!vivo) return;
        setDados(Object.fromEntries(Object.entries(EMOJIS_POR_CATEGORIA).map(([k, v]) => [k, leCategoria(v)])));
      })
      .catch(() => { if (vivo) setErro(true); });
    return () => { vivo = false; };
  }, []);

  const todos = useMemo(() => (dados ? Object.values(dados).flat() : []), [dados]);
  const nomes = useMemo(() => new Map(todos.map((x) => [x.e, x.nome])), [todos]);
  const achados = useMemo(() => (busca.trim() ? buscaEmojis(todos, busca) : []), [todos, busca]);

  function escolhe(e: string) {
    aoEmoji(e);
    const nova = comRecente(recentes, e);
    setRecentes(nova);
    gravaLocal(CHAVE_RECENTES, JSON.stringify(nova));
  }

  function vaiPara(id: IdDaCategoria) {
    setCategoria(id); setBusca('');
    requestAnimationFrame(() => {
      const alvo = rolo.current?.querySelector<HTMLElement>(`[data-cat="${id}"]`);
      if (alvo && rolo.current) rolo.current.scrollTop = alvo.offsetTop - rolo.current.offsetTop;
    });
  }

  /* a categoria acesa acompanha a rolagem */
  function acompanha() {
    const r = rolo.current;
    if (!r || busca.trim()) return;
    let atual: IdDaCategoria = 'recentes';
    for (const el of r.querySelectorAll<HTMLElement>('[data-cat]')) {
      if (el.offsetTop - r.offsetTop <= r.scrollTop + 8) atual = el.dataset.cat as IdDaCategoria;
    }
    if (atual !== categoria) setCategoria(atual);
  }

  const botao = (e: string, nome?: string) => (
    <button key={e} type="button" className="emo-e" title={nome || e} aria-label={nome || e}
            onMouseDown={naoTiraOFoco} onClick={() => escolhe(e)}>{e}</button>
  );

  return (
    <>
      <label className="emo-busca">
        <Ic n="busca" />
        <input value={busca} placeholder="Buscar emoji: coração, livro, obrigado..." aria-label="Buscar emoji"
               onChange={(e) => setBusca(e.target.value)} />
      </label>
      <nav className="emo-cats" aria-label="Categorias de emoji">
        {CATEGORIAS.map((c) => (
          <button key={c.id} type="button" title={c.nome} aria-label={c.nome} aria-current={!busca.trim() && categoria === c.id}
                  onMouseDown={naoTiraOFoco} onClick={() => vaiPara(c.id)}>{c.icone}</button>
        ))}
      </nav>
      <div className="emo-rolo" ref={rolo} onScroll={acompanha}>
        {erro ? (
          <p className="emo-vz">Não consegui abrir os emojis. Feche e abra de novo.</p>
        ) : busca.trim() ? (
          achados.length
            ? <div className="emo-grade">{achados.map((x) => botao(x.e, x.nome))}</div>
            : <p className="emo-vz">Nenhum emoji com &quot;{busca.trim()}&quot;.</p>
        ) : (
          <>
            <p className="emo-t" data-cat="recentes">Recentes</p>
            <div className="emo-grade">{recentes.map((e) => botao(e, nomes.get(e)))}</div>
            {!dados && <p className="emo-vz">Carregando os emojis...</p>}
            {dados && CATEGORIAS.filter((c) => c.id !== 'recentes').map((c) => (
              <section key={c.id}>
                <p className="emo-t" data-cat={c.id}>{c.nome}</p>
                <div className="emo-grade">{(dados[c.id] || []).map((x) => botao(x.e, x.nome))}</div>
              </section>
            ))}
          </>
        )}
      </div>
    </>
  );
}

function AbaDeFigurinhas({ aoFigurinha, daConversa, colecao, podeGuardar }: {
  aoFigurinha: (caminho: string) => void; daConversa: string[]; colecao: Figurinha[]; podeGuardar: boolean;
}) {
  const acoes = useColecaoDeFigurinhas(colecao);
  const seletor = useRef<HTMLInputElement>(null);
  const [criando, setCriando] = useState(false);
  const [tirando, setTirando] = useState<string | null>(null);
  const [erro, setErro] = useState('');
  const naColecao = new Set(colecao.map((f) => f.caminho));

  async function cria(lista: FileList | null) {
    const arquivo = lista?.[0];
    if (seletor.current) seletor.current.value = '';
    if (!arquivo) return;
    setCriando(true); setErro('');
    const falha = await acoes.cria(arquivo);
    setCriando(false);
    if (falha) setErro(falha); else avisa('Figurinha criada. Toque nela para mandar.');
  }

  async function tira(f: Figurinha) {
    if (tirando !== f.id) { setTirando(f.id); return; }
    setTirando(null);
    const falha = await acoes.tira(f.id);
    if (falha) setErro(falha); else avisa('Figurinha tirada da coleção');
  }

  return (
    <div className="emo-rolo fg">
      {daConversa.length > 0 && (
        <>
          <p className="emo-t">Desta conversa</p>
          <div className="fg-grade">
            {daConversa.map((c) => (
              <span key={c} className="fg-it">
                <button type="button" className="fg-b" title="Mandar esta figurinha" aria-label="Mandar esta figurinha"
                        onMouseDown={naoTiraOFoco} onClick={() => aoFigurinha(c)}>
                  <ImagemDaFigurinha caminho={c} />
                </button>
                {podeGuardar && !naColecao.has(c) && (
                  <button type="button" className="fg-acao" title="Salvar na coleção da escola" aria-label="Salvar na coleção da escola"
                          onMouseDown={naoTiraOFoco}
                          onClick={() => void acoes.salva(c).then((f) => (f ? setErro(f) : avisa('Figurinha salva na coleção')))}>
                    <Ic n="estrela" />
                  </button>
                )}
              </span>
            ))}
          </div>
        </>
      )}
      <p className="emo-t fg-t">
        Da escola
        {podeGuardar && (
          <button type="button" className="tx-btn" disabled={criando} onMouseDown={naoTiraOFoco} onClick={() => seletor.current?.click()}>
            {criando ? 'Criando...' : 'Criar figurinha'}
          </button>
        )}
      </p>
      <input ref={seletor} type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={(e) => void cria(e.target.files)} />
      {erro && <p className="erro fg-erro" role="alert">{erro}</p>}
      {colecao.length ? (
        <div className="fg-grade">
          {colecao.map((f) => (
            <span key={f.id} className="fg-it">
              <button type="button" className="fg-b" title={f.salvaPor ? `Mandar (salva por ${f.salvaPor})` : 'Mandar esta figurinha'}
                      aria-label="Mandar esta figurinha" onMouseDown={naoTiraOFoco} onClick={() => aoFigurinha(f.caminho)}>
                <ImagemDaFigurinha caminho={f.caminho} />
              </button>
              {podeGuardar && (
                <button type="button" className={tirando === f.id ? 'fg-acao tira confirma' : 'fg-acao tira'}
                        title={tirando === f.id ? 'Toque de novo para tirar' : 'Tirar da coleção'} aria-label="Tirar da coleção"
                        onMouseDown={naoTiraOFoco} onBlur={() => setTirando(null)} onClick={() => void tira(f)}>
                  {tirando === f.id ? 'Tirar' : <Ic n="x" />}
                </button>
              )}
            </span>
          ))}
        </div>
      ) : (
        <p className="emo-vz">
          A coleção da escola está vazia. Salve com a estrela uma figurinha que chegou, ou crie uma de uma foto.
        </p>
      )}
    </div>
  );
}
