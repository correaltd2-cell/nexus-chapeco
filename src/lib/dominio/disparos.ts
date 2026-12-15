/* Disparos (03/12/2026, pedido do cliente): "toda semana o professor coloca um PDF, que
   é o material de conversation da semana, que vai para os alunos A2 e B1... ter uma aba
   no sistema que são listas de disparo... colocar os alunos A2, os alunos B1 e daí subir
   o arquivo".
   Desde 04/12/2026 a lista guarda os próprios contatos (nome, celular e, no Kids, o
   responsável), vindos de um Excel que a recepção arrasta para a tela ou digitados à
   mão. Ela não olha mais a planilha de marcação (`alunos`): "não vincule no disparo
   aquela lista antiga... toda semana a recepção vai conferir antes do disparo se a
   lista permanece a mesma". O mesmo Excel sai da tela para ser mexido (mudar o aluno do
   A2 para o B1 é trocar a coluna Lista; tirar é apagar a linha) e volta.
   Toda semana, no sábado, o material sai sozinho para as listas escolhidas, com o PDF
   que alguém deixou naquela semana (config/disparo_sabado). O que já foi aparece por
   semana, com quem recebeu e quem não.
   O material sai pelo modelo aprovado `material_semana` (o PDF vai no cabeçalho), porque
   a maioria dos alunos está fora da janela de 24 horas.
   Desde 15/12/2026 o Enviar agora também manda qualquer outro modelo aprovado, sem PDF
   (pedido do cliente: "quero também poder mandar disparo sem precisar ser o PDF... quero
   mandar aviso das férias"): o primeiro nome sai o de cada um e o resto é igual para
   todos (`mensagemDoDisparo`, `valoresDoEnvio`, `textoDoEnvio`).
   Puro, para valer igual na tela e no servidor. Prova em testes/disparos.ts:
   node --experimental-strip-types testes/disparos.ts */
import type { Papel } from './tipos';
import { variantesDoTelefone } from './contato.ts';
import { semGrito } from './formato.ts';
import { limpaValor, modeloDaBiblioteca, preenche, type ModeloParaEnviar } from './modelos.ts';
import { FUSO, horaFalada, minutosDa, relogioLocal } from './horario.ts';

export const MODELO_DO_MATERIAL = 'material_semana';
export const ASSUNTO_PADRAO = 'conversation';
/** o mesmo teto da regra do Storage (storage.rules); o WhatsApp aceita PDF até 100 MB */
export const LIMITE_DO_PDF = 20 * 1024 * 1024;
/** quantos envios cada chamada faz: cabe folgado nos 60 s de uma rota da Vercel */
export const LOTE_DO_DISPARO = 15;
/** quanto tempo um lote segura o disparo, para a tela e o relógio não mandarem em dobro */
export const TRAVA_DO_LOTE_MS = 90_000;

/** Quem monta e manda disparo: a gestão e a recepção. */
export const podeDisparar = (p: Papel) => p === 'admin' || p === 'gestor' || p === 'recepcao';

/** Uma linha da lista: o aluno, o celular que recebe e, no Kids, quem é cumprimentado. */
export interface ContatoDaLista {
  nome: string;
  /** só números; com o 55 quando dá para mandar, do jeito que veio quando não dá */
  telefone: string;
  responsavel?: string;
}

export interface ListaDeDisparo {
  id: string;
  nome: string;
  contatos: ContatoDaLista[];
  /** era pelos níveis da planilha de marcação (até 04/12/2026), que não vale mais */
  antiga?: boolean;
  criadaPor?: string;
  criadaEm?: string;
  atualizadaEm?: string;
  atualizadaPor?: string;
}

export interface Destinatario {
  nome: string;            // quem o modelo cumprimenta: o aluno ou, no Kids, o responsável
  telefone: string;        // só números, com o 55
  aluno?: string;          // o nome do aluno, quando quem recebe é o responsável
  lista?: string;          // de que lista veio
  alunoId?: string;        // disparos de antes de 04/12/2026
}

export interface ForaDoDisparo { nome: string; motivo: string; telefone?: string; lista?: string; alunoId?: string }

/* ================= telefone ================= */

/** O celular do jeito que a Meta recebe: só números, com o 55. Vazio quando não dá. */
export function telefoneDeEnvio(bruto?: string | null) {
  const d = (bruto || '').replace(/\D/g, '');
  /* 10 ou 11 dígitos é DDD e número (o DDD 55 existe, em Santa Maria) */
  const comPais = d.length === 10 || d.length === 11 ? `55${d}` : d;
  return /^55\d{10,11}$/.test(comPais) ? comPais : '';
}

/** O primeiro celular que serve numa célula que pode ter dois ("49 99999-1111 / 49
    98888-2222"). Sem nenhum que sirva, os números como vieram, para a pessoa ver. */
export function primeiroCelular(texto: string): { telefone: string; ok: boolean } {
  for (const parte of (texto || '').split(/[/;,|]|\s+e\s+|\s+ou\s+/i)) {
    const t = telefoneDeEnvio(parte);
    if (t) return { telefone: t, ok: true };
  }
  return { telefone: (texto || '').replace(/\D/g, '').slice(0, 16), ok: false };
}

/** O celular como a pessoa escreve na planilha: (49) 99123-4567. */
export function celularDaPlanilha(telefone: string) {
  const t = telefoneDeEnvio(telefone);
  if (!t) return telefone;
  const ddd = t.slice(2, 4);
  const n = t.slice(4);
  return `(${ddd}) ${n.slice(0, n.length - 4)}-${n.slice(-4)}`;
}

/* a mesma pessoa, com o número escrito de um jeito ou de outro (com ou sem o 9) */
const textoChave = (t: string) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
function chaveDoTelefone(t: string) {
  const v = variantesDoTelefone(t);
  return v.find((x) => x.length === 13 && x.startsWith('55')) || v.sort((a, b) => b.length - a.length)[0] || '';
}
/** Quem é a linha: o celular e o nome juntos. Dois irmãos com o celular da mãe são duas
    linhas (e uma mensagem só na hora de mandar). */
export const chaveDoContato = (c: Pick<ContatoDaLista, 'nome' | 'telefone'>) =>
  `${chaveDoTelefone(c.telefone)}|${textoChave(c.nome)}`;

/* ================= para onde vai cada linha ================= */

/** O número que recebe e quem o modelo cumprimenta: no Kids, o responsável. */
export function destinoDoContato(c: ContatoDaLista): { ok: true; destino: Destinatario } | { ok: false; motivo: string } {
  const telefone = telefoneDeEnvio(c.telefone);
  if (!telefone) return { ok: false, motivo: c.telefone ? 'celular incompleto' : 'sem celular' };
  const responsavel = (c.responsavel || '').trim();
  return {
    ok: true,
    destino: responsavel
      ? { nome: responsavel, telefone, aluno: c.nome }
      : { nome: c.nome || telefone, telefone },
  };
}

export interface MembrosDoDisparo {
  destinatarios: Destinatario[];
  fora: ForaDoDisparo[];      // linha que entraria e não tem como receber
  repetidos: number;          // o mesmo número em mais de uma lista, ou irmãos do Kids
}

/**
 * Junta as listas escolhidas num disparo só. Cada número recebe uma vez: o responsável
 * de dois irmãos, ou o aluno que está em duas listas, não ganha o PDF em dobro.
 */
export function destinatariosDoDisparo(listas: Pick<ListaDeDisparo, 'nome' | 'contatos'>[]): MembrosDoDisparo {
  const destinatarios: Destinatario[] = [];
  const fora: ForaDoDisparo[] = [];
  const numeros = new Set<string>();
  const foraJa = new Set<string>();
  let repetidos = 0;

  for (const lista of listas) {
    for (const c of lista.contatos || []) {
      const r = destinoDoContato(c);
      if (!r.ok) {
        const k = chaveDoContato(c);
        if (!foraJa.has(k)) {
          foraJa.add(k);
          fora.push({ nome: c.nome || 'Sem nome', motivo: r.motivo, lista: lista.nome, ...(c.telefone ? { telefone: c.telefone } : {}) });
        }
        continue;
      }
      const variantes = variantesDoTelefone(r.destino.telefone);
      if (variantes.some((v) => numeros.has(v))) { repetidos += 1; continue; }
      variantes.forEach((v) => numeros.add(v));
      destinatarios.push({ ...r.destino, lista: lista.nome });
    }
  }
  return { destinatarios, fora, repetidos };
}

/** O que a tela mostra ao lado da lista. */
export function contaDaLista(l: Pick<ListaDeDisparo, 'nome' | 'contatos'>) {
  const m = destinatariosDoDisparo([l]);
  return { contatos: l.contatos.length, numeros: m.destinatarios.length, semCelular: m.fora.length };
}

/* ================= a lista digitada ================= */

const limpa = (t: string, max = 80) => (t || '').replace(/\s+/g, ' ').trim().slice(0, max);

/** O contato que a pessoa digitou, ou o que falta nele. */
export function leContato(nome: string, telefone: string, responsavel = ''): { ok: true; contato: ContatoDaLista } | { ok: false; erro: string } {
  const n = limpa(nome);
  if (!/\p{L}/u.test(n)) return { ok: false, erro: 'Escreva o nome do aluno.' };
  const t = telefoneDeEnvio(telefone);
  if (!t) return { ok: false, erro: 'Escreva o celular com DDD, por exemplo (49) 99123-4567.' };
  const r = limpa(responsavel);
  return { ok: true, contato: { nome: n, telefone: t, ...(r ? { responsavel: r } : {}) } };
}

/** Os contatos sem linha repetida (mesmo nome e mesmo celular), na ordem em que vieram. */
export function semRepetidos(contatos: ContatoDaLista[]): { contatos: ContatoDaLista[]; repetidos: number } {
  const vistos = new Set<string>();
  const saida: ContatoDaLista[] = [];
  for (const c of contatos) {
    const k = chaveDoContato(c);
    if (vistos.has(k)) continue;
    vistos.add(k);
    saida.push(c);
  }
  return { contatos: saida, repetidos: contatos.length - saida.length };
}

/** A lista como fica gravada: nome limpo, contatos limpos e nada repetido. O que era da
    lista antiga (níveis, incluídos, tirados, avulsos) sai junto. */
export function listaParaGravar(l: Pick<ListaDeDisparo, 'nome' | 'contatos'>) {
  const contatos = semRepetidos(l.contatos.map((c) => {
    const r = limpa(c.responsavel || '');
    return { nome: limpa(c.nome), telefone: (c.telefone || '').replace(/\D/g, '').slice(0, 16), ...(r ? { responsavel: r } : {}) };
  })).contatos;
  return { nome: limpa(l.nome, 60), contatos, niveis: [], incluidos: [], tirados: [], avulsos: [] };
}

/** Lê o documento do banco sem confiar no formato. O contato avulso da lista antiga
    vira contato; os níveis da marcação não entram mais. */
export function leLista(d: { id: string } & Record<string, unknown>): ListaDeDisparo {
  const contatos: ContatoDaLista[] = [];
  const poe = (x: unknown) => {
    const c = x as Partial<ContatoDaLista> | null;
    if (!c || typeof c.telefone !== 'string') return;
    const r = typeof c.responsavel === 'string' ? c.responsavel.trim() : '';
    contatos.push({ nome: typeof c.nome === 'string' ? c.nome : '', telefone: c.telefone, ...(r ? { responsavel: r } : {}) });
  };
  if (Array.isArray(d.contatos)) d.contatos.forEach(poe);
  if (Array.isArray(d.avulsos)) d.avulsos.forEach(poe);
  const tinha = (v: unknown) => Array.isArray(v) && v.length > 0;
  const texto = (v: unknown) => (typeof v === 'string' ? v : undefined);
  const l: ListaDeDisparo = {
    id: d.id,
    nome: typeof d.nome === 'string' && d.nome.trim() ? d.nome : 'Lista sem nome',
    contatos: semRepetidos(contatos).contatos,
  };
  if (!Array.isArray(d.contatos) && (tinha(d.niveis) || tinha(d.incluidos))) l.antiga = true;
  for (const k of ['criadaPor', 'criadaEm', 'atualizadaEm', 'atualizadaPor'] as const) {
    const v = texto(d[k]);
    if (v) l[k] = v;
  }
  return l;
}

/* ================= o Excel das listas ================= */

/** Os títulos da planilha que a tela baixa e que a leitura reconhece primeiro. */
export const COLUNAS_DO_EXCEL = ['Lista', 'Nome', 'Celular', 'Responsável'] as const;

/* o título como a gente compara: sem acento, minúsculo, só letras e números */
const titulo = (t: string) => textoChave(t).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const DE_FONE = /\b(celular|cel|telefone|tel|whats|whatsapp|wpp|zap|fone|numero)\b/;
const DE_RESPONSAVEL = /\b(responsavel|responsaveis|mae|pai)\b/;
const DE_LISTA = /^(lista|lista de disparo|lista de envio|nivel|turma|grupo|book|livro|modulo|level|classe)$/;
const DE_NOME = /^(nome|aluno|aluna|nome do aluno|nome da aluna|nome aluno|nome completo|estudante)$/;

interface Colunas { nome: number; fone: number; foneResp: number; resp: number; lista: number }

/** Onde está cada coluna numa linha de títulos, ou nulo se não for a linha de títulos. */
function colunasDaLinha(linha: string[]): Colunas | null {
  const t = linha.map((c) => titulo(c || ''));
  const acha = (f: (h: string) => boolean) => t.findIndex((h) => h && f(h));
  const nome = acha((h) => DE_NOME.test(h) || (h.startsWith('nome') && !DE_RESPONSAVEL.test(h)));
  /* o celular do aluno: celular e whats antes de telefone, e "número" só se não houver outro */
  const foneDe = (re: RegExp) => acha((h) => re.test(h) && !DE_RESPONSAVEL.test(h));
  let fone = foneDe(/\b(celular|cel|whats|whatsapp|wpp|zap)\b/);
  if (fone < 0) fone = foneDe(/\b(telefone|tel|fone)\b/);
  if (fone < 0) fone = foneDe(/\bnumero\b/);
  const foneResp = acha((h) => DE_FONE.test(h) && DE_RESPONSAVEL.test(h));
  if (nome < 0 || (fone < 0 && foneResp < 0)) return null;
  return {
    nome, fone, foneResp,
    resp: acha((h) => DE_RESPONSAVEL.test(h) && !DE_FONE.test(h)),
    lista: acha((h) => DE_LISTA.test(h)),
  };
}

export interface GrupoDoExcel {
  /** o nome da lista no arquivo: a coluna Lista ou, sem ela, o nome da aba */
  nome: string;
  contatos: ContatoDaLista[];
  repetidos: number;
  semCelular: number;
}

export type LeituraDoExcel =
  | { ok: true; grupos: GrupoDoExcel[]; temColunaDeLista: boolean; abasIgnoradas: string[]; linhas: number }
  | { ok: false; erro: string };

/**
 * Lê as abas do Excel (já abertas por dominio/xlsx.ts) e separa os contatos por lista.
 * A lista de cada linha é a coluna Lista (ou Nível, Turma); sem ela, o nome da aba, e
 * cada aba vira uma lista. Aba sem os títulos Nome e Celular é pulada (uma aba "Como
 * usar", por exemplo). Linha em branco não conta.
 */
export function leExcelDasListas(abas: { nome: string; linhas: string[][] }[]): LeituraDoExcel {
  const grupos = new Map<string, ContatoDaLista[]>();
  const nomes = new Map<string, string>();
  const abasIgnoradas: string[] = [];
  let temColunaDeLista = false;
  let achouTitulos = false;
  let linhas = 0;

  for (const aba of abas) {
    const inicio = aba.linhas.slice(0, 15).findIndex((l) => colunasDaLinha(l));
    if (inicio < 0) { abasIgnoradas.push(aba.nome); continue; }
    achouTitulos = true;
    const col = colunasDaLinha(aba.linhas[inicio]) as Colunas;
    if (col.lista >= 0) temColunaDeLista = true;
    const celula = (l: string[], i: number) => (i >= 0 ? (l[i] || '').trim() : '');
    for (const l of aba.linhas.slice(inicio + 1)) {
      const nome = limpa(celula(l, col.nome));
      const bruto = celula(l, col.fone);
      const doAluno = primeiroCelular(bruto);
      const doResp = primeiroCelular(celula(l, col.foneResp));
      if (!nome && !doAluno.telefone && !doResp.telefone) continue;
      const fone = doAluno.ok ? doAluno : doResp.ok ? doResp : doAluno.telefone ? doAluno : doResp;
      const responsavel = limpa(celula(l, col.resp));
      const lista = limpa(celula(l, col.lista), 60) || limpa(aba.nome, 60) || 'Lista';
      const k = textoChave(lista);
      if (!grupos.has(k)) { grupos.set(k, []); nomes.set(k, lista); }
      grupos.get(k)?.push({ nome, telefone: fone.telefone, ...(responsavel ? { responsavel } : {}) });
      linhas += 1;
    }
  }

  if (!achouTitulos) {
    return {
      ok: false,
      erro: 'Não achei os títulos Nome e Celular. A primeira linha do Excel precisa ter os títulos (Lista, Nome, Celular). Baixe as listas em Excel para ver o modelo.',
    };
  }
  if (!linhas) return { ok: false, erro: 'O Excel não tem nenhum contato embaixo dos títulos.' };

  return {
    ok: true,
    temColunaDeLista,
    abasIgnoradas,
    linhas,
    grupos: [...grupos.entries()].map(([k, todos]) => {
      const r = semRepetidos(todos);
      return {
        nome: nomes.get(k) || k,
        contatos: r.contatos,
        repetidos: r.repetidos,
        semCelular: r.contatos.filter((c) => !telefoneDeEnvio(c.telefone)).length,
      };
    }),
  };
}

/** Para onde vai cada lista do Excel: uma lista que já existe, uma nova, ou nenhuma. */
export type DestinoDoGrupo = { tipo: 'lista'; id: string } | { tipo: 'nova'; nome: string } | { tipo: 'nao' };

/**
 * A lista que já existe com aquele nome. "A2" no Excel acha "Conversation A2" quando é
 * a única que termina assim; sem certeza, vira lista nova (e a pessoa troca na tela).
 */
export function destinoSugerido(nome: string, listas: Pick<ListaDeDisparo, 'id' | 'nome'>[]): DestinoDoGrupo {
  const n = textoChave(nome);
  const igual = listas.find((l) => textoChave(l.nome) === n);
  if (igual) return { tipo: 'lista', id: igual.id };
  const termina = listas.filter((l) => {
    const ln = textoChave(l.nome);
    return ln.endsWith(` ${n}`) || n.endsWith(` ${ln}`);
  });
  if (termina.length === 1) return { tipo: 'lista', id: termina[0].id };
  return { tipo: 'nova', nome: limpa(nome, 60) || 'Lista nova' };
}

export interface PlanoDaLista {
  destino: Exclude<DestinoDoGrupo, { tipo: 'nao' }>;
  nome: string;
  grupos: string[];             // de que listas do Excel veio
  contatos: ContatoDaLista[];   // como a lista fica
  entram: ContatoDaLista[];
  saem: ContatoDaLista[];
  ficam: number;
  semCelular: number;
}
export interface Movido { nome: string; de: string; para: string }

/**
 * O que muda em cada lista se o Excel for salvo. A lista que aparece no Excel fica igual
 * ao Excel (quem não está mais nele sai); a que não aparece fica como está. Quem sai de
 * uma lista do Excel e entra em outra mudou de lista (o aluno que passou do A2 para o B1).
 */
export function planoDaImportacao(
  grupos: GrupoDoExcel[],
  listas: ListaDeDisparo[],
  destinos: Record<string, DestinoDoGrupo>,
): { listas: PlanoDaLista[]; movidos: Movido[]; ignorados: number } {
  const planos = new Map<string, PlanoDaLista>();
  let ignorados = 0;
  for (const g of grupos) {
    const destino = destinos[g.nome] || destinoSugerido(g.nome, listas);
    if (destino.tipo === 'nao') { ignorados += g.contatos.length; continue; }
    const existente = destino.tipo === 'lista' ? listas.find((l) => l.id === destino.id) : undefined;
    if (destino.tipo === 'lista' && !existente) { ignorados += g.contatos.length; continue; }
    const k = destino.tipo === 'lista' ? `id:${destino.id}` : `nova:${textoChave(destino.nome)}`;
    const atual = planos.get(k);
    if (atual) {
      atual.grupos.push(g.nome);
      atual.contatos = semRepetidos([...atual.contatos, ...g.contatos]).contatos;
    } else {
      planos.set(k, {
        destino, nome: existente?.nome || (destino.tipo === 'nova' ? destino.nome : g.nome),
        grupos: [g.nome], contatos: g.contatos, entram: [], saem: [], ficam: 0, semCelular: 0,
      });
    }
  }

  for (const p of planos.values()) {
    const antes = p.destino.tipo === 'lista' ? (listas.find((l) => l.id === (p.destino as { id: string }).id)?.contatos || []) : [];
    const chavesAntes = new Set(antes.map(chaveDoContato));
    const chavesDepois = new Set(p.contatos.map(chaveDoContato));
    p.entram = p.contatos.filter((c) => !chavesAntes.has(chaveDoContato(c)));
    p.saem = antes.filter((c) => !chavesDepois.has(chaveDoContato(c)));
    p.ficam = p.contatos.length - p.entram.length;
    p.semCelular = p.contatos.filter((c) => !telefoneDeEnvio(c.telefone)).length;
  }

  const todos = [...planos.values()];
  const movidos: Movido[] = [];
  for (const para of todos) {
    for (const c of para.entram) {
      const k = chaveDoContato(c);
      const de = todos.find((o) => o !== para && o.saem.some((s) => chaveDoContato(s) === k));
      if (de) movidos.push({ nome: c.nome || celularDaPlanilha(c.telefone), de: de.nome, para: para.nome });
    }
  }
  return { listas: todos, movidos, ignorados };
}

/** As listas como linhas de planilha, para baixar, mexer no Excel e subir de novo. */
export function linhasDoExcel(listas: Pick<ListaDeDisparo, 'nome' | 'contatos'>[]): string[][] {
  const linhas: string[][] = [[...COLUNAS_DO_EXCEL]];
  for (const l of listas) {
    for (const c of l.contatos) linhas.push([l.nome, c.nome, celularDaPlanilha(c.telefone), c.responsavel || '']);
  }
  return linhas;
}

/** A aba de ajuda que vai junto no Excel baixado (a leitura pula, porque não tem os títulos). */
export const AJUDA_DO_EXCEL: string[][] = [
  ['Como usar esta planilha'],
  ['Cada linha é um aluno. A coluna Lista diz em que lista de disparo ele está.'],
  ['Para mudar o aluno de lista (do A2 para o B1), troque o que está escrito na coluna Lista.'],
  ['Para tirar o aluno, apague a linha. Para pôr um aluno, escreva uma linha nova.'],
  ['No Kids, escreva o responsável: é ele quem recebe e é cumprimentado pelo nome.'],
  ['Depois, arraste o arquivo para a tela Disparos. A tela mostra o que muda antes de salvar.'],
  ['A lista que não aparece no arquivo fica como está no sistema.'],
];

/* ================= o arquivo ================= */

/** O que impede o arquivo de ir, ou vazio. */
export function problemaDoArquivo(nome: string, tipo: string, tamanho: number) {
  const pdf = tipo === 'application/pdf' || /\.pdf$/i.test(nome);
  if (!pdf) return 'O material precisa ser um PDF.';
  if (!tamanho) return 'O arquivo está vazio.';
  if (tamanho > LIMITE_DO_PDF) return 'O PDF passa de 20 MB. Diminua o arquivo e tente de novo.';
  return '';
}

/** O que ainda falta para o Enviar funcionar, em português (04/12/2026: o botão ficava
    apagado sem dizer por quê, e "não deixa enviar" era só a lista sem tocar e o PDF sem
    escolher). Nulo quando já dá para enviar. */
export function oQueFaltaNoDisparo(o: {
  modeloAprovado: boolean; listas: number; numeros: number; temPdf: boolean; assunto: string;
  /** o disparo com outro modelo, sem PDF (15/12/2026): se já escolheu e o que falta preencher */
  modelo?: { escolhido: boolean; falta: string[] };
}): string | null {
  const falta: string[] = [];
  if (!o.modelo && !o.modeloAprovado) falta.push('a Meta aprovar o modelo');
  if (!o.listas) falta.push('tocar numa lista (ela fica laranja)');
  else if (!o.numeros) falta.push('alguém com celular nas listas escolhidas');
  if (o.modelo) {
    if (!o.modelo.escolhido) falta.push('escolher o modelo');
    else if (o.modelo.falta.length) falta.push(`preencher ${o.modelo.falta.join(', ')}`);
  } else {
    if (!o.temPdf) falta.push('escolher o PDF');
    if (!o.assunto.trim()) falta.push('dizer do que é o material');
  }
  if (!falta.length) return null;
  const junta = falta.length === 1 ? falta[0] : `${falta.slice(0, -1).join(', ')} e ${falta[falta.length - 1]}`;
  return `Para enviar, falta ${junta}.`;
}

/** O nome que o aluno vê no WhatsApp e que vai no caminho do Storage. */
export function nomeDoArquivo(nome: string) {
  const base = (nome || 'material')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\.pdf$/i, '')
    .replace(/[^\w .()-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'material';
  return `${base}.pdf`;
}

/** O primeiro nome para o "Oi, {{1}}!" do modelo; a Meta não aceita campo vazio. */
export function primeiroNome(nome: string) {
  const p = (nome || '').trim().split(/\s+/)[0] || '';
  return /\p{L}/u.test(p) ? semGrito(p) : 'tudo bem';
}

/* ================= o andamento do disparo ================= */

export type EstadoDoEnvio = 'pendente' | 'enviado' | 'falhou';
export type EstadoDoDisparo = 'enviando' | 'concluido' | 'parado';

export interface EnvioDoDisparo extends Destinatario {
  estado: EstadoDoEnvio;
  erro?: string;
  conversaId?: string;
  waMessageId?: string;
  em?: string;
}

export interface Disparo {
  id: string;
  assunto: string;                         // "conversation", o {{2}} do material; no outro modelo, o título dele
  listas: { id: string; nome: string }[];
  /** o PDF do material; o disparo com outro modelo (desde 15/12/2026) não tem */
  arquivo?: { caminho: string; nome: string; tamanho: number };
  modelo: string;
  /** o disparo com outro modelo aprovado, sem PDF (15/12/2026) */
  mensagem?: MensagemDoDisparo;
  mediaId?: string;                        // o PDF já na Meta, que vale 30 dias
  envios: EnvioDoDisparo[];
  fora: ForaDoDisparo[];
  estado: EstadoDoDisparo;
  criadoPor: { uid: string; nome: string };
  criadoEm: string;
  terminadoEm?: string;
  travaAte?: string;
  /** o sábado (AAAA-MM-DD) quando saiu sozinho pelo envio de sábado */
  sabado?: string;
  simulacao?: boolean;
}

/* ================= outro modelo aprovado, sem PDF (15/12/2026) ================= */

/** O modelo de texto do disparo, guardado no próprio disparo: o lote que o relógio
    termina horas depois manda o mesmo texto aprovado, sem ler o banco de novo. */
export interface MensagemDoDisparo {
  titulo: string;
  idioma: string;
  corpo: string;
  respostas: string[];
  /** um valor por campo; o do primeiro nome fica vazio e vale o de cada um */
  valores: string[];
  /** os campos (contando do 0) que levam o primeiro nome de quem recebe */
  doNome: number[];
}

/** Os campos que a pessoa preenche no disparo: o primeiro nome sai sozinho, o de cada um. */
export const camposParaPreencher = (m: Pick<ModeloParaEnviar, 'campos'>) =>
  m.campos.flatMap((c, i) => (c.nome ? [] : [{ ...c, i }]));

/** O que falta preencher antes do disparo com outro modelo (sem o primeiro nome). */
export const faltaNoModelo = (m: Pick<ModeloParaEnviar, 'campos'>, valores: string[]) =>
  camposParaPreencher(m).filter((c) => !limpaValor(valores[c.i] || '')).map((c) => c.rotulo);

/** Monta o que o disparo guarda do modelo escolhido, ou diz o que falta. */
export function mensagemDoDisparo(m: ModeloParaEnviar, valores: string[]):
  { ok: true; mensagem: MensagemDoDisparo } | { ok: false; erro: string } {
  const falta = faltaNoModelo(m, valores);
  if (falta.length) return { ok: false, erro: `Falta preencher: ${falta.join(', ')}.` };
  const doNome = m.campos.flatMap((c, i) => (c.nome ? [i] : []));
  return {
    ok: true,
    mensagem: {
      titulo: m.titulo,
      idioma: m.situacao.idioma,
      corpo: m.situacao.corpo,
      respostas: m.situacao.respostas || [],
      valores: m.campos.map((_, i) => (doNome.includes(i) ? '' : limpaValor(valores[i] || ''))),
      doNome,
    },
  };
}

/** Os campos do modelo para quem recebe: o primeiro nome dele e o resto igual para todos.
    No material, o primeiro nome e do que é o material. */
export function valoresDoEnvio(d: Pick<Disparo, 'assunto' | 'mensagem'>, nome: string): string[] {
  const m = d.mensagem;
  if (!m) return [primeiroNome(nome), d.assunto];
  return m.valores.map((v, i) => (m.doNome.includes(i) ? primeiroNome(nome) : v));
}

/** O texto como quem recebe vai ler, para gravar na conversa e mostrar na prévia. */
export function textoDoEnvio(d: Pick<Disparo, 'assunto' | 'mensagem'>, nome: string): string {
  const corpo = d.mensagem ? d.mensagem.corpo : modeloDaBiblioteca(MODELO_DO_MATERIAL)?.corpo || '';
  if (!corpo) return `Material de ${d.assunto}`;
  return preenche(corpo, valoresDoEnvio(d, nome));
}

/** O nome do disparo na tela: o PDF, ou o título do modelo. */
export const nomeDoDisparo = (d: Pick<Disparo, 'arquivo' | 'mensagem'>) =>
  d.arquivo?.nome || d.mensagem?.titulo || 'Material';

export function resumoDoDisparo(envios: Pick<EnvioDoDisparo, 'estado'>[]) {
  const r = { total: envios.length, enviados: 0, falhas: 0, pendentes: 0 };
  for (const e of envios) {
    if (e.estado === 'enviado') r.enviados += 1;
    else if (e.estado === 'falhou') r.falhas += 1;
    else r.pendentes += 1;
  }
  return r;
}

/** Os próximos a sair, na ordem da lista. */
export const proximosDoLote = (envios: Pick<EnvioDoDisparo, 'estado'>[], n = LOTE_DO_DISPARO) =>
  envios.flatMap((e, i) => (e.estado === 'pendente' ? [i] : [])).slice(0, n);

/** Se este lote pode começar agora: o disparo está enviando e ninguém está com ele. */
export function podeComecarLote(d: Pick<Disparo, 'estado' | 'travaAte'>, agora: Date) {
  if (d.estado !== 'enviando') return false;
  return !d.travaAte || new Date(d.travaAte).getTime() <= agora.getTime();
}

/** Como o disparo fica depois de um lote. */
export const estadoDepoisDoLote = (d: Pick<Disparo, 'estado'>, envios: Pick<EnvioDoDisparo, 'estado'>[]): EstadoDoDisparo =>
  d.estado === 'parado' ? 'parado' : envios.some((e) => e.estado === 'pendente') ? 'enviando' : 'concluido';

export const NOME_DO_ESTADO_DO_DISPARO: Record<EstadoDoDisparo, string> = {
  enviando: 'Enviando',
  concluido: 'Concluído',
  parado: 'Parado',
};

/* ================= os dias, no relógio de Chapecó ================= */

let formatoDoDia: Intl.DateTimeFormat | null = null;

/** O dia (AAAA-MM-DD) em Chapecó, que é o que vale para "este sábado". */
export function diaEmChapeco(agora: Date): string {
  formatoDoDia ??= new Intl.DateTimeFormat('en-US', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' });
  const p = Object.fromEntries(formatoDoDia.formatToParts(agora).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

export function somaDias(dia: string, n: number) {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const diaDaSemana = (dia: string) => new Date(`${dia}T12:00:00Z`).getUTCDay();
export const ehDia = (t: unknown): t is string => typeof t === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(Date.parse(`${t}T12:00:00Z`));
export const ehSabado = (dia: string) => ehDia(dia) && diaDaSemana(dia) === 6;

/** dd/mm do dia */
export const diaCurto = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

/** Os próximos sábados, a contar de hoje (o de hoje entra, se hoje for sábado). */
export function proximosSabados(agora: Date, n = 4): string[] {
  const hoje = diaEmChapeco(agora);
  const primeiro = somaDias(hoje, (6 - diaDaSemana(hoje) + 7) % 7);
  return Array.from({ length: n }, (_, i) => somaDias(primeiro, i * 7));
}

/* ================= o histórico por semana ================= */

export interface SemanaDoHistorico<D> {
  segunda: string;             // AAAA-MM-DD, a chave da semana
  rotulo: string;              // "30/11 a 05/12"
  disparos: D[];
  enviados: number;
  falhas: number;
  pendentes: number;
  fora: number;
}

/** Os disparos em pastas por semana (segunda a sábado), da mais nova para a mais velha. */
export function porSemana<D extends Pick<Disparo, 'criadoEm' | 'envios' | 'fora'>>(disparos: D[]): SemanaDoHistorico<D>[] {
  const semanas = new Map<string, SemanaDoHistorico<D>>();
  for (const d of disparos) {
    const dia = diaEmChapeco(new Date(d.criadoEm));
    const segunda = somaDias(dia, -((diaDaSemana(dia) + 6) % 7));
    let s = semanas.get(segunda);
    if (!s) {
      s = { segunda, rotulo: `${diaCurto(segunda)} a ${diaCurto(somaDias(segunda, 5))}`, disparos: [], enviados: 0, falhas: 0, pendentes: 0, fora: 0 };
      semanas.set(segunda, s);
    }
    s.disparos.push(d);
    const r = resumoDoDisparo(d.envios || []);
    s.enviados += r.enviados;
    s.falhas += r.falhas;
    s.pendentes += r.pendentes;
    s.fora += (d.fora || []).length;
  }
  return [...semanas.values()]
    .sort((a, b) => b.segunda.localeCompare(a.segunda))
    .map((s) => ({ ...s, disparos: [...s.disparos].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)) }));
}

/* ================= o envio de sábado ================= */

export const ID_DO_SABADO = 'disparo_sabado';            // config/disparo_sabado
export const HORA_DO_SABADO = '09:00';                   // o sábado da escola abre às 9h
/** depois disso o sábado passou: o que não saiu fica para a pessoa mandar à mão */
export const FIM_DO_SABADO = 21 * 60;
/** "criando" parado mais que isso é rodada que caiu no meio: o relógio confere e segue */
export const CRIANDO_VENCE_MS = 10 * 60_000;

export type EstadoDoSabado = 'criando' | 'enviado' | 'sem_pdf' | 'sem_lista' | 'falhou' | 'pulado';

export interface PdfDoSabado { caminho: string; nome: string; tamanho: number; por: string; em: string }

export interface SemanaProgramada {
  pdf?: PdfDoSabado;
  pular?: boolean;
  estado?: EstadoDoSabado;
  disparoId?: string;
  motivo?: string;
  em?: string;
}

export interface EnvioDeSabado {
  ligado: boolean;
  hora: string;
  listaIds: string[];
  assunto: string;
  semanas: Record<string, SemanaProgramada>;
  atualizadoPor?: string;
  atualizadoEm?: string;
}

export const SABADO_PADRAO: EnvioDeSabado = { ligado: false, hora: HORA_DO_SABADO, listaIds: [], assunto: ASSUNTO_PADRAO, semanas: {} };

const ESTADOS_DO_SABADO: EstadoDoSabado[] = ['criando', 'enviado', 'sem_pdf', 'sem_lista', 'falhou', 'pulado'];

/** A hora do envio: entre 7h e 20h, de 15 em 15 minutos não é exigido. */
export function horaDoSabadoValida(h: unknown): h is string {
  if (typeof h !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(h)) return false;
  const m = minutosDa(h) ?? -1;
  return m >= 7 * 60 && m <= 20 * 60;
}

/** Lê config/disparo_sabado sem confiar no formato. */
export function leEnvioDeSabado(bruto: unknown): EnvioDeSabado {
  const d = (bruto && typeof bruto === 'object' ? bruto : {}) as Record<string, unknown>;
  const semanas: Record<string, SemanaProgramada> = {};
  const brutas = d.semanas && typeof d.semanas === 'object' ? d.semanas as Record<string, unknown> : {};
  for (const [dia, v] of Object.entries(brutas)) {
    if (!ehDia(dia) || !v || typeof v !== 'object') continue;
    const s = v as Record<string, unknown>;
    const semana: SemanaProgramada = {};
    const pdf = s.pdf as Partial<PdfDoSabado> | undefined;
    if (pdf && typeof pdf.caminho === 'string' && typeof pdf.nome === 'string') {
      semana.pdf = { caminho: pdf.caminho, nome: pdf.nome, tamanho: Number(pdf.tamanho) || 0, por: String(pdf.por || ''), em: String(pdf.em || '') };
    }
    if (s.pular === true) semana.pular = true;
    if (ESTADOS_DO_SABADO.includes(s.estado as EstadoDoSabado)) semana.estado = s.estado as EstadoDoSabado;
    for (const k of ['disparoId', 'motivo', 'em'] as const) if (typeof s[k] === 'string') semana[k] = s[k] as string;
    semanas[dia] = semana;
  }
  return {
    ligado: d.ligado === true,
    hora: horaDoSabadoValida(d.hora) ? d.hora : HORA_DO_SABADO,
    listaIds: Array.isArray(d.listaIds) ? d.listaIds.filter((x): x is string => typeof x === 'string' && /^[\w-]{1,128}$/.test(x)) : [],
    assunto: typeof d.assunto === 'string' && d.assunto.trim() ? d.assunto.trim().slice(0, 60) : ASSUNTO_PADRAO,
    semanas,
    ...(typeof d.atualizadoPor === 'string' ? { atualizadoPor: d.atualizadoPor } : {}),
    ...(typeof d.atualizadoEm === 'string' ? { atualizadoEm: d.atualizadoEm } : {}),
  };
}

/** As semanas que ficam guardadas: as que vêm e as dos últimos 70 dias. */
export function semanasParaGuardar(semanas: Record<string, SemanaProgramada>, agora: Date) {
  const corte = somaDias(diaEmChapeco(agora), -70);
  return Object.fromEntries(Object.entries(semanas).filter(([dia]) => dia >= corte));
}

/** Se a semana ainda aceita PDF, pular e voltar: depois de enviada (ou enviando), não. */
export const semanaAberta = (s: SemanaProgramada | undefined) => s?.estado !== 'enviado' && s?.estado !== 'criando';

/**
 * Se o relógio deve tentar o envio de sábado agora, e de que semana. Só no sábado, da
 * hora marcada até as 21h, com o envio ligado e a semana ainda sem saída. Faltou PDF ou
 * lista: tenta de novo na volta seguinte do relógio (a pessoa pode subir o PDF às 10h e
 * ele sai em seguida). Falhou na Meta: não insiste sozinho; a pessoa vê e decide.
 */
export function vezDoSabado(cfg: EnvioDeSabado, agora: Date): string | null {
  if (!cfg.ligado) return null;
  const { dia, minutos } = relogioLocal(agora);
  if (dia !== 6) return null;
  if (minutos < (minutosDa(cfg.hora) ?? 9 * 60) || minutos >= FIM_DO_SABADO) return null;
  const semana = diaEmChapeco(agora);
  const s = cfg.semanas[semana];
  if (!s?.estado || s.estado === 'sem_pdf' || s.estado === 'sem_lista') return semana;
  if (s.estado === 'criando' && (!s.em || agora.getTime() - new Date(s.em).getTime() > CRIANDO_VENCE_MS)) return semana;
  return null;
}

/** O que fazer com a semana quando chega a hora. */
export function oQueFazNoSabado(cfg: EnvioDeSabado, semana: string):
  | { faz: 'pulado' | 'sem_lista' | 'sem_pdf'; motivo: string }
  | { faz: 'enviar'; pdf: PdfDoSabado } {
  const s = cfg.semanas[semana] || {};
  if (s.pular) return { faz: 'pulado', motivo: 'Alguém marcou para não enviar neste sábado.' };
  if (!cfg.listaIds.length) return { faz: 'sem_lista', motivo: 'Nenhuma lista escolhida para o envio de sábado.' };
  if (!s.pdf) return { faz: 'sem_pdf', motivo: 'Ninguém subiu o PDF desta semana.' };
  return { faz: 'enviar', pdf: s.pdf };
}

export type TomDoSabado = 'pronto' | 'falta' | 'feito' | 'ruim' | 'neutro';

/** Como a tela mostra cada sábado da lista. */
export function situacaoDoSabado(cfg: EnvioDeSabado, semana: string, agora: Date): { texto: string; tom: TomDoSabado } {
  const s = cfg.semanas[semana] || {};
  const hoje = diaEmChapeco(agora);
  const { minutos } = relogioLocal(agora);
  const hora = horaFalada(minutosDa(cfg.hora) ?? 9 * 60);
  const aindaHoje = semana === hoje && minutos < FIM_DO_SABADO;
  if (s.estado === 'enviado') return { texto: 'Enviado', tom: 'feito' };
  if (s.estado === 'criando') return { texto: 'Enviando agora', tom: 'pronto' };
  if (s.pular || s.estado === 'pulado') return { texto: 'Não sai neste sábado', tom: 'neutro' };
  if (s.estado === 'falhou') return { texto: `Não saiu: ${s.motivo || 'a Meta recusou'}`, tom: 'ruim' };
  if (semana < hoje || (semana === hoje && !aindaHoje)) {
    return { texto: s.estado === 'sem_pdf' ? 'Não saiu: faltou o PDF' : 'Não saiu', tom: 'ruim' };
  }
  if (!cfg.ligado) return { texto: 'Envio de sábado pausado', tom: 'neutro' };
  if (!cfg.listaIds.length) return { texto: 'Falta escolher as listas', tom: 'falta' };
  if (!s.pdf) {
    return semana === hoje && s.estado === 'sem_pdf'
      ? { texto: 'Falta o PDF: suba agora que ele sai em minutos', tom: 'ruim' }
      : { texto: 'Falta o PDF', tom: 'falta' };
  }
  return { texto: semana === hoje && minutos >= (minutosDa(cfg.hora) ?? 0) ? 'Sai em alguns minutos' : `Programado para ${hora}`, tom: 'pronto' };
}

/* ================= o PDF de exemplo para a Meta aprovar o modelo ================= */

/**
 * Um PDF de uma página, pequeno e válido. Modelo com documento no cabeçalho só é aceito
 * com um arquivo de exemplo já subido na Meta; o servidor sobe este (whatsapp/modelos.ts).
 */
export function pdfDeExemplo(): Uint8Array {
  const texto = 'BT /F1 22 Tf 72 760 Td (Nexus English Center) Tj 0 -34 Td /F1 16 Tf (Conversation material - exemplo) Tj ET';
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${texto.length} >>\nstream\n${texto}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const posicoes: number[] = [];
  objetos.forEach((o, i) => {
    posicoes.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
  pdf += posicoes.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}
