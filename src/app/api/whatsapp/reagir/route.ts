/* A escola reage a uma mensagem do contato, como no WhatsApp (08/12/2026, pedido do
   cliente: "quero poder ver a reação da msg igual WhatsApp"). Quem vê a conversa reage
   (veSetor, a mesma conta da tela, das regras e da rota de envio). A escola é uma conta
   só: uma reação por mensagem, que troca quando alguém reage de novo; emoji vazio tira.
   A reação é mensagem como outra qualquer para a Meta, então só sai com a janela de 24
   horas aberta; a recusa dela volta em português para a tela. A reação só fica gravada
   na mensagem depois que a Meta aceita. */
import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminBd, quemChamou } from '@/lib/firebase/admin';
import { mandaReacao } from '@/lib/whatsapp/cloud';
import { emojiValido } from '@/lib/dominio/reacoes';
import { veSetor } from '@/lib/dominio/acessos';
import { descreveErro, falhou } from '@/lib/saude';
import type { Conversa, Papel, Setor } from '@/lib/dominio/tipos';

export const dynamic = 'force-dynamic';

interface Corpo {
  conversaId?: string;
  mensagemId?: string;   // o id da mensagem no banco, não o wamid
  emoji?: string;        // vazio tira a reação
}

const recusa = (erro: string, status = 200) => NextResponse.json({ ok: false, erro }, { status });

export async function POST(req: Request) {
  const quem = await quemChamou(req);
  if (!quem) return recusa('Faça login de novo.', 401);
  const corpo = (await req.json()) as Corpo;
  if (!corpo.conversaId || !corpo.mensagemId) return recusa('Falta dizer qual mensagem.', 400);
  const emoji = (corpo.emoji || '').trim();
  if (!emojiValido(emoji)) return recusa('A reação é um emoji só.', 400);

  const bd = adminBd();
  const [conversaSnap, mensagemSnap] = await Promise.all([
    bd.doc(`conversas/${corpo.conversaId}`).get(),
    bd.doc(`mensagens/${corpo.mensagemId}`).get(),
  ]);
  if (!conversaSnap.exists) return recusa('Conversa não encontrada.', 404);
  const conversa = conversaSnap.data() as Conversa;
  if (!veSetor(quem.papel as Papel, quem.setores as Setor[], conversa.setor)) {
    return recusa('Essa conversa está com um setor que você não atende. Ela volta para a sua lista quando passarem para você.', 403);
  }
  const mensagem = mensagemSnap.data() as Record<string, unknown> | undefined;
  if (!mensagem || mensagem.conversaId !== corpo.conversaId) return recusa('Mensagem não encontrada nesta conversa.', 404);
  const waMessageId = String(mensagem.waMessageId || '');
  if (mensagem.direcao !== 'entrada' || !waMessageId || ['reaction', 'unsupported', 'unknown', 'system'].includes(String(mensagem.tipoBruto || ''))) {
    return recusa('Dá para reagir só às mensagens que o contato mandou.');
  }

  const resposta = await mandaReacao(conversa.waId, waMessageId, emoji);
  if (!resposta.ok) {
    /* 131009: a Meta não acha a mensagem (antiga demais ou apagada pelo contato) */
    return recusa(resposta.codigo === 131009
      ? 'O WhatsApp não deixa reagir a essa mensagem. Ela pode ser antiga demais ou ter sido apagada.'
      : resposta.erro || 'A Meta recusou a reação.');
  }
  try {
    await mensagemSnap.ref.update({
      'reacoes.escola': emoji ? { emoji, nome: quem.nome, em: new Date().toISOString() } : FieldValue.delete(),
    });
  } catch (e) {
    await falhou('envio', `Reação: saiu pelo WhatsApp, mas não gravou na mensagem: ${descreveErro(e)}`);
    return recusa('A reação saiu, mas não consegui mostrar aqui. Atualize a tela.');
  }
  return NextResponse.json({ ok: true });
}
