/* Quem manda mensagem pelo painel passa por aqui. A action grava, a Meta entrega.
   Qualquer pessoa ativa do time que vê a conversa pode chamar: é o atendente
   respondendo. Desde 08/12/2026 a Recepção não responde a conversa que está com outro
   setor (veSetor, a mesma conta da tela e das regras).
   Quatro jeitos de sair: texto livre, modelo aprovado, arquivo (foto, áudio, vídeo,
   documento) que o navegador já subiu para o Storage, na pasta da conversa, ou
   figurinha (da coleção da escola ou uma que chegou nesta conversa; 04/12/2026). */
import { NextResponse } from 'next/server';
import { adminArquivos, adminBd, quemChamou } from '@/lib/firebase/admin';
import { mandaFigurinha, mandaMidia, mandaTemplate, mandaTexto, sobeMidia, type RespostaEnvio } from '@/lib/whatsapp/cloud';
import { gravaSaidaDaEquipe } from '@/lib/whatsapp/envio';
import { assinaturaDe } from '@/lib/whatsapp/assinatura';
import { assinaTexto } from '@/lib/dominio/assinatura';
import { leModelo } from '@/lib/whatsapp/modelos';
import { limpaValor, preenche, quantasVariaveis } from '@/lib/dominio/modelos';
import { caminhoDaMidia, caminhoEhDaConversa, comoEnviar, nomeSeguro, previaDaMidia } from '@/lib/dominio/midia';
import { PREVIA_DA_FIGURINHA, caminhoEhDaColecao, infoDoWebp, problemaDaFigurinha } from '@/lib/dominio/figurinhas';
import { webmParaOgg } from '@/lib/dominio/ogg';
import { veSetor } from '@/lib/dominio/acessos';
import type { Conversa, Papel, Setor } from '@/lib/dominio/tipos';

export const dynamic = 'force-dynamic';

interface Corpo {
  conversaId?: string;
  texto?: string;                                         // o texto, ou a legenda do arquivo
  modelo?: string; valores?: string[];                    // modelo aprovado (id em `templates`)
  midia?: { caminho?: string; nome?: string; mime?: string }; // arquivo já no Storage
  figurinha?: { caminho?: string };                        // WebP da coleção ou desta conversa
}

const recusa = (erro: string, status = 200) => NextResponse.json({ ok: false, erro }, { status });

export async function POST(req: Request) {
  const quem = await quemChamou(req);
  if (!quem) return recusa('Faça login de novo.', 401);

  const corpo = (await req.json()) as Corpo;
  if (!corpo.conversaId) return recusa('Falta dizer qual conversa.', 400);

  const bd = adminBd();
  const snap = await bd.doc(`conversas/${corpo.conversaId}`).get();
  if (!snap.exists) return recusa('Conversa não encontrada.', 404);
  const conversa = snap.data() as Conversa;
  if (!veSetor(quem.papel as Papel, quem.setores as Setor[], conversa.setor)) {
    return recusa('Essa conversa está com um setor que você não atende. Ela volta para a sua lista quando passarem para você.', 403);
  }
  const legenda = (corpo.texto || '').trim();

  /* o modelo vem do banco, não do navegador: o texto gravado é o que a Meta aprovou */
  const modelo = corpo.modelo ? await leModelo(bd, corpo.modelo) : null;
  if (corpo.modelo && (!modelo || modelo.estado !== 'aprovado')) {
    return recusa('Esse modelo não está aprovado pela Meta. Confira em Configurações, Modelos de mensagem.');
  }
  const valores = (corpo.valores || []).map(limpaValor);
  if (modelo && (valores.length !== quantasVariaveis(modelo.corpo) || valores.some((v) => !v))) {
    return recusa('Preencha todos os campos do modelo antes de enviar.');
  }
  if (!modelo && !corpo.midia && !corpo.figurinha && !legenda) return recusa('Escreva a mensagem antes de enviar.', 400);

  /* o nome de quem envia vai em negrito em cima do texto e da legenda; modelo não */
  const assinatura = modelo || corpo.figurinha ? '' : await assinaturaDe(bd, quem.uid);
  let assinou = false;
  let resposta: RespostaEnvio;
  let texto: string;
  let previa: string;
  let anexo: Record<string, string | boolean> = {};

  if (modelo) {
    resposta = await mandaTemplate(conversa.waId, modelo.nome, modelo.idioma, valores);
    texto = preenche(modelo.corpo, valores);
    previa = texto;
  } else if (corpo.figurinha) {
    /* figurinha não leva assinatura nem legenda, como no WhatsApp */
    const origem = corpo.figurinha.caminho || '';
    if (!caminhoEhDaColecao(origem) && !caminhoEhDaConversa(origem, corpo.conversaId)) {
      return recusa('Essa figurinha não está num lugar que o sistema conhece.', 400);
    }
    const arquivo = adminArquivos().bucket().file(origem);
    const [existe] = await arquivo.exists();
    if (!existe) return recusa('Essa figurinha não está mais guardada. Escolha outra.');
    const [bytes] = await arquivo.download();
    const problema = problemaDaFigurinha(infoDoWebp(new Uint8Array(bytes)), bytes.length);
    if (problema) return recusa(problema);
    /* a conversa guarda a própria cópia: tirar da coleção depois não apaga o que saiu */
    let caminho = origem;
    if (!caminhoEhDaConversa(origem, corpo.conversaId)) {
      caminho = caminhoDaMidia(corpo.conversaId, `saida-${Date.now()}`, 'image/webp', 'figurinha.webp');
      await arquivo.copy(adminArquivos().bucket().file(caminho));
    }
    const subiu = await sobeMidia(bytes, 'image/webp', 'figurinha.webp');
    resposta = subiu.ok ? await mandaFigurinha(conversa.waId, subiu.id) : { ok: false, erro: subiu.erro };
    texto = '';
    previa = PREVIA_DA_FIGURINHA;
    anexo = { midiaPath: caminho, midiaMime: 'image/webp', figurinha: true };
  } else if (corpo.midia) {
    const caminho = corpo.midia.caminho || '';
    if (!caminhoEhDaConversa(caminho, corpo.conversaId)) return recusa('Esse arquivo não é desta conversa.', 400);
    const arquivo = adminArquivos().bucket().file(caminho);
    const [existe] = await arquivo.exists();
    if (!existe) return recusa('O arquivo não terminou de subir. Tente de novo.');
    const [[bytes], [info]] = await Promise.all([arquivo.download(), arquivo.getMetadata()]);
    const nome = corpo.midia.nome || caminho.split('/').pop() || 'arquivo';
    const como = comoEnviar(String(info.contentType || corpo.midia.mime || ''), bytes.length);
    if ('erro' in como) return recusa(como.erro);

    /* o áudio gravado no Chrome sai em WebM; a Meta só aceita o mesmo som dentro de OGG */
    let paraMeta: Uint8Array = bytes;
    let mimeMeta = como.mime;
    let nomeMeta = nomeSeguro(nome);
    if (como.mime === 'audio/webm') {
      const ogg = webmParaOgg(bytes);
      if (!ogg) return recusa('Não consegui preparar esse áudio para o WhatsApp. Grave de novo.');
      paraMeta = ogg; mimeMeta = 'audio/ogg'; nomeMeta = 'audio.ogg';
    }
    const subiu = await sobeMidia(paraMeta, mimeMeta, nomeMeta);
    const legendaAssinada = como.tipo === 'audio' ? '' : assinaTexto(legenda, assinatura);
    assinou = legendaAssinada !== legenda && Boolean(legendaAssinada);
    resposta = subiu.ok
      ? await mandaMidia(conversa.waId, como.tipo, subiu.id, { legenda: legendaAssinada, nome })
      : { ok: false, erro: subiu.erro };
    texto = como.tipo === 'audio' ? '' : legenda;
    previa = previaDaMidia(como.mime, nome, texto);
    anexo = { midiaPath: caminho, midiaMime: como.mime, ...(como.tipo === 'document' ? { midiaNome: nome } : {}) };
  } else {
    const assinado = assinaTexto(legenda, assinatura);
    assinou = assinado !== legenda;
    resposta = await mandaTexto(conversa.waId, assinado);
    texto = legenda;
    previa = texto;
  }

  await gravaSaidaDaEquipe(bd, corpo.conversaId, conversa, {
    autorNome: quem.nome, texto, previa, resposta, anexo,
    modelo: modelo ? { nome: modelo.nome, respostas: modelo.respostas } : null,
    ...(assinou ? { assinadaComo: assinatura } : {}),
  });

  if (!resposta.ok) return recusa(resposta.erro || 'A Meta recusou o envio.');
  return NextResponse.json({ ok: true, waMessageId: resposta.waMessageId });
}
