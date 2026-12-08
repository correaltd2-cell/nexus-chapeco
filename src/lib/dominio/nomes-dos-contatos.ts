/* Os nomes dos contatos pela base de alunos da escola (08/12/2026, pedido do cliente:
   "essa é a nossa base de alunos que eu quero cadastrar o nome dos contatos já
   exatamente como tá aí... quando entrar um telefone parecido, quero que você preste
   atenção no 9 também"). A gestão sobe o Excel (Nome e Telefone) em Configurações; a
   conversa de cada número fica com o nome da planilha, escrito como está lá, e a
   conversa nova de um número da base já nasce com ele.

   O mesmo celular aparece de vários jeitos: com ou sem o 55, com ou sem o 9 da frente
   (a planilha tem "49 8812-3456", a Meta às vezes manda "554988123456"). A chave é uma
   só: 55, DDD e o número com o 9. Puro, sem import, para valer igual na tela e no
   servidor. Prova em testes/nomes-dos-contatos.ts. */

export interface ContatoDaBase {
  chave: string;      // 55 + DDD + número, com o 9 no celular
  nome: string;       // o que aparece na conversa: os nomes do número, juntos
  nomes: string[];    // cada aluno do número, como está na planilha
}

export interface ProblemaDaBase { linha: number; nome: string; telefone: string; motivo: string }

export type LeituraDaBase =
  | { ok: true; contatos: ContatoDaBase[]; problemas: ProblemaDaBase[]; linhas: number; compartilhados: number }
  | { ok: false; erro: string };

/** O mesmo celular escrito de qualquer jeito vira uma chave só: 55, DDD e o número, com
    o 9 da frente quando é celular. Vazio quando não é um número do Brasil. */
export function chaveDoCelular(bruto: string): string {
  let d = (bruto || '').replace(/\D/g, '').replace(/^0+/, '');
  /* 10 ou 11 dígitos é DDD e número, mesmo quando o DDD é 55 (Santa Maria) */
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  if (!/^55[1-9]\d\d{8,9}$/.test(d)) return '';
  /* celular sem o 9 (começa com 6 a 9): o 9 entra; fixo (2 a 5) fica como está */
  if (d.length === 12 && /[6-9]/.test(d[4])) d = `${d.slice(0, 4)}9${d.slice(4)}`;
  /* 13 dígitos sem o 9 na frente não é celular que exista */
  if (d.length === 13 && d[4] !== '9') return '';
  return d;
}

const NOME_DA_COLUNA = /^(nome|aluno|aluna|contato|nome do aluno|nome completo)$/;
const TELEFONE_DA_COLUNA = /^(telefone|celular|whatsapp|whats|fone|tel|numero|número|telefone celular|celular do aluno)$/;
const limpa = (t: string) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Os celulares de uma célula que pode ter dois ("49 99999-1111 / 49 98888-2222"). */
function celularesDaCelula(texto: string): string[] {
  const saida: string[] = [];
  for (const parte of (texto || '').split(/[/;,|]|\s+e\s+|\s+ou\s+/i)) {
    const c = chaveDoCelular(parte);
    if (c && !saida.includes(c)) saida.push(c);
  }
  return saida;
}

const ehMenor = (nome: string) => /-\s*menor\s*$/i.test(nome);

/** O nome que aparece na conversa: o aluno, ou os alunos do mesmo número (irmãos, a mãe
    que também estuda), quem não é menor primeiro e, dentro de cada grupo, na ordem da
    planilha. Cada nome vai exatamente como está lá. */
export function nomeDoNumero(nomes: string[]): string {
  const adultos = nomes.filter((n) => !ehMenor(n));
  const menores = nomes.filter((n) => ehMenor(n));
  return [...adultos, ...menores].join(' / ');
}

/** Lê a planilha: acha as colunas Nome e Telefone pelo cabeçalho (em qualquer aba), junta
    quem divide o número e diz o que não deu para ler. */
export function leBaseDeNomes(abas: { nome: string; linhas: string[][] }[]): LeituraDaBase {
  for (const aba of abas) {
    const linhas = aba.linhas;
    const inicio = linhas.slice(0, 10).findIndex((l) => l.some((c) => NOME_DA_COLUNA.test(limpa(c)))
      && l.some((c) => TELEFONE_DA_COLUNA.test(limpa(c))));
    if (inicio < 0) continue;
    const cab = linhas[inicio].map(limpa);
    const colNome = cab.findIndex((c) => NOME_DA_COLUNA.test(c));
    const colTel = cab.findIndex((c) => TELEFONE_DA_COLUNA.test(c));

    const porChave = new Map<string, string[]>();
    const problemas: ProblemaDaBase[] = [];
    let lidas = 0;
    linhas.slice(inicio + 1).forEach((l, i) => {
      const nome = (l[colNome] || '').replace(/\s+/g, ' ').trim();
      const telefone = (l[colTel] || '').trim();
      if (!nome && !telefone) return;
      lidas += 1;
      const linha = inicio + i + 2;   // como o Excel numera: o cabeçalho é a linha inicio + 1
      if (!nome) { problemas.push({ linha, nome, telefone, motivo: 'sem nome' }); return; }
      if (!telefone) { problemas.push({ linha, nome, telefone, motivo: 'sem telefone' }); return; }
      const chaves = celularesDaCelula(telefone);
      if (!chaves.length) { problemas.push({ linha, nome, telefone, motivo: 'telefone incompleto' }); return; }
      for (const chave of chaves) {
        const nomes = porChave.get(chave) || [];
        if (!nomes.includes(nome)) nomes.push(nome);
        porChave.set(chave, nomes);
      }
    });

    const contatos = [...porChave].map(([chave, nomes]) => ({ chave, nomes, nome: nomeDoNumero(nomes).slice(0, 200) }));
    if (!contatos.length) return { ok: false, erro: 'Achei as colunas Nome e Telefone, mas nenhuma linha com os dois preenchidos.' };
    return { ok: true, contatos, problemas, linhas: lidas, compartilhados: contatos.filter((c) => c.nomes.length > 1).length };
  }
  return { ok: false, erro: 'Não achei as colunas Nome e Telefone. A primeira linha da planilha precisa ter esses dois títulos.' };
}

/** O que muda nas conversas que já existem: as do mesmo número, com outro nome. */
export function planoDosNomes(
  contatos: Pick<ContatoDaBase, 'chave' | 'nome'>[],
  conversas: { id: string; waId: string; nome: string }[],
): { renomear: { id: string; de: string; para: string }[]; iguais: number; semConversa: number } {
  const porChave = new Map(contatos.map((c) => [c.chave, c.nome]));
  const achadas = new Set<string>();
  const renomear: { id: string; de: string; para: string }[] = [];
  let iguais = 0;
  for (const c of conversas) {
    const chave = chaveDoCelular(c.waId);
    const nome = chave ? porChave.get(chave) : undefined;
    if (!nome) continue;
    achadas.add(chave);
    if ((c.nome || '') === nome) iguais += 1;
    else renomear.push({ id: c.id, de: c.nome || '', para: nome });
  }
  return { renomear, iguais, semConversa: contatos.filter((c) => !achadas.has(c.chave)).length };
}

/** A busca da Nova conversa (08/12/2026, pedido do cliente: "ao invés dele digitar o
    celular, quero que ele já puxe a lista dos alunos"): pelo nome, sem ligar para acento
    nem maiúscula, com todas as palavras digitadas em qualquer ordem; ou pelo número, com
    ou sem o 9. Quem começa com o que foi digitado vem primeiro, depois em ordem alfabética. */
export function buscaNaBase<C extends { chave: string; nome: string }>(contatos: C[], termo: string, limite = 8): C[] {
  const bruto = (termo || '').trim();
  if (!bruto) return [];
  const digitos = bruto.replace(/\D/g, '');
  const porNumero = digitos.length >= 4 && /^[\d\s()+.-]+$/.test(bruto);
  const palavras = limpa(bruto).split(' ').filter(Boolean);
  const semNove = (c: string) => (c.length === 13 ? c.slice(0, 4) + c.slice(5) : c);
  const achados = contatos.filter((c) => {
    if (porNumero) return c.chave.includes(digitos) || semNove(c.chave).includes(digitos);
    const nome = limpa(c.nome);
    return palavras.every((p) => nome.includes(p));
  });
  const comeca = (c: C) => (porNumero ? 0 : limpa(c.nome).split(/[\s/]+/).some((w) => w.startsWith(palavras[0])) ? 0 : 1);
  return achados
    .sort((a, b) => comeca(a) - comeca(b) || a.nome.localeCompare(b.nome, 'pt-BR'))
    .slice(0, limite);
}

/** O contato que a tela manda para o servidor, conferido de novo lá. */
export function contatoValido(c: { chave?: unknown; nome?: unknown }): { chave: string; nome: string } | null {
  const chave = typeof c.chave === 'string' ? chaveDoCelular(c.chave) : '';
  const nome = typeof c.nome === 'string' ? c.nome.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
  return chave && nome && chave === c.chave ? { chave, nome } : null;
}
