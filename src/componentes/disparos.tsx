'use client';
/* Disparos (03/12/2026, pedido do cliente): o material de conversation da semana, em
   PDF, para os alunos A2 e B1 de uma vez.
   Desde 04/12/2026: as listas guardam os próprios contatos, que a recepção arrasta de um
   Excel (e confere antes de salvar) ou põe à mão, e não olham mais a planilha de
   marcação; o envio de sábado sai sozinho com o PDF que deixaram para aquela semana; e
   o que já foi fica em pastas por semana, com quem recebeu e quem não.
   As regras são de dominio/disparos.ts; quem manda é /api/disparos, de lote em lote,
   enquanto a tela está aberta (o relógio /api/cron/disparos termina se a aba fechar, e
   faz o envio de sábado). */
import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent, type ReactNode } from 'react';
import { ref as refArquivo, uploadBytes } from 'firebase/storage';
import { Ic } from '@/componentes/icones';
import { useSessao } from '@/componentes/sessao';
import { avisa } from '@/componentes/aviso';
import { horaConhecida, useAgora } from '@/componentes/relogio';
import { arquivos } from '@/lib/firebase/cliente';
import { assina, assinaFiltro, assinaUm, atualiza, cria, define, grava, modoDemo, novoId, type OpGravacao } from '@/lib/dados/fonte';
import { dataBR, dataHoraBR, telefoneLegivel } from '@/lib/dominio/formato';
import { NOME_DO_ESTADO, idDoModelo, modeloDaBiblioteca, modelosParaEnviar, preenche, type SituacaoDoModelo } from '@/lib/dominio/modelos';
import { useModelos } from '@/componentes/modelos';
import { abreArquivo, escreveXlsx, ErroDoArquivo } from '@/lib/dominio/xlsx';
import {
  AJUDA_DO_EXCEL, ASSUNTO_PADRAO, FIM_DO_SABADO, camposParaPreencher, faltaNoModelo, mensagemDoDisparo, nomeDoDisparo, textoDoEnvio, ID_DO_SABADO, MODELO_DO_MATERIAL, NOME_DO_ESTADO_DO_DISPARO, celularDaPlanilha, chaveDoContato,
  contaDaLista, destinatariosDoDisparo, destinoDoContato, destinoSugerido, diaCurto, diaEmChapeco, horaDoSabadoValida, leContato,
  leEnvioDeSabado, leExcelDasListas, leLista, linhasDoExcel, listaParaGravar, nomeDoArquivo, oQueFaltaNoDisparo,
  planoDaImportacao, porSemana, primeiroNome, problemaDoArquivo, proximosSabados, resumoDoDisparo, semRepetidos,
  semanaAberta, situacaoDoSabado,
  type ContatoDaLista, type DestinoDoGrupo, type Disparo, type EnvioDeSabado, type EnvioDoDisparo, type GrupoDoExcel,
  type ListaDeDisparo, type SemanaProgramada,
} from '@/lib/dominio/disparos';
import { horaFalada, minutosDa, relogioLocal } from '@/lib/dominio/horario';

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
const juntaNomes = (xs: string[]) => (xs.length <= 1 ? xs[0] || '' : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`);
const normaliza = (t: string) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** O Excel com as listas como estão, para mexer e subir de novo. */
function baixaExcel(listas: ListaDeDisparo[]) {
  const bytes = escreveXlsx([
    { nome: 'Listas', linhas: linhasDoExcel(listas), titulos: true, larguras: [24, 34, 18, 28] },
    { nome: 'Como usar', linhas: AJUDA_DO_EXCEL, larguras: [96] },
  ]);
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `listas-de-disparo-${diaEmChapeco(new Date())}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

interface Importacao { arquivo: string; grupos: GrupoDoExcel[]; abasIgnoradas: string[]; temColunaDeLista: boolean }

export default function Disparos() {
  const { usuario, perfil } = useSessao();
  const [listas, setListas] = useState<ListaDeDisparo[] | null>(null);
  const [disparos, setDisparos] = useState<Disparo[]>([]);
  const [modelo, setModelo] = useState<SituacaoDoModelo | null | undefined>(undefined);
  const [sabado, setSabado] = useState<EnvioDeSabado | null>(null);
  const [editando, setEditando] = useState<ListaDeDisparo | 'nova' | null>(null);
  const [importando, setImportando] = useState<Importacao | null>(null);
  const [rodando, setRodando] = useState<Record<string, boolean>>({});
  /* o banco recusou a leitura: as regras do Firestore com os Disparos ainda não foram
     publicadas (firebase deploy --only firestore:rules), ou a pessoa não tem o papel */
  const [recusado, setRecusado] = useState(false);
  const recusa = (codigo: string) => { if (codigo === 'permission-denied') setRecusado(true); };
  const nomeDeQuem = perfil?.nome || 'Equipe';

  useEffect(() => assina('listas_disparo', (docs) => {
    setListas(docs.map(leLista).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
  }, recusa), []);
  useEffect(() => assinaUm('templates', idDoModelo(MODELO_DO_MATERIAL), (d) => setModelo(d as SituacaoDoModelo | null)), []);
  useEffect(() => assinaUm('config', ID_DO_SABADO, (d) => setSabado(leEnvioDeSabado(d))), []);
  useEffect(() => {
    /* os dos últimos 60 dias: o disparo antigo fica no banco, mas não pesa na tela */
    const desde = new Date(Date.now() - 60 * 86_400_000).toISOString();
    return assinaFiltro('disparos', [{ campo: 'criadoEm', op: '>=', valor: desde }], (docs) => {
      setDisparos((docs as unknown as Disparo[]).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)));
    }, recusa);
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

  const semanas = useMemo(() => porSemana(disparos), [disparos]);

  return (
    <div className="dsp">
      <header className="vh">
        <h1>Disparos</h1>
        <div className="fim">
          <button className="btn" onClick={() => listas && baixaExcel(listas)} disabled={!listas}><Ic n="baixar" />Baixar as listas em Excel</button>
          <button className="btn" onClick={() => setEditando('nova')} disabled={!listas}><Ic n="mais" />Nova lista</button>
        </div>
      </header>

      <div className="dsp-corpo">
        {recusado ? (
          <p className="bl dsp-recusado" role="alert">
            O banco ainda não libera os Disparos para o seu login. Se você é da recepção ou da
            gestão, falta publicar as regras novas do Firestore; avise a administração.
          </p>
        ) : !listas || !sabado ? <p className="vz">Carregando as listas…</p> : (
          <>
            <div className="dsp-duas">
              <div className="dsp-col">
                <EnvioDeSabadoBloco
                  cfg={sabado} listas={listas} modelo={modelo} usuario={usuario} nomeDeQuem={nomeDeQuem}
                  aoComecar={(id) => void rodaLotes(id)}
                />
                <NovoDisparo
                  listas={listas} modelo={modelo} usuario={usuario} nomeDeQuem={nomeDeQuem} uid={perfil?.id || ''}
                  aoCriar={(id) => void rodaLotes(id)}
                  aoCriarLista={() => setEditando('nova')}
                />
              </div>
              <Listas listas={listas} sabado={sabado} aoAbrir={setEditando} aoLer={setImportando} />
            </div>

            <section className="bl">
              <p className="bt">O que já foi, por semana <span className="dsp-bt-n">últimos 60 dias</span></p>
              {semanas.length ? (
                <ul className="dsp-pastas">
                  {semanas.map((s, i) => (
                    <PastaDaSemana key={s.segunda} rotulo={s.rotulo} aberta={i === 0}
                                   resumo={{ disparos: s.disparos.length, enviados: s.enviados, falhas: s.falhas, pendentes: s.pendentes, fora: s.fora }}>
                      <ul className="dsp-hist">{s.disparos.map((d) => (
                        <LinhaDoDisparo key={d.id} d={d} rodandoAqui={Boolean(rodando[d.id])}
                                        aoContinuar={() => void rodaLotes(d.id)} aoMudar={(a) => void muda(d.id, a)} />
                      ))}</ul>
                    </PastaDaSemana>
                  ))}
                </ul>
              ) : <p className="vz">Nenhum disparo ainda. Quando o material sair, cada semana ganha uma pasta aqui, com quem recebeu e quem não.</p>}
            </section>
          </>
        )}
      </div>

      {editando && listas && (
        <EditorDeLista lista={editando === 'nova' ? null : editando} listas={listas}
                       nomeDeQuem={nomeDeQuem} aoFechar={() => setEditando(null)} />
      )}
      {importando && listas && (
        <ConfereExcel imp={importando} listas={listas} nomeDeQuem={nomeDeQuem} aoFechar={() => setImportando(null)} />
      )}
    </div>
  );
}

/* ================= o envio de sábado ================= */

function EnvioDeSabadoBloco({ cfg, listas, modelo, usuario, nomeDeQuem, aoComecar }: {
  cfg: EnvioDeSabado;
  listas: ListaDeDisparo[];
  modelo: SituacaoDoModelo | null | undefined;
  usuario: Usuario;
  nomeDeQuem: string;
  aoComecar: (id: string) => void;
}) {
  const agora = useAgora();
  const nunca = !cfg.ligado && !cfg.listaIds.length && !cfg.atualizadoEm;
  const [mexendo, setMexendo] = useState(false);
  const [escolhidas, setEscolhidas] = useState<string[]>(cfg.listaIds);
  const [hora, setHora] = useState(cfg.hora);
  const [assunto, setAssunto] = useState(cfg.assunto);
  const [erro, setErro] = useState('');
  const [indo, setIndo] = useState('');
  const [paraQual, setParaQual] = useState('');
  const entrada = useRef<HTMLInputElement>(null);

  const daVez = listas.filter((l) => cfg.listaIds.includes(l.id));
  const sumiram = cfg.listaIds.length - daVez.length;
  const numeros = destinatariosDoDisparo(daVez).destinatarios.length;
  const aprovado = modoDemo || modelo?.estado === 'aprovado';
  const sabados = horaConhecida(agora) ? proximosSabados(agora, 4) : [];
  const hoje = horaConhecida(agora) ? diaEmChapeco(agora) : '';
  const fimDeHoje = horaConhecida(agora) && relogioLocal(agora).minutos >= FIM_DO_SABADO;

  function abre() {
    setEscolhidas(cfg.listaIds.filter((id) => listas.some((l) => l.id === id)));
    setHora(cfg.hora); setAssunto(cfg.assunto); setErro(''); setMexendo(true);
  }

  async function salvaConfig(ligado: boolean, mudancas?: { listaIds: string[]; hora: string; assunto: string }) {
    const c = { listaIds: cfg.listaIds, hora: cfg.hora, assunto: cfg.assunto, ...mudancas };
    if (ligado && !c.listaIds.length) { setErro('Escolha pelo menos uma lista.'); return false; }
    if (!horaDoSabadoValida(c.hora)) { setErro('Escolha uma hora entre 7h e 20h.'); return false; }
    if (!c.assunto.trim()) { setErro('Escreva do que é o material, por exemplo conversation.'); return false; }
    setErro(''); setIndo('Salvando…');
    try {
      if (modoDemo) {
        await define('config', ID_DO_SABADO, { ...c, assunto: c.assunto.trim(), ligado, atualizadoPor: nomeDeQuem, atualizadoEm: new Date().toISOString() });
      } else {
        const r = await chama(usuario, { acao: 'sabado', ligado, ...c, assunto: c.assunto.trim() });
        if (!r.ok) { setErro(r.erro || 'Não consegui salvar agora.'); return false; }
      }
      return true;
    } finally {
      setIndo('');
    }
  }

  async function salva(e: FormEvent) {
    e.preventDefault();
    if (await salvaConfig(true, { listaIds: escolhidas, hora, assunto })) {
      setMexendo(false);
      avisa('Envio de sábado programado');
    }
  }

  async function mudaSemana(semana: string, mudanca: { pdf?: { caminho: string; nome: string; tamanho: number } | null; pular?: boolean }) {
    if (modoDemo) {
      const atual: SemanaProgramada = { ...(cfg.semanas[semana] || {}) };
      if (mudanca.pdf) atual.pdf = { ...mudanca.pdf, por: nomeDeQuem, em: new Date().toISOString() };
      if (mudanca.pdf === null) delete atual.pdf;
      if (typeof mudanca.pular === 'boolean') { if (mudanca.pular) atual.pular = true; else delete atual.pular; }
      if (atual.estado && atual.estado !== 'enviado') { delete atual.estado; delete atual.motivo; }
      await define('config', ID_DO_SABADO, { semanas: { ...cfg.semanas, [semana]: atual } });
      return true;
    }
    const r = await chama(usuario, { acao: 'semana', semana, ...mudanca });
    if (!r.ok) { avisa(r.erro || 'Não consegui salvar agora.'); return false; }
    return true;
  }

  async function escolhePdf(f: File | undefined) {
    const semana = paraQual;
    if (entrada.current) entrada.current.value = '';
    if (!f || !semana) return;
    const problema = problemaDoArquivo(f.name, f.type, f.size);
    if (problema) { avisa(problema); return; }
    const nome = nomeDoArquivo(f.name);
    setIndo(`Subindo o PDF de ${diaCurto(semana)}…`);
    try {
      const caminho = `disparos/sabado-${semana}/${nome}`;
      if (!modoDemo) await uploadBytes(refArquivo(arquivos(), caminho), f, { contentType: 'application/pdf' });
      if (await mudaSemana(semana, { pdf: { caminho: modoDemo ? '' : caminho, nome, tamanho: f.size } })) {
        avisa(`PDF do sábado ${diaCurto(semana)} guardado`);
      }
    } catch {
      avisa('O PDF não subiu. Confira a internet e tente de novo.');
    } finally {
      setIndo('');
    }
  }

  async function enviaAgora(semana: string) {
    if (modoDemo) { avisa('Na simulação nada sai pelo WhatsApp.'); return; }
    setIndo('Começando o envio…');
    const r = await chama(usuario, { acao: 'sabadoAgora', semana });
    setIndo('');
    if (!r.ok || !r.id) { avisa(r.erro || 'Não começou agora.'); return; }
    avisa('O material do sábado está saindo');
    aoComecar(r.id);
  }

  const formulario = (
    <form className="dsp-sab-f" onSubmit={(e) => void salva(e)}>
      <div className="dsp-campo">
        <span className="cmp-l">Para quem</span>
        {listas.length ? (
          <div className="dsp-esc" role="group" aria-label="Listas do envio de sábado">
            {listas.map((l) => (
              <button key={l.id} type="button" className="chip" aria-pressed={escolhidas.includes(l.id)}
                      onClick={() => setEscolhidas((xs) => (xs.includes(l.id) ? xs.filter((x) => x !== l.id) : [...xs, l.id]))}>
                {l.nome}<span className="num">{contaDaLista(l).numeros}</span>
              </button>
            ))}
          </div>
        ) : <p className="obs">Primeiro crie as listas de disparo.</p>}
      </div>
      <div className="dsp-sab-2">
        <label className="dsp-campo">
          <span className="cmp-l">Que horas</span>
          <input className="cx" type="time" min="07:00" max="20:00" step={900} value={hora} onChange={(e) => setHora(e.target.value)} />
        </label>
        <label className="dsp-campo">
          <span className="cmp-l">Do que é o material</span>
          <input className="cx" value={assunto} maxLength={60} onChange={(e) => setAssunto(e.target.value)} />
        </label>
      </div>
      {erro && <p className="erro dsp-erro" role="alert">{erro}</p>}
      <div className="dsp-acoes">
        {!nunca && <button type="button" className="btn" onClick={() => setMexendo(false)}>Cancelar</button>}
        <button type="submit" className="btn p" disabled={Boolean(indo)}>{indo || (cfg.ligado ? 'Salvar' : 'Salvar e ligar o envio de sábado')}</button>
      </div>
    </form>
  );

  return (
    <section className="bl dsp-sab" aria-label="Envio de sábado">
      <div className="dsp-sab-h">
        <p className="bt">Envio de sábado</p>
        {!nunca && !mexendo && (
          <button type="button" className={cfg.ligado ? 'dsp-liga on' : 'dsp-liga'} aria-pressed={cfg.ligado} disabled={Boolean(indo)}
                  onClick={() => void salvaConfig(!cfg.ligado).then((ok) => ok && avisa(cfg.ligado ? 'Envio de sábado pausado' : 'Envio de sábado ligado'))}>
            <span className="dsp-liga-b" aria-hidden="true" />{cfg.ligado ? 'Ligado' : 'Pausado'}
          </button>
        )}
      </div>

      {nunca || mexendo ? (
        <>
          {nunca && <p className="obs dsp-sab-intro">Todo sábado o material da semana sai sozinho para as listas que você escolher, com o PDF que alguém deixar aqui durante a semana.</p>}
          {formulario}
        </>
      ) : (
        <>
          <p className="dsp-sab-res">
            Todo sábado às <b>{horaFalada(minutosDa(cfg.hora) ?? 540)}</b>, material de <b>{cfg.assunto}</b> para{' '}
            {daVez.length ? <b>{juntaNomes(daVez.map((l) => l.nome))}</b> : <b className="dsp-ruim">nenhuma lista</b>}
            {' '}(<Conta n={numeros} um="número" varios="números" />).{' '}
            <button type="button" className="lnk" onClick={abre}>Mudar</button>
          </p>
          {sumiram > 0 && <p className="dsp-alerta">{plural(sumiram, 'lista escolhida foi excluída', 'listas escolhidas foram excluídas')}. Toque em Mudar e escolha de novo.</p>}
          {!aprovado && <p className="dsp-alerta">O modelo do material ainda não foi aprovado pela Meta. Sem ele, o sábado não sai.</p>}

          <ul className="dsp-sabs">
            {sabados.map((dia) => {
              const s = cfg.semanas[dia] || {};
              const sit = situacaoDoSabado(cfg, dia, agora);
              /* o sábado que passou (ou hoje depois das 21h) não muda mais; o enviado também não */
              const passou = dia < hoje || (dia === hoje && fimDeHoje);
              const aberta = !passou && semanaAberta(s) && s.estado !== 'pulado';
              /* a Meta recusou: a pessoa confere o motivo, troca o PDF se for o caso, e manda */
              const podeAgora = !passou && dia === hoje && s.estado === 'falhou';
              return (
                <li key={dia} className={`dsp-sab-l tom-${sit.tom}`}>
                  <span className="dsp-sab-d"><small>Sábado</small><b className="num">{diaCurto(dia)}</b></span>
                  <span className="dsp-sab-m">
                    <span className="dsp-sab-sit">{sit.texto}</span>
                    {s.pdf ? (
                      <span className="dsp-arq-n"><Ic n="doc" /><span>{s.pdf.nome}</span>{s.pdf.por && <small>por {s.pdf.por}</small>}</span>
                    ) : null}
                  </span>
                  <span className="dsp-sab-a">
                    {aberta && !s.pular && (
                      <button type="button" className="btn" disabled={Boolean(indo)} onClick={() => { setParaQual(dia); entrada.current?.click(); }}>
                        <Ic n="clipe" />{s.pdf ? 'Trocar o PDF' : 'Escolher o PDF'}
                      </button>
                    )}
                    {podeAgora && <button type="button" className="btn p" disabled={Boolean(indo)} onClick={() => void enviaAgora(dia)}>Enviar agora</button>}
                    {aberta && (
                      <button type="button" className="lnk" disabled={Boolean(indo)}
                              onClick={() => void mudaSemana(dia, { pular: !s.pular })}>
                        {s.pular ? 'Enviar neste sábado' : 'Não enviar neste sábado'}
                      </button>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          <input ref={entrada} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => void escolhePdf(e.target.files?.[0])} />
          <p className="obs dsp-sab-pe" aria-live="polite">
            {indo || 'Antes do sábado, confira as listas de disparo: a lista como estiver na hora é a que recebe. Sem PDF, o sábado não sai, e o sistema avisa.'}
          </p>
        </>
      )}
    </section>
  );
}

/* ================= o disparo de agora ================= */

function NovoDisparo({ listas, modelo, usuario, nomeDeQuem, uid, aoCriar, aoCriarLista }: {
  listas: ListaDeDisparo[];
  modelo: SituacaoDoModelo | null | undefined;
  usuario: Usuario;
  nomeDeQuem: string;
  uid: string;
  aoCriar: (id: string) => void;
  aoCriarLista: () => void;
}) {
  /* o que vai (15/12/2026): o PDF do material, pelo modelo do material, ou qualquer
     outro modelo aprovado, sem PDF (o aviso das férias, o recesso, a volta às aulas) */
  const [tipo, setTipo] = useState<'pdf' | 'modelo'>('pdf');
  const [escolhidas, setEscolhidas] = useState<string[]>([]);
  const [assunto, setAssunto] = useState(ASSUNTO_PADRAO);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [modeloId, setModeloId] = useState('');
  const [valores, setValores] = useState<string[]>([]);
  const [erro, setErro] = useState('');
  const [confirma, setConfirma] = useState(false);
  const [indo, setIndo] = useState('');
  const [verFora, setVerFora] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const salvos = useModelos();
  const aprovados = useMemo(() => modelosParaEnviar(salvos), [salvos]);
  const grupos = useMemo(() => [...new Set(aprovados.map((m) => m.grupo))], [aprovados]);

  const daVez = useMemo(() => listas.filter((l) => escolhidas.includes(l.id)), [listas, escolhidas]);
  const membros = useMemo(() => destinatariosDoDisparo(daVez), [daVez]);
  const aprovado = modoDemo || modelo?.estado === 'aprovado';
  const total = membros.destinatarios.length;
  const exemplo = membros.destinatarios[0]?.nome || 'Ana';
  const corpo = modeloDaBiblioteca(MODELO_DO_MATERIAL)?.corpo || '';
  const escolhido = aprovados.find((m) => m.situacao.id === modeloId) || null;
  const doModelo = escolhido ? camposParaPreencher(escolhido) : [];
  const faltaNoEscolhido = escolhido ? faltaNoModelo(escolhido, valores) : [];
  const comModelo = tipo === 'modelo';
  const pronto = comModelo
    ? total > 0 && Boolean(escolhido) && !faltaNoEscolhido.length
    : aprovado && total > 0 && Boolean(arquivo) && assunto.trim().length > 0;
  const falta = oQueFaltaNoDisparo({
    modeloAprovado: aprovado, listas: daVez.length, numeros: total, temPdf: Boolean(arquivo), assunto,
    ...(comModelo ? { modelo: { escolhido: Boolean(escolhido), falta: faltaNoEscolhido } } : {}),
  });

  function escolhe(f: File | undefined) {
    setErro(''); setConfirma(false);
    if (!f) return;
    const problema = problemaDoArquivo(f.name, f.type, f.size);
    if (problema) { setErro(problema); setArquivo(null); return; }
    setArquivo(f);
  }

  function escolheModelo(id: string) {
    setErro(''); setConfirma(false); setModeloId(id);
    const m = aprovados.find((x) => x.situacao.id === id);
    setValores(m ? m.campos.map(() => '') : []);
  }

  function limpa() {
    setArquivo(null); setEscolhidas([]); setConfirma(false); setModeloId(''); setValores([]);
    if (entrada.current) entrada.current.value = '';
  }

  async function enviaModelo() {
    if (!escolhido) return;
    const feito = mensagemDoDisparo(escolhido, valores);
    if (!feito.ok) { setErro(feito.erro); return; }
    setErro(''); setIndo('Preparando o envio…');
    if (modoDemo) {
      /* na simulação nada sai pelo WhatsApp: o disparo aparece pronto no histórico */
      const agora = new Date().toISOString();
      await cria('disparos', {
        assunto: feito.mensagem.titulo, listas: daVez.map((l) => ({ id: l.id, nome: l.nome })),
        modelo: escolhido.situacao.nome, mensagem: feito.mensagem,
        envios: membros.destinatarios.map((d) => ({ ...d, estado: 'enviado', em: agora })), fora: membros.fora,
        estado: 'concluido', criadoPor: { uid, nome: nomeDeQuem }, criadoEm: agora, terminadoEm: agora, simulacao: true,
      });
      avisa('Simulação: o disparo aparece no histórico, mas nada saiu pelo WhatsApp.');
      return;
    }
    const r = await chama(usuario, {
      acao: 'criar', listaIds: escolhidas, modelo: { id: escolhido.situacao.id, valores },
    });
    if (!r.ok || !r.id) throw new Error(r.erro || 'O disparo não começou.');
    avisa(`Enviando para ${plural(r.total || total, 'número', 'números')}`);
    aoCriar(r.id);
  }

  async function enviaPdf() {
    if (!arquivo) return;
    setErro(''); setIndo('Subindo o PDF…');
    const nome = nomeDoArquivo(arquivo.name);
    if (modoDemo) {
      const agora = new Date().toISOString();
      await cria('disparos', {
        assunto: assunto.trim(), listas: daVez.map((l) => ({ id: l.id, nome: l.nome })),
        arquivo: { caminho: '', nome, tamanho: arquivo.size }, modelo: MODELO_DO_MATERIAL,
        envios: membros.destinatarios.map((d) => ({ ...d, estado: 'enviado', em: agora })), fora: membros.fora,
        estado: 'concluido', criadoPor: { uid, nome: nomeDeQuem }, criadoEm: agora, terminadoEm: agora, simulacao: true,
      });
      avisa('Simulação: o disparo aparece no histórico, mas nada saiu pelo WhatsApp.');
      return;
    }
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

  async function envia(e: FormEvent) {
    e.preventDefault();
    if (!pronto) return;
    if (!confirma) { setConfirma(true); return; }
    try {
      if (comModelo) await enviaModelo();
      else await enviaPdf();
      limpa();
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'O disparo não começou. Tente de novo.');
    } finally {
      setIndo('');
    }
  }

  /* a prévia: o primeiro nome é o de cada um, o resto é igual para todos */
  const previa = escolhido
    ? preenche(escolhido.situacao.corpo, escolhido.campos.map((c, i) => (c.nome ? primeiroNome(exemplo) : valores[i] || '')), escolhido.campos)
    : '';

  return (
    <form className="bl dsp-novo" onSubmit={(e) => void envia(e)} aria-label="Enviar agora">
      <p className="bt">Enviar agora</p>

      <div className="dsp-campo">
        <span className="cmp-l">O que vai</span>
        <div className="dsp-esc" role="group" aria-label="O que vai no disparo">
          <button type="button" className="chip" aria-pressed={!comModelo}
                  onClick={() => { setTipo('pdf'); setConfirma(false); setErro(''); }}>
            <Ic n="doc" />Material em PDF
          </button>
          <button type="button" className="chip" aria-pressed={comModelo}
                  onClick={() => { setTipo('modelo'); setConfirma(false); setErro(''); }}>
            <Ic n="modelo" />Aviso por modelo aprovado
          </button>
        </div>
      </div>

      {!comModelo && !aprovado && (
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
                {plural(membros.fora.length, 'contato fica', 'contatos ficam')} de fora por falta de celular
              </button></>
            )}
          </p>
        )}
        {verFora && membros.fora.length > 0 && (
          <ul className="dsp-fora-l">{membros.fora.map((f, i) => <li key={`${f.nome}-${i}`}>{f.nome} <small>{f.motivo} · {f.lista}</small></li>)}</ul>
        )}
      </div>

      {comModelo ? (
        <>
          <label className="dsp-campo">
            <span className="cmp-l">Modelo</span>
            {aprovados.length ? (
              <select className="cx" value={modeloId} onChange={(e) => escolheModelo(e.target.value)}>
                <option value="">Escolha o modelo</option>
                {grupos.map((g) => (
                  <optgroup key={g} label={g}>
                    {aprovados.filter((m) => m.grupo === g).map((m) => (
                      <option key={m.situacao.id} value={m.situacao.id}>{m.titulo}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            ) : (
              <p className="obs">{salvos.length ? 'Nenhum modelo aprovado ainda. Acompanhe em Configurações, Modelos de mensagem.' : 'Carregando os modelos…'}</p>
            )}
            {escolhido?.quando && <span className="obs dsp-quando">{escolhido.quando}</span>}
          </label>

          {doModelo.map((c) => (
            <label key={c.i} className="dsp-campo">
              <span className="cmp-l">{c.rotulo}</span>
              <input className="cx" value={valores[c.i] || ''} maxLength={200} placeholder={c.exemplo ? `ex.: ${c.exemplo}` : ''}
                     onChange={(e) => { setConfirma(false); setValores((vs) => vs.map((v, j) => (j === c.i ? e.target.value : v))); }} />
            </label>
          ))}
          {escolhido && escolhido.campos.some((c) => c.nome) && (
            <p className="obs dsp-campo">O primeiro nome é o de cada um que recebe; o resto sai igual para todos.</p>
          )}

          {escolhido && (
            <div className="mdl-previa dsp-previa" aria-label="Como o aluno vai receber">
              <div className="w out p">
                <div className="b"><span className="tx">{previa}</span></div>
                {escolhido.situacao.respostas.length > 0 && (
                  <div className="bts-msg">{escolhido.situacao.respostas.map((b) => <span key={b}>{b}</span>)}</div>
                )}
              </div>
            </div>
          )}
        </>
      ) : (
        <>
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
        </>
      )}

      {erro && <p className="erro dsp-erro" role="alert">{erro}</p>}
      <div className="dsp-acoes">
        <p className={falta && !confirma ? 'obs dsp-falta' : 'obs'} aria-live="polite">
          {confirma
            ? `Confere: ${plural(total, 'número recebe', 'números recebem')} ${comModelo ? `o ${escolhido?.titulo || 'modelo'}` : 'o PDF'} agora, pelo modelo aprovado. Não dá para desfazer.`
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

/* ================= as listas e o Excel ================= */

function Listas({ listas, sabado, aoAbrir, aoLer }: {
  listas: ListaDeDisparo[];
  sabado: EnvioDeSabado;
  aoAbrir: (l: ListaDeDisparo | 'nova') => void;
  aoLer: (imp: Importacao) => void;
}) {
  const [sobre, setSobre] = useState(false);
  const [lendo, setLendo] = useState(false);
  const [erro, setErro] = useState('');
  const entrada = useRef<HTMLInputElement>(null);

  async function le(f: File | undefined) {
    if (entrada.current) entrada.current.value = '';
    if (!f) return;
    setErro(''); setLendo(true);
    try {
      const pasta = abreArquivo(f.name, new Uint8Array(await f.arrayBuffer()));
      const r = leExcelDasListas(pasta.abas.map((nome) => ({ nome, linhas: pasta.linhas(nome) })));
      if (!r.ok) { setErro(r.erro); return; }
      aoLer({ arquivo: f.name, grupos: r.grupos, abasIgnoradas: r.abasIgnoradas, temColunaDeLista: r.temColunaDeLista });
    } catch (e) {
      setErro(e instanceof ErroDoArquivo ? e.message : 'Não consegui ler esse arquivo. Salve como .xlsx ou .csv e tente de novo.');
    } finally {
      setLendo(false);
    }
  }

  const solta = (e: DragEvent) => { e.preventDefault(); setSobre(false); void le(e.dataTransfer.files?.[0]); };

  return (
    <section className={sobre ? 'bl dsp-listas sobre' : 'bl dsp-listas'}
             onDragOver={(e) => { e.preventDefault(); setSobre(true); }}
             onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSobre(false); }}
             onDrop={solta}>
      <p className="bt">Listas de disparo <span className="num">{listas.length}</span></p>

      <div className="dsp-solta">
        <Ic n="planilha" />
        <span className="dsp-solta-t">
          <b>{lendo ? 'Lendo o Excel…' : sobre ? 'Solte o Excel aqui' : 'Arraste o Excel das listas aqui'}</b>
          <small>
            ou <button type="button" className="lnk" onClick={() => entrada.current?.click()}>escolha o arquivo</button>.
            {' '}Colunas Lista, Nome, Celular e, no Kids, Responsável. A tela mostra o que muda antes de salvar.
          </small>
        </span>
        <input ref={entrada} type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden
               onChange={(e) => void le(e.target.files?.[0])} />
      </div>
      {erro && <p className="erro dsp-erro" role="alert">{erro}</p>}

      {listas.length ? (
        <ul className="dsp-ll">
          {listas.map((l) => {
            const c = contaDaLista(l);
            const noSabado = sabado.listaIds.includes(l.id);
            return (
              <li key={l.id}>
                <button type="button" onClick={() => aoAbrir(l)}>
                  <span className="dsp-ll-1">
                    <b>{l.nome}</b>
                    {noSabado && <span className="dsp-nv">sábado</span>}
                    <small><Conta n={c.numeros} um="número" varios="números" /></small>
                  </span>
                  <span className="dsp-ll-2">
                    <span><Conta n={c.contatos} um="contato" varios="contatos" /></span>
                    {c.semCelular > 0 && <span className="dsp-ruim">{c.semCelular} sem celular</span>}
                    {l.atualizadaEm && <span>mexida em {dataBR(l.atualizadaEm)}{l.atualizadaPor ? ` por ${l.atualizadaPor}` : ''}</span>}
                  </span>
                  {l.antiga && !l.contatos.length && (
                    <span className="dsp-ll-ant">Era pelos níveis da planilha de marcação, que não vale mais no disparo. Arraste o Excel ou ponha os contatos.</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="vz">Nenhuma lista ainda. Arraste o Excel com as colunas Lista, Nome e Celular, e cada lista do arquivo vira uma lista aqui.</p>
      )}
      <div className="fim dsp-ll-pe">
        <button className="btn" onClick={() => aoAbrir('nova')}><Ic n="mais" />Nova lista à mão</button>
      </div>
    </section>
  );
}

/* ---- conferir o Excel antes de salvar ---- */

function ConfereExcel({ imp, listas, nomeDeQuem, aoFechar }: {
  imp: Importacao;
  listas: ListaDeDisparo[];
  nomeDeQuem: string;
  aoFechar: () => void;
}) {
  const [destinos, setDestinos] = useState<Record<string, DestinoDoGrupo>>(
    () => Object.fromEntries(imp.grupos.map((g) => [g.nome, destinoSugerido(g.nome, listas)])),
  );
  const [aberto, setAberto] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const plano = useMemo(() => planoDaImportacao(imp.grupos, listas, destinos), [imp.grupos, listas, destinos]);
  const tocadas = new Set(plano.listas.flatMap((p) => (p.destino.tipo === 'lista' ? [p.destino.id] : [])));
  const intocadas = listas.filter((l) => !tocadas.has(l.id));
  const valorDo = (d: DestinoDoGrupo) => (d.tipo === 'lista' ? `l:${d.id}` : d.tipo);

  function escolhe(grupo: string, valor: string) {
    setDestinos((ds) => ({
      ...ds,
      [grupo]: valor === 'nao' ? { tipo: 'nao' } : valor === 'nova' ? { tipo: 'nova', nome: grupo } : { tipo: 'lista', id: valor.slice(2) },
    }));
  }

  async function salva() {
    if (!plano.listas.length) { setErro('Nada para salvar: escolha para onde vai pelo menos uma lista do Excel.'); return; }
    if (plano.listas.some((p) => !p.nome.trim())) { setErro('Dê um nome para cada lista nova.'); return; }
    setSalvando(true); setErro('');
    const agora = new Date().toISOString();
    const ops: OpGravacao[] = plano.listas.map((p) => {
      const campos = { ...listaParaGravar({ nome: p.nome, contatos: p.contatos }), atualizadaEm: agora, atualizadaPor: nomeDeQuem };
      return p.destino.tipo === 'lista'
        ? { tipo: 'atualizar', colecao: 'listas_disparo', id: p.destino.id, campos }
        : { tipo: 'definir', colecao: 'listas_disparo', id: novoId('listas_disparo'), campos: { ...campos, criadaPor: nomeDeQuem, criadaEm: agora } };
    });
    try {
      await grava(ops);
      avisa(`${plural(ops.length, 'lista salva', 'listas salvas')} do Excel`);
      aoFechar();
    } catch {
      setErro('Não consegui salvar agora. Tente de novo.');
      setSalvando(false);
    }
  }

  return (
    <div className="mod" onMouseDown={(e) => { if (e.target === e.currentTarget && !salvando) aoFechar(); }}>
      <div className="mod-c dsp-mod" role="dialog" aria-modal="true" aria-label="Conferir o Excel">
        <header className="pp-mod-h">
          <b>Conferir o Excel</b>
          <button type="button" className="ib" aria-label="Fechar" onClick={aoFechar}><Ic n="x" /></button>
        </header>
        <p className="obs dsp-imp-intro">
          <Ic n="planilha" /> <span><b>{imp.arquivo}</b>. {imp.temColunaDeLista ? 'Cada valor da coluna Lista' : 'Cada aba'} é uma lista.
          {imp.abasIgnoradas.length > 0 && ` A aba ${juntaNomes(imp.abasIgnoradas)} ficou de fora (sem os títulos Nome e Celular).`}</span>
        </p>

        <div className="dsp-campo">
          <span className="cmp-l">Para onde vai cada lista do Excel</span>
          <ul className="dsp-imp">
            {imp.grupos.map((g) => {
              const d = destinos[g.nome] || { tipo: 'nao' };
              return (
                <li key={g.nome}>
                  <span className="dsp-imp-g">
                    <b>{g.nome}</b>
                    <small>
                      <Conta n={g.contatos.length} um="contato" varios="contatos" />
                      {g.semCelular > 0 && <span className="dsp-ruim"> · {g.semCelular} sem celular</span>}
                      {g.repetidos > 0 && ` · ${plural(g.repetidos, 'linha repetida tirada', 'linhas repetidas tiradas')}`}
                    </small>
                  </span>
                  <span className="dsp-imp-d">
                    <select className="cx" aria-label={`Para onde vai ${g.nome}`} value={valorDo(d)} onChange={(e) => escolhe(g.nome, e.target.value)}>
                      {listas.map((l) => <option key={l.id} value={`l:${l.id}`}>{l.nome}</option>)}
                      <option value="nova">Criar lista nova</option>
                      <option value="nao">Não salvar</option>
                    </select>
                    {d.tipo === 'nova' && (
                      <input className="cx" aria-label="Nome da lista nova" value={d.nome} maxLength={60}
                             onChange={(e) => setDestinos((ds) => ({ ...ds, [g.nome]: { tipo: 'nova', nome: e.target.value } }))} />
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="dsp-campo">
          <span className="cmp-l">O que muda</span>
          <ul className="dsp-plano">
            {plano.listas.map((p) => {
              const k = p.destino.tipo === 'lista' ? p.destino.id : `nova-${p.nome}`;
              const ve = aberto === k;
              return (
                <li key={k}>
                  <button type="button" className="dsp-plano-1" onClick={() => setAberto(ve ? null : k)} aria-expanded={ve}>
                    <b>{p.nome}</b>{p.destino.tipo === 'nova' && <span className="dsp-nv">nova</span>}
                    <span className="dsp-plano-n">
                      {p.entram.length > 0 && <span className="dsp-bom">entram <b className="num">{p.entram.length}</b></span>}
                      {p.saem.length > 0 && <span className="dsp-ruim">saem <b className="num">{p.saem.length}</b></span>}
                      <span>ficam <b className="num">{p.ficam}</b></span>
                      {!p.entram.length && !p.saem.length && <span>sem mudança</span>}
                    </span>
                  </button>
                  {ve && (
                    <div className="dsp-det">
                      {p.entram.length > 0 && <><p className="dsp-det-t">Entram</p><ul>{p.entram.map((c) => <LinhaDoContato key={chaveDoContato(c)} c={c} />)}</ul></>}
                      {p.saem.length > 0 && <><p className="dsp-det-t">Saem</p><ul>{p.saem.map((c) => <LinhaDoContato key={chaveDoContato(c)} c={c} />)}</ul></>}
                      {!p.entram.length && !p.saem.length && <p className="obs">A lista fica igual.</p>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {plano.movidos.length > 0 && (
            <p className="obs dsp-movidos">
              <b>Mudaram de lista:</b> {plano.movidos.slice(0, 8).map((m) => `${m.nome} (${m.de} → ${m.para})`).join('; ')}
              {plano.movidos.length > 8 && ` e mais ${plano.movidos.length - 8}`}.
            </p>
          )}
          {intocadas.length > 0 && <p className="obs">Não estão no Excel e ficam como estão: {juntaNomes(intocadas.map((l) => l.nome))}.</p>}
          {plano.ignorados > 0 && <p className="obs">{plural(plano.ignorados, 'contato não vai ser salvo', 'contatos não vão ser salvos')} (Não salvar).</p>}
        </div>

        {erro && <p className="erro dsp-erro" role="alert">{erro}</p>}
        <div className="dsp-acoes">
          <span className="dsp-espaco" />
          <button type="button" className="btn" onClick={aoFechar} disabled={salvando}>Cancelar</button>
          <button type="button" className="btn p" onClick={() => void salva()} disabled={salvando || !plano.listas.length}>
            {salvando ? 'Salvando…' : `Salvar ${plural(plano.listas.length, 'lista', 'listas')}`}
          </button>
        </div>
      </div>
    </div>
  );
}

function LinhaDoContato({ c }: { c: ContatoDaLista }) {
  const r = destinoDoContato(c);
  return (
    <li>
      {c.nome || 'Sem nome'}{c.responsavel ? ` (responsável: ${c.responsavel})` : ''}
      <small className={r.ok ? 'num' : 'dsp-ruim'}>{r.ok ? celularDaPlanilha(c.telefone) : r.motivo}</small>
    </li>
  );
}

/* ---- a lista aberta: mover, tirar e pôr à mão ---- */

function EditorDeLista({ lista, listas, nomeDeQuem, aoFechar }: {
  lista: ListaDeDisparo | null;
  listas: ListaDeDisparo[];
  nomeDeQuem: string;
  aoFechar: () => void;
}) {
  const [nome, setNome] = useState(lista?.nome || '');
  const [contatos, setContatos] = useState<ContatoDaLista[]>(lista?.contatos || []);
  /* quem vai para outra lista quando salvar: chave do contato -> id da lista */
  const [vaoPara, setVaoPara] = useState<{ contato: ContatoDaLista; para: string }[]>([]);
  const [procura, setProcura] = useState('');
  const [cNome, setCNome] = useState('');
  const [cFone, setCFone] = useState('');
  const [cResp, setCResp] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [apagar, setApagar] = useState(false);

  const outras = listas.filter((l) => l.id !== lista?.id);
  const nomeDaLista = (id: string) => listas.find((l) => l.id === id)?.nome || 'outra lista';
  const visiveis = useMemo(() => {
    const q = normaliza(procura.trim());
    const d = q.replace(/\D/g, '');
    return contatos.filter((c) => !q || normaliza(c.nome).includes(q) || normaliza(c.responsavel || '').includes(q) || (d.length >= 3 && c.telefone.includes(d)));
  }, [contatos, procura]);
  const conta = contaDaLista({ nome, contatos });

  const tira = (c: ContatoDaLista) => setContatos((xs) => xs.filter((x) => x !== c));
  function move(c: ContatoDaLista, para: string) {
    if (!para) return;
    setContatos((xs) => xs.filter((x) => x !== c));
    setVaoPara((xs) => [...xs, { contato: c, para }]);
  }
  function desfazMove(i: number) {
    const m = vaoPara[i];
    setVaoPara((xs) => xs.filter((_, j) => j !== i));
    setContatos((xs) => [...xs, m.contato]);
  }
  function poe() {
    const r = leContato(cNome, cFone, cResp);
    if (!r.ok) { setErro(r.erro); return; }
    if (contatos.some((x) => chaveDoContato(x) === chaveDoContato(r.contato))) { setErro('Esse contato já está na lista.'); return; }
    setErro(''); setContatos((xs) => [...xs, r.contato]); setCNome(''); setCFone(''); setCResp('');
  }

  async function salva(e: FormEvent) {
    e.preventDefault();
    const dados = listaParaGravar({ nome, contatos });
    if (!dados.nome) { setErro('Dê um nome para a lista, por exemplo "Conversation A2".'); return; }
    setSalvando(true); setErro('');
    const agora = new Date().toISOString();
    const ops: OpGravacao[] = [];
    const quem = { atualizadaEm: agora, atualizadaPor: nomeDeQuem };
    if (lista) ops.push({ tipo: 'atualizar', colecao: 'listas_disparo', id: lista.id, campos: { ...dados, ...quem } });
    else ops.push({ tipo: 'definir', colecao: 'listas_disparo', id: novoId('listas_disparo'), campos: { ...dados, ...quem, criadaPor: nomeDeQuem, criadaEm: agora } });
    /* quem mudou de lista entra na outra no mesmo lote */
    for (const id of [...new Set(vaoPara.map((m) => m.para))]) {
      const alvo = listas.find((l) => l.id === id);
      if (!alvo) continue;
      const novos = semRepetidos([...alvo.contatos, ...vaoPara.filter((m) => m.para === id).map((m) => m.contato)]).contatos;
      ops.push({ tipo: 'atualizar', colecao: 'listas_disparo', id, campos: { ...listaParaGravar({ nome: alvo.nome, contatos: novos }), ...quem } });
    }
    try {
      await grava(ops);
      avisa(vaoPara.length ? `Lista salva, e ${plural(vaoPara.length, 'contato mudou', 'contatos mudaram')} de lista` : lista ? 'Lista salva' : 'Lista criada');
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

        {lista?.antiga && (
          <p className="dsp-alerta">Esta lista era pelos níveis da planilha de marcação, que não vale mais no disparo. Arraste o Excel na tela dos Disparos ou ponha os contatos abaixo.</p>
        )}

        <div className="dsp-campo">
          <span className="cmp-l">
            Contatos <span className="num">{contatos.length}</span>
            {conta.semCelular > 0 && <small className="dsp-ruim">{conta.semCelular} sem celular</small>}
          </span>
          {contatos.length > 8 && (
            <input className="cx dsp-procura" value={procura} placeholder="Procurar pelo nome ou celular" onChange={(e) => setProcura(e.target.value)} aria-label="Procurar na lista" />
          )}
          {contatos.length ? (
            <ul className="dsp-mb">
              {visiveis.map((c) => {
                const r = destinoDoContato(c);
                return (
                  <li key={chaveDoContato(c)}>
                    <span className="dsp-mb-n">
                      <span>{c.nome || 'Sem nome'}</span>
                      {c.responsavel && <small>responsável: {c.responsavel}</small>}
                    </span>
                    <small className={r.ok ? 'num' : 'dsp-ruim'}>{r.ok ? celularDaPlanilha(c.telefone) : r.motivo}</small>
                    {outras.length > 0 && (
                      <select className="dsp-mover" value="" aria-label={`Mover ${c.nome} para outra lista`} onChange={(e) => move(c, e.target.value)}>
                        <option value="">Mover para…</option>
                        {outras.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
                      </select>
                    )}
                    <button type="button" className="lnk" onClick={() => tira(c)}>Tirar</button>
                  </li>
                );
              })}
              {!visiveis.length && <li className="obs">Ninguém com esse nome ou celular.</li>}
            </ul>
          ) : <p className="obs">Lista vazia. Ponha os contatos abaixo, ou arraste o Excel na tela dos Disparos.</p>}
        </div>

        {vaoPara.length > 0 && (
          <div className="dsp-campo">
            <span className="cmp-l">Vão para outra lista quando salvar</span>
            <ul className="dsp-mb">
              {vaoPara.map((m, i) => (
                <li key={`${chaveDoContato(m.contato)}-${i}`}>
                  <span className="dsp-mb-n"><span>{m.contato.nome}</span><small>para {nomeDaLista(m.para)}</small></span>
                  <button type="button" className="lnk" onClick={() => desfazMove(i)}>Desfazer</button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="dsp-campo">
          <span className="cmp-l">Pôr um contato à mão</span>
          <div className="dsp-av">
            <input className="cx" value={cNome} placeholder="Nome do aluno" onChange={(e) => setCNome(e.target.value)} aria-label="Nome do aluno" />
            <input className="cx" value={cFone} placeholder="(49) 99123-4567" inputMode="tel" onChange={(e) => setCFone(e.target.value)} aria-label="Celular" />
            <input className="cx" value={cResp} placeholder="Responsável (Kids)" onChange={(e) => setCResp(e.target.value)} aria-label="Responsável, no Kids" />
            <button type="button" className="btn" onClick={poe}>Pôr na lista</button>
          </div>
          <p className="obs">No Kids, escreva o responsável: é ele quem recebe e é cumprimentado pelo nome.</p>
        </div>

        {erro && <p className="erro dsp-erro" role="alert">{erro}</p>}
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

/* ================= o que já foi, em pastas por semana ================= */

function PastaDaSemana({ rotulo, aberta, resumo, children }: {
  rotulo: string;
  aberta: boolean;
  resumo: { disparos: number; enviados: number; falhas: number; pendentes: number; fora: number };
  children: ReactNode;
}) {
  const [ve, setVe] = useState(aberta);
  return (
    <li className={ve ? 'dsp-pasta aberta' : 'dsp-pasta'}>
      <button type="button" className="dsp-pasta-h" onClick={() => setVe((v) => !v)} aria-expanded={ve}>
        <Ic n="pasta" />
        <span className="dsp-pasta-t">
          <b>Semana de {rotulo}</b>
          <small>
            <Conta n={resumo.disparos} um="disparo" varios="disparos" />
            {' · '}<span className="dsp-bom"><b className="num">{resumo.enviados}</b> deram certo</span>
            {resumo.falhas > 0 && <>{' · '}<span className="dsp-ruim"><b className="num">{resumo.falhas}</b> deram erro</span></>}
            {resumo.pendentes > 0 && <>{' · '}<b className="num">{resumo.pendentes}</b> faltam</>}
            {resumo.fora > 0 && <>{' · '}<b className="num">{resumo.fora}</b> sem celular</>}
          </small>
        </span>
        <Ic n="seta" c="dsp-pasta-s" />
      </button>
      {ve && children}
    </li>
  );
}

function LinhaDoDisparo({ d, rodandoAqui, aoContinuar, aoMudar }: {
  d: Disparo;
  rodandoAqui: boolean;
  aoContinuar: () => void;
  aoMudar: (acao: 'parar' | 'retomar') => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [verCertos, setVerCertos] = useState(false);
  const r = resumoDoDisparo(d.envios || []);
  const falhas = (d.envios || []).filter((e) => e.estado === 'falhou');
  const certos = (d.envios || []).filter((e) => e.estado === 'enviado');
  const feitos = r.enviados + r.falhas;
  return (
    <li>
      <button type="button" className="dsp-h1" onClick={() => setAberto((a) => !a)} aria-expanded={aberto}>
        <span className="dsp-h-t">
          <b>{nomeDoDisparo(d)}{d.sabado && <span className="dsp-nv">sábado</span>}</b>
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
        <span><b className="num">{r.enviados}</b> deram certo</span>
        {r.falhas > 0 && <span className="dsp-ruim"><b className="num">{r.falhas}</b> deram erro</span>}
        {r.pendentes > 0 && <span><b className="num">{r.pendentes}</b> faltam</span>}
        {(d.fora || []).length > 0 && <span>{d.fora.length} sem celular</span>}
        <span className="dsp-h-acoes">
          {d.estado === 'enviando' && !rodandoAqui && <button type="button" className="btn" onClick={aoContinuar}>Continuar o envio</button>}
          {d.estado === 'enviando' && rodandoAqui && <span className="obs">Enviando…</span>}
          {d.estado === 'enviando' && <button type="button" className="btn" onClick={() => aoMudar('parar')}>Parar</button>}
          {d.estado === 'parado' && r.pendentes > 0 && <button type="button" className="btn" onClick={() => aoMudar('retomar')}>Retomar</button>}
        </span>
      </p>
      {aberto && (
        <div className="dsp-det">
          <p className="obs">
            {d.mensagem ? <>Pelo modelo <b>{d.mensagem.titulo}</b>: “{textoDoEnvio(d, 'Ana')}”</> : `Material de ${d.assunto}.`}
            {' '}Entregue e lido aparecem em cada conversa, como qualquer mensagem.
          </p>
          {falhas.length > 0 && (
            <>
              <p className="dsp-det-t dsp-ruim">Deram erro</p>
              <ul>{falhas.map((e, i) => <LinhaDoEnvio key={`${e.telefone}-${i}`} e={e} />)}</ul>
            </>
          )}
          {(d.fora || []).length > 0 && (
            <>
              <p className="dsp-det-t">Ficaram de fora, sem celular</p>
              <ul>{d.fora.map((f, i) => <li key={`${f.nome}-${i}`}>{f.nome} <small>{f.motivo}{f.lista ? ` · ${f.lista}` : ''}</small></li>)}</ul>
            </>
          )}
          {certos.length > 0 && (
            <>
              <button type="button" className="dsp-det-t dsp-bom dsp-det-b" onClick={() => setVerCertos((v) => !v)} aria-expanded={verCertos}>
                Deram certo ({certos.length}) {verCertos ? '▴' : '▾'}
              </button>
              {verCertos && <ul>{certos.map((e, i) => <LinhaDoEnvio key={`${e.telefone}-${i}`} e={e} />)}</ul>}
            </>
          )}
          {!falhas.length && !(d.fora || []).length && r.enviados === r.total && <p className="obs">Todo mundo recebeu.</p>}
        </div>
      )}
    </li>
  );
}

function LinhaDoEnvio({ e }: { e: EnvioDoDisparo }) {
  return (
    <li>
      {e.nome}{e.aluno ? ` (responsável por ${e.aluno})` : ''} <small className="num">{telefoneLegivel(e.telefone)}</small>
      {e.lista && <small>{e.lista}</small>}
      {e.erro && <small className="dsp-motivo">{e.erro}</small>}
    </li>
  );
}
