/* Prova do painel de emojis e das figurinhas.
   Rodar:  node --experimental-strip-types testes/emojis.ts  */
import { readFileSync } from 'node:fs';
import { CATEGORIAS, buscaEmojis, comRecente, insereNoCursor, leCategoria, soEmojis } from '../src/lib/dominio/emojis.ts';
import { EMOJIS_POR_CATEGORIA } from '../src/lib/dominio/emojis-dados.ts';
import {
  LIMITE_DA_COLECAO, caminhoEhDaColecao, comFigurinha, encaixeNoQuadrado, infoDoWebp, leFigurinhas,
  problemaDaFigurinha, semFigurinha,
} from '../src/lib/dominio/figurinhas.ts';

let falhas = 0;
function igual<T>(nome: string, veio: T, esperado: T) {
  if (JSON.stringify(veio) !== JSON.stringify(esperado)) {
    falhas += 1;
    console.log(`  x ${nome}\n    esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(veio)}`);
  }
}

/* ---------------- emojis ---------------- */
const todas = CATEGORIAS.filter((c) => c.id !== 'recentes').map((c) => ({ id: c.id, lista: leCategoria(EMOJIS_POR_CATEGORIA[c.id] || '') }));
igual('toda categoria tem emoji', todas.filter((c) => c.lista.length < 50).map((c) => c.id), []);
const tudo = todas.flatMap((c) => c.lista);
igual('são mais de 1.800', tudo.length > 1800, true);
igual('nenhum repetido', new Set(tudo.map((x) => x.e)).size, tudo.length);
igual('o primeiro é a carinha sorrindo', todas[0].lista[0].e, '😀');
igual('nome em português', todas[0].lista[0].nome, 'rosto risonho');
igual('tem a bandeira do Brasil', tudo.some((x) => x.e === '🇧🇷'), true);
igual('busca "coração" acha o vermelho', buscaEmojis(tudo, 'coração').some((x) => x.e === '❤️'), true);
igual('busca sem acento acha igual', buscaEmojis(tudo, 'coracao').length, buscaEmojis(tudo, 'coração').length);
igual('busca "livro" acha livro', buscaEmojis(tudo, 'livro').some((x) => x.e === '📚' || x.e === '📖'), true);
igual('busca de duas palavras exige as duas', buscaEmojis(tudo, 'coração verde').map((x) => x.e).includes('💚'), true);
igual('busca vazia não traz nada', buscaEmojis(tudo, '  '), []);
igual('recente vai para a frente sem repetir', comRecente(['😀', '👍', '🙏'], '🙏'), ['🙏', '😀', '👍']);
igual('recentes têm teto', comRecente(Array.from({ length: 40 }, (_, i) => String(i)), 'x').length, 32);
igual('põe no cursor', insereNoCursor('Oi tudo bem', 2, 2, '😊'), { texto: 'Oi😊 tudo bem', cursor: 4 });
igual('troca a seleção', insereNoCursor('Oi XX', 3, 5, '👍'), { texto: 'Oi 👍', cursor: 5 });
igual('cursor fora do texto vai para o fim', insereNoCursor('Oi', 99, 99, '!'), { texto: 'Oi!', cursor: 3 });
igual('um emoji é grande', soEmojis('😂'), 1);
igual('três emojis são grandes', soEmojis('😂 👍❤️'), 3);
igual('quatro já não', soEmojis('😂😂😂😂'), 0);
igual('família com junção conta um', soEmojis('👨‍👩‍👧'), 1);
igual('tom de pele conta um', soEmojis('👍🏽'), 1);
igual('bandeira conta uma', soEmojis('🇧🇷'), 1);
igual('tecla numérica é emoji', soEmojis('1️⃣'), 1);
igual('texto com emoji não', soEmojis('oi 😊'), 0);
igual('número não', soEmojis('10'), 0);

/* ---------------- figurinhas ---------------- */
const hex = (h: string) => new Uint8Array(h.match(/../g)!.map((x) => parseInt(x, 16)));
const amostra = new Uint8Array(readFileSync(new URL('./amostras/figurinha.webp', import.meta.url)));
igual('figurinha de verdade (VP8X)', infoDoWebp(amostra), { largura: 512, altura: 512, animada: false });
igual('WebP sem perda (VP8L)', infoDoWebp(hex('52494646da110000574542505650384ccd1100002f2bc131102a3bf2ff2b96dd')), { largura: 300, altura: 200, animada: false });
igual('WebP com perda (VP8)', infoDoWebp(hex('524946466a02000057454250565038205e020000f043009d012a8002e0013e9d')), { largura: 640, altura: 480, animada: false });
const animada = amostra.slice(); animada[20] |= 0x02;
igual('marca de animação', infoDoWebp(animada)?.animada, true);
igual('PNG não é WebP', infoDoWebp(hex('89504e470d0a1a0a0000000d49484452000002000000020008060000007a7af4')), null);
igual('a amostra serve', problemaDaFigurinha(infoDoWebp(amostra), amostra.length), '');
igual('tamanho errado explica', problemaDaFigurinha({ largura: 300, altura: 200, animada: false }, 5000).startsWith('A figurinha tem 300 por 200'), true);
igual('parada acima de 100 KB não', problemaDaFigurinha({ largura: 512, altura: 512, animada: false }, 150 * 1024).includes('até 100 KB'), true);
igual('animada até 500 KB passa', problemaDaFigurinha({ largura: 512, altura: 512, animada: true }, 300 * 1024), '');
igual('não é WebP explica', problemaDaFigurinha(null, 10).startsWith('Figurinha precisa ser'), true);
igual('caminho da coleção', [caminhoEhDaColecao('figurinhas/abc123def.webp'), caminhoEhDaColecao('figurinhas/../x.webp'), caminhoEhDaColecao('conversas/a/b.webp')], [true, false, false]);
igual('foto deitada no quadrado', encaixeNoQuadrado(1024, 512), { x: 0, y: 128, l: 512, a: 256 });
igual('foto em pé no quadrado', encaixeNoQuadrado(300, 600), { x: 128, y: 0, l: 256, a: 512 });
const colecao = leFigurinhas({ itens: [
  { id: 'f1', caminho: 'figurinhas/f1aaaaaa.webp' }, { id: 'f2', caminho: 'figurinhas/f1aaaaaa.webp' },
  { id: 'f3', caminho: 'conversas/x/y.webp' }, { id: 'f4', caminho: 'figurinhas/f4bbbbbb.webp', animada: true },
] });
igual('coleção sem repetido e só da pasta', colecao.map((f) => f.id), ['f1', 'f4']);
igual('nova entra na frente', comFigurinha(colecao, { id: 'f5', caminho: 'figurinhas/f5cccccc.webp' })?.map((f) => f.id), ['f5', 'f1', 'f4']);
igual('a mesma não entra duas vezes', comFigurinha(colecao, { id: 'f9', caminho: 'figurinhas/f1aaaaaa.webp' })?.length, 2);
const cheia = Array.from({ length: LIMITE_DA_COLECAO }, (_, i) => ({ id: `c${i}`, caminho: `figurinhas/cheia${i}xx.webp` }));
igual('coleção cheia não cabe', comFigurinha(cheia, { id: 'z', caminho: 'figurinhas/zzzzzzzz.webp' }), null);
igual('tira pelo id', semFigurinha(colecao, 'f1').map((f) => f.id), ['f4']);
igual('sem nada salvo, coleção vazia', leFigurinhas(null), []);

if (falhas) { console.log(`\n${falhas} falha(s) nos emojis e figurinhas.`); process.exit(1); }
console.log('emojis e figurinhas: tudo certo');
