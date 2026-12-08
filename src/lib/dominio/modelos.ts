/* Os modelos de mensagem da escola (os "templates" da Meta).
   Modelo aprovado é o único jeito de falar com quem não escreve há mais de 24 horas,
   e o jeito certo de mandar aviso com botão (confirmar aula, pedir a 2ª via).

   A biblioteca abaixo é a fonte: o servidor manda à Meta o que ainda não existe lá
   (src/lib/whatsapp/modelos.ts) e anota a situação de cada um em `templates`. A tela
   da conversa só oferece o que a Meta aprovou.

   Regras da Meta que a biblioteca respeita, conferidas em `problemasDoModelo`:
   nome em minúsculas com _, corpo até 1024 letras, variáveis {{1}}, {{2}}... em ordem,
   nunca no começo nem no fim do texto e nunca grudadas uma na outra, botão de resposta
   até 25 letras. Utilidade é aviso de algo que o aluno já tem (aula, prova, parcela);
   marketing é convite e felicitação, e custa mais.
   Prova: node --experimental-strip-types testes/modelos.ts */

import { semGrito } from './formato.ts';

export type CategoriaModelo = 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';

export type GrupoModelo = 'Aulas' | 'Provas' | 'Financeiro' | 'Contrato' | 'Kids' | 'Professores' | 'Contato' | 'Equipe';
export const GRUPOS: GrupoModelo[] = ['Aulas', 'Provas', 'Financeiro', 'Contrato', 'Kids', 'Professores', 'Contato', 'Equipe'];

export interface CampoDoModelo {
  rotulo: string;          // o que a pessoa preenche: "dia da aula"
  exemplo: string;         // o exemplo que vai para a Meta aprovar
  nome?: true;             // já vem com o primeiro nome do contato
}

export interface ModeloDaEscola {
  nome: string;            // o nome na Meta
  titulo: string;          // como aparece na tela
  grupo: GrupoModelo;
  categoria: Exclude<CategoriaModelo, 'AUTHENTICATION'>;
  quando: string;          // para quem e quando usar
  corpo: string;
  campos: CampoDoModelo[]; // um por variável, na ordem
  respostas?: string[];    // botões de resposta rápida
  /* botão de link com o fim dinâmico: url termina em {{1}} */
  link?: { texto: string; url: string; exemplo: string };
  interno?: true;          // vai para a equipe, não para o contato
  /* arquivo no cabeçalho (03/12/2026, os Disparos): o PDF vai junto com o texto. Não
     aparece na escolha da conversa, que não tem onde pôr o arquivo */
  cabecalho?: 'documento';
}

export const IDIOMA = 'pt_BR';
export const ENDERECO = 'https://nexus-chapeco.vercel.app';

const NOME: CampoDoModelo = { rotulo: 'primeiro nome', exemplo: 'Ana', nome: true };
const RESPONSAVEL: CampoDoModelo = { rotulo: 'nome do responsável', exemplo: 'Cláudia', nome: true };
const DIA: CampoDoModelo = { rotulo: 'dia', exemplo: 'quinta-feira, 26/11' };
const HORA: CampoDoModelo = { rotulo: 'horário', exemplo: '18h30' };
const PROFESSOR: CampoDoModelo = { rotulo: 'primeiro nome', exemplo: 'Bruna', nome: true };
const ALUNO_OU_TURMA: CampoDoModelo = { rotulo: 'aluno ou turma', exemplo: 'Ana Souza' };

export const BIBLIOTECA: ModeloDaEscola[] = [
  /* ---------------- aulas ---------------- */
  {
    nome: 'marcacao_aula_semana', titulo: 'Marcação da semana', grupo: 'Aulas', categoria: 'UTILITY',
    quando: 'Quem ainda não marcou a aula da semana.',
    corpo: 'Oi, {{1}}! A grade de aulas da semana que começa em {{2}} já está aberta e a sua aula ainda não foi marcada. Quer escolher o seu horário agora?',
    campos: [NOME, { rotulo: 'início da semana', exemplo: '30/11' }],
    respostas: ['Quero marcar', 'Já marquei'],
  },
  {
    nome: 'marcacao_aula_lembrete', titulo: 'Lembrete de marcação', grupo: 'Aulas', categoria: 'UTILITY',
    quando: 'A semana está passando e o aluno não marcou.',
    corpo: 'Oi, {{1}}! A semana está passando e a sua aula ainda não foi marcada. Responda aqui com o melhor dia e horário para você que a gente encaixa na grade.',
    campos: [NOME],
    respostas: ['Quero marcar'],
  },
  {
    nome: 'confirmacao_aula', titulo: 'Confirmação de aula', grupo: 'Aulas', categoria: 'UTILITY',
    quando: 'Um dia antes da aula, para confirmar presença.',
    corpo: 'Oi, {{1}}! Passando para confirmar a sua aula de {{2}}, às {{3}}. Podemos contar com você?',
    campos: [NOME, DIA, HORA],
    respostas: ['Confirmo', 'Preciso remarcar'],
  },
  {
    nome: 'lembrete_aula_hoje', titulo: 'Lembrete de aula hoje', grupo: 'Aulas', categoria: 'UTILITY',
    quando: 'No dia da aula, algumas horas antes.',
    corpo: 'Oi, {{1}}! Hoje tem aula às {{2}}. Se não puder vir, avise por aqui para a gente liberar o horário para outro aluno.',
    campos: [NOME, HORA],
    respostas: ['Estarei lá', 'Não vou conseguir'],
  },
  {
    nome: 'aula_cancelada', titulo: 'Aula cancelada', grupo: 'Aulas', categoria: 'UTILITY',
    quando: 'A escola precisou cancelar a aula marcada.',
    corpo: 'Oi, {{1}}! A sua aula de {{2}}, às {{3}}, foi cancelada. Pedimos desculpas pelo transtorno. Responda esta mensagem para escolher um novo horário.',
    campos: [NOME, DIA, HORA],
    respostas: ['Escolher horário'],
  },
  {
    nome: 'aula_marcada', titulo: 'Aula marcada', grupo: 'Aulas', categoria: 'UTILITY',
    quando: 'A aula foi marcada na agenda pela conversa e a janela de 24 horas já fechou.',
    corpo: 'Oi, {{1}}! A sua aula ficou marcada para {{2}}, às {{3}}. Se precisar mudar, é só responder por aqui.',
    campos: [NOME, DIA, HORA],
    respostas: ['Combinado', 'Preciso remarcar'],
  },
  {
    nome: 'aula_remarcada', titulo: 'Aula remarcada', grupo: 'Aulas', categoria: 'UTILITY',
    quando: 'A aula mudou de dia ou de horário.',
    corpo: 'Oi, {{1}}! A sua aula foi remarcada para {{2}}, às {{3}}. Se esse horário não for bom para você, é só responder por aqui.',
    campos: [NOME, DIA, HORA],
    respostas: ['Combinado', 'Não posso'],
  },
  {
    nome: 'falta_reposicao', titulo: 'Falta e reposição', grupo: 'Aulas', categoria: 'UTILITY',
    quando: 'O aluno faltou e pode marcar a reposição.',
    corpo: 'Oi, {{1}}! Sentimos a sua falta na aula de {{2}}. Para você não perder o conteúdo, que tal marcar uma reposição? Responda aqui com o melhor horário.',
    campos: [NOME, DIA],
    respostas: ['Quero repor', 'Vejo depois'],
  },
  {
    nome: 'reposicao_marcada', titulo: 'Reposição marcada', grupo: 'Aulas', categoria: 'UTILITY',
    quando: 'A reposição ficou marcada.',
    corpo: 'Oi, {{1}}! A sua reposição está marcada para {{2}}, às {{3}}. Te esperamos na Nexus!',
    campos: [NOME, DIA, HORA],
    respostas: ['Confirmo', 'Preciso remarcar'],
  },
  {
    nome: 'aviso_sem_aula', titulo: 'Dia sem aula', grupo: 'Aulas', categoria: 'UTILITY',
    quando: 'Feriado, recesso ou escola fechada.',
    corpo: 'Oi, {{1}}! Por causa de {{2}}, não teremos aula em {{3}}. As aulas seguem normalmente depois disso. Qualquer dúvida, é só responder por aqui.',
    campos: [NOME, { rotulo: 'motivo', exemplo: 'o feriado de Natal' }, { rotulo: 'dia', exemplo: '25/12' }],
  },
  {
    /* 03/12/2026: o professor manda o link do Zoom para a recepção, que repassa ao aluno,
       às vezes com a janela de 24 horas fechada. É Utilidade: Autenticação na Meta é só
       para código de verificação e não aceita outro texto.
       08/12/2026 (pedido do cliente: "só com o link, não precisa ter horário, não precisa
       ter confirmação de data"): sem dia, sem hora e sem botão. Texto aprovado não se edita,
       então o nome mudou; o antigo, `aula_online_link`, está em FORA_DE_USO. */
    nome: 'link_aula_online', titulo: 'Link da aula online', grupo: 'Aulas', categoria: 'UTILITY',
    quando: 'Mandar o link do Zoom que o professor passou, mesmo com a janela de 24 horas fechada.',
    corpo: 'Oi, {{1}}! Aqui está o link para a sua aula:\n{{2}}\nBoa aula!',
    campos: [NOME, { rotulo: 'link do Zoom', exemplo: 'https://us06web.zoom.us/j/81234567890?pwd=abc123' }],
  },
  {
    /* 03/12/2026: o material de conversation da semana, para os alunos A2 e B1, sai pela
       aba Disparos com o PDF no cabeçalho (dominio/disparos.ts). Sem botão: quem responde
       cai na conversa como qualquer mensagem. */
    nome: 'material_semana', titulo: 'Material da semana (PDF)', grupo: 'Aulas', categoria: 'UTILITY',
    quando: 'Sai pelos Disparos, com o PDF anexado. Não aparece na escolha da conversa.',
    corpo: 'Oi, {{1}}! Segue em anexo o material de {{2}} desta semana. Bons estudos, e qualquer dúvida é só responder por aqui.',
    campos: [NOME, { rotulo: 'do que é o material', exemplo: 'conversation' }],
    cabecalho: 'documento',
  },

  {
    nome: 'lembrete_aula_agenda', titulo: 'Lembrete da agenda', grupo: 'Aulas', categoria: 'UTILITY',
    quando: 'Sai sozinho na véspera da aula marcada na agenda. Os botões mudam a aula na agenda.',
    corpo: 'Oi, {{1}}! Passando para lembrar da sua aula de amanhã, {{2}}, às {{3}} ({{4}}). Podemos contar com você? Toque em um dos botões abaixo.',
    campos: [NOME, DIA, HORA, { rotulo: 'aula', exemplo: 'A2 - L12' }],
    respostas: ['Confirmar', 'Remarcar'],
    interno: true,
  },
  {
    nome: 'lembrete_aula_kids', titulo: 'Lembrete da agenda (Kids)', grupo: 'Kids', categoria: 'UTILITY',
    quando: 'Sai sozinho para o responsável na véspera da aula Kids marcada na agenda.',
    corpo: 'Oi, {{1}}! Passando para lembrar da aula de {{2}} amanhã, {{3}}, às {{4}}. Podemos contar com a presença? Toque em um dos botões abaixo.',
    campos: [RESPONSAVEL, { rotulo: 'nome do aluno', exemplo: 'Pedro' }, DIA, HORA],
    respostas: ['Confirmar', 'Remarcar'],
    interno: true,
  },

  /* ---------------- provas ---------------- */
  {
    nome: 'prova_agendada', titulo: 'Prova marcada', grupo: 'Provas', categoria: 'UTILITY',
    quando: 'A prova de fim de módulo ficou marcada.',
    corpo: 'Oi, {{1}}! A sua prova de fim de módulo está marcada para {{2}}, às {{3}}. Revise as últimas lições e, se tiver alguma dúvida, é só responder por aqui. Boa prova!',
    campos: [NOME, DIA, HORA],
    respostas: ['Confirmo', 'Preciso remarcar'],
  },
  {
    nome: 'prova_pendente', titulo: 'Prova pendente', grupo: 'Provas', categoria: 'UTILITY',
    quando: 'O aluno terminou o módulo e ainda não fez a prova.',
    corpo: 'Oi, {{1}}! A sua prova de fim de módulo do {{2}} ainda está pendente. Responda aqui para combinarmos o melhor dia para fazer.',
    campos: [NOME, { rotulo: 'nível', exemplo: 'A2' }],
    respostas: ['Quero marcar'],
  },
  {
    nome: 'prova_resultado', titulo: 'Resultado da prova', grupo: 'Provas', categoria: 'UTILITY',
    quando: 'A prova foi corrigida.',
    corpo: 'Oi, {{1}}! O resultado da sua prova do {{2}} saiu: a sua nota foi {{3}}. Se quiser conversar sobre a correção, é só responder por aqui.',
    campos: [NOME, { rotulo: 'módulo', exemplo: 'módulo 3 do A2' }, { rotulo: 'nota', exemplo: '8,5' }],
    respostas: ['Ver a correção'],
  },
  {
    nome: 'prova_aprovacao', titulo: 'Passou de nível', grupo: 'Provas', categoria: 'UTILITY',
    quando: 'O aluno passou na prova e sobe de nível.',
    corpo: 'Parabéns, {{1}}! Você passou na prova do {{2}} e segue agora para o {{3}}. Estamos muito felizes com a sua evolução!',
    campos: [NOME, { rotulo: 'nível de agora', exemplo: 'A2' }, { rotulo: 'próximo nível', exemplo: 'B1' }],
  },

  /* ---------------- financeiro ---------------- */
  {
    nome: 'financeiro_vencimento', titulo: 'Lembrete de vencimento', grupo: 'Financeiro', categoria: 'UTILITY',
    quando: 'Alguns dias antes de a parcela vencer.',
    corpo: 'Oi, {{1}}! Passando para lembrar que a parcela de {{2}} vence em {{3}}. Se precisar da segunda via, é só tocar no botão abaixo.',
    campos: [NOME, { rotulo: 'valor', exemplo: 'R$ 389,00' }, { rotulo: 'vencimento', exemplo: '10/12' }],
    respostas: ['Quero a 2ª via', 'Já paguei'],
  },
  {
    nome: 'financeiro_em_aberto', titulo: 'Parcela em aberto', grupo: 'Financeiro', categoria: 'UTILITY',
    quando: 'A parcela venceu e não consta o pagamento.',
    corpo: 'Oi, {{1}}! Consta em aberto a parcela de {{2}}, que venceu em {{3}}. Se já pagou, pode desconsiderar esta mensagem. Se precisar de ajuda, o nosso financeiro está por aqui.',
    campos: [NOME, { rotulo: 'valor', exemplo: 'R$ 389,00' }, { rotulo: 'vencimento', exemplo: '10/11' }],
    respostas: ['Quero a 2ª via', 'Já paguei', 'Falar com o financeiro'],
  },
  {
    nome: 'financeiro_pagamento_recebido', titulo: 'Pagamento recebido', grupo: 'Financeiro', categoria: 'UTILITY',
    quando: 'O pagamento caiu.',
    corpo: 'Oi, {{1}}! Recebemos o pagamento de {{2}}, referente a {{3}}. Muito obrigado pela confiança e bons estudos!',
    campos: [NOME, { rotulo: 'valor', exemplo: 'R$ 389,00' }, { rotulo: 'referente a', exemplo: 'parcela de dezembro' }],
  },
  {
    nome: 'financeiro_conversar', titulo: 'Assunto do financeiro', grupo: 'Financeiro', categoria: 'UTILITY',
    quando: 'O financeiro precisa falar com o aluno sobre um assunto dele.',
    corpo: 'Oi, {{1}}! Aqui é do financeiro da Nexus English Center Chapecó. Precisamos falar com você sobre {{2}}. Pode responder por aqui quando tiver um minutinho?',
    campos: [NOME, { rotulo: 'assunto', exemplo: 'o pagamento do seu contrato' }],
    respostas: ['Pode falar'],
  },

  /* ---------------- contrato ---------------- */
  {
    nome: 'matricula_boas_vindas', titulo: 'Boas-vindas', grupo: 'Contrato', categoria: 'UTILITY',
    quando: 'Logo depois da matrícula.',
    corpo: 'Oi, {{1}}! Boas-vindas à Nexus English Center Chapecó! A sua matrícula no {{2}} está confirmada e a primeira aula é em {{3}}. Salve este número: é por aqui que você fala com a escola.',
    campos: [NOME, { rotulo: 'nível', exemplo: 'A1' }, { rotulo: 'dia da primeira aula', exemplo: '02/12, às 18h30' }],
  },
  {
    nome: 'contrato_terminando', titulo: 'Fim do contrato', grupo: 'Contrato', categoria: 'UTILITY',
    quando: 'O contrato está perto do fim.',
    corpo: 'Oi, {{1}}! O seu contrato com a Nexus termina em {{2}}. Se quiser saber como continuar os estudos no próximo nível, é só responder por aqui.',
    campos: [NOME, { rotulo: 'data do fim', exemplo: '20/12' }],
    respostas: ['Quero saber', 'Agora não'],
  },

  /* ---------------- kids (fala com o responsável) ---------------- */
  {
    nome: 'kids_confirmacao_aula', titulo: 'Kids: confirmação de aula', grupo: 'Kids', categoria: 'UTILITY',
    quando: 'Para o responsável, um dia antes da aula.',
    corpo: 'Oi, {{1}}! Passando para confirmar a aula de {{2}} em {{3}}. Podemos contar com a presença?',
    campos: [RESPONSAVEL, { rotulo: 'nome do aluno', exemplo: 'Pedro' }, { rotulo: 'dia e horário', exemplo: 'quinta-feira, 26/11, às 17h' }],
    respostas: ['Confirmo', 'Preciso remarcar'],
  },
  {
    nome: 'kids_falta', titulo: 'Kids: falta na aula', grupo: 'Kids', categoria: 'UTILITY',
    quando: 'Para o responsável, quando o aluno faltou.',
    corpo: 'Oi, {{1}}! Sentimos falta de {{2}} na aula de {{3}}. Está tudo bem? Responda aqui para combinarmos uma reposição.',
    campos: [RESPONSAVEL, { rotulo: 'nome do aluno', exemplo: 'Pedro' }, { rotulo: 'dia', exemplo: 'ontem' }],
    respostas: ['Quero repor', 'Vejo depois'],
  },
  {
    nome: 'kids_resultado_prova', titulo: 'Kids: resultado da prova', grupo: 'Kids', categoria: 'UTILITY',
    quando: 'Para o responsável, com a nota da prova.',
    corpo: 'Oi, {{1}}! O resultado da prova de {{2}} saiu: a nota foi {{3}}. Se quiser conversar sobre o desempenho, é só responder por aqui.',
    campos: [RESPONSAVEL, { rotulo: 'nome do aluno', exemplo: 'Pedro' }, { rotulo: 'nota', exemplo: '9,0' }],
    respostas: ['Quero conversar'],
  },
  {
    nome: 'kids_recado_coordenacao', titulo: 'Kids: recado da coordenação', grupo: 'Kids', categoria: 'UTILITY',
    quando: 'A Coordenação Kids quer falar com o responsável.',
    corpo: 'Oi, {{1}}! Aqui é da Coordenação Kids da Nexus. Queremos conversar com você sobre {{2}}. Pode responder por aqui quando tiver um minutinho?',
    campos: [RESPONSAVEL, { rotulo: 'assunto', exemplo: 'o desenvolvimento do Pedro' }],
    respostas: ['Pode falar'],
  },

  /* ---------------- professores (03/12/2026: a recepção fala com o professor) ---------------- */
  {
    nome: 'professor_aula_cancelada', titulo: 'Professor: aula cancelada', grupo: 'Professores', categoria: 'UTILITY',
    quando: 'Avisar o professor que uma aula dele foi cancelada.',
    corpo: 'Oi, teacher {{1}}! A aula de {{2}}, às {{3}}, com {{4}}, foi cancelada. Esse horário ficou livre na sua agenda.',
    campos: [PROFESSOR, DIA, HORA, ALUNO_OU_TURMA],
    respostas: ['Ciente', 'Preciso falar'],
  },
  {
    nome: 'professor_aula_reagendada', titulo: 'Professor: aula reagendada', grupo: 'Professores', categoria: 'UTILITY',
    quando: 'Avisar o professor que uma aula dele mudou de dia ou de horário.',
    corpo: 'Oi, teacher {{1}}! A aula com {{2}} que estava marcada para {{3}} foi reagendada para {{4}}. Pode conferir se ficou tudo certo na sua agenda?',
    campos: [
      PROFESSOR, ALUNO_OU_TURMA,
      { rotulo: 'dia e horário de antes', exemplo: 'terça-feira, 18h30' },
      { rotulo: 'dia e horário novo', exemplo: 'quinta-feira, 19h30' },
    ],
    respostas: ['Tudo certo', 'Não consigo'],
  },
  {
    nome: 'professor_aula_nova', titulo: 'Professor: aula nova', grupo: 'Professores', categoria: 'UTILITY',
    quando: 'Avisar o professor que entrou uma aula nova na agenda dele.',
    corpo: 'Oi, teacher {{1}}! Entrou uma aula nova na sua agenda: {{2}}, às {{3}}, com {{4}}. Pode confirmar se está tudo certo?',
    campos: [PROFESSOR, DIA, HORA, ALUNO_OU_TURMA],
    respostas: ['Confirmo', 'Não consigo'],
  },
  {
    nome: 'professor_mudanca_agenda', titulo: 'Professor: mudanças na agenda', grupo: 'Professores', categoria: 'UTILITY',
    quando: 'Chamar o professor para conversar sobre mudanças na agenda dele.',
    corpo: 'Oi, teacher {{1}}! Aqui é da recepção da Nexus. Preciso falar com você sobre umas mudanças na sua agenda. Quando puder, responda por aqui, por favor.',
    campos: [PROFESSOR],
    respostas: ['Pode falar', 'Falo mais tarde'],
  },
  {
    nome: 'professor_pede_link', titulo: 'Professor: pedir o link do Zoom', grupo: 'Professores', categoria: 'UTILITY',
    quando: 'Pedir ao professor o link do Zoom de uma aula online, para repassar ao aluno.',
    corpo: 'Oi, teacher {{1}}! Pode me mandar o link do Zoom da aula de {{2}}, às {{3}}, com {{4}}? Assim a gente já repassa para o aluno.',
    campos: [PROFESSOR, DIA, HORA, ALUNO_OU_TURMA],
  },
  {
    nome: 'professor_recado', titulo: 'Professor: recado', grupo: 'Professores', categoria: 'UTILITY',
    quando: 'Qualquer outro assunto com o professor, com a janela de 24 horas fechada.',
    corpo: 'Oi, teacher {{1}}! Aqui é da recepção da Nexus. Preciso falar com você sobre {{2}}. Quando puder, responda por aqui, por favor.',
    campos: [PROFESSOR, { rotulo: 'assunto', exemplo: 'a sua agenda de dezembro' }],
    respostas: ['Pode falar'],
  },

  /* ---------------- contato ---------------- */
  {
    nome: 'chamada_aluno', titulo: 'Chamar para conversar', grupo: 'Contato', categoria: 'UTILITY',
    quando: 'Para abrir a conversa com quem não escreve há mais de 24 horas.',
    corpo: 'Oi, {{1}}! Aqui é da Nexus English Center Chapecó. A nossa equipe precisa falar com você. Pode responder esta mensagem quando tiver um minutinho?',
    campos: [NOME],
    respostas: ['Pode falar'],
  },
  {
    nome: 'assunto_urgente', titulo: 'Assunto urgente', grupo: 'Contato', categoria: 'UTILITY',
    quando: 'Quando a escola precisa de resposta logo.',
    corpo: 'Oi, {{1}}! Aqui é da Nexus English Center Chapecó. Precisamos falar com você com urgência sobre {{2}}. Por favor, responda esta mensagem assim que puder.',
    campos: [NOME, { rotulo: 'assunto', exemplo: 'a sua aula de amanhã' }],
    respostas: ['Pode falar agora', 'Mais tarde'],
  },
  {
    nome: 'retomada_atendimento', titulo: 'Retomar o atendimento', grupo: 'Contato', categoria: 'UTILITY',
    quando: 'A conversa ficou pela metade e a janela fechou.',
    corpo: 'Oi, {{1}}! A nossa conversa sobre {{2}} ficou pela metade e queremos te ajudar a resolver. Pode responder por aqui quando puder?',
    campos: [NOME, { rotulo: 'assunto', exemplo: 'a marcação da sua aula' }],
    respostas: ['Vamos continuar'],
  },
  {
    nome: 'retomada_contato', titulo: 'Retomar contato', grupo: 'Contato', categoria: 'MARKETING',
    quando: 'Ex-aluno ou interessado que sumiu. Quem conversa depois é o vendedor.',
    corpo: 'Oi, {{1}}! Aqui é da Nexus English Center Chapecó. Faz um tempo que a gente não conversa e queremos saber como está o seu inglês. Temos turmas e horários novos. Quer conhecer?',
    campos: [NOME],
    respostas: ['Quero conhecer', 'Agora não'],
  },
  {
    nome: 'feliz_aniversario', titulo: 'Feliz aniversário', grupo: 'Contato', categoria: 'MARKETING',
    quando: 'No aniversário do aluno.',
    corpo: 'Feliz aniversário, {{1}}! Toda a equipe da Nexus English Center Chapecó deseja um ano incrível para você. Happy birthday! 🎉',
    campos: [NOME],
  },

  /* ---------------- pacote de 08/12/2026: renovação, trancamento, reposição, aulas
     particulares, retomar contato, recesso. Utilidade só informa o que o aluno já tem
     (contrato, aula, trancamento); convite e condição são Marketing, senão a Meta
     reclassifica. Condição de renovação vai sempre escrita pela equipe no campo, nunca
     prometida no texto fixo. ---------------- */
  {
    nome: 'renovacao_conversa', titulo: 'Renovação: conversa de fim de contrato', grupo: 'Contrato', categoria: 'UTILITY',
    quando: 'Uns 30 dias antes do fim do contrato, para marcar uma conversa sobre como foi o curso e como funciona a continuação.',
    corpo: 'Oi, {{1}}! O seu contrato com a Nexus English Center Chapecó termina em {{2}}. Queremos marcar uma conversa rápida com você para falar sobre como foi o curso até aqui e explicar como funciona a continuação. Qual o melhor horário para você?',
    campos: [NOME, { rotulo: 'data do fim', exemplo: '20/12' }],
    respostas: ['Quero conversar', 'Me chame depois', 'Não vou continuar'],
  },
  {
    nome: 'renovacao_ultimos_dias', titulo: 'Renovação: últimos dias', grupo: 'Contrato', categoria: 'UTILITY',
    quando: 'Faltando poucos dias para o fim do contrato, para o aluno não perder o horário.',
    corpo: 'Oi, {{1}}! Faltam {{2}} dias para o fim do seu contrato com a Nexus. Para seguir com as aulas no mesmo horário a partir de {{3}}, a renovação precisa ser feita antes disso. Quer que a gente te explique como funciona?',
    campos: [NOME, { rotulo: 'quantos dias faltam', exemplo: '10' }, { rotulo: 'a partir de', exemplo: '05/01' }],
    respostas: ['Quero renovar', 'Tenho dúvidas', 'Não vou continuar'],
  },
  {
    nome: 'renovacao_proximo_nivel', titulo: 'Renovação: próximo nível', grupo: 'Contrato', categoria: 'MARKETING',
    quando: 'Quem está terminando o nível: comemora o que aprendeu e convida para o próximo.',
    corpo: 'Parabéns, {{1}}! Você está concluindo o {{2}} na Nexus English Center Chapecó, e a sua evolução no inglês aparece em cada aula. O próximo passo é o {{3}}. Quer saber como garantir a sua vaga e o seu horário?',
    campos: [NOME, { rotulo: 'nível que termina', exemplo: 'A2' }, { rotulo: 'próximo nível', exemplo: 'B1' }],
    respostas: ['Quero continuar', 'Tenho dúvidas', 'Agora não'],
  },
  {
    nome: 'renovacao_condicao', titulo: 'Renovação: condição até uma data', grupo: 'Contrato', categoria: 'MARKETING',
    quando: 'Para apresentar a condição de renovação que a escola tiver no momento. Escreva a condição no campo, do jeito que foi combinada.',
    corpo: 'Oi, {{1}}! Para quem renova o contrato com a Nexus até {{2}}, temos esta condição: {{3}}. Assim você continua evoluindo no inglês sem pausa. Quer que a gente te explique os detalhes?',
    campos: [NOME, { rotulo: 'renovando até', exemplo: '20/12' }, { rotulo: 'condição', exemplo: 'a primeira mensalidade do novo contrato com desconto' }],
    respostas: ['Quero saber', 'Agora não'],
  },
  {
    nome: 'renovacao_encerrado', titulo: 'Contrato encerrado: convite para voltar', grupo: 'Contrato', categoria: 'MARKETING',
    quando: 'Quem terminou o contrato e não renovou. Quem conversa depois é o vendedor.',
    corpo: 'Oi, {{1}}! O seu contrato com a Nexus English Center Chapecó terminou em {{2}}, e a gente sente a sua falta por aqui. Se quiser voltar a estudar, você segue do nível em que parou, no horário que for melhor para você. Vamos conversar?',
    campos: [NOME, { rotulo: 'data do fim', exemplo: '30/11' }],
    respostas: ['Quero voltar', 'Agora não'],
  },
  {
    nome: 'kids_renovacao', titulo: 'Kids: fim do contrato', grupo: 'Kids', categoria: 'UTILITY',
    quando: 'Para o responsável, uns 30 dias antes do fim do contrato do aluno Kids.',
    corpo: 'Oi, {{1}}! O contrato de {{2}} com a Nexus termina em {{3}}. Queremos conversar com você sobre a evolução no inglês e explicar como funciona a continuação. Qual o melhor horário para falarmos?',
    campos: [RESPONSAVEL, { rotulo: 'nome do aluno', exemplo: 'Pedro' }, { rotulo: 'data do fim', exemplo: '20/12' }],
    respostas: ['Quero conversar', 'Me chame depois'],
  },
  {
    nome: 'trancamento_pedido', titulo: 'Trancamento: pedido recebido', grupo: 'Contrato', categoria: 'UTILITY',
    quando: 'O aluno pediu para trancar e falta combinar o período e os detalhes.',
    corpo: 'Oi, {{1}}! Recebemos o seu pedido de trancamento do curso. Para concluir, precisamos combinar com você o período e alguns detalhes do contrato. Pode responder por aqui quando tiver um minutinho?',
    campos: [NOME],
    respostas: ['Pode falar'],
  },
  {
    nome: 'trancamento_confirmado', titulo: 'Trancamento confirmado', grupo: 'Contrato', categoria: 'UTILITY',
    quando: 'O trancamento ficou registrado.',
    corpo: 'Oi, {{1}}! O trancamento do seu curso está registrado de {{2}} até {{3}}. Nesse período as suas aulas ficam pausadas. Antes da volta, a gente te chama para marcar os horários.',
    campos: [NOME, { rotulo: 'início', exemplo: '15/12' }, { rotulo: 'fim', exemplo: '15/02' }],
    respostas: ['Entendi'],
  },
  {
    nome: 'trancamento_volta', titulo: 'Trancamento: hora de voltar', grupo: 'Contrato', categoria: 'UTILITY',
    quando: 'O trancamento está terminando e é hora de marcar a volta.',
    corpo: 'Oi, {{1}}! O trancamento do seu curso termina em {{2}}. Vamos combinar os seus horários para a volta às aulas?',
    campos: [NOME, { rotulo: 'fim do trancamento', exemplo: '15/02' }],
    respostas: ['Quero marcar', 'Preciso de mais tempo'],
  },
  {
    nome: 'reposicao_pendente', titulo: 'Reposição pendente', grupo: 'Aulas', categoria: 'UTILITY',
    quando: 'O aluno tem reposição para fazer e ainda não marcou.',
    corpo: 'Oi, {{1}}! Você ainda tem a reposição da aula de {{2}} para fazer. Temos horários livres nesta semana. Quer escolher o seu?',
    campos: [NOME, { rotulo: 'dia da aula perdida', exemplo: '26/11' }],
    respostas: ['Quero repor', 'Vejo depois'],
  },
  {
    nome: 'reposicao_prazo', titulo: 'Reposição: prazo', grupo: 'Aulas', categoria: 'UTILITY',
    quando: 'A reposição tem data limite.',
    corpo: 'Oi, {{1}}! A reposição da aula de {{2}} precisa ser feita até {{3}}. Responda por aqui com o melhor dia e horário para você que a gente encaixa na grade.',
    campos: [NOME, { rotulo: 'dia da aula perdida', exemplo: '26/11' }, { rotulo: 'prazo', exemplo: '12/12' }],
    respostas: ['Quero marcar'],
  },
  {
    nome: 'reposicao_horarios', titulo: 'Reposição: horários livres', grupo: 'Aulas', categoria: 'UTILITY',
    quando: 'Para mandar as opções de horário da reposição.',
    corpo: 'Oi, {{1}}! Estes são os horários livres para a sua reposição: {{2}}. Qual fica melhor para você?',
    campos: [NOME, { rotulo: 'horários', exemplo: 'terça às 18h30, quarta às 10h ou sábado às 9h' }],
    respostas: ['Nenhum serve'],
  },
  {
    nome: 'aula_particular_marcada', titulo: 'Aula particular marcada', grupo: 'Aulas', categoria: 'UTILITY',
    quando: 'A aula particular ficou marcada.',
    corpo: 'Oi, {{1}}! A sua aula particular está marcada para {{2}}, às {{3}}, com {{4}}. Se precisar mudar, é só responder por aqui.',
    campos: [NOME, DIA, HORA, { rotulo: 'professor', exemplo: 'a teacher Bruna' }],
    respostas: ['Confirmo', 'Preciso remarcar'],
  },
  {
    nome: 'aulas_particulares_convite', titulo: 'Aulas particulares: convite', grupo: 'Aulas', categoria: 'MARKETING',
    quando: 'Para apresentar as aulas particulares a aluno ou interessado.',
    corpo: 'Oi, {{1}}! Sabia que a Nexus English Center Chapecó também tem aulas particulares? É uma aula só sua, no seu ritmo, com foco no que você precisa: conversação, viagem, trabalho ou entrevista. Quer saber os horários e os valores?',
    campos: [NOME],
    respostas: ['Quero saber', 'Agora não'],
  },
  {
    nome: 'aulas_particulares_reforco', titulo: 'Aulas particulares: reforço', grupo: 'Aulas', categoria: 'MARKETING',
    quando: 'Quem tem um objetivo com data (viagem, entrevista, prova) e pode querer reforço.',
    corpo: 'Oi, {{1}}! Que tal reforçar o seu inglês para {{2}}? Com aulas particulares na Nexus, você treina o que mais precisa com um professor só para você. Posso te mandar os horários disponíveis?',
    campos: [NOME, { rotulo: 'objetivo', exemplo: 'a sua viagem de janeiro' }],
    respostas: ['Quero os horários', 'Agora não'],
  },
  {
    nome: 'recesso_escola', titulo: 'Recesso da escola', grupo: 'Aulas', categoria: 'UTILITY',
    quando: 'Aviso de recesso (fim de ano, feriado prolongado) para quem estuda na escola.',
    corpo: 'Oi, {{1}}! A Nexus English Center Chapecó fica em recesso de {{2}} a {{3}}, e as aulas voltam em {{4}}. Se precisar de algo nesse período, é só deixar a mensagem por aqui que a gente responde na volta.',
    campos: [NOME, { rotulo: 'início do recesso', exemplo: '20/12' }, { rotulo: 'fim do recesso', exemplo: '11/01' }, { rotulo: 'volta das aulas', exemplo: '12/01' }],
    respostas: ['Entendi'],
  },
  {
    nome: 'volta_as_aulas', titulo: 'Volta às aulas', grupo: 'Aulas', categoria: 'UTILITY',
    quando: 'Depois do recesso, para marcar o horário da primeira semana.',
    corpo: 'Oi, {{1}}! As aulas na Nexus English Center Chapecó voltam em {{2}}. Vamos marcar o seu horário da primeira semana?',
    campos: [NOME, { rotulo: 'data da volta', exemplo: '12/01' }],
    respostas: ['Quero marcar', 'Já marquei'],
  },
  {
    nome: 'contato_equipe_assunto', titulo: 'Contato da equipe sobre um assunto', grupo: 'Contato', categoria: 'UTILITY',
    quando: 'Para alguém da equipe chamar pelo próprio nome sobre um assunto que o contato já tem com a escola.',
    corpo: 'Oi, {{1}}! Aqui é {{2}}, da equipe da Nexus English Center Chapecó. Estou entrando em contato sobre {{3}}. Quando puder, responda por aqui que eu te explico tudo.',
    campos: [NOME, { rotulo: 'seu nome', exemplo: 'Naiuri' }, { rotulo: 'assunto', exemplo: 'a sua matrícula' }],
    respostas: ['Pode falar', 'Mais tarde'],
  },
  {
    nome: 'retorno_interesse', titulo: 'Retomar interesse', grupo: 'Contato', categoria: 'MARKETING',
    quando: 'Quem perguntou sobre o curso e parou de responder. Quem conversa depois é o vendedor.',
    corpo: 'Oi, {{1}}! Aqui é da Nexus English Center Chapecó. Há um tempo você falou com a gente sobre {{2}}. Ainda tem interesse? A gente tira as suas dúvidas por aqui, sem compromisso.',
    campos: [NOME, { rotulo: 'assunto', exemplo: 'as aulas de inglês para adultos' }],
    respostas: ['Tenho interesse', 'Agora não'],
  },
  {
    nome: 'primeiro_contato', titulo: 'Primeiro contato', grupo: 'Contato', categoria: 'MARKETING',
    quando: 'Quem deixou o contato (indicação, evento, site) e ainda não falou com a escola. Quem conversa depois é o vendedor.',
    corpo: 'Oi, {{1}}! Aqui é da Nexus English Center Chapecó, escola de inglês com aulas presenciais e online para adultos e crianças. Recebemos o seu contato e queremos te ajudar a escolher o melhor caminho para o seu inglês. Podemos conversar?',
    campos: [NOME],
    respostas: ['Quero conhecer', 'É para uma criança', 'Agora não'],
  },
  {
    nome: 'indicacao_amigo', titulo: 'Indique um amigo', grupo: 'Contato', categoria: 'MARKETING',
    quando: 'Para aluno ativo indicar alguém que quer aprender inglês.',
    corpo: 'Oi, {{1}}! Que bom ter você estudando na Nexus English Center Chapecó. Tem alguém que também quer aprender inglês? Responda esta mensagem com o nome e o telefone de quem você quer indicar que a gente faz o convite.',
    campos: [NOME],
    respostas: ['Quero indicar', 'Agora não'],
  },

  /* ---------------- equipe ---------------- */
  {
    nome: 'aviso_demanda_coordenacao', titulo: 'Aviso à coordenação', grupo: 'Equipe', categoria: 'UTILITY',
    quando: 'Sai sozinho para o Natan, a Karina ou o Financeiro quando a conversa passa para o setor deles.',
    corpo: 'Oi, {{1}}! Chegou uma conversa para a {{2}} no sistema da Nexus: {{3}}. Responda pelo sistema.',
    campos: [
      { rotulo: 'nome de quem recebe', exemplo: 'Karina' },
      { rotulo: 'setor', exemplo: 'Coordenação Kids' },
      { rotulo: 'contato', exemplo: 'Cláudia Bortoli' },
    ],
    link: { texto: 'Abrir conversa', url: `${ENDERECO}/conversas?conversa={{1}}`, exemplo: `${ENDERECO}/conversas?conversa=AbC123` },
    interno: true,
  },
];

export const modeloDaBiblioteca = (nome: string) => BIBLIOTECA.find((m) => m.nome === nome);

/* Modelos que a escola trocou por outro. Texto aprovado não se edita, então o novo nasce
   com outro nome e o antigo pode continuar aprovado na Meta: ele não aparece mais na
   escolha da conversa nem na lista das Configurações. Apagar na Meta é opcional. */
export const FORA_DE_USO: Record<string, string> = {
  aula_online_link: 'link_aula_online',
};
export const foraDeUso = (nome: string) => Object.prototype.hasOwnProperty.call(FORA_DE_USO, nome);

/* ================= regras da Meta ================= */

const VARIAVEL = /\{\{(\d+)\}\}/g;
const variaveisDe = (texto: string) => [...texto.matchAll(VARIAVEL)].map((m) => Number(m[1]));

/** Quantas variáveis o texto tem ({{1}}, {{2}}...). */
export const quantasVariaveis = (texto: string) => new Set(variaveisDe(texto)).size;

/** O que a Meta recusaria neste modelo. Vazio é modelo bom para mandar. */
export function problemasDoModelo(m: ModeloDaEscola): string[] {
  const p: string[] = [];
  if (!/^[a-z0-9_]{1,512}$/.test(m.nome)) p.push('nome só com letras minúsculas, números e _');
  if (m.corpo.length > 1024) p.push('corpo passa de 1024 letras');
  if (/[–—]/.test(m.corpo)) p.push('corpo com travessão');
  if (/\n{3,}|\t| {4,}/.test(m.corpo)) p.push('corpo com linha em branco a mais, tab ou espaços seguidos');

  const nums = variaveisDe(m.corpo);
  const distintas = [...new Set(nums)];
  if (distintas.some((n, i) => n !== i + 1)) p.push('variáveis fora de ordem ou pulando número');
  if (distintas.length !== m.campos.length) p.push('cada variável precisa de um campo, e só um');
  if (nums.length) {
    const antes = m.corpo.slice(0, m.corpo.indexOf('{{'));
    const depois = m.corpo.slice(m.corpo.lastIndexOf('}}') + 2);
    if (!/\p{L}/u.test(antes)) p.push('corpo começa com variável');
    if (!/\p{L}/u.test(depois)) p.push('corpo termina com variável');
    if (/\}\}\s*\{\{/.test(m.corpo)) p.push('duas variáveis grudadas');
    const palavras = m.corpo.replace(VARIAVEL, ' ').match(/\p{L}+/gu)?.length || 0;
    if (palavras < distintas.length * 3 + 2) p.push('variável demais para o tamanho do texto');
  }
  if (m.campos.some((c) => !c.exemplo.trim() || /[\n\t]/.test(c.exemplo))) p.push('exemplo vazio ou com quebra de linha');

  const r = m.respostas || [];
  if (r.length + (m.link ? 1 : 0) > 10) p.push('botão demais');
  if (r.some((b) => !b.trim() || b.length > 25)) p.push('botão de resposta com mais de 25 letras');
  if (new Set(r).size !== r.length) p.push('dois botões com o mesmo texto');
  if (m.link) {
    if (m.link.texto.length > 25) p.push('botão de link com mais de 25 letras');
    if (!m.link.url.startsWith('https://') || !m.link.url.endsWith('{{1}}')) p.push('link precisa ser https e terminar em {{1}}');
  }
  return p;
}

/** O pedido de criação, do jeito que a Meta lê (POST /{waba}/message_templates). */
export function pedidoParaMeta(m: ModeloDaEscola, exemploDoArquivo?: string) {
  const componentes: Record<string, unknown>[] = [];
  /* a Meta pede um arquivo de exemplo já subido (o "handle"), que o servidor arranja */
  if (m.cabecalho === 'documento') {
    componentes.push({ type: 'HEADER', format: 'DOCUMENT', example: { header_handle: [exemploDoArquivo || ''] } });
  }
  componentes.push({
    type: 'BODY',
    text: m.corpo,
    ...(m.campos.length ? { example: { body_text: [m.campos.map((c) => c.exemplo)] } } : {}),
  });
  const botoes: Record<string, unknown>[] = (m.respostas || []).map((texto) => ({ type: 'QUICK_REPLY', text: texto }));
  if (m.link) botoes.push({ type: 'URL', text: m.link.texto, url: m.link.url, example: [m.link.exemplo] });
  if (botoes.length) componentes.push({ type: 'BUTTONS', buttons: botoes });
  return { name: m.nome, language: IDIOMA, category: m.categoria, components: componentes };
}

/* ================= situação de cada modelo (coleção templates) ================= */

export type EstadoModelo =
  | 'aprovado' | 'em_analise' | 'recusado' | 'pausado' | 'desativado' | 'nao_enviado' | 'nao_existe';

export interface SituacaoDoModelo {
  id: string;              // nome__idioma
  nome: string;
  idioma: string;
  estado: EstadoModelo;
  categoria?: CategoriaModelo;      // a que a Meta deu, que pode não ser a pedida
  corpo: string;
  respostas: string[];
  temLink: boolean;
  /** tem arquivo no cabeçalho (o material dos Disparos): não sai pela conversa */
  temArquivo?: boolean;
  daBiblioteca: boolean;
  metaId?: string;
  motivo?: string;          // por que a Meta recusou ou pausou
  pedidoEm?: string;        // quando o sistema mandou para a Meta
  falha?: string;           // a Meta não aceitou o pedido
  falhaEm?: string;
  atualizadoEm: string;
  /** criado pela tela (03/12/2026): título, grupo e o nome de cada campo, que a Meta
      não guarda. A conferência com a Meta leva junto. */
  proprio?: DadosDoProprio;
}

export interface DadosDoProprio {
  titulo: string;
  grupo: GrupoModelo;
  quando: string;
  campos: CampoDoModelo[];
  criadoPor: string;
  criadoEm: string;
}

export const idDoModelo = (nome: string, idioma = IDIOMA) => `${nome}__${idioma}`;

/** O status da Meta na língua da escola. */
export function estadoDaMeta(status: string): EstadoModelo {
  switch ((status || '').toUpperCase()) {
    case 'APPROVED': return 'aprovado';
    case 'PENDING': case 'IN_APPEAL': return 'em_analise';
    case 'REJECTED': return 'recusado';
    case 'PAUSED': case 'LIMIT_EXCEEDED': return 'pausado';
    case 'DISABLED': return 'desativado';
    case 'PENDING_DELETION': case 'DELETED': case 'ARCHIVED': return 'nao_existe';
    default: return 'em_analise';
  }
}

export const NOME_DO_ESTADO: Record<EstadoModelo, string> = {
  aprovado: 'Aprovado',
  em_analise: 'Em análise na Meta',
  recusado: 'Recusado',
  pausado: 'Pausado pela Meta',
  desativado: 'Desativado pela Meta',
  nao_enviado: 'Ainda não enviado',
  nao_existe: 'Apagado na Meta',
};

/**
 * Uma linha para o registro do servidor (os logs da Vercel) a cada conferência: quantos
 * da biblioteca estão em cada situação e, pelo nome, os que ainda não estão aprovados e os
 * criados agora. É por ela que se acompanha a aprovação sem abrir o banco. Só nomes de
 * modelo, nada de contato.
 */
export function linhaDaConferencia(situacoes: Pick<SituacaoDoModelo, 'nome' | 'estado' | 'daBiblioteca'>[], criados: string[] = []) {
  const daEscola = situacoes.filter((s) => s.daBiblioteca);
  const ordem: EstadoModelo[] = ['aprovado', 'em_analise', 'recusado', 'pausado', 'desativado', 'nao_enviado', 'nao_existe'];
  const partes = ordem.map((e) => {
    const nomes = daEscola.filter((s) => s.estado === e).map((s) => s.nome).sort();
    if (!nomes.length) return '';
    return e === 'aprovado' ? `${nomes.length} aprovados` : `${e}: ${nomes.join(', ')}`;
  }).filter(Boolean);
  return `[modelos] ${partes.join(' | ') || 'nenhum da biblioteca'}${criados.length ? ` | criados agora: ${[...criados].sort().join(', ')}` : ''}`;
}

export const NOME_DA_CATEGORIA: Record<CategoriaModelo, string> = {
  UTILITY: 'Utilidade', MARKETING: 'Marketing', AUTHENTICATION: 'Autenticação',
};

/** Por que a Meta recusou, em português. */
export function motivoDaRecusa(motivo?: string) {
  switch ((motivo || '').toUpperCase()) {
    case '': case 'NONE': return '';
    case 'PROMOTIONAL': return 'A Meta achou o texto promocional demais para a categoria.';
    case 'INCORRECT_CATEGORY': return 'A Meta não concordou com a categoria.';
    case 'INVALID_FORMAT': return 'Formato inválido: variável, botão ou exemplo fora da regra.';
    case 'TAG_CONTENT_MISMATCH': return 'O texto não combina com a categoria escolhida.';
    case 'ABUSIVE_CONTENT': return 'A Meta viu conteúdo que fere as regras dela.';
    case 'SCAM': return 'A Meta achou o texto parecido com golpe.';
    default: return `Motivo da Meta: ${motivo}.`;
  }
}

/** Um modelo como a Meta devolve na lista (GET /{waba}/message_templates). */
export interface ModeloNaMeta {
  id: string;
  name: string;
  language: string;
  status: string;
  category?: string;
  rejected_reason?: string;
  components?: { type: string; format?: string; text?: string; buttons?: { type: string; text?: string; url?: string }[] }[];
}

export function situacaoDaMeta(m: ModeloNaMeta, agora: string, antes?: Partial<SituacaoDoModelo>): SituacaoDoModelo {
  const corpo = m.components?.find((c) => c.type === 'BODY')?.text || '';
  const botoes = m.components?.find((c) => c.type === 'BUTTONS')?.buttons || [];
  const estado = estadoDaMeta(m.status);
  return {
    id: idDoModelo(m.name, m.language),
    nome: m.name,
    idioma: m.language,
    estado,
    categoria: (m.category as CategoriaModelo) || undefined,
    corpo,
    respostas: botoes.filter((b) => b.type === 'QUICK_REPLY').map((b) => b.text || ''),
    temLink: botoes.some((b) => b.type === 'URL' && (b.url || '').includes('{{')),
    temArquivo: ['DOCUMENT', 'IMAGE', 'VIDEO'].includes(m.components?.find((c) => c.type === 'HEADER')?.format || ''),
    daBiblioteca: Boolean(m.language === IDIOMA && modeloDaBiblioteca(m.name)),
    metaId: m.id,
    motivo: estado === 'recusado' || estado === 'pausado' ? motivoDaRecusa(m.rejected_reason) : '',
    ...(antes?.pedidoEm ? { pedidoEm: antes.pedidoEm } : {}),
    ...(antes?.proprio ? { proprio: antes.proprio } : {}),
    atualizadoEm: agora,
  };
}

/** Como fica a biblioteca antes de a Meta responder. */
export function situacaoDaBiblioteca(m: ModeloDaEscola, estado: EstadoModelo, agora: string): SituacaoDoModelo {
  return {
    id: idDoModelo(m.nome),
    nome: m.nome,
    idioma: IDIOMA,
    estado,
    categoria: m.categoria,
    corpo: m.corpo,
    respostas: m.respostas || [],
    temLink: Boolean(m.link),
    temArquivo: Boolean(m.cabecalho),
    daBiblioteca: true,
    atualizadoEm: agora,
  };
}

/* ================= a conferência com a Meta ================= */

/** Pedido que não deu certo volta a ser tentado no dia seguinte, não a cada hora. */
export const NOVA_TENTATIVA_MS = 24 * 60 * 60_000;

export type Passo =
  | { tipo: 'criar'; modelo: ModeloDaEscola }
  | { tipo: 'gravar'; situacao: SituacaoDoModelo };

/**
 * O que fazer depois de ler a lista da Meta: gravar a situação de cada modelo e
 * mandar para aprovação o que a biblioteca tem e a Meta não.
 * Modelo que o sistema já pediu e sumiu da Meta foi apagado lá por alguém: não volta
 * sozinho (a Meta nem deixa repetir o nome por um mês). `forcar` manda de novo.
 */
export function planoDaConferencia(o: {
  naMeta: ModeloNaMeta[];
  salvos: Partial<SituacaoDoModelo>[];
  agora: string;
  criar: boolean;
  forcar?: string[];
}): Passo[] {
  const passos: Passo[] = [];
  const salvo = new Map(o.salvos.filter((s) => s.id).map((s) => [s.id as string, s]));
  const vistos = new Set<string>();

  for (const m of o.naMeta) {
    const id = idDoModelo(m.name, m.language);
    vistos.add(id);
    passos.push({ tipo: 'gravar', situacao: situacaoDaMeta(m, o.agora, salvo.get(id)) });
  }

  const agora = new Date(o.agora).getTime();
  for (const m of BIBLIOTECA) {
    const id = idDoModelo(m.nome);
    if (vistos.has(id)) continue;
    vistos.add(id);
    const s = salvo.get(id);
    const forcado = o.forcar?.includes(m.nome) || false;
    const jaEsteveNaMeta = Boolean(s?.metaId);
    const falhaRecente = Boolean(s?.falhaEm && agora - new Date(s.falhaEm).getTime() < NOVA_TENTATIVA_MS);
    if (o.criar && problemasDoModelo(m).length === 0 && (forcado || (!jaEsteveNaMeta && !falhaRecente))) {
      passos.push({ tipo: 'criar', modelo: m });
      continue;
    }
    passos.push({
      tipo: 'gravar',
      situacao: {
        ...situacaoDaBiblioteca(m, jaEsteveNaMeta ? 'nao_existe' : 'nao_enviado', o.agora),
        ...(s?.metaId ? { metaId: s.metaId } : {}),
        ...(s?.pedidoEm ? { pedidoEm: s.pedidoEm } : {}),
        ...(s?.falha ? { falha: s.falha, falhaEm: s.falhaEm } : {}),
      },
    });
  }

  /* o que estava salvo e não existe nem na Meta nem na biblioteca: sumiu */
  for (const s of o.salvos) {
    if (!s.id || vistos.has(s.id) || s.estado === 'nao_existe') continue;
    passos.push({ tipo: 'gravar', situacao: { ...(s as SituacaoDoModelo), estado: 'nao_existe', atualizadoEm: o.agora } });
  }
  return passos;
}

/* ================= escolher e preencher na conversa ================= */

export interface ModeloParaEnviar {
  situacao: SituacaoDoModelo;
  titulo: string;
  grupo: GrupoModelo | 'Outros';
  quando: string;
  campos: CampoDoModelo[];
}

/** O que a conversa pode mandar agora: aprovado, para o contato, sem link a preencher e sem arquivo no cabeçalho. */
export function modelosParaEnviar(salvos: SituacaoDoModelo[]): ModeloParaEnviar[] {
  const ordem = (g: string) => { const i = GRUPOS.indexOf(g as GrupoModelo); return i < 0 ? GRUPOS.length : i; };
  return salvos
    .filter((s) => s.estado === 'aprovado' && !s.temLink && !s.temArquivo && s.corpo && s.idioma.startsWith('pt') && !foraDeUso(s.nome))
    .map((s) => {
      const b = s.daBiblioteca ? modeloDaBiblioteca(s.nome) : s.proprio;
      if (b && 'interno' in b && b.interno) return null;
      const n = quantasVariaveis(s.corpo);
      return {
        situacao: s,
        titulo: b?.titulo || s.nome.replace(/_/g, ' '),
        grupo: b?.grupo || 'Outros',
        quando: b?.quando || '',
        campos: b && b.campos.length === n
          ? b.campos
          : Array.from({ length: n }, (_, i) => ({ rotulo: `campo ${i + 1}`, exemplo: '' })),
      } satisfies ModeloParaEnviar;
    })
    .filter((m): m is ModeloParaEnviar => m !== null)
    .sort((a, b) => ordem(a.grupo) - ordem(b.grupo) || a.titulo.localeCompare(b.titulo, 'pt-BR'));
}

const primeiro = (nome: string) => semGrito((nome || '').trim().split(/\s+/)[0] || '');

/** Os campos já preenchidos com o que o sistema sabe: o primeiro nome do contato. */
export function valoresIniciais(campos: CampoDoModelo[], nomeDoContato: string) {
  /* nome que é só número de telefone não serve para "Oi, 5549...!" */
  const nome = /\p{L}/u.test(nomeDoContato) ? primeiro(nomeDoContato) : '';
  return campos.map((c) => (c.nome ? nome : ''));
}

/** A Meta recusa variável com quebra de linha, tab ou quatro espaços seguidos. */
export const limpaValor = (v: string) => v.replace(/\s+/g, ' ').trim().slice(0, 200);

/** O texto como o contato vai ler. Campo vazio aparece como [rótulo] na prévia. */
export function preenche(corpo: string, valores: string[], campos?: CampoDoModelo[]) {
  return corpo.replace(VARIAVEL, (_, n: string) => {
    const i = Number(n) - 1;
    const v = limpaValor(valores[i] || '');
    return v || `[${campos?.[i]?.rotulo || `campo ${n}`}]`;
  });
}

/** O que falta preencher antes de enviar. */
export const faltando = (campos: CampoDoModelo[], valores: string[]) =>
  campos.filter((_, i) => !limpaValor(valores[i] || '')).map((c) => c.rotulo);

/* ================= modelo criado na tela (03/12/2026) =================
   Pedido do cliente: "um painel de criar templates, já integrado com a Meta, para criar
   aprovado muito rápido alguma coisa que não esteja programada". A pessoa escreve o
   texto com o que muda entre colchetes ("Oi, [primeiro nome]! A aula de [dia]...") e o
   sistema troca cada colchete por {{1}}, {{2}}... na ordem, pede um exemplo de cada e
   confere com as mesmas regras da biblioteca antes de mandar. */

export const LIMITE_PROPRIO = { titulo: 60, quando: 200, corpo: 1024, respostas: 3, resposta: 25, campos: 10 } as const;

const semAcento = (t: string) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** O nome na Meta, tirado do título: minúsculas, sem acento, palavras ligadas por _. */
export function nomeParaMeta(titulo: string) {
  return semAcento(titulo).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60).replace(/_+$/, '');
}

const CAMPO = /\[([^\[\]\n]{1,40})\]/g;
const ehNome = (rotulo: string) => /^(o |a )?(primeiro )?nome( do (aluno|contato|cliente))?$/.test(semAcento(rotulo).trim());

/** Os campos entre colchetes, na ordem em que aparecem (cada um vira uma variável). */
export function camposDoTexto(texto: string): string[] {
  return [...(texto || '').matchAll(CAMPO)].map((m) => m[1].trim()).filter(Boolean);
}

/** O texto com {{1}}, {{2}}... no lugar dos colchetes. */
export function corpoComVariaveis(texto: string) {
  let n = 0;
  return (texto || '').replace(CAMPO, (inteiro, rotulo: string) => (rotulo.trim() ? `{{${++n}}}` : inteiro)).trim();
}

/** O exemplo que já vem escrito para um campo (o primeiro nome vem como Ana). */
export const exemploInicial = (rotulo: string) => (ehNome(rotulo) ? 'Ana' : '');

export interface RascunhoDoModelo {
  titulo: string;
  grupo: GrupoModelo;
  categoria: 'UTILITY' | 'MARKETING';
  quando: string;
  texto: string;           // com [campos]
  exemplos: string[];      // um por campo, na ordem
  respostas: string[];     // botões de resposta rápida (vazios saem)
}

export const RASCUNHO_VAZIO: RascunhoDoModelo = {
  titulo: '', grupo: 'Contato', categoria: 'UTILITY', quando: '', texto: '', exemplos: [], respostas: [],
};

/** O rascunho da tela virado em modelo, do mesmo jeito que a biblioteca. */
export function modeloDoRascunho(r: RascunhoDoModelo): ModeloDaEscola {
  const rotulos = camposDoTexto(r.texto);
  const respostas = (r.respostas || []).map((b) => b.trim()).filter(Boolean);
  return {
    nome: nomeParaMeta(r.titulo),
    titulo: r.titulo.trim().slice(0, LIMITE_PROPRIO.titulo),
    grupo: GRUPOS.includes(r.grupo) ? r.grupo : 'Contato',
    categoria: r.categoria === 'MARKETING' ? 'MARKETING' : 'UTILITY',
    quando: (r.quando || '').trim().slice(0, LIMITE_PROPRIO.quando),
    corpo: corpoComVariaveis(r.texto),
    campos: rotulos.map((rotulo, i) => ({
      rotulo,
      exemplo: limpaValor(r.exemplos[i] || ''),
      ...(ehNome(rotulo) ? { nome: true as const } : {}),
    })),
    ...(respostas.length ? { respostas } : {}),
  };
}

/** Tudo o que impede de mandar, em português: as regras da Meta e as da escola. */
export function problemasDoRascunho(r: RascunhoDoModelo, existentes: { nome: string; estado?: EstadoModelo }[]): string[] {
  const p: string[] = [];
  const m = modeloDoRascunho(r);
  if (!r.titulo.trim()) p.push('Dê um nome ao modelo.');
  else if (!m.nome) p.push('O nome precisa ter letras ou números.');
  else if (BIBLIOTECA.some((b) => b.nome === m.nome)) p.push('Já existe um modelo da escola com esse nome. Escolha outro.');
  else if (existentes.some((e) => e.nome === m.nome && e.estado !== 'nao_existe')) p.push('Já existe um modelo com esse nome na Meta. Escolha outro.');
  if (!r.texto.trim()) p.push('Escreva o texto da mensagem.');
  if (/\{\{/.test(r.texto)) p.push('Escreva o que muda entre colchetes, como [primeiro nome], e não com {{ }}.');
  if (/\[\s*\]/.test(r.texto)) p.push('Tem um colchete vazio: escreva dentro dele o que muda, como [dia].');
  if (m.campos.length > LIMITE_PROPRIO.campos) p.push(`No máximo ${LIMITE_PROPRIO.campos} campos entre colchetes.`);
  if ((r.respostas || []).filter((b) => b.trim()).length > LIMITE_PROPRIO.respostas) p.push(`No máximo ${LIMITE_PROPRIO.respostas} botões.`);
  const regras = r.texto.trim() ? problemasDoModelo(m) : [];
  const traduz: Record<string, string> = {
    'nome só com letras minúsculas, números e _': '',
    'corpo passa de 1024 letras': 'O texto passa de 1024 letras.',
    'corpo com travessão': 'Tire o travessão do texto: a escola não usa.',
    'corpo com linha em branco a mais, tab ou espaços seguidos': 'Tire a linha em branco a mais ou os espaços seguidos.',
    'variáveis fora de ordem ou pulando número': '',
    'cada variável precisa de um campo, e só um': '',
    'corpo começa com variável': 'O texto não pode começar com um campo entre colchetes: comece com uma palavra, como "Oi, [primeiro nome]".',
    'corpo termina com variável': 'O texto não pode terminar com um campo entre colchetes: escreva algo depois dele.',
    'duas variáveis grudadas': 'Dois campos entre colchetes grudados: escreva alguma palavra entre eles.',
    'variável demais para o tamanho do texto': 'Campo demais para um texto tão curto: a Meta recusa. Escreva mais ou use menos colchetes.',
    'exemplo vazio ou com quebra de linha': 'Escreva um exemplo para cada campo entre colchetes.',
    'botão demais': `No máximo ${LIMITE_PROPRIO.respostas} botões.`,
    'botão de resposta com mais de 25 letras': 'Cada botão tem no máximo 25 letras.',
    'dois botões com o mesmo texto': 'Dois botões com o mesmo texto.',
  };
  for (const x of regras) {
    const t = x in traduz ? traduz[x] : x;
    if (t && !p.includes(t)) p.push(t);
  }
  return p;
}

/** O que fica guardado com o modelo, porque a Meta não guarda (título, grupo, campos). */
export function dadosDoProprio(m: ModeloDaEscola, quem: string, agora: string): DadosDoProprio {
  return {
    titulo: m.titulo, grupo: m.grupo, quando: m.quando,
    campos: m.campos.map((c) => ({ rotulo: c.rotulo, exemplo: c.exemplo, ...(c.nome ? { nome: true as const } : {}) })),
    criadoPor: quem, criadoEm: agora,
  };
}

/** Lê o rascunho que chegou da tela no servidor, sem confiar em nada. */
export function leRascunho(bruto: unknown): RascunhoDoModelo {
  const b = (bruto && typeof bruto === 'object' ? bruto : {}) as Record<string, unknown>;
  const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
  const lista = (v: unknown, n: number, max: number) => (Array.isArray(v) ? v.slice(0, n).map((x) => txt(x, max)) : []);
  return {
    titulo: txt(b.titulo, LIMITE_PROPRIO.titulo).trim(),
    grupo: GRUPOS.includes(b.grupo as GrupoModelo) ? (b.grupo as GrupoModelo) : 'Contato',
    categoria: b.categoria === 'MARKETING' ? 'MARKETING' : 'UTILITY',
    quando: txt(b.quando, LIMITE_PROPRIO.quando),
    texto: txt(b.texto, 2000),
    exemplos: lista(b.exemplos, 20, 200),
    respostas: lista(b.respostas, 10, 40),
  };
}

/** Um modelo que já existe, de volta em rascunho, para usar como base de um novo
    (o recusado, corrigido, sai com outro nome: a Meta não deixa repetir). */
export function rascunhoDe(s: SituacaoDoModelo): RascunhoDoModelo {
  const b = s.daBiblioteca ? modeloDaBiblioteca(s.nome) : s.proprio;
  const campos = b?.campos || [];
  return {
    ...RASCUNHO_VAZIO,
    titulo: '',
    grupo: b?.grupo || 'Contato',
    categoria: s.categoria === 'MARKETING' ? 'MARKETING' : 'UTILITY',
    quando: b?.quando || '',
    texto: s.corpo.replace(VARIAVEL, (_, n: string) => `[${campos[Number(n) - 1]?.rotulo || `campo ${n}`}]`),
    exemplos: campos.map((c) => c.exemplo),
    respostas: [...s.respostas],
  };
}
