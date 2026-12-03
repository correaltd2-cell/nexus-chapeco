/* Prova da IA em modo leitura: quem entra na fila, o texto que a IA lê e o que vale
   da resposta. Rodar:  node --experimental-strip-types testes/leitura.ts  */
import {
  analiseSemContato, analiseValida, etiquetaDaAnalise, filaDeLeitura, precisaLer, promptDaLeitura, transcricao,
} from '../src/lib/dominio/leitura.ts';

let falhas = 0;
function igual<T>(nome: string, veio: T, esperado: T) {
  if (JSON.stringify(veio) !== JSON.stringify(esperado)) {
    falhas += 1;
    console.log(`  x ${nome}\n    esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(veio)}`);
  }
}

const agora = new Date('2026-12-03T15:00:00Z');
const minAtras = (m: number) => new Date(agora.getTime() - m * 60_000).toISOString();

/* ---- quem precisa ser lido ---- */
igual('parada há 30 min, nunca lida: lê', precisaLer({ ultimaEm: minAtras(30), estado: 'aberta' }, agora), true);
igual('falou há 5 min: espera parar', precisaLer({ ultimaEm: minAtras(5), estado: 'aberta' }, agora), false);
igual('encerrada há 5 min: já lê', precisaLer({ ultimaEm: minAtras(5), estado: 'encerrada' }, agora), true);
igual('já lida até a última: não lê de novo',
  precisaLer({ ultimaEm: minAtras(30), estado: 'aberta', analise: { ate: minAtras(30) } }, agora), false);
igual('mudou depois da leitura: lê de novo',
  precisaLer({ ultimaEm: minAtras(30), estado: 'aberta', analise: { ate: minAtras(90) } }, agora), true);
igual('mais de 30 dias: fica de fora', precisaLer({ ultimaEm: minAtras(31 * 1440), estado: 'aberta' }, agora), false);
igual('sem data: fica de fora', precisaLer({ ultimaEm: '', estado: 'aberta' }, agora), false);

const fila = filaDeLeitura([
  { id: 'nova', ultimaEm: minAtras(25), estado: 'aberta' as const },
  { id: 'velha', ultimaEm: minAtras(600), estado: 'aberta' as const },
  { id: 'agora', ultimaEm: minAtras(1), estado: 'aberta' as const },
  { id: 'lida', ultimaEm: minAtras(100), estado: 'aberta' as const, analise: { ate: minAtras(100) } },
], agora, 5).map((c) => c.id);
igual('fila: a mais recente primeiro, sem a que está falando e sem a já lida', fila, ['nova', 'velha']);
igual('fila respeita o tamanho da rodada', filaDeLeitura([
  { id: 'a', ultimaEm: minAtras(30), estado: 'aberta' as const },
  { id: 'b', ultimaEm: minAtras(40), estado: 'aberta' as const },
], agora, 1).map((c) => c.id), ['a']);

/* ---- o texto que a IA lê ---- */
const msgs = [
  { autor: 'humano' as const, autorNome: 'Nádia', texto: 'Oi Ana, já te mando o boleto', criadaEm: '2026-12-03T13:05:00Z' },
  { autor: 'cliente' as const, texto: 'Oi, preciso\n do boleto', criadaEm: '2026-12-03T13:00:00Z' },
  { autor: 'lumi' as const, texto: 'Olá! Escolhe uma opção', criadaEm: '2026-12-03T13:01:00Z' },
  { autor: 'sistema' as const, texto: 'Passou para o Financeiro', criadaEm: '2026-12-03T13:02:00Z' },
  { autor: 'cliente' as const, texto: '', midiaNome: 'comprovante.pdf', criadaEm: '2026-12-03T13:10:00Z' },
];
const t = transcricao(msgs);
igual('transcrição em ordem, com quem falou e hora de Chapecó', t.split('\n'), [
  '[03/12 10:00] Contato: Oi, preciso do boleto',
  '[03/12 10:01] Robô do atendimento: Olá! Escolhe uma opção',
  '[03/12 10:02] Sistema (nota interna): Passou para o Financeiro',
  '[03/12 10:05] Equipe (Nádia): Oi Ana, já te mando o boleto',
  '[03/12 10:10] Contato: (mandou comprovante.pdf)',
]);
igual('transcrição longa fica com o fim', transcricao(msgs, 110).split('\n'), [
  '[03/12 10:05] Equipe (Nádia): Oi Ana, já te mando o boleto',
  '[03/12 10:10] Contato: (mandou comprovante.pdf)',
]);
const p = promptDaLeitura({ nome: 'Ana', setor: 'financeiro', estado: 'aberta', etiquetas: ['Financeiro'] }, t);
igual('o pedido diz que não responde ao contato', p.includes('NÃO responde ao contato'), true);
igual('o pedido leva a conversa', p.includes('Equipe (Nádia)'), true);
igual('o pedido não tem travessão', /[–—]/.test(p), false);

/* ---- o que vale da resposta ---- */
const boa = analiseValida({
  assunto: 'Financeiro', situacao: 'pendente', resumo: 'Pediu o boleto — e a equipe   ficou de mandar.',
  problema: 'O boleto não foi enviado.', nota: 4.4, avaliacao: 'Respondeu rápido.', sentimento: 'neutro',
}, 'ate', 'em');
igual('resposta boa vira análise, sem travessão e com nota inteira', boa, {
  assunto: 'Financeiro', situacao: 'pendente', resumo: 'Pediu o boleto, e a equipe ficou de mandar.',
  problema: 'O boleto não foi enviado.', nota: 4, avaliacao: 'Respondeu rápido.', sentimento: 'neutro', ate: 'ate', em: 'em',
});
igual('assunto desconhecido vira Outro', analiseValida({ assunto: 'Xis', situacao: 'resolvida', nota: 5 }, 'a', 'e')?.assunto, 'Outro');
igual('situação desconhecida: descarta', analiseValida({ assunto: 'Financeiro', situacao: 'talvez', nota: 5 }, 'a', 'e'), null);
igual('nota fora da faixa fica entre 1 e 5', [
  analiseValida({ situacao: 'resolvida', nota: 9 }, 'a', 'e')?.nota,
  analiseValida({ situacao: 'resolvida', nota: 0 }, 'a', 'e')?.nota,
  analiseValida({ situacao: 'resolvida', nota: 'x' }, 'a', 'e')?.nota,
], [5, 1, 3]);
igual('resolvida não guarda problema', analiseValida({ situacao: 'resolvida', problema: 'algo', nota: 5 }, 'a', 'e')?.problema, '');
igual('sentimento desconhecido vira neutro', analiseValida({ situacao: 'resolvida', nota: 5, sentimento: 'feliz' }, 'a', 'e')?.sentimento, 'neutro');
igual('sem resposta: descarta', analiseValida(null, 'a', 'e'), null);

/* ---- a etiqueta ---- */
igual('Financeiro vira etiqueta', etiquetaDaAnalise({ assunto: 'Financeiro' }), 'Financeiro');
igual('Suporte vira etiqueta', etiquetaDaAnalise({ assunto: 'Suporte' }), 'Suporte');
igual('Informação não vira etiqueta', etiquetaDaAnalise({ assunto: 'Informação' }), null);
igual('Outro não vira etiqueta', etiquetaDaAnalise({ assunto: 'Outro' }), null);
igual('sem fala do contato fica marcada', analiseSemContato('a', 'e').semContato, true);

if (falhas) { console.log(`\n${falhas} falha(s) na leitura.`); process.exit(1); }
console.log('leitura: tudo certo.');
