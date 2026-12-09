/* O chat interno da equipe (09/12/2026): mandar, marcar como lido, mudar e apagar, e
   criar e mexer nos grupos (acao "grupo", com a mudança em `grupo`).
   Só o servidor grava em `chats` (as regras do banco recusam o navegador); aqui se
   confere quem chamou, quem pode ler o chat e quem é avisado. Servidor em
   src/lib/chat-interno.ts, regras puras em src/lib/dominio/chat-interno.ts. */
import { NextResponse } from 'next/server';
import { adminBd, quemChamou } from '@/lib/firebase/admin';
import { mandaNoChat, marcaLido, mexeNaMensagem, mexeNoGrupo } from '@/lib/chat-interno';
import { leMudancaDoGrupo, usaOChat } from '@/lib/dominio/chat-interno';
import { descreveErro, falhou } from '@/lib/saude';
import type { Papel, Setor } from '@/lib/dominio/tipos';

export const dynamic = 'force-dynamic';

const erro = (texto: string, status = 400) => NextResponse.json({ ok: false, erro: texto }, { status });

export async function POST(req: Request) {
  const chamou = await quemChamou(req);
  if (!chamou) return erro('Faça login de novo.', 401);
  const quem = { uid: chamou.uid, papel: chamou.papel as Papel, nome: chamou.nome, setores: chamou.setores as Setor[] };
  if (!usaOChat(quem.papel)) return erro('Seu acesso não usa o chat interno.', 403);

  const corpo = (await req.json().catch(() => ({}))) as {
    acao?: string; chatId?: string; mensagemId?: string; texto?: string; conversaId?: string; contato?: unknown; arquivo?: unknown;
    grupo?: unknown;
  };
  const mudanca = corpo.acao === 'grupo' ? leMudancaDoGrupo(corpo.grupo) : null;
  const chatId = String(corpo.chatId || '');
  try {
    const bd = adminBd();
    const r = corpo.acao === 'enviar'
      ? await mandaNoChat(bd, quem, { chatId, texto: corpo.texto, conversaId: corpo.conversaId, contato: corpo.contato, arquivo: corpo.arquivo })
      : corpo.acao === 'lida'
        ? await marcaLido(bd, quem, chatId)
        : corpo.acao === 'editar' || corpo.acao === 'apagar'
          ? await mexeNaMensagem(bd, quem, chatId, String(corpo.mensagemId || ''), corpo.acao, corpo.texto)
          : mudanca
            ? await mexeNoGrupo(bd, quem, chatId, mudanca)
            : { erro: 'Não entendi o que fazer.' };
    if (r.erro) return erro(r.erro, 'status' in r && r.status ? r.status : 400);
    return NextResponse.json({ ok: true, id: 'id' in r ? r.id : '' });
  } catch (e) {
    await falhou('colecao', `chat interno (${corpo.acao || '?'}): ${descreveErro(e)}`);
    return erro('Não consegui agora. Tente de novo em instantes.', 500);
  }
}
