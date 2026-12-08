/* Os nomes dos contatos pela base de alunos (08/12/2026, pedido do cliente: "essa é a
   nossa base de alunos que eu quero cadastrar o nome dos contatos já exatamente como tá
   aí"). Só a gestão. A tela lê o Excel no navegador e manda os números (já na chave com
   o 9) e os nomes; aqui tudo é conferido de novo.
   - conferir: diz quantas conversas trocam de nome, sem gravar nada.
   - salvar: a base inteira vira a coleção `contatos` (o id é a chave do número; quem
     saiu da planilha sai da base), as conversas do mesmo número ficam com o nome da
     planilha e o resumo vai para `config/base_de_nomes`.
   O GET devolve a lista para a Nova conversa, a quem atende.
   A conversa nova de um número da base nasce com o nome dela (garanteConversa). */
import { NextResponse } from 'next/server';
import type { Firestore, WriteBatch } from 'firebase-admin/firestore';
import { adminBd, quemChamou } from '@/lib/firebase/admin';
import { contatoValido, planoDosNomes } from '@/lib/dominio/nomes-dos-contatos';
import { ehGestao } from '@/lib/dominio/acessos';
import { descreveErro, falhou } from '@/lib/saude';
import type { Papel } from '@/lib/dominio/tipos';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const LIMITE = 5000;

interface Corpo { acao?: string; contatos?: { chave?: unknown; nome?: unknown }[] }

const recusa = (erro: string, status = 200) => NextResponse.json({ ok: false, erro }, { status });

/** Grava em lotes de 400 (o Firestore aceita 500 por lote). */
async function emLotes(bd: Firestore, itens: ((lote: WriteBatch) => void)[]) {
  for (let i = 0; i < itens.length; i += 400) {
    const lote = bd.batch();
    itens.slice(i, i + 400).forEach((faz) => faz(lote));
    await lote.commit();
  }
}

async function conversasDaEscola(bd: Firestore) {
  const snap = await bd.collection('conversas').select('waId', 'nome').get();
  return snap.docs.map((d) => ({ id: d.id, waId: String(d.get('waId') || ''), nome: String(d.get('nome') || '') }));
}

/** A lista para a Nova conversa: quem atende (todo mundo menos o professor) busca o aluno
    pelo nome em vez de digitar o celular (08/12/2026). Só nome e número. */
export async function GET(req: Request) {
  const quem = await quemChamou(req);
  if (!quem) return recusa('Faça login de novo.', 401);
  if (quem.papel === 'professor') return recusa('A lista dos alunos é de quem atende as conversas.', 403);
  try {
    const snap = await adminBd().collection('contatos').select('nome').get();
    const contatos = snap.docs
      .map((d) => ({ chave: d.id, nome: String(d.get('nome') || '') }))
      .filter((c) => c.nome)
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    return NextResponse.json({ ok: true, contatos });
  } catch (e) {
    await falhou('alunos', `Base de nomes dos contatos: ${descreveErro(e)}`);
    return recusa('Não consegui buscar a lista dos alunos agora.');
  }
}

export async function POST(req: Request) {
  const quem = await quemChamou(req);
  if (!quem) return recusa('Faça login de novo.', 401);
  if (!ehGestao(quem.papel as Papel)) return recusa('Só a administração muda a base de nomes.', 403);
  const corpo = (await req.json()) as Corpo;

  const brutos = Array.isArray(corpo.contatos) ? corpo.contatos : [];
  if (brutos.length > LIMITE) return recusa(`A planilha passa de ${LIMITE} números. Separe em partes menores.`);
  const porChave = new Map<string, string>();
  for (const b of brutos) {
    const c = contatoValido(b);
    if (c) porChave.set(c.chave, c.nome);
  }
  if (!porChave.size) return recusa('Nenhum número da planilha deu para usar. Confira as colunas Nome e Telefone.');
  const contatos = [...porChave].map(([chave, nome]) => ({ chave, nome }));

  const bd = adminBd();
  try {
    const conversas = await conversasDaEscola(bd);
    const plano = planoDosNomes(contatos, conversas);

    if (corpo.acao === 'conferir') {
      return NextResponse.json({
        ok: true, contatos: contatos.length, renomear: plano.renomear.length, exemplos: plano.renomear.slice(0, 30),
        iguais: plano.iguais, semConversa: plano.semConversa,
      });
    }
    if (corpo.acao !== 'salvar') return recusa('Ação desconhecida.', 400);

    const agora = new Date().toISOString();
    const antes = await bd.collection('contatos').select().get();
    const saem = antes.docs.filter((d) => !porChave.has(d.id));
    await emLotes(bd, [
      ...contatos.map(({ chave, nome }) => (lote: WriteBatch) =>
        lote.set(bd.doc(`contatos/${chave}`), { nome, atualizadoEm: agora, atualizadoPor: quem.nome })),
      ...saem.map((d) => (lote: WriteBatch) => lote.delete(d.ref)),
      ...plano.renomear.map((r) => (lote: WriteBatch) =>
        lote.update(bd.doc(`conversas/${r.id}`), { nome: r.para })),
    ]);
    await bd.doc('config/base_de_nomes').set({
      contatos: contatos.length, renomeadas: plano.renomear.length, em: agora, por: quem.nome,
    });
    return NextResponse.json({ ok: true, contatos: contatos.length, renomeadas: plano.renomear.length, sairam: saem.length });
  } catch (e) {
    await falhou('alunos', `Base de nomes dos contatos: ${descreveErro(e)}`);
    return recusa('Não consegui gravar agora. Tente de novo; o que já foi gravado não duplica.');
  }
}
