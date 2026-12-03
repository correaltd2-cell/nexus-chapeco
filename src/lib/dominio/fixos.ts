/* O horário fixo: o aluno que tem dia e hora certos não precisa marcar a aula toda
   semana (pedido do cliente, 03/12/2026: "os alunos com horários fixos devem permanecer,
   a não ser que a equipe remova aquele aluno da lista... mantém o mesmo horário da agenda
   e mantém o horário fixo na marcação. Ele não zera").
   Ao começar a semana nova, quem tem horário fixo continua marcado e entra sozinho na
   agenda da semana seguinte, no mesmo dia, hora, professor e módulo da aula que já fazia
   nesse horário, e na aula seguinte do livro ("se ele fez aula 1 essa semana e ele está
   fixo, semana que vem, automaticamente na agenda, seria a aula 2"). Quantas aulas tem
   cada livro mora no cadastro de livros: depois da última, vem a aula 1 do próximo.
   Fixo é quem é ativo e tem o horário fixo escrito de um jeito que o sistema lê
   ("quartas às 13h30"); apagar o texto ou mudar a situação tira o aluno do fixo.
   Regras puras: quem grava é /api/alunos/semana e, na demonstração, a própria tela.
   Prova: node --experimental-strip-types testes/fixos.ts */
import {
  contaComoAula, diaDaSemana, diaLocal, DIAS_FECHADOS, horaLocal, inicioDoDia, somaDias, sobrepoe, BLOQUEIOS,
  type Agendamento, type AulaDoCurriculo, type Bloqueio, type Modalidade,
} from './agenda.ts';
import { porCodigo, situacaoDoAluno, type AlunoDaGrade } from './alunos.ts';

/* ================= os livros ================= */

export type TrilhaDoLivro = 'adultos' | 'kids';

/** livros/{id}: quantas aulas tem o livro. A ordem dentro da trilha diz qual vem depois. */
export interface Livro { id: string; nome: string; trilha: TrilhaDoLivro; aulas: number; ordem: number; ativo: boolean; teste?: boolean }

/* O ponto de partida, igual ao currículo que já existe (lições 1 a 20 em cada nível). A
   escola corrige o número de cada livro em Cadastros, Livros. */
export const LIVROS_PADRAO: Livro[] = [
  { id: 'starter', nome: 'Starter', trilha: 'adultos', aulas: 20, ordem: 1, ativo: true },
  { id: 'a1', nome: 'A1', trilha: 'adultos', aulas: 20, ordem: 2, ativo: true },
  { id: 'a2', nome: 'A2', trilha: 'adultos', aulas: 20, ordem: 3, ativo: true },
  { id: 'b1', nome: 'B1', trilha: 'adultos', aulas: 20, ordem: 4, ativo: true },
  { id: 'b2', nome: 'B2', trilha: 'adultos', aulas: 20, ordem: 5, ativo: true },
  { id: 'kids-1', nome: 'Kids 1', trilha: 'kids', aulas: 20, ordem: 1, ativo: true },
  { id: 'kids-2', nome: 'Kids 2', trilha: 'kids', aulas: 20, ordem: 2, ativo: true },
  { id: 'kids-3', nome: 'Kids 3', trilha: 'kids', aulas: 20, ordem: 3, ativo: true },
];

export const MAX_AULAS_DO_LIVRO = 99;

/** Os livros da escola: os gravados por cima dos padrão (mesmo id), mais os novos. */
export function livrosDaEscola(gravados: Partial<Livro>[]): Livro[] {
  const porId = new Map<string, Livro>(LIVROS_PADRAO.map((l) => [l.id, { ...l }]));
  for (const g of gravados) {
    if (!g.id) continue;
    const base = porId.get(g.id);
    const nome = String(g.nome ?? base?.nome ?? '').trim();
    if (!nome) continue;
    porId.set(g.id, {
      id: g.id, nome,
      trilha: g.trilha === 'kids' || g.trilha === 'adultos' ? g.trilha : base?.trilha || 'adultos',
      aulas: aulasValidas(g.aulas ?? base?.aulas ?? 20),
      ordem: Number.isFinite(Number(g.ordem)) ? Number(g.ordem) : base?.ordem ?? 99,
      ativo: g.ativo ?? base?.ativo ?? true,
      ...(g.teste ? { teste: true } : {}),
    });
  }
  return [...porId.values()].sort((a, b) => (a.trilha === b.trilha ? a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR') : a.trilha === 'adultos' ? -1 : 1));
}

/** O número de aulas que a tela aceita: inteiro de 1 a 99. Outra coisa vira 1. */
export function aulasValidas(v: unknown): number {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(MAX_AULAS_DO_LIVRO, Math.max(1, n)) : 1;
}

/** O livro que vem depois, na mesma trilha (o que estiver ativo). */
export function proximoLivro(livro: Livro, livros: Livro[]): Livro | null {
  return livros
    .filter((l) => l.ativo && l.trilha === livro.trilha && l.id !== livro.id && l.ordem > livro.ordem)
    .sort((a, b) => a.ordem - b.ordem)[0] || null;
}

/** A ordem nova de um livro que sobe (-1) ou desce (1) na trilha: troca com o vizinho. */
export function trocaOrdem(livros: Livro[], id: string, direcao: -1 | 1): { id: string; ordem: number }[] {
  const alvo = livros.find((l) => l.id === id);
  if (!alvo) return [];
  const daTrilha = livros.filter((l) => l.trilha === alvo.trilha).sort((a, b) => a.ordem - b.ordem);
  const i = daTrilha.findIndex((l) => l.id === id);
  const j = i + direcao;
  if (j < 0 || j >= daTrilha.length) return [];
  /* renumera a trilha toda de 1 em diante, para dois livros com a mesma ordem não travarem */
  const nova = [...daTrilha];
  [nova[i], nova[j]] = [nova[j], nova[i]];
  return nova.map((l, k) => ({ id: l.id, ordem: k + 1 })).filter((x) => daTrilha.find((l) => l.id === x.id)?.ordem !== x.ordem);
}

/* ================= a lição de cada aula do currículo ================= */

const normal = (t: unknown) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim();

export interface LicaoDaAula { livro: Livro; numero: number; parte: string }

/**
 * Qual livro e qual lição é uma aula do currículo, pelo nível dela e pelo nome:
 * "Starter - L08", "STARTER L08", "A1 L09 B" (a parte B da lição 9), "B2 13.2",
 * "Kids 1 | L03". Aula sem número ("B1 - Conversation", "Private class", "Nexus Club")
 * não é lição de livro e devolve null: ela se repete.
 */
export function licaoDaAula(aula: Pick<AulaDoCurriculo, 'nome' | 'nivel'>, livros: Livro[]): LicaoDaAula | null {
  const nome = normal(aula.nome);
  const nivel = normal(aula.nivel);
  const comNome = livros.map((l) => ({ l, n: normal(l.nome) })).filter((x) => x.n);
  const doNome = comNome.filter((x) => nome === x.n || nome.startsWith(`${x.n} `)).sort((a, b) => b.n.length - a.n.length)[0];
  const achado = doNome || comNome.find((x) => x.n === nivel);
  if (!achado) return null;
  const resto = doNome ? nome.slice(achado.n.length).trim() : nome;
  const m = /^(?:l|lesson|licao|aula|unit|u)?\s*0*(\d{1,3})(?:\s+([a-z]|\d{1,2}))?$/.exec(resto);
  if (!m) return null;
  const numero = Number(m[1]);
  if (!numero) return null;
  return { livro: achado.l, numero, parte: m[2] || '' };
}

const antes = (a: { numero: number; parte: string }, b: { numero: number; parte: string }) =>
  a.numero - b.numero || a.parte.localeCompare(b.parte, 'pt-BR', { numeric: true });

const dois = (n: number) => String(n).padStart(2, '0');
const slug = (t: string) => normal(t).replace(/\s+/g, '-');

/** O id de uma lição criada pelo horário fixo: sempre o mesmo, para não duplicar. */
export const idDaLicao = (moduloId: string, livro: Livro, numero: number) => `${moduloId}-${slug(livro.nome)}-l${dois(numero)}`;

export type Proxima =
  | { tipo: 'mesma'; aula: AulaDoCurriculo }                       /* sem número de lição: repete */
  | { tipo: 'seguinte'; aula: AulaDoCurriculo; virouLivro: boolean }
  | { tipo: 'criar'; aula: AulaDoCurriculo; virouLivro: boolean }  /* falta no currículo do módulo */
  | { tipo: 'fim'; livro: Livro }                                   /* acabou o último livro da trilha */
  | { tipo: 'desconhecida' };                                       /* a aula não está no currículo */

/**
 * A aula que vem depois desta, no mesmo módulo. Dentro do livro, a lição seguinte (e a
 * parte seguinte, quando a lição é dividida); depois da última aula do livro (o número
 * do cadastro de livros), a primeira do próximo livro. Lição que o livro tem e que falta
 * no currículo do módulo é criada com o nome de sempre ("A1 - L09").
 */
export function proximaAula(atualId: string, curriculo: AulaDoCurriculo[], livros: Livro[]): Proxima {
  const atual = curriculo.find((c) => c.id === atualId);
  if (!atual) return { tipo: 'desconhecida' };
  const lida = licaoDaAula(atual, livros);
  if (!lida) return { tipo: 'mesma', aula: atual };
  const doModulo = (livro: Livro) => curriculo
    .filter((c) => c.moduloId === atual.moduloId && c.ativo)
    .map((c) => ({ c, l: licaoDaAula(c, livros) }))
    .filter((x): x is { c: AulaDoCurriculo; l: LicaoDaAula } => Boolean(x.l && x.l.livro.id === livro.id))
    .sort((a, b) => antes(a.l, b.l));
  const nova = (livro: Livro, numero: number, virouLivro: boolean): Proxima => {
    const ja = curriculo.find((c) => c.id === idDaLicao(atual.moduloId, livro, numero));
    if (ja) return { tipo: 'seguinte', aula: { ...ja, ativo: true }, virouLivro };
    return {
      tipo: 'criar', virouLivro,
      aula: {
        id: idDaLicao(atual.moduloId, livro, numero), moduloId: atual.moduloId, nivel: livro.nome,
        nome: `${livro.nome} - L${dois(numero)}`, ordem: livro.ordem * 100 + numero, ativo: true,
      },
    };
  };

  const livro = lida.livro;
  if (lida.numero < livro.aulas || (lida.numero === livro.aulas && lida.parte)) {
    const depois = doModulo(livro).find((x) => antes(x.l, lida) > 0 && x.l.numero <= livro.aulas);
    if (depois) return { tipo: 'seguinte', aula: depois.c, virouLivro: false };
    if (lida.numero < livro.aulas) return nova(livro, lida.numero + 1, false);
  }
  const prox = proximoLivro(livro, livros);
  if (!prox) return { tipo: 'fim', livro };
  const primeira = doModulo(prox).find((x) => x.l.numero >= 1);
  if (primeira) return { tipo: 'seguinte', aula: primeira.c, virouLivro: true };
  return nova(prox, 1, true);
}

/* ================= a semana seguinte ================= */

/** A semana que a marcação nova prepara: da próxima segunda (depois de hoje) ao sábado. */
export function semanaSeguinte(agora: string | Date): { de: string; ate: string } {
  const hoje = diaLocal(agora);
  const d = diaDaSemana(hoje);
  const de = somaDias(hoje, d === 0 ? 1 : 8 - d);
  return { de, ate: somaDias(de, 5) };
}

/** "07/12 a 12/12" */
export const semanaEmTexto = (s: { de: string; ate: string }) =>
  `${s.de.slice(8, 10)}/${s.de.slice(5, 7)} a ${s.ate.slice(8, 10)}/${s.ate.slice(5, 7)}`;

const NOME_DIA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const NOME_DIA_PLURAL = ['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados'];
const horaFalada = (hora: string) => hora.replace(':00', 'h').replace(':', 'h');
const SEMANAS_PARA_TRAS = 5;
const MS = (iso: string) => new Date(iso).getTime();

export interface AulaNova {
  chave: string;
  inicio: string;
  fim: string;
  professorId: string;
  moduloId: string;
  aulaId: string;
  modalidade: Modalidade;
  alunos: { id: string; nome: string }[];
}
export interface AjusteDeAula {
  agendamentoId: string;
  poe: { id: string; nome: string }[];          // alunos que entram na aula que já existe
  aulaId?: string;                              // a lição avança (série que repetia a mesma)
  aulaAntes?: string;
}
export interface ProblemaDoFixo { alunoId: string; nome: string; codigo: string; motivo: string }

export interface PlanoDosFixos {
  semana: { de: string; ate: string };
  fixos: number;                                // alunos ativos com horário fixo
  novas: AulaNova[];
  ajustes: AjusteDeAula[];
  curriculo: AulaDoCurriculo[];                 // lições que faltavam no currículo
  prontos: string[];                            // na agenda em todos os horários: continuam marcados
  jaEstavam: number;                            // horários em que o aluno já estava na agenda
  problemas: ProblemaDoFixo[];
}

export interface EntradaDosFixos {
  alunos: AlunoDaGrade[];
  aulas: Agendamento[];                         // das últimas semanas até o fim da semana seguinte
  bloqueios: Bloqueio[];
  curriculo: AulaDoCurriculo[];
  livros: Livro[];
  agora: string;
  nomeDoProfessor?: (id: string) => string;
}

/** Quem tem horário fixo: ativo, não é dado de teste, e o horário escrito foi entendido. */
export const temHorarioFixo = (a: AlunoDaGrade) =>
  !a.teste && situacaoDoAluno(a) === 'ativo' && Boolean(a.horariosFixos?.length);

/**
 * O que a semana nova faz na agenda com quem tem horário fixo. Para cada aluno e cada
 * horário dele, na semana seguinte:
 *  - já está numa aula que começa nesse horário: fica como está (e uma série que só
 *    repetia a lição passada avança para a seguinte);
 *  - senão, copia a aula mais recente dele nesse dia e hora (das últimas 5 semanas):
 *    professor, módulo, modalidade e duração, com a aula seguinte do livro. Se o mesmo
 *    professor já tem aula começando ali, o aluno entra nela; alunos da mesma turma
 *    caem juntos numa aula só;
 *  - não entra quando não há aula anterior nesse horário, quando cai em feriado ou
 *    bloqueio, quando o professor ou o aluno já têm outra aula no meio, ou quando o
 *    último livro acabou. Esse aluno fica desmarcado, para a recepção ver.
 */
export function planoDosFixos(e: EntradaDosFixos): PlanoDosFixos {
  const semana = semanaSeguinte(e.agora);
  const de = inicioDoDia(semana.de);
  const ate = inicioDoDia(somaDias(semana.ate, 1));
  const desde = inicioDoDia(somaDias(semana.de, -7 * SEMANAS_PARA_TRAS));
  const naSemana = (iso: string) => iso >= de && iso < ate;
  const contam = e.aulas.filter((a) => contaComoAula(a.status));
  /* quem tem mais horários primeiro: numa turma, é quem leva a lição de um dia para o outro */
  const fixos = e.alunos.filter(temHorarioFixo)
    .sort((a, b) => (b.horariosFixos?.length || 0) - (a.horariosFixos?.length || 0) || porCodigo(a, b));
  const nomeProf = (id: string) => (id ? e.nomeDoProfessor?.(id) || 'O professor' : 'A definir');

  const novas: AulaNova[] = [];
  const ajustes = new Map<string, AjusteDeAula>();
  const curriculo = new Map<string, AulaDoCurriculo>();
  const todoCurriculo = () => [...e.curriculo, ...curriculo.values()];
  const problemas: ProblemaDoFixo[] = [];
  const prontos: string[] = [];
  let jaEstavam = 0;

  /* a aula (que já existe ou a nova) que ocupa o professor ou o aluno nesse intervalo */
  const ocupados = (c: { inicio: string; fim: string }) => [
    ...contam.filter((a) => naSemana(a.inicio) && sobrepoe(a, c)).map((a) => ({
      inicio: a.inicio, professorId: a.professorId, aulaId: ajustes.get(a.id)?.aulaId || a.aulaId,
      alunoIds: [...(a.alunoIds || []), ...(ajustes.get(a.id)?.poe.map((p) => p.id) || [])],
    })),
    ...novas.filter((n) => sobrepoe(n, c)).map((n) => ({ inicio: n.inicio, professorId: n.professorId, aulaId: n.aulaId, alunoIds: n.alunos.map((x) => x.id) })),
  ];
  const nomeDaAula = (id: string) => todoCurriculo().find((c) => c.id === id)?.nome || 'outra aula';
  const hora = (iso: string) => `${NOME_DIA[diaDaSemana(diaLocal(iso))]} às ${horaFalada(horaLocal(iso))}`;

  for (const aluno of fixos) {
    const eu = { id: aluno.id, nome: aluno.nome };
    const dele = contam.filter((a) => (a.alunoIds || []).includes(aluno.id));
    const anteriores = dele.filter((a) => a.inicio >= desde && a.inicio < de).sort((a, b) => MS(b.inicio) - MS(a.inicio));
    /* a lição em que o aluno está em cada módulo: a da aula mais recente dele no módulo */
    const cursor = new Map<string, string>();
    const horarios = [...(aluno.horariosFixos || [])]
      .map((h) => ({ ...h, ordem: (h.dia + 6) % 7 }))
      .sort((a, b) => a.ordem - b.ordem || a.hora.localeCompare(b.hora));
    const meus: string[] = [];
    const falha = (motivo: string) => meus.push(motivo);

    for (const h of horarios) {
      const rotulo = `${NOME_DIA_PLURAL[h.dia]} às ${horaFalada(h.hora)}`;
      if (DIAS_FECHADOS.includes(h.dia)) { falha(`${rotulo}: a escola não abre no domingo`); continue; }
      const dia = somaDias(semana.de, h.ordem);
      const inicio = new Date(`${dia}T${h.hora}:00-03:00`).toISOString();

      /* já está numa aula que começa nesse horário: fica como está */
      const ja = dele.find((a) => a.inicio === inicio);
      if (ja) {
        jaEstavam += 1;
        const ultimaAntes = anteriores.find((a) => a.moduloId === ja.moduloId)?.aulaId;
        const passada = cursor.get(ja.moduloId) ?? ultimaAntes;
        /* a série que só repete a lição da semana passada avança para a seguinte, se ainda
           não começou (e o segundo dia da semana avança a partir do primeiro) */
        if (passada && ja.recorrenciaId && ja.aulaId === ultimaAntes && ja.status === 'agendado' && !ajustes.get(ja.id)?.aulaId) {
          const p = proximaAula(passada, todoCurriculo(), e.livros);
          if (p.tipo === 'seguinte' || p.tipo === 'criar') {
            if (p.tipo === 'criar') curriculo.set(p.aula.id, p.aula);
            const aj = ajustes.get(ja.id) || { agendamentoId: ja.id, poe: [] };
            ajustes.set(ja.id, { ...aj, aulaId: p.aula.id, aulaAntes: ja.aulaId });
          }
        }
        cursor.set(ja.moduloId, ajustes.get(ja.id)?.aulaId || ja.aulaId);
        continue;
      }

      /* a aula mais recente dele nesse dia e hora é o molde */
      const molde = anteriores.find((a) => diaDaSemana(diaLocal(a.inicio)) === h.dia && horaLocal(a.inicio) === h.hora);
      if (!molde) {
        falha(`${rotulo}: não achei aula do aluno nesse horário nas últimas ${SEMANAS_PARA_TRAS} semanas. Marque a primeira na agenda; depois segue sozinho`);
        continue;
      }
      const passada = cursor.get(molde.moduloId) ?? anteriores.find((a) => a.moduloId === molde.moduloId)?.aulaId ?? molde.aulaId;
      const p = proximaAula(passada, todoCurriculo(), e.livros);
      if (p.tipo === 'fim') { falha(`${rotulo}: terminou o ${p.livro.nome}, o último livro. Confira a renovação`); continue; }
      const aulaId = p.tipo === 'desconhecida' ? passada : p.aula.id;
      const fim = new Date(MS(inicio) + Math.max(15 * 60_000, MS(molde.fim) - MS(molde.inicio))).toISOString();
      const c = { inicio, fim };

      /* feriado, férias ou bloqueio que pega o horário */
      const bloqueio = e.bloqueios.find((b) => sobrepoe(c, b) && (!b.professorId || b.professorId === molde.professorId));
      if (bloqueio) {
        falha(`${rotulo}: cai em ${BLOQUEIOS[bloqueio.tipo].toLowerCase()}${bloqueio.motivo ? ` (${bloqueio.motivo})` : ''}${bloqueio.professorId ? ' do professor' : ''}`);
        continue;
      }

      const ocupa = ocupados(c);
      /* o aluno já está em outra aula no meio */
      const outraDoAluno = ocupa.find((o) => o.alunoIds.includes(aluno.id));
      if (outraDoAluno) { falha(`${rotulo}: já está em outra aula ${hora(outraDoAluno.inicio)}`); continue; }

      /* o mesmo professor já tem a mesma lição começando ali: entra nela (é a turma) */
      const mesma = molde.professorId
        ? contam.find((a) => naSemana(a.inicio) && a.inicio === inicio && a.professorId === molde.professorId
          && (ajustes.get(a.id)?.aulaId || a.aulaId) === aulaId)
        : undefined;
      if (mesma) {
        const aj = ajustes.get(mesma.id) || { agendamentoId: mesma.id, poe: [] };
        ajustes.set(mesma.id, { ...aj, poe: [...aj.poe, eu] });
        cursor.set(molde.moduloId, aulaId);
        continue;
      }
      const chave = `${inicio}|${molde.professorId}|${molde.moduloId}|${aulaId}`;
      const junto = novas.find((n) => n.chave === chave);
      if (junto) {
        junto.alunos.push(eu);
        cursor.set(molde.moduloId, aulaId);
        continue;
      }
      /* o professor ocupado em outra aula no meio (ou com outra lição no mesmo horário) */
      const doProf = molde.professorId ? ocupa.find((o) => o.professorId === molde.professorId) : undefined;
      if (doProf) {
        falha(doProf.inicio === inicio
          ? `${rotulo}: ${nomeProf(molde.professorId)} já tem ${nomeDaAula(doProf.aulaId)} nesse horário, e a próxima aula do aluno é ${nomeDaAula(aulaId)}`
          : `${rotulo}: ${nomeProf(molde.professorId)} já tem outra aula ${hora(doProf.inicio)}`);
        continue;
      }

      if (p.tipo === 'criar') curriculo.set(p.aula.id, p.aula);
      novas.push({
        chave, inicio, fim, professorId: molde.professorId, moduloId: molde.moduloId, aulaId,
        modalidade: molde.modalidade, alunos: [eu],
      });
      cursor.set(molde.moduloId, aulaId);
    }

    if (meus.length) {
      for (const motivo of meus) problemas.push({ alunoId: aluno.id, nome: aluno.nome, codigo: aluno.codigo || '', motivo });
    } else {
      prontos.push(aluno.id);
    }
  }

  return {
    semana, fixos: fixos.length, novas, ajustes: [...ajustes.values()], curriculo: [...curriculo.values()],
    prontos, jaEstavam, problemas,
  };
}

/* ================= o plano vira gravação ================= */

/** A mesma forma de OpGravacao (dados/fonte.ts), para a tela e o servidor gravarem igual. */
export type OpDoPlano =
  | { tipo: 'definir'; colecao: string; id: string; campos: Record<string, unknown> }
  | { tipo: 'atualizar'; colecao: string; id: string; campos: Record<string, unknown> };

/**
 * As gravações do plano: as lições que faltavam no currículo, as aulas novas (com os
 * alunos na subcoleção e a linha do log) e os alunos que entram em aulas que já existem.
 * O log diz que foi o horário fixo, em nome de quem começou a semana.
 */
export function gravacoesDoPlano(
  plano: PlanoDosFixos,
  aulas: Agendamento[],
  quem: { id: string; nome: string },
  quando: string,
  novoId: (colecao: string) => string,
): OpDoPlano[] {
  const ops: OpDoPlano[] = [];
  const usuarioNome = `${quem.nome}, pelo horário fixo`;
  const log = (agendamentoId: string, acao: 'criou' | 'editou', antes: unknown, depois: unknown): OpDoPlano => ({
    tipo: 'definir', colecao: 'logs_agenda', id: novoId('logs_agenda'),
    campos: { agendamentoId, acao, usuarioId: quem.id, usuarioNome, antes: antes ?? null, depois: depois ?? null, data: quando },
  });
  const alunoNaAula = (x: { id: string; nome: string }) => ({
    alunoId: x.id, nomeAluno: x.nome, presenca: null, obs: '', resposta: null, respostaEm: null,
  });

  for (const c of plano.curriculo) {
    ops.push({ tipo: 'definir', colecao: 'aulas', id: c.id, campos: { moduloId: c.moduloId, nivel: c.nivel, nome: c.nome, ordem: c.ordem, ativo: true } });
  }
  for (const n of plano.novas) {
    const id = novoId('agendamentos');
    const resumo = n.alunos.map((x) => ({ id: x.id, nome: x.nome, presenca: null }));
    const doc = {
      inicio: n.inicio, fim: n.fim, status: 'agendado', professorId: n.professorId, moduloId: n.moduloId, aulaId: n.aulaId,
      modalidade: n.modalidade, recorrenciaId: null, lembreteEnviadoEm: null, alunoIds: n.alunos.map((x) => x.id), alunos: resumo,
      criadoPor: quem.id, criadoEm: quando, atualizadoPor: quem.id, atualizadoEm: quando,
    };
    ops.push({ tipo: 'definir', colecao: 'agendamentos', id, campos: doc });
    for (const x of n.alunos) ops.push({ tipo: 'definir', colecao: `agendamentos/${id}/alunos`, id: x.id, campos: alunoNaAula(x) });
    ops.push(log(id, 'criou', null, {
      inicio: n.inicio, fim: n.fim, status: 'agendado', professorId: n.professorId, moduloId: n.moduloId, aulaId: n.aulaId,
      modalidade: n.modalidade, recorrenciaId: null, alunos: resumo,
    }));
  }
  for (const aj of plano.ajustes) {
    const a = aulas.find((x) => x.id === aj.agendamentoId);
    if (!a) continue;
    const novos = aj.poe.filter((x) => !(a.alunoIds || []).includes(x.id));
    const campos: Record<string, unknown> = {};
    if (novos.length) {
      campos.alunoIds = [...(a.alunoIds || []), ...novos.map((x) => x.id)];
      campos.alunos = [...(a.alunos || []), ...novos.map((x) => ({ id: x.id, nome: x.nome, presenca: null }))];
    }
    if (aj.aulaId && aj.aulaId !== a.aulaId) campos.aulaId = aj.aulaId;
    if (!Object.keys(campos).length) continue;
    ops.push({ tipo: 'atualizar', colecao: 'agendamentos', id: a.id, campos: { ...campos, atualizadoPor: quem.id, atualizadoEm: quando } });
    for (const x of novos) ops.push({ tipo: 'definir', colecao: `agendamentos/${a.id}/alunos`, id: x.id, campos: alunoNaAula(x) });
    ops.push(log(a.id, 'editou',
      { inicio: a.inicio, aulaId: a.aulaId, alunos: a.alunos },
      { inicio: a.inicio, aulaId: campos.aulaId ?? a.aulaId, alunos: campos.alunos ?? a.alunos }));
  }
  return ops;
}

/** A frase do resultado, para a tela e o aviso. */
export function resumoDosFixos(p: Pick<PlanoDosFixos, 'fixos' | 'prontos' | 'novas' | 'ajustes' | 'jaEstavam' | 'problemas' | 'semana'>): string {
  if (!p.fixos) return 'Nenhum aluno ativo tem horário fixo escrito.';
  const fora = new Set(p.problemas.map((x) => x.alunoId)).size;
  const partes = [
    `${p.prontos.length} de ${p.fixos} ${p.fixos === 1 ? 'aluno fixo está' : 'alunos fixos estão'} na agenda de ${semanaEmTexto(p.semana)}`,
  ];
  const criadas = p.novas.length;
  const entraram = p.ajustes.reduce((s, a) => s + a.poe.length, 0);
  const detalhes = [
    criadas ? `${criadas} ${criadas === 1 ? 'aula nova' : 'aulas novas'}` : '',
    entraram ? `${entraram} ${entraram === 1 ? 'entrou' : 'entraram'} em aula que já existia` : '',
    p.jaEstavam ? `${p.jaEstavam} ${p.jaEstavam === 1 ? 'horário já estava' : 'horários já estavam'} lá` : '',
  ].filter(Boolean);
  if (detalhes.length) partes.push(`(${detalhes.join(', ')})`);
  return `${partes.join(' ')}.${fora ? ` ${fora} não ${fora === 1 ? 'entrou' : 'entraram'} e ${fora === 1 ? 'ficou desmarcado' : 'ficaram desmarcados'}.` : ''}`;
}
