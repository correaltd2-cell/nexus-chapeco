/* Excluir uma conversa de vez, com as mensagens, as programadas e os arquivos. Só a
   gestão. Não mexe no WhatsApp do contato. O que sai e o que fica: src/lib/exclusao.ts. */
import { NextResponse } from 'next/server';
import { adminBd, quemChamou } from '@/lib/firebase/admin';
import { excluiConversa } from '@/lib/exclusao';
import { podeExcluirConversa } from '@/lib/dominio/acessos';
import { descreveErro, falhou } from '@/lib/saude';
import type { Conversa, Papel } from '@/lib/dominio/tipos';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const erro = (texto: string, status = 400) => NextResponse.json({ ok: false, erro: texto }, { status });

export async function POST(req: Request) {
  const quem = await quemChamou(req);
  if (!quem) return erro('Faça login de novo.', 401);
  if (!podeExcluirConversa(quem.papel as Papel)) return erro('Só a administração exclui conversa.', 403);
  const corpo = (await req.json().catch(() => ({}))) as { conversaId?: string };
  const id = corpo.conversaId || '';
  if (!/^[\w-]{1,128}$/.test(id)) return erro('Falta dizer qual conversa.');

  try {
    const bd = adminBd();
    const snap = await bd.doc(`conversas/${id}`).get();
    if (!snap.exists) return NextResponse.json({ ok: true, jaEstava: true });
    const c = { ...(snap.data() as Conversa), id: snap.id };
    const r = await excluiConversa(bd, c, { uid: quem.uid, nome: quem.nome || 'Alguém da administração' });
    if (r.pendencia) await falhou('exclusao', r.pendencia);
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    await falhou('exclusao', descreveErro(e));
    return erro('Não consegui excluir agora. Tente de novo em um minuto.', 500);
  }
}
