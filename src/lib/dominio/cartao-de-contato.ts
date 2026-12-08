/* O cartão de contato do WhatsApp (08/12/2026, pedido do cliente: "não recebemos
   contatos"). Quando o contato manda um cartão (o "Compartilhar contato" do WhatsApp), a
   Meta entrega nome, telefones, e-mail e empresa; até aqui o sistema guardava só a frase
   "cartão de contato" e o número se perdia. Agora a mensagem guarda os cartões, a conversa
   mostra cada um como no WhatsApp e a equipe chama o número com um toque.
   Puro, para valer igual na tela e no servidor. Prova:
   node --experimental-strip-types testes/cartao-de-contato.ts */

import { celularParaChamar, mesmoTelefone } from './contato.ts';

export interface TelefoneDoCartao {
  numero: string;          // como veio no cartão: "+55 49 99123-4567"
  waId?: string;           // a Meta confirma que o número tem WhatsApp: "5549991234567"
  tipo?: string;           // CELL, HOME, WORK, MAIN, IPHONE...
}

export interface CartaoDeContato {
  nome: string;
  telefones: TelefoneDoCartao[];
  email?: string;
  empresa?: string;
}

export const MAXIMO_DE_CARTOES = 10;
const MAXIMO_DE_TELEFONES = 5;

/* texto de fora: só texto, numa linha, com tamanho limitado */
const txt = (v: unknown, max = 120) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const lista = (v: unknown) => (Array.isArray(v) ? v : []);

/**
 * Os cartões de uma mensagem do tipo `contacts`, como a Meta manda no webhook
 * (`messages[].contacts`). Nada de `undefined` no resultado: o Firestore recusa.
 */
export function leCartoesDoWebhook(m: Record<string, unknown>): CartaoDeContato[] {
  return lista(m.contacts).slice(0, MAXIMO_DE_CARTOES).map((bruto) => {
    const c = obj(bruto);
    const n = obj(c.name);
    const telefones = lista(c.phones).slice(0, MAXIMO_DE_TELEFONES).map((p) => {
      const q = obj(p);
      const waId = txt(q.wa_id, 20).replace(/\D/g, '');
      const numero = txt(q.phone, 40) || waId;
      const tipo = txt(q.type, 20);
      return { numero, ...(waId ? { waId } : {}), ...(tipo ? { tipo } : {}) };
    }).filter((t) => t.numero);
    const nome = txt(n.formatted_name)
      || [n.first_name, n.middle_name, n.last_name].map((x) => txt(x)).filter(Boolean).join(' ');
    const email = lista(c.emails).map((e) => txt(obj(e).email)).find(Boolean) || '';
    const empresa = txt(obj(c.org).company);
    return {
      nome: nome || telefones[0]?.numero || 'Contato sem nome',
      telefones,
      ...(email ? { email } : {}),
      ...(empresa ? { empresa } : {}),
    };
  }).filter((c) => c.telefones.length || c.nome !== 'Contato sem nome');
}

/** O número para chamar no WhatsApp: o que a Meta confirmou, senão o celular escrito. */
export function numeroParaChamar(t: TelefoneDoCartao): string {
  if (t.waId && /^\d{8,15}$/.test(t.waId)) return t.waId;
  return celularParaChamar(t.numero);
}

/** A Nova conversa chama só celular do Brasil: o de fora (wa_id "1415...") pareceria DDD 14. */
export const chamaDaqui = (numero: string) => numero.startsWith('55') && celularParaChamar(numero) === numero;

/** O telefone do cartão que a equipe chama: o que tem WhatsApp, senão o primeiro que dá. */
export function telefoneParaChamar(c: CartaoDeContato): TelefoneDoCartao | undefined {
  return c.telefones.find((t) => t.waId && numeroParaChamar(t)) || c.telefones.find((t) => numeroParaChamar(t));
}

/** A conversa que já existe com este número (com ou sem o 9), entre as que a pessoa vê. */
export function conversaDoNumero<C extends { waId: string }>(conversas: C[], numero: string): C | undefined {
  if (!numero) return undefined;
  return conversas.find((c) => mesmoTelefone(c.waId, numero));
}

const TIPOS: Record<string, string> = {
  CELL: 'celular', MOBILE: 'celular', IPHONE: 'iPhone', HOME: 'casa', WORK: 'trabalho', MAIN: 'principal',
};
/** O tipo do telefone em português; vazio quando não diz nada. */
export const tipoDoTelefone = (tipo?: string) => TIPOS[(tipo || '').toUpperCase()] || '';

/** O texto gravado na mensagem: aparece na busca, na leitura da IA e para quem lê a conversa. */
export function textoDosCartoes(cartoes: CartaoDeContato[]): string {
  if (!cartoes.length) return '📇 cartão de contato';
  return cartoes
    .map((c) => `📇 ${c.nome}${c.telefones.length ? `: ${c.telefones.map((t) => t.numero).join(', ')}` : ''}`)
    .join('\n');
}

/** A linha da lista de conversas. */
export function previaDosCartoes(cartoes: CartaoDeContato[]): string {
  if (!cartoes.length) return '📇 cartão de contato';
  if (cartoes.length === 1) return `📇 Contato: ${cartoes[0].nome}`;
  return `📇 ${cartoes.length} contatos: ${cartoes.map((c) => c.nome).join(', ')}`;
}
