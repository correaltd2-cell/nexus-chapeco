/* Excluir uma conversa de vez (03/12/2026, pedido do cliente: "poder excluir as
   conversas também"). Só a gestão (podeExcluirConversa em dominio/acessos.ts).
   Sai do sistema: a conversa, todas as mensagens dela, as mensagens programadas, os
   arquivos (foto, áudio, documento) da pasta dela no Storage e a ligação de algum cartão.
   Não sai: nada no WhatsApp do contato (lá a conversa continua), o registro das provas
   do portal e o que o painel já somou. A próxima mensagem do contato abre conversa nova.
   Fica um registro sem conteúdo em `exclusoes` (quem, quando, quantas mensagens e o
   final do telefone), que só o servidor lê. */
import 'server-only';
import { FieldValue, type Firestore, type Query } from 'firebase-admin/firestore';
import { adminArquivos } from '@/lib/firebase/admin';
import type { Conversa } from '@/lib/dominio/tipos';

const LOTE = 400;

/** Apaga tudo o que a consulta acha, em lotes, e diz quantos foram. */
async function apagaTudo(bd: Firestore, consulta: Query) {
  let n = 0;
  for (let volta = 0; volta < 200; volta += 1) {
    const snap = await consulta.limit(LOTE).get();
    if (snap.empty) break;
    const b = bd.batch();
    snap.docs.forEach((d) => b.delete(d.ref));
    await b.commit();
    n += snap.size;
    if (snap.size < LOTE) break;
  }
  return n;
}

export interface ResultadoDaExclusao {
  mensagens: number;
  programadas: number;
  arquivos: number;
  /** o que não saiu, para a tela dizer e a saúde anotar */
  pendencia?: string;
}

export async function excluiConversa(
  bd: Firestore, c: Conversa, quem: { uid: string; nome: string },
): Promise<ResultadoDaExclusao> {
  const mensagens = await apagaTudo(bd, bd.collection('mensagens').where('conversaId', '==', c.id));
  const programadas = await apagaTudo(bd, bd.collection('agendadas').where('conversaId', '==', c.id));

  /* cartão de quadro ligado à conversa fica, só sem a ligação */
  const cartoes = await bd.collection('cartoes').where('conversaId', '==', c.id).get();
  if (!cartoes.empty) {
    const b = bd.batch();
    cartoes.docs.forEach((d) => b.update(d.ref, { conversaId: FieldValue.delete() }));
    await b.commit();
  }

  await bd.doc(`conversas/${c.id}`).delete();

  /* os arquivos por último: se o Storage falhar, a conversa já saiu e a tela diz o que ficou */
  let arquivos = 0;
  let pendencia: string | undefined;
  try {
    const balde = adminArquivos().bucket();
    const [lista] = await balde.getFiles({ prefix: `conversas/${c.id}/` });
    arquivos = lista.length;
    if (arquivos) await balde.deleteFiles({ prefix: `conversas/${c.id}/`, force: true });
  } catch (e) {
    pendencia = `Os arquivos da conversa não saíram do Storage: ${e instanceof Error ? e.message : String(e)}`;
  }

  const fone = (c.waId || '').replace(/\D/g, '');
  await bd.collection('exclusoes').add({
    tipo: 'conversa',
    conversaId: c.id,
    finalDoTelefone: fone.slice(-4),
    setor: c.setor || '',
    mensagens, programadas, arquivos,
    ...(pendencia ? { pendencia: pendencia.slice(0, 300) } : {}),
    quemUid: quem.uid,
    quemNome: quem.nome,
    em: new Date().toISOString(),
  });

  return { mensagens, programadas, arquivos, ...(pendencia ? { pendencia } : {}) };
}
