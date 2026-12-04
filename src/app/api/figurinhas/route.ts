/* A coleção de figurinhas da escola (04/12/2026): salvar uma que chegou numa conversa,
   registrar uma criada na tela e tirar da coleção. A lista mora em config/figurinhas,
   que pelo banco só a gestão escreve; por isso a equipe passa por aqui. O arquivo fica
   em figurinhas/ no Storage. Toda figurinha é conferida antes de entrar: WebP de 512
   por 512, até 100 KB parada ou 500 KB animada (o que a Meta aceita). */
import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { adminArquivos, adminBd, quemChamou } from '@/lib/firebase/admin';
import {
  ID_DAS_FIGURINHAS, LIMITE_DA_COLECAO, caminhoDaColecao, caminhoEhDaColecao, comFigurinha, infoDoWebp, leFigurinhas,
  problemaDaFigurinha, semFigurinha,
} from '@/lib/dominio/figurinhas';
import { podeCuidarDasRespostas } from '@/lib/dominio/respostas';
import { descreveErro, falhou } from '@/lib/saude';
import type { Papel } from '@/lib/dominio/tipos';

export const dynamic = 'force-dynamic';

const erro = (texto: string, status = 400) => NextResponse.json({ ok: false, erro: texto }, { status });
/* a figurinha que chegou mora na pasta da conversa */
const daConversa = (c: string) => /^conversas\/[\w-]+\/[\w.-]+\.webp$/.test(c) && !c.includes('..');

export async function POST(req: Request) {
  const quem = await quemChamou(req);
  if (!quem) return erro('Faça login de novo.', 401);
  if (!podeCuidarDasRespostas(quem.papel as Papel)) return erro('Seu acesso não mexe nas figurinhas.', 403);
  const corpo = (await req.json().catch(() => ({}))) as { acao?: string; caminho?: string; id?: string };
  const bd = adminBd();
  const ref = bd.doc(`config/${ID_DAS_FIGURINHAS}`);
  const balde = adminArquivos().bucket();

  try {
    if (corpo.acao === 'tirar') {
      const id = String(corpo.id || '');
      const tirada = await bd.runTransaction(async (t) => {
        const lista = leFigurinhas((await t.get(ref)).data() as { itens?: unknown } | undefined);
        const achada = lista.find((f) => f.id === id);
        if (!achada) return null;
        t.set(ref, { itens: semFigurinha(lista, id), atualizadoPor: quem.nome, atualizadoEm: new Date().toISOString() });
        return achada;
      });
      if (!tirada) return erro('Essa figurinha já não está na coleção.');
      /* o que já saiu nas conversas tem cópia lá: apagar daqui não estraga a conversa */
      await balde.file(tirada.caminho).delete().catch(() => undefined);
      return NextResponse.json({ ok: true });
    }

    if (corpo.acao !== 'salvar') return erro('Não entendi o que fazer.');
    const origem = String(corpo.caminho || '');
    const novaDaTela = caminhoEhDaColecao(origem);
    if (!novaDaTela && !daConversa(origem)) return erro('Essa figurinha não está num lugar que o sistema conhece.');
    const arquivo = balde.file(origem);
    const [existe] = await arquivo.exists();
    if (!existe) return erro('A figurinha não terminou de subir. Tente de novo.');
    const [bytes] = await arquivo.download();
    const info = infoDoWebp(new Uint8Array(bytes));
    const problema = problemaDaFigurinha(info, bytes.length);
    if (problema) {
      if (novaDaTela) await arquivo.delete().catch(() => undefined);
      return erro(problema);
    }

    /* a que chegou numa conversa ganha cópia na coleção (se a conversa for excluída, a
       figurinha continua), com o nome tirado do conteúdo: salvar a mesma duas vezes não
       duplica */
    const id = novaDaTela
      ? origem.slice('figurinhas/'.length, -'.webp'.length)
      : createHash('sha1').update(bytes).digest('hex').slice(0, 16);
    const caminho = novaDaTela ? origem : caminhoDaColecao(id);
    if (!novaDaTela) await arquivo.copy(balde.file(caminho));
    const coube = await bd.runTransaction(async (t) => {
      const lista = leFigurinhas((await t.get(ref)).data() as { itens?: unknown } | undefined);
      const nova = comFigurinha(lista, {
        id, caminho, ...(info?.animada ? { animada: true } : {}), salvaPor: quem.nome, salvaEm: new Date().toISOString(),
      });
      if (!nova) return false;
      if (nova !== lista) t.set(ref, { itens: nova, atualizadoPor: quem.nome, atualizadoEm: new Date().toISOString() });
      return true;
    });
    if (!coube) {
      await balde.file(caminho).delete().catch(() => undefined);
      return erro(`A coleção tem ${LIMITE_DA_COLECAO} figurinhas. Tire alguma que ninguém usa antes de salvar outra.`);
    }
    return NextResponse.json({ ok: true, id, caminho });
  } catch (e) {
    await falhou('colecao', `figurinhas: ${descreveErro(e)}`);
    return erro('Não consegui salvar a figurinha agora. Tente de novo.', 500);
  }
}
