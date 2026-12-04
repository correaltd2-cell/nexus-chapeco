/* Prova das respostas rápidas (o "/" na caixa de escrever).
   Rodar:  node --experimental-strip-types testes/respostas.ts  */
import {
  RESPOSTAS_PADRAO, aplicaResposta, comResposta, consultaNoRascunho, filtraRespostas, leRespostas, limpaAtalho,
  podeCuidarDasRespostas, preencheResposta, primeiroNomeDoContato, problemaDaResposta, semResposta,
} from '../src/lib/dominio/respostas.ts';

let falhas = 0;
function igual<T>(nome: string, veio: T, esperado: T) {
  if (JSON.stringify(veio) !== JSON.stringify(esperado)) {
    falhas += 1;
    console.log(`  x ${nome}\n    esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(veio)}`);
  }
}

/* o atalho */
igual('atalho sem barra, acento e espaço', limpaAtalho('/Bom Dia!'), 'bomdia');
igual('atalho com ç e acento', limpaAtalho('Endereço'), 'endereco');
igual('atalho corta em 24', limpaAtalho('a'.repeat(40)).length, 24);

/* a lista guardada */
igual('sem nada salvo vêm as prontas', leRespostas(null).map((r) => r.atalho), RESPOSTAS_PADRAO.map((r) => r.atalho).sort());
igual('lista salva vazia fica vazia', leRespostas({ itens: [] }), []);
igual('lixo e repetido saem', leRespostas({ itens: [
  { id: '1', atalho: 'pix', texto: 'Chave pix' }, { id: '2', atalho: '/PIX', texto: 'outra' },
  { id: '3', atalho: '', texto: 'sem atalho' }, { id: '4', atalho: 'vazio', texto: '  ' }, null,
] }).map((r) => r.id), ['1']);

/* salvar */
const base = leRespostas({ itens: [{ id: 'a', atalho: 'horario', texto: 'Das 8h às 12h' }] });
igual('atalho repetido não passa', problemaDaResposta({ atalho: '/Horário', texto: 'x' }, base).startsWith('Já existe a resposta /horario'), true);
igual('a própria pode manter o atalho', problemaDaResposta({ id: 'a', atalho: 'horario', texto: 'novo' }, base), '');
igual('sem texto não passa', problemaDaResposta({ atalho: 'pix', texto: '  ' }, base), 'Escreva o texto da resposta.');
igual('sem atalho não passa', problemaDaResposta({ atalho: '///', texto: 'oi' }, base).startsWith('Escreva o atalho'), true);
const criada = comResposta(base, { atalho: 'Endereço', texto: ' Rua X, 100 ' }, 'Nadi', '2026-12-04T10:00:00Z', 'n1');
igual('cria em ordem de atalho, com quem criou', criada.map((r) => [r.atalho, r.texto, r.criadaPor || '']), [['endereco', 'Rua X, 100', 'Nadi'], ['horario', 'Das 8h às 12h', '']]);
const mexida = comResposta(criada, { id: 'a', atalho: 'horas', texto: 'Das 8h' }, 'Guilherme', '2026-12-04T11:00:00Z', 'n2');
igual('muda a mesma, com quem mexeu', mexida.find((r) => r.id === 'a'), { id: 'a', atalho: 'horas', texto: 'Das 8h', mexidaPor: 'Guilherme', mexidaEm: '2026-12-04T11:00:00Z' });
igual('apaga pelo id', semResposta(mexida, 'a').map((r) => r.id), ['n1']);
igual('equipe que atende cuida; professor não', ['admin', 'gestor', 'recepcao', 'coordenacao', 'professor'].map((p) => podeCuidarDasRespostas(p as never)), [true, true, true, true, false]);

/* o "/" na caixa */
igual('"/" sozinho abre', consultaNoRascunho('/', 1), { termo: '', inicio: 0, fim: 1 });
igual('"/hor" filtra', consultaNoRascunho('/hor', 4), { termo: 'hor', inicio: 0, fim: 4 });
igual('depois de um espaço também abre', consultaNoRascunho('Oi! /pix', 8), { termo: 'pix', inicio: 4, fim: 8 });
igual('link não abre', consultaNoRascunho('http://site', 11), null);
igual('fração não abre', consultaNoRascunho('1/2', 3), null);
igual('com espaço depois do termo fecha', consultaNoRascunho('/hor ', 5), null);
igual('olha só até o cursor', consultaNoRascunho('/hor resto', 4), { termo: 'hor', inicio: 0, fim: 4 });
igual('com acento no termo', consultaNoRascunho('/horá', 5)?.termo, 'horá');

/* filtrar */
const lista = leRespostas({ itens: [
  { id: '1', atalho: 'horario', texto: 'Das 8h às 12h' }, { id: '2', atalho: 'bomdia', texto: 'Bom dia!' },
  { id: '3', atalho: 'pix', texto: 'A chave do pix é o CNPJ' }, { id: '4', atalho: 'senhorita', texto: 'oi' },
] });
igual('sem termo, todas em ordem', filtraRespostas(lista, '').map((r) => r.atalho), ['bomdia', 'horario', 'pix', 'senhorita']);
igual('começa com primeiro, depois tem no meio', filtraRespostas(lista, 'hor').map((r) => r.atalho), ['horario', 'senhorita']);
igual('acha pelo texto também', filtraRespostas(lista, 'cnpj').map((r) => r.atalho), ['pix']);
igual('termo com acento acha sem acento', filtraRespostas(lista, 'horá').map((r) => r.atalho), ['horario']);

/* o nome do contato */
igual('primeiro nome', primeiroNomeDoContato('ana beatriz'), 'Ana');
igual('número não é nome', primeiroNomeDoContato('5549999990000'), '');
igual('preenche o nome', preencheResposta('Bom dia, {primeiro_nome}! Tudo bem?', 'Ana'), 'Bom dia, Ana! Tudo bem?');
igual('sem nome tira com a vírgula', preencheResposta('Bom dia, {primeiro_nome}! Tudo bem?', ''), 'Bom dia! Tudo bem?');
igual('sem nome no meio da frase', preencheResposta('Só um instante, {primeiro_nome}, que eu já confiro.', ''), 'Só um instante, que eu já confiro.');
igual('sem nome no começo', preencheResposta('{primeiro_nome}, tudo certo?', ''), 'tudo certo?');

/* trocar o "/termo" pelo texto */
igual('troca no começo', aplicaResposta('/hor', { termo: 'hor', inicio: 0, fim: 4 }, 'Das 8h'), { rascunho: 'Das 8h', cursor: 6 });
igual('troca no meio e mantém o resto', aplicaResposta('Oi! /pix obrigado', { termo: 'pix', inicio: 4, fim: 8 }, 'Chave: CNPJ'),
  { rascunho: 'Oi! Chave: CNPJ obrigado', cursor: 15 });
igual('cola sem grudar no que vem depois', aplicaResposta('/pixobrigado', { termo: 'pix', inicio: 0, fim: 4 }, 'CNPJ'),
  { rascunho: 'CNPJ obrigado', cursor: 5 });

if (falhas) { console.log(`\n${falhas} falha(s) nas respostas rápidas.`); process.exit(1); }
console.log('respostas rápidas: tudo certo');
