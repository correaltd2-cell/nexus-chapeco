/* Os Disparos (03/12/2026): criar o disparo, mandar o próximo lote, parar e retomar. Só
   a gestão e a recepção. O que cada passo faz: src/lib/disparos.ts. */
import { NextResponse } from 'next/server';
import { adminBd, quemChamou } from '@/lib/firebase/admin';
import { criaDisparo, mandaLote, mudaDisparo } from '@/lib/disparos';
import { podeDisparar } from '@/lib/dominio/disparos';
import { descreveErro, falhou } from '@/lib/saude';
import type { Papel } from '@/lib/dominio/tipos';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const erro = (texto: string, status = 400) => NextResponse.json({ ok: false, erro: texto }, { status });

interface Pedido {
  acao?: 'criar' | 'lote' | 'parar' | 'retomar';
  id?: string;
  listaIds?: string[];
  assunto?: string;
  arquivo?: { caminho?: string; nome?: string };
}

export async function POST(req: Request) {
  const quem = await quemChamou(req);
  if (!quem) return erro('Faça login de novo.', 401);
  if (!podeDisparar(quem.papel as Papel)) return erro('Só a recepção e a administração fazem disparos.', 403);
  const p = (await req.json().catch(() => ({}))) as Pedido;

  try {
    const bd = adminBd();
    if (p.acao === 'criar') {
      const r = await criaDisparo(bd, {
        listaIds: Array.isArray(p.listaIds) ? p.listaIds.map(String) : [],
        assunto: String(p.assunto || ''),
        arquivo: { caminho: String(p.arquivo?.caminho || ''), nome: String(p.arquivo?.nome || 'material.pdf') },
        quem: { uid: quem.uid, nome: quem.nome || 'Equipe' },
      });
      return r.ok ? NextResponse.json(r) : erro(r.erro);
    }
    if (p.acao === 'lote') {
      const r = await mandaLote(bd, String(p.id || ''));
      return r.ok ? NextResponse.json(r) : erro(r.erro);
    }
    if (p.acao === 'parar' || p.acao === 'retomar') {
      const r = await mudaDisparo(bd, String(p.id || ''), p.acao === 'parar' ? 'parado' : 'enviando');
      return r.ok ? NextResponse.json(r) : erro(r.erro);
    }
    return erro('Pedido sem ação.');
  } catch (e) {
    await falhou('disparo', descreveErro(e));
    return erro('O disparo não andou agora. Tente de novo em um minuto; quem já recebeu não recebe de novo.', 500);
  }
}
