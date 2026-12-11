/* Prova das regras do atendimento automático: para onde cada mensagem vai, quando o
   relógio manda follow-up ou encerra, quando a conversa volta para a Recepção, e que
   a Coordenação nunca recebe direto do aluno.
   Rodar:  node --experimental-strip-types testes/automatico.ts  */
import {
  avisaNoWhatsDoSetor, BOTOES_DEPOIS_DA_DUVIDA, BOTOES_MAIS, depoisDaIa, entradaDoFinanceiro, setorNoAviso, vezDoAssistente,
  AUTOMATICO_PADRAO, acaoDoRelogio, avisaForaDoHorario, comNome, depoisDoMenuConfuso, destinoDoAssunto,
  deveVoltarParaRecepcao, escolhaDoMenu, leAutomatico, pareceDespedida, promptMensagem, recomecaAtendimento,
  recebeOAviso, regrasDoAssistente, reservaDo, respostaDoAlgoMais, semAulaMarcada, SETORES_COM_AVISO, setoresDoAviso, situacaoDoHorario, sobreOQue, textoDaTransferencia, turnosDoAssistente,
  ficaAberta, prazoEmTexto, textoDoFollowup,
  type ConfigAutomatico,
} from '../src/lib/dominio/automatico.ts';
import { leAssunto } from '../src/lib/dominio/triagem.ts';

let falhas = 0;
function igual<T>(nome: string, veio: T, esperado: T) {
  if (JSON.stringify(veio) !== JSON.stringify(esperado)) {
    falhas += 1;
    console.log(`  x ${nome}\n    esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(veio)}`);
  }
}

const cfg: ConfigAutomatico = leAutomatico({ ...AUTOMATICO_PADRAO, ligado: true });
const AGORA = new Date('2026-11-18T14:30:00-03:00');
const antes = (min: number) => new Date(AGORA.getTime() - min * 60_000).toISOString();

/* ---------- configuração ---------- */
igual('nasce desligado', leAutomatico(null).ligado, false);
igual('o aviso aos coordenadores nasce desligado', leAutomatico(null).avisoLigado, false);
igual('sempre três botões', leAutomatico({ botoes: [] }).botoes.length, 3);
igual('botão corta em 20 letras', leAutomatico({ botoes: [{ texto: 'Um texto grande demais para botão', destino: 'recepcao' }] }).botoes[0].texto.length, 20);
igual('destino estranho volta ao padrão', leAutomatico({ botoes: [{ texto: 'X', destino: 'coordenacao' as never }] }).botoes[0].destino, 'aulas');
igual('Minhas aulas nasce mostrando a próxima aula da agenda', AUTOMATICO_PADRAO.botoes.map((b) => b.destino), ['aulas', 'assistente', 'recepcao']);
igual('a escola pode mandar Minhas aulas direto para a Recepção', leAutomatico({ botoes: [{ texto: 'Minhas aulas', destino: 'recepcao' }] }).botoes[0].destino, 'recepcao');
igual('o destino das aulas é guardado', leAutomatico({ botoes: [{ texto: 'X', destino: 'recepcao' }, { texto: 'Y', destino: 'aulas' }] }).botoes[1].destino, 'aulas');
igual('encerramento sempre depois do follow-up', leAutomatico({ followupMin: 40, encerraMin: 20 }).encerraMin, 41);
igual('no máximo 9 perguntas', leAutomatico({ faq: Array.from({ length: 15 }, (_, i) => ({ t: `p${i}`, r: '' })) }).faq.length, 9);
igual('pergunta sem título sai', leAutomatico({ faq: [{ t: '  ', r: 'x' }, { t: 'ok', r: 'y' }] }).faq.length, 1);
/* a resposta padrão antiga da 2ª via e do cancelamento (salva sem ninguém mexer) vira a nova, que passa */
{
  const antiga = leAutomatico({ faq: [
    { t: '2ª via do boleto', r: 'A 2ª via quem manda é o pessoal do financeiro. Me confirma que é a parcela deste mês que eu já chamo alguém pra te mandar.' },
    { t: 'Cancelar o contrato', r: 'Cancelamento a gente sempre conversa com uma pessoa, porque depende do teu contrato. Já vou passar tua conversa pro nosso time.' },
    { t: 'Renovação', r: 'Texto que a escola escreveu.' },
    { t: 'Multa', r: 'Escrita pela escola.', passa: true },
  ] }).faq;
  igual('2ª via antiga vira a nova e passa', [antiga[0].passa, antiga[0].r === AUTOMATICO_PADRAO.faq[1].r], [true, true]);
  igual('cancelamento antigo vira o novo e passa', [antiga[1].passa, antiga[1].r === AUTOMATICO_PADRAO.faq[4].r], [true, true]);
  igual('texto da escola fica, sem passar', [antiga[2].r, antiga[2].passa], ['Texto que a escola escreveu.', undefined]);
  igual('a marca de passar que a escola pôs fica', antiga[3].passa, true);
}
/* trancar, cancelar e renovar seguem o contrato padrão (03/12/2026) e passam para gente */
{
  const padrao = AUTOMATICO_PADRAO.faq;
  const de = (t: string) => padrao.find((q) => q.t === t);
  igual('trancar: 60 dias, 7 de aviso, 30% e passa', [/60 dias/.test(de('Trancar o curso')?.r || ''), /7 dias/.test(de('Trancar o curso')?.r || ''), /30%/.test(de('Trancar o curso')?.r || ''), de('Trancar o curso')?.passa], [true, true, true, true]);
  igual('cancelar: 30 dias, fidelidade, 10% e passa', [/30 dias/.test(de('Cancelar o contrato')?.r || ''), /12 meses/.test(de('Cancelar o contrato')?.r || ''), /10%/.test(de('Cancelar o contrato')?.r || ''), de('Cancelar o contrato')?.passa], [true, true, true, true]);
  igual('renovação passa para gente', de('Renovação do contrato')?.passa, true);
  igual('multa por atraso não está no contrato: segue sem resposta, e passa para gente', de('Multa por atraso')?.r, '');
  igual('nenhuma resposta passa do limite nem usa travessão', padrao.every((q) => q.r.length <= 1000 && !/[–—]/.test(q.r)), true);
  const salva = leAutomatico({ faq: [
    { t: 'Trancar o curso', r: '' },
    { t: 'Renovação do contrato', r: 'Quando o teu curso está chegando no fim, a gente te chama pra conversar sobre o próximo nível. Quem fecha a renovação é uma pessoa do nosso time.' },
    { t: 'Multa por atraso', r: '' },
    { t: 'Trancamento', r: '' },
  ] }).faq;
  igual('padrão antigo salvo sem mexer vira o do contrato', [salva[0].r === de('Trancar o curso')?.r, salva[1].r === de('Renovação do contrato')?.r, salva[0].passa, salva[1].passa], [true, true, true, true]);
  igual('o que a escola mudou fica como está', [salva[2].r, salva[3].t, salva[3].r], ['', 'Trancamento', '']);
}
igual('nome do modelo só com letras, números e _', leAutomatico({ avisoModelo: 'Aviso Demanda-Coord' }).avisoModelo, 'aviso_demanda_coord');

/* ---------- menu ---------- */
igual('botão pelo id', escolhaDoMenu(cfg, { id: 'menu-1' }), 'assistente');
igual('botão pelo texto, sem acento e caixa', escolhaDoMenu(cfg, { titulo: 'minhas AULAS' }), 'aulas');
igual('texto que não é botão', escolhaDoMenu(cfg, { titulo: 'oi' }), null);
igual('primeira confusão repete o menu', depoisDoMenuConfuso(0), 'repete');
igual('segunda confusão vai para gente', depoisDoMenuConfuso(1), 'recepcao');

/* ---------- assunto claro: pula o menu ---------- */
const destino = (t: string) => destinoDoAssunto(leAssunto(t).assunto, cfg);
igual('boleto vai para o assistente', destino('me manda a segunda via do boleto'), 'assistente');
igual('reposição vai para a Recepção', destino('faltei na aula de sábado, tem como repor?'), 'recepcao');
igual('cancelamento vai para gente na Recepção', destino('quero cancelar meu curso'), 'recepcao');
igual('pedir a coordenação vai para a Recepção, nunca direto', destino('quero falar com a coordenacao'), 'recepcao');
igual('oi não diz assunto', destino('oi, boa tarde'), null);
const semAssistente = leAutomatico({ ...cfg, botoes: cfg.botoes.map((b) => ({ ...b, destino: 'recepcao' as const })) });
igual('sem botão do assistente, financeiro vai para a Recepção', destinoDoAssunto('financeiro', semAssistente), 'recepcao');

/* ---------- despedida ---------- */
igual('valeu é despedida', pareceDespedida('Valeu!! 🙌'), true);
igual('obrigada é despedida', pareceDespedida('Perfeito, obrigada!'), true);
igual('fico no aguardo não é', pareceDespedida('obrigada, fico no aguardo'), false);
igual('pergunta não é', pareceDespedida('obrigado! e o material?'), false);
igual('texto comum não é', pareceDespedida('não vou conseguir ir na quinta'), false);

/* ---------- relógio ---------- */
/* 08/12/2026: fora da Recepção (aqui, o Financeiro), follow-up aos 30 min avisando que vai
   encerrar, e encerra com 1 hora */
const c = (o: Record<string, unknown>) => ({ estado: 'aberta', setor: 'financeiro', etapa: 'gente', ...o });
igual('sem relógio, nada', acaoDoRelogio(c({}), cfg, AGORA), 'nada');
igual('antes dos 30 min, nada', acaoDoRelogio(c({ relogioDesde: antes(29) }), cfg, AGORA), 'nada');
igual('aos 30 min, follow-up', acaoDoRelogio(c({ relogioDesde: antes(30) }), cfg, AGORA), 'followup');
igual('follow-up já mandado, espera', acaoDoRelogio(c({ relogioDesde: antes(45), followUpEm: antes(15) }), cfg, AGORA), 'nada');
igual('com 1 hora, encerra', acaoDoRelogio(c({ relogioDesde: antes(60), followUpEm: antes(30) }), cfg, AGORA), 'encerra');
igual('passou de 1 hora sem follow-up, encerra direto', acaoDoRelogio(c({ relogioDesde: antes(75) }), cfg, AGORA), 'encerra');
igual('agradeceu: espera 2 min para quem atende responder', acaoDoRelogio(c({ relogioDesde: antes(1), relogioMotivo: 'despedida' }), cfg, AGORA), 'nada');
igual('agradeceu há 2 min: a IA lê e pergunta se precisa de algo mais', acaoDoRelogio(c({ relogioDesde: antes(2), relogioMotivo: 'despedida' }), cfg, AGORA), 'avalia_despedida');
igual('encerrada não faz nada', acaoDoRelogio(c({ estado: 'encerrada', relogioDesde: antes(90) }), cfg, AGORA), 'nada');
/* as etapas do robô seguem encerrando, também na Recepção: ali ninguém da equipe está */
const robo = (etapa: string, o: Record<string, unknown>) => c({ setor: 'recepcao', etapa, ...o });
igual('no menu, aos 30 min, follow-up', acaoDoRelogio(robo('menu', { relogioDesde: antes(30) }), cfg, AGORA), 'followup');
igual('no menu sem resposta, com 1 hora encerra', acaoDoRelogio(robo('menu', { relogioDesde: antes(60), followUpEm: antes(30) }), cfg, AGORA), 'encerra');
igual('"algo mais?" sem resposta: antes dos 30 min espera', acaoDoRelogio(robo('mais', { relogioDesde: antes(20) }), cfg, AGORA), 'nada');
igual('"algo mais?" sem resposta aos 30 min: encerra, sem follow-up', acaoDoRelogio(robo('mais', { relogioDesde: antes(30) }), cfg, AGORA), 'fecha_resolvido');

/* na Recepção, com gente: só o follow-up, e a conversa fica aberta */
const rec = (o: Record<string, unknown>) => c({ setor: 'recepcao', ...o });
igual('com gente na Recepção, fica aberta', [ficaAberta({ setor: 'recepcao', etapa: 'gente' }), ficaAberta({ setor: 'recepcao', etapa: 'menu' }), ficaAberta({ setor: 'financeiro', etapa: 'gente' })], [true, false, false]);
igual('Recepção: antes dos 30 min, nada', acaoDoRelogio(rec({ relogioDesde: antes(29) }), cfg, AGORA), 'nada');
igual('Recepção: aos 30 min, follow-up', acaoDoRelogio(rec({ relogioDesde: antes(30) }), cfg, AGORA), 'followup');
igual('Recepção: depois do follow-up, nunca encerra', acaoDoRelogio(rec({ relogioDesde: antes(600), followUpEm: antes(570) }), cfg, AGORA), 'nada');
igual('Recepção: horas depois e sem follow-up, só o follow-up', acaoDoRelogio(rec({ relogioDesde: antes(180) }), cfg, AGORA), 'followup');
igual('Recepção sem etapa (conversa antiga) também fica aberta', acaoDoRelogio(rec({ etapa: undefined, relogioDesde: antes(90), followUpEm: antes(60) }), cfg, AGORA), 'nada');
igual('Recepção: agradeceu, ainda pergunta se precisa de algo mais', acaoDoRelogio(rec({ relogioDesde: antes(2), relogioMotivo: 'despedida' }), cfg, AGORA), 'avalia_despedida');
/* os minutos da Recepção contam só no horário de atendimento: o lembrete não sai de noite */
const FALOU = '2026-11-18T21:20:00-03:00';
igual('Recepção: falou às 21h20, às 23h ainda não sai nada', acaoDoRelogio(rec({ relogioDesde: FALOU }), cfg, new Date('2026-11-18T23:00:00-03:00')), 'nada');
igual('Recepção: às 8h19 do dia seguinte ainda não', acaoDoRelogio(rec({ relogioDesde: FALOU }), cfg, new Date('2026-11-19T08:19:00-03:00')), 'nada');
igual('Recepção: às 8h20 sai o follow-up (10 min da noite e 20 da manhã)', acaoDoRelogio(rec({ relogioDesde: FALOU }), cfg, new Date('2026-11-19T08:20:00-03:00')), 'followup');
igual('Recepção sem horário de atendimento: relógio corrido', acaoDoRelogio(rec({ relogioDesde: FALOU }), leAutomatico({ ...cfg, horarioLigado: false }), new Date('2026-11-18T21:50:00-03:00')), 'followup');
igual('fora da Recepção o relógio é corrido', acaoDoRelogio(c({ relogioDesde: FALOU }), cfg, new Date('2026-11-18T22:20:00-03:00')), 'encerra');

/* o texto do follow-up */
igual('prazo escrito', [1, 30, 60, 90, 120, 150].map(prazoEmTexto), ['1 minuto', '30 minutos', '1 hora', '1 hora e 30 minutos', '2 horas', '2 horas e 30 minutos']);
igual('Recepção: só lembra', textoDoFollowup(cfg, { setor: 'recepcao', etapa: 'gente' }, 'Larissa Souza', ' sobre o boleto'),
  'Oi, Larissa! Conseguiu ver a mensagem sobre o boleto? Fico no aguardo por aqui 😊');
igual('Financeiro: avisa que encerra em 30 minutos', textoDoFollowup(cfg, { setor: 'financeiro', etapa: 'gente' }, 'Larissa Souza', ' sobre o boleto'),
  'Oi, Larissa! Conseguiu ver a mensagem sobre o boleto? Se não tiver retorno em 30 minutos, vou encerrar o atendimento por aqui, tá? 😊');
igual('o prazo segue os tempos das Configurações', textoDoFollowup(leAutomatico({ ...cfg, followupMin: 30, encerraMin: 120 }), { setor: 'coordenacao', etapa: 'gente' }, 'Ana').includes('em 1 hora e 30 minutos'), true);
igual('no menu: os botões de novo', textoDoFollowup(cfg, { setor: 'recepcao', etapa: 'menu' }, 'Ana'), 'Ana, ainda está por aí? É só tocar numa das opções aqui embaixo 👇');

/* ---------- volta para a Recepção ---------- */
const TARDE = new Date('2026-11-18T16:30:00-03:00');
igual('coordenação sem responder 2 h volta', deveVoltarParaRecepcao({ estado: 'aguardando', setor: 'coordenacao', aguardandoSetorDesde: new Date(TARDE.getTime() - 120 * 60_000).toISOString() }, cfg, TARDE), true);
igual('o almoço não conta nas 2 h', deveVoltarParaRecepcao({ estado: 'aguardando', setor: 'coordenacao', aguardandoSetorDesde: antes(120) }, cfg, AGORA), false);
igual('passou às 21h, de manhã ainda não volta', deveVoltarParaRecepcao({ estado: 'aguardando', setor: 'financeiro', aguardandoSetorDesde: '2026-11-18T21:00:00-03:00' }, cfg, new Date('2026-11-19T08:45:00-03:00')), false);
igual('passou às 21h, às 9h30 volta', deveVoltarParaRecepcao({ estado: 'aguardando', setor: 'financeiro', aguardandoSetorDesde: '2026-11-18T21:00:00-03:00' }, cfg, new Date('2026-11-19T09:30:00-03:00')), true);
igual('sem horário, conta o relógio', deveVoltarParaRecepcao({ estado: 'aguardando', setor: 'coordenacao', aguardandoSetorDesde: antes(120) }, leAutomatico({ ...cfg, horarioLigado: false }), AGORA), true);
igual('com 1 h ainda não', deveVoltarParaRecepcao({ estado: 'aguardando', setor: 'coordenacao', aguardandoSetorDesde: antes(60) }, cfg, AGORA), false);
igual('quem já está na Recepção não volta', deveVoltarParaRecepcao({ estado: 'aguardando', setor: 'recepcao', aguardandoSetorDesde: antes(500) }, cfg, AGORA), false);

/* ---------- horário de atendimento ---------- */
const NOITE = new Date('2026-11-18T22:10:00-03:00');      // quarta, depois das 21h30
const SABADO = new Date('2026-11-21T15:00:00-03:00');
igual('horário nasce ligado, com o da escola', [leAutomatico(null).horarioLigado, leAutomatico(null).faixas.length], [true, 11]);
igual('documento salvo antes do horário: vem ligado', leAutomatico({ ligado: true }).horarioLigado, true);
igual('dá para desligar', leAutomatico({ horarioLigado: false }).horarioLigado, false);
igual('à tarde está aberto', situacaoDoHorario(cfg, AGORA), { aberto: true, volta: '', texto: 'segunda a sexta, das 8h às 12h e das 13h30 às 21h30; sábado, das 9h às 12h' });
igual('de noite, volta amanhã às 8h', situacaoDoHorario(cfg, NOITE).volta, 'amanhã às 8h');
igual('sábado à tarde, volta segunda', situacaoDoHorario(cfg, SABADO).volta, 'segunda às 8h');
igual('desligado, sempre aberto', situacaoDoHorario(leAutomatico({ horarioLigado: false }), NOITE).aberto, true);
igual('sem faixa nenhuma, sempre aberto', situacaoDoHorario(leAutomatico({ faixas: [] }), NOITE).aberto, true);

const fora = situacaoDoHorario(cfg, NOITE);
igual('saudação de reserva fora do horário', reservaDo('saudacao', cfg, 'Larissa Menegat', fora),
  'Oi, Larissa! Aqui é a Nexus Chapecó 🧡 Agora a equipe está fora do horário, mas já escolhe uma opção aqui embaixo e me conta o que precisa: amanhã às 8h a gente retoma contigo.');
igual('encaminhamento de reserva fora do horário', reservaDo('encaminha', cfg, 'Larissa', fora), 'Anotado, Larissa! Já me conta aqui o que precisa, que amanhã às 8h a equipe te responde 😊');
igual('no horário, a saudação de sempre', reservaDo('saudacao', cfg, 'Larissa', situacaoDoHorario(cfg, AGORA)), 'Oi, Larissa! Aqui é a Nexus Chapecó 🧡 Sobre o que tu quer falar?');
const ctxFora = { nome: 'Larissa', ehAluno: true, linhas: [{ de: 'aluno' as const, texto: 'oi' }], horario: fora };
igual('a IA sabe que está fora e quando volta', promptMensagem(cfg, 'saudacao', ctxFora).includes('a equipe está fora do horário e volta amanhã às 8h'), true);
igual('a IA recebe o pedido de explicar o que precisa', promptMensagem(cfg, 'saudacao', ctxFora).includes('FORA DO HORÁRIO, A MENSAGEM TAMBÉM PRECISA'), true);
igual('no horário, a saudação não fala de fora', promptMensagem(cfg, 'saudacao', { ...ctxFora, horario: situacaoDoHorario(cfg, AGORA) }).includes('FORA DO HORÁRIO, A MENSAGEM'), false);
igual('o assistente sabe que a equipe está fora', regrasDoAssistente(cfg, ctxFora).includes('AGORA A EQUIPE ESTÁ FORA DO HORÁRIO e volta amanhã às 8h'), true);

/* a saudação já avisou que está fora: o resto do atendimento não repete */
igual('indo para a fila depois da saudação de fora: só confirma', reservaDo('encaminha', cfg, 'Guilherme', fora, ' sobre as aulas', true), 'Combinado, Guilherme! Pode escrever aqui o que tu precisa sobre as aulas.');
igual('indo direto para a fila, sem saudação antes: avisa', reservaDo('encaminha', cfg, 'Guilherme', fora, '', false).includes('amanhã às 8h'), true);
igual('a IA sabe que não pode repetir', promptMensagem(cfg, 'encaminha', { ...ctxFora, jaAvisouFora: true }).includes('não repita esse aviso'), true);
igual('o assistente também não repete', regrasDoAssistente(cfg, { ...ctxFora, jaAvisouFora: true }).includes('não repita o horário'), true);
igual('Minhas aulas sem aula marcada, fora do horário', semAulaMarcada('Guilherme Correa', fora),
  'Guilherme, não encontrei aula marcada na agenda para este número. Me conta aqui o que tu precisa sobre as aulas, que a equipe te responde amanhã às 8h.');
igual('Minhas aulas sem aula marcada, no horário', semAulaMarcada('Guilherme', situacaoDoHorario(cfg, AGORA)),
  'Guilherme, não encontrei aula marcada na agenda para este número. Me conta aqui o que tu precisa sobre as aulas, que a recepção já te responde.');

/* aviso numa conversa que já está com a equipe: um por fechamento */
igual('no horário não avisa', avisaForaDoHorario({}, cfg, AGORA), false);
igual('fora do horário avisa', avisaForaDoHorario({}, cfg, NOITE), true);
igual('já avisou depois que fechou: não repete', avisaForaDoHorario({ avisoForaEm: '2026-11-18T21:50:00-03:00' }, cfg, NOITE), false);
igual('o aviso de ontem não conta hoje', avisaForaDoHorario({ avisoForaEm: '2026-11-17T22:00:00-03:00' }, cfg, NOITE), true);
igual('alguém da equipe falou depois de fechar: não avisa', avisaForaDoHorario({ ultimaDaEquipeEm: '2026-11-18T21:45:00-03:00' }, cfg, NOITE), false);
igual('a equipe falou antes de fechar: avisa', avisaForaDoHorario({ ultimaDaEquipeEm: '2026-11-18T21:00:00-03:00' }, cfg, NOITE), true);

/* conversa parada recomeça pelo menu */
igual('parada há 13 h, com gente: recomeça', recomecaAtendimento({ estado: 'aberta', etapa: 'gente', ultimaEm: antes(13 * 60) }, cfg, AGORA), true);
igual('conversa antiga sem etapa: recomeça', recomecaAtendimento({ estado: 'aberta', ultimaEm: antes(20 * 60) }, cfg, AGORA), true);
igual('parada há 2 h: segue com gente', recomecaAtendimento({ estado: 'aberta', etapa: 'gente', ultimaEm: antes(120) }, cfg, AGORA), false);
igual('contato esperando a gente: não recomeça', recomecaAtendimento({ estado: 'aguardando', etapa: 'gente', ultimaEm: antes(48 * 60) }, cfg, AGORA), false);
igual('no meio do assistente: não recomeça', recomecaAtendimento({ estado: 'ia', etapa: 'assistente', ultimaEm: antes(48 * 60) }, cfg, AGORA), false);
igual('a última fala foi um modelo da equipe: a resposta do dia seguinte vai para quem chamou', recomecaAtendimento({ estado: 'aberta', etapa: 'gente', ultimaEm: antes(20 * 60), modeloEm: antes(20 * 60) }, cfg, AGORA), false);
igual('modelo antigo, com conversa depois: recomeça', recomecaAtendimento({ estado: 'aberta', etapa: 'gente', ultimaEm: antes(13 * 60), modeloEm: antes(30 * 60) }, cfg, AGORA), true);
igual('com 0 horas, nunca recomeça', recomecaAtendimento({ estado: 'aberta', etapa: 'gente', ultimaEm: antes(48 * 60) }, leAutomatico({ recomecaHoras: 0 }), AGORA), false);

/* ---------- assunto resolvido: "posso te ajudar em mais alguma coisa?" ---------- */
igual('botão Não', respostaDoAlgoMais({ id: 'mais-nao' }, 'Não, era só isso'), 'nao');
igual('botão Sim', respostaDoAlgoMais({ id: 'mais-sim' }, 'Sim, outra coisa'), 'sim');
igual('botão antigo Ajudou vale como não', respostaDoAlgoMais({ id: 'ajudou' }, 'Ajudou, valeu!'), 'nao');
igual('botão Falar com uma pessoa', respostaDoAlgoMais({ id: 'pessoa' }, 'Falar com uma pessoa'), 'pessoa');
igual('escreveu não', respostaDoAlgoMais({}, 'Não, obrigado!'), 'nao');
igual('escreveu só isso mesmo', respostaDoAlgoMais({}, 'só isso mesmo'), 'nao');
igual('escreveu era só isso', respostaDoAlgoMais({}, 'era só isso'), 'nao');
igual('escreveu valeu', respostaDoAlgoMais({}, 'valeu!!'), 'nao');
igual('escreveu sim', respostaDoAlgoMais({}, 'sim'), 'sim');
igual('escreveu tenho outra dúvida', respostaDoAlgoMais({}, 'tenho outra dúvida'), 'sim');
igual('"não consigo pagar" não é não: é assunto novo', respostaDoAlgoMais({}, 'não consigo pagar esse mês'), 'outra');
igual('pergunta nova é assunto novo', respostaDoAlgoMais({}, 'e o material, quando chega?'), 'outra');

/* ---------- o assunto, para dizer do que se tratou ---------- */
const lin = (...t: string[]) => t.map((texto, i) => ({ de: (i % 2 ? 'escola' : 'aluno') as 'aluno' | 'escola', texto }));
igual('boletos', sobreOQue(lin('quero ver sobre meus boletos')), ' sobre o boleto');
igual('o assunto mais recente do contato', sobreOQue(lin('quero ver meus boletos', 'claro!', 'e tem reposição sábado?')), ' sobre a reposição');
igual('o que a escola escreveu não conta', sobreOQue([{ de: 'escola', texto: 'teu boleto está aqui' }]), '');
igual('sem assunto claro, nada', sobreOQue(lin('oi', 'oi!', 'tudo bem?')), '');
igual('encerramento por silêncio, com o assunto', reservaDo('encerramento', cfg, 'Guilherme Correa', undefined, ' sobre o boleto'),
  'Guilherme, como não tive retorno, vou encerrar por aqui o atendimento sobre o boleto. Quando quiser retomar, é só mandar uma mensagem 😊');
igual('encerrar na mão, com o assunto', reservaDo('fechamento', cfg, 'Guilherme', undefined, ' sobre o boleto'),
  'Guilherme, vou encerrar por aqui o atendimento sobre o boleto. Se precisar de mais alguma coisa, é só mandar uma mensagem 😊');
igual('encerrar na mão, sem assunto', reservaDo('fechamento', cfg, 'Guilherme'),
  'Guilherme, vou encerrar por aqui o atendimento. Se precisar de mais alguma coisa, é só mandar uma mensagem 😊');
igual('sem nome, sem "tudo bem" no lugar', reservaDo('fechamento', cfg, ''), 'Vou encerrar por aqui o atendimento. Se precisar de mais alguma coisa, é só mandar uma mensagem 😊');
igual('sem nome no meio da frase', comNome('Oi, {primeiro_nome}! Tudo bem?', ''), 'Oi! Tudo bem?');
igual('a pergunta de algo mais', reservaDo('mais', cfg, 'Guilherme'), 'Que bom que deu certo, Guilherme! Posso te ajudar em mais alguma coisa?');
igual('quem agradeceu recebe a pergunta, não "imagina"', reservaDo('despedida', cfg, 'Guilherme'), 'Que bom que deu certo, Guilherme! Posso te ajudar em mais alguma coisa?');
const ctxBoleto = { nome: 'Guilherme', ehAluno: true, linhas: lin('quero ver sobre meus boletos', 'te mando já') };
igual('a IA, ao encerrar na mão, diz do que se tratou', promptMensagem(cfg, 'fechamento', ctxBoleto).includes('dizendo em poucas palavras do que se tratou'), true);
igual('a IA, ao resolver, pergunta se precisa de algo mais com os botões', promptMensagem(cfg, 'despedida', ctxBoleto).includes('"Não, era só isso" e "Sim, outra coisa"'), true);
igual('no menu, o follow-up sabe que os botões vão de novo', promptMensagem(cfg, 'followup', { ...ctxBoleto, etapa: 'menu' }).includes('os mesmos botões vão de novo'), true);
igual('Recepção: a IA não fala em encerrar', promptMensagem(cfg, 'followup', { ...ctxBoleto, setor: 'recepcao', etapa: 'gente' }).includes('não diga que vai encerrar'), true);
igual('Financeiro: a IA avisa quando encerra', promptMensagem(cfg, 'followup', { ...ctxBoleto, setor: 'financeiro', etapa: 'gente' }).includes('Se o contato não responder em 30 minutos, o atendimento vai ser encerrado'), true);
igual('o encerramento diz o tempo certo', promptMensagem(cfg, 'encerramento', { ...ctxBoleto, setor: 'financeiro', etapa: 'gente' }).includes('Passaram 1 hora sem resposta'), true);

/* textos antigos que ninguém editou seguem o padrão novo; o que a escola escreveu fica */
const salvo = leAutomatico({ ligado: true, encReserva: '{primeiro_nome}, vou encerrar o atendimento por aqui. Quando quiser retomar, é só mandar uma mensagem 😊', fu1Reserva: 'Oi, {primeiro_nome}! Tudo certo por aí?' });
igual('o encerramento antigo vira o novo', salvo.encReserva, AUTOMATICO_PADRAO.encReserva);
igual('o follow-up escrito pela escola fica', salvo.fu1Reserva, 'Oi, {primeiro_nome}! Tudo certo por aí?');
igual('30 minutos e 1 hora por padrão', [leAutomatico(null).followupMin, leAutomatico(null).encerraMin], [30, 60]);
igual('os tempos antigos salvos (15 e 30 min) não valem mais', [leAutomatico({ fu1Min: 15, encMin: 30 } as never).followupMin, leAutomatico({ fu1Min: 15, encMin: 30 } as never).encerraMin], [30, 60]);
igual('o tempo escolhido em Configurações fica', [leAutomatico({ followupMin: 20, encerraMin: 45 }).followupMin, leAutomatico({ followupMin: 20, encerraMin: 45 }).encerraMin], [20, 45]);

/* ---------- aviso ao passar a conversa ---------- */
const PASSA = '{primeiro_nome}, tua conversa foi encaminhada para {setor}. Logo alguém te responde por aqui.';
igual('passou para o Financeiro', textoDaTransferencia(PASSA, 'financeiro', 'Guilherme Correa', situacaoDoHorario(cfg, AGORA)),
  'Guilherme, tua conversa foi encaminhada para o Financeiro. Logo alguém te responde por aqui.');
igual('passou para a Coordenação Kids', textoDaTransferencia(PASSA, 'kids', 'Cláudia'), 'Cláudia, tua conversa foi encaminhada para a Coordenação Kids. Logo alguém te responde por aqui.');
igual('fora do horário diz quando volta', textoDaTransferencia(PASSA, 'coordenacao', 'Jonas', situacaoDoHorario(cfg, NOITE)),
  'Jonas, tua conversa foi encaminhada para a Coordenação. Logo alguém te responde por aqui. A equipe está fora do horário agora e volta amanhã às 8h.');
igual('sem nome', textoDaTransferencia(PASSA, 'recepcao', ''), 'Tua conversa foi encaminhada para a Recepção. Logo alguém te responde por aqui.');

/* ---------- textos ---------- */
igual('reserva com o nome', comNome('Oi, {primeiro_nome}! Tudo bem?', 'Larissa Menegat'), 'Oi, Larissa! Tudo bem?');
const turnos = turnosDoAssistente(cfg, { nome: 'Marina', ehAluno: true, linhas: [
  { de: 'aluno', texto: 'oi' }, { de: 'escola', texto: 'oi, Marina!' }, { de: 'aluno', texto: 'como tranco?' }, { de: 'escola', texto: 'já te digo' },
] });
igual('turnos começam no contato', turnos[0].role, 'user');
igual('turnos terminam no contato', turnos[turnos.length - 1].role, 'user');

/* o financeiro: atende, filtra, qualifica e passa (26/11/2026) */
{
  const c = AUTOMATICO_PADRAO;
  const v = (id: string, entrando: boolean, ia = true) => vezDoAssistente({ cfg: c, id, entrando, iaLigada: ia }).tipo;
  igual('entrou pelo botão do menu: vai a lista, com IA', v('menu-1', true), 'entrada');
  igual('entrou pelo botão do menu: vai a lista, sem IA', v('menu-1', true, false), 'entrada');
  igual('entrou escrevendo uma dúvida do financeiro: a IA atende direto', v('', true), 'ia');
  igual('escreveu depois da lista: a IA atende', v('', false), 'ia');
  igual('sem IA, escreveu depois da lista: o fluxo de botões (passa para gente)', v('', false, false), 'botoes');
  const comResposta = c.faq.findIndex((q) => q.r);
  const semResposta = c.faq.findIndex((q) => !q.r);
  const comInforma = leAutomatico({ ...c, faq: [...c.faq, { t: 'Material do módulo', r: 'Cada módulo tem um material próprio, comprado à parte.' }] });
  const soInforma = comInforma.faq.length - 1;
  igual('tocou numa dúvida com resposta escrita: a resposta', vezDoAssistente({ cfg: comInforma, id: `faq-${soInforma}`, entrando: false, iaLigada: true }), { tipo: 'resposta', pergunta: soInforma, passa: false });
  /* 03/12/2026: a 2ª via e o cancelamento respondem e passam para gente, sem "algo mais?" */
  const via = c.faq.findIndex((q) => q.t === '2ª via do boleto');
  const cancela = c.faq.findIndex((q) => q.t === 'Cancelar o contrato');
  igual('2ª via: responde e passa para gente', vezDoAssistente({ cfg: c, id: `faq-${via}`, entrando: false, iaLigada: false }), { tipo: 'resposta', pergunta: via, passa: true });
  igual('cancelamento: responde e passa para gente', vezDoAssistente({ cfg: c, id: `faq-${cancela}`, entrando: false, iaLigada: true }), { tipo: 'resposta', pergunta: cancela, passa: true });
  igual('a resposta de quem passa não promete chamar alguém depois', /já vou passar|já chamo/i.test(c.faq[via].r + c.faq[cancela].r), false);
  igual('comResposta continua existindo', comResposta >= 0, true);
  igual('dúvida sem resposta escrita: a IA qualifica antes de passar', v(`faq-${semResposta}`, false), 'ia');
  igual('dúvida sem resposta escrita, sem IA: passa para gente', v(`faq-${semResposta}`, false, false), 'botoes');
  igual('pediu uma pessoa: passa na hora', [v('pessoa', false), v('pessoa', true)], ['pessoa', 'pessoa']);
  const e = entradaDoFinanceiro(c, 'Larissa Menegat');
  igual('a entrada chama pelo nome e não promete botão que não vai', e.texto.startsWith('Beleza, Larissa!'), true);
  igual('a lista tem as dúvidas e a pessoa', [e.lista.linhas.length, e.lista.linhas[e.lista.linhas.length - 1].id], [c.faq.length + 1, 'pessoa']);
  igual('títulos da lista cabem no WhatsApp (24)', e.lista.linhas.every((l) => l.titulo.length <= 24), true);
  igual('"Outra dúvida" depois da resposta do financeiro volta à lista dele', respostaDoAlgoMais({ id: BOTOES_DEPOIS_DA_DUVIDA.ids[1] }, 'Outra dúvida'), 'duvida');
  igual('"Sim, outra coisa" do algo mais segue indo ao menu', respostaDoAlgoMais({ id: BOTOES_MAIS.ids[1] }, 'Sim, outra coisa'), 'sim');
  igual('a IA pergunta até o limite e depois passa', [depoisDaIa('perguntar', 0), depoisDaIa('perguntar', 1), depoisDaIa('perguntar', 2), depoisDaIa('passar', 0), depoisDaIa('responder', 5)],
    ['pergunta', 'pergunta', 'passa', 'passa', 'respondeu']);
  const regras = regrasDoAssistente(c, { nome: 'Larissa', ehAluno: true, linhas: [] });
  igual('as regras mandam qualificar e não pedir botão', [regras.includes('primeiro pergunta o que falta'), regras.includes('Não diga para escolher um botão'), regras.includes('"perguntar"')], [true, true, true]);
  igual('prompt antigo salvo sem mexer vira o novo', leAutomatico({ prompt: 'Tu é o assistente do financeiro e dos contratos da Nexus Chapecó. Responde só com o que está nas perguntas e respostas. Se a resposta não estiver lá, não inventa: avisa que vai chamar alguém do time e passa a conversa.' }).prompt, c.prompt);
  igual('prompt que a escola escreveu fica', leAutomatico({ prompt: 'Nosso jeito próprio.' }).prompt, 'Nosso jeito próprio.');
}

/* o aviso no WhatsApp de quem recebe a conversa (26/11/2026: o Financeiro também) */
igual('setores que avisam no WhatsApp', (['recepcao', 'financeiro', 'coordenacao', 'kids'] as const).map(avisaNoWhatsDoSetor), [false, true, true, true]);
igual('o setor dentro do texto aprovado ("para a ...")', (['coordenacao', 'kids', 'financeiro'] as const).map(setorNoAviso), ['Coordenação', 'Coordenação Kids', 'equipe do Financeiro']);
/* o aviso vai para a pessoa do setor, nunca para a administração (26/11/2026) */
const eq = (papel: 'admin' | 'gestor' | 'coordenacao', setores: ('financeiro' | 'coordenacao' | 'kids' | 'recepcao')[], extra: Record<string, unknown> = {}) =>
  ({ ativo: true, papel, setores, avisaNoWhats: true, telefone: '5554996663575', ...extra });
igual('Financeiro avisa o Jaziel, não o administrador com todos os setores',
  [recebeOAviso(eq('coordenacao', ['financeiro']), 'financeiro'), recebeOAviso(eq('admin', ['recepcao', 'financeiro', 'coordenacao', 'kids']), 'financeiro'), recebeOAviso(eq('gestor', ['financeiro']), 'financeiro')],
  [true, false, false]);
igual('cada coordenação só recebe o dela',
  [recebeOAviso(eq('coordenacao', ['coordenacao']), 'coordenacao'), recebeOAviso(eq('coordenacao', ['coordenacao']), 'kids'), recebeOAviso(eq('coordenacao', ['kids']), 'kids')],
  [true, false, true]);
igual('sem o aviso marcado, sem telefone, sem acesso ou na Recepção, ninguém recebe',
  [recebeOAviso(eq('coordenacao', ['kids'], { avisaNoWhats: false }), 'kids'), recebeOAviso(eq('coordenacao', ['kids'], { telefone: '' }), 'kids'),
    recebeOAviso(eq('coordenacao', ['kids'], { ativo: false }), 'kids'), recebeOAviso(eq('coordenacao', ['recepcao']), 'recepcao')],
  [false, false, false, false]);
/* 03/12/2026: o aviso de cada setor é escolha na Equipe, em qualquer papel. A equipe:
   Jaziel, administrador, recebe o do Financeiro; Nadi, da Recepção, o do Suporte;
   Guilherme, administrador, nenhum; Naiuri, da Recepção, nenhum. */
const pessoa = (papel: 'admin' | 'recepcao' | 'coordenacao', setores: ('financeiro' | 'coordenacao' | 'kids' | 'recepcao' | 'suporte')[], avisoDe?: ('financeiro' | 'suporte' | 'kids' | 'coordenacao' | 'recepcao')[]) =>
  ({ ativo: true, papel, setores, avisoDe, avisaNoWhats: true, telefone: '5549999990000' });
const jaziel = pessoa('admin', ['financeiro'], ['financeiro']);
const nadi = pessoa('recepcao', ['recepcao', 'suporte'], ['suporte']);
const guilherme = pessoa('admin', ['recepcao', 'financeiro', 'coordenacao', 'kids']);
const naiuri = pessoa('recepcao', ['recepcao']);
igual('Jaziel, administrador, recebe o do Financeiro e só ele',
  [recebeOAviso(jaziel, 'financeiro'), recebeOAviso(jaziel, 'suporte'), recebeOAviso(jaziel, 'coordenacao')], [true, false, false]);
igual('Nadi, da Recepção, recebe o do Suporte e só ele',
  [recebeOAviso(nadi, 'suporte'), recebeOAviso(nadi, 'financeiro'), recebeOAviso(nadi, 'recepcao')], [true, false, false]);
igual('Guilherme, administrador que nunca escolheu, segue sem aviso (26/11)',
  SETORES_COM_AVISO.map((s) => recebeOAviso(guilherme, s)), [false, false, false, false]);
igual('Naiuri, da Recepção, não recebe aviso', SETORES_COM_AVISO.map((s) => recebeOAviso(naiuri, s)), [false, false, false, false]);
igual('Nadi sem escolher ainda: o Suporte marcado já vale (regra de 26/11)', recebeOAviso(pessoa('recepcao', ['recepcao', 'suporte']), 'suporte'), true);
igual('quem escolheu nenhum setor deixa de receber, mesmo da coordenação',
  recebeOAviso(pessoa('coordenacao', ['coordenacao'], []), 'coordenacao'), false);
igual('Recepção no aviso não vale: é ela que passa', setoresDoAviso({ avisoDe: ['recepcao', 'suporte'] }), ['suporte']);

if (falhas) {
  console.log(`atendimento automático: ${falhas} caso(s) falharam`);
  process.exit(1);
}
console.log('atendimento automático: todos os casos passaram');
