'use client';
/* O chat interno da equipe (09/12/2026, pedido do cliente: "um chat interno dos usuários
   para ter uma comunicação entre os setores, para conseguir mandar contatos, informações
   sobre alunos, bem detalhado").
   À esquerda, os canais (Geral e um por setor) e as pessoas; à direita, o chat aberto.
   A mensagem leva texto, a conversa de um contato (o retrato: nome, número, setor,
   etiquetas, o que se falou por último e a leitura da IA), um contato avulso e arquivo.
   Cores do sistema, não as do WhatsApp: aqui é a equipe falando entre si, e não pode
   parecer conversa com aluno. Quem grava é o servidor (/api/chat-interno); as regras
   puras moram em src/lib/dominio/chat-interno.ts. */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { getDownloadURL, ref as refArquivo } from 'firebase/storage';
import { arquivos } from '@/lib/firebase/cliente';
import { assina, modoDemo } from '@/lib/dados/fonte';
import { assinaConversas } from '@/lib/dados/conversas';
import { assinaMensagens, chamaChat, sobeArquivo, type PedidoDoChat } from '@/lib/dados/chat-interno';
import {
  CANAIS, MAXIMO_DO_ARQUIVO, MAXIMO_DO_TEXTO, leContato, leIdDoChat, naoLidasDe, nomeDoChat, pessoasDoChat, podeMexer,
  retratoDaConversa, tamanhoLegivel,
  type ContatoNoChat, type ConversaNoChat, type MensagemInterna,
} from '@/lib/dominio/chat-interno';
import { CONTATOS_DA_BASE } from '@/lib/dados/exemplo';
import { buscaNaBase } from '@/lib/dominio/nomes-dos-contatos';
import { conversaDoNumero } from '@/lib/dominio/cartao-de-contato';
import { celularParaChamar } from '@/lib/dominio/contato';
import { NOME_PAPEL, NOME_SETOR } from '@/lib/dominio/acessos';
import { NOME_DA_SITUACAO } from '@/lib/dominio/leitura';
import { insereNoCursor, soEmojis } from '@/lib/dominio/emojis';
import { diaPorExtenso, hora, iniciais, mesmoDia, quando, telefoneLegivel, tomDoNome } from '@/lib/dominio/formato';
import { leAvatar } from '@/lib/dominio/avatar';
import { useSessao } from '@/componentes/sessao';
import { Ic } from '@/componentes/icones';
import { avisa } from '@/componentes/aviso';
import { SetorTag, ICONE_DO_SETOR } from '@/componentes/setor';
import { BonecoNoCirculo } from '@/componentes/avatar';
import { SeletorDeEmojis } from '@/componentes/emojis';
import { marcaChatNaTela, useChatsDaEquipe } from '@/componentes/chat-aviso';
import type { Conversa, Perfil, Setor } from '@/lib/dominio/tipos';

/* "com a Recepção", "com o Financeiro"; "canal da Recepção", "canal do Financeiro" */
const FEMININO: Setor[] = ['recepcao', 'coordenacao', 'kids'];
const comO = (s: Setor) => `${FEMININO.includes(s) ? 'a' : 'o'} ${NOME_SETOR[s]}`;
const doSetor = (s: Setor) => `${FEMININO.includes(s) ? 'da' : 'do'} ${NOME_SETOR[s]}`;

interface Anexos { conversa?: ConversaNoChat; contato?: ContatoNoChat; arquivo?: File }

const copia = async (numero: string) => {
  try { await navigator.clipboard.writeText(`+${numero}`); avisa('Número copiado'); } catch { avisa('Não consegui copiar. Selecione o número e copie.'); }
};

export default function ChatInterno() {
  const { perfil, usuario } = useSessao();
  const chats = useChatsDaEquipe();
  const parametros = useSearchParams();
  const pedido = parametros.get('c');
  const conversaPedida = parametros.get('conversa');
  const [pedidoVisto, setPedidoVisto] = useState(pedido);
  const [abertoId, setAbertoId] = useState<string | null>(pedido);
  const [perfis, setPerfis] = useState<Perfil[]>([]);
  const [conversas, setConversas] = useState<Conversa[]>([]);
  const [busca, setBusca] = useState('');
  /* a conversa que veio do painel do contato ("Mandar no chat interno") espera o chat */
  const [conversaVista, setConversaVista] = useState<string | null>(null);
  const [paraMandar, setParaMandar] = useState<string | null>(null);

  if (pedido !== pedidoVisto) {
    setPedidoVisto(pedido);
    if (pedido) setAbertoId(pedido);
  }
  if (conversaPedida && conversaPedida !== conversaVista) {
    setConversaVista(conversaPedida);
    setParaMandar(conversaPedida);
  }

  const uid = perfil?.id || '';
  useEffect(() => assina('perfis', (docs) => setPerfis(docs as unknown as Perfil[])), []);
  useEffect(() => assinaConversas(perfil, (docs) => setConversas(docs as unknown as Conversa[])), [perfil]);

  const conversaParaMandar = paraMandar ? conversas.find((c) => c.id === paraMandar) : undefined;
  const porId = useMemo(() => new Map((chats || []).map((c) => [c.id, c])), [chats]);
  const pessoas = useMemo(() => pessoasDoChat(perfis, uid, chats || []), [perfis, uid, chats]);
  const termo = busca.trim().toLocaleLowerCase('pt-BR');
  const casa = (nome: string) => !termo || nome.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .includes(termo.normalize('NFD').replace(/[̀-ͯ]/g, ''));

  const usouConversa = useCallback(() => setParaMandar(null), []);

  /* o chat aberto: avisa a casca (sem som dele) */
  useEffect(() => {
    marcaChatNaTela(abertoId);
    return () => marcaChatNaTela(null);
  }, [abertoId]);

  if (!perfil) return null;
  const aberto = abertoId && leIdDoChat(abertoId) ? abertoId : null;

  function linha({ id, nome, icone, setorCls, avatar, sub }: {
    id: string; nome: string; icone?: string; setorCls?: string; avatar?: Perfil; sub?: string;
  }) {
    const c = porId.get(id);
    const n = naoLidasDe(c, uid);
    const previa = c?.ultimaPrevia ? `${c.ultimaDe === uid ? 'Você' : (c.ultimaDeNome || '').split(' ')[0]}: ${c.ultimaPrevia}` : sub || '';
    return (
      <li key={id}>
        <button type="button" className="ci-item" aria-current={aberto === id ? 'true' : undefined}
                onClick={() => setAbertoId(id)}>
          {avatar ? <BonecoNoCirculo a={leAvatar(avatar.avatar, avatar.nome)} tamanho={40} />
            : <span className={`ci-ic ${setorCls || 'ci-geral'}`}><Ic n={icone || 'pessoas'} /></span>}
          <span className="ci-it">
            <span className="ci-l1"><b>{nome}</b>{c?.ultimaEm && <small className="num">{quando(c.ultimaEm)}</small>}</span>
            <span className="ci-l2"><span>{previa}</span>{n > 0 && <i className="ci-n num" aria-label={`${n} não lidas`}>{n}</i>}</span>
          </span>
        </button>
      </li>
    );
  }

  const canais = CANAIS.filter((id) => casa(nomeDoChat(id, uid, perfis)));
  const gente = pessoas.filter((p) => casa(p.nome));

  return (
    <div className="cint">
      <header className="vh">
        <h1>Chat interno</h1>
        <p className="obs ci-sub">A equipe falando entre si. Nada daqui vai para o WhatsApp do aluno.</p>
      </header>

      <div className={`ci-corpo${aberto ? ' ci-com' : ''}`}>
        <aside className="ci-lista" aria-label="Canais e pessoas">
          {conversaParaMandar && (
            <p className="ci-mandando" role="status">
              <Ic n="seta" /> Escolha para quem mandar a conversa de <b>{conversaParaMandar.nome || telefoneLegivel(conversaParaMandar.waId)}</b>.
              <button type="button" className="tx-btn" onClick={() => setParaMandar(null)}>Cancelar</button>
            </p>
          )}
          <div className="ci-busca">
            <Ic n="busca" />
            <input type="search" placeholder="Buscar canal ou pessoa" value={busca} autoComplete="off"
                   aria-label="Buscar canal ou pessoa" onChange={(e) => setBusca(e.target.value)} />
          </div>
          <div className="ci-rolo">
            {canais.length > 0 && <div className="bt">Canais</div>}
            <ul className="ci-itens">
              {canais.map((id) => {
                const lido = leIdDoChat(id);
                const setor = lido?.setor;
                return linha({
                  id, nome: nomeDoChat(id, uid, perfis), icone: setor ? ICONE_DO_SETOR[setor] : 'pessoas',
                  setorCls: setor ? `st-${setor}` : undefined, sub: setor ? `Para falar com ${comO(setor)}` : 'A equipe toda',
                });
              })}
            </ul>
            {gente.length > 0 && <div className="bt">Pessoas</div>}
            <ul className="ci-itens">
              {gente.map((p) => linha({ id: p.chatId, nome: p.nome, avatar: p, sub: NOME_PAPEL[p.papel] }))}
            </ul>
            {!canais.length && !gente.length && <p className="vazio">Nada com esse nome. Confira a busca.</p>}
          </div>
        </aside>

        {aberto ? (
          <ChatAberto key={aberto} chatId={aberto} perfis={perfis} conversas={conversas}
                      anexaConversa={conversaParaMandar ? retratoDaConversa(conversaParaMandar) : undefined}
                      aoUsarConversa={usouConversa}
                      aoVoltar={() => setAbertoId(null)} usuario={usuario} eu={perfil} />
        ) : (
          <section className="ci-vazio">
            <span className="ci-ic ci-geral grande"><Ic n="papo" /></span>
            <h2>Fale com a equipe</h2>
            <p className="obs">Escolha um canal para falar com um setor inteiro, ou uma pessoa para falar só com ela.
              Dá para mandar a conversa de um contato, um contato e arquivos.</p>
          </section>
        )}
      </div>
    </div>
  );
}

/* ================= o chat aberto ================= */
function ChatAberto({ chatId, perfis, conversas, anexaConversa, aoUsarConversa, aoVoltar, usuario, eu }: {
  chatId: string; perfis: Perfil[]; conversas: Conversa[];
  anexaConversa?: ConversaNoChat; aoUsarConversa: () => void; aoVoltar: () => void;
  usuario: ReturnType<typeof useSessao>['usuario']; eu: Perfil;
}) {
  const chats = useChatsDaEquipe();
  const chat = chats?.find((c) => c.id === chatId);
  const [mensagens, setMensagens] = useState<MensagemInterna[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [texto, setTexto] = useState('');
  const [anexos, setAnexos] = useState<Anexos>({});
  const [anexoVisto, setAnexoVisto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [menu, setMenu] = useState(false);
  const [emojis, setEmojis] = useState(false);
  const [escolhendo, setEscolhendo] = useState<'conversa' | 'contato' | null>(null);
  const [editando, setEditando] = useState<MensagemInterna | null>(null);
  const caixa = useRef<HTMLTextAreaElement>(null);
  const cursor = useRef<[number, number] | null>(null);
  const fim = useRef<HTMLDivElement>(null);
  const arquivo = useRef<HTMLInputElement>(null);
  const lido = leIdDoChat(chatId);
  const nome = nomeDoChat(chatId, eu.id, perfis);
  const outro = lido?.tipo === 'direto' ? perfis.find((p) => lido.membros?.includes(p.id) && p.id !== eu.id) : undefined;
  const visiveis = useMemo(() => new Set(conversas.map((c) => c.id)), [conversas]);

  /* a conversa mandada do painel do contato entra nos anexos do chat escolhido */
  if (anexaConversa && anexaConversa.conversaId !== anexoVisto) {
    setAnexoVisto(anexaConversa.conversaId);
    setAnexos((x) => ({ ...x, conversa: anexaConversa }));
  }
  useEffect(() => { if (anexaConversa) aoUsarConversa(); }, [anexaConversa, aoUsarConversa]);

  useEffect(() => assinaMensagens(chatId, (m) => { setMensagens(m); setFalhou(false); }, () => setFalhou(true)), [chatId]);

  /* rola para o fim quando chega mensagem */
  const ultima = mensagens?.[mensagens.length - 1]?.id;
  useEffect(() => { fim.current?.scrollIntoView({ block: 'end' }); }, [ultima]);

  /* aberto e com não lidas: zera (também quando chega mensagem com o chat na tela) */
  const minhas = naoLidasDe(chat, eu.id);
  useEffect(() => {
    if (!minhas) return;
    const zera = () => { if (document.visibilityState === 'visible') void chamaChat(usuario, { acao: 'lida', chatId }, eu, perfis); };
    zera();
    document.addEventListener('visibilitychange', zera);
    return () => document.removeEventListener('visibilitychange', zera);
  }, [minhas, chatId, usuario, eu, perfis]);

  const temAnexo = Boolean(anexos.conversa || anexos.contato || anexos.arquivo);

  async function envia(e?: FormEvent) {
    e?.preventDefault();
    if (enviando) return;
    if (!texto.trim() && !temAnexo) { caixa.current?.focus(); return; }
    if (texto.length > MAXIMO_DO_TEXTO) { setErro(`A mensagem passou de ${MAXIMO_DO_TEXTO.toLocaleString('pt-BR')} letras. Divida em duas.`); return; }
    setEnviando(true); setErro('');
    try {
      const pedido: PedidoDoChat = { acao: 'enviar', chatId, texto, conversa: anexos.conversa, contato: anexos.contato };
      if (anexos.arquivo) pedido.arquivo = await sobeArquivo(chatId, anexos.arquivo);
      const r = await chamaChat(usuario, pedido, eu, perfis);
      if (!r.ok) { setErro(r.erro || 'Não consegui mandar agora. Tente de novo.'); return; }
      setTexto(''); setAnexos({}); setEmojis(false);
      caixa.current?.focus();
    } catch {
      setErro('Não consegui subir o arquivo. Confira a internet e tente de novo.');
    } finally {
      setEnviando(false);
    }
  }

  function teclas(e: KeyboardEvent<HTMLTextAreaElement>) {
    /* Enter manda, Shift+Enter pula linha; no celular quem manda é o botão */
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer:fine)').matches) {
      e.preventDefault();
      void envia();
    }
  }

  function poeEmoji(x: string) {
    const el = caixa.current;
    const atual = el ? el.value : texto;
    const [a, b] = cursor.current || [atual.length, atual.length];
    const novo = insereNoCursor(atual, a, b, x);
    setTexto(novo.texto);
    cursor.current = [novo.cursor, novo.cursor];
  }

  function escolheArquivo(f: File | undefined) {
    if (!f) return;
    if (f.size > MAXIMO_DO_ARQUIVO) { setErro('O arquivo passa de 20 MB. Mande um menor ou um link.'); return; }
    setErro('');
    setAnexos((x) => ({ ...x, arquivo: f }));
  }

  async function mexe(m: MensagemInterna, acao: 'editar' | 'apagar', novo?: string) {
    const r = await chamaChat(usuario, { acao, chatId, mensagemId: m.id, texto: novo }, eu, perfis);
    if (!r.ok) avisa(r.erro || 'Não consegui agora. Tente de novo.');
    else avisa(acao === 'apagar' ? 'Mensagem apagada' : 'Mensagem alterada');
  }

  const subtitulo = lido?.tipo === 'direto'
    ? `${outro ? NOME_PAPEL[outro.papel] : 'Fora da equipe'}. Só vocês dois veem esta conversa.`
    : lido?.tipo === 'setor'
      ? `Canal ${lido.setor ? doSetor(lido.setor) : ''}. Quem atende o setor é avisado.`
      : 'A equipe toda lê e é avisada.';

  return (
    <section className="ci-chat" aria-label={`Chat: ${nome}`}>
      <header className="ci-topo">
        <button type="button" className="ib ci-volta" onClick={aoVoltar} aria-label="Voltar para a lista"><Ic n="volta" /></button>
        {outro ? <BonecoNoCirculo a={leAvatar(outro.avatar, outro.nome)} tamanho={38} />
          : <span className={`ci-ic ${lido?.setor ? `st-${lido.setor}` : 'ci-geral'}`}><Ic n={lido?.setor ? ICONE_DO_SETOR[lido.setor] : 'pessoas'} /></span>}
        <div className="ci-quem"><b>{nome}</b><small>{subtitulo}</small></div>
      </header>

      <div className="ci-msgs" role="log" aria-live="polite">
        {falhou && <p className="nc-erro">Não consegui carregar as mensagens. Recarregue a página.</p>}
        {mensagens === null && !falhou && <p className="vazio">Carregando…</p>}
        {mensagens?.length === 0 && (
          <p className="vazio">Nenhuma mensagem ainda. {lido?.tipo === 'direto' ? `Escreva para ${outro?.nome.split(' ')[0] || 'a pessoa'}.` : 'Comece a conversa.'}</p>
        )}
        {mensagens?.map((m, i) => {
          const anterior = mensagens[i - 1];
          const novoDia = !anterior || !mesmoDia(anterior.criadaEm, m.criadaEm);
          const minha = m.autorId === eu.id;
          const seguida = !novoDia && anterior?.autorId === m.autorId;
          return (
            <div key={m.id}>
              {novoDia && <div className="ci-dia"><span>{diaPorExtenso(m.criadaEm)}</span></div>}
              <Bolha m={m} minha={minha} seguida={seguida} visiveis={visiveis} conversas={conversas}
                     podeMexer={podeMexer(m, eu.id)} aoEditar={() => setEditando(m)}
                     aoApagar={() => void mexe(m, 'apagar')} />
            </div>
          );
        })}
        <div ref={fim} />
      </div>

      <form className="ci-escreve" onSubmit={envia}>
        {temAnexo && (
          <div className="ci-anexos">
            {anexos.conversa && (
              <span className="ci-anexo"><Ic n="chat" />Conversa: <b>{anexos.conversa.nome}</b>
                <button type="button" className="ib" aria-label="Tirar a conversa" onClick={() => setAnexos((x) => ({ ...x, conversa: undefined }))}><Ic n="x" /></button></span>
            )}
            {anexos.contato && (
              <span className="ci-anexo"><Ic n="ficha" />Contato: <b>{anexos.contato.nome}</b>
                <button type="button" className="ib" aria-label="Tirar o contato" onClick={() => setAnexos((x) => ({ ...x, contato: undefined }))}><Ic n="x" /></button></span>
            )}
            {anexos.arquivo && (
              <span className="ci-anexo"><Ic n="clipe" /><b>{anexos.arquivo.name}</b> <small className="num">{tamanhoLegivel(anexos.arquivo.size)}</small>
                <button type="button" className="ib" aria-label="Tirar o arquivo" onClick={() => setAnexos((x) => ({ ...x, arquivo: undefined }))}><Ic n="x" /></button></span>
            )}
          </div>
        )}
        {erro && <p className="nc-erro" role="alert">{erro}</p>}
        {emojis && <div className="ci-emojis" role="dialog" aria-label="Emojis"><SeletorDeEmojis aoEmoji={poeEmoji} /></div>}
        <div className="ci-linha">
          <div className="ci-mais">
            <button type="button" className="ib" aria-label="Anexar" aria-expanded={menu} onClick={() => setMenu((x) => !x)}><Ic n="clipe" /></button>
            {menu && (
              <div className="pop ci-pop" role="menu">
                <button type="button" role="menuitem" onClick={() => { setMenu(false); setEscolhendo('conversa'); }}>
                  Conversa de um contato<small>Nome, número, setor, o que falta e a leitura da IA</small></button>
                <button type="button" role="menuitem" onClick={() => { setMenu(false); setEscolhendo('contato'); }}>
                  Contato<small>Um aluno da base ou um celular com DDD</small></button>
                <button type="button" role="menuitem" onClick={() => { setMenu(false); arquivo.current?.click(); }}>
                  Arquivo ou foto<small>Até 20 MB</small></button>
              </div>
            )}
            <input ref={arquivo} type="file" hidden onChange={(e) => { escolheArquivo(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
          <button type="button" className="ib" aria-label="Emojis" aria-expanded={emojis} onClick={() => setEmojis((x) => !x)}><Ic n="emoji" /></button>
          <textarea ref={caixa} className="ci-caixa" rows={1} value={texto} placeholder="Escreva para a equipe"
                    aria-label="Mensagem para a equipe" maxLength={MAXIMO_DO_TEXTO + 200}
                    onChange={(e) => { setTexto(e.target.value); cursor.current = [e.target.selectionStart, e.target.selectionEnd]; }}
                    onSelect={(e) => { cursor.current = [e.currentTarget.selectionStart, e.currentTarget.selectionEnd]; }}
                    onKeyDown={teclas} />
          <button type="submit" className="ci-enviar" disabled={enviando || (!texto.trim() && !temAnexo)} aria-label="Mandar">
            <Ic n="envia" />
          </button>
        </div>
      </form>

      {escolhendo === 'conversa' && (
        <EscolheConversa conversas={conversas} aoFechar={() => setEscolhendo(null)}
                         aoEscolher={(c) => { setAnexos((x) => ({ ...x, conversa: retratoDaConversa(c) })); setEscolhendo(null); caixa.current?.focus(); }} />
      )}
      {escolhendo === 'contato' && (
        <EscolheContato usuario={usuario} aoFechar={() => setEscolhendo(null)}
                        aoEscolher={(c) => { setAnexos((x) => ({ ...x, contato: c })); setEscolhendo(null); caixa.current?.focus(); }} />
      )}
      {editando && (
        <EditaMensagem m={editando} aoFechar={() => setEditando(null)}
                       aoSalvar={(novo) => { void mexe(editando, 'editar', novo); setEditando(null); }} />
      )}
    </section>
  );
}

/* ================= a bolha ================= */
function Bolha({ m, minha, seguida, visiveis, conversas, podeMexer: mexe, aoEditar, aoApagar }: {
  m: MensagemInterna; minha: boolean; seguida: boolean; visiveis: Set<string>; conversas: Conversa[];
  podeMexer: boolean; aoEditar: () => void; aoApagar: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const [confirma, setConfirma] = useState(false);
  const grande = !m.apagada && !m.conversa && !m.contato && !m.arquivo ? soEmojis(m.texto) : 0;
  return (
    <div className={`ci-b${minha ? ' minha' : ''}${seguida ? ' seguida' : ''}`}>
      <div className={`ci-bal${m.apagada ? ' apagada' : ''}`}>
        {!minha && !seguida && <b className="ci-autor">{m.autorNome}</b>}
        {m.apagada ? <span className="ci-txt"><Ic n="x" /> Mensagem apagada</span> : (
          <>
            {m.conversa && <CartaoDaConversa c={m.conversa} podeAbrir={visiveis.has(m.conversa.conversaId)} />}
            {m.contato && <CartaoDoContato c={m.contato} conversas={conversas} />}
            {m.arquivo && <ArquivoNaBolha a={m.arquivo} />}
            {m.texto && <span className={`ci-txt${grande ? ` ci-grande n${grande}` : ''}`}>{m.texto}</span>}
          </>
        )}
        <small className="ci-meta">{m.editadaEm && !m.apagada && 'editada · '}<span className="num">{hora(m.criadaEm)}</span></small>
        {mexe && (
          <div className="ci-acoes">
            <button type="button" className="ib" aria-label="Mudar ou apagar a mensagem" aria-expanded={menu}
                    onClick={() => { setMenu((x) => !x); setConfirma(false); }}><Ic n="pontos" /></button>
            {menu && (
              <div className="pop ci-pop-b" role="menu">
                {m.texto && <button type="button" role="menuitem" onClick={() => { setMenu(false); aoEditar(); }}>Mudar o texto</button>}
                {confirma
                  ? <button type="button" role="menuitem" className="perigo" onClick={() => { setMenu(false); aoApagar(); }}>
                      Apagar mesmo<small>Para todos, e não volta</small></button>
                  : <button type="button" role="menuitem" onClick={() => setConfirma(true)}>Apagar</button>}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function CartaoDaConversa({ c, podeAbrir }: { c: ConversaNoChat; podeAbrir: boolean }) {
  const situacao = c.situacao && c.situacao in NOME_DA_SITUACAO ? NOME_DA_SITUACAO[c.situacao as keyof typeof NOME_DA_SITUACAO] : '';
  return (
    <div className="ci-cv">
      <div className="ci-cv-topo">
        <span className={`av s ${tomDoNome(c.nome)}`}>{iniciais(c.nome)}</span>
        <div className="ci-cv-quem"><b>{c.nome}</b><small className="num">{telefoneLegivel(c.waId)}</small></div>
      </div>
      <div className="ci-cv-tags">
        <SetorTag setor={c.setor} />
        {c.assunto && <span className="tag">{c.assunto}</span>}
        {situacao && <span className={`tag ci-sit-${c.situacao}`}>{situacao}</span>}
        {(c.etiquetas || []).filter((e) => e !== c.assunto && e !== NOME_SETOR[c.setor]).map((e) => <span key={e} className="tag">{e}</span>)}
      </div>
      <dl className="ci-cv-dl">
        {c.resumo && <><dt>Resumo</dt><dd>{c.resumo}</dd></>}
        {c.problema && <><dt>Falta resolver</dt><dd>{c.problema}</dd></>}
        {c.ultima && <><dt>Por último</dt><dd>“{c.ultima}”{c.ultimaEm && <small className="num"> {quando(c.ultimaEm)}</small>}</dd></>}
        {c.observacao && <><dt>Observação</dt><dd>{c.observacao}</dd></>}
      </dl>
      <div className="ci-cv-acoes">
        {podeAbrir
          ? <Link className="tx-btn" href={`/conversas?conversa=${encodeURIComponent(c.conversaId)}`}>Abrir conversa</Link>
          : <small className="obs">A conversa está num setor que você não atende.</small>}
        <button type="button" className="tx-btn" onClick={() => void copia(c.waId)}>Copiar número</button>
      </div>
    </div>
  );
}

function CartaoDoContato({ c, conversas }: { c: ContatoNoChat; conversas: Conversa[] }) {
  const existe = conversaDoNumero(conversas, c.numero);
  return (
    <div className="ci-cv">
      <div className="ci-cv-topo">
        <span className={`av s ${tomDoNome(c.nome)}`}>{iniciais(c.nome)}</span>
        <div className="ci-cv-quem"><b>{c.nome}</b><small className="num">{telefoneLegivel(c.numero)}</small></div>
      </div>
      <div className="ci-cv-acoes">
        {existe
          ? <Link className="tx-btn" href={`/conversas?conversa=${encodeURIComponent(existe.id)}`}>Abrir conversa</Link>
          : <Link className="tx-btn" href={`/conversas?chamar=${c.numero}&nome=${encodeURIComponent(c.nome)}`}>Chamar</Link>}
        <button type="button" className="tx-btn" onClick={() => void copia(c.numero)}>Copiar número</button>
      </div>
    </div>
  );
}

function ArquivoNaBolha({ a }: { a: NonNullable<MensagemInterna['arquivo']> }) {
  const imagem = a.mime.startsWith('image/');
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (modoDemo || !imagem) return;
    let vivo = true;
    getDownloadURL(refArquivo(arquivos(), a.caminho)).then((u) => { if (vivo) setUrl(u); }).catch(() => {});
    return () => { vivo = false; };
  }, [a.caminho, imagem]);
  async function abre() {
    if (modoDemo) { avisa('Na simulação o arquivo não fica guardado.'); return; }
    try { window.open(url || await getDownloadURL(refArquivo(arquivos(), a.caminho)), '_blank', 'noopener'); } catch { avisa('Não consegui abrir o arquivo agora.'); }
  }
  if (imagem && url) {
    return (
      <button type="button" className="ci-img" onClick={() => void abre()} aria-label={`Abrir ${a.nome}`}>
        {/* a foto vem do Storage com link assinado; o next/image não ajuda aqui */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={a.nome} />
      </button>
    );
  }
  return (
    <button type="button" className="ci-arq" onClick={() => void abre()}>
      <Ic n="doc" /><span><b>{a.nome}</b><small className="num">{tamanhoLegivel(a.tamanho)}</small></span>
    </button>
  );
}

/* ================= escolher o que vai ================= */
function Janela({ titulo, aoFechar, children }: { titulo: string; aoFechar: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') aoFechar(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [aoFechar]);
  return (
    <div className="nc-fundo" onClick={(e) => { if (e.target === e.currentTarget) aoFechar(); }}>
      <div className="nc ci-jan" role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="mdl-h">
          <div className="mdl-t"><b>{titulo}</b></div>
          <button type="button" className="ib" onClick={aoFechar} aria-label="Fechar"><Ic n="x" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function EscolheConversa({ conversas, aoEscolher, aoFechar }: {
  conversas: Conversa[]; aoEscolher: (c: Conversa) => void; aoFechar: () => void;
}) {
  const [busca, setBusca] = useState('');
  const t = busca.trim().toLocaleLowerCase('pt-BR');
  const digitos = busca.replace(/\D/g, '');
  const lista = [...conversas]
    .filter((c) => !t || (c.nome || '').toLocaleLowerCase('pt-BR').includes(t) || (digitos.length >= 3 && c.waId.includes(digitos)))
    .sort((a, b) => (b.ultimaEm || '').localeCompare(a.ultimaEm || ''))
    .slice(0, 40);
  return (
    <Janela titulo="Mandar a conversa de um contato" aoFechar={aoFechar}>
      <div className="mdl-busca">
        <Ic n="busca" />
        <input autoFocus type="search" placeholder="Nome ou número" value={busca} onChange={(e) => setBusca(e.target.value)}
               aria-label="Buscar conversa por nome ou número" />
      </div>
      <ul className="mdl-l ci-escolhe">
        {lista.map((c) => (
          <li key={c.id}>
            <button type="button" onClick={() => aoEscolher(c)}>
              <span className={`av s ${tomDoNome(c.nome || c.waId)}`}>{iniciais(c.nome || c.waId)}</span>
              <span className="ci-it">
                <b>{c.nome || telefoneLegivel(c.waId)}</b>
                <small>{c.analise?.assunto ? `${c.analise.assunto} · ` : ''}{c.ultimaPreviaTexto}</small>
              </span>
              <SetorTag setor={c.setor} />
            </button>
          </li>
        ))}
        {!lista.length && <li><p className="vazio">Nenhuma conversa com esse nome ou número.</p></li>}
      </ul>
      <p className="obs ci-rod">Vai o retrato da conversa: nome, número, setor, etiquetas, o que se falou por último e a leitura da IA.</p>
    </Janela>
  );
}

interface DaBase { chave: string; nome: string }

function EscolheContato({ usuario, aoEscolher, aoFechar }: {
  usuario: ReturnType<typeof useSessao>['usuario']; aoEscolher: (c: ContatoNoChat) => void; aoFechar: () => void;
}) {
  const [base, setBase] = useState<DaBase[] | null>(modoDemo ? CONTATOS_DA_BASE : null);
  const [texto, setTexto] = useState('');
  const [nome, setNome] = useState('');
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (modoDemo || !usuario) return;
    let vivo = true;
    (async () => {
      try {
        const r = await fetch('/api/contatos', { headers: { authorization: `Bearer ${await usuario.getIdToken()}` } });
        const j = (await r.json()) as { ok?: boolean; contatos?: DaBase[] };
        if (vivo) setBase(r.ok && j.ok && Array.isArray(j.contatos) ? j.contatos : []);
      } catch { if (vivo) setBase([]); }
    })();
    return () => { vivo = false; };
  }, [usuario]);

  const sugestoes = base ? buscaNaBase(base, texto) : [];
  const numero = celularParaChamar(texto);

  function manda(e: FormEvent) {
    e.preventDefault();
    const c = leContato({ nome, numero: texto });
    if (!c) { setErro('Escolha um aluno da lista ou escreva o celular com DDD, por exemplo (49) 99123-4567.'); return; }
    aoEscolher(c);
  }

  return (
    <Janela titulo="Mandar um contato" aoFechar={aoFechar}>
      <form className="nc-campos" onSubmit={manda}>
        <label><span>Aluno ou celular</span>
          <input autoFocus className="cx" value={texto} placeholder="Nome do aluno ou (49) 99123-4567" autoComplete="off"
                 onChange={(e) => { setTexto(e.target.value); setErro(''); }} />
        </label>
        {sugestoes.length > 0 && (
          <ul className="nc-sug">
            {sugestoes.map((s) => (
              <li key={s.chave} onClick={() => { const c = leContato({ nome: s.nome, numero: s.chave }); if (c) aoEscolher(c); }}>
                <span>{s.nome}</span><small className="num">{telefoneLegivel(celularParaChamar(s.chave) || s.chave)}</small>
              </li>
            ))}
          </ul>
        )}
        {numero && (
          <label><span>Nome (se quiser)</span>
            <input className="cx" value={nome} placeholder="Como o contato vai aparecer" onChange={(e) => setNome(e.target.value)} />
          </label>
        )}
        {erro && <p className="nc-erro" role="alert">{erro}</p>}
        <div className="acoes">
          <span className="obs">{base === null ? 'Carregando a lista dos alunos…' : 'Quem recebe abre a conversa, chama ou copia o número.'}</span>
          <button type="submit" className="btn p" disabled={!numero}>Pôr na mensagem</button>
        </div>
      </form>
    </Janela>
  );
}

function EditaMensagem({ m, aoSalvar, aoFechar }: { m: MensagemInterna; aoSalvar: (t: string) => void; aoFechar: () => void }) {
  const [texto, setTexto] = useState(m.texto);
  return (
    <Janela titulo="Mudar o texto" aoFechar={aoFechar}>
      <form className="nc-campos" onSubmit={(e) => { e.preventDefault(); if (texto.trim()) aoSalvar(texto); }}>
        <textarea autoFocus className="cx" rows={4} value={texto} maxLength={MAXIMO_DO_TEXTO} onChange={(e) => setTexto(e.target.value)}
                  aria-label="Texto da mensagem" />
        <div className="acoes">
          <span className="obs">Fica marcada como editada.</span>
          <button type="submit" className="btn p" disabled={!texto.trim() || texto === m.texto}>Salvar</button>
        </div>
      </form>
    </Janela>
  );
}
