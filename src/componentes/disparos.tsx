'use client';
/* Disparos (03/12/2026, pedido do cliente): o material de conversation da semana, em
   PDF, para os alunos A2 e B1 de uma vez. Listas de disparo de um lado (uma regra: os
   níveis marcados, mais quem foi posto à mão, menos quem foi tirado), o disparo novo com
   o PDF e a prévia do outro, e o que já foi embaixo.
   As regras são de dominio/disparos.ts; quem manda é /api/disparos, de lote em lote,
   enquanto a tela está aberta (o relógio termina se a aba fechar). */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ref as refArquivo, uploadBytes } from 'firebase/storage';
import { Ic } from '@/componentes/icones';
import { useSessao } from '@/componentes/sessao';
import { avisa } from '@/componentes/aviso';
import { arquivos } from '@/lib/firebase/cliente';
import { assina, assinaFiltro, assinaUm, atualiza, busca, cria, grava, modoDemo, novoId } from '@/lib/dados/fonte';
import { dataHoraBR, telefoneLegivel } from '@/lib/dominio/formato';
import { NOME_DO_ESTADO, idDoModelo, modeloDaBiblioteca, preenche, type SituacaoDoModelo } from '@/lib/dominio/modelos';
import {
  ASSUNTO_PADRAO, MODELO_DO_MATERIAL, NOME_DO_ESTADO_DO_DISPARO, alunosDaLista, contaDoNivel, destinatariosDoDisparo,
  destinoDoAluno, leAvulso, leLista, listaParaGravar, niveisDosAlunos, nomeDoArquivo, oQueFaltaNoDisparo, primeiroNome, problemaDoArquivo,
  quantosPorNivel, resumoDoDisparo,
  type AlunoDoDisparo, type Disparo, type EnvioDoDisparo, type ListaDeDisparo,
} from '@/lib/dominio/disparos';

type Usuario = ReturnType<typeof useSessao>['usuario'];
type Resposta = { ok?: boolean; erro?: string; id?: string; total?: number; estado?: Disparo['estado']; ocupado?: boolean };

async function chama(usuario: Usuario, corpo: Record<string, unknown>): Promise<Resposta> {
  if (!usuario) return { ok: false, erro: 'Faça login de novo.' };
  try {
    const r = await fetch('/api/disparos', {
      method: 'POST',
      headers: { authorization: `Bearer ${await usuario.getIdToken()}`, 'content-type': 'application/json' },
      body: JSON.stringify(corpo),
    });
    return (await r.json().catch(() => ({ ok: false, erro: 'O servidor não respondeu direito.' }))) as Resposta;
  } catch {
    return { ok: false, erro: 'Não consegui falar com o servidor. Confira a internet e tente de novo.' };
  }
}

const espera = (ms: number) => new Promise((r) => { setTimeout(r, ms); });
const tamanho = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
/* o número em fonte de dado, a palavra no corpo */
const Conta = ({ n, um, varios }: { n: number; um: string; varios: string }) => (
  <><span className="num">{n}</span> {n === 1 ? um : varios}</>
);

export default function Disparos() {
  const { usuario, perfil } = useSessao();
  const [listas, setListas] = useState<ListaDeDisparo[] | null>(null);
  const [alunos, setAlunos] = useState<AlunoDoDisparo[] | null>(null);
  const [fones, setFones] = useState<Record<string, string>>({});
  const [disparos, setDisparos] = useState<Disparo[]>([]);
  const [modelo, setModelo] = useState<SituacaoDoModelo | null | undefined>(undefined);
  const [editando, setEditando] = useState<ListaDeDisparo | 'nova' | null>(null);
  const [rodando, setRodando] = useState<Record<string, boolean>>({});
  /* o banco recusou a leitura: as regras do Firestore com os Disparos ainda não foram
     publicadas (firebase deploy --only firestore:rules), ou a pessoa não tem o papel */
  const [recusado, setRecusado] = useState(false);
  const recusa = (codigo: string) => { if (codigo === 'permission-denied') setRecusado(true); };

  useEffect(() => assina('listas_disparo', (docs) => {
    setListas(docs.map(leLista).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
  }, recusa), []);
  useEffect(() => assina('alunos', (docs) => setAlunos(docs as unknown as AlunoDoDisparo[])), []);
  useEffect(() => assinaUm('templates', idDoModelo(MODELO_DO_MATERIAL), (d) => setModelo(d as SituacaoDoModelo | null)), []);
  useEffect(() => {
    /* os dos últimos 60 dias: o disparo antigo fica no banco, mas não pesa na tela */
    const desde = new Date(Date.now() - 60 * 86_400_000).toISOString();
    return assinaFiltro('disparos', [{ campo: 'criadoEm', op: '>=', valor: desde }], (docs) => {
      setDisparos((docs as unknown as Disparo[]).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)));
    }, recusa);
  }, []);
  useEffect(() => {
    /* o telefone da conversa ligada ao aluno vale quando o cadastro não tem número */
    let vivo = true;
    void busca('conversas', []).then((docs) => {
      if (!vivo) return;
      const f: Record<string, string> = {};
      for (const d of docs) if (typeof d.alunoId === 'string' && typeof d.waId === 'string' && !f[d.alunoId]) f[d.alunoId] = d.waId;
      setFones(f);
    }).catch(() => undefined);
    return () => { vivo = false; };
  }, []);

  /* manda lote atrás de lote enquanto a tela está aberta; o relógio termina se fechar */
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  async function rodaLotes(id: string) {
    if (modoDemo || rodando[id]) return;
    setRodando((r) => ({ ...r, [id]: true }));
    try {
      for (let volta = 0; volta < 200 && vivo.current; volta += 1) {
        const r = await chama(usuario, { acao: 'lote', id });
        if (!r.ok) { avisa(r.erro || 'O disparo não andou agora.'); break; }
        if (r.estado !== 'enviando') break;
        if (r.ocupado) await espera(5000);
      }
    } finally {
      setRodando((r) => ({ ...r, [id]: false }));
    }
  }

  async function muda(id: string, acao: 'parar' | 'retomar') {
    if (modoDemo) {
      await atualiza('disparos', id, { estado: acao === 'parar' ? 'parado' : 'concluido' });
      return;
    }
    const r = await chama(usuario, { acao, id });
    if (!r.ok) { avisa(r.erro || 'Não deu certo agora.'); return; }
    if (acao === 'retomar' && r.estado === 'enviando') void rodaLotes(id);
  }

  const carregando = !listas || !alunos;

  return (
    <div className="dsp">
      <header className="vh">
        <h1>Disparos</h1>
        <div className="fim">
          <button className="btn" onClick={() => setEditando('nova')} disabled={carregando}><Ic n="mais" />Nova lista</button>
        </div>
      </header>

      <div className="dsp-corpo">
        {recusado ? (
          <p className="bl dsp-recusado" role="alert">
            O banco ainda não libera os Disparos para o seu login. Se você é da recepção ou da
            gestão, falta publicar as regras novas do Firestore; avise a administração.
          </p>
        ) : carregando ? <p className="vz">Carregando as listas e os alunos…</p> : (
          <>
            <div className="dsp-duas">
              <NovoDisparo
                listas={listas} alunos={alunos} fones={fones} modelo={modelo}
                usuario={usuario} nomeDeQuem={perfil?.nome || 'Equipe'} uid={perfil?.id || ''}
                aoCriar={(id) => void rodaLotes(id)}
                aoCriarLista={() => setEditando('nova')}
              />
              <section className="bl dsp-listas">
                <p className="bt">Listas de disparo <span className="num">{listas.length}</span></p>
                {listas.length ? (
                  <ul className="dsp-ll">
                    {listas.map((l) => {
                      const m = destinatariosDoDisparo([l], alunos, fones);
                      return (
                        <li key={l.id}>
                          <button type="button" onClick={() => setEditando(l)}>
                            <span className="dsp-ll-1"><b>{l.nome}</b><small><Conta n={m.destinatarios.length} um="número" varios="números" /></small></span>
                            <span className="dsp-ll-2">
                              {l.niveis.map((n) => <span key={n} className="dsp-nv">{n}</span>)}
                              {l.incluidos.length > 0 && <span>+{l.incluidos.length} à mão</span>}
                              {l.avulsos.length > 0 && <span>+{plural(l.avulsos.length, 'avulso', 'avulsos')}</span>}
                              {l.tirados.length > 0 && <span>{plural(l.tirados.length, 'tirado', 'tirados')}</span>}
                              {m.fora.length > 0 && <span className="dsp-fora">{m.fora.length} sem telefone</span>}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="vz">Nenhuma lista ainda. Crie uma por nível, por exemplo &quot;Conversation A2&quot;, e ela se atualiza sozinha quando um aluno muda de nível.</p>
                )}
                <div className="fim"><button className="btn" onClick={() => setEditando('nova')}><Ic n="mais" />Nova lista</button></div>
              </section>
            </div>

            <section className="bl">
              <p className="bt">Disparos feitos <span className="dsp-bt-n">últimos 60 dias</span></p>
              {disparos.length
                ? <ul className="dsp-hist">{disparos.map((d) => (
                    <LinhaDoDisparo key={d.id} d={d} rodandoAqui={Boolean(rodando[d.id])}
                                    aoContinuar={() => void rodaLotes(d.id)} aoMudar={(a) => void muda(d.id, a)} />
                  ))}</ul>
                : <p className="vz">Nenhum disparo ainda. Escolha as listas, suba o PDF e envie: cada envio aparece aqui e na conversa do aluno.</p>}
            </section>
          </>
        )}
      </div>

      {editando && alunos && (
        <EditorDeLista lista={editando === 'nova' ? null : editando} alunos={alunos} fones={fones}
                       nomeDeQuem={perfil?.nome || 'Equipe'} aoFechar={() => setEditando(null)} />
      )}
    </div>
  );
}

/* ================= o disparo novo ================= */

function NovoDisparo({ listas, alunos, fones, modelo, usuario, nomeDeQuem, uid, aoCriar, aoCriarLista }: {
  listas: ListaDeDisparo[];
  alunos: AlunoDoDisparo[];
  fones: Record<string, string>;
  modelo: SituacaoDoModelo | null | undefined;
  usuario: Usuario;
  nomeDeQuem: string;
  uid: string;
  aoCriar: (id: string) => void;
  aoCriarLista: () => void;
}) {
  const [escolhidas, setEscolhidas] = useState<string[]>([]);
  const [assunto, setAssunto] = useState(ASSUNTO_PADRAO);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState('');
  const [confirma, setConfirma] = useState(false);
  const [indo, setIndo] = useState('');
  const [verFora, setVerFora] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);

  const daVez = useMemo(() => listas.filter((l) => escolhidas.includes(l.id)), [listas, escolhidas]);
  const membros = useMemo(() => destinatariosDoDisparo(daVez, alunos, fones), [daVez, alunos, fones]);
  const aprovado = modoDemo || modelo?.estado === 'aprovado';
  const total = membros.destinatarios.length;
  const exemplo = membros.destinatarios[0]?.nome || 'Ana';
  const corpo = modeloDaBiblioteca(MODELO_DO_MATERIAL)?.corpo || '';
  const pronto = aprovado && total > 0 && Boolean(arquivo) && assunto.trim().length > 0;
  const falta = oQueFaltaNoDisparo({ modeloAprovado: aprovado, listas: daVez.length, numeros: total, temPdf: Boolean(arquivo), assunto });

  function escolhe(f: File | undefined) {
    setErro(''); setConfirma(false);
    if (!f) return;
    const problema = problemaDoArquivo(f.name, f.type, f.size);
    if (problema) { setErro(problema); setArquivo(null); return; }
    setArquivo(f);
  }

  async function envia(e: FormEvent) {
    e.preventDefault();
    if (!pronto || !arquivo) return;
    if (!confirma) { setConfirma(true); return; }
    setErro(''); setIndo('Subindo o PDF…');
    const nome = nomeDoArquivo(arquivo.name);
    try {
      if (modoDemo) {
        /* na simulação nada sai pelo WhatsApp: o disparo aparece pronto no histórico */
        const agora = new Date().toISOString();
        await cria('disparos', {
          assunto: assunto.trim(), listas: daVez.map((l) => ({ id: l.id, nome: l.nome })),
          arquivo: { caminho: '', nome, tamanho: arquivo.size }, modelo: MODELO_DO_MATERIAL,
          envios: membros.destinatarios.map((d) => ({ ...d, estado: 'enviado', em: agora })), fora: membros.fora,
          estado: 'concluido', criadoPor: { uid, nome: nomeDeQuem }, criadoEm: agora, terminadoEm: agora, simulacao: true,
        });
        avisa('Simulação: o disparo aparece no histórico, mas nada saiu pelo WhatsApp.');
      } else {
        const caminho = `disparos/${novoId('disparos')}/${nome}`;
        await uploadBytes(refArquivo(arquivos(), caminho), arquivo, { contentType: 'application/pdf' });
        setIndo('Preparando o envio…');
        const r = await chama(usuario, {
          acao: 'criar', listaIds: escolhidas, assunto: assunto.trim(), arquivo: { caminho, nome },
        });
        if (!r.ok || !r.id) throw new Error(r.erro || 'O disparo não começou.');
        avisa(`Enviando para ${plural(r.total || total, 'número', 'números')}`);
        aoCriar(r.id);
      }
      setArquivo(null); setEscolhidas([]); setConfirma(false);
      if (entrada.current) entrada.current.value = '';
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'O disparo não começou. Tente de novo.');
    } finally {
      setIndo('');
    }
  }

  return (
    <form className="bl dsp-novo" onSubmit={(e) => void envia(e)} aria-label="Novo disparo">
      <p className="bt">Novo disparo</p>

      {!aprovado && (
        <p className="dsp-alerta">
          {modelo === undefined
            ? 'Conferindo o modelo do material…'
            : <>O modelo <b>Material da semana (PDF)</b> está {modelo ? NOME_DO_ESTADO[modelo.estado].toLowerCase() : 'esperando ir para a Meta'}. O disparo sai quando a Meta aprovar; acompanhe em Configurações, Modelos de mensagem.</>}
        </p>
      )}

      <div className="dsp-campo">
        <span className="cmp-l">Para quem</span>
        {listas.length ? (
          <div className="dsp-esc" role="group" aria-label="Listas do disparo">
            {listas.map((l) => (
              <button key={l.id} type="button" className="chip" aria-pressed={escolhidas.includes(l.id)}
                      onClick={() => { setConfirma(false); setEscolhidas((xs) => (xs.includes(l.id) ? xs.filter((x) => x !== l.id) : [...xs, l.id])); }}>
                {l.nome}
              </button>
            ))}
          </div>
        ) : (
          <p className="obs">Primeiro crie uma lista. <button type="button" className="lnk" onClick={aoCriarLista}>Criar lista</button></p>
        )}
        {daVez.length > 0 && (
          <p className="obs">
            Vai para <b><Conta n={total} um="número" varios="números" /></b>
            {membros.repetidos > 0 && `, sem repetir quem está em mais de uma lista ou tem o mesmo responsável (${membros.repetidos})`}.
            {membros.fora.length > 0 && (
              <> <button type="button" className="lnk" onClick={() => setVerFora((v) => !v)}>
                {plural(membros.fora.length, 'aluno fica', 'alunos ficam')} de fora por falta de telefone
              </button></>
            )}
          </p>
        )}
        {verFora && membros.fora.length > 0 && (
          <ul className="dsp-fora-l">{membros.fora.map((f) => <li key={f.alunoId}>{f.nome} <small>{f.motivo}</small></li>)}</ul>
        )}
      </div>

      <label className="dsp-campo">
        <span className="cmp-l">Do que é o material</span>
        <input className="cx" value={assunto} maxLength={60} onChange={(e) => { setAssunto(e.target.value); setConfirma(false); }} />
      </label>

      <div className="dsp-campo">
        <span className="cmp-l">PDF do material</span>
        <div className="dsp-arq">
          <button type="button" className="btn" onClick={() => entrada.current?.click()}><Ic n="clipe" />{arquivo ? 'Trocar o PDF' : 'Escolher o PDF'}</button>
          {arquivo && <span className="dsp-arq-n"><Ic n="doc" /><span>{arquivo.name}</span><small className="num">{tamanho(arquivo.size)}</small></span>}
          <input ref={entrada} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => escolhe(e.target.files?.[0])} />
        </div>
      </div>

      <div className="mdl-previa dsp-previa" aria-label="Como o aluno vai receber">
        <div className="w out p">
          <div className="b">
            <span className="mid-doc dsp-doc"><Ic n="doc" /><span><b>{arquivo ? nomeDoArquivo(arquivo.name) : 'material.pdf'}</b><small>PDF</small></span></span>
            <span className="tx">{preenche(corpo, [primeiroNome(exemplo), assunto])}</span>
          </div>
        </div>
      </div>

      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="dsp-acoes">
        <p className={falta && !confirma ? 'obs dsp-falta' : 'obs'} aria-live="polite">
          {confirma
            ? `Confere: ${plural(total, 'número recebe', 'números recebem')} o PDF agora, pelo modelo aprovado. Não dá para desfazer.`
            : falta || 'Sai mesmo para quem está fora da janela de 24 horas. Cada envio aparece na conversa do aluno.'}
        </p>
        {confirma && <button type="button" className="btn" onClick={() => setConfirma(false)} disabled={Boolean(indo)}>Voltar</button>}
        <button type="submit" className="btn p" disabled={!pronto || Boolean(indo)}>
          {indo || (confirma ? 'Confirmar o envio' : total ? `Enviar para ${plural(total, 'número', 'números')}` : 'Enviar')}
        </button>
      </div>
    </form>
  );
}

/* ================= o que já foi ================= */

function LinhaDoDisparo({ d, rodandoAqui, aoContinuar, aoMudar }: {
  d: Disparo;
  rodandoAqui: boolean;
  aoContinuar: () => void;
  aoMudar: (acao: 'parar' | 'retomar') => void;
}) {
  const [aberto, setAberto] = useState(false);
  const r = resumoDoDisparo(d.envios || []);
  const falhas = (d.envios || []).filter((e) => e.estado === 'falhou');
  const feitos = r.enviados + r.falhas;
  return (
    <li>
      <button type="button" className="dsp-h1" onClick={() => setAberto((a) => !a)} aria-expanded={aberto}>
        <span className="dsp-h-t">
          <b>{d.arquivo?.nome || 'Material'}</b>
          <small>{dataHoraBR(d.criadoEm)} · {d.criadoPor?.nome} · {(d.listas || []).map((l) => l.nome).join(', ')}</small>
        </span>
        <span className={`dsp-est dsp-est-${d.estado}`}>{d.simulacao ? 'Simulação' : NOME_DO_ESTADO_DO_DISPARO[d.estado]}</span>
      </button>
      <div className="dsp-prog" role="progressbar" aria-valuemin={0} aria-valuemax={r.total} aria-valuenow={feitos}
           aria-label={`${feitos} de ${r.total}`}>
        <span style={{ width: `${r.total ? (r.enviados / r.total) * 100 : 0}%` }} />
        {r.falhas > 0 && <span className="falha" style={{ width: `${(r.falhas / r.total) * 100}%` }} />}
      </div>
      <p className="dsp-h2">
        <span><b className="num">{r.enviados}</b> enviados</span>
        {r.falhas > 0 && <span className="dsp-ruim"><b className="num">{r.falhas}</b> não foram</span>}
        {r.pendentes > 0 && <span><b className="num">{r.pendentes}</b> faltam</span>}
        {(d.fora || []).length > 0 && <span>{d.fora.length} sem telefone</span>}
        <span className="dsp-h-acoes">
          {d.estado === 'enviando' && !rodandoAqui && <button type="button" className="btn" onClick={aoContinuar}>Continuar o envio</button>}
          {d.estado === 'enviando' && rodandoAqui && <span className="obs">Enviando…</span>}
          {d.estado === 'enviando' && <button type="button" className="btn" onClick={() => aoMudar('parar')}>Parar</button>}
          {d.estado === 'parado' && r.pendentes > 0 && <button type="button" className="btn" onClick={() => aoMudar('retomar')}>Retomar</button>}
        </span>
      </p>
      {aberto && (
        <div className="dsp-det">
          <p className="obs">Material de {d.assunto}. Entregue e lido aparecem em cada conversa, como qualquer mensagem.</p>
          {falhas.length > 0 && (
            <>
              <p className="dsp-det-t">Não foram</p>
              <ul>{falhas.map((e, i) => <LinhaDoEnvio key={`${e.telefone}-${i}`} e={e} />)}</ul>
            </>
          )}
          {(d.fora || []).length > 0 && (
            <>
              <p className="dsp-det-t">Sem telefone no cadastro</p>
              <ul>{d.fora.map((f) => <li key={f.alunoId}>{f.nome} <small>{f.motivo}</small></li>)}</ul>
            </>
          )}
          {!falhas.length && !(d.fora || []).length && <p className="obs">Ninguém ficou de fora.</p>}
        </div>
      )}
    </li>
  );
}

function LinhaDoEnvio({ e }: { e: EnvioDoDisparo }) {
  return (
    <li>
      {e.nome}{e.aluno ? ` (responsável por ${e.aluno})` : ''} <small className="num">{telefoneLegivel(e.telefone)}</small>
      {e.erro && <small className="dsp-motivo">{e.erro}</small>}
    </li>
  );
}

/* ================= a lista ================= */

const normaliza = (t: string) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function EditorDeLista({ lista, alunos, fones, nomeDeQuem, aoFechar }: {
  lista: ListaDeDisparo | null;
  alunos: AlunoDoDisparo[];
  fones: Record<string, string>;
  nomeDeQuem: string;
  aoFechar: () => void;
}) {
  const [nome, setNome] = useState(lista?.nome || '');
  const [niveis, setNiveis] = useState<string[]>(lista?.niveis || []);
  const [incluidos, setIncluidos] = useState<string[]>(lista?.incluidos || []);
  const [tirados, setTirados] = useState<string[]>(lista?.tirados || []);
  const [avulsos, setAvulsos] = useState(lista?.avulsos || []);
  const [procura, setProcura] = useState('');
  const [avNome, setAvNome] = useState('');
  const [avFone, setAvFone] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [apagar, setApagar] = useState(false);

  const todosNiveis = useMemo(() => niveisDosAlunos(alunos), [alunos]);
  const conta = useMemo(() => quantosPorNivel(alunos), [alunos]);
  const membros = useMemo(() => alunosDaLista({ niveis, incluidos, tirados }, alunos), [niveis, incluidos, tirados, alunos]);
  const porId = useMemo(() => new Map(alunos.map((a) => [a.id, a])), [alunos]);
  const achados = useMemo(() => {
    const q = normaliza(procura.trim());
    if (q.length < 2) return [];
    const dentro = new Set(membros.map((a) => a.id));
    return alunos.filter((a) => !dentro.has(a.id) && (normaliza(a.nome).includes(q) || (a.codigo || '') === q)).slice(0, 6);
  }, [procura, alunos, membros]);
  const comFone = membros.filter((a) => destinoDoAluno(a, fones[a.id]).ok).length;

  const alterna = (n: string) => setNiveis((xs) => (xs.includes(n) ? xs.filter((x) => x !== n) : [...xs, n]));
  const tira = (id: string) => {
    if (incluidos.includes(id)) setIncluidos((xs) => xs.filter((x) => x !== id));
    else setTirados((xs) => [...xs, id]);
  };
  const inclui = (id: string) => {
    setTirados((xs) => xs.filter((x) => x !== id));
    setIncluidos((xs) => (xs.includes(id) ? xs : [...xs, id]));
    setProcura('');
  };
  function poeAvulso() {
    const r = leAvulso(avNome, avFone);
    if (!r.ok) { setErro(r.erro); return; }
    setErro(''); setAvulsos((xs) => [...xs, r.contato]); setAvNome(''); setAvFone('');
  }

  async function salva(e: FormEvent) {
    e.preventDefault();
    const dados = listaParaGravar({ nome, niveis, incluidos, tirados, avulsos });
    if (!dados.nome) { setErro('Dê um nome para a lista, por exemplo "Conversation A2".'); return; }
    if (!dados.niveis.length && !dados.incluidos.length && !dados.avulsos.length) { setErro('Marque pelo menos um nível ou ponha alguém na lista.'); return; }
    setSalvando(true); setErro('');
    try {
      const agora = new Date().toISOString();
      if (lista) await atualiza('listas_disparo', lista.id, { ...dados, atualizadaEm: agora });
      else await cria('listas_disparo', { ...dados, criadaPor: nomeDeQuem, criadaEm: agora, atualizadaEm: agora });
      avisa(lista ? 'Lista salva' : 'Lista criada');
      aoFechar();
    } catch {
      setErro('Não consegui salvar a lista agora. Tente de novo.');
      setSalvando(false);
    }
  }

  async function exclui() {
    if (!lista) return;
    if (!apagar) { setApagar(true); return; }
    try {
      await grava([{ tipo: 'apagar', colecao: 'listas_disparo', id: lista.id }]);
      avisa('Lista excluída');
      aoFechar();
    } catch {
      setErro('Não consegui excluir a lista agora.');
    }
  }

  return (
    <div className="mod" onMouseDown={(e) => { if (e.target === e.currentTarget && !salvando) aoFechar(); }}>
      <form className="mod-c dsp-mod" role="dialog" aria-modal="true" aria-label={lista ? `Lista ${lista.nome}` : 'Nova lista'} onSubmit={(e) => void salva(e)}>
        <header className="pp-mod-h">
          <b>{lista ? 'Editar lista' : 'Nova lista'}</b>
          <button type="button" className="ib" aria-label="Fechar" onClick={aoFechar}><Ic n="x" /></button>
        </header>

        <label className="dsp-campo">
          <span className="cmp-l">Nome da lista</span>
          <input className="cx" value={nome} maxLength={60} placeholder="Conversation A2" autoFocus={!lista} onChange={(e) => setNome(e.target.value)} />
        </label>

        <div className="dsp-campo">
          <span className="cmp-l">Níveis</span>
          <div className="dsp-esc" role="group" aria-label="Níveis da lista">
            {todosNiveis.map((n) => (
              <button key={n} type="button" className="chip" aria-pressed={niveis.includes(n)} onClick={() => alterna(n)}>
                {n}<span className="num">{contaDoNivel(conta, n)}</span>
              </button>
            ))}
          </div>
          <p className="obs">Entram os alunos ativos do nível. Quem muda de nível ou entra na escola já cai na lista certa.</p>
        </div>

        <div className="dsp-campo">
          <span className="cmp-l">Alunos da lista <span className="num">{membros.length}</span>{membros.length > comFone && <small className="dsp-fora"> {membros.length - comFone} sem telefone</small>}</span>
          {membros.length ? (
            <ul className="dsp-mb">
              {membros.map((a) => {
                const r = destinoDoAluno(a, fones[a.id]);
                return (
                  <li key={a.id}>
                    <span className="dsp-mb-n">
                      {a.codigo && <small className="num">{a.codigo}</small>}
                      <span>{a.nome}</span>
                      <small>{a.nivel}{incluidos.includes(a.id) ? ' · posto à mão' : ''}</small>
                    </span>
                    <small className={r.ok ? 'num' : 'dsp-fora'}>
                      {r.ok ? `${r.destino.aluno ? `${primeiroNome(r.destino.nome)}, ` : ''}${telefoneLegivel(r.destino.telefone)}` : r.motivo}
                    </small>
                    <button type="button" className="lnk" onClick={() => tira(a.id)}>Tirar</button>
                  </li>
                );
              })}
            </ul>
          ) : <p className="obs">Marque um nível ou procure um aluno abaixo.</p>}
        </div>

        {tirados.length > 0 && (
          <div className="dsp-campo">
            <span className="cmp-l">Tirados da lista</span>
            <ul className="dsp-mb">
              {tirados.map((id) => (
                <li key={id}>
                  <span className="dsp-mb-n"><span>{porId.get(id)?.nome || 'Aluno que saiu do cadastro'}</span></span>
                  <button type="button" className="lnk" onClick={() => setTirados((xs) => xs.filter((x) => x !== id))}>Pôr de volta</button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <label className="dsp-campo">
          <span className="cmp-l">Pôr um aluno à mão</span>
          <input className="cx" value={procura} placeholder="Nome ou código do aluno" onChange={(e) => setProcura(e.target.value)} />
        </label>
        {achados.length > 0 && (
          <ul className="dsp-mb dsp-achados">
            {achados.map((a) => (
              <li key={a.id}>
                <span className="dsp-mb-n">{a.codigo && <small className="num">{a.codigo}</small>}<span>{a.nome}</span><small>{a.nivel}</small></span>
                <button type="button" className="lnk" onClick={() => inclui(a.id)}>Pôr na lista</button>
              </li>
            ))}
          </ul>
        )}

        <div className="dsp-campo">
          <span className="cmp-l">Contato fora do cadastro</span>
          {avulsos.length > 0 && (
            <ul className="dsp-mb">
              {avulsos.map((c) => (
                <li key={c.telefone}>
                  <span className="dsp-mb-n"><span>{c.nome}</span></span>
                  <small className="num">{telefoneLegivel(c.telefone)}</small>
                  <button type="button" className="lnk" onClick={() => setAvulsos((xs) => xs.filter((x) => x.telefone !== c.telefone))}>Tirar</button>
                </li>
              ))}
            </ul>
          )}
          <div className="dsp-av">
            <input className="cx" value={avNome} placeholder="Nome" onChange={(e) => setAvNome(e.target.value)} aria-label="Nome do contato" />
            <input className="cx" value={avFone} placeholder="(49) 99123-4567" inputMode="tel" onChange={(e) => setAvFone(e.target.value)} aria-label="Celular do contato" />
            <button type="button" className="btn" onClick={poeAvulso}>Pôr na lista</button>
          </div>
        </div>

        {erro && <p className="erro" role="alert">{erro}</p>}
        <div className="dsp-acoes">
          {lista && (
            <button type="button" className={apagar ? 'btn perigo' : 'btn perigo-claro'} onClick={() => void exclui()}>
              {apagar ? 'Confirmar: excluir a lista' : 'Excluir lista'}
            </button>
          )}
          <span className="dsp-espaco" />
          <button type="button" className="btn" onClick={aoFechar}>Cancelar</button>
          <button type="submit" className="btn p" disabled={salvando}>{salvando ? 'Salvando…' : lista ? 'Salvar lista' : 'Criar lista'}</button>
        </div>
      </form>
    </div>
  );
}
