/* Dados ficticios da demonstracao. Nomes inventados, nada de aluno de verdade.
   Serve para mostrar o sistema antes de o Firebase existir, e depois para ensaiar
   telas sem sujar o banco da escola. */
import type {
  Cartao, Conversa, Lista, Mensagem, MensagemAgendada, Perfil, Quadro,
} from '@/lib/dominio/tipos';
import { BIBLIOTECA, situacaoDaBiblioteca, type SituacaoDoModelo } from '@/lib/dominio/modelos';
import { semente } from '@/lib/dominio/agenda-exemplo';
import { textoDosCartoes, type CartaoDeContato } from '@/lib/dominio/cartao-de-contato';
import {
  ID_DO_SABADO, SABADO_PADRAO, destinatariosDoDisparo, proximosSabados, somaDias,
  type Disparo, type EnvioDeSabado, type ListaDeDisparo,
} from '@/lib/dominio/disparos';
import type { Aluno } from '@/lib/dominio/tipos';
import { idDoDireto, retratoDaConversa, type ChatInterno, type MensagemInterna } from '@/lib/dominio/chat-interno';

const base = new Date();
base.setHours(10, 5, 0, 0);
const hm = (h: number, m: number) => {
  const d = new Date(base);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};
const diasAtras = (n: number, h = 16, m = 0) => {
  const d = new Date(base);
  d.setDate(d.getDate() - n);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};
const emDias = (n: number) => {
  const d = new Date(base);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/* a janela de 24 horas fica aberta em quase todas, para dar para digitar na demonstracao */
const janela = () => new Date(base.getTime() + 20 * 3600 * 1000).toISOString();

const AGENDA = semente(new Date());

export const PERFIS: Perfil[] = [
  { id: 'u-gui', nome: 'Guilherme', email: 'guilherme@nexus.demo', papel: 'admin',
    setores: ['recepcao', 'financeiro', 'coordenacao', 'kids', 'suporte'], avisaNoWhats: false, ativo: true, criadoEm: diasAtras(90) },
  { id: 'u-rec', nome: 'Recepção', email: 'recepcao@nexus.demo', papel: 'recepcao',
    setores: ['recepcao'], avisaNoWhats: false, ativo: true, criadoEm: diasAtras(90) },
  { id: 'u-natan', nome: 'Natan', email: 'natan@nexus.demo', papel: 'coordenacao',
    setores: ['coordenacao'], telefone: '5549990000101', avisaNoWhats: true, ativo: true, criadoEm: diasAtras(90) },
  { id: 'u-karina', nome: 'Karina', email: 'karina@nexus.demo', papel: 'coordenacao',
    setores: ['kids'], telefone: '5549990000102', avisaNoWhats: true, ativo: true, criadoEm: diasAtras(90) },
  /* a equipe de 03/12/2026: Nadi e Naiuri na Recepção (a Nadi atende também o Suporte e
     recebe o aviso dele); Jaziel administrador, com o aviso do Financeiro */
  { id: 'u-nadi', nome: 'Nadi', email: 'nadi@nexus.demo', papel: 'recepcao',
    setores: ['recepcao', 'suporte'], avisoDe: ['suporte'], telefone: '5549990000103', avisaNoWhats: true, ativo: true, criadoEm: diasAtras(90) },
  { id: 'u-naiuri', nome: 'Naiuri', email: 'naiuri@nexus.demo', papel: 'recepcao',
    setores: ['recepcao'], avisaNoWhats: false, ativo: true, criadoEm: diasAtras(90) },
  { id: 'u-jaziel', nome: 'Jaziel', email: 'jaziel@nexus.demo', papel: 'admin',
    setores: ['financeiro'], avisoDe: ['financeiro'], telefone: '5549990000104', avisaNoWhats: true, ativo: true, criadoEm: diasAtras(90) },
  ...AGENDA.professores.map((p): Perfil => ({
    ...p, papel: 'professor', setores: [], avisaNoWhats: false, ativo: true, daAula: true, criadoEm: diasAtras(60),
  })),
];

/* ---------- agenda: a mesma semente do botão de dados de teste ---------- */
export const ALUNOS: Aluno[] = AGENDA.alunos;
export const MODULOS = AGENDA.modulos;
export const AULAS_CURRICULO = AGENDA.aulas;
export const RECORRENCIAS = AGENDA.recorrencias;
export const BLOQUEIOS = AGENDA.bloqueios;
export const LOGS_AGENDA = AGENDA.logs;
export const AGENDAMENTOS = AGENDA.agendamentos.map((a) => {
  const { alunosDaAula, ...resto } = a;
  void alunosDaAula; /* a subcoleção vai à parte, em ALUNOS_DAS_AULAS */
  return resto;
});
export const ALUNOS_DAS_AULAS = Object.fromEntries(
  AGENDA.agendamentos.map((a) => [a.id, a.alunosDaAula.map((x) => ({ ...x, id: x.alunoId }))]),
);

export const CONVERSAS: Conversa[] = [
  { id: 'c-giovana', waId: '5549991542207', nome: 'Giovana Lazzari', alunoId: 'a-giovana',
    setor: 'recepcao', estado: 'aberta', agenteAtivo: true, naoLidas: 3, etiquetas: ['Financeiro'],
    ultimaEm: hm(10, 40), ultimaPreviaTexto: '📇 2 contatos: Rafael Lazzari, Bianca Zanella', janelaAte: janela(), criadaEm: diasAtras(40) },
  { id: 'c-renan', waId: '5549997310856', nome: 'Renan Antunes', alunoId: 'a-renan',
    setor: 'recepcao', estado: 'aberta', agenteAtivo: true, naoLidas: 1, etiquetas: ['Marcação'],
    ultimaEm: hm(10, 38), ultimaPreviaTexto: 'Não vou conseguir ir na aula de quinta, dá pra remarcar?',
    janelaAte: janela(), criadaEm: diasAtras(25) },
  { id: 'c-claudia', waId: '5549988453310', nome: 'Cláudia Bortoli', alunoId: 'a-pedro',
    setor: 'kids', estado: 'aguardando', agenteAtivo: false, naoLidas: 0, etiquetas: ['Responsável'],
    ultimaEm: hm(10, 33), ultimaPreviaTexto: 'Karina recebeu o aviso no WhatsApp',
    janelaAte: janela(), aguardandoDesde: hm(10, 33), criadaEm: diasAtras(12),
    analise: { assunto: 'Coordenação', situacao: 'pendente', resumo: 'A mãe do Pedro quer falar com a coordenação sobre as tarefas de casa.', problema: 'A Karina ainda não respondeu a mãe.', nota: 4, avaliacao: 'A recepção respondeu em 1 minuto e passou certo para o Kids.', sentimento: 'neutro', ate: hm(10, 33), em: hm(10, 33) }, },
  { id: 'c-bianca', waId: '5549999207743', nome: 'Bianca Zanella', alunoId: 'a-bianca',
    setor: 'financeiro', estado: 'ia', agenteAtivo: true, naoLidas: 2, etiquetas: ['Financeiro'],
    ultimaEm: hm(10, 24), ultimaPreviaTexto: '🎤 Áudio', janelaAte: janela(), criadaEm: diasAtras(60) },
  { id: 'c-jonas', waId: '5549996671298', nome: 'Jonas Pereira', alunoId: 'a-jonas',
    setor: 'coordenacao', estado: 'aberta', agenteAtivo: false, naoLidas: 3, etiquetas: ['Renovação'],
    ultimaEm: hm(10, 13), ultimaPreviaTexto: '🙏😄', janelaAte: janela(), criadaEm: diasAtras(30),
    analise: { assunto: 'Matrícula', situacao: 'sem_resposta', resumo: 'Quer mudar para a turma da manhã e perguntou se muda a mensalidade.', problema: 'Ficou sem resposta sobre a mensalidade.', nota: 3, avaliacao: 'O Natan ofereceu a vaga, mas a pergunta do valor ficou sem resposta.', sentimento: 'positivo', ate: hm(10, 12), em: hm(10, 12) }, },
  { id: 'c-eduardo', waId: '5549998124410', nome: 'Eduardo Lunardi', alunoId: 'a-eduardo',
    setor: 'recepcao', estado: 'aberta', agenteAtivo: true, naoLidas: 2, etiquetas: ['Cancelamento'],
    ultimaEm: hm(10, 5), ultimaPreviaTexto: 'Quero cancelar meu curso. Mudei de horário no trabalho',
    janelaAte: janela(), criadaEm: diasAtras(18) },
  { id: 'c-larissa', waId: '5549992036615', nome: 'Larissa Menegat', alunoId: 'a-larissa',
    setor: 'recepcao', estado: 'aberta', agenteAtivo: false, naoLidas: 0, etiquetas: ['Reposição'],
    ultimaEm: diasAtras(2, 16, 21), ultimaPreviaTexto: 'Combinado! Te chamo na terça pra confirmar.',
    retorno: { quando: 'hoje às 14h00', nota: 'Confirmar a reposição de sexta' }, criadaEm: diasAtras(70),
    analise: { assunto: 'Reposição', situacao: 'pendente', resumo: 'Faltou no sábado e pediu reposição; vai confirmar a escala.', problema: 'Reposição de sexta ainda sem confirmação.', nota: 5, avaliacao: 'Resposta em 3 minutos, com dia e hora, e retorno marcado.', sentimento: 'positivo', ate: diasAtras(2, 16, 21), em: diasAtras(2, 16, 21) }, },
  { id: 'c-marina', waId: '5549994785021', nome: 'Marina Teles', alunoId: 'a-marina',
    setor: 'financeiro', estado: 'encerrada', agenteAtivo: false, naoLidas: 0, etiquetas: ['Financeiro'],
    ultimaEm: hm(8, 44), ultimaPreviaTexto: 'Combinado! Qualquer coisa é só chamar.',
    encerradaEm: hm(8, 44), encerradaPor: 'cliente', criadaEm: diasAtras(55),
    analise: { assunto: 'Financeiro', situacao: 'resolvida', resumo: 'Pediu a 2ª via e recebeu o boleto na hora.', problema: '', nota: 5, avaliacao: 'Resolvido pelo atendimento automático em 1 minuto.', sentimento: 'positivo', ate: hm(8, 44), em: hm(8, 44) }, },
  { id: 'c-paulo', waId: '5549991180042', nome: 'Paulo Zanin', alunoId: 'a-renan',
    setor: 'suporte', estado: 'encerrada', agenteAtivo: false, naoLidas: 0, etiquetas: ['Suporte'],
    ultimaEm: diasAtras(1, 15, 40), ultimaPreviaTexto: 'Agora foi, obrigado!',
    encerradaEm: diasAtras(1, 15, 41), encerradaPor: 'atendente', criadaEm: diasAtras(1, 14, 50),
    analise: { assunto: 'Suporte', situacao: 'resolvida', resumo: 'Não conseguia entrar no aplicativo; a Nadi trocou a senha.', problema: '', nota: 4, avaliacao: 'Resolveu, mas levou 35 minutos para a primeira resposta.', sentimento: 'positivo', ate: diasAtras(1, 15, 40), em: diasAtras(1, 15, 40) }, },
  { id: 'c-sabrina', waId: '5549993301177', nome: 'Sabrina Dal Pai', alunoId: 'a-bianca',
    setor: 'recepcao', estado: 'encerrada', agenteAtivo: false, naoLidas: 0, etiquetas: ['Reclamação'],
    ultimaEm: diasAtras(3, 19, 10), ultimaPreviaTexto: 'Ok.',
    encerradaEm: diasAtras(3, 19, 30), encerradaPor: 'silencio', criadaEm: diasAtras(3, 17, 30),
    analise: { assunto: 'Reclamação', situacao: 'pendente', resumo: 'Reclamou que a aula de terça começou 20 minutos atrasada.', problema: 'Ninguém explicou o atraso nem ofereceu reposição.', nota: 2, avaliacao: 'Resposta seca e 1h30 depois; não tratou a reclamação.', sentimento: 'negativo', ate: diasAtras(3, 19, 10), em: diasAtras(3, 19, 10) }, },
];

/* a base de alunos da simulação, para a busca da Nova conversa (08/12/2026): os números
   das conversas acima e alguns que ainda não escreveram, todos de mentira */
export const CONTATOS_DA_BASE: { chave: string; nome: string }[] = [
  ...CONVERSAS.map((c) => ({ chave: c.waId, nome: c.nome.toUpperCase() })),
  { chave: '5549991002233', nome: 'AMANDA RECH' },
  { chave: '5549998877001', nome: 'FELIPE GIRARDI / LUCAS GIRARDI - menor' },
  { chave: '5549993344556', nome: 'HELENA BASSO - menor' },
  { chave: '5549996655443', nome: 'VITOR SCHNEIDER' },
].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

let n = 0;
const msg = (c: string, dados: Partial<Mensagem>): Mensagem => ({
  id: `m${++n}`, conversaId: c, direcao: 'entrada', autor: 'cliente', texto: '',
  /* o wamid de mentira deixa reagir na simulação, como numa conversa de verdade */
  waMessageId: `wamid.demo${n}`, criadaEm: hm(10, 0), ...dados,
} as Mensagem);

/* o cartão de contato (08/12/2026): um número novo, que se chama por modelo, e um que já
   tem conversa, que abre */
const CARTOES_DA_GIOVANA: CartaoDeContato[] = [
  { nome: 'Rafael Lazzari', telefones: [{ numero: '+55 49 99876-5432', waId: '5549998765432', tipo: 'CELL' }] },
  { nome: 'Bianca Zanella', telefones: [{ numero: '+55 49 99920-7743', waId: '5549999207743', tipo: 'CELL' }] },
];

export const MENSAGENS: Mensagem[] = [
  msg('c-giovana', { texto: 'Oi, preciso do boleto desse mês', criadaEm: hm(10, 39) }),
  msg('c-giovana', { texto: 'Pode mandar pro meu marido também? E a Bianca, minha colega, queria falar com vocês', criadaEm: hm(10, 40) }),
  msg('c-giovana', { texto: textoDosCartoes(CARTOES_DA_GIOVANA), tipoBruto: 'contacts', contatos: CARTOES_DA_GIOVANA, criadaEm: hm(10, 40) }),

  msg('c-renan', { texto: 'Não vou conseguir ir na aula de quinta, dá pra remarcar?', criadaEm: hm(10, 38) }),

  msg('c-claudia', { texto: 'Oi, sou mãe do Pedro do Kids. Ele tem tido dificuldade com as tarefas de casa, queria conversar com a coordenação', criadaEm: hm(10, 31) }),
  msg('c-claudia', { direcao: 'saida', autor: 'humano', autorNome: 'Recepção', lidoEm: hm(10, 32),
    entregueEm: hm(10, 32), texto: 'Oi, Cláudia! Vou chamar a Karina, que é a coordenadora do Kids. Ela te responde por aqui.', criadaEm: hm(10, 32) }),
  msg('c-claudia', { autor: 'sistema', texto: 'Recepção transferiu para Coordenação Kids', criadaEm: hm(10, 32) }),
  msg('c-claudia', { autor: 'sistema', texto: 'Karina recebeu o aviso no WhatsApp às 10:33. Ainda não abriu o portal.', criadaEm: hm(10, 33) }),

  msg('c-bianca', { texto: 'Bom dia, minha parcela de outubro ficou atrasada, queria ver como faço pra acertar', criadaEm: hm(10, 21) }),
  msg('c-bianca', { autor: 'sistema', texto: 'Recepção transferiu para Financeiro', criadaEm: hm(10, 21) }),
  msg('c-bianca', { direcao: 'saida', autor: 'lumi', lidoEm: hm(10, 22), entregueEm: hm(10, 22),
    texto: 'Oi, Bianca! Aqui é a assistente do financeiro da Nexus. Consultei sua situação:\nOut/2026: R$ 329,00, em atraso desde 20/10\nNov/2026: R$ 329,00, vence 20/11\nComo você prefere resolver?',
    botoes: ['2ª via do boleto', 'Quero parcelar', 'Falar com alguém'], criadaEm: hm(10, 22) }),
  msg('c-bianca', { texto: '', midiaMime: 'image/jpeg', midiaPath: 'demo/comprovante.jpg', criadaEm: hm(10, 24) }),
  msg('c-bianca', { texto: '', midiaMime: 'audio/ogg', midiaPath: 'demo/audio-bianca.ogg', criadaEm: hm(10, 24) }),

  msg('c-jonas', { texto: 'Queria saber se consigo mudar pra turma da manhã no próximo mês', criadaEm: hm(9, 50) }),
  msg('c-jonas', { direcao: 'saida', autor: 'humano', autorNome: 'Recepção', lidoEm: hm(9, 51), entregueEm: hm(9, 51),
    texto: 'Oi, Jonas! Vou passar pro Natan, nosso coordenador, ver as turmas da manhã no seu nível.', criadaEm: hm(9, 51) }),
  msg('c-jonas', { autor: 'sistema', texto: 'Recepção transferiu para Coordenação', criadaEm: hm(9, 51) }),
  msg('c-jonas', { direcao: 'saida', autor: 'humano', autorNome: 'Natan', lidoEm: hm(10, 5), entregueEm: hm(10, 5),
    texto: 'Oi, Jonas, aqui é o Natan. Tenho vaga no B1 de terça e quinta às 8h00 a partir de 01/12. Quer que eu já reserve?', criadaEm: hm(10, 5),
    reacoes: { contato: { emoji: '👍', em: hm(10, 11) } } }),
  msg('c-jonas', { texto: 'Quero sim! Muda algo na mensalidade?', criadaEm: hm(10, 12) }),
  msg('c-jonas', { texto: '', midiaMime: 'image/webp', midiaPath: 'demo/figurinha-hello.webp', figurinha: true, criadaEm: hm(10, 12) }),
  msg('c-jonas', { texto: '🙏😄', criadaEm: hm(10, 13) }),

  msg('c-eduardo', { texto: 'Bom dia', criadaEm: hm(10, 5) }),
  msg('c-eduardo', { texto: 'Quero cancelar meu curso. Mudei de horário no trabalho e não consigo mais ir à noite', criadaEm: hm(10, 5) }),

  msg('c-larissa', { texto: 'Faltei na aula de sábado, tem como repor?', criadaEm: diasAtras(2, 16, 12) }),
  msg('c-larissa', { direcao: 'saida', autor: 'humano', autorNome: 'Recepção', lidoEm: diasAtras(2, 16, 15),
    entregueEm: diasAtras(2, 16, 15), texto: 'Oi, Larissa! Tem sim. Tenho reposição na sexta, 20/11, às 18h00. Fica bom?', criadaEm: diasAtras(2, 16, 15) }),
  msg('c-larissa', { texto: 'Vou ver minha escala e te aviso', criadaEm: diasAtras(2, 16, 20) }),
  msg('c-larissa', { direcao: 'saida', autor: 'humano', autorNome: 'Recepção', lidoEm: diasAtras(2, 16, 21),
    entregueEm: diasAtras(2, 16, 21), texto: 'Combinado! Te chamo na terça pra confirmar.', criadaEm: diasAtras(2, 16, 21),
    reacoes: { contato: { emoji: '❤️', em: diasAtras(2, 16, 22) } } }),
  msg('c-larissa', { autor: 'sistema', texto: 'Retorno agendado para hoje às 14h00', criadaEm: diasAtras(2, 16, 21) }),

  msg('c-marina', { texto: 'Oi, preciso da segunda via da mensalidade', criadaEm: hm(8, 42) }),
  msg('c-marina', { direcao: 'saida', autor: 'lumi', lidoEm: hm(8, 43), entregueEm: hm(8, 43),
    texto: 'Aqui está a 2ª via da mensalidade de Nov/2026: R$ 369,00, vencimento 20/11.',
    midiaNome: 'boleto-nov-2026.pdf', midiaMime: 'application/pdf', criadaEm: hm(8, 43) }),
  msg('c-marina', { direcao: 'saida', autor: 'lumi', lidoEm: hm(8, 44), entregueEm: hm(8, 44),
    texto: 'Posso te ajudar em algo mais?', botoes: ['Sim, outra coisa', 'Não, obrigado'], criadaEm: hm(8, 43) }),
  msg('c-marina', { texto: 'Não, obrigado', criadaEm: hm(8, 44) }),
  msg('c-marina', { autor: 'sistema', texto: 'Atendimento encerrado', criadaEm: hm(8, 44) }),

  msg('c-paulo', { texto: 'Oi, não consigo entrar no aplicativo, diz senha inválida', criadaEm: diasAtras(1, 14, 50) }),
  msg('c-paulo', { autor: 'sistema', texto: 'Recepção transferiu para Suporte', criadaEm: diasAtras(1, 14, 55) }),
  msg('c-paulo', { direcao: 'saida', autor: 'humano', autorNome: 'Nadi', lidoEm: diasAtras(1, 15, 26), entregueEm: diasAtras(1, 15, 25),
    texto: 'Oi, Paulo! Aqui é a Nadi, do suporte. Troquei tua senha: agora é o teu CPF. Tenta de novo?', criadaEm: diasAtras(1, 15, 25) }),
  msg('c-paulo', { texto: 'Agora foi, obrigado!', criadaEm: diasAtras(1, 15, 40) }),

  msg('c-sabrina', { texto: 'Boa tarde. A aula de terça começou 20 min atrasada de novo, não dá', criadaEm: diasAtras(3, 17, 30) }),
  msg('c-sabrina', { direcao: 'saida', autor: 'humano', autorNome: 'Recepção', lidoEm: diasAtras(3, 19, 2), entregueEm: diasAtras(3, 19, 1),
    texto: 'Vou ver isso.', criadaEm: diasAtras(3, 19, 0) }),
  msg('c-sabrina', { texto: 'Ok.', criadaEm: diasAtras(3, 19, 10) }),
];

/* uma mensagem ja programada, para o bloco do painel aparecer com conteudo */
export const AGENDADAS: MensagemAgendada[] = [
  {
    id: 'ag-renan', conversaId: 'c-renan',
    texto: 'Oi Renan! Lembrando que a sua reposição é amanhã às 19h. Até lá!',
    quando: emDias(1), autorId: 'u-rec', autorNome: 'Recepção',
    estado: 'agendada', criadaEm: hm(10, 45),
  },
];

/* os modelos como se a Meta já tivesse respondido: os de marketing ainda em análise */
export const TEMPLATES: SituacaoDoModelo[] = BIBLIOTECA.map((m) => ({
  ...situacaoDaBiblioteca(m, m.categoria === 'MARKETING' ? 'em_analise' : 'aprovado', hm(9, 0)),
  metaId: `demo-${m.nome}`, pedidoEm: diasAtras(1, 9, 0),
}));

export const QUADROS: Quadro[] = [
  { id: 'q-rec', nome: 'Recepção', ordem: 1000, arquivado: false, criadoEm: diasAtras(30), fundo: 'oceano',
    etiquetas: [
      { nome: 'Matrícula', cor: 'vd' }, { nome: 'Marcação', cor: 'az' }, { nome: 'Reposição', cor: 'lr' }, { nome: 'Financeiro', cor: 'am' },
      { nome: 'Responsável', cor: 'cz' }, { nome: 'Ligar hoje', cor: 'rx' },
    ] },
  { id: 'q-canc', nome: 'Cancelamentos', ordem: 2000, arquivado: false, criadoEm: diasAtras(30) },
  { id: 'q-coo', nome: 'Coordenação', ordem: 3000, arquivado: false, criadoEm: diasAtras(30) },
];

export const LISTAS: Lista[] = [
  { id: 'l-fazer', quadroId: 'q-rec', nome: 'A fazer', ordem: 1000, arquivada: false },
  { id: 'l-andamento', quadroId: 'q-rec', nome: 'Em andamento', ordem: 2000, arquivada: false },
  { id: 'l-aguardando', quadroId: 'q-rec', nome: 'Aguardando o aluno', ordem: 3000, arquivada: false },
  { id: 'l-feito', quadroId: 'q-rec', nome: 'Feito', ordem: 4000, arquivada: false },
  { id: 'l-pediu', quadroId: 'q-canc', nome: 'Pediu cancelamento', ordem: 1000, arquivada: false },
  { id: 'l-conversa', quadroId: 'q-canc', nome: 'Em conversa', ordem: 2000, arquivada: false },
  { id: 'l-ficou', quadroId: 'q-canc', nome: 'Ficou na escola', ordem: 3000, arquivada: false },
  { id: 'l-cancelou', quadroId: 'q-canc', nome: 'Cancelou', ordem: 4000, arquivada: false },
  { id: 'l-demandas', quadroId: 'q-coo', nome: 'Demandas', ordem: 1000, arquivada: false },
  { id: 'l-analise', quadroId: 'q-coo', nome: 'Em análise', ordem: 2000, arquivada: false },
  { id: 'l-resolvido', quadroId: 'q-coo', nome: 'Resolvido', ordem: 3000, arquivada: false },
];

const cart = (dados: Partial<Cartao> & { id: string; quadroId: string; listaId: string; titulo: string }): Cartao => ({
  ordem: 1000, descricao: '', etiquetas: [], membros: [], prazoConcluido: false,
  checklist: [], comentarios: [], atividade: [], anexos: [], arquivado: false,
  criadoEm: diasAtras(3), atualizadoEm: diasAtras(1), ...dados,
});

export const CARTOES: Cartao[] = [
  cart({ id: 'k1', quadroId: 'q-rec', listaId: 'l-fazer', ordem: 1000,
    titulo: 'Confirmar a reposição de sexta com a Larissa', conversaId: 'c-larissa',
    etiquetas: ['Reposição', 'Ligar hoje'], membros: ['u-rec'], prazo: `${emDias(0)}T18:00`, urgencia: 'urgente',
    checklist: [
      { id: 'i1', texto: 'Ver vaga na turma de sexta às 18h00', feito: true },
      { id: 'i2', texto: 'Confirmar com a aluna', feito: false },
    ] }),
  cart({ id: 'k2', quadroId: 'q-rec', listaId: 'l-fazer', ordem: 2000,
    titulo: 'Enviar os horários de janeiro para as turmas do A2', membros: ['u-rec'], prazo: `${emDias(4)}T10:00`, urgencia: 'media', capaCor: 'az',
    descricao: 'Mandar por modelo aprovado para quem não fala com a gente há mais de 24 horas.' }),
  cart({ id: 'k3', quadroId: 'q-rec', listaId: 'l-fazer', ordem: 3000,
    titulo: 'Atualizar o telefone do responsável do Pedro', conversaId: 'c-claudia', etiquetas: ['Responsável'] }),
  cart({ id: 'k4', quadroId: 'q-rec', listaId: 'l-andamento', ordem: 1000,
    titulo: 'Remarcar a aula de quinta do Renan', conversaId: 'c-renan', membros: ['u-rec'], prazo: `${emDias(-1)}T16:30`, urgencia: 'alta',
    etiquetas: ['Marcação'] }),
  cart({ id: 'k5', quadroId: 'q-rec', listaId: 'l-andamento', ordem: 2000,
    titulo: 'Lista de presença da semana', membros: ['u-rec'], prazo: emDias(-3), urgencia: 'baixa',
    checklist: [
      { id: 'i3', texto: 'Starter', feito: true }, { id: 'i4', texto: 'A1', feito: true },
      { id: 'i5', texto: 'A2', feito: false }, { id: 'i6', texto: 'B1', feito: false },
      { id: 'i7', texto: 'Kids', feito: false },
    ] }),
  cart({ id: 'k6', quadroId: 'q-rec', listaId: 'l-aguardando', ordem: 1000,
    titulo: 'Documentos do Jonas para a turma da manhã', conversaId: 'c-jonas',
    membros: ['u-natan', 'u-rec'], prazo: emDias(7),
    comentarios: [{ id: 'cm1', autorId: 'u-natan', autorNome: 'Natan',
      texto: 'Vaga reservada no B1 das 8h00. Falta só ele confirmar.', criadoEm: hm(10, 6) }] }),
  cart({ id: 'k7', quadroId: 'q-rec', listaId: 'l-feito', ordem: 1000,
    titulo: 'Lembretes das aulas de segunda', membros: ['u-rec'], prazo: emDias(-1), prazoConcluido: true }),
  /* arquivados: não aparecem no quadro, só na busca */
  cart({ id: 'k15', quadroId: 'q-rec', listaId: 'l-feito', ordem: 2000, arquivado: true,
    titulo: 'Boleto de outubro da Bianca', etiquetas: ['Financeiro'], membros: ['u-rec'], prazo: emDias(-20), prazoConcluido: true,
    descricao: 'Segunda via mandada pela conversa. Pago em 22/10.' }),
  cart({ id: 'k16', quadroId: 'q-rec', listaId: 'l-feito', ordem: 3000, arquivado: true,
    titulo: 'Matrícula da Sabrina: documentos conferidos', etiquetas: ['Matrícula'], membros: ['u-rec'] }),

  cart({ id: 'k8', quadroId: 'q-canc', listaId: 'l-pediu', ordem: 1000,
    titulo: 'Eduardo Lunardi: mudou de horário no trabalho', conversaId: 'c-eduardo',
    etiquetas: ['Cancelamento'], membros: ['u-gui'], prazo: emDias(1),
    descricao: 'Conferir o que o contrato prevê antes de responder. Ver se a turma de sábado resolve.' }),
  cart({ id: 'k9', quadroId: 'q-canc', listaId: 'l-conversa', ordem: 1000,
    titulo: 'Tatiane Vargas: quer trancar por dois meses', etiquetas: ['Cancelamento'],
    membros: ['u-gui'], prazo: emDias(2),
    checklist: [
      { id: 'i8', texto: 'Ver as datas com a coordenação', feito: true },
      { id: 'i9', texto: 'Mandar a proposta de trancamento', feito: false },
    ] }),
  cart({ id: 'k10', quadroId: 'q-canc', listaId: 'l-ficou', ordem: 1000,
    titulo: 'Marcos Pilatti: trocou para a turma de sábado', etiquetas: ['Cancelamento'],
    membros: ['u-natan'], prazo: emDias(-5), prazoConcluido: true }),
  cart({ id: 'k11', quadroId: 'q-canc', listaId: 'l-cancelou', ordem: 1000,
    titulo: 'Aline Rossetto: contrato encerrado em 10/11', etiquetas: ['Cancelamento'], membros: ['u-gui'] }),

  cart({ id: 'k12', quadroId: 'q-coo', listaId: 'l-demandas', ordem: 1000,
    titulo: 'Cláudia Bortoli: dificuldade do Pedro com as tarefas', conversaId: 'c-claudia',
    etiquetas: ['Responsável'], membros: ['u-karina'] }),
  cart({ id: 'k13', quadroId: 'q-coo', listaId: 'l-analise', ordem: 1000,
    titulo: 'Jonas Pereira: troca para a turma da manhã', conversaId: 'c-jonas',
    membros: ['u-natan'], prazo: emDias(14) }),
  cart({ id: 'k14', quadroId: 'q-coo', listaId: 'l-resolvido', ordem: 1000,
    titulo: 'Plano de reforço do Kids 2', membros: ['u-karina'], prazo: emDias(-4), prazoConcluido: true,
    checklist: [
      { id: 'i10', texto: 'Atividades extras', feito: true },
      { id: 'i11', texto: 'Conversa com os responsáveis', feito: true },
    ] }),
];

/* Disparos (03/12/2026): as duas listas da conversation e o material da semana passada */
/* as listas da demonstração: contatos inventados, com números que não existem */
const ctt = (nome: string, n: number, responsavel?: string) =>
  ({ nome, telefone: n ? `55499000${String(n).padStart(5, '0')}` : '', ...(responsavel ? { responsavel } : {}) });
export const LISTAS_DISPARO: ListaDeDisparo[] = [
  { id: 'ld-a2', nome: 'Conversation A2', criadaPor: 'Recepção', criadaEm: diasAtras(9), atualizadaEm: diasAtras(2), atualizadaPor: 'Recepção',
    contatos: [ctt('Giovana Lazzari', 101), ctt('Rafael Tonello', 102), ctt('Bianca Fontana', 103), ctt('Diego Marcon', 104),
      ctt('Larissa Pagliosa', 105), ctt('Mateus Cerutti', 0), ctt('Pedro Bortoli', 107, 'Cláudia Bortoli')] },
  { id: 'ld-b1', nome: 'Conversation B1', criadaPor: 'Recepção', criadaEm: diasAtras(9), atualizadaEm: diasAtras(2), atualizadaPor: 'Recepção',
    contatos: [ctt('Camila Rossetto', 201), ctt('Eduardo Pasqualotto', 202), ctt('Júlia Bonamigo', 203), ctt('Vinícius Lorenzon', 204), ctt('Natália Sperotto', 205)] },
];
const doMaterial = destinatariosDoDisparo(LISTAS_DISPARO);
/* os dois últimos sábados: um que saiu inteiro e um com dois números que não foram */
const sabadoPassado = somaDias(proximosSabados(base, 1)[0], -7);
const sabadoRetrasado = somaDias(sabadoPassado, -7);
const sabadoAs = (dia: string, h: number, m = 0) => new Date(`${dia}T${String(h + 3).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`).toISOString();
export const DISPAROS: Disparo[] = [
  {
    id: 'dp-sabado-1', assunto: 'conversation', modelo: 'material_semana', sabado: sabadoPassado,
    listas: LISTAS_DISPARO.map((l) => ({ id: l.id, nome: l.nome })),
    arquivo: { caminho: '', nome: 'Conversation semana 48.pdf', tamanho: 412_000 },
    envios: doMaterial.destinatarios.map((d, i) => (i === 2 || i === 8
      ? { ...d, estado: 'falhou' as const, erro: 'Esse número não tem WhatsApp.', em: sabadoAs(sabadoPassado, 9, 3) }
      : { ...d, estado: 'enviado' as const, em: sabadoAs(sabadoPassado, 9, 3) })),
    fora: doMaterial.fora, estado: 'concluido', criadoPor: { uid: 'sabado', nome: 'Envio de sábado' },
    criadoEm: sabadoAs(sabadoPassado, 9, 2), terminadoEm: sabadoAs(sabadoPassado, 9, 4), simulacao: true,
  },
  {
    id: 'dp-sabado-2', assunto: 'conversation', modelo: 'material_semana', sabado: sabadoRetrasado,
    listas: LISTAS_DISPARO.map((l) => ({ id: l.id, nome: l.nome })),
    arquivo: { caminho: '', nome: 'Conversation semana 47.pdf', tamanho: 388_000 },
    envios: doMaterial.destinatarios.map((d) => ({ ...d, estado: 'enviado' as const, em: sabadoAs(sabadoRetrasado, 9, 3) })),
    fora: doMaterial.fora, estado: 'concluido', criadoPor: { uid: 'sabado', nome: 'Envio de sábado' },
    criadoEm: sabadoAs(sabadoRetrasado, 9, 2), terminadoEm: sabadoAs(sabadoRetrasado, 9, 4), simulacao: true,
  },
];
const [esteSabado] = proximosSabados(base, 1);
export const SABADO_DEMO: EnvioDeSabado & { id: string } = {
  ...SABADO_PADRAO, id: ID_DO_SABADO, ligado: true, listaIds: ['ld-a2', 'ld-b1'],
  atualizadoPor: 'Recepção', atualizadoEm: diasAtras(9),
  semanas: {
    [sabadoRetrasado]: { estado: 'enviado', disparoId: 'dp-sabado-2' },
    [sabadoPassado]: { estado: 'enviado', disparoId: 'dp-sabado-1' },
    [esteSabado]: { pdf: { caminho: '', nome: 'Conversation semana 49.pdf', tamanho: 401_000, por: 'Recepção', em: diasAtras(1) } },
  },
};

/* figurinhas da escola na demonstração (desenhos nossos, em public/demo) */
export const FIGURINHAS_DEMO = {
  id: 'figurinhas',
  itens: ['good-job', 'study-time', 'see-you'].map((n, i) => ({
    id: `demo-${n}`, caminho: `demo/figurinha-${n}.webp`, salvaPor: 'Recepção', salvaEm: diasAtras(3 + i),
  })),
};

/* o chat interno da simulação (09/12/2026): o Geral, o canal do Financeiro com a conversa
   da Bianca mandada pela Nadi, um direto do Natan com um contato para o Guilherme e o
   grupo Comprovantes */
const DIRETO_DO_NATAN = idDoDireto('u-gui', 'u-natan');
/* o grupo dos comprovantes: a Nadi manda a foto do Pix e o Jaziel baixa */
const GRUPO_COMPROVANTES = 'grupo-demoComprovantes';
const TAMANHO_DO_COMPROVANTE = 30108;
const bianca = CONVERSAS.find((c) => c.id === 'c-bianca') as Conversa;
const interna = (id: string, autorId: string, autorNome: string, criadaEm: string, extra: Partial<MensagemInterna>): MensagemInterna =>
  ({ id, autorId, autorNome, texto: '', criadaEm, ...extra });
export const MENSAGENS_INTERNAS: Record<string, MensagemInterna[]> = {
  geral: [
    interna('ci-1', 'u-nadi', 'Nadi', hm(8, 2), { texto: 'Bom dia, pessoal! Hoje a recepção fecha às 20h por causa da reunião de equipe.' }),
    interna('ci-2', 'u-natan', 'Natan', hm(8, 10), { texto: 'Combinado. Eu fico de olho nas mensagens da coordenação até as 21h30.' }),
    interna('ci-3', 'u-karina', 'Karina', hm(8, 12), { texto: '👍' }),
  ],
  'setor-financeiro': [
    interna('ci-4', 'u-nadi', 'Nadi', hm(10, 26), {
      texto: 'Jaziel, a Bianca reclamou do atraso da aula de terça e pediu desconto na mensalidade. Segue a conversa dela:',
      conversa: retratoDaConversa(bianca),
    }),
    interna('ci-5', 'u-jaziel', 'Jaziel', hm(10, 31), { texto: 'Vi aqui. Ligo para ela depois do almoço e te aviso.' }),
  ],
  [DIRETO_DO_NATAN]: [
    interna('ci-6', 'u-natan', 'Natan', hm(9, 50), {
      texto: 'Guilherme, esse é o pai da Giovana. Ele quer conversar sobre passar ela para a turma da noite.',
      contato: { nome: 'Rafael Lazzari', numero: '5549998765432' },
    }),
  ],  [GRUPO_COMPROVANTES]: [
    interna('ci-7', 'u-nadi', 'Nadi', hm(9, 0), { texto: 'Nadi criou o grupo "Comprovantes"', sistema: true }),
    interna('ci-8', 'u-nadi', 'Nadi', hm(11, 4), {
      texto: 'Comprovante do Pix da Bianca, mensalidade de dezembro.',
      arquivo: { caminho: 'demo/comprovante.jpg', nome: 'comprovante.jpg', mime: 'image/jpeg', tamanho: TAMANHO_DO_COMPROVANTE },
    }),
    interna('ci-9', 'u-jaziel', 'Jaziel', hm(11, 9), { texto: 'Baixado. Obrigado, Nadi!' }),
  ],
};
const ultimaDe = (id: string) => (MENSAGENS_INTERNAS[id] || []).slice(-1)[0];
export const CHATS_INTERNOS: ChatInterno[] = [
  { id: 'geral', tipo: 'geral', publico: true, participantes: ['u-nadi', 'u-natan', 'u-karina'], naoLidas: {} },
  { id: 'setor-financeiro', tipo: 'setor', setor: 'financeiro', publico: true, participantes: ['u-nadi', 'u-jaziel'], naoLidas: { 'u-gui': 2 } },
  { id: DIRETO_DO_NATAN, tipo: 'direto', publico: false, membros: ['u-gui', 'u-natan'], participantes: ['u-natan'], naoLidas: { 'u-gui': 1 } },
  {
    id: GRUPO_COMPROVANTES, tipo: 'grupo', publico: false, nome: 'Comprovantes', membros: ['u-nadi', 'u-jaziel', 'u-gui'], donoId: 'u-nadi',
    participantes: ['u-nadi', 'u-jaziel'], naoLidas: { 'u-gui': 2 },
  },
].map((c) => {
  const m = ultimaDe(c.id);
  return {
    ...c, ultimaId: m.id, ultimaEm: m.criadaEm, ultimaDe: m.autorId, ultimaDeNome: m.autorNome,
    ultimaPrevia: m.texto || (m.contato ? `📇 Contato: ${m.contato.nome}` : ''), ultimaSistema: Boolean(m.sistema),
  } as ChatInterno;
});
