/* O contato e o aluno: por quem este número fala. Puro, sem import, para valer igual
   na tela e no servidor. Prova em testes/contato.ts:
   node --experimental-strip-types testes/contato.ts */

/**
 * As duas grafias do mesmo celular brasileiro: a Meta às vezes manda o número sem o
 * 9 da frente (554998965170) e o cadastro tem com ele (5549998965170), ou o contrário.
 * O servidor procura o aluno pelas duas.
 */
export function variantesDoTelefone(bruto: string): string[] {
  const d = (bruto || '').replace(/\D/g, '');
  if (!d) return [];
  const com55 = d.startsWith('55') ? d : d.length <= 11 ? `55${d}` : d;
  const saida = new Set([d, com55]);
  if (com55.length === 13 && com55[4] === '9') saida.add(com55.slice(0, 4) + com55.slice(5));
  if (com55.length === 12 && /[6-9]/.test(com55[4])) saida.add(`${com55.slice(0, 4)}9${com55.slice(4)}`);
  return [...saida];
}

/** O celular que a equipe digitou para chamar um contato novo (08/12/2026), do jeito que
    a Meta recebe: com o 55 e o DDD. Sem DDD (8 ou 9 dígitos), é de Chapecó (49). Vazio
    quando não é um número do Brasil. */
export function celularParaChamar(bruto: string, dddPadrao = '49'): string {
  let d = (bruto || '').replace(/\D/g, '').replace(/^0+/, '');
  /* "+1 415..." é de fora: sem isso, 11 dígitos pareceriam DDD e número daqui */
  if (/^\s*\+/.test(bruto || '') && !d.startsWith('55')) return '';
  if (d.length === 8 || d.length === 9) d = `${dddPadrao}${d}`;
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  return /^55[1-9]\d\d{8,9}$/.test(d) ? d : '';
}

/** Para que setor vai a conversa de quem é chamado pela Nova conversa (11/12/2026, pedido
    do cliente: "o Natan mandou, só que a conversa foi parar na recepção. Quando é um setor
    específico que envia, não dá pra ficar no setor?"). Número novo nasce no setor escolhido.
    Número que já conversa com a escola (quase sempre encerrado, e o encerrado fica na
    Recepção): quem chama de um setor específico (Financeiro, Coordenação, Coordenação Kids,
    Suporte) traz a conversa para ele, e a resposta do aluno chega lá; a Recepção deixa a
    conversa onde está, para não tirar do Suporte quem está no meio do atendimento só
    porque recebeu o link da aula online. */
export function setorDaChamada<S extends string>(existente: { setor: S } | null, escolhido: S): S {
  if (!existente || escolhido !== 'recepcao') return escolhido;
  return existente.setor;
}

/** O mesmo celular, escrito de um jeito ou de outro. */
export function mesmoTelefone(a?: string, b?: string) {
  if (!a || !b) return false;
  const va = variantesDoTelefone(a);
  return variantesDoTelefone(b).some((x) => va.includes(x));
}

/**
 * Por quem este contato fala: o aluno ligado à conversa e, quando o número é de um
 * responsável, os outros alunos dele (irmãos no Kids). O aluno é a chave, não o
 * telefone: o ligado à mão vem primeiro, mesmo que o número não bata.
 */
export function alunosDoContato<A extends { id: string; telefone?: string; responsavelTelefone?: string; ativo: boolean }>(
  alunos: A[], c: { alunoId?: string | null; waId: string },
): A[] {
  const ligado = c.alunoId ? alunos.find((a) => a.id === c.alunoId) : undefined;
  /* trancado e off continuam sendo o aluno: entram, depois dos ativos */
  const pelofone = alunos.filter((a) => a.id !== ligado?.id
    && (mesmoTelefone(a.telefone, c.waId) || mesmoTelefone(a.responsavelTelefone, c.waId)))
    .sort((a, b) => Number(b.ativo) - Number(a.ativo));
  return ligado ? [ligado, ...pelofone] : pelofone;
}

/** O contato é o responsável deste aluno (e não o próprio aluno)? */
export const falaComoResponsavel = (
  a: { telefone?: string; responsavelTelefone?: string; responsavelNome?: string; trilha?: string }, waId: string,
) => mesmoTelefone(a.responsavelTelefone, waId)
  || (!mesmoTelefone(a.telefone, waId) && (a.trilha === 'kids' || Boolean(a.responsavelNome)));
