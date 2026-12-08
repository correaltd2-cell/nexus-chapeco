'use client';
/* Nomes dos contatos pela base de alunos (08/12/2026). A gestão arrasta o Excel (Nome e
   Telefone); a tela lê no navegador, mostra o que muda nas conversas e só grava quando
   alguém toca em Salvar os nomes. Quem grava é o servidor (/api/contatos). */
import { useRef, useState, type DragEvent } from 'react';
import { modoDemo } from '@/lib/dados/fonte';
import { avisa } from '@/componentes/aviso';
import { Ic } from '@/componentes/icones';
import { abreArquivo, ErroDoArquivo } from '@/lib/dominio/xlsx';
import { leBaseDeNomes, type ContatoDaBase, type ProblemaDaBase } from '@/lib/dominio/nomes-dos-contatos';
import { dataBR } from '@/lib/dominio/formato';

interface Lida { arquivo: string; contatos: ContatoDaBase[]; problemas: ProblemaDaBase[]; linhas: number; compartilhados: number }
interface Conferencia { renomear: number; exemplos: { id: string; de: string; para: string }[]; iguais: number; semConversa: number }
type Chama = (caminho: string, corpo?: unknown) => Promise<Record<string, unknown>>;

const plural = (n: number, um: string, varios: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;

export function BaseDeNomes({ resumo, chama }: {
  resumo?: { contatos?: number; renomeadas?: number; em?: string; por?: string };
  chama: Chama;
}) {
  const [sobre, setSobre] = useState(false);
  const [lendo, setLendo] = useState(false);
  const [erro, setErro] = useState('');
  const [lida, setLida] = useState<Lida | null>(null);
  const [conf, setConf] = useState<Conferencia | null>(null);
  const [salvando, setSalvando] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);

  const paraOServidor = (l: Lida) => l.contatos.map((c) => ({ chave: c.chave, nome: c.nome }));

  async function le(f: File | undefined) {
    if (entrada.current) entrada.current.value = '';
    if (!f) return;
    setErro(''); setLida(null); setConf(null); setLendo(true);
    try {
      const pasta = abreArquivo(f.name, new Uint8Array(await f.arrayBuffer()));
      const r = leBaseDeNomes(pasta.abas.map((nome) => ({ nome, linhas: pasta.linhas(nome) })));
      if (!r.ok) { setErro(r.erro); return; }
      const nova = { arquivo: f.name, contatos: r.contatos, problemas: r.problemas, linhas: r.linhas, compartilhados: r.compartilhados };
      setLida(nova);
      if (modoDemo) return;
      const resposta = await chama('/api/contatos', { acao: 'conferir', contatos: paraOServidor(nova) });
      if (!resposta.ok) { setErro(String(resposta.erro || 'Não consegui conferir com as conversas agora.')); return; }
      setConf(resposta as unknown as Conferencia);
    } catch (e) {
      setErro(e instanceof ErroDoArquivo ? e.message : 'Não consegui ler esse arquivo. Salve como .xlsx ou .csv e tente de novo.');
    } finally {
      setLendo(false);
    }
  }

  async function salva() {
    if (!lida) return;
    setSalvando(true); setErro('');
    try {
      const r = await chama('/api/contatos', { acao: 'salvar', contatos: paraOServidor(lida) });
      if (!r.ok) { setErro(String(r.erro || 'Não consegui salvar agora. Tente de novo.')); return; }
      const renomeadas = Number(r.renomeadas || 0);
      avisa(`Nomes salvos: ${plural(Number(r.contatos || 0), 'número', 'números')}, ${plural(renomeadas, 'conversa com o nome novo', 'conversas com o nome novo')}`);
      setLida(null); setConf(null);
    } catch {
      setErro('Não consegui falar com o servidor. Confira a internet e tente de novo.');
    } finally {
      setSalvando(false);
    }
  }

  const solta = (e: DragEvent) => { e.preventDefault(); setSobre(false); void le(e.dataTransfer.files?.[0]); };

  return (
    <section className={sobre ? 'bl bn dsp-listas sobre' : 'bl bn dsp-listas'}
             onDragOver={(e) => { e.preventDefault(); setSobre(true); }}
             onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSobre(false); }}
             onDrop={solta}>
      <p className="bt">Nomes dos contatos</p>
      <p className="vz">
        {resumo?.contatos
          ? <>A base tem {plural(resumo.contatos, 'número', 'números')}{resumo.em ? `, salva em ${dataBR(resumo.em)}` : ''}{resumo.por ? ` por ${resumo.por}` : ''}. </>
          : null}
        A conversa de cada número da planilha fica com o nome escrito como está lá, e quem
        escrever depois já chega com ele. O número é achado com ou sem o 9 e com ou sem o 55.
      </p>

      <div className="dsp-solta">
        <Ic n="planilha" />
        <span className="dsp-solta-t">
          <b>{lendo ? 'Lendo a planilha…' : sobre ? 'Solte a planilha aqui' : 'Arraste a planilha dos alunos aqui'}</b>
          <small>
            ou <button type="button" className="lnk" onClick={() => entrada.current?.click()}>escolha o arquivo</button>.
            {' '}Colunas Nome e Telefone. A tela mostra o que muda antes de salvar.
          </small>
        </span>
        <input ref={entrada} type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden
               onChange={(e) => void le(e.target.files?.[0])} />
      </div>
      {erro && <p className="erro dsp-erro" role="alert">{erro}</p>}

      {lida && (
        <div className="frm bn-conf">
          <p className="obs forte">
            {lida.arquivo}: {plural(lida.linhas, 'aluno', 'alunos')}, {plural(lida.contatos.length, 'número', 'números')}
            {lida.compartilhados ? `. ${plural(lida.compartilhados, 'número é', 'números são')} de mais de um aluno: a conversa mostra os nomes juntos, separados por barra` : ''}.
          </p>
          {lida.problemas.length > 0 && (
            <div>
              <label>{plural(lida.problemas.length, 'linha ficou de fora', 'linhas ficaram de fora')}</label>
              <ul className="bn-lista">
                {lida.problemas.slice(0, 20).map((p) => (
                  <li key={p.linha}>Linha {p.linha}{p.nome ? `, ${p.nome}` : ''}: {p.motivo}</li>
                ))}
                {lida.problemas.length > 20 && <li>e mais {lida.problemas.length - 20}</li>}
              </ul>
            </div>
          )}
          {modoDemo && <p className="obs">Na simulação nada é gravado: isso funciona no sistema publicado.</p>}
          {conf && (
            <>
              <p className="obs">
                {conf.renomear
                  ? `${plural(conf.renomear, 'conversa troca', 'conversas trocam')} de nome. `
                  : 'Nenhuma conversa troca de nome. '}
                {conf.iguais ? `${plural(conf.iguais, 'já está', 'já estão')} com o nome certo. ` : ''}
                {conf.semConversa ? `${plural(conf.semConversa, 'número ainda não tem', 'números ainda não têm')} conversa: o nome entra quando escreverem.` : ''}
              </p>
              {conf.exemplos.length > 0 && (
                <ul className="bn-lista">
                  {conf.exemplos.map((r) => (
                    <li key={r.id}><s>{r.de || 'sem nome'}</s> <Ic n="seta" /> <b>{r.para}</b></li>
                  ))}
                  {conf.renomear > conf.exemplos.length && <li>e mais {conf.renomear - conf.exemplos.length}</li>}
                </ul>
              )}
              <p className="obs">
                A base nova substitui a anterior. O nome que alguém tenha mudado à mão numa conversa
                desses números passa a ser o da planilha.
              </p>
            </>
          )}
          <div className="acoes">
            <button type="button" className="btn" onClick={() => { setLida(null); setConf(null); }}>Cancelar</button>
            <button type="button" className="btn p" disabled={!conf || salvando || modoDemo} onClick={() => void salva()}>
              {salvando ? 'Salvando…' : 'Salvar os nomes'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
