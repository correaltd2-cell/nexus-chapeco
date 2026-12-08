/* Prova das reações às mensagens, como no WhatsApp.
   Rodar:  node --experimental-strip-types testes/reacoes.ts  */
import { EMOJIS_POR_CATEGORIA } from '../src/lib/dominio/emojis-dados.ts';
import { leCategoria } from '../src/lib/dominio/emojis.ts';
import {
  REACOES_RAPIDAS, emojiValido, emojisDaBandeja, leReacaoDoWebhook, proximaReacao, resumoDasReacoes, textoDaReacaoSemAlvo,
} from '../src/lib/dominio/reacoes.ts';

let falhas = 0;
function igual<T>(nome: string, veio: T, esperado: T) {
  if (JSON.stringify(veio) !== JSON.stringify(esperado)) {
    falhas += 1;
    console.log(`  x ${nome}\n    esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(veio)}`);
  }
}

/* o que a Meta manda */
igual('reação do contato', leReacaoDoWebhook({ type: 'reaction', reaction: { message_id: 'wamid.X', emoji: '👍' } }),
  { alvo: 'wamid.X', emoji: '👍' });
igual('reação tirada vem sem emoji', leReacaoDoWebhook({ type: 'reaction', reaction: { message_id: 'wamid.X' } }),
  { alvo: 'wamid.X', emoji: '' });
igual('reação tirada com emoji vazio', leReacaoDoWebhook({ type: 'reaction', reaction: { message_id: 'wamid.X', emoji: '' } }),
  { alvo: 'wamid.X', emoji: '' });
igual('emoji com tom de pele', leReacaoDoWebhook({ type: 'reaction', reaction: { message_id: 'w', emoji: '👍🏽' } }),
  { alvo: 'w', emoji: '👍🏽' });
igual('coração com seletor', leReacaoDoWebhook({ type: 'reaction', reaction: { message_id: 'w', emoji: '❤️' } }),
  { alvo: 'w', emoji: '❤️' });
igual('sem a mensagem não serve', leReacaoDoWebhook({ type: 'reaction', reaction: { emoji: '👍' } }), null);
igual('outro tipo não é reação', leReacaoDoWebhook({ type: 'text', text: { body: '👍' } }), null);
igual('texto no lugar do emoji vira vazio', leReacaoDoWebhook({ type: 'reaction', reaction: { message_id: 'w', emoji: 'ok' } }),
  { alvo: 'w', emoji: '' });

/* o emoji que a escola manda */
igual('um emoji vale', emojiValido('😂'), true);
igual('vazio vale (tira)', emojiValido(''), true);
igual('dois emojis não', emojiValido('👍👍'), false);
igual('texto não', emojiValido('a'), false);
igual('as seis da bandeja valem', REACOES_RAPIDAS.every((e) => emojiValido(e)), true);

/* tocar de novo tira */
igual('primeira reação', proximaReacao(undefined, '👍'), '👍');
igual('trocar', proximaReacao('👍', '❤️'), '❤️');
igual('o mesmo tira', proximaReacao('👍', '👍'), '');

/* a linha de quando a mensagem não está no sistema */
igual('sem alvo, com emoji', textoDaReacaoSemAlvo('🙏'), 'reagiu com 🙏 a uma mensagem');
igual('sem alvo, tirada', textoDaReacaoSemAlvo(''), '');

/* a pílula */
const em = '2026-12-08T12:00:00.000Z';
igual('nenhuma', resumoDasReacoes(undefined, 'Ana'), null);
igual('reação vazia não conta', resumoDasReacoes({ contato: { emoji: '', em } }, 'Ana'), null);
igual('só do contato', resumoDasReacoes({ contato: { emoji: '👍', em } }, 'Ana Souza'),
  { emojis: ['👍'], total: 1, descricao: 'Ana reagiu com 👍.' });
igual('contato sem nome', resumoDasReacoes({ contato: { emoji: '👍', em } }, '(49) 99123-4567'),
  { emojis: ['👍'], total: 1, descricao: 'O contato reagiu com 👍.' });
igual('os dois, iguais, juntam', resumoDasReacoes({ contato: { emoji: '❤️', em }, escola: { emoji: '❤️', nome: 'Nadi', em } }, 'Ana'),
  { emojis: ['❤️'], total: 2, descricao: 'Ana reagiu com ❤️. Nadi, pela escola, reagiu com ❤️.' });
igual('os dois, diferentes', resumoDasReacoes({ contato: { emoji: '😂', em }, escola: { emoji: '👍', em } }, 'Ana'),
  { emojis: ['😂', '👍'], total: 2, descricao: 'Ana reagiu com 😂. A escola reagiu com 👍.' });

/* o "+" abre todos os emojis (08/12/2026): todos eles valem como reação */
const todos = Object.values(EMOJIS_POR_CATEGORIA).flatMap((v) => leCategoria(v));
igual('todos os emojis do painel valem como reação', todos.filter((x) => !emojiValido(x.e)).map((x) => x.e), []);
igual('o painel tem os emojis do teclado', todos.length > 1800, true);
igual('bandeja sem reação da escola', emojisDaBandeja(), [...REACOES_RAPIDAS]);
igual('bandeja com uma das seis', emojisDaBandeja('😂'), [...REACOES_RAPIDAS]);
igual('bandeja com outra, do +', emojisDaBandeja('🎉'), [...REACOES_RAPIDAS, '🎉']);

if (falhas) { console.log(`\n${falhas} falha(s) nas reações.`); process.exit(1); }
console.log('reações: tudo certo');
