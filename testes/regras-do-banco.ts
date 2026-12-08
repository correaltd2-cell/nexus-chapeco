/* Prova da publicação das regras no deploy: quando sobe, quando fica, e o que a tela diz
   quando o Firebase recusa.
   Rodar:  node --experimental-strip-types testes/regras-do-banco.ts  */
import { devePublicar, explicaFalhaDasRegras, mesmaRegra } from '../src/lib/dominio/regras-do-banco.ts';
import { avisosDaSaude, linhasDaSaude } from '../src/lib/dominio/saude.ts';

let falhas = 0;
function igual<T>(nome: string, veio: T, esperado: T) {
  if (JSON.stringify(veio) !== JSON.stringify(esperado)) {
    falhas += 1;
    console.log(`  x ${nome}\n    esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(veio)}`);
  }
}
const sim = (amb: Parameters<typeof devePublicar>[0], aMao = false) => devePublicar(amb, aMao).publica;

igual('o build de produção da Vercel publica', sim({ VERCEL_ENV: 'production' }), true);
igual('a prévia de cada branch não mexe no banco', sim({ VERCEL_ENV: 'preview' }), false);
igual('a máquina de quem programa não mexe no banco', sim({}), false);
igual('à mão publica de qualquer lugar', sim({}, true), true);
igual('PUBLICA_REGRAS=nao desliga até na produção e à mão', [sim({ VERCEL_ENV: 'production', PUBLICA_REGRAS: 'nao' }), sim({ PUBLICA_REGRAS: ' NAO ' }, true)], [false, false]);
igual('PUBLICA_REGRAS com outro valor não desliga', sim({ VERCEL_ENV: 'production', PUBLICA_REGRAS: 'sim' }), true);
igual('a prévia diz por que não publicou', devePublicar({ VERCEL_ENV: 'preview' }, false).porque.includes('preview'), true);

igual('mesma regra com outro fim de linha e espaço sobrando', mesmaRegra('a {\r\n  b; \r\n}\r\n', 'a {\n  b;\n}'), true);
igual('regra mudada não é a mesma', mesmaRegra('allow read: if veTudo();', 'allow read: if gestao();'), false);

igual('sem permissão manda dar o papel certo', explicaFalhaDasRegras('7 PERMISSION_DENIED: The caller does not have permission').includes('Firebase Rules Admin'), true);
igual('erro de escrita manda rodar a prova', explicaFalhaDasRegras('Failed to compile: Syntax error at line 12').includes('npm run test:regras'), true);
igual('sem a conta no build diz onde pôr', explicaFalhaDasRegras('FIREBASE_SERVICE_ACCOUNT').includes('Environment Variables'), true);
igual('chave recusada pelo Google manda gerar outra', explicaFalhaDasRegras('failed to fetch a valid Google OAuth2 access token: "invalid_grant: Invalid grant"').includes('chave nova'), true);
igual('rede fora manda publicar de novo', explicaFalhaDasRegras('getaddrinfo ENOTFOUND firebaserules.googleapis.com').includes('Redeploy'), true);
igual('o resto vai com o detalhe', explicaFalhaDasRegras('algo estranho'), 'O Firebase recusou as regras: algo estranho');

/* na Saúde do sistema: a falha sobe para a faixa vermelha; a publicação que dá certo
   grava vezes 0 e o aviso some */
const AGORA = new Date('2026-12-08T10:00:00-03:00');
const falha = { regras: { motivo: 'sem permissão', em: '2026-12-08T12:50:00.000Z', vezes: 1 } };
const opcoes = { automaticoLigado: false, servidor: 'ok' as const };
igual('regras que não subiram viram aviso grave', avisosDaSaude({ falhas: falha }, AGORA, opcoes).map((a) => [a.chave, a.grave]), [['falha_regras', true]]);
igual('a publicação seguinte que deu certo tira o aviso', avisosDaSaude({ falhas: { regras: { ...falha.regras, vezes: 0 } } }, AGORA, opcoes).length, 0);
igual('a seção mostra quando as regras foram conferidas', linhasDaSaude({ regrasEm: '2026-12-08T12:58:00.000Z' }, AGORA).at(-1)?.rotulo, 'Regras do banco conferidas na última publicação');

if (falhas) {
  console.log(`regras-do-banco: ${falhas} falha(s)`);
  process.exit(1);
}
console.log('regras-do-banco: tudo certo');
