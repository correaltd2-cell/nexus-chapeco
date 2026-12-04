/* O relógio dos Disparos (04/12/2026), de 2 em 2 minutos (vercel.json): no sábado, na
   hora marcada, cria o envio de sábado com o PDF da semana (disparaSabado); e sempre
   termina, de lote em lote, o disparo que está saindo sem ninguém com a tela aberta
   (continuaDisparos). Antes era o relógio das mensagens programadas, de 10 em 10
   minutos, que terminava o disparo; uma lista de 60 alunos levava 20 minutos. */
import { NextResponse } from 'next/server';
import { adminBd } from '@/lib/firebase/admin';
import { temConfig } from '@/lib/whatsapp/cloud';
import { continuaDisparos, disparaSabado } from '@/lib/disparos';
import { descreveErro, falhou } from '@/lib/saude';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function autorizado(req: Request) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo) return false;
  return req.headers.get('authorization') === `Bearer ${segredo}`;
}

export async function GET(req: Request) {
  if (!autorizado(req)) return NextResponse.json({ ok: false, erro: 'Sem autorização.' }, { status: 401 });
  if (!temConfig()) return NextResponse.json({ ok: false, erro: 'WhatsApp não conectado.' });
  const inicio = Date.now();
  const bd = adminBd();
  let sabado = null;
  try {
    sabado = await disparaSabado(bd, new Date());
  } catch (e) {
    await falhou('disparo', `O envio de sábado falhou nesta rodada: ${descreveErro(e)}`);
  }
  try {
    const lotes = await continuaDisparos(bd, inicio + 50_000);
    return NextResponse.json({ ok: true, sabado, lotes });
  } catch (e) {
    await falhou('disparo', descreveErro(e));
    return NextResponse.json({ ok: false, erro: 'Os disparos não andaram nesta rodada.' }, { status: 500 });
  }
}
