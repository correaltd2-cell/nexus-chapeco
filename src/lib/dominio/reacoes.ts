/* Reações às mensagens, como no WhatsApp (08/12/2026, pedido do cliente: "quero poder ver
   a reação da msg igual WhatsApp"). O contato reage pelo celular e a Meta avisa pelo
   webhook (tipo reaction, com o wamid da mensagem e o emoji; emoji vazio é a reação
   tirada). A reação fica NA mensagem, como uma pílula embaixo da bolha, e não vira
   mensagem nova. A escola é uma conta só no WhatsApp: tem uma reação por mensagem,
   reagir de novo troca e tocar no mesmo emoji tira. */
import { soEmojis } from './emojis.ts';
import { semGrito } from './formato.ts';

export interface ReacaoDada {
  emoji: string;
  nome?: string;   // quem da equipe reagiu pela escola
  em: string;
}

export interface Reacoes {
  contato?: ReacaoDada;
  escola?: ReacaoDada;
}

/** As seis da bandeja, na ordem do WhatsApp. */
export const REACOES_RAPIDAS = ['👍', '❤️', '😂', '😮', '😢', '🙏'] as const;

/** A bandeja de reagir: as seis de sempre e, se a escola reagiu com outro emoji (pelo
    "+", que abre todos), ele também, para dar para tirar com um toque (08/12/2026). */
export function emojisDaBandeja(daEscola?: string): string[] {
  const rapidas: string[] = [...REACOES_RAPIDAS];
  return daEscola && !rapidas.includes(daEscola) ? [...rapidas, daEscola] : rapidas;
}

/** O que a Meta manda quando o contato reage: a mensagem (wamid) e o emoji. */
export function leReacaoDoWebhook(m: Record<string, unknown>): { alvo: string; emoji: string } | null {
  if (m.type !== 'reaction') return null;
  const r = m.reaction as { message_id?: unknown; emoji?: unknown } | undefined;
  const alvo = typeof r?.message_id === 'string' ? r.message_id.trim() : '';
  if (!alvo) return null;
  const emoji = typeof r?.emoji === 'string' ? r.emoji.trim() : '';
  return { alvo, emoji: emojiValido(emoji) ? emoji : '' };
}

/** Um emoji só, sem texto em volta. Vazio também vale: é tirar a reação. */
export function emojiValido(e: string): boolean {
  return e === '' || soEmojis(e) === 1;
}

/** A reação da escola que vai sair: tocar no mesmo emoji tira (manda vazio). */
export function proximaReacao(atual: string | undefined, tocado: string): string {
  return atual === tocado ? '' : tocado;
}

/** A reação que chegou para uma mensagem que o sistema não tem (antiga, de antes do
    sistema): fica uma linha no histórico, como era antes. Reação tirada não deixa nada. */
export function textoDaReacaoSemAlvo(emoji: string): string {
  return emoji ? `reagiu com ${emoji} a uma mensagem` : '';
}

/** A pílula embaixo da bolha: os emojis, juntando os iguais, quantas reações e a frase
    para quem passa o mouse ou usa leitor de tela. */
export function resumoDasReacoes(
  r: Reacoes | undefined,
  nomeDoContato: string,
): { emojis: string[]; total: number; descricao: string } | null {
  const dadas: { emoji: string; quem: string }[] = [];
  if (r?.contato?.emoji) dadas.push({ emoji: r.contato.emoji, quem: primeiroNome(nomeDoContato) || 'O contato' });
  if (r?.escola?.emoji) dadas.push({ emoji: r.escola.emoji, quem: r.escola.nome ? `${r.escola.nome}, pela escola,` : 'A escola' });
  if (!dadas.length) return null;
  const emojis = [...new Set(dadas.map((d) => d.emoji))];
  const descricao = dadas.map((d) => `${d.quem} reagiu com ${d.emoji}`).join('. ');
  return { emojis, total: dadas.length, descricao: `${descricao}.` };
}

function primeiroNome(nome: string): string {
  const n = (nome || '').trim();
  /* contato sem nome aparece pelo número: aí não tem primeiro nome */
  if (!n || /^[+\d\s()-]+$/.test(n)) return '';
  return semGrito(n.split(/\s+/)[0]);
}
