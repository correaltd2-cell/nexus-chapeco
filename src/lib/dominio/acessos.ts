/* Papel decide quais DADOS a pessoa lê (regras do Firestore).
   Modulo decide quais TELAS ela abre. Os dois lados leem daqui. */
import type { Papel, Setor } from './tipos';
import { setoresQueAtende } from './avisos.ts';

export const MODULOS = ['conversas', 'chat', 'disparos', 'quadros', 'painel', 'alunos', 'provas', 'aulas', 'cadastros', 'ajustes'] as const;
export type Modulo = (typeof MODULOS)[number];

/* 03/12/2026, pedido do cliente: o sistema fica 100% no atendimento ("o Jaziel tá fazendo
   o sistema financeiro, ele achou melhor já vincular tudo: agenda, financeiro, contrato").
   Agenda, Alunos, Provas e Cadastros saem do menu e das rotas, com o código guardado: para
   voltar um módulo, basta tirá-lo desta lista. Os relógios e o atendimento automático que
   dependem da agenda leem AGENDA_LIGADA. No mesmo dia os Quadros saíram também ("esqueça
   quadros também"): a triagem para de abrir cartão e o painel do contato não mostra
   tarefas (QUADROS_LIGADOS); a etiqueta de assunto continua. */
export const MODULOS_DESLIGADOS: readonly Modulo[] = ['quadros', 'alunos', 'provas', 'aulas', 'cadastros'];
export const moduloLigado = (m: Modulo) => !MODULOS_DESLIGADOS.includes(m);
export const AGENDA_LIGADA = moduloLigado('aulas');
export const QUADROS_LIGADOS = moduloLigado('quadros');

export const NOME_MODULO: Record<Modulo, string> = {
  conversas: 'Conversas',
  chat: 'Chat interno',
  disparos: 'Disparos',
  quadros: 'Quadros',
  painel: 'Painel',
  alunos: 'Alunos',
  provas: 'Provas',
  aulas: 'Agenda',
  cadastros: 'Cadastros',
  ajustes: 'Configurações',
};

export const NOME_PAPEL: Record<Papel, string> = {
  admin: 'Administrador',
  gestor: 'Gestor',
  recepcao: 'Recepção',
  coordenacao: 'Coordenação',
  professor: 'Professor',
};

/* o Painel do atendimento (tempo de resposta, situações, pendências e a avaliação da IA)
   é da gestão, porque avalia o trabalho da equipe */
const PADRAO: Record<Papel, Modulo[]> = {
  /* o Chat interno (09/12/2026) é de todos que atendem; o direto, só dos dois (nem a gestão lê) */
  admin: ['conversas', 'chat', 'disparos', 'quadros', 'painel', 'alunos', 'provas', 'aulas', 'cadastros', 'ajustes'],
  gestor: ['conversas', 'chat', 'disparos', 'quadros', 'painel', 'alunos', 'provas', 'aulas', 'cadastros', 'ajustes'],
  /* Configurações para todos (03/12/2026): é onde fica Sua conta, a assinatura, o
     bonequinho e o Sair no celular; o que é da gestão ali só a gestão muda */
  /* os Disparos (03/12/2026) são da gestão e da recepção (podeDisparar em
     dominio/disparos.ts, e as regras do Firestore conferem o mesmo) */
  recepcao: ['conversas', 'chat', 'disparos', 'quadros', 'alunos', 'provas', 'aulas', 'cadastros', 'ajustes'],
  coordenacao: ['conversas', 'chat', 'quadros', 'alunos', 'provas', 'aulas', 'cadastros', 'ajustes'],
  /* o professor só tem a agenda, e nela só as aulas dele (decisão de 26/11/2026); com a
     agenda desligada, fica sem tela nenhuma no sistema */
  professor: ['aulas'],
};

export const modulosDoPapel = (p: Papel): Modulo[] => (PADRAO[p] || PADRAO.recepcao).filter(moduloLigado);
export const podeAbrir = (p: Papel, m: Modulo) => modulosDoPapel(p).includes(m);
export const ehGestao = (p: Papel) => p === 'admin' || p === 'gestor';
/** Excluir conversa de vez (03/12/2026, pedido do cliente): só a gestão. Apaga a
    conversa, as mensagens, as programadas e os arquivos; não apaga nada no WhatsApp do
    contato, e a próxima mensagem dele abre uma conversa nova. */
export const podeExcluirConversa = (p: Papel) => ehGestao(p);

export const NOME_SETOR: Record<Setor, string> = {
  recepcao: 'Recepção',
  financeiro: 'Financeiro',
  coordenacao: 'Coordenação',
  kids: 'Coordenação Kids',
  suporte: 'Suporte',
};

/** O setor dentro da frase: "continua com o Suporte", "veio para a Coordenação". */
export const SETOR_COM_ARTIGO: Record<Setor, string> = {
  recepcao: 'a Recepção',
  financeiro: 'o Financeiro',
  coordenacao: 'a Coordenação',
  kids: 'a Coordenação Kids',
  suporte: 'o Suporte',
};

/* Nos filtros o nome vai curto: "Coordenação Kids" sozinho empurra a fileira
   inteira para baixo. No resto da tela o setor continua com o nome inteiro. */
export const NOME_CURTO_SETOR: Record<Setor, string> = {
  recepcao: 'Recepção',
  financeiro: 'Financeiro',
  coordenacao: 'Coordenação',
  kids: 'Kids',
  suporte: 'Suporte',
};

/* O Suporte é o setor da Nadi (03/12/2026). Como os outros, só recebe por transferência
   de dentro do sistema: toda conversa cai na Recepção. */
export const SETORES: Setor[] = ['recepcao', 'financeiro', 'coordenacao', 'kids', 'suporte'];

/* 08/12/2026, pedido do cliente: "quando transfere para o financeiro, fique só no usuário
   do financeiro que visualize... quando volta para a recepção, ela continua vendo
   tranquilo... essa lógica para todos os setores". A Recepção abria a conversa que já
   estava com o Financeiro, e o Financeiro a achava lida. Desde então só a gestão vê todas;
   a Recepção vê as da Recepção e as dos setores marcados para ela (a Nadi, o Suporte),
   e a coordenação, só as dos setores dela. A conversa que volta para a Recepção (passada
   de volta, devolvida pelas 2 h ou encerrada) aparece de novo, com o histórico inteiro. */

/** Quem vê a conversa de um setor: a gestão, todas; os outros, os setores que atendem. */
export function veSetor(papel: Papel, setores: Setor[] | undefined, setor: Setor) {
  if (papel === 'admin' || papel === 'gestor') return true;
  return setoresQueAtende({ papel, setores }).includes(setor);
}

/**
 * Quais conversas a pessoa pede ao banco: 'todas' (gestão) ou só as dos setores que ela
 * atende (Recepção: a Recepção e o que estiver marcado; coordenação: Natan na
 * Coordenação, Karina na Coordenação Kids). O Firestore não filtra pela regra: uma
 * consulta que poderia trazer conversa de outro setor é recusada inteira, então quem não
 * vê tudo pede já filtrado. O professor não tem conversa nenhuma.
 */
export function conversasQueVe(papel: Papel, setores: Setor[] | undefined): 'todas' | Setor[] {
  if (papel === 'admin' || papel === 'gestor') return 'todas';
  return [...new Set(setoresQueAtende({ papel, setores }).filter((s) => SETORES.includes(s)))];
}

/** Abrir a conversa tira o "não lida" só de quem atende o setor dela. A gestão olha
    todas, e o Guilherme abrir uma conversa do Financeiro não pode fazer o Jaziel achá-la
    lida; o Jaziel, que atende o Financeiro, abre e tira. Responder tira de qualquer um. */
export const abrirMarcaLida = (papel: Papel, setores: Setor[] | undefined, setor: Setor) =>
  setoresQueAtende({ papel, setores }).includes(setor);
