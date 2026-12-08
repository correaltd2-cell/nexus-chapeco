/* Respostas rápidas (04/12/2026, pedido do cliente: "quero poder adicionar respostas
   rapidas igual no whatsapp usando o /"). Como no WhatsApp Business: cada resposta tem
   um atalho e um texto; na caixa de escrever, "/" abre a lista, o que vem depois do "/"
   filtra, e escolher troca o "/atalho" pelo texto. Nada sai sozinho: o texto vai para
   a caixa, e quem envia é gente.

   A lista é da escola inteira (todo mundo vê as mesmas) e mora em
   config/respostas_rapidas. Quem é da equipe cria, muda e apaga pelo servidor
   (/api/respostas), porque o config só a gestão escreve pelo banco.
   {primeiro_nome} no texto vira o primeiro nome do contato.
   Prova: node --experimental-strip-types testes/respostas.ts */

import type { Papel } from './tipos.ts';
import { semGrito } from './formato.ts';

export interface RespostaRapida {
  id: string;
  atalho: string;
  texto: string;
  criadaPor?: string;
  criadaEm?: string;
  mexidaPor?: string;
  mexidaEm?: string;
}

export const ID_DAS_RESPOSTAS = 'respostas_rapidas';
export const LIMITE_DE_RESPOSTAS = 200;
export const TAMANHO_DO_ATALHO = 24;
export const TAMANHO_DO_TEXTO = 1500;

/** A equipe que atende cuida das respostas; o professor não tem conversa. */
export const podeCuidarDasRespostas = (papel?: Papel | null) =>
  papel === 'admin' || papel === 'gestor' || papel === 'recepcao' || papel === 'coordenacao';

/* As que já vêm prontas, até alguém salvar a lista. Só texto que vale para qualquer
   escola: horário de atendimento (o mesmo do atendimento automático) e cortesia. */
export const RESPOSTAS_PADRAO: RespostaRapida[] = [
  { id: 'padrao-bomdia', atalho: 'bomdia', texto: 'Bom dia, {primeiro_nome}! Como posso te ajudar?' },
  { id: 'padrao-boatarde', atalho: 'boatarde', texto: 'Boa tarde, {primeiro_nome}! Como posso te ajudar?' },
  { id: 'padrao-aguarde', atalho: 'aguarde', texto: 'Só um instante, {primeiro_nome}, que eu já confiro para você.' },
  {
    id: 'padrao-horario', atalho: 'horario',
    texto: 'Nosso horário de atendimento é de segunda a sexta, das 8h às 12h e das 13h30 às 21h30, e no sábado das 9h às 12h.',
  },
  { id: 'padrao-obrigado', atalho: 'obrigado', texto: 'Nós que agradecemos, {primeiro_nome}! Qualquer coisa, é só chamar por aqui.' },
];

const semAcento = (t: string) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '');

/** "/Bom Dia!" vira "bomdia": minúsculas, sem acento, só letras, números, - e _. */
export function limpaAtalho(bruto: string) {
  return semAcento(String(bruto || '').trim().replace(/^\/+/, '')).toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '').slice(0, TAMANHO_DO_ATALHO);
}

/** A lista guardada, ou as prontas quando ninguém salvou ainda. */
export function leRespostas(doc?: { itens?: unknown } | null): RespostaRapida[] {
  if (!doc || !Array.isArray(doc.itens)) return ordena(RESPOSTAS_PADRAO.map((r) => ({ ...r })));
  const vistas = new Set<string>();
  const lista: RespostaRapida[] = [];
  for (const bruto of doc.itens as Record<string, unknown>[]) {
    if (!bruto || typeof bruto !== 'object') continue;
    const atalho = limpaAtalho(String(bruto.atalho || ''));
    const texto = String(bruto.texto || '').trim();
    const id = String(bruto.id || '');
    if (!id || !atalho || !texto || vistas.has(atalho)) continue;
    vistas.add(atalho);
    lista.push({
      id, atalho, texto: texto.slice(0, TAMANHO_DO_TEXTO),
      ...(bruto.criadaPor ? { criadaPor: String(bruto.criadaPor) } : {}),
      ...(bruto.criadaEm ? { criadaEm: String(bruto.criadaEm) } : {}),
      ...(bruto.mexidaPor ? { mexidaPor: String(bruto.mexidaPor) } : {}),
      ...(bruto.mexidaEm ? { mexidaEm: String(bruto.mexidaEm) } : {}),
    });
  }
  return ordena(lista);
}

const ordena = (lista: RespostaRapida[]) => lista.slice().sort((a, b) => a.atalho.localeCompare(b.atalho));

/** O que impede salvar, dito em português; vazio quando pode. */
export function problemaDaResposta(r: { id?: string; atalho: string; texto: string }, lista: RespostaRapida[]) {
  const atalho = limpaAtalho(r.atalho);
  if (!atalho) return 'Escreva o atalho, por exemplo "horario". Ele é o que vem depois do /.';
  if (!r.texto.trim()) return 'Escreva o texto da resposta.';
  if (r.texto.trim().length > TAMANHO_DO_TEXTO) return `O texto passou de ${TAMANHO_DO_TEXTO} letras. Encurte um pouco.`;
  const igual = lista.find((x) => x.atalho === atalho && x.id !== r.id);
  if (igual) return `Já existe a resposta /${atalho}. Escolha outro atalho ou mude aquela.`;
  if (!r.id && lista.length >= LIMITE_DE_RESPOSTAS) return `Cabem ${LIMITE_DE_RESPOSTAS} respostas. Apague alguma que ninguém usa.`;
  return '';
}

/** Cria ou muda; devolve a lista nova, em ordem de atalho. */
export function comResposta(
  lista: RespostaRapida[], r: { id?: string; atalho: string; texto: string }, quem: string, agora: string, novoId: string,
): RespostaRapida[] {
  const atalho = limpaAtalho(r.atalho);
  const texto = r.texto.trim().slice(0, TAMANHO_DO_TEXTO);
  const existe = r.id ? lista.find((x) => x.id === r.id) : undefined;
  if (existe) {
    return ordena(lista.map((x) => (x.id === existe.id ? { ...x, atalho, texto, mexidaPor: quem, mexidaEm: agora } : x)));
  }
  return ordena([...lista, { id: novoId, atalho, texto, criadaPor: quem, criadaEm: agora }]);
}

export const semResposta = (lista: RespostaRapida[], id: string) => lista.filter((x) => x.id !== id);

/* ---------------- na caixa de escrever ---------------- */

export interface ConsultaDeResposta { termo: string; inicio: number; fim: number }

/** Se o que está antes do cursor é um "/atalho" (no começo ou depois de um espaço),
    o termo e onde ele está; senão, nada. "http://x" e "1/2" não abrem a lista. */
export function consultaNoRascunho(rascunho: string, cursor: number): ConsultaDeResposta | null {
  const ate = Math.max(0, Math.min(cursor, rascunho.length));
  const antes = rascunho.slice(0, ate);
  const m = /(^|\s)\/([\p{L}\p{N}_-]*)$/u.exec(antes);
  if (!m) return null;
  const inicio = ate - m[2].length - 1;
  return { termo: m[2], inicio, fim: ate };
}

/** As respostas que casam com o termo: atalho que começa com ele, depois atalho que
    tem ele, depois texto que tem ele. Sem termo, todas. */
export function filtraRespostas(lista: RespostaRapida[], termo: string): RespostaRapida[] {
  const t = limpaAtalho(termo);
  if (!t) return ordena(lista);
  const busca = semAcento(termo).toLowerCase().trim();
  const comeca = lista.filter((r) => r.atalho.startsWith(t));
  const tem = lista.filter((r) => !r.atalho.startsWith(t) && r.atalho.includes(t));
  const noTexto = lista.filter((r) => !r.atalho.includes(t) && semAcento(r.texto).toLowerCase().includes(busca));
  return [...ordena(comeca), ...ordena(tem), ...ordena(noTexto)];
}

/** O primeiro nome do contato, se o nome da conversa for nome (e não o número). */
export function primeiroNomeDoContato(nome?: string) {
  const p = (nome || '').trim().split(/\s+/)[0] || '';
  if (!/\p{L}/u.test(p)) return '';
  return semGrito(p.charAt(0).toUpperCase() + p.slice(1));
}

/** {primeiro_nome} vira o nome; sem nome, sai junto com a vírgula de antes. */
export function preencheResposta(texto: string, primeiroNome: string) {
  if (primeiroNome) return texto.replace(/\{primeiro_nome\}/g, primeiroNome);
  return texto
    .replace(/,\s*\{primeiro_nome\}(?=\s*[,.!?])/g, '')
    .replace(/,\s*\{primeiro_nome\}/g, ',')
    .replace(/\{primeiro_nome\},?\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Troca o "/termo" pelo texto da resposta; devolve o rascunho e onde fica o cursor. */
export function aplicaResposta(rascunho: string, consulta: ConsultaDeResposta, texto: string) {
  const antes = rascunho.slice(0, consulta.inicio);
  const depois = rascunho.slice(consulta.fim);
  const meio = depois && !/^\s/.test(depois) ? `${texto} ` : texto;
  return { rascunho: antes + meio + depois, cursor: (antes + meio).length };
}
