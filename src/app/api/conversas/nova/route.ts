/* Chamar um contato que ainda não escreveu para a escola (08/12/2026, pedido do cliente:
   "chamar um contato novo com o template aprovado... que fique ali na caixa de entrada").
   Sem janela de 24 horas aberta, só sai modelo aprovado pela Meta. O modelo sai primeiro;
   só depois de a Meta aceitar a conversa nasce, com o wa_id que ela devolve (é o mesmo que
   o webhook manda quando o contato responder), no setor escolhido e com a etapa "gente":
   a resposta do contato vai para quem chamou, sem o menu do atendimento automático.
   Número que já tem conversa recebe o modelo nela, sem abrir outra. Desde 11/12/2026 isso
   vale também quando ela está com um setor que a pessoa não atende (pedido do cliente: "a
   recepção tem que estar autorizada para conseguir mandar mensagem a qualquer momento para
   o aluno, mesmo que esteja em outro setor"): o modelo sai e entra na conversa, que fica
   onde está, e a resposta diz o setor (foraDaLista) para a tela não tentar abrir o que a
   pessoa não lê (veSetor, a mesma conta da tela e das regras). Mandar modelo não mostra
   nada da conversa. Ainda em 11/12/2026 (pedido do cliente: "o Natan mandou, só que a
   conversa foi parar na recepção. Quando é um setor específico que envia, não dá pra ficar
   no setor?"): quem chama de um setor específico traz a conversa para ele, e só a
   Recepção deixa a conversa onde está (setorDaChamada em dominio/contato.ts). */
import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminBd, quemChamou } from '@/lib/firebase/admin';
import { mandaTemplate } from '@/lib/whatsapp/cloud';
import { gravaSaidaDaEquipe } from '@/lib/whatsapp/envio';
import { nomeDaBase } from '@/lib/whatsapp/recebimento';
import { leModelo } from '@/lib/whatsapp/modelos';
import { limpaValor, preenche, quantasVariaveis } from '@/lib/dominio/modelos';
import { celularParaChamar, setorDaChamada, variantesDoTelefone } from '@/lib/dominio/contato';
import { celularDaPlanilha } from '@/lib/dominio/disparos';
import { NOME_SETOR, SETOR_COM_ARTIGO, SETORES, veSetor } from '@/lib/dominio/acessos';
import { descreveErro, falhou } from '@/lib/saude';
import type { Conversa, Papel, Setor } from '@/lib/dominio/tipos';

export const dynamic = 'force-dynamic';

interface Corpo {
  telefone?: string;
  nome?: string;
  setor?: string;
  modelo?: string;
  valores?: string[];
}

const recusa = (erro: string, status = 200) => NextResponse.json({ ok: false, erro }, { status });

export async function POST(req: Request) {
  const quem = await quemChamou(req);
  if (!quem) return recusa('Faça login de novo.', 401);
  const corpo = (await req.json()) as Corpo;

  const telefone = celularParaChamar(corpo.telefone || '');
  if (!telefone) return recusa('Escreva o celular com DDD, por exemplo (49) 99123-4567.');
  const setor = (SETORES as readonly string[]).includes(corpo.setor || '') ? corpo.setor as Setor : 'recepcao';
  if (!veSetor(quem.papel as Papel, quem.setores as Setor[], setor)) {
    return recusa(`Você não atende ${NOME_SETOR[setor]}. Escolha um setor que é seu.`, 403);
  }
  const nome = (corpo.nome || '').trim().slice(0, 80);

  const bd = adminBd();
  /* o modelo vem do banco, não do navegador: o texto gravado é o que a Meta aprovou */
  const modelo = corpo.modelo ? await leModelo(bd, corpo.modelo) : null;
  if (!modelo || modelo.estado !== 'aprovado') {
    return recusa('Esse modelo não está aprovado pela Meta. Confira em Configurações, Modelos de mensagem.');
  }
  const valores = (corpo.valores || []).map(limpaValor);
  if (valores.length !== quantasVariaveis(modelo.corpo) || valores.some((v) => !v)) {
    return recusa('Preencha todos os campos do modelo antes de enviar.');
  }

  /* o número já conversa com a escola (com ou sem o 9): o modelo vai na conversa dele */
  const achada = await bd.collection('conversas').where('waId', 'in', variantesDoTelefone(telefone)).limit(1).get();
  const existente = achada.empty ? null : { ...(achada.docs[0].data() as Conversa), id: achada.docs[0].id };
  /* para onde a conversa vai: o setor de quem chama, ou, se é a Recepção, onde ela já está */
  const destino = setorDaChamada(existente, setor);
  const trouxe = Boolean(existente && existente.setor !== destino);
  /* fica com um setor que a pessoa não atende: o modelo vai nela mesmo assim */
  const foraDaLista = existente && !veSetor(quem.papel as Papel, quem.setores as Setor[], destino)
    ? SETOR_COM_ARTIGO[destino] : '';

  const resposta = await mandaTemplate(existente ? existente.waId : telefone, modelo.nome, modelo.idioma, valores);
  /* conversa nova só nasce quando a Meta aceita: número errado não deixa conversa vazia */
  if (!resposta.ok && !existente) return recusa(resposta.erro || 'A Meta recusou o envio. Confira o número.');

  const texto = preenche(modelo.corpo, valores);
  try {
    let conversaId = existente?.id || '';
    let conversa = existente as Conversa | null;
    if (existente && trouxe && resposta.ok) {
      /* a resposta do aluno chega em quem chamou; o 2 h de volta à Recepção não vale,
         porque quem falou por último foi a escola */
      await bd.doc(`conversas/${existente.id}`).update({ setor: destino, aguardandoSetorDesde: FieldValue.delete() });
      await bd.collection('mensagens').add({
        conversaId: existente.id, direcao: 'saida', autor: 'sistema', autorNome: 'Sistema',
        texto: `${quem.nome || 'Alguém do time'} chamou pelo modelo e passou a conversa para ${SETOR_COM_ARTIGO[destino]}.`,
        criadaEm: new Date().toISOString(),
      });
    }
    if (!existente) {
      const agora = new Date().toISOString();
      const waId = resposta.waId || telefone;
      const dados = {
        waId,
        /* sem nome digitado, vale o da base de alunos (com ou sem o 9) */
        nome: nome || (await nomeDaBase(bd, waId)) || celularDaPlanilha(waId),
        alunoId: null,
        setor,
        estado: 'aberta',
        agenteAtivo: false,
        naoLidas: 0,
        etiquetas: [],
        ultimaEm: agora,
        ultimaPreviaTexto: '',
        /* quem chamou é gente: a resposta do contato vai para ela, sem o menu */
        etapa: 'gente',
        chamadaPor: quem.nome,
        criadaEm: agora,
      };
      conversaId = (await bd.collection('conversas').add(dados)).id;
      conversa = { id: conversaId, ...dados } as unknown as Conversa;
    }
    await gravaSaidaDaEquipe(bd, conversaId, conversa as Conversa, {
      autorNome: quem.nome, texto, previa: texto, resposta,
      modelo: { nome: modelo.nome, respostas: modelo.respostas },
    });
    if (!resposta.ok) return recusa(resposta.erro || 'A Meta recusou o envio.');
    return NextResponse.json({
      ok: true, conversaId: foraDaLista ? '' : conversaId, existia: Boolean(existente),
      ...(foraDaLista ? { foraDaLista } : {}),
      /* a tela antiga ignora "trouxe" e abre a conversa do mesmo jeito */
      ...(trouxe && !foraDaLista ? { trouxe: SETOR_COM_ARTIGO[destino] } : {}),
    });
  } catch (e) {
    await falhou('envio', `Nova conversa: o modelo saiu, mas não gravou na conversa: ${descreveErro(e)}`);
    return recusa(foraDaLista
      ? `O modelo saiu, mas não consegui gravar na conversa, que está com ${foraDaLista}.`
      : 'O modelo saiu, mas não consegui abrir a conversa. Ela aparece quando o contato responder.');
  }
}
