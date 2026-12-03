/* O relógio da IA em modo leitura (03/12/2026). A Vercel chama de 5 em 5 minutos
   (vercel.json) com o CRON_SECRET; a IA lê as conversas paradas e grava assunto,
   situação, pendência e nota do atendimento, que o Painel soma. Nunca fala com o
   contato. Sem ANTHROPIC_API_KEY não faz nada. */
import { NextResponse } from 'next/server';
import { adminBd, ehChamadaDeServico } from '@/lib/firebase/admin';
import { rodaLeitura } from '@/lib/leitura-servidor';
import { descreveErro, falhou } from '@/lib/saude';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(req: Request) {
  if (!ehChamadaDeServico(req)) {
    return NextResponse.json({ ok: false, erro: 'Sem autorização.' }, { status: 401 });
  }
  try {
    const feito = await rodaLeitura(adminBd());
    return NextResponse.json({ ok: true, ...feito });
  } catch (e) {
    await falhou('ia', `A leitura das conversas falhou: ${descreveErro(e)}`);
    return NextResponse.json({ ok: false, erro: 'A leitura falhou nesta rodada.' }, { status: 500 });
  }
}
