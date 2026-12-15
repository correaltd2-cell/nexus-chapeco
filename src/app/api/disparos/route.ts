/* Os Disparos (03/12/2026): criar o disparo, mandar o próximo lote, parar e retomar. Só
   a gestão e a recepção. O que cada passo faz: src/lib/disparos.ts.
   Desde 04/12/2026, o envio de sábado: `sabado` liga, pausa e escolhe listas e hora;
   `semana` põe ou tira o PDF de um sábado e pula ou não aquele sábado; `sabadoAgora`
   manda na hora o sábado que não saiu. Gravam em config/disparo_sabado, que no banco
   só a gestão escreve: por isso passam por aqui, com a conferência de podeDisparar.
   Desde 15/12/2026 o `criar` aceita, no lugar do PDF, `modelo` (o id de outro modelo
   aprovado e os campos): o aviso das férias, por exemplo. */
import { NextResponse } from 'next/server';
import { adminBd, quemChamou } from '@/lib/firebase/admin';
import { criaDisparo, disparaSabado, mandaLote, mudaDisparo, mudaSemana, programaSabado } from '@/lib/disparos';
import { podeDisparar } from '@/lib/dominio/disparos';
import { descreveErro, falhou } from '@/lib/saude';
import type { Papel } from '@/lib/dominio/tipos';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const erro = (texto: string, status = 400) => NextResponse.json({ ok: false, erro: texto }, { status });

interface Pedido {
  acao?: 'criar' | 'lote' | 'parar' | 'retomar' | 'sabado' | 'semana' | 'sabadoAgora';
  id?: string;
  listaIds?: string[];
  assunto?: string;
  arquivo?: { caminho?: string; nome?: string };
  modelo?: { id?: string; valores?: unknown[] };
  ligado?: boolean;
  hora?: string;
  semana?: string;
  pdf?: { caminho?: string; nome?: string } | null;
  pular?: boolean;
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
        ...(p.modelo
          ? { modelo: { id: String(p.modelo.id || ''), valores: Array.isArray(p.modelo.valores) ? p.modelo.valores.map((v) => String(v ?? '')) : [] } }
          : { arquivo: { caminho: String(p.arquivo?.caminho || ''), nome: String(p.arquivo?.nome || 'material.pdf') } }),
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
    const eu = { uid: quem.uid, nome: quem.nome || 'Equipe' };
    if (p.acao === 'sabado') {
      const r = await programaSabado(bd, {
        ligado: p.ligado === true,
        hora: String(p.hora || ''),
        listaIds: Array.isArray(p.listaIds) ? p.listaIds.map(String) : [],
        assunto: String(p.assunto || ''),
        quem: eu,
      });
      return r.ok ? NextResponse.json({ ok: true }) : erro(r.erro);
    }
    if (p.acao === 'semana') {
      const r = await mudaSemana(bd, {
        semana: String(p.semana || ''),
        pdf: p.pdf === null ? null : p.pdf ? { caminho: String(p.pdf.caminho || ''), nome: String(p.pdf.nome || 'material.pdf') } : undefined,
        ...(typeof p.pular === 'boolean' ? { pular: p.pular } : {}),
        quem: eu,
      });
      return r.ok ? NextResponse.json({ ok: true }) : erro(r.erro);
    }
    if (p.acao === 'sabadoAgora') {
      const r = await disparaSabado(bd, new Date(), { semana: String(p.semana || ''), quem: eu });
      if (r?.estado === 'enviado' && r.disparoId) return NextResponse.json({ ok: true, id: r.disparoId });
      if (r?.estado === 'criando') return erro('Esse sábado já está saindo. Acompanhe embaixo, na semana.');
      return erro(r?.motivo || 'O envio de sábado não começou. Confira o PDF e as listas.');
    }
    return erro('Pedido sem ação.');
  } catch (e) {
    await falhou('disparo', descreveErro(e));
    return erro('O disparo não andou agora. Tente de novo em um minuto; quem já recebeu não recebe de novo.', 500);
  }
}
