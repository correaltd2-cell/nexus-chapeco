/* O Painel do atendimento (03/12/2026, pedido do cliente: "tempo de resposta, dentro do
   horário comercial, principais situações que aconteceram, problemas que não foram
   resolvidos" e a IA "avaliando o atendimento"). Contas puras, sem banco: a tela pega as
   mensagens e as conversas do período e chama `montaPainel`.

   Tempo de resposta: a fala do contato abre uma espera, e a primeira mensagem de alguém
   da equipe depois dela fecha. O robô não fecha espera (ele não é gente), e conversa
   encerrada antes de alguém responder não conta (o robô resolveu ou o contato sumiu).
   A espera é medida só em minutos de atendimento (`minutosUteis`): a mensagem das 23h
   respondida às 8h05 conta 5 minutos.
   Prova: node --experimental-strip-types testes/painel.ts */
import type { Conversa, Mensagem, Setor } from './tipos';
import { estaAberto, minutosUteis, relogioLocal, type Faixa } from './horario.ts';
import { NOME_DA_SITUACAO, type AnaliseDaConversa, type SituacaoDaLeitura } from './leitura.ts';

/** A meta da escola para responder: até 15 minutos de atendimento. */
export const META_MINUTOS = 15;

export type MensagemDoPainel = Pick<Mensagem, 'conversaId' | 'direcao' | 'autor' | 'autorNome' | 'assinadaComo' | 'criadaEm'>
  & Partial<Pick<Mensagem, 'disparoId'>>;
export type ConversaDoPainel = Pick<Conversa, 'id' | 'nome' | 'setor' | 'estado' | 'ultimaEm' | 'criadaEm'>
  & Partial<Pick<Conversa, 'encerradaEm' | 'aguardandoDesde' | 'etiquetas'>> & { analise?: AnaliseDaConversa | null };

export interface Espera {
  conversaId: string;
  desde: string;
  ate?: string;        // vazio: ainda esperando
  minutos: number;     // minutos de atendimento
  quem?: string;       // quem respondeu
}

/** As esperas de uma conversa, na ordem. */
export function esperasDa(ms: MensagemDoPainel[], faixas: Faixa[], c?: Pick<ConversaDoPainel, 'estado' | 'encerradaEm'>, agora?: Date): Espera[] {
  const falas = ms.filter((m) => m.autor !== 'sistema').sort((a, b) => a.criadaEm.localeCompare(b.criadaEm));
  const saida: Espera[] = [];
  let aberta: string | null = null;
  for (const m of falas) {
    if (m.autor === 'cliente') {
      if (!aberta) aberta = m.criadaEm;
    } else if (m.autor === 'humano' && aberta && !m.disparoId) {
      /* o material de um disparo sai para todos de uma vez: não responde quem estava esperando */
      saida.push({
        conversaId: m.conversaId, desde: aberta, ate: m.criadaEm,
        minutos: minutosUteis(faixas, new Date(aberta), new Date(m.criadaEm)),
        quem: (m.assinadaComo || m.autorNome || '').trim() || 'Equipe',
      });
      aberta = null;
    }
  }
  if (aberta && agora) {
    const encerrou = c?.estado === 'encerrada' && (!c.encerradaEm || c.encerradaEm >= aberta);
    if (!encerrou) {
      saida.push({ conversaId: falas[0].conversaId, desde: aberta, minutos: minutosUteis(faixas, new Date(aberta), agora) });
    }
  }
  return saida;
}

const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
function mediana(xs: number[]) {
  if (!xs.length) return 0;
  const o = [...xs].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
}

export interface Tempo { respostas: number; media: number; mediana: number; dentroDaMeta: number; maior: number }
function tempo(esperas: Espera[]): Tempo {
  const xs = esperas.map((e) => e.minutos);
  return {
    respostas: xs.length, media: media(xs), mediana: mediana(xs),
    dentroDaMeta: xs.length ? xs.filter((x) => x <= META_MINUTOS).length / xs.length : 0,
    maior: xs.length ? Math.max(...xs) : 0,
  };
}

export interface LinhaDoPainel { conversaId: string; nome: string; setor: Setor; texto: string; quando: string; minutos?: number; nota?: number }

export interface Painel {
  tempo: Tempo;
  porSetor: { setor: Setor; tempo: Tempo }[];
  porPessoa: { nome: string; tempo: Tempo }[];
  esperandoAgora: LinhaDoPainel[];
  conversas: number;          // conversas em que o contato falou no período
  novas: number;              // conversas que começaram no período
  recebidas: number;          // mensagens do contato
  enviadas: number;           // mensagens da equipe
  doRobo: number;             // mensagens do atendimento automático
  foraDoHorario: number;      // mensagens do contato que chegaram com a escola fechada
  porHora: number[];          // mensagens do contato por hora do dia (0 a 23, hora de Chapecó)
  lidas: number;              // conversas do período que a IA já leu
  semLeitura: number;         // conversas do período que a IA ainda não leu
  situacoes: { assunto: string; total: number; pendentes: number }[];
  porSituacao: Record<SituacaoDaLeitura, number>;
  pendencias: LinhaDoPainel[];
  nota: { media: number; avaliadas: number; distribuicao: number[]; positivo: number; neutro: number; negativo: number };
  piores: LinhaDoPainel[];
}

/**
 * Soma o período. `mensagens` são as do período (de todas as conversas); `conversas`
 * são as que tiveram movimento nele. Pendência é o que a IA leu como não resolvido e
 * a conversa que tem gente esperando agora.
 */
export function montaPainel(
  mensagens: MensagemDoPainel[], conversas: ConversaDoPainel[], faixas: Faixa[],
  periodo: { desde: string; ate: string }, agora: Date,
): Painel {
  const doPeriodo = mensagens.filter((m) => m.criadaEm >= periodo.desde && m.criadaEm <= periodo.ate);
  const porConversa = new Map<string, MensagemDoPainel[]>();
  for (const m of doPeriodo) {
    const l = porConversa.get(m.conversaId);
    if (l) l.push(m); else porConversa.set(m.conversaId, [m]);
  }
  const conversaDe = new Map(conversas.map((c) => [c.id, c]));

  const esperas: Espera[] = [];
  const abertas: Espera[] = [];
  for (const [id, ms] of porConversa) {
    for (const e of esperasDa(ms, faixas, conversaDe.get(id), agora)) (e.ate ? esperas : abertas).push(e);
  }

  const setores = new Map<Setor, Espera[]>();
  const pessoas = new Map<string, Espera[]>();
  for (const e of esperas) {
    const s = conversaDe.get(e.conversaId)?.setor || 'recepcao';
    setores.set(s, [...(setores.get(s) || []), e]);
    const q = e.quem || 'Equipe';
    pessoas.set(q, [...(pessoas.get(q) || []), e]);
  }

  const linha = (c: ConversaDoPainel, texto: string, quando: string, extra: Partial<LinhaDoPainel> = {}): LinhaDoPainel =>
    ({ conversaId: c.id, nome: c.nome || 'Sem nome', setor: c.setor, texto, quando, ...extra });

  const esperandoAgora = abertas
    .map((e) => ({ e, c: conversaDe.get(e.conversaId) }))
    .filter((x): x is { e: Espera; c: ConversaDoPainel } => Boolean(x.c))
    .sort((a, b) => b.e.minutos - a.e.minutos)
    .map(({ e, c }) => linha(c, 'Esperando resposta da equipe', e.desde, { minutos: e.minutos }));

  const recebidas = doPeriodo.filter((m) => m.autor === 'cliente');
  const porHora = Array.from({ length: 24 }, () => 0);
  for (const m of recebidas) porHora[Math.floor(relogioLocal(new Date(m.criadaEm)).minutos / 60)] += 1;

  const comFala = new Set(recebidas.map((m) => m.conversaId));
  const doPainel = conversas.filter((c) => comFala.has(c.id) || (c.ultimaEm >= periodo.desde && c.ultimaEm <= periodo.ate));
  const lidas = doPainel.filter((c) => c.analise && !c.analise.semContato);
  const semLeitura = doPainel.filter((c) => !c.analise).length;

  const assuntos = new Map<string, { total: number; pendentes: number }>();
  const porSituacao: Record<SituacaoDaLeitura, number> = { resolvida: 0, pendente: 0, sem_resposta: 0 };
  for (const c of lidas) {
    const a = c.analise!;
    const x = assuntos.get(a.assunto) || { total: 0, pendentes: 0 };
    x.total += 1;
    if (a.situacao !== 'resolvida') x.pendentes += 1;
    assuntos.set(a.assunto, x);
    porSituacao[a.situacao] += 1;
  }

  /* pendências: a IA leu como não resolvida (e não foi encerrada depois da leitura), mais
     quem está esperando agora sem a IA ter lido ainda */
  const vistas = new Set<string>();
  const pendencias: LinhaDoPainel[] = [];
  for (const c of lidas) {
    const a = c.analise!;
    if (a.situacao === 'resolvida') continue;
    vistas.add(c.id);
    pendencias.push(linha(c, a.problema || a.resumo || NOME_DA_SITUACAO[a.situacao], c.ultimaEm, {
      minutos: abertas.find((e) => e.conversaId === c.id)?.minutos,
    }));
  }
  for (const l of esperandoAgora) if (!vistas.has(l.conversaId)) pendencias.push(l);
  pendencias.sort((a, b) => (b.minutos ?? -1) - (a.minutos ?? -1) || b.quando.localeCompare(a.quando));

  const notas = lidas.map((c) => c.analise!.nota);
  const distribuicao = [1, 2, 3, 4, 5].map((n) => notas.filter((x) => x === n).length);
  const piores = lidas.filter((c) => c.analise!.nota <= 2)
    .sort((a, b) => a.analise!.nota - b.analise!.nota || b.ultimaEm.localeCompare(a.ultimaEm))
    .slice(0, 8)
    .map((c) => linha(c, c.analise!.avaliacao || c.analise!.resumo, c.ultimaEm, { nota: c.analise!.nota }));

  const ordemDosTempos = (a: { tempo: Tempo }, b: { tempo: Tempo }) => b.tempo.respostas - a.tempo.respostas;
  return {
    tempo: tempo(esperas),
    porSetor: [...setores].map(([setor, es]) => ({ setor, tempo: tempo(es) })).sort(ordemDosTempos),
    porPessoa: [...pessoas].map(([nome, es]) => ({ nome, tempo: tempo(es) })).sort(ordemDosTempos),
    esperandoAgora,
    conversas: comFala.size,
    novas: conversas.filter((c) => c.criadaEm >= periodo.desde && c.criadaEm <= periodo.ate).length,
    recebidas: recebidas.length,
    enviadas: doPeriodo.filter((m) => m.autor === 'humano' && !m.disparoId).length,
    doRobo: doPeriodo.filter((m) => m.autor === 'lumi').length,
    foraDoHorario: recebidas.filter((m) => !estaAberto(faixas, new Date(m.criadaEm))).length,
    porHora,
    lidas: lidas.length,
    semLeitura,
    situacoes: [...assuntos].map(([assunto, x]) => ({ assunto, ...x })).sort((a, b) => b.total - a.total),
    porSituacao,
    pendencias,
    nota: {
      media: media(notas), avaliadas: notas.length, distribuicao,
      positivo: lidas.filter((c) => c.analise!.sentimento === 'positivo').length,
      neutro: lidas.filter((c) => c.analise!.sentimento === 'neutro').length,
      negativo: lidas.filter((c) => c.analise!.sentimento === 'negativo').length,
    },
    piores,
  };
}

/** "8 min", "1h 20min", "2 dias úteis" não: o atendimento só conta horas. */
export function minutosEmTexto(min: number): string {
  const m = Math.round(min);
  if (m < 1) return 'menos de 1 min';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h ${r}min` : `${h}h`;
}

export type Periodo = 'hoje' | '7d' | '30d';
export const NOME_DO_PERIODO: Record<Periodo, string> = { hoje: 'Hoje', '7d': '7 dias', '30d': '30 dias' };

/** O começo do período em hora de Chapecó (hoje = desde a meia-noite local). */
export function inicioDoPeriodo(p: Periodo, agora: Date): Date {
  const { minutos } = relogioLocal(agora);
  const meiaNoite = new Date(agora.getTime() - minutos * 60_000 - agora.getUTCSeconds() * 1000 - agora.getUTCMilliseconds());
  const dias = p === 'hoje' ? 0 : p === '7d' ? 6 : 29;
  return new Date(meiaNoite.getTime() - dias * 86_400_000);
}
