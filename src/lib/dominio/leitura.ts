/* A IA em modo leitura (03/12/2026, pedido do cliente: "deixa a IA funcionando como se
   fosse em modo leitura, apenas classificando as conversas, identificando, avaliando o
   atendimento"). Ela não fala com o contato: lê a conversa depois que ela parou e grava
   na própria conversa (campo `analise`) do que se tratou, se foi resolvido, o que ficou
   pendente e uma nota do atendimento da equipe. O Painel soma isso.
   Aqui ficam as regras puras: quem precisa ser lido, o texto que a IA lê e o que vale
   da resposta. Quem chama a IA e grava é leitura-servidor.ts (relógio /api/cron/leitura).
   Prova: node --experimental-strip-types testes/leitura.ts */
import type { Conversa, Mensagem } from './tipos';

/* Os assuntos são os mesmos da etiqueta automática da triagem, mais Suporte, Reclamação
   e Informação, para o Painel contar as "principais situações". */
export const ASSUNTOS_DA_LEITURA = [
  'Financeiro', 'Marcação', 'Reposição', 'Matrícula', 'Cancelamento', 'Prova', 'Coordenação',
  'Suporte', 'Reclamação', 'Informação', 'Outro',
] as const;
export type AssuntoDaLeitura = (typeof ASSUNTOS_DA_LEITURA)[number];

export type SituacaoDaLeitura = 'resolvida' | 'pendente' | 'sem_resposta';
export const NOME_DA_SITUACAO: Record<SituacaoDaLeitura, string> = {
  resolvida: 'Resolvida', pendente: 'Pendente', sem_resposta: 'Sem resposta da equipe',
};

export type Sentimento = 'positivo' | 'neutro' | 'negativo';

/** conversas/{id}.analise */
export interface AnaliseDaConversa {
  assunto: AssuntoDaLeitura;
  situacao: SituacaoDaLeitura;
  resumo: string;          // uma frase: o que o contato queria e o que aconteceu
  problema: string;        // o que ficou sem resolver; vazio quando nada
  nota: number;            // 1 a 5: o atendimento da equipe
  avaliacao: string;       // uma frase sobre o atendimento (o que foi bem ou mal)
  sentimento: Sentimento;  // como o contato saiu
  ate: string;             // a última mensagem lida (criadaEm)
  em: string;              // quando a IA leu
  /** só a escola falou (modelo, aviso): não entra nas situações nem na nota */
  semContato?: boolean;
}

/** Quanto tempo a conversa fica parada antes de a IA ler: para não ler no meio da troca. */
export const MINUTOS_PARADA = 20;
/** Conversa mais velha que isso não entra na fila (o começo não lê o histórico inteiro). */
export const DIAS_PARA_TRAS = 30;
/** Quantas a IA lê por rodada do relógio (de 5 em 5 minutos). */
export const POR_RODADA = 12;

/**
 * A conversa precisa de leitura: teve mensagem nos últimos 30 dias, está parada há 20
 * minutos (ou foi encerrada) e mudou depois da última leitura.
 */
export function precisaLer(c: Pick<Conversa, 'ultimaEm' | 'estado'> & { analise?: Partial<AnaliseDaConversa> | null }, agora: Date): boolean {
  const ultima = Date.parse(c.ultimaEm || '');
  if (!Number.isFinite(ultima)) return false;
  if (agora.getTime() - ultima > DIAS_PARA_TRAS * 86_400_000) return false;
  const parada = agora.getTime() - ultima >= MINUTOS_PARADA * 60_000 || c.estado === 'encerrada';
  if (!parada) return false;
  return !c.analise?.ate || c.analise.ate < c.ultimaEm;
}

/** A fila da rodada: as mais recentes primeiro, para o Painel de hoje ficar certo logo; o
    resto dos 30 dias vem nas rodadas seguintes. */
export function filaDeLeitura<T extends Pick<Conversa, 'id' | 'ultimaEm' | 'estado'> & { analise?: Partial<AnaliseDaConversa> | null }>(
  conversas: T[], agora: Date, n = POR_RODADA,
): T[] {
  return conversas.filter((c) => precisaLer(c, agora)).sort((a, b) => b.ultimaEm.localeCompare(a.ultimaEm)).slice(0, n);
}

const hhmm = (iso: string) => {
  const d = new Date(Date.parse(iso) - 3 * 3_600_000);
  return `${d.toISOString().slice(8, 10)}/${d.toISOString().slice(5, 7)} ${d.toISOString().slice(11, 16)}`;
};

/** A conversa em texto para a IA, das últimas mensagens até o limite de letras. */
export function transcricao(mensagens: Pick<Mensagem, 'autor' | 'autorNome' | 'texto' | 'midiaNome' | 'midiaMime' | 'criadaEm' | 'template'>[], limite = 12_000): string {
  const linhas = [...mensagens]
    .sort((a, b) => (a.criadaEm || '').localeCompare(b.criadaEm || ''))
    .map((m) => {
      const quem = m.autor === 'cliente' ? 'Contato'
        : m.autor === 'lumi' ? 'Robô do atendimento'
          : m.autor === 'sistema' ? 'Sistema (nota interna)'
            : `Equipe (${m.autorNome || 'sem nome'})`;
      const texto = (m.texto || '').trim()
        || (m.template ? `(modelo ${m.template})` : m.midiaNome ? `(mandou ${m.midiaNome})` : m.midiaMime ? `(mandou ${m.midiaMime.split('/')[0]})` : '(mídia)');
      return `[${hhmm(m.criadaEm)}] ${quem}: ${texto.replace(/\s+/g, ' ')}`;
    });
  const saida: string[] = [];
  let total = 0;
  for (let i = linhas.length - 1; i >= 0; i -= 1) {
    total += linhas[i].length + 1;
    if (total > limite) break;
    saida.unshift(linhas[i]);
  }
  return saida.join('\n');
}

/** O pedido para a IA: ler, classificar e avaliar. Nunca escrever para o contato. */
export function promptDaLeitura(c: Pick<Conversa, 'nome' | 'setor' | 'estado' | 'etiquetas'>, texto: string): string {
  return [
    'Você lê conversas de WhatsApp do atendimento da Nexus English Center (escola de inglês em Chapecó) para a gestão da escola.',
    'Você NÃO responde ao contato. Só classifica e avalia, em português do Brasil, sem travessão.',
    '',
    `Contato: ${c.nome || 'sem nome'}. Setor atual: ${c.setor}. Estado: ${c.estado}. Etiquetas: ${(c.etiquetas || []).join(', ') || 'nenhuma'}.`,
    '',
    'Devolva:',
    `- assunto: o principal, um de ${ASSUNTOS_DA_LEITURA.join(', ')}. Suporte é problema com aplicativo, plataforma, acesso ou senha.`,
    '- situacao: "resolvida" se o que o contato pediu foi atendido ou ele se despediu satisfeito; "pendente" se ficou algo por fazer ou responder; "sem_resposta" se a última fala é do contato e ninguém da equipe respondeu.',
    '- resumo: uma frase curta do que o contato queria e do que aconteceu.',
    '- problema: o que ficou sem resolver, numa frase; vazio se nada.',
    '- nota: de 1 a 5, o atendimento da EQUIPE (rapidez, clareza, educação, resolveu ou encaminhou). 5 excelente, 3 razoável, 1 ruim. Sem fala da equipe, avalie o que houve (o contato ficou sem resposta é nota baixa).',
    '- avaliacao: uma frase sobre o atendimento, dizendo o que foi bem ou o que faltou.',
    '- sentimento: como o contato saiu: positivo, neutro ou negativo.',
    '',
    'As mensagens do "Robô do atendimento" são automáticas (menu e avisos); "Sistema" são notas internas da equipe.',
    '',
    'Conversa:',
    texto,
  ].join('\n');
}

/** A resposta da IA vira análise válida: assunto e situação conhecidos, nota de 1 a 5,
    frases aparadas. Resposta sem sentido devolve null e a conversa fica para a próxima. */
export function analiseValida(
  r: { assunto?: unknown; situacao?: unknown; resumo?: unknown; problema?: unknown; nota?: unknown; avaliacao?: unknown; sentimento?: unknown } | null | undefined,
  ate: string, em: string,
): AnaliseDaConversa | null {
  if (!r) return null;
  const assunto = (ASSUNTOS_DA_LEITURA as readonly string[]).includes(String(r.assunto)) ? r.assunto as AssuntoDaLeitura : 'Outro';
  const situacao = (['resolvida', 'pendente', 'sem_resposta'] as const).find((s) => s === r.situacao);
  if (!situacao) return null;
  const nota = Math.round(Number(r.nota));
  const frase = (t: unknown, max = 240) => String(t ?? '').replace(/\s+/g, ' ').replace(/\s[–—]\s/g, ', ').trim().slice(0, max);
  return {
    assunto, situacao,
    resumo: frase(r.resumo), problema: situacao === 'resolvida' ? '' : frase(r.problema),
    nota: Number.isFinite(nota) ? Math.min(5, Math.max(1, nota)) : 3,
    avaliacao: frase(r.avaliacao),
    sentimento: (['positivo', 'neutro', 'negativo'] as const).find((s) => s === r.sentimento) || 'neutro',
    ate, em,
  };
}

/** O assunto vira etiqueta na conversa, como a triagem faz (Informação e Outro, não). */
export const etiquetaDaAnalise = (a: Pick<AnaliseDaConversa, 'assunto'>): string | null =>
  a.assunto === 'Informação' || a.assunto === 'Outro' ? null : a.assunto;

/** Conversa em que o contato não disse nada (só modelo ou aviso da escola): a IA não lê,
    e a análise marca isso para o Painel deixar de fora. */
export const analiseSemContato = (ate: string, em: string): AnaliseDaConversa => ({
  assunto: 'Outro', situacao: 'resolvida', resumo: 'Só a escola falou nesta conversa.', problema: '',
  nota: 3, avaliacao: '', sentimento: 'neutro', ate, em, semContato: true,
});
