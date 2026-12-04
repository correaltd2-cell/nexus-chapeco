/* Disparos (03/12/2026, pedido do cliente): "toda semana o professor coloca um PDF, que
   é o material de conversation da semana, que vai para os alunos A2 e B1... ter uma aba
   no sistema que são listas de disparo... colocar os alunos A2, os alunos B1 e daí subir
   o arquivo".
   Uma lista de disparo é uma regra, não uma cópia dos alunos: entram os alunos ativos
   dos níveis marcados, mais quem foi incluído à mão (de qualquer nível ou situação) e
   os contatos avulsos, menos quem foi tirado. Assim o aluno que entra no A2 já recebe
   na semana seguinte, sem ninguém mexer na lista.
   O material sai pelo modelo aprovado `material_semana` (o PDF vai no cabeçalho), porque
   a maioria dos alunos está fora da janela de 24 horas.
   Puro, para valer igual na tela e no servidor. Prova em testes/disparos.ts:
   node --experimental-strip-types testes/disparos.ts */
import type { Aluno, Papel } from './tipos';
import { variantesDoTelefone } from './contato.ts';

export const MODELO_DO_MATERIAL = 'material_semana';
export const ASSUNTO_PADRAO = 'conversation';
/** o mesmo teto da regra do Storage (storage.rules); o WhatsApp aceita PDF até 100 MB */
export const LIMITE_DO_PDF = 20 * 1024 * 1024;
/** quantos envios cada chamada faz: cabe folgado nos 60 s de uma rota da Vercel */
export const LOTE_DO_DISPARO = 15;
/** quanto tempo um lote segura o disparo, para a tela e o relógio não mandarem em dobro */
export const TRAVA_DO_LOTE_MS = 90_000;

/** Quem monta e manda disparo: a gestão e a recepção, que já veem todas as conversas. */
export const podeDisparar = (p: Papel) => p === 'admin' || p === 'gestor' || p === 'recepcao';

export interface ContatoAvulso { nome: string; telefone: string }

export interface ListaDeDisparo {
  id: string;
  nome: string;
  niveis: string[];        // os níveis inteiros: "A2", "B1"
  incluidos: string[];     // alunos postos à mão, de qualquer nível ou situação
  tirados: string[];       // alunos que não recebem, mesmo sendo do nível
  avulsos: ContatoAvulso[];
  criadaPor?: string;
  criadaEm?: string;
  atualizadaEm?: string;
}

export interface Destinatario {
  nome: string;            // quem o modelo cumprimenta: o aluno ou, no Kids, o responsável
  telefone: string;        // só números, com o 55
  alunoId?: string;
  aluno?: string;          // o nome do aluno, quando quem recebe é o responsável
}

export interface ForaDoDisparo { alunoId: string; nome: string; motivo: string }

export type AlunoDoDisparo = Pick<Aluno, 'id' | 'nome' | 'nivel' | 'ativo'>
  & Partial<Pick<Aluno, 'telefone' | 'responsavelTelefone' | 'responsavelNome' | 'menor' | 'situacao' | 'codigo'>>;

/* ================= telefone ================= */

/** O celular do jeito que a Meta recebe: só números, com o 55. Vazio quando não dá. */
export function telefoneDeEnvio(bruto?: string | null) {
  const d = (bruto || '').replace(/\D/g, '');
  /* 10 ou 11 dígitos é DDD e número (o DDD 55 existe, em Santa Maria) */
  const comPais = d.length === 10 || d.length === 11 ? `55${d}` : d;
  return /^55\d{10,11}$/.test(comPais) ? comPais : '';
}

/* ================= quem é aluno ativo e de que nível ================= */

const ORDEM_DOS_NIVEIS = ['STARTER', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'KIDS 1', 'KIDS 2', 'KIDS 3'];
const chaveDoNivel = (n?: string) => (n || '').trim().replace(/\s+/g, ' ').toUpperCase();

/** Ativo como na marcação da semana: a situação manda; sem ela, o campo ativo. */
export const alunoAtivo = (a: Pick<AlunoDoDisparo, 'ativo' | 'situacao'>) =>
  (a.situacao ?? (a.ativo ? 'ativo' : 'inativo')) === 'ativo';

/** Os níveis que têm aluno ativo, na ordem da escola. */
export function niveisDosAlunos(alunos: AlunoDoDisparo[]): string[] {
  const vistos = new Map<string, string>();
  for (const a of alunos) {
    const k = chaveDoNivel(a.nivel);
    if (k && alunoAtivo(a) && !vistos.has(k)) vistos.set(k, a.nivel.trim());
  }
  const posicao = (k: string) => { const i = ORDEM_DOS_NIVEIS.indexOf(k); return i < 0 ? ORDEM_DOS_NIVEIS.length : i; };
  return [...vistos.entries()]
    .sort(([a], [b]) => posicao(a) - posicao(b) || a.localeCompare(b, 'pt-BR'))
    .map(([, nome]) => nome);
}

/** Quantos alunos ativos há em cada nível, para a tela mostrar ao lado da caixinha. */
export function quantosPorNivel(alunos: AlunoDoDisparo[]): Record<string, number> {
  const conta: Record<string, number> = {};
  for (const a of alunos) {
    if (!alunoAtivo(a)) continue;
    const k = chaveDoNivel(a.nivel);
    if (k) conta[k] = (conta[k] || 0) + 1;
  }
  return conta;
}
export const contaDoNivel = (conta: Record<string, number>, nivel: string) => conta[chaveDoNivel(nivel)] || 0;

/* ================= para onde vai a mensagem de cada aluno ================= */

/**
 * O número que recebe e quem o modelo cumprimenta. No Kids (menor), o responsável; no
 * resto, o próprio aluno. Sem telefone no cadastro, vale o da conversa ligada ao aluno.
 */
export function destinoDoAluno(
  a: AlunoDoDisparo, foneDaConversa?: string,
): { ok: true; destino: Destinatario } | { ok: false; motivo: string } {
  const responsavel = (a.responsavelNome || '').trim();
  const fontes: { telefone: string; doResponsavel: boolean }[] = [
    { telefone: telefoneDeEnvio(a.responsavelTelefone), doResponsavel: true },
    { telefone: telefoneDeEnvio(a.telefone), doResponsavel: false },
    /* a conversa ligada a um aluno do Kids é, quase sempre, a do responsável */
    { telefone: telefoneDeEnvio(foneDaConversa), doResponsavel: Boolean(a.menor) },
  ];
  /* no Kids o responsável vem primeiro; no adulto, o próprio aluno e a conversa dele */
  const ordem = a.menor ? fontes : [fontes[1], fontes[2], fontes[0]];
  const achado = ordem.find((f) => f.telefone);
  if (!achado) {
    const escrito = a.telefone || a.responsavelTelefone;
    return { ok: false, motivo: escrito ? 'telefone incompleto no cadastro' : 'sem telefone no cadastro' };
  }
  return {
    ok: true,
    destino: achado.doResponsavel && responsavel
      ? { nome: responsavel, telefone: achado.telefone, alunoId: a.id, aluno: a.nome }
      : { nome: a.nome, telefone: achado.telefone, alunoId: a.id },
  };
}

/* ================= quem recebe ================= */

export interface MembrosDoDisparo {
  destinatarios: Destinatario[];
  fora: ForaDoDisparo[];      // aluno que entraria e não tem como receber
  repetidos: number;          // o mesmo número em mais de uma lista, ou irmãos do Kids
}

/** Os alunos da lista, antes de olhar telefone: os do nível, os incluídos, menos os tirados. */
export function alunosDaLista(lista: Pick<ListaDeDisparo, 'niveis' | 'incluidos' | 'tirados'>, alunos: AlunoDoDisparo[]) {
  const niveis = new Set(lista.niveis.map(chaveDoNivel));
  const tirados = new Set(lista.tirados);
  const incluidos = new Set(lista.incluidos);
  return alunos
    .filter((a) => !tirados.has(a.id)
      && (incluidos.has(a.id) || (alunoAtivo(a) && niveis.has(chaveDoNivel(a.nivel)))))
    .sort(porCodigo);
}

/* a mesma ordem das planilhas da escola: o código como número, e sem código no fim */
function porCodigo(a: AlunoDoDisparo, b: AlunoDoDisparo) {
  const ca = Number.parseInt(a.codigo || '', 10);
  const cb = Number.parseInt(b.codigo || '', 10);
  const va = Number.isFinite(ca) ? ca : Number.POSITIVE_INFINITY;
  const vb = Number.isFinite(cb) ? cb : Number.POSITIVE_INFINITY;
  return va - vb || a.nome.localeCompare(b.nome, 'pt-BR');
}

/**
 * Junta as listas escolhidas num disparo só. Cada número recebe uma vez: o responsável
 * de dois irmãos, ou o aluno que está em duas listas, não ganha o PDF em dobro.
 * `fones` é o telefone da conversa ligada a cada aluno (alunoId -> waId).
 */
export function destinatariosDoDisparo(
  listas: Pick<ListaDeDisparo, 'niveis' | 'incluidos' | 'tirados' | 'avulsos'>[],
  alunos: AlunoDoDisparo[],
  fones: Record<string, string> = {},
): MembrosDoDisparo {
  const destinatarios: Destinatario[] = [];
  const fora: ForaDoDisparo[] = [];
  const numeros = new Set<string>();
  const foraJa = new Set<string>();
  let repetidos = 0;

  const poe = (d: Destinatario) => {
    const variantes = variantesDoTelefone(d.telefone);
    if (variantes.some((v) => numeros.has(v))) { repetidos += 1; return; }
    variantes.forEach((v) => numeros.add(v));
    destinatarios.push(d);
  };

  for (const lista of listas) {
    for (const a of alunosDaLista(lista, alunos)) {
      const r = destinoDoAluno(a, fones[a.id]);
      if (r.ok) poe(r.destino);
      else if (!foraJa.has(a.id)) { foraJa.add(a.id); fora.push({ alunoId: a.id, nome: a.nome, motivo: r.motivo }); }
    }
    for (const c of lista.avulsos || []) {
      const telefone = telefoneDeEnvio(c.telefone);
      if (telefone) poe({ nome: c.nome.trim() || telefone, telefone });
    }
  }
  return { destinatarios, fora, repetidos };
}

/** O contato avulso que a pessoa digitou, ou o que falta nele. */
export function leAvulso(nome: string, telefone: string): { ok: true; contato: ContatoAvulso } | { ok: false; erro: string } {
  const n = nome.replace(/\s+/g, ' ').trim();
  if (!/\p{L}/u.test(n)) return { ok: false, erro: 'Escreva o nome de quem recebe.' };
  const t = telefoneDeEnvio(telefone);
  if (!t) return { ok: false, erro: 'Escreva o celular com DDD, por exemplo (49) 99123-4567.' };
  return { ok: true, contato: { nome: n.slice(0, 80), telefone: t } };
}

/** A lista como fica gravada: nome limpo e nada repetido. */
export function listaParaGravar(l: Pick<ListaDeDisparo, 'nome' | 'niveis' | 'incluidos' | 'tirados' | 'avulsos'>) {
  const unicos = (xs: string[]) => [...new Set(xs.filter(Boolean))];
  const avulsos: ContatoAvulso[] = [];
  for (const c of l.avulsos) {
    if (!avulsos.some((x) => variantesDoTelefone(x.telefone).includes(c.telefone))) avulsos.push(c);
  }
  return {
    nome: l.nome.replace(/\s+/g, ' ').trim().slice(0, 60),
    niveis: unicos(l.niveis.map((n) => n.trim())),
    incluidos: unicos(l.incluidos),
    tirados: unicos(l.tirados),
    avulsos,
  };
}

/** Lê o documento do banco sem confiar no formato. */
export function leLista(d: { id: string } & Record<string, unknown>): ListaDeDisparo {
  const textos = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  const avulsos = Array.isArray(d.avulsos)
    ? (d.avulsos as unknown[]).flatMap((x) => {
      const c = x as Partial<ContatoAvulso>;
      return typeof c?.telefone === 'string' ? [{ nome: String(c.nome || ''), telefone: c.telefone }] : [];
    })
    : [];
  return {
    id: d.id,
    nome: typeof d.nome === 'string' && d.nome.trim() ? d.nome : 'Lista sem nome',
    niveis: textos(d.niveis),
    incluidos: textos(d.incluidos),
    tirados: textos(d.tirados),
    avulsos,
    ...(typeof d.criadaPor === 'string' ? { criadaPor: d.criadaPor } : {}),
    ...(typeof d.criadaEm === 'string' ? { criadaEm: d.criadaEm } : {}),
    ...(typeof d.atualizadaEm === 'string' ? { atualizadaEm: d.atualizadaEm } : {}),
  };
}

/* ================= o arquivo ================= */

/** O que impede o arquivo de ir, ou vazio. */
export function problemaDoArquivo(nome: string, tipo: string, tamanho: number) {
  const pdf = tipo === 'application/pdf' || /\.pdf$/i.test(nome);
  if (!pdf) return 'O material precisa ser um PDF.';
  if (!tamanho) return 'O arquivo está vazio.';
  if (tamanho > LIMITE_DO_PDF) return 'O PDF passa de 20 MB. Diminua o arquivo e tente de novo.';
  return '';
}

/** O nome que o aluno vê no WhatsApp e que vai no caminho do Storage. */
/** O que ainda falta para o Enviar funcionar, em português (04/12/2026: o botão ficava
    apagado sem dizer por quê, e "não deixa enviar" era só a lista sem tocar e o PDF sem
    escolher). Nulo quando já dá para enviar. */
export function oQueFaltaNoDisparo(o: {
  modeloAprovado: boolean; listas: number; numeros: number; temPdf: boolean; assunto: string;
}): string | null {
  const falta: string[] = [];
  if (!o.modeloAprovado) falta.push('a Meta aprovar o modelo');
  if (!o.listas) falta.push('tocar numa lista (ela fica laranja)');
  else if (!o.numeros) falta.push('alguém com celular nas listas escolhidas');
  if (!o.temPdf) falta.push('escolher o PDF');
  if (!o.assunto.trim()) falta.push('dizer do que é o material');
  if (!falta.length) return null;
  const junta = falta.length === 1 ? falta[0] : `${falta.slice(0, -1).join(', ')} e ${falta[falta.length - 1]}`;
  return `Para enviar, falta ${junta}.`;
}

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
  return /\p{L}/u.test(p) ? p : 'tudo bem';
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
  assunto: string;                         // "conversation", o {{2}} do modelo
  listas: { id: string; nome: string }[];
  arquivo: { caminho: string; nome: string; tamanho: number };
  modelo: string;
  mediaId?: string;                        // o PDF já na Meta, que vale 30 dias
  envios: EnvioDoDisparo[];
  fora: ForaDoDisparo[];
  estado: EstadoDoDisparo;
  criadoPor: { uid: string; nome: string };
  criadoEm: string;
  terminadoEm?: string;
  travaAte?: string;
  simulacao?: boolean;
}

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
