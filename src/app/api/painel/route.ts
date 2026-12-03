/* Os números do Painel do atendimento (dominio/painel.ts). As contas rodam aqui, no
   servidor, porque 30 dias de mensagens são milhares de documentos: o servidor lê só os
   campos que a conta usa e devolve o resultado pronto. Só a gestão (admin e gestor). */
import { NextResponse } from 'next/server';
import { adminBd, quemChamou } from '@/lib/firebase/admin';
import { modulosDoPapel } from '@/lib/dominio/acessos';
import { leAutomatico, type ConfigAutomatico } from '@/lib/dominio/automatico';
import { inicioDoPeriodo, montaPainel, type ConversaDoPainel, type MensagemDoPainel, type Periodo } from '@/lib/dominio/painel';
import type { Papel } from '@/lib/dominio/tipos';
import { descreveErro, falhou } from '@/lib/saude';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const erro = (texto: string, status = 400) => NextResponse.json({ ok: false, erro: texto }, { status });

export async function GET(req: Request) {
  const quem = await quemChamou(req);
  if (!quem) return erro('Faça login de novo.', 401);
  if (!modulosDoPapel(quem.papel as Papel).includes('painel')) return erro('O Painel é da gestão.', 403);
  const p = new URL(req.url).searchParams.get('periodo');
  const periodo: Periodo = p === 'hoje' || p === '30d' ? p : '7d';
  const agora = new Date();
  const desde = inicioDoPeriodo(periodo, agora).toISOString();
  try {
    const bd = adminBd();
    const [cfg, conversas, mensagens] = await Promise.all([
      bd.doc('config/automatico').get(),
      bd.collection('conversas').where('ultimaEm', '>=', desde)
        .select('nome', 'setor', 'estado', 'ultimaEm', 'criadaEm', 'encerradaEm', 'aguardandoDesde', 'analise').get(),
      bd.collection('mensagens').where('criadaEm', '>=', desde)
        .select('conversaId', 'direcao', 'autor', 'autorNome', 'assinadaComo', 'criadaEm', 'disparoId').get(),
    ]);
    const faixas = leAutomatico(cfg.data() as Partial<ConfigAutomatico> | undefined).faixas;
    const painel = montaPainel(
      mensagens.docs.map((d) => d.data() as MensagemDoPainel),
      conversas.docs.map((d) => ({ id: d.id, ...d.data() }) as ConversaDoPainel),
      faixas, { desde, ate: agora.toISOString() }, agora,
    );
    return NextResponse.json({ ok: true, painel, faixas, desde, geradoEm: agora.toISOString() });
  } catch (e) {
    await falhou('painel', `O Painel não conseguiu ler o banco: ${descreveErro(e)}`);
    return erro('Não consegui montar o Painel agora. Tente de novo em instantes.', 500);
  }
}
