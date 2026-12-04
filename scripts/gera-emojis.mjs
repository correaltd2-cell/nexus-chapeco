/* Gera src/lib/dominio/emojis-dados.ts: todos os emojis, por categoria, com o nome e as
   palavras de busca em português. A fonte é o emojibase-data (licença MIT), que não
   fica nas dependências do sistema: só serve para gerar este arquivo.

   Para gerar de novo (por exemplo, quando sair emoji novo):
     npm i --no-save emojibase-data@18.0.0
     node scripts/gera-emojis.mjs

   Fica de fora: o que é só peça de montar (tons de pele soltos, cabelo) e emoji de
   versão mais nova que a 15.0, que computador e celular mais antigos ainda mostram
   como quadradinho. Os tons de pele ficam para depois: sai o emoji amarelo. */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const dados = require(process.argv[2] || 'emojibase-data/pt/data.json');

/* os grupos do emojibase, na ordem do teclado do WhatsApp */
const GRUPOS = { 0: 'carinhas', 1: 'pessoas', 3: 'natureza', 4: 'comida', 6: 'atividades', 5: 'viagens', 7: 'objetos', 8: 'simbolos', 9: 'bandeiras' };
const VERSAO_MAXIMA = 15.0;

const porGrupo = Object.fromEntries(Object.values(GRUPOS).map((g) => [g, []]));
const ordenados = dados.filter((e) => e.group !== undefined && GRUPOS[e.group] && e.version <= VERSAO_MAXIMA)
  .sort((a, b) => a.order - b.order);
const limpa = (t) => String(t || '').replace(/[\t\n|]/g, ' ').trim();
for (const e of ordenados) {
  const nome = limpa(e.label);
  const tags = (e.tags || []).map(limpa).filter((t) => t && !nome.includes(t)).slice(0, 6).join(' ');
  porGrupo[GRUPOS[e.group]].push(`${e.emoji}\t${nome}${tags ? `\t${tags}` : ''}`);
}

const total = Object.values(porGrupo).reduce((s, l) => s + l.length, 0);
const corpo = Object.entries(porGrupo)
  .map(([g, linhas]) => `  ${g}: ${JSON.stringify(linhas.join('\n'))},`).join('\n');
writeFileSync(new URL('../src/lib/dominio/emojis-dados.ts', import.meta.url), `/* GERADO por scripts/gera-emojis.mjs a partir do emojibase-data (MIT). Não editar à mão.
   Cada categoria é uma linha por emoji: "emoji<TAB>nome<TAB>palavras de busca". ${total} emojis. */
export const EMOJIS_POR_CATEGORIA: Record<string, string> = {
${corpo}
};
`);
console.log(`emojis: ${total}`, Object.fromEntries(Object.entries(porGrupo).map(([g, l]) => [g, l.length])));
