'use client';
/* Os modelos de mensagem na tela.
   EscolheModelo: dentro da conversa, a lista do que a Meta aprovou, os campos já com o
   primeiro nome do contato e a prévia do jeito que o aluno vai ler. Funciona com a
   janela de 24 horas fechada, que é para isso que modelo existe.
   ModelosDeMensagem: a seção das Configurações, com a situação de cada um na Meta.
   As regras moram em src/lib/dominio/modelos.ts. */
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { assina, modoDemo } from '@/lib/dados/fonte';
import { Ic } from '@/componentes/icones';
import { avisa } from '@/componentes/aviso';
import {
  BIBLIOTECA, GRUPOS, LIMITE_PROPRIO, NOME_DA_CATEGORIA, NOME_DO_ESTADO, RASCUNHO_VAZIO, camposDoTexto, exemploInicial,
  faltando, foraDeUso, idDoModelo, modeloDoRascunho, modelosParaEnviar, preenche, problemasDoRascunho, rascunhoDe, valoresIniciais,
  type CategoriaModelo, type EstadoModelo, type GrupoModelo, type ModeloParaEnviar, type RascunhoDoModelo,
  type SituacaoDoModelo,
} from '@/lib/dominio/modelos';

export function useModelos() {
  const [salvos, setSalvos] = useState<SituacaoDoModelo[]>([]);
  useEffect(() => assina('templates', (d) => setSalvos(d as unknown as SituacaoDoModelo[])), []);
  return salvos;
}

/* ================= na conversa ================= */

export function EscolheModelo({ nomeDoContato, janela, aoFechar, aoEnviar, inicial }: {
  nomeDoContato: string;
  janela: boolean;
  aoFechar: () => void;
  aoEnviar: (m: ModeloParaEnviar, valores: string[]) => Promise<boolean>;
  /* aberto por outra tela já com o modelo e os campos (a agenda na conversa) */
  inicial?: { nome: string; valores: string[] };
}) {
  const salvos = useModelos();
  const lista = useMemo(() => modelosParaEnviar(salvos), [salvos]);
  const emAnalise = salvos.filter((s) => s.daBiblioteca && s.estado === 'em_analise').length;
  const grupos = useMemo(() => [...new Set(lista.map((m) => m.grupo))], [lista]);

  const [grupo, setGrupo] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [escolhidoId, setEscolhidoId] = useState<string | null>(null);
  const [valores, setValores] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [usouInicial, setUsouInicial] = useState(!inicial);

  /* a lista chega do banco depois da primeira pintura: o modelo pedido entra quando ela
     chegar, uma vez só (voltar para a lista continua valendo) */
  const pedido = !usouInicial && inicial ? lista.find((m) => m.situacao.nome === inicial.nome) : undefined;
  if (pedido && inicial) {
    setUsouInicial(true);
    setEscolhidoId(pedido.situacao.id);
    setValores(pedido.campos.map((_, i) => inicial.valores[i] ?? ''));
  }

  const escolhido = lista.find((m) => m.situacao.id === escolhidoId) || null;
  const termo = busca.trim().toLowerCase();
  const visiveis = lista.filter((m) => (!grupo || m.grupo === grupo)
    && (!termo || `${m.titulo} ${m.quando} ${m.situacao.corpo}`.toLowerCase().includes(termo)));

  function escolhe(m: ModeloParaEnviar) {
    setEscolhidoId(m.situacao.id);
    setValores(valoresIniciais(m.campos, nomeDoContato));
  }

  async function envia(e: FormEvent) {
    e.preventDefault();
    if (!escolhido || faltando(escolhido.campos, valores).length) return;
    setEnviando(true);
    const foi = await aoEnviar(escolhido, valores);
    setEnviando(false);
    if (foi) aoFechar();
  }

  if (escolhido) {
    const falta = faltando(escolhido.campos, valores);
    const primeiroVazio = valoresIniciais(escolhido.campos, nomeDoContato).findIndex((v) => !v);
    return (
      <form className="mdl" onSubmit={(e) => void envia(e)} aria-label={`Enviar o modelo ${escolhido.titulo}`}>
        <div className="mdl-h">
          <button type="button" className="ib" title="Voltar para a lista" aria-label="Voltar para a lista"
                  onClick={() => setEscolhidoId(null)}>
            <Ic n="volta" />
          </button>
          <span className="mdl-t"><b>{escolhido.titulo}</b><small>{escolhido.quando}</small></span>
          <button type="button" className="ib" title="Fechar" aria-label="Fechar" onClick={aoFechar}><Ic n="x" /></button>
        </div>

        <div className="mdl-corpo">
          {escolhido.campos.length > 0 && (
            <div className="mdl-campos">
              {escolhido.campos.map((c, i) => (
                <label key={i}>
                  <span>{c.rotulo}</span>
                  <input className="cx" value={valores[i] || ''} placeholder={c.exemplo ? `ex.: ${c.exemplo}` : ''}
                         autoFocus={i === primeiroVazio} maxLength={200}
                         onChange={(e) => setValores((vs) => vs.map((v, j) => (j === i ? e.target.value : v)))} />
                </label>
              ))}
            </div>
          )}
          <div className="mdl-previa" aria-label="Como o contato vai ler">
            <div className="w out p">
              <div className="b">
                <span className="tx">{preenche(escolhido.situacao.corpo, valores, escolhido.campos)}</span>
              </div>
              {escolhido.situacao.respostas.length > 0 && (
                <div className="bts-msg">
                  {escolhido.situacao.respostas.map((b) => <span key={b}>{b}</span>)}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="acoes">
          <p className="obs">
            {falta.length
              ? `Falta preencher: ${falta.join(', ')}.`
              : janela
                ? 'O texto sai igual ao aprovado pela Meta, com os botões embaixo.'
                : 'Sai mesmo com a janela de 24 horas fechada. Quando o contato responder, dá para escrever livre de novo.'}
          </p>
          <button type="submit" className="btn p" disabled={enviando || falta.length > 0}>
            {enviando ? 'Enviando...' : 'Enviar modelo'}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="mdl" role="dialog" aria-label="Escolher modelo">
      <div className="mdl-h">
        <span className="mdl-t"><b>Modelos aprovados</b><small>{lista.length} prontos para enviar</small></span>
        <button type="button" className="ib" title="Fechar" aria-label="Fechar" onClick={aoFechar}><Ic n="x" /></button>
      </div>
      {lista.length > 0 && (
        <>
          <div className="mdl-busca">
            <Ic n="busca" />
            <input value={busca} placeholder="Procurar modelo" aria-label="Procurar modelo" autoFocus
                   onChange={(e) => setBusca(e.target.value)} />
          </div>
          {grupos.length > 1 && (
            <div className="chips mdl-gr">
              <button type="button" className="chip" aria-pressed={!grupo} onClick={() => setGrupo(null)}>Todos</button>
              {grupos.map((g) => (
                <button key={g} type="button" className="chip" aria-pressed={grupo === g}
                        onClick={() => setGrupo(grupo === g ? null : g)}>{g}</button>
              ))}
            </div>
          )}
        </>
      )}
      {inicial && !usouInicial && salvos.length > 0 && (
        <p className="obs mdl-rod">
          O modelo &quot;{BIBLIOTECA.find((b) => b.nome === inicial.nome)?.titulo || inicial.nome}&quot; ainda não foi aprovado
          pela Meta. Escolha outro da lista.
        </p>
      )}
      <ul className="mdl-l">
        {visiveis.map((m) => (
          <li key={m.situacao.id}>
            <button type="button" onClick={() => escolhe(m)}>
              <span className="mdl-t"><b>{m.titulo}</b><small>{m.quando || m.situacao.corpo}</small></span>
              <span className="mdl-g">{m.grupo}</span>
              <Ic n="seta" />
            </button>
          </li>
        ))}
      </ul>
      {lista.length > 0 && !visiveis.length && <p className="vz">Nenhum modelo com esse nome. Tente outra palavra.</p>}
      {!lista.length && (
        <p className="vz">
          Nenhum modelo aprovado ainda. O sistema manda os modelos da escola para a Meta sozinho e a
          aprovação leva de minutos a dois dias. Acompanhe em Configurações, Modelos de mensagem.
        </p>
      )}
      {lista.length > 0 && emAnalise > 0 && (
        <p className="obs mdl-rod">{emAnalise === 1 ? 'Mais 1 modelo está' : `Mais ${emAnalise} modelos estão`} em análise na Meta.</p>
      )}
    </div>
  );
}

/* ================= nas Configurações ================= */

const PONTO: Record<EstadoModelo, 'ok' | 'aviso' | 'erro' | 'falta'> = {
  aprovado: 'ok', em_analise: 'aviso', nao_enviado: 'aviso',
  recusado: 'erro', pausado: 'erro', desativado: 'erro', nao_existe: 'falta',
};

interface Linha {
  id: string;
  nome: string;
  titulo: string;
  /* sai com um PDF em cima do texto (o material dos Disparos) */
  comPdf: boolean;
  grupo: string;
  quando: string;
  corpo: string;
  respostas: string[];
  categoriaPedida?: CategoriaModelo;
  s?: SituacaoDoModelo;
  daBiblioteca: boolean;
}

export function ModelosDeMensagem({ gestao, chama }: {
  gestao: boolean;
  chama: (caminho: string, corpo?: unknown) => Promise<Record<string, unknown>>;
}) {
  const salvos = useModelos();
  const [aberto, setAberto] = useState<string | null>(null);
  const [indo, setIndo] = useState(false);
  const [erro, setErro] = useState('');
  /* criar modelo na tela (03/12/2026): o rascunho aberto, ou nada */
  const [criando, setCriando] = useState<RascunhoDoModelo | null>(null);

  const linhas = useMemo<Linha[]>(() => {
    const porId = new Map(salvos.map((s) => [s.id, s]));
    const daBiblioteca = BIBLIOTECA.map((m) => ({
      id: idDoModelo(m.nome), nome: m.nome, titulo: m.titulo, comPdf: Boolean(m.cabecalho), grupo: m.grupo, quando: m.quando,
      corpo: preenche(m.corpo, [], m.campos), respostas: m.respostas || [],
      categoriaPedida: m.categoria, s: porId.get(idDoModelo(m.nome)), daBiblioteca: true,
    }));
    const outros = salvos
      .filter((s) => !s.daBiblioteca && !foraDeUso(s.nome) && (s.estado !== 'nao_existe' || s.proprio))
      .sort((a, b) => (b.proprio?.criadoEm || '').localeCompare(a.proprio?.criadoEm || ''))
      .map((s) => ({
        id: s.id, nome: s.nome, titulo: s.proprio?.titulo || s.nome.replace(/_/g, ' '), comPdf: Boolean(s.temArquivo),
        grupo: s.proprio ? 'Criados aqui' : 'Feitos na Meta', quando: s.proprio?.quando || '',
        corpo: s.proprio ? preenche(s.corpo, [], s.proprio.campos) : s.corpo, respostas: s.respostas,
        categoriaPedida: undefined, s, daBiblioteca: false,
      }));
    return [...daBiblioteca, ...outros];
  }, [salvos]);

  const conta = (e: EstadoModelo) => linhas.filter((l) => l.daBiblioteca && (l.s?.estado || 'nao_enviado') === e).length;
  const resumo = [
    [conta('aprovado'), 'aprovados'], [conta('em_analise'), 'em análise'], [conta('nao_enviado'), 'ainda não enviados'],
    [conta('recusado') + conta('pausado') + conta('desativado'), 'com problema'], [conta('nao_existe'), 'apagados na Meta'],
  ].filter(([n]) => Number(n) > 0).map(([n, t]) => `${n} ${t}`).join(', ');

  async function pede(corpo: Record<string, unknown>) {
    if (modoDemo) { setErro('Na demonstração não existe conexão com a Meta: isso funciona no sistema publicado.'); return; }
    setIndo(true); setErro('');
    try {
      const r = await chama('/api/whatsapp/modelos', corpo);
      if (!r.ok) { setErro(String(r.erro || 'Não consegui conferir com a Meta.')); return; }
      const criados = Number(r.criados || 0);
      const recusados = (r.recusadosNoPedido as string[] | undefined) || [];
      if (recusados.length) setErro(`A Meta não aceitou: ${recusados.join(' ')}`);
      avisa(criados ? `${criados} ${criados === 1 ? 'modelo enviado' : 'modelos enviados'} para aprovação` : 'Modelos conferidos com a Meta');
    } catch {
      setErro('Não consegui falar com o servidor. Tente de novo.');
    } finally { setIndo(false); }
  }

  const grupos = ['Criados aqui', ...GRUPOS, 'Feitos na Meta'].filter((g) => linhas.some((l) => l.grupo === g));

  return (
    <section className="bl" id="modelos">
      <p className="bt">
        Modelos de mensagem
        {gestao && (
          <span className="mdl-acoes">
            {!criando && <button className="tx-btn" onClick={() => { setErro(''); setCriando({ ...RASCUNHO_VAZIO }); }}>Criar modelo</button>}
            <button className="tx-btn" disabled={indo} onClick={() => void pede({ acao: 'conferir' })}>
              {indo ? 'Conferindo...' : 'Conferir com a Meta'}
            </button>
          </span>
        )}
      </p>
      <p className="vz">
        Modelo aprovado é o único jeito de falar com quem não escreve há mais de 24 horas, e o jeito
        de mandar aviso com botão. O sistema manda os modelos da escola para a Meta sozinho e confere
        de hora em hora; a aprovação leva de minutos a dois dias. Na conversa, use o botão de modelo
        ao lado do relógio.
        {resumo && <><br /><b className="mdl-res">{resumo}.</b></>}
      </p>
      {erro && <p className="erro" style={{ padding: '0 18px 10px' }}>{erro}</p>}
      {gestao && criando && (
        <CriaModelo key={criando.texto + criando.grupo} inicial={criando} salvos={salvos} chama={chama}
                    aoFechar={() => setCriando(null)} />
      )}

      {grupos.map((g) => (
        <div key={g} className="mdl-cfg">
          <p className="mdl-cfg-g">{g}</p>
          {linhas.filter((l) => l.grupo === g).map((l) => {
            const estado = l.s?.estado || 'nao_enviado';
            const categoria = l.s?.categoria || l.categoriaPedida;
            const mudouCategoria = Boolean(l.categoriaPedida && categoria !== l.categoriaPedida);
            const podeMandar = gestao && l.daBiblioteca && (estado === 'recusado' || estado === 'nao_existe' || estado === 'nao_enviado');
            const abre = aberto === l.id;
            return (
              <div key={l.id} className="lin mdl-lin">
                <span className={`pt ${PONTO[estado]}`} aria-hidden="true" />
                <span className="co">
                  <button type="button" className="mdl-ab" aria-expanded={abre} onClick={() => setAberto(abre ? null : l.id)}>
                    <b>{l.titulo}</b>
                    <small>
                      {NOME_DO_ESTADO[estado]}
                      {categoria ? `, ${NOME_DA_CATEGORIA[categoria]}` : ''}
                      {l.comPdf ? ', com PDF' : ''}
                    </small>
                  </button>
                  {abre && (
                    <span className="mdl-det">
                      {l.quando && <small>{l.quando}</small>}
                      <span className="mdl-txt">{l.corpo}</span>
                      {l.respostas.length > 0 && (
                        <span className="mdl-bts">{l.respostas.map((b) => <span key={b}>{b}</span>)}</span>
                      )}
                      <small className="num">{l.nome}</small>
                      {l.s?.motivo && <small className="cons">{l.s.motivo}</small>}
                      {l.s?.falha && estado === 'nao_enviado' && <small className="cons">A Meta não aceitou o pedido: {l.s.falha}</small>}
                      {mudouCategoria && categoria && l.categoriaPedida && (
                        <small className="cons">
                          A Meta classificou como {NOME_DA_CATEGORIA[categoria]}, e não {NOME_DA_CATEGORIA[l.categoriaPedida]}.
                          {categoria === 'MARKETING' ? ' Marketing custa mais por envio.' : ''}
                        </small>
                      )}
                      {podeMandar && (
                        <button type="button" className="btn" disabled={indo}
                                onClick={() => void pede({ acao: 'mandar', nome: l.nome })}>
                          {estado === 'nao_enviado' ? 'Enviar para a Meta' : 'Mandar de novo para a Meta'}
                        </button>
                      )}
                      {l.s?.proprio?.criadoPor && (
                        <small>Criado por {l.s.proprio.criadoPor}{l.s.pedidoEm ? ` em ${new Date(l.s.pedidoEm).toLocaleDateString('pt-BR')}` : ''}.</small>
                      )}
                      {gestao && l.s && !criando && (
                        <button type="button" className="btn" onClick={() => {
                          setErro(''); setCriando(rascunhoDe(l.s as SituacaoDoModelo));
                          document.getElementById('modelos')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}>
                          {estado === 'recusado' ? 'Corrigir e criar outro' : 'Usar como base'}
                        </button>
                      )}
                    </span>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      ))}
    </section>
  );
}

/* ================= criar modelo na tela (03/12/2026) ================= */

/** O formulário de modelo novo: o texto com [campos], um exemplo de cada, os botões e a
    prévia como o aluno lê. As regras são as da biblioteca (dominio/modelos.ts). */
function CriaModelo({ inicial, salvos, chama, aoFechar }: {
  inicial: RascunhoDoModelo;
  salvos: SituacaoDoModelo[];
  chama: (caminho: string, corpo?: unknown) => Promise<Record<string, unknown>>;
  aoFechar: () => void;
}) {
  const [r, setR] = useState<RascunhoDoModelo>(inicial);
  const [mexidos, setMexidos] = useState<Record<number, string>>(() => Object.fromEntries(inicial.exemplos.map((e, i) => [i, e])));
  const [indo, setIndo] = useState(false);
  const [erro, setErro] = useState('');
  const [tentou, setTentou] = useState(false);
  const muda = <K extends keyof RascunhoDoModelo>(k: K, v: RascunhoDoModelo[K]) => setR((x) => ({ ...x, [k]: v }));

  const rotulos = camposDoTexto(r.texto);
  const exemplos = rotulos.map((rot, i) => (i in mexidos ? mexidos[i] : exemploInicial(rot)));
  const rascunho: RascunhoDoModelo = { ...r, exemplos };
  const modelo = modeloDoRascunho(rascunho);
  const problemas = problemasDoRascunho(rascunho, salvos.map((x) => ({ nome: x.nome, estado: x.estado })));
  const respostas = [0, 1, 2].map((i) => r.respostas[i] || '');

  async function envia(e: FormEvent) {
    e.preventDefault();
    setTentou(true);
    if (problemas.length) return;
    if (modoDemo) { setErro('Na demonstração não existe conexão com a Meta: isso funciona no sistema publicado.'); return; }
    setIndo(true); setErro('');
    try {
      const resp = await chama('/api/whatsapp/modelos', { acao: 'criar', rascunho });
      if (!resp.ok) { setErro(String(resp.erro || 'A Meta não aceitou o modelo.')); return; }
      avisa(resp.estado === 'aprovado' ? 'Modelo aprovado pela Meta' : 'Modelo enviado para a Meta aprovar');
      aoFechar();
    } catch {
      setErro('Não consegui falar com o servidor. Tente de novo.');
    } finally { setIndo(false); }
  }

  return (
    <form className="frm mdl-novo" onSubmit={envia} aria-label="Criar modelo">
      <p className="mdl-novo-t">Modelo novo</p>
      <div>
        <label htmlFor="mn-titulo">Nome do modelo</label>
        <input id="mn-titulo" className="cx" maxLength={LIMITE_PROPRIO.titulo} value={r.titulo} autoFocus
               placeholder="Por exemplo: Aula remarcada pelo professor" onChange={(e) => muda('titulo', e.target.value)} />
        {modelo.nome && <small className="mdl-novo-dica">Na Meta: <span className="num">{modelo.nome}</span></small>}
      </div>

      <div>
        <span className="mdl-novo-l">Tipo</span>
        <div className="esc" style={{ padding: 0 }} role="radiogroup" aria-label="Tipo do modelo">
          <button type="button" className="chip" aria-pressed={r.categoria === 'UTILITY'} onClick={() => muda('categoria', 'UTILITY')}>
            Utilidade<span className="num">aviso de aula, prova, parcela</span>
          </button>
          <button type="button" className="chip" aria-pressed={r.categoria === 'MARKETING'} onClick={() => muda('categoria', 'MARKETING')}>
            Marketing<span className="num">convite, promoção, felicitação</span>
          </button>
        </div>
        <small className="mdl-novo-dica">
          {r.categoria === 'UTILITY'
            ? 'Utilidade costuma ser aprovado em minutos. Se a Meta achar o texto promocional, ela muda para marketing, que custa mais por envio.'
            : 'Marketing custa mais por envio e a pessoa pode bloquear esse tipo de mensagem.'}
        </small>
      </div>

      <div className="mdl-novo-2">
        <div>
          <label htmlFor="mn-grupo">Grupo na conversa</label>
          <select id="mn-grupo" className="cx" value={r.grupo} onChange={(e) => muda('grupo', e.target.value as GrupoModelo)}>
            {GRUPOS.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="mn-quando">Quando usar (opcional)</label>
          <input id="mn-quando" className="cx" maxLength={LIMITE_PROPRIO.quando} value={r.quando}
                 placeholder="Quem teve a aula remarcada" onChange={(e) => muda('quando', e.target.value)} />
        </div>
      </div>

      <div>
        <label htmlFor="mn-texto">Texto da mensagem</label>
        <textarea id="mn-texto" className="cx" rows={5} value={r.texto}
                  placeholder="Oi, [primeiro nome]! O professor precisou remarcar a sua aula de [dia]. Podemos combinar um novo horário?"
                  onChange={(e) => muda('texto', e.target.value)} />
        <small className="mdl-novo-dica">
          O que muda a cada envio vai entre colchetes: [primeiro nome], [dia], [horário]. Na conversa, o primeiro nome já vem
          preenchido. <span className="num">{modelo.corpo.length} de {LIMITE_PROPRIO.corpo}</span>
        </small>
      </div>

      {rotulos.length > 0 && (
        <div className="mdl-novo-ex">
          <span className="mdl-novo-l">Um exemplo de cada campo (a Meta pede para aprovar)</span>
          {rotulos.map((rot, i) => (
            <label key={`${i}-${rot}`} className="mdl-novo-campo">
              <span>[{rot}]</span>
              <input className="cx" maxLength={200} value={exemplos[i]} placeholder="exemplo"
                     onChange={(e) => setMexidos((m) => ({ ...m, [i]: e.target.value }))} />
            </label>
          ))}
        </div>
      )}

      <div>
        <span className="mdl-novo-l">Botões de resposta (opcional, até 3)</span>
        <div className="mdl-novo-bts">
          {respostas.map((b, i) => (
            <input key={i} className="cx" maxLength={LIMITE_PROPRIO.resposta} value={b} aria-label={`Botão ${i + 1}`}
                   placeholder={['Sim, quero', 'Agora não', 'Falar com alguém'][i]}
                   onChange={(e) => muda('respostas', respostas.map((x, j) => (j === i ? e.target.value : x)))} />
          ))}
        </div>
      </div>

      {r.texto.trim() && (
        <div className="mdl-previa" aria-label="Como o contato vai ler">
          <div className="w out p">
            <div className="b"><span className="tx">{preenche(modelo.corpo, exemplos, modelo.campos)}</span></div>
            {(modelo.respostas || []).length > 0 && (
              <div className="bts-msg">{(modelo.respostas || []).map((b) => <span key={b}>{b}</span>)}</div>
            )}
          </div>
        </div>
      )}

      {(tentou || (r.titulo.trim() && r.texto.trim())) && problemas.length > 0 && (
        <ul className="mdl-novo-pb" role="alert">{problemas.map((p) => <li key={p}>{p}</li>)}</ul>
      )}
      {erro && <p className="erro">{erro}</p>}

      <div className="acoes">
        <button type="button" className="btn" disabled={indo} onClick={aoFechar}>Cancelar</button>
        <button type="submit" className="btn p" disabled={indo || (tentou && problemas.length > 0)}>
          {indo ? 'Enviando para a Meta...' : 'Enviar para a Meta aprovar'}
        </button>
      </div>
    </form>
  );
}
