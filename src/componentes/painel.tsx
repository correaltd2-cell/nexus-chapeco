'use client';
/* O Painel do atendimento (03/12/2026): tempo de resposta contado só no horário de
   atendimento, as principais situações, o que ficou sem resolver e a nota que a IA dá
   ao atendimento lendo cada conversa. As contas são de dominio/painel.ts; no sistema
   de verdade quem soma é /api/painel (milhares de mensagens não vêm para o navegador),
   e na simulação a tela soma os dados fictícios aqui mesmo. */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Ic } from '@/componentes/icones';
import { SetorTag } from '@/componentes/setor';
import { useSessao } from '@/componentes/sessao';
import { busca, modoDemo } from '@/lib/dados/fonte';
import { NOME_SETOR } from '@/lib/dominio/acessos';
import { leAutomatico, type ConfigAutomatico } from '@/lib/dominio/automatico';
import { horarioEmTexto, type Faixa } from '@/lib/dominio/horario';
import { NOME_DA_SITUACAO } from '@/lib/dominio/leitura';
import {
  META_MINUTOS, NOME_DO_PERIODO, inicioDoPeriodo, minutosEmTexto, montaPainel,
  type ConversaDoPainel, type LinhaDoPainel, type MensagemDoPainel, type Painel, type Periodo,
} from '@/lib/dominio/painel';

type Estado = { painel: Painel; faixas: Faixa[]; geradoEm: string } | { erro: string } | null;

async function somaNaSimulacao(periodo: Periodo) {
  const agora = new Date();
  const desde = inicioDoPeriodo(periodo, agora).toISOString();
  const [configs, conversas, mensagens] = await Promise.all([
    busca('config', []),
    busca('conversas', [{ campo: 'ultimaEm', op: '>=', valor: desde }]),
    busca('mensagens', [{ campo: 'criadaEm', op: '>=', valor: desde }]),
  ]);
  const faixas = leAutomatico(configs.find((c) => c.id === 'automatico') as Partial<ConfigAutomatico> | undefined).faixas;
  const painel = montaPainel(mensagens as unknown as MensagemDoPainel[], conversas as unknown as ConversaDoPainel[],
    faixas, { desde, ate: agora.toISOString() }, agora);
  return { painel, faixas, geradoEm: agora.toISOString() };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const hora = (iso: string) => new Date(iso).toLocaleString('pt-BR', {
  day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo',
});

async function pega(p: Periodo, usuario: ReturnType<typeof useSessao>['usuario']): Promise<Estado> {
  try {
    if (modoDemo) return await somaNaSimulacao(p);
    if (!usuario) return null;
    const r = await fetch(`/api/painel?periodo=${p}`, { headers: { authorization: `Bearer ${await usuario.getIdToken()}` } });
    const j = (await r.json().catch(() => ({}))) as { ok?: boolean; erro?: string; painel?: Painel; faixas?: Faixa[]; geradoEm?: string };
    return j.ok && j.painel ? { painel: j.painel, faixas: j.faixas || [], geradoEm: j.geradoEm || '' } : { erro: j.erro || 'Não consegui montar o Painel agora.' };
  } catch {
    return { erro: 'Não consegui falar com o servidor. Confira a internet e toque em Atualizar.' };
  }
}

export default function PainelDoAtendimento() {
  const { usuario } = useSessao();
  const [periodo, setPeriodo] = useState<Periodo>('7d');
  const [vez, setVez] = useState(0);
  const chave = `${periodo}:${vez}:${usuario?.uid || ''}`;
  const [resultado, setResultado] = useState<{ chave: string; estado: Estado }>({ chave: '', estado: null });

  useEffect(() => {
    let vivo = true;
    void pega(periodo, usuario).then((e) => { if (vivo) setResultado({ chave, estado: e }); });
    return () => { vivo = false; };
  }, [chave, periodo, usuario]);

  const carregando = resultado.chave !== chave;
  const estado = resultado.estado;
  const pn = estado && 'painel' in estado ? estado.painel : null;

  return (
    <div className="pn">
      <header className="vh">
        <h1>Painel</h1>
        <div className="ag-seg" role="group" aria-label="Período">
          {(Object.keys(NOME_DO_PERIODO) as Periodo[]).map((p) => (
            <button key={p} type="button" aria-pressed={periodo === p} onClick={() => setPeriodo(p)}>{NOME_DO_PERIODO[p]}</button>
          ))}
        </div>
        <div className="fim">
          <button className="btn" onClick={() => setVez((v) => v + 1)} disabled={carregando}>
            <Ic n="troca" />{carregando ? 'Atualizando…' : 'Atualizar'}
          </button>
        </div>
      </header>

      <div className="pn-corpo">
        {estado && 'erro' in estado && <p className="pn-erro">{estado.erro}</p>}
        {!estado && <p className="vz">Somando o atendimento…</p>}
        {pn && estado && 'faixas' in estado && <Corpo pn={pn} faixas={estado.faixas} geradoEm={estado.geradoEm} />}
      </div>
    </div>
  );
}

function Corpo({ pn, faixas, geradoEm }: { pn: Painel; faixas: Faixa[]; geradoEm: string }) {
  const t = pn.tempo;
  const maxHora = Math.max(1, ...pn.porHora);
  /* das 7h às 22h sempre; fora disso, só a hora que teve mensagem */
  const horas = pn.porHora.map((n, h) => ({ h, n })).filter((x) => (x.h >= 7 && x.h <= 22) || x.n > 0);
  const maxAssunto = Math.max(1, ...pn.situacoes.map((s) => s.total));
  const maxNota = Math.max(1, ...pn.nota.distribuicao);
  const lidasTotal = pn.porSituacao.resolvida + pn.porSituacao.pendente + pn.porSituacao.sem_resposta;

  return (
    <>
      <p className="pn-nota">
        Tempo contado só no horário de atendimento ({horarioEmTexto(faixas) || 'sem horário definido'}).
        A meta é responder em até {META_MINUTOS} min. {geradoEm && <>Atualizado às {hora(geradoEm).slice(-5)}.</>}
      </p>

      <section className="rel-kpis pn-kpis" aria-label="Tempo de resposta">
        <Kpi rotulo="Tempo médio de resposta" valor={t.respostas ? minutosEmTexto(t.media) : 'sem dado'} sub={`mediana ${t.respostas ? minutosEmTexto(t.mediana) : 'sem dado'}`} />
        <Kpi rotulo={`Respondidas em até ${META_MINUTOS} min`} valor={t.respostas ? pct(t.dentroDaMeta) : 'sem dado'} sub={`${t.respostas} respostas da equipe`} />
        <Kpi rotulo="Esperando agora" valor={String(pn.esperandoAgora.length)} alerta={pn.esperandoAgora.some((l) => (l.minutos || 0) > 30)}
             sub={pn.esperandoAgora[0] ? `a mais antiga há ${minutosEmTexto(pn.esperandoAgora[0].minutos || 0)}` : 'ninguém esperando'} />
        <Kpi rotulo="Conversas" valor={String(pn.conversas)} sub={`${pn.novas} novas no período`} />
        <Kpi rotulo="Mensagens recebidas" valor={String(pn.recebidas)} sub={`${pn.foraDoHorario} com a escola fechada`} />
        <Kpi rotulo="Nota do atendimento" valor={pn.nota.avaliadas ? pn.nota.media.toFixed(1).replace('.', ',') : 'sem dado'}
             sub={pn.nota.avaliadas ? `de 5, em ${pn.nota.avaliadas} conversas lidas pela IA` : 'a IA ainda não leu'} />
      </section>

      <div className="pn-duas">
        <section className="bl">
          <p className="bt">Problemas sem resolver <span className="num">{pn.pendencias.length}</span></p>
          {pn.pendencias.length
            ? <Linhas linhas={pn.pendencias.slice(0, 15)} mostraEspera />
            : <p className="vz">Nada pendente no período. Quando a IA ler uma conversa que ficou sem solução, ela aparece aqui.</p>}
        </section>

        <section className="bl">
          <p className="bt">Principais situações</p>
          {pn.situacoes.length ? (
            <ul className="rel-barras pn-barras">
              {pn.situacoes.map((s) => (
                <li key={s.assunto} title={`${s.total} conversas, ${s.pendentes} sem resolver`}>
                  <span className="rel-barras-n">{s.assunto}</span>
                  <span className="rel-barras-t">
                    <span className="rel-barra" style={{ width: `${(s.total / maxAssunto) * 100}%` }} />
                    <b className="num">{s.total}</b>
                    {s.pendentes > 0 && <small className="pn-pend">{s.pendentes} sem resolver</small>}
                  </span>
                </li>
              ))}
            </ul>
          ) : <p className="vz">A IA ainda não leu conversas deste período.</p>}
          {lidasTotal > 0 && (
            <p className="pn-sit">
              {(['resolvida', 'pendente', 'sem_resposta'] as const).map((s) => (
                <span key={s}><b className="num">{pn.porSituacao[s]}</b> {NOME_DA_SITUACAO[s].toLowerCase()}</span>
              ))}
            </p>
          )}
          <p className="pn-rodape">
            {pn.lidas} conversas lidas pela IA{pn.semLeitura ? `, ${pn.semLeitura} na fila (ela lê depois que a conversa para por 20 min)` : ''}.
          </p>
        </section>
      </div>

      <div className="pn-duas">
        <section className="bl">
          <p className="bt">Tempo de resposta por pessoa</p>
          <Tabela linhas={pn.porPessoa.map((x) => ({ chave: x.nome, nome: x.nome, t: x.tempo }))} vazio="Ninguém da equipe respondeu no período." />
        </section>
        <section className="bl">
          <p className="bt">Tempo de resposta por setor</p>
          <Tabela linhas={pn.porSetor.map((x) => ({ chave: x.setor, nome: NOME_SETOR[x.setor], setor: x.setor, t: x.tempo }))} vazio="Sem respostas no período." />
          <p className="pn-rodape">Pelo setor em que a conversa está agora.</p>
        </section>
      </div>

      <div className="pn-duas">
        <section className="bl">
          <p className="bt">Mensagens recebidas por hora</p>
          {pn.recebidas ? (
            <div className="pn-horas" role="img" aria-label="Mensagens recebidas por hora do dia">
              {horas.map(({ h, n }) => (
                <div key={h} className="pn-hora" title={`${h}h: ${n} mensagens`}>
                  <span className="pn-hora-b" style={{ height: `${(n / maxHora) * 100}%` }} />
                  <small className="num">{h}</small>
                </div>
              ))}
            </div>
          ) : <p className="vz">Nenhuma mensagem de contato no período.</p>}
        </section>

        <section className="bl">
          <p className="bt">Avaliação da IA</p>
          {pn.nota.avaliadas ? (
            <>
              <ul className="rel-barras pn-barras">
                {[5, 4, 3, 2, 1].map((n) => (
                  <li key={n}>
                    <span className="rel-barras-n">Nota {n}</span>
                    <span className="rel-barras-t">
                      <span className="rel-barra" style={{ width: `${(pn.nota.distribuicao[n - 1] / maxNota) * 100}%` }} />
                      <b className="num">{pn.nota.distribuicao[n - 1]}</b>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="pn-sit">
                <span><b className="num">{pn.nota.positivo}</b> saíram satisfeitos</span>
                <span><b className="num">{pn.nota.neutro}</b> neutros</span>
                <span><b className="num">{pn.nota.negativo}</b> insatisfeitos</span>
              </p>
              {pn.piores.length > 0 && (
                <>
                  <p className="bt">Atendimentos com nota baixa</p>
                  <Linhas linhas={pn.piores} />
                </>
              )}
            </>
          ) : <p className="vz">A IA lê cada conversa depois que ela para e dá uma nota de 1 a 5 ao atendimento da equipe.</p>}
        </section>
      </div>
    </>
  );
}

function Kpi({ rotulo, valor, sub, alerta }: { rotulo: string; valor: string; sub?: string; alerta?: boolean }) {
  return (
    <div className={`rel-kpi${alerta ? ' alerta' : ''}`}>
      <span>{rotulo}</span><b className="num">{valor}</b>{sub && <small>{sub}</small>}
    </div>
  );
}

function Linhas({ linhas, mostraEspera }: { linhas: LinhaDoPainel[]; mostraEspera?: boolean }) {
  return (
    <ul className="pn-linhas">
      {linhas.map((l) => (
        <li key={l.conversaId}>
          <Link href={`/conversas?conversa=${l.conversaId}`}>
            <span className="pn-l1">
              <b>{l.nome}</b>
              <SetorTag setor={l.setor} />
              {mostraEspera && l.minutos !== undefined && <span className={`pn-espera${l.minutos > 30 ? ' tarde' : ''}`}>esperando há {minutosEmTexto(l.minutos)}</span>}
              {l.nota !== undefined && <span className="pn-espera">nota {l.nota}</span>}
              <small className="num">{hora(l.quando)}</small>
            </span>
            <span className="pn-l2">{l.texto}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Tabela({ linhas, vazio }: { linhas: { chave: string; nome: string; setor?: Parameters<typeof SetorTag>[0]['setor']; t: Painel['tempo'] }[]; vazio: string }) {
  if (!linhas.length) return <p className="vz">{vazio}</p>;
  return (
    <table className="rel-tab pn-tab">
      <thead><tr><th>Quem</th><th className="num-col">Respostas</th><th className="num-col">Média</th><th className="num-col">Até {META_MINUTOS} min</th><th className="num-col">Maior</th></tr></thead>
      <tbody>
        {linhas.map((l) => (
          <tr key={l.chave}>
            <td>{l.setor ? <SetorTag setor={l.setor} /> : l.nome}</td>
            <td className="num num-col">{l.t.respostas}</td>
            <td className="num num-col">{minutosEmTexto(l.t.media)}</td>
            <td className={`num num-col${l.t.dentroDaMeta < 0.5 ? ' pn-ruim' : ''}`}>{pct(l.t.dentroDaMeta)}</td>
            <td className="num num-col">{minutosEmTexto(l.t.maior)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
