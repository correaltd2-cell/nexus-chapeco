/* O painel de emojis da conversa (04/12/2026, pedido do cliente: "quero poder mandar
   varios emojis igual no whatsapp"). Antes era uma grade fixa de 32. Agora são todos,
   por categoria como no teclado do WhatsApp, com busca em português ("coração",
   "obrigado", "livro") e os recentes do aparelho em primeiro. O painel fica aberto: cada
   toque põe um emoji onde está o cursor, e dá para pôr quantos quiser.
   Os emojis moram em emojis-dados.ts (gerado), que a tela só carrega quando o painel
   abre. A mensagem só de emoji (até 3) aparece grande na bolha, como no WhatsApp.
   Prova: node --experimental-strip-types testes/emojis.ts */

export interface Emoji { e: string; nome: string; busca: string }

export type IdDaCategoria =
  | 'recentes' | 'carinhas' | 'pessoas' | 'natureza' | 'comida' | 'atividades' | 'viagens' | 'objetos' | 'simbolos' | 'bandeiras';

export const CATEGORIAS: { id: IdDaCategoria; nome: string; icone: string }[] = [
  { id: 'recentes', nome: 'Recentes', icone: '🕘' },
  { id: 'carinhas', nome: 'Carinhas e emoções', icone: '😀' },
  { id: 'pessoas', nome: 'Pessoas e gestos', icone: '👋' },
  { id: 'natureza', nome: 'Animais e natureza', icone: '🐻' },
  { id: 'comida', nome: 'Comida e bebida', icone: '🍔' },
  { id: 'atividades', nome: 'Atividades', icone: '⚽' },
  { id: 'viagens', nome: 'Viagens e lugares', icone: '🚗' },
  { id: 'objetos', nome: 'Objetos', icone: '💡' },
  { id: 'simbolos', nome: 'Símbolos', icone: '💟' },
  { id: 'bandeiras', nome: 'Bandeiras', icone: '🏳️' },
];

/* os de toda hora da escola, para o aparelho que ainda não usou nenhum */
export const RECENTES_DE_INICIO = ['😊', '👍', '🙏', '😉', '😂', '❤️', '👏', '🎉', '✅', '📚', '✏️', '📅'];
export const MAXIMO_DE_RECENTES = 32;

export const semAcento = (t: string) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Uma categoria do arquivo gerado: uma linha por emoji, "emoji\tnome\tpalavras". */
export function leCategoria(linhas: string): Emoji[] {
  const lista: Emoji[] = [];
  for (const linha of (linhas || '').split('\n')) {
    const [e, nome = '', palavras = ''] = linha.split('\t');
    if (!e) continue;
    lista.push({ e, nome, busca: semAcento(`${nome} ${palavras}`) });
  }
  return lista;
}

/** Os emojis que casam com todas as palavras da busca; os que casam pelo nome primeiro. */
export function buscaEmojis(todos: Emoji[], termo: string, maximo = 120): Emoji[] {
  const palavras = semAcento(termo).split(/\s+/).filter(Boolean);
  if (!palavras.length) return [];
  const casam = todos.filter((x) => palavras.every((p) => x.busca.includes(p)));
  const peloNome = casam.filter((x) => palavras.every((p) => semAcento(x.nome).includes(p)));
  const resto = casam.filter((x) => !peloNome.includes(x));
  return [...peloNome, ...resto].slice(0, maximo);
}

/** O emoji usado vai para o começo dos recentes, sem repetir. */
export function comRecente(recentes: string[], e: string, maximo = MAXIMO_DE_RECENTES): string[] {
  return [e, ...recentes.filter((x) => x !== e)].slice(0, maximo);
}

/** Põe o texto no lugar do cursor (ou da seleção); devolve o texto e o cursor novo. */
export function insereNoCursor(texto: string, inicio: number, fim: number, novo: string) {
  const a = Math.max(0, Math.min(inicio, texto.length));
  const b = Math.max(a, Math.min(fim, texto.length));
  return { texto: texto.slice(0, a) + novo + texto.slice(b), cursor: a + novo.length };
}

const PICTOGRAFICO = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
const SO_DE_MONTAR = /^[\u{1F3FB}-\u{1F3FF}‍️⃣]+$/u;

/** Quantos emojis tem a mensagem, se ela for só emoji (até 3, como o WhatsApp mostra
    grande); 0 quando tem qualquer outra coisa. */
export function soEmojis(texto: string): number {
  const t = (texto || '').trim();
  if (!t) return 0;
  const Segmentador = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment: (s: string) => Iterable<{ segment: string }> } }).Segmenter;
  if (!Segmentador) return 0;
  let n = 0;
  for (const { segment } of new Segmentador('pt', { granularity: 'grapheme' }).segment(t)) {
    if (/^\s+$/.test(segment)) continue;
    /* 0-9, # e * com o quadradinho são emoji; o algarismo sozinho não */
    const tecla = /^[0-9#*]️?⃣$/u.test(segment);
    if (!tecla && (!PICTOGRAFICO.test(segment) || SO_DE_MONTAR.test(segment))) return 0;
    n += 1;
    if (n > 3) return 0;
  }
  return n;
}
