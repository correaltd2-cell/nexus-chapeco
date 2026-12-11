/* Qual versão do sistema está no ar (11/12/2026). A tela compara com a dela
   (componentes/nova-versao.tsx) e pede para atualizar quando ficou para trás. É o commit
   da publicação, que não é segredo (o repositório é público); sem login, como /api/saude. */
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export function GET() {
  return NextResponse.json({ versao: process.env.NEXT_PUBLIC_VERSAO || '' }, { headers: { 'cache-control': 'no-store' } });
}
