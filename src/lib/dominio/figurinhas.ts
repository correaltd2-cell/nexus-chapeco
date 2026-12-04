/* Figurinhas na conversa (04/12/2026, pedido do cliente: "quero poder visualizar e
   mandar figurinhas"). Antes a figurinha que chegava virava só a palavra "figurinha".

   - Chegou: o servidor baixa da Meta (é um WebP) e guarda na pasta da conversa, como
     foto; a conversa mostra a figurinha solta, sem balão, como no WhatsApp.
   - Mandar: pelo painel de emojis, aba Figurinhas. Ali ficam as figurinhas da escola
     (a coleção, igual para toda a equipe, em config/figurinhas, com os arquivos em
     figurinhas/ no Storage) e as que chegaram nesta conversa. Uma figurinha que chegou
     entra na coleção com "Salvar figurinha"; uma foto vira figurinha em "Criar
     figurinha" (o navegador recorta para 512 por 512 e salva em WebP).
   - A Meta só aceita figurinha em WebP de 512 por 512: até 100 KB parada e 500 KB
     animada. O servidor confere de novo antes de mandar.
   Prova: node --experimental-strip-types testes/emojis.ts (junto com os emojis) */

export interface Figurinha {
  id: string;
  caminho: string;
  animada?: boolean;
  salvaPor?: string;
  salvaEm?: string;
}

export const ID_DAS_FIGURINHAS = 'figurinhas';
export const LADO_DA_FIGURINHA = 512;
export const LIMITE_PARADA = 100 * 1024;
export const LIMITE_ANIMADA = 500 * 1024;
export const LIMITE_DA_COLECAO = 150;
export const PREVIA_DA_FIGURINHA = '✨ Figurinha';

/** Onde a figurinha da coleção mora no Storage. */
export const caminhoDaColecao = (id: string) => `figurinhas/${id}.webp`;
export const caminhoEhDaColecao = (caminho: string) => /^figurinhas\/[\w-]{6,64}\.webp$/.test(caminho || '');

/** A coleção guardada, sem repetir arquivo, a mais nova primeiro. */
export function leFigurinhas(doc?: { itens?: unknown } | null): Figurinha[] {
  if (!doc || !Array.isArray(doc.itens)) return [];
  const vistos = new Set<string>();
  const lista: Figurinha[] = [];
  for (const bruto of doc.itens as Record<string, unknown>[]) {
    if (!bruto || typeof bruto !== 'object') continue;
    const id = String(bruto.id || '');
    const caminho = String(bruto.caminho || '');
    const valeNaDemo = caminho.startsWith('demo/');
    if (!id || (!caminhoEhDaColecao(caminho) && !valeNaDemo && !caminho.startsWith('blob:')) || vistos.has(caminho)) continue;
    vistos.add(caminho);
    lista.push({
      id, caminho,
      ...(bruto.animada ? { animada: true } : {}),
      ...(bruto.salvaPor ? { salvaPor: String(bruto.salvaPor) } : {}),
      ...(bruto.salvaEm ? { salvaEm: String(bruto.salvaEm) } : {}),
    });
  }
  return lista;
}

/** A coleção com a figurinha nova na frente; devolve null quando não cabe mais. */
export function comFigurinha(lista: Figurinha[], nova: Figurinha): Figurinha[] | null {
  if (lista.some((f) => f.caminho === nova.caminho)) return lista;
  if (lista.length >= LIMITE_DA_COLECAO) return null;
  return [nova, ...lista];
}

export const semFigurinha = (lista: Figurinha[], id: string) => lista.filter((f) => f.id !== id);

/* ---------------- o arquivo ---------------- */

export interface InfoDoWebp { largura: number; altura: number; animada: boolean }

const fourcc = (b: Uint8Array, i: number) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
const u24 = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);

/** Lê o cabeçalho do WebP: tamanho e se é animada. Não é WebP: null. */
export function infoDoWebp(b: Uint8Array): InfoDoWebp | null {
  if (!b || b.length < 30 || fourcc(b, 0) !== 'RIFF' || fourcc(b, 8) !== 'WEBP') return null;
  const tipo = fourcc(b, 12);
  if (tipo === 'VP8X') {
    const animada = (b[20] & 0x02) !== 0;
    return { largura: u24(b, 24) + 1, altura: u24(b, 27) + 1, animada };
  }
  if (tipo === 'VP8 ') {
    if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
    return { largura: (b[26] | (b[27] << 8)) & 0x3fff, altura: (b[28] | (b[29] << 8)) & 0x3fff, animada: false };
  }
  if (tipo === 'VP8L') {
    if (b[20] !== 0x2f) return null;
    const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
    return { largura: (bits & 0x3fff) + 1, altura: ((bits >>> 14) & 0x3fff) + 1, animada: false };
  }
  return null;
}

const kb = (n: number) => `${Math.max(1, Math.round(n / 1024))} KB`;

/** Por que a Meta recusaria esta figurinha; vazio quando ela serve. */
export function problemaDaFigurinha(info: InfoDoWebp | null, tamanho: number): string {
  if (!info) return 'Figurinha precisa ser uma imagem WebP. Use "Criar figurinha" para converter a foto.';
  if (info.largura !== LADO_DA_FIGURINHA || info.altura !== LADO_DA_FIGURINHA) {
    return `A figurinha tem ${info.largura} por ${info.altura}, e o WhatsApp só aceita 512 por 512. Use "Criar figurinha" para ajustar.`;
  }
  const limite = info.animada ? LIMITE_ANIMADA : LIMITE_PARADA;
  if (tamanho > limite) {
    return `A figurinha tem ${kb(tamanho)}, e o WhatsApp aceita até ${kb(limite)} ${info.animada ? 'na animada' : 'na parada'}.`;
  }
  return '';
}

/** Onde desenhar a foto no quadrado de 512 sem cortar nem esticar (o resto fica transparente). */
export function encaixeNoQuadrado(largura: number, altura: number, lado = LADO_DA_FIGURINHA) {
  if (!largura || !altura) return { x: 0, y: 0, l: lado, a: lado };
  const escala = Math.min(lado / largura, lado / altura);
  const l = Math.round(largura * escala);
  const a = Math.round(altura * escala);
  return { x: Math.round((lado - l) / 2), y: Math.round((lado - a) / 2), l, a };
}

/** As qualidades que o navegador tenta, da melhor para a menor, até caber em 100 KB. */
export const QUALIDADES_DO_WEBP = [0.92, 0.85, 0.75, 0.6, 0.45, 0.3];
