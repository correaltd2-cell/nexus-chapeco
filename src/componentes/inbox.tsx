'use client';
/* O atendimento. Arranjo de aplicativo de mensagens de proposito: o time ja sabe usar.
   Le do Firestore em tempo real; manda pela rota /api/whatsapp/enviar, que é quem
   tem o segredo. */
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { assina, assinaFiltro, atualiza, cria, modoDemo } from '@/lib/dados/fonte';
import { assinaConversas } from '@/lib/dados/conversas';
import { useSessao } from '@/componentes/sessao';
import { Ic } from '@/componentes/icones';
import PainelContato from '@/componentes/painel-contato';
import { SetorTag } from '@/componentes/setor';
import Logo from '@/componentes/logo';
import { usePainelRecolhido } from '@/componentes/painel-recolhido';
import { horaConhecida, useAgora } from '@/componentes/relogio';
import { EscolheModelo } from '@/componentes/modelos';
import { NovaConversa } from '@/componentes/nova-conversa';
import { CartoesNaBolha } from '@/componentes/cartao-de-contato';
import { avisa } from '@/componentes/aviso';
import AulasNaConversa from '@/componentes/aulas-na-conversa';
import { useCadastros } from '@/componentes/agenda/dados';
import { leAtendimento } from '@/lib/dominio/config';
import { nomeDaAssinatura } from '@/lib/dominio/assinatura';
import { Cronometro, MidiaNaBolha, PreviaDoAnexo, useGravador } from '@/componentes/midia';
import { marcaConversaNaTela } from '@/componentes/avisos';
import { PainelDeEmojis, SeletorDeEmojis, useColecaoDeFigurinhas } from '@/componentes/emojis';
import { JanelaDeRespostas, MenuDeRespostas } from '@/componentes/respostas-rapidas';
import {
  ID_DAS_RESPOSTAS, aplicaResposta, consultaNoRascunho, filtraRespostas, leRespostas, podeCuidarDasRespostas,
  preencheResposta, primeiroNomeDoContato, type RespostaRapida,
} from '@/lib/dominio/respostas';
import { insereNoCursor, soEmojis } from '@/lib/dominio/emojis';
import { ID_DAS_FIGURINHAS, PREVIA_DA_FIGURINHA, leFigurinhas } from '@/lib/dominio/figurinhas';
import { ref as refArquivo, uploadBytes } from 'firebase/storage';
import { arquivos } from '@/lib/firebase/cliente';
import { caminhoDaMidia, comoEnviar, previaDaMidia } from '@/lib/dominio/midia';
import { preenche, type ModeloParaEnviar } from '@/lib/dominio/modelos';
import { abrirMarcaLida, AGENDA_LIGADA, NOME_CURTO_SETOR, SETORES, veSetor } from '@/lib/dominio/acessos';
import {
  buscaCasou, detalheDaSituacao, etiquetasEmUso, passaNaEtiqueta, passaNoFiltro, passaNoSetor, type Filtro,
} from '@/lib/dominio/conversas';
import { corDaEtiqueta } from '@/lib/dominio/quadros';
import { emojisDaBandeja, proximaReacao, resumoDasReacoes, type Reacoes } from '@/lib/dominio/reacoes';
import {
  corta, diaPorExtenso, hora, iniciais, janelaAberta, mesmoDia, paraCampoDeHora, quando, tomDoNome,
} from '@/lib/dominio/formato';
import type { Conversa, Mensagem, MensagemAgendada, Setor } from '@/lib/dominio/tipos';
import { useFicaNoFim } from '@/componentes/fica-no-fim';

function Avatar({ nome, foto, c }: { nome: string; foto?: string; c?: string }) {
  const classe = ['av', c, !foto && tomDoNome(nome)].filter(Boolean).join(' ');
  return (
    <span className={classe} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {foto ? <img src={foto} alt="" /> : iniciais(nome)}
    </span>
  );
}

function Ticks({ m }: { m: Mensagem }) {
  if (m.direcao !== 'saida') return null;
  if (m.falhouEm) return <span className="tk-x" title={m.falhaMotivo || 'não entregue'} aria-label="não entregue">!</span>;
  const lido = Boolean(m.lidoEm);
  return (
    <svg className={lido ? 'tk lido' : 'tk'} viewBox="0 0 15 11" role="img"
         aria-label={lido ? 'lida' : m.entregueEm ? 'entregue' : 'enviada'}>
      <path d="M1 6.5l3 3 6-7.5" />
      {(lido || m.entregueEm) && <path d="M6.8 8.7l.8.8 6-7.5" />}
    </svg>
  );
}

export default function Inbox() {
  const { perfil, usuario } = useSessao();
  /* /conversas?conversa=ID abre essa conversa: é o link do cartão no quadro, da tela de
     aulas e do aviso que chega no celular do coordenador */
  const parametros = useSearchParams();
  const pedida = parametros.get('conversa');
  const [pedidaVista, setPedidaVista] = useState(pedida);
  /* /conversas?chamar=5549...&nome=... abre a Nova conversa preenchida: é o Chamar do
     contato mandado no chat interno (09/12/2026) */
  const chamar = parametros.get('chamar');
  const [chamarVisto, setChamarVisto] = useState<string | null>(null);
  const [conversas, setConversas] = useState<Conversa[]>([]);
  const [daConversa, setDaConversa] = useState<{ conversa: string; itens: Mensagem[] }>({ conversa: '', itens: [] });
  const [abertaId, setAbertaId] = useState<string | null>(pedida);
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [etiqueta, setEtiqueta] = useState<string | null>(null);
  const [setor, setSetor] = useState<Setor | null>(null);
  const [filtroAberto, setFiltroAberto] = useState(false);
  const [busca, setBusca] = useState('');
  const [rascunho, setRascunho] = useState('');
  const [emojis, setEmojis] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState('');
  /* a mensagem com a bandeja de reações aberta (08/12/2026) */
  const [reagindo, setReagindo] = useState<string | null>(null);
  /* o "+" da bandeja abre todos os emojis, como no WhatsApp (08/12/2026) */
  const [rxTodos, setRxTodos] = useState(false);
  const bandejaDe = (id: string | null) => { setReagindo(id); setRxTodos(false); };
  /* no celular e na tela estreita: a conversa por cima da lista, e o painel por cima
     da conversa. Vem do estado, e nao de classe posta a mao no HTML: o React reescreve
     o className a cada mudanca e apagava a classe, e o primeiro toque se perdia. */
  const [naConversa, setNaConversa] = useState(Boolean(pedida));
  const [painel, setPainel] = useState(false);
  const [recolhido, setRecolhido] = usePainelRecolhido();
  const [agendadas, setAgendadas] = useState<MensagemAgendada[]>([]);
  const [programando, setProgramando] = useState(false);
  const [escolhendoModelo, setEscolhendoModelo] = useState(false);
  /* a Nova conversa aberta; com `inicial`, já vem com o número e o nome de um cartão de contato */
  const [chamandoNovo, setChamandoNovo] = useState<{ inicial?: { numero: string; nome: string } } | null>(null);
  /* o modelo que a agenda pediu, já preenchido (janela fechada) */
  const [modeloInicial, setModeloInicial] = useState<{ nome: string; valores: string[] } | null>(null);
  /* o atalho das aulas fica aberto só na conversa em que foi aberto */
  const [atalhoDe, setAtalhoDe] = useState<string | null>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  /* o "/" das respostas rápidas: onde está o cursor, qual opção está acesa, se a pessoa
     fechou a lista com Esc (ela volta quando o texto muda) e o cadastro aberto */
  const [cursor, setCursor] = useState(0);
  const [menuIdx, setMenuIdx] = useState(0);
  const [fechouMenu, setFechouMenu] = useState(false);
  const [gerindo, setGerindo] = useState<{ novo?: string } | null>(null);
  const cad = useCadastros();
  /* a assinatura: o campo mostra com que nome a mensagem vai sair */
  const [configs, setConfigs] = useState<Record<string, unknown>[]>([]);
  useEffect(() => assina('config', (d) => setConfigs(d as Record<string, unknown>[])), []);
  const assinarLigado = leAtendimento(configs.find((c) => c.id === 'atendimento') as Parameters<typeof leAtendimento>[0]).assinarMensagens;
  const assinadoComo = assinarLigado && perfil ? nomeDaAssinatura(perfil) : '';
  const respostas = useMemo(
    () => leRespostas(configs.find((c) => c.id === ID_DAS_RESPOSTAS) as { itens?: unknown } | undefined), [configs]);
  const colecao = useMemo(
    () => leFigurinhas(configs.find((c) => c.id === ID_DAS_FIGURINHAS) as { itens?: unknown } | undefined), [configs]);
  const podeGuardar = podeCuidarDasRespostas(perfil?.papel);
  const figurinhas = useColecaoDeFigurinhas(colecao);
  const [anexo, setAnexo] = useState<File | null>(null);
  const seletor = useRef<HTMLInputElement>(null);
  /* o áudio gravado sai sozinho quando a pessoa toca em enviar (quem envia é o
     enviaArquivo, lá embaixo; o ref liga os dois sem depender da ordem) */
  const aoGravar = useRef<(arquivo: File) => void>(() => undefined);
  const gravador = useGravador((arquivo) => aoGravar.current(arquivo), (motivo) => setAviso(motivo));
  const cancelaGravacao = gravador.cancela;
  const agora = useAgora();
  const [progTexto, setProgTexto] = useState('');
  const [progQuando, setProgQuando] = useState('');
  const rolo = useRef<HTMLDivElement>(null);
  const [confirmaEncerrar, setConfirmaEncerrar] = useState<string | null>(null);
  const [encerrando, setEncerrando] = useState(false);

  /* quem está lendo a conversa não precisa de som avisando que ela mexeu */
  useEffect(() => {
    marcaConversaNaTela(abertaId);
    return () => marcaConversaNaTela(null);
  }, [abertaId]);

  /* o link mudou com a tela aberta: abre a conversa nova */
  if (pedida !== pedidaVista) {
    setPedidaVista(pedida);
    if (pedida) { setAbertaId(pedida); setNaConversa(true); setPainel(false); }
  }
  if (chamar && chamar !== chamarVisto) {
    setChamarVisto(chamar);
    setChamandoNovo({ inicial: { numero: chamar, nome: parametros.get('nome') || '' } });
  }

  /* lista de conversas, em tempo real: a gestão pede todas; a Recepção e a coordenação,
     só as dos setores que atendem (o banco recusa a consulta que poderia trazer as outras).
     A conversa aberta que passa para outro setor sai da lista e fecha (08/12/2026): a
     Recepção não fica olhando a conversa que já está com o Financeiro. */
  const papel = perfil?.papel;
  const setoresDoPerfil = (perfil?.setores || []).join();
  const abertaAgora = useRef<string | null>(null);
  useEffect(() => { abertaAgora.current = abertaId; }, [abertaId]);
  useEffect(() => {
    const setores = setoresDoPerfil ? (setoresDoPerfil.split(',') as Setor[]) : [];
    const veTodas = papel === 'admin' || papel === 'gestor';
    let antes = new Set<string>();
    return assinaConversas(papel ? { papel, setores } : null, (docs) => {
      const lista = (docs as unknown as Conversa[]).slice()
        .sort((a, b) => (b.ultimaEm || '').localeCompare(a.ultimaEm || ''));
      setConversas(lista);
      const agora = new Set(lista.map((c) => c.id));
      const id = abertaAgora.current;
      /* estava na lista e saiu; a que ainda não chegou (o link do aviso) não fecha */
      if (id && antes.has(id) && !agora.has(id)) {
        setAbertaId(null); setNaConversa(false); setPainel(false);
        avisa(veTodas ? 'Essa conversa foi excluída' : 'A conversa foi para outro setor e saiu da sua lista');
      }
      antes = agora;
    });
  }, [papel, setoresDoPerfil]);

  /* só as mensagens da conversa aberta (antes vinham as de todas, de todos os setores) */
  useEffect(() => {
    if (!abertaId) return;
    /* a conversa que acabou de ir para outro setor deixa de ser lida: sem barulho, a
       lista fecha ela logo em seguida */
    return assinaFiltro('mensagens', [{ campo: 'conversaId', op: '==', valor: abertaId }], (docs) => {
      setDaConversa({ conversa: abertaId, itens: docs as unknown as Mensagem[] });
    }, () => {});
  }, [abertaId]);

  /* o que foi escrito agora para sair depois */
  useEffect(() => assina('agendadas', (docs) => {
    setAgendadas(docs as unknown as MensagemAgendada[]);
  }), []);

  const mensagens = useMemo(
    () => (daConversa.conversa === abertaId ? daConversa.itens : [])
      .slice()
      .sort((a, b) => a.criadaEm.localeCompare(b.criadaEm)),
    [daConversa, abertaId],
  );

  useEffect(() => {
    const r = rolo.current;
    if (r) r.scrollTop = r.scrollHeight;
  }, [mensagens]);
  /* o teclado abriu ou a caixa cresceu: quem lia o fim continua no fim */
  useFicaNoFim(rolo, abertaId);

  /* as figurinhas que já passaram nesta conversa, a mais nova primeiro */
  const figurinhasDaConversa = useMemo(() => {
    const vistas = mensagens.filter((m) => m.figurinha && m.midiaPath && !m.midiaFalhou).map((m) => m.midiaPath as string);
    return [...new Set(vistas.reverse())].slice(0, 24);
  }, [mensagens]);

  /* a caixa de escrever cresce com o texto, até umas 6 linhas */
  useLayoutEffect(() => {
    const el = campo.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 150)}px`;
  }, [rascunho, abertaId]);

  const visiveis = useMemo(() => {
    if (!perfil) return [];
    return conversas
      .filter((c) => veSetor(perfil.papel, perfil.setores, c.setor))
      .filter((c) => passaNoFiltro(c, filtro))
      .filter((c) => passaNoSetor(c, setor))
      .filter((c) => passaNaEtiqueta(c, etiqueta))
      .filter((c) => buscaCasou(c, busca));
  }, [conversas, perfil, filtro, setor, etiqueta, busca]);

  /* a lista de assuntos se monta do que existe, nao de uma lista fixa */
  const assuntos = useMemo(() => etiquetasEmUso(
    conversas.filter((c) => (perfil ? veSetor(perfil.papel, perfil.setores, c.setor) : false)),
  ), [conversas, perfil]);

  const aberta = conversas.find((c) => c.id === abertaId) || null;
  const janela = aberta ? janelaAberta(aberta) : false;
  const atalhoAulas = Boolean(aberta && atalhoDe === aberta.id);
  /* a triagem já disse que o assunto é aula: o atalho da agenda acende */
  const assuntoDeAula = Boolean(aberta?.etiquetas.some((e) => e === 'Marcação' || e === 'Reposição'));

  /* a agenda na conversa prepara o aviso; quem envia é gente */
  const escreve = useCallback((texto: string) => {
    setRascunho(texto); setAtalhoDe(null); setEscolhendoModelo(false); setProgramando(false); setPainel(false);
    requestAnimationFrame(() => campo.current?.focus());
  }, []);
  const abreModelo = useCallback((nome: string, valores: string[]) => {
    setModeloInicial({ nome, valores }); setEscolhendoModelo(true); setAtalhoDe(null); setProgramando(false); setPainel(false);
  }, []);
  const fechaModelo = () => { setEscolhendoModelo(false); setModeloInicial(null); };
  const alternaAtalho = () => {
    setAtalhoDe(atalhoAulas || !aberta ? null : aberta.id); fechaModelo(); setProgramando(false); setEmojis(false);
  };

  const abrir = useCallback(async (c: Conversa) => {
    setAbertaId(c.id); setNaConversa(true); setPainel(false); setRascunho(''); setEscolhendoModelo(false); setModeloInicial(null);
    setCursor(0); setFechouMenu(false); setMenuIdx(0);
    setAnexo(null); cancelaGravacao();
    /* só quem atende o setor tira o "não lida": a gestão olhando não faz o setor achar
       a conversa lida (abrirMarcaLida, em dominio/acessos.ts) */
    if (c.naoLidas > 0 && perfil && abrirMarcaLida(perfil.papel, perfil.setores, c.setor)) {
      try { await atualiza('conversas', c.id, { naoLidas: 0 }); } catch { /* sem permissão, segue */ }
    }
  }, [cancelaGravacao, perfil]);

  /* Marcar como não lida (08/12/2026, como no WhatsApp): a conversa volta a ter o número
     na lista e fecha, senão abrir de novo já tiraria a marca. Quem atende o setor vê a
     conversa como não lida até alguém dele abrir (abrirMarcaLida). */
  async function marcaNaoLida() {
    if (!aberta) return;
    const id = aberta.id;
    const naoLidas = Math.max(1, aberta.naoLidas || 0);
    setAbertaId(null); setNaConversa(false); setPainel(false);
    try {
      await atualiza('conversas', id, { naoLidas });
      avisa('Conversa marcada como não lida');
    } catch {
      avisa('Não consegui marcar como não lida. Tente de novo.');
    }
  }

  /* Encerrar na mão pede dois toques: o primeiro arma, o segundo encerra. Com a chave
     do atendimento automático ligada, o servidor manda antes uma despedida curta. */
  async function encerrar() {
    if (!aberta) return;
    if (confirmaEncerrar !== aberta.id) { setConfirmaEncerrar(aberta.id); return; }
    setConfirmaEncerrar(null); setEncerrando(true); setAviso('');
    try {
      if (modoDemo) {
        const quando = new Date().toISOString();
        const quem = perfil?.nome || 'Equipe';
        await atualiza('conversas', aberta.id, {
          estado: 'encerrada', encerradaEm: quando, encerradaPor: 'atendente', encerradaPorNome: quem, setor: 'recepcao',
        });
        await cria('mensagens', {
          conversaId: aberta.id, direcao: 'saida', autor: 'sistema', texto: `${quem} encerrou o atendimento.`, criadaEm: quando,
        });
        return;
      }
      if (!usuario) return;
      const token = await usuario.getIdToken();
      const r = await fetch('/api/conversas/encerrar', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ conversaId: aberta.id }),
      });
      const resposta = (await r.json()) as { ok?: boolean; erro?: string };
      if (!r.ok || !resposta.ok) setAviso(resposta.erro || 'Não consegui encerrar agora.');
    } catch {
      setAviso('Não consegui falar com o servidor. Tente de novo.');
    } finally {
      setEncerrando(false);
    }
  }

  /* ---- respostas rápidas: o "/" antes do cursor abre a lista ---- */
  const consulta = aberta && !anexo && !fechouMenu && !emojis ? consultaNoRascunho(rascunho, cursor) : null;
  const opcoes = consulta ? filtraRespostas(respostas, consulta.termo).slice(0, 40) : [];
  const acesa = Math.min(menuIdx, Math.max(0, opcoes.length - 1));

  function poeNoCampo(texto: string, posicao: number, foca = true) {
    setRascunho(texto); setCursor(posicao);
    requestAnimationFrame(() => {
      const el = campo.current;
      if (!el) return;
      /* com a busca de emoji em uso, o cursor fica guardado sem roubar o foco dela */
      const naBusca = document.activeElement instanceof HTMLInputElement && document.activeElement.closest('.emo');
      if (foca && !naBusca) el.focus();
      el.setSelectionRange(posicao, posicao);
    });
  }

  function escolheResposta(r: RespostaRapida) {
    if (!consulta) return;
    const texto = preencheResposta(r.texto, primeiroNomeDoContato(aberta?.nome));
    const novo = aplicaResposta(rascunho, consulta, texto);
    setMenuIdx(0);
    poeNoCampo(novo.rascunho, novo.cursor);
  }

  function poeEmoji(e: string) {
    const el = campo.current;
    const inicio = el ? el.selectionStart : rascunho.length;
    const fim = el ? el.selectionEnd : rascunho.length;
    const novo = insereNoCursor(rascunho, inicio, fim, e);
    poeNoCampo(novo.texto, novo.cursor);
  }

  /* Enter envia e Shift+Enter pula linha, como no WhatsApp Web; no celular o Enter pula
     linha e quem envia é o botão. Com a lista do "/" aberta, as setas escolhem. */
  function teclas(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (consulta && opcoes.length) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setMenuIdx((acesa + 1) % opcoes.length); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); setMenuIdx((acesa - 1 + opcoes.length) % opcoes.length); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); escolheResposta(opcoes[acesa]); return; }
    }
    if (consulta && e.key === 'Escape') { e.preventDefault(); setFechouMenu(true); return; }
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
    if (window.matchMedia?.('(pointer: coarse)').matches) return;
    e.preventDefault();
    if ((rascunho.trim() || anexo) && !enviando) e.currentTarget.form?.requestSubmit();
  }

  /* figurinha sai na hora em que é tocada, como no WhatsApp */
  async function enviaFigurinha(caminho: string) {
    if (!aberta) return;
    setAviso('');
    if (modoDemo) {
      const quando = new Date().toISOString();
      await cria('mensagens', {
        conversaId: aberta.id, direcao: 'saida', autor: 'humano', autorNome: perfil?.nome || 'Equipe',
        texto: '', midiaPath: caminho, midiaMime: 'image/webp', figurinha: true, entregueEm: quando, criadaEm: quando,
      });
      await atualiza('conversas', aberta.id, { ultimaEm: quando, ultimaPreviaTexto: PREVIA_DA_FIGURINHA, agenteAtivo: false, naoLidas: 0 });
      return;
    }
    if (!usuario) return;
    try {
      const token = await usuario.getIdToken();
      const r = await fetch('/api/whatsapp/enviar', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ conversaId: aberta.id, figurinha: { caminho } }),
      });
      const resposta = (await r.json()) as { ok?: boolean; erro?: string };
      if (!r.ok || !resposta.ok) setAviso(resposta.erro || 'Não consegui mandar a figurinha agora.');
    } catch {
      setAviso('Não consegui falar com o servidor. Tente de novo.');
    }
  }

  /* a bandeja fecha no Esc e no toque fora dela */
  useEffect(() => {
    if (!reagindo) return;
    const fora = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.('[data-rx]')) { setReagindo(null); setRxTodos(false); }
    };
    const tecla = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { setReagindo(null); setRxTodos(false); } };
    document.addEventListener('pointerdown', fora);
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', tecla); };
  }, [reagindo]);

  /* a escola reage, como no WhatsApp: uma reação por mensagem, tocar no mesmo tira */
  async function reage(m: Mensagem, tocado: string) {
    bandejaDe(null);
    if (!aberta) return;
    const emoji = proximaReacao(m.reacoes?.escola?.emoji, tocado);
    if (modoDemo) {
      const reacoes: Reacoes = { ...(m.reacoes || {}) };
      if (emoji) reacoes.escola = { emoji, nome: perfil?.nome || 'Equipe', em: new Date().toISOString() };
      else delete reacoes.escola;
      await atualiza('mensagens', m.id, { reacoes });
      return;
    }
    if (!usuario) return;
    try {
      const token = await usuario.getIdToken();
      const r = await fetch('/api/whatsapp/reagir', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ conversaId: aberta.id, mensagemId: m.id, emoji }),
      });
      const resposta = (await r.json()) as { ok?: boolean; erro?: string };
      if (!r.ok || !resposta.ok) setAviso(resposta.erro || 'Não consegui reagir agora. Tente de novo.');
    } catch {
      setAviso('Não consegui falar com o servidor. Confira a internet e tente de novo.');
    }
  }

  async function salvaFigurinha(caminho: string) {
    const falha = await figurinhas.salva(caminho);
    avisa(falha || 'Figurinha salva na coleção da escola');
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const texto = rascunho.trim();
    if (anexo) {
      if (await enviaArquivo(anexo, texto)) { setAnexo(null); setRascunho(''); }
      return;
    }
    if (!texto || !aberta) return;
    setEnviando(true); setAviso('');

    /* na demonstracao nao existe servidor nem Meta: a fala entra direto na base */
    if (modoDemo) {
      const agora = new Date().toISOString();
      await cria('mensagens', {
        conversaId: aberta.id, direcao: 'saida', autor: 'humano',
        autorNome: perfil?.nome || 'Equipe', texto, entregueEm: agora, criadaEm: agora,
      });
      await atualiza('conversas', aberta.id, {
        ultimaEm: agora, ultimaPreviaTexto: texto, agenteAtivo: false, naoLidas: 0,
      });
      setRascunho(''); setCursor(0); setEnviando(false);
      return;
    }

    if (!usuario) { setEnviando(false); return; }
    try {
      const token = await usuario.getIdToken();
      const r = await fetch('/api/whatsapp/enviar', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ conversaId: aberta.id, texto }),
      });
      const resposta = (await r.json()) as { ok?: boolean; erro?: string };
      if (!r.ok || !resposta.ok) { setAviso(resposta.erro || 'Não consegui enviar agora.'); return; }
      setRascunho('');
    } catch {
      setAviso('Não consegui falar com o servidor. Tente de novo.');
    } finally {
      setEnviando(false);
    }
  }

  /* o arquivo escolhido no clipe: confere já se o WhatsApp aceita, antes de subir */
  function escolheArquivo(lista: FileList | null) {
    const arquivo = lista?.[0];
    if (seletor.current) seletor.current.value = '';
    if (!arquivo) return;
    const como = comoEnviar(arquivo.type, arquivo.size);
    if ('erro' in como) { setAviso(como.erro); return; }
    setAviso(''); setEmojis(false); setAnexo(arquivo);
  }

  /* foto, áudio, vídeo ou documento: sobe para o Storage, na pasta da conversa, e o
     servidor manda para a Meta. Devolve se deu certo. */
  async function enviaArquivo(arquivo: File, legenda: string) {
    if (!aberta) return false;
    const como = comoEnviar(arquivo.type, arquivo.size);
    if ('erro' in como) { setAviso(como.erro); return false; }
    const texto = como.tipo === 'audio' ? '' : legenda.trim();
    setEnviando(true); setAviso('');
    try {
      if (modoDemo) {
        const quando = new Date().toISOString();
        await cria('mensagens', {
          conversaId: aberta.id, direcao: 'saida', autor: 'humano', autorNome: perfil?.nome || 'Equipe',
          texto, midiaPath: URL.createObjectURL(arquivo), midiaMime: como.mime,
          ...(como.tipo === 'document' ? { midiaNome: arquivo.name } : {}), entregueEm: quando, criadaEm: quando,
        });
        await atualiza('conversas', aberta.id, {
          ultimaEm: quando, ultimaPreviaTexto: previaDaMidia(como.mime, arquivo.name, texto), agenteAtivo: false, naoLidas: 0,
        });
        return true;
      }
      if (!usuario) return false;
      const caminho = caminhoDaMidia(aberta.id, `saida-${new Date().getTime()}`, como.mime, arquivo.name);
      await uploadBytes(refArquivo(arquivos(), caminho), arquivo, { contentType: arquivo.type || como.mime });
      const token = await usuario.getIdToken();
      const r = await fetch('/api/whatsapp/enviar', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ conversaId: aberta.id, texto, midia: { caminho, nome: arquivo.name, mime: arquivo.type } }),
      });
      const resposta = (await r.json()) as { ok?: boolean; erro?: string };
      if (!r.ok || !resposta.ok) { setAviso(resposta.erro || 'Não consegui enviar o arquivo agora.'); return false; }
      return true;
    } catch {
      setAviso('Não consegui subir o arquivo. Confira a internet e tente de novo.');
      return false;
    } finally {
      setEnviando(false);
    }
  }

  useEffect(() => { aoGravar.current = (arquivo) => { void enviaArquivo(arquivo, ''); }; });

  /* modelo aprovado: o servidor confere na Meta e grava o texto como o contato lê */
  async function enviaModelo(m: ModeloParaEnviar, valores: string[]) {
    if (!aberta) return false;
    setAviso('');
    if (modoDemo) {
      const quando = new Date().toISOString();
      const texto = preenche(m.situacao.corpo, valores);
      await cria('mensagens', {
        conversaId: aberta.id, direcao: 'saida', autor: 'humano', autorNome: perfil?.nome || 'Equipe',
        texto, template: m.situacao.nome, ...(m.situacao.respostas.length ? { botoes: m.situacao.respostas } : {}),
        entregueEm: quando, criadaEm: quando,
      });
      await atualiza('conversas', aberta.id, { ultimaEm: quando, ultimaPreviaTexto: texto, agenteAtivo: false });
      return true;
    }
    if (!usuario) return false;
    try {
      const token = await usuario.getIdToken();
      const r = await fetch('/api/whatsapp/enviar', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ conversaId: aberta.id, modelo: m.situacao.id, valores }),
      });
      const resposta = (await r.json()) as { ok?: boolean; erro?: string };
      if (!r.ok || !resposta.ok) { setAviso(resposta.erro || 'Não consegui enviar o modelo agora.'); return false; }
      return true;
    } catch {
      setAviso('Não consegui falar com o servidor. Tente de novo.');
      return false;
    }
  }

  async function programa(e: FormEvent) {
    e.preventDefault();
    const texto = progTexto.trim();
    if (!texto || !progQuando || !aberta) return;
    const quandoSai = new Date(progQuando);
    if (quandoSai.getTime() <= new Date().getTime()) {
      setAviso('Escolha uma hora que ainda não passou.'); return;
    }
    await cria('agendadas', {
      conversaId: aberta.id, texto, quando: quandoSai.toISOString(),
      autorId: perfil?.id || '', autorNome: perfil?.nome || 'Equipe',
      estado: 'agendada', criadaEm: new Date().toISOString(),
    });
    setProgramando(false); setProgTexto(''); setProgQuando(''); setAviso('');
    setPainel(true);
  }

  /* a janela de 24 horas vale na hora do ENVIO, nao agora: se ela ja tiver fechado
     la na frente, a mensagem so sai por modelo aprovado, e isso precisa estar dito */
  const foraDaJanela = Boolean(
    progQuando && aberta?.janelaAte && new Date(progQuando).getTime() > new Date(aberta.janelaAte).getTime(),
  );
  const naFila = aberta
    ? agendadas.filter((a) => a.conversaId === aberta.id && a.estado === 'agendada').length
    : 0;

  const chipsEstado: { k: Filtro; r: string; n: number }[] = [
    { k: 'todas', r: 'Todas', n: 0 },
    { k: 'nao_lidas', r: 'Não lidas', n: conversas.filter((c) => c.estado !== 'encerrada' && c.naoLidas > 0).length },
    { k: 'retornos', r: 'Retornos', n: conversas.filter((c) => c.estado !== 'encerrada' && c.retorno).length },
    { k: 'encerradas', r: 'Encerradas', n: 0 },
  ];
  const setoresQueVejo: { s: Setor; r: string; n: number }[] = SETORES
    .filter((s) => (perfil ? veSetor(perfil.papel, perfil.setores, s) : false))
    .map((s) => ({
      s, r: NOME_CURTO_SETOR[s],
      n: conversas.filter((c) => c.estado !== 'encerrada' && c.setor === s).length,
    }));
  const refinos = (setor ? 1 : 0) + (etiqueta ? 1 : 0);

  return (
    <div className={[
      'wa', !aberta && 'vazia', recolhido && 'recolhido', naConversa && aberta && 'c-open', painel && aberta && 'p-open',
    ].filter(Boolean).join(' ')}>
      <section className="lst" aria-label="Conversas">
        <div className="lst-topo">
        <header className="lh">
          <b>Conversas</b>
          <span className="lh-dir">
            <span className="conta num" aria-live="polite">
              {visiveis.length}{visiveis.length === 1 ? ' conversa' : ' conversas'}
            </span>
            {setoresQueVejo.length > 0 && (
              <button type="button" className="btn p nova-cv" title="Chamar um contato que ainda não escreveu"
                      onClick={() => setChamandoNovo({})}>
                <Ic n="mais" /> Nova
              </button>
            )}
          </span>
        </header>
        {chamandoNovo && (
          <NovaConversa setores={setoresQueVejo.map((x) => x.s)} inicial={chamandoNovo.inicial}
                        aoFechar={() => setChamandoNovo(null)}
                        aoCriar={(id, existia, foraDaLista, trouxe) => {
                          setChamandoNovo(null);
                          if (foraDaLista) {
                            avisa(`Modelo enviado. A conversa continua com ${foraDaLista}, e a resposta do aluno chega lá`);
                            return;
                          }
                          setAbertaId(id); setNaConversa(true); setPainel(false);
                          avisa(trouxe ? `Modelo enviado. A conversa veio para ${trouxe}, e a resposta do aluno chega aqui`
                            : existia ? 'Modelo enviado na conversa que já existia' : 'Modelo enviado. A conversa está na sua lista');
                        }} />
        )}
        <div className="busca-ln">
          <div className="busca">
            <Ic n="busca" />
            <input type="search" placeholder="Pesquisar" autoComplete="off" value={busca}
                   aria-label="Pesquisar conversa por nome ou telefone"
                   onChange={(e) => setBusca(e.target.value)} />
          </div>
          <button className="ib" aria-expanded={filtroAberto} title="Filtrar por assunto"
                  aria-label="Filtrar por assunto" onClick={() => setFiltroAberto(!filtroAberto)}>
            <Ic n="filtro" />
            {refinos > 0 && <span className="q">{refinos}</span>}
          </button>
        </div>
        </div>

        {filtroAberto && (
          <div className="pfl">
            {setoresQueVejo.length > 1 && (
              <>
                <h3>Setor</h3>
                <div className="tags">
                  {setoresQueVejo.map((x) => (
                    <button key={x.s} className="chip" aria-pressed={setor === x.s}
                            onClick={() => setSetor(setor === x.s ? null : x.s)}>
                      {x.r}{x.n > 0 && <span className="num">{x.n}</span>}
                    </button>
                  ))}
                </div>
              </>
            )}
            <h3>Assunto</h3>
            {assuntos.length ? (
              <div className="tags">
                {assuntos.map((a) => (
                  <button key={a} className={`lbp lb-${corDaEtiqueta(a)}`}
                          aria-pressed={etiqueta === a} style={{ opacity: etiqueta && etiqueta !== a ? 0.45 : 1 }}
                          onClick={() => setEtiqueta(etiqueta === a ? null : a)}>
                    {a}
                  </button>
                ))}
              </div>
            ) : (
              <p className="obs">
                Nenhum assunto ainda. A triagem marca sozinha conforme as mensagens chegam.
              </p>
            )}
            <div className="rodape-f">
              <button className="tx-btn" disabled={!refinos}
                      onClick={() => { setEtiqueta(null); setSetor(null); }}>
                Limpar
              </button>
              <button className="btn" onClick={() => setFiltroAberto(false)}>Fechar</button>
            </div>
          </div>
        )}
        <div className="filtros">
          <div className="chips" role="group" aria-label="Filtrar conversas">
            {chipsEstado.map((c) => (
              <button key={c.k} className="chip" aria-pressed={filtro === c.k} onClick={() => setFiltro(c.k)}>
                {c.r}{c.n > 0 && <span className="num">{c.n}</span>}
              </button>
            ))}
          </div>
        </div>
        <div className="lista">
          {visiveis.map((c) => (
            <button key={c.id} className={`it st-${c.setor}${c.naoLidas ? ' nl' : ''}`} aria-current={c.id === abertaId}
                    onClick={() => void abrir(c)}>
              <Avatar nome={c.nome} foto={c.foto} />
              <span className="bd">
                <span className="l1">
                  <b>{c.nome}</b>
                  <time>{c.ultimaEm ? quando(c.ultimaEm) : ''}</time>
                </span>
                <span className="l2">
                  <span className="pv">{corta(c.ultimaPreviaTexto || '', 60)}</span>
                  {c.naoLidas > 0 && <span className="bdg num">{c.naoLidas}</span>}
                </span>
                <span className="l3">
                  <SetorTag setor={c.setor} />
                  {c.etiquetas.map((e) => (
                    <span key={e} className={`lbp lb-${corDaEtiqueta(e)}`}>{e}</span>
                  ))}
                  {detalheDaSituacao(c) && <span>{detalheDaSituacao(c)}</span>}
                  {c.retorno && <span className="rt"><Ic n="relogio" />retorno {c.retorno.quando}</span>}
                </span>
              </span>
            </button>
          ))}
          {!visiveis.length && (
            <p className="vazio">
              {conversas.length
                ? 'Nenhuma conversa nesta lista.'
                : 'Ainda não chegou nenhuma mensagem. Assim que o número estiver conectado, as conversas aparecem aqui.'}
            </p>
          )}
        </div>
      </section>

      <section className="cht" aria-label="Conversa">
        {!aberta ? (
          <div className="sem">
            <Logo tamanho={104} flutua />
            <p>Escolha uma conversa para atender.</p>
          </div>
        ) : (
          <>
            <header className="ch">
              <button className="ib volta" aria-label="Voltar para a lista"
                      onClick={() => { setNaConversa(false); setPainel(false); }}>
                <Ic n="volta" />
              </button>
              <button className="cab-btn" aria-label={`Dados de ${aberta.nome}`}
                      onClick={() => { setRecolhido(false); setPainel(!painel); }}>
                <Avatar nome={aberta.nome} foto={aberta.foto} c="s" />
                <span>
                  <b>{aberta.nome}</b>
                  <small className="cab-sit">
                    <SetorTag setor={aberta.setor} />
                    {detalheDaSituacao(aberta) && <span>{detalheDaSituacao(aberta)}</span>}
                  </small>
                </span>
              </button>
              <button className="btn enc" title="Marcar como não lida e voltar para a lista"
                      aria-label="Marcar como não lida" onClick={() => void marcaNaoLida()}>
                Não lida
              </button>
              {aberta.estado !== 'encerrada' && (
                <button className={confirmaEncerrar === aberta.id ? 'btn enc confirma' : 'btn enc'}
                        disabled={encerrando} onBlur={() => setConfirmaEncerrar(null)}
                        title={confirmaEncerrar === aberta.id ? 'Toque de novo para encerrar' : 'Encerrar este atendimento'}
                        onClick={() => void encerrar()}>
                  {confirmaEncerrar === aberta.id ? 'Confirmar encerramento' : <>Encerrar<span className="so-largo"> atendimento</span></>}
                </button>
              )}
              <button className="ib abre" title="Abrir dados do contato" aria-label="Abrir dados do contato"
                      onClick={() => { setRecolhido(false); setPainel(!painel); }}>
                <Ic n="info" />
              </button>
            </header>

            <div className="rolo" ref={rolo}>
              {mensagens.map((m, i) => {
                const antes = mensagens[i - 1];
                const novoDia = !antes || !mesmoDia(antes.criadaEm, m.criadaEm);
                const primeira = !antes || antes.autor !== m.autor || novoDia;
                if (m.autor === 'sistema') {
                  return (
                    <Fragment key={m.id}>
                      {novoDia && <div className="cp">{diaPorExtenso(m.criadaEm)}</div>}
                      <div className="cp rec">{m.texto}</div>
                    </Fragment>
                  );
                }
                const lado = m.direcao === 'entrada' ? 'in' : 'out';
                const fig = Boolean(m.figurinha);
                /* só emoji (até 3) aparece grande, como no WhatsApp */
                const grande = !m.midiaPath && !m.midiaMime && !m.template ? soEmojis(m.texto) : 0;
                /* reação (08/12/2026): a do contato e a da escola numa pílula embaixo da
                   bolha; a equipe reage só ao que o contato mandou e com a janela aberta */
                const rx = resumoDasReacoes(m.reacoes, aberta.nome);
                const podeReagir = lado === 'in' && janela && Boolean(m.waMessageId)
                  && !['reaction', 'unsupported', 'unknown', 'system'].includes(m.tipoBruto || '');
                const bandeja = podeReagir && reagindo === m.id;
                return (
                  <Fragment key={m.id}>
                    {novoDia && <div className="cp">{diaPorExtenso(m.criadaEm)}</div>}
                    <div className={`w ${lado}${primeira ? ' p' : ''}${fig ? ' fig' : ''}`}>
                      <div className={fig ? 'b fig' : 'b'} data-rx={podeReagir ? '' : undefined}
                           onClick={podeReagir ? (e) => {
                             /* no celular, tocar na bolha abre a bandeja (o WhatsApp usa o toque longo) */
                             if (!window.matchMedia('(hover: none)').matches) return;
                             if ((e.target as Element).closest('a,button,audio,video,input')) return;
                             bandejaDe(bandeja ? null : m.id);
                           } : undefined}>
                        {lado === 'out' && primeira && (
                          <span className="nm">
                            {m.autor === 'lumi' ? m.autorNome || 'Atendimento automático' : m.autorNome || 'Equipe'}
                            {m.template ? ', modelo aprovado' : ''}
                          </span>
                        )}
                        {(m.midiaMime || m.midiaPath) && <MidiaNaBolha m={m} />}
                        {m.contatos?.length ? (
                          <CartoesNaBolha cartoes={m.contatos} conversas={conversas} podeChamar={setoresQueVejo.length > 0}
                                          aoAbrir={(c) => void abrir(c)}
                                          aoChamar={(numero, nome) => setChamandoNovo({ inicial: { numero, nome } })} />
                        ) : m.texto && <span className={grande ? `tx emo-g n${grande}` : 'tx'}>{m.texto}</span>}
                        {m.tipoBruto === 'contacts' && !m.contatos?.length && (
                          <small className="cc-antigo">
                            Este cartão chegou antes de o sistema guardar os dados dele. Peça para o contato mandar de novo.
                          </small>
                        )}
                        <span className="mt">{hora(m.criadaEm)}<Ticks m={m} /></span>
                        {/* o botão de reagir fica ao lado da bolha, como no WhatsApp Web */}
                        {podeReagir && (
                          <button type="button" className="rx-bt" aria-expanded={bandeja}
                                  title="Reagir" aria-label="Reagir a esta mensagem"
                                  onClick={() => bandejaDe(bandeja ? null : m.id)}>
                            <Ic n="emoji" />
                          </button>
                        )}
                      </div>
                      {fig && lado === 'in' && m.midiaPath && podeGuardar && (
                        <button type="button" className="fig-salva" title="Salvar na coleção de figurinhas da escola"
                                onClick={() => void salvaFigurinha(m.midiaPath as string)}>
                          <Ic n="estrela" />Salvar figurinha
                        </button>
                      )}
                      {m.botoes?.length ? (
                        <div className="bts-msg" aria-label="Botões enviados com a mensagem">
                          {m.botoes.map((b) => <span key={b}>{b}</span>)}
                        </div>
                      ) : null}
                      {rx && (
                        <span className="rx" role="img" title={rx.descricao} aria-label={`Reações. ${rx.descricao}`}>
                          {rx.emojis.join('')}{rx.total > 1 && <small>{rx.total}</small>}
                        </span>
                      )}
                      {bandeja && (
                        <div className="rx-bandeja" data-rx role="group" aria-label="Escolha a reação"
                             ref={(el) => el?.scrollIntoView({ block: 'nearest' })}>
                          {/* a reação da escola que não está entre as seis aparece também, acesa */}
                          {emojisDaBandeja(m.reacoes?.escola?.emoji).map((e) => (
                            <button key={e} type="button" aria-pressed={m.reacoes?.escola?.emoji === e}
                                    title={m.reacoes?.escola?.emoji === e ? 'Tirar a reação' : `Reagir com ${e}`}
                                    onClick={() => void reage(m, e)}>
                              {e}
                            </button>
                          ))}
                          <button type="button" className="rx-mais" aria-expanded={rxTodos}
                                  title="Todos os emojis" aria-label="Escolher entre todos os emojis"
                                  onClick={() => setRxTodos((v) => !v)}>
                            <Ic n="mais" />
                          </button>
                        </div>
                      )}
                      {bandeja && rxTodos && (
                        <div className="rx-todos" data-rx role="dialog" aria-label="Reagir com um emoji"
                             ref={(el) => el?.scrollIntoView({ block: 'nearest' })}>
                          <SeletorDeEmojis aoEmoji={(e) => void reage(m, e)} />
                        </div>
                      )}
                    </div>
                  </Fragment>
                );
              })}
              {!mensagens.length && <div className="sem"><p>Nenhuma mensagem nesta conversa ainda.</p></div>}
            </div>

            {aviso && <div className="fx"><p>{aviso}</p></div>}

            {escolhendoModelo && (
              <EscolheModelo key={`${aberta.id}-${modeloInicial?.nome || ''}`} nomeDoContato={aberta.nome} janela={janela}
                             inicial={modeloInicial ?? undefined} aoFechar={fechaModelo} aoEnviar={enviaModelo} />
            )}

            {AGENDA_LIGADA && atalhoAulas && (
              <AulasNaConversa key={aberta.id} conversa={aberta} cad={cad} modo="atalho" janela={janela}
                               aoEscrever={escreve} aoModelo={abreModelo} aoFechar={() => setAtalhoDe(null)} />
            )}

            {programando && (
              <form className="prog" onSubmit={(e) => void programa(e)}>
                <input type="text" className="cx" value={progTexto} autoComplete="off" autoFocus
                       aria-label="Mensagem programada" placeholder="O que vai ser enviado"
                       onChange={(e) => setProgTexto(e.target.value)} />
                <div className="ln">
                  <input type="datetime-local" className="cx" value={progQuando} aria-label="Quando enviar"
                         min={horaConhecida(agora) ? paraCampoDeHora(agora) : undefined}
                         onChange={(e) => setProgQuando(e.target.value)} />
                </div>
                <div className="acoes">
                  <p className={foraDaJanela ? 'obs alerta' : 'obs'}>
                    {foraDaJanela
                      ? 'Nessa hora a janela de 24 horas já terá fechado: só sai por modelo aprovado, ou se o contato escrever antes.'
                      : 'A mensagem fica guardada e sai sozinha na hora marcada.'}
                  </p>
                  <button type="button" className="btn" onClick={() => setProgramando(false)}>Cancelar</button>
                  <button type="submit" className="btn p" disabled={!progTexto.trim() || !progQuando}>
                    Programar
                  </button>
                </div>
              </form>
            )}

            {/* com o modelo aberto, ele é a caixa de escrever: nada de dois "Enviar" na tela */}
            {janela && anexo && !escolhendoModelo && (
              <PreviaDoAnexo arquivo={anexo} subindo={enviando} aoTirar={() => setAnexo(null)} />
            )}
            {escolhendoModelo ? null : janela ? (
              <form className={gravador.gravandoDesde ? 'cmp grava' : 'cmp'}
                    onSubmit={(e) => { setEmojis(false); void enviar(e); }}>
                {emojis && (
                  <PainelDeEmojis aoEmoji={poeEmoji} aoFigurinha={(c) => void enviaFigurinha(c)}
                                  daConversa={figurinhasDaConversa} colecao={colecao} podeGuardar={podeGuardar}
                                  aoFechar={() => setEmojis(false)} />
                )}
                {consulta && (
                  <MenuDeRespostas itens={opcoes} termo={consulta.termo} ativo={acesa} aoMarcar={setMenuIdx}
                                   primeiroNome={primeiroNomeDoContato(aberta.nome)}
                                   aoEscolher={escolheResposta} aoGerenciar={(novo) => setGerindo({ novo })} />
                )}
                <input ref={seletor} type="file" hidden onChange={(e) => escolheArquivo(e.target.files)}
                       accept="image/jpeg,image/png,video/mp4,audio/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt" />
                {gravador.gravandoDesde ? (
                  <div className="campo">
                    <button type="button" className="ib" title="Apagar a gravação" aria-label="Apagar a gravação"
                            onClick={gravador.cancela}>
                      <Ic n="lixo" />
                    </button>
                    <span className="gravando" role="status"><i aria-hidden="true" />Gravando <Cronometro desde={gravador.gravandoDesde} /></span>
                  </div>
                ) : (
                  <div className="campo">
                    {/* emojis e figurinhas; no celular também, por causa das figurinhas (04/12/2026) */}
                    <button type="button" className="ib" aria-expanded={emojis} title="Emojis e figurinhas" aria-label="Emojis e figurinhas"
                            onClick={() => setEmojis(!emojis)}>
                      <Ic n="emoji" />
                    </button>
                    <button type="button" className="ib" title="Anexar foto ou documento" aria-label="Anexar foto ou documento"
                            onClick={() => seletor.current?.click()}>
                      <Ic n="clipe" />
                    </button>
                    <textarea ref={campo} rows={1} value={rascunho} autoComplete="off" aria-label={anexo ? 'Legenda' : 'Mensagem'}
                              aria-controls={consulta && opcoes.length ? 'rr-lista' : undefined}
                              aria-activedescendant={consulta && opcoes.length ? `rr-op-${acesa}` : undefined}
                              title={assinadoComo ? `A mensagem sai assinada como ${assinadoComo}. Digite / para as respostas rápidas.` : 'Digite / para as respostas rápidas.'}
                              placeholder={anexo ? 'Legenda (opcional)' : assinadoComo ? `Mensagem, assinada como ${assinadoComo}` : 'Digite uma mensagem ou / para respostas rápidas'}
                              onKeyDown={teclas}
                              onSelect={(e) => setCursor(e.currentTarget.selectionStart)}
                              onChange={(e) => { setRascunho(e.target.value); setCursor(e.target.selectionStart); setFechouMenu(false); setMenuIdx(0); }} />
                    <button type="button" className="ib" aria-expanded={escolhendoModelo} title="Enviar modelo"
                            aria-label="Enviar modelo"
                            onClick={() => { setEscolhendoModelo(!escolhendoModelo); setModeloInicial(null); setAtalhoDe(null); setProgramando(false); setEmojis(false); }}>
                      <Ic n="modelo" />
                    </button>
                    {AGENDA_LIGADA && (
                      <button type="button" className={assuntoDeAula ? 'ib tem' : 'ib'} aria-expanded={atalhoAulas}
                              title={assuntoDeAula ? 'Aulas do aluno: a conversa é sobre aula' : 'Aulas do aluno'} aria-label="Aulas do aluno"
                              onClick={alternaAtalho}>
                        <Ic n="agenda" />
                      </button>
                    )}
                    <button type="button" className={naFila ? 'ib tem' : 'ib'} aria-expanded={programando}
                            title={naFila ? `${naFila} mensagem programada nesta conversa` : 'Programar mensagem'}
                            aria-label="Programar mensagem"
                            onClick={() => { setProgramando(!programando); fechaModelo(); setAtalhoDe(null); }}>
                      <Ic n="relogio" />
                    </button>
                  </div>
                )}
                {gravador.gravandoDesde ? (
                  <button type="button" className="envia" title="Enviar áudio" aria-label="Enviar áudio" onClick={gravador.termina}>
                    <Ic n="envia" />
                  </button>
                ) : rascunho.trim() || anexo ? (
                  <button type="submit" className="envia" title="Enviar" aria-label="Enviar" disabled={enviando}>
                    <Ic n="envia" />
                  </button>
                ) : (
                  <button type="button" className="envia" title="Gravar áudio" aria-label="Gravar áudio" disabled={enviando}
                          onClick={() => void gravador.comeca()}>
                    <Ic n="mic" />
                  </button>
                )}
              </form>
            ) : (
              <div className="pe">
                <p>{aberta.janelaAte
                  ? 'Passaram 24 horas da última mensagem do contato. Para retomar, envie um modelo aprovado.'
                  : 'O contato ainda não escreveu. Até ele responder, só sai modelo aprovado.'}</p>
                <span className="pe-bts">
                  <button className="btn" aria-expanded={programando}
                          onClick={() => { setProgramando(!programando); fechaModelo(); setAtalhoDe(null); }}>
                    <Ic n="relogio" />Programar mensagem
                  </button>
                  {AGENDA_LIGADA && (
                    <button className={assuntoDeAula ? 'btn tem' : 'btn'} aria-expanded={atalhoAulas} onClick={alternaAtalho}>
                      <Ic n="agenda" />Aulas
                    </button>
                  )}
                  <button className="btn p" aria-expanded={escolhendoModelo}
                          onClick={() => { setEscolhendoModelo(!escolhendoModelo); setModeloInicial(null); setAtalhoDe(null); setProgramando(false); }}>
                    <Ic n="modelo" />Enviar modelo
                  </button>
                </span>
              </div>
            )}
          </>
        )}
      </section>

      {gerindo && (
        <JanelaDeRespostas itens={respostas} novoAtalho={gerindo.novo} podeMexer={podeGuardar}
                           aoFechar={() => { setGerindo(null); requestAnimationFrame(() => campo.current?.focus()); }} />
      )}

      <aside className="pnl" aria-label="Dados do contato">
        {aberta && (
          <PainelContato
            key={aberta.id}
            conversa={aberta}
            cad={cad}
            aoEscrever={escreve}
            aoModelo={abreModelo}
            mensagens={mensagens}
            agendadas={agendadas.filter((a) => a.conversaId === aberta.id)}
            aoFechar={() => { setRecolhido(true); setPainel(false); }}
            aoExcluir={() => { setAbertaId(null); setNaConversa(false); setPainel(false); avisa('Conversa excluída'); }}
          />
        )}
      </aside>
    </div>
  );
}
