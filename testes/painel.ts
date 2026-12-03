/* Prova do Painel do atendimento: tempo de resposta só no horário, quem conta como
   resposta, pendências e nota. Rodar:  node --experimental-strip-types testes/painel.ts  */
import { HORARIO_PADRAO } from '../src/lib/dominio/horario.ts';
import { esperasDa, inicioDoPeriodo, minutosEmTexto, montaPainel } from '../src/lib/dominio/painel.ts';

let falhas = 0;
function igual<T>(nome: string, veio: T, esperado: T) {
  if (JSON.stringify(veio) !== JSON.stringify(esperado)) {
    falhas += 1;
    console.log(`  x ${nome}\n    esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(veio)}`);
  }
}

const H = HORARIO_PADRAO;
/* quinta, 03/12/2026, hora de Chapecó (UTC-3) */
const em = (dia: number, hora: string) => new Date(`2026-12-${String(dia).padStart(2, '0')}T${hora}:00-03:00`).toISOString();
const m = (conversaId: string, autor: 'cliente' | 'humano' | 'lumi' | 'sistema', quando: string, autorNome?: string) =>
  ({ conversaId, autor, direcao: autor === 'cliente' ? 'entrada' as const : 'saida' as const, autorNome, criadaEm: quando });

/* ---- esperas ---- */
igual('respondeu em 12 min', esperasDa([
  m('a', 'cliente', em(3, '10:00')), m('a', 'cliente', em(3, '10:02')), m('a', 'humano', em(3, '10:12'), 'Nadi'),
], H).map((e) => [e.minutos, e.quem]), [[12, 'Nadi']]);
igual('o robô não fecha a espera', esperasDa([
  m('a', 'cliente', em(3, '10:00')), m('a', 'lumi', em(3, '10:00')), m('a', 'humano', em(3, '10:20'), 'Nadi'),
], H).map((e) => e.minutos), [20]);
igual('nota interna não fecha a espera', esperasDa([
  m('a', 'cliente', em(3, '10:00')), m('a', 'sistema', em(3, '10:05')), m('a', 'humano', em(3, '10:30'), 'Nadi'),
], H).map((e) => e.minutos), [30]);
igual('o material de um disparo não fecha a espera', esperasDa([
  m('a', 'cliente', em(3, '10:00')), { ...m('a', 'humano', em(3, '10:05'), 'Nadi'), disparoId: 'd1' }, m('a', 'humano', em(3, '10:40'), 'Nadi'),
], H).map((e) => e.minutos), [40]);
igual('chegou de noite, respondida às 8h05: conta 5 min', esperasDa([
  m('a', 'cliente', em(2, '23:10')), m('a', 'humano', em(3, '08:05'), 'Nadi'),
], H).map((e) => e.minutos), [5]);
igual('o almoço não conta', esperasDa([
  m('a', 'cliente', em(3, '11:50')), m('a', 'humano', em(3, '13:40'), 'Nadi'),
], H).map((e) => e.minutos), [20]);
igual('duas esperas na mesma conversa', esperasDa([
  m('a', 'cliente', em(3, '09:00')), m('a', 'humano', em(3, '09:04'), 'Ana'),
  m('a', 'cliente', em(3, '09:30')), m('a', 'humano', em(3, '09:50'), 'Ana'),
], H).map((e) => e.minutos), [4, 20]);
igual('assinatura vale como nome de quem respondeu', esperasDa([
  m('a', 'cliente', em(3, '09:00')), { ...m('a', 'humano', em(3, '09:04'), 'Nadi Souza'), assinadaComo: 'Nadi' },
], H).map((e) => e.quem), ['Nadi']);
const agora = new Date(em(3, '10:40'));
igual('ainda esperando conta até agora', esperasDa([m('a', 'cliente', em(3, '10:00'))], H, { estado: 'aguardando' }, agora)
  .map((e) => [e.minutos, e.ate]), [[40, undefined]]);
igual('encerrada sem resposta não conta', esperasDa([m('a', 'cliente', em(3, '10:00'))], H,
  { estado: 'encerrada', encerradaEm: em(3, '10:20') }, agora), []);

/* ---- o painel ---- */
const conversas = [
  { id: 'a', nome: 'Ana', setor: 'financeiro' as const, estado: 'aberta' as const, ultimaEm: em(3, '10:12'), criadaEm: em(3, '10:00'),
    analise: { assunto: 'Financeiro' as const, situacao: 'pendente' as const, resumo: 'Pediu o boleto.', problema: 'Boleto não enviado.', nota: 2, avaliacao: 'Demorou e não mandou.', sentimento: 'negativo' as const, ate: em(3, '10:12'), em: em(3, '10:40') } },
  { id: 'b', nome: 'Bruno', setor: 'recepcao' as const, estado: 'aguardando' as const, ultimaEm: em(3, '10:00'), criadaEm: em(1, '09:00') },
  { id: 'c', nome: 'Carla', setor: 'suporte' as const, estado: 'encerrada' as const, ultimaEm: em(3, '09:20'), criadaEm: em(1, '09:00'),
    analise: { assunto: 'Suporte' as const, situacao: 'resolvida' as const, resumo: 'Senha do app.', problema: '', nota: 5, avaliacao: 'Resolveu rápido.', sentimento: 'positivo' as const, ate: em(3, '09:20'), em: em(3, '10:40') } },
  { id: 'd', nome: 'Davi', setor: 'recepcao' as const, estado: 'aberta' as const, ultimaEm: em(3, '07:00'), criadaEm: em(3, '07:00'),
    analise: { assunto: 'Outro' as const, situacao: 'resolvida' as const, resumo: '', problema: '', nota: 3, avaliacao: '', sentimento: 'neutro' as const, ate: em(3, '07:00'), em: em(3, '10:40'), semContato: true } },
];
const mensagens = [
  m('a', 'cliente', em(3, '10:00')), m('a', 'humano', em(3, '10:12'), 'Nadi'),
  m('b', 'cliente', em(3, '10:00')), m('b', 'lumi', em(3, '10:00')),
  m('c', 'cliente', em(3, '07:30')), m('c', 'humano', em(3, '09:20'), 'Ana'),
  m('d', 'humano', em(3, '07:00'), 'Ana'),
  m('x', 'cliente', em(1, '10:00')),
];
const p = montaPainel(mensagens, conversas, H, { desde: em(3, '00:00'), ate: em(3, '23:59') }, agora);
igual('tempo: 12 e 80 min (das 8h às 9h20), média 46', [p.tempo.respostas, p.tempo.media, p.tempo.mediana, p.tempo.maior], [2, 46, 46, 80]);
igual('metade dentro da meta de 15 min', p.tempo.dentroDaMeta, 0.5);
igual('por pessoa', p.porPessoa.map((x) => [x.nome, x.tempo.media]), [['Nadi', 12], ['Ana', 80]]);
igual('por setor (atual)', p.porSetor.map((x) => x.setor).sort(), ['financeiro', 'suporte']);
igual('Bruno espera há 40 min', p.esperandoAgora.map((l) => [l.nome, l.minutos]), [['Bruno', 40]]);
igual('contas do dia', [p.conversas, p.novas, p.recebidas, p.enviadas, p.doRobo], [3, 2, 3, 3, 1]);
igual('mensagem das 7h30 chegou com a escola fechada', p.foraDoHorario, 1);
igual('volume por hora', [p.porHora[7], p.porHora[10]], [1, 2]);
igual('lidas sem contar só-escola; Bruno sem leitura', [p.lidas, p.semLeitura], [2, 1]);
igual('situações por assunto', p.situacoes, [{ assunto: 'Financeiro', total: 1, pendentes: 1 }, { assunto: 'Suporte', total: 1, pendentes: 0 }]);
igual('por situação', p.porSituacao, { resolvida: 1, pendente: 1, sem_resposta: 0 });
igual('pendências: quem espera primeiro, depois a que a IA leu como pendente',
  p.pendencias.map((l) => [l.nome, l.texto]), [['Bruno', 'Esperando resposta da equipe'], ['Ana', 'Boleto não enviado.']]);
igual('nota', [p.nota.media, p.nota.avaliadas, p.nota.distribuicao, p.nota.positivo, p.nota.negativo], [3.5, 2, [0, 1, 0, 0, 1], 1, 1]);
igual('piores atendimentos', p.piores.map((l) => [l.nome, l.nota]), [['Ana', 2]]);

/* ---- textos e período ---- */
igual('minutos em texto', [0.4, 8, 60, 95].map(minutosEmTexto), ['menos de 1 min', '8 min', '1h', '1h 35min']);
igual('hoje começa à meia-noite de Chapecó', inicioDoPeriodo('hoje', new Date(em(3, '10:40'))).toISOString(), em(3, '00:00'));
igual('7 dias contam hoje e mais 6', inicioDoPeriodo('7d', new Date(em(3, '10:40'))).toISOString(), new Date('2026-11-27T03:00:00Z').toISOString());

if (falhas) { console.log(`\n${falhas} falha(s) no painel.`); process.exit(1); }
console.log('painel: tudo certo.');
