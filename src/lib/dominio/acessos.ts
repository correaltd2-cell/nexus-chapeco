/* Papel decide quais DADOS a pessoa lê (regras do Firestore).
   Modulo decide quais TELAS ela abre. Os dois lados leem daqui. */
import type { Papel, Setor } from './tipos';

export const MODULOS = ['conversas', 'disparos', 'quadros', 'painel', 'alunos', 'provas', 'aulas', 'cadastros', 'ajustes'] as const;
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
  admin: ['conversas', 'disparos', 'quadros', 'painel', 'alunos', 'provas', 'aulas', 'cadastros', 'ajustes'],
  gestor: ['conversas', 'disparos', 'quadros', 'painel', 'alunos', 'provas', 'aulas', 'cadastros', 'ajustes'],
  /* Configurações para todos (03/12/2026): é onde fica Sua conta, a assinatura, o
     bonequinho e o Sair no celular; o que é da gestão ali só a gestão muda */
  /* os Disparos (03/12/2026) são de quem vê todas as conversas: a gestão e a recepção
     (podeDisparar em dominio/disparos.ts, e as regras do Firestore conferem o mesmo) */
  recepcao: ['conversas', 'disparos', 'quadros', 'alunos', 'provas', 'aulas', 'cadastros', 'ajustes'],
  coordenacao: ['conversas', 'quadros', 'alunos', 'provas', 'aulas', 'cadastros', 'ajustes'],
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

/** Quem vê a conversa de um setor. Recepção vê tudo, porque é o coração da escola. */
export function veSetor(papel: Papel, setores: Setor[], setor: Setor) {
  if (papel === 'admin' || papel === 'gestor' || papel === 'recepcao') return true;
  if (papel === 'professor') return false;
  return (setores || []).includes(setor);
}

/**
 * Quais conversas a pessoa pede ao banco: 'todas' (gestão e recepção) ou só as dos
 * setores dela (coordenação: Natan na Coordenação, Karina na Coordenação Kids). O
 * Firestore não filtra pela regra: uma consulta que poderia trazer conversa de outro
 * setor é recusada inteira, então quem não vê tudo pede já filtrado. O professor não
 * tem conversa nenhuma.
 */
export function conversasQueVe(papel: Papel, setores: Setor[] | undefined): 'todas' | Setor[] {
  if (papel === 'admin' || papel === 'gestor' || papel === 'recepcao') return 'todas';
  if (papel === 'professor') return [];
  return [...new Set((setores || []).filter((s) => SETORES.includes(s)))];
}
