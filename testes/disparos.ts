/* Prova dos disparos: quem entra na lista, para que número vai e o andamento.
   Rodar:  node --experimental-strip-types testes/disparos.ts  */
import {
  oQueFaltaNoDisparo,
  alunosDaLista, destinatariosDoDisparo, destinoDoAluno, estadoDepoisDoLote, leAvulso, leLista, listaParaGravar,
  niveisDosAlunos, nomeDoArquivo, pdfDeExemplo, podeComecarLote, podeDisparar, primeiroNome, problemaDoArquivo, proximosDoLote,
  quantosPorNivel, contaDoNivel, resumoDoDisparo, telefoneDeEnvio,
  type AlunoDoDisparo, type ListaDeDisparo,
} from '../src/lib/dominio/disparos.ts';
import { BIBLIOTECA, pedidoParaMeta, modelosParaEnviar, situacaoDaBiblioteca, situacaoDaMeta } from '../src/lib/dominio/modelos.ts';

let falhas = 0;
function igual<T>(nome: string, veio: T, esperado: T) {
  if (JSON.stringify(veio) !== JSON.stringify(esperado)) {
    falhas += 1;
    console.log(`  x ${nome}\n    esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(veio)}`);
  }
}

/* ---- telefone ---- */
igual('com DDD ganha o 55', telefoneDeEnvio('(49) 99123-4567'), '5549991234567');
igual('já com 55 fica', telefoneDeEnvio('+55 49 99123-4567'), '5549991234567');
igual('fixo com DDD serve', telefoneDeEnvio('49 3322-1100'), '554933221100');
igual('DDD 55 (Santa Maria) ganha o 55 do país', telefoneDeEnvio('55 99123-4567'), '5555991234567');
igual('sem DDD não serve', telefoneDeEnvio('99123-4567'), '');
igual('vazio', telefoneDeEnvio(''), '');
igual('nulo', telefoneDeEnvio(null), '');

/* ---- alunos ---- */
const a = (id: string, nivel: string, extra: Partial<AlunoDoDisparo> = {}): AlunoDoDisparo =>
  ({ id, nome: `Aluno ${id}`, nivel, ativo: true, situacao: 'ativo', telefone: `55499910000${id.padStart(2, '0').slice(-2)}`, ...extra });
const alunos: AlunoDoDisparo[] = [
  a('1', 'A2', { codigo: '150' }),
  a('2', 'A2', { codigo: '120' }),
  a('3', 'B1', { codigo: '130' }),
  a('4', 'B1', { situacao: 'trancado', ativo: false }),
  a('5', 'B2'),
  a('6', 'a2 ', { codigo: '9' }),                                // nível escrito torto
  a('7', 'A2', { telefone: '' }),                                // sem telefone
  a('8', 'Kids 2', { menor: true, telefone: '', responsavelTelefone: '49988453310', responsavelNome: 'Cláudia Bortoli' }),
  a('9', 'Kids 2', { menor: true, telefone: '', responsavelTelefone: '554988453310', responsavelNome: 'Cláudia Bortoli' }), // irmão, sem o 9
  a('10', 'A1', { situacao: 'off', ativo: false }),
];

igual('níveis na ordem da escola, só com aluno ativo', niveisDosAlunos(alunos), ['A2', 'B1', 'B2', 'Kids 2']);
const conta = quantosPorNivel(alunos);
igual('conta do A2 junta o escrito torto', contaDoNivel(conta, 'A2'), 4);
igual('trancado não conta', contaDoNivel(conta, 'B1'), 1);

const lista = (o: Partial<ListaDeDisparo>): ListaDeDisparo =>
  ({ id: 'l', nome: 'Lista', niveis: [], incluidos: [], tirados: [], avulsos: [], ...o });

igual('A2: os ativos do nível, em ordem de código',
  alunosDaLista(lista({ niveis: ['A2'] }), alunos).map((x) => x.id), ['6', '2', '1', '7']);
igual('tirado sai, mesmo sendo do nível',
  alunosDaLista(lista({ niveis: ['A2'], tirados: ['2'] }), alunos).map((x) => x.id), ['6', '1', '7']);
igual('incluído à mão entra, mesmo trancado',
  alunosDaLista(lista({ niveis: ['B1'], incluidos: ['4'] }), alunos).map((x) => x.id), ['3', '4']);
igual('trancado do nível não entra sozinho',
  alunosDaLista(lista({ niveis: ['B1'] }), alunos).map((x) => x.id), ['3']);

/* ---- para onde vai ---- */
igual('adulto recebe no próprio número', destinoDoAluno(alunos[0]),
  { ok: true, destino: { nome: 'Aluno 1', telefone: '5549991000001', alunoId: '1' } });
igual('Kids vai para o responsável, que é quem o modelo cumprimenta', destinoDoAluno(alunos[7]),
  { ok: true, destino: { nome: 'Cláudia Bortoli', telefone: '5549988453310', alunoId: '8', aluno: 'Aluno 8' } });
igual('sem telefone no cadastro, vale o da conversa ligada', destinoDoAluno(alunos[6], '5549990001234'),
  { ok: true, destino: { nome: 'Aluno 7', telefone: '5549990001234', alunoId: '7' } });
igual('sem telefone nenhum fica de fora, com o motivo', destinoDoAluno(alunos[6]),
  { ok: false, motivo: 'sem telefone no cadastro' });
igual('telefone incompleto fica de fora, com o motivo', destinoDoAluno({ ...alunos[6], telefone: '99123' }),
  { ok: false, motivo: 'telefone incompleto no cadastro' });

/* ---- o disparo inteiro ---- */
const a2 = lista({ niveis: ['A2'] });
const b1 = lista({ niveis: ['B1'], incluidos: ['1'] });                 // o aluno 1 está nas duas
const kids = lista({ niveis: ['Kids 2'] });
const d = destinatariosDoDisparo([a2, b1], alunos);
igual('A2 e B1: cada número uma vez', d.destinatarios.map((x) => x.alunoId), ['6', '2', '1', '3']);
igual('quem está nas duas listas conta como repetido', d.repetidos, 1);
igual('quem não tem telefone aparece fora', d.fora, [{ alunoId: '7', nome: 'Aluno 7', motivo: 'sem telefone no cadastro' }]);
const k = destinatariosDoDisparo([kids], alunos);
igual('irmãos do Kids com o mesmo responsável: uma mensagem só', k.destinatarios.length, 1);
igual('e o outro irmão conta como repetido', k.repetidos, 1);
const comAvulso = destinatariosDoDisparo([lista({ niveis: ['B2'], avulsos: [{ nome: 'Teacher Bruna', telefone: '5549991230000' }] })], alunos);
igual('contato avulso entra', comAvulso.destinatarios.map((x) => x.nome), ['Aluno 5', 'Teacher Bruna']);
const repetidoAvulso = destinatariosDoDisparo([lista({ niveis: ['B2'], avulsos: [{ nome: 'De novo', telefone: '554991000005' }] })], alunos);
igual('avulso com o número de um aluno (sem o 9) não repete', repetidoAvulso.destinatarios.length, 1);

/* ---- a lista digitada ---- */
igual('avulso sem nome', leAvulso('  ', '49991234567'), { ok: false, erro: 'Escreva o nome de quem recebe.' });
igual('avulso sem DDD', leAvulso('Bruna', '991234567'), { ok: false, erro: 'Escreva o celular com DDD, por exemplo (49) 99123-4567.' });
igual('avulso certo', leAvulso(' Teacher  Bruna ', '(49) 99123-4567'), { ok: true, contato: { nome: 'Teacher Bruna', telefone: '5549991234567' } });
igual('gravar limpa e tira repetido', listaParaGravar({
  nome: '  Conversation   A2 ', niveis: ['A2', 'A2 '], incluidos: ['1', '1'], tirados: [],
  avulsos: [{ nome: 'X', telefone: '5549991234567' }, { nome: 'Y', telefone: '554991234567' }],
}), { nome: 'Conversation A2', niveis: ['A2'], incluidos: ['1'], tirados: [], avulsos: [{ nome: 'X', telefone: '5549991234567' }] });
igual('ler do banco sem confiar no formato', leLista({ id: 'x', niveis: ['A2', 3], avulsos: [{ telefone: '1' }, 'lixo'] }), {
  id: 'x', nome: 'Lista sem nome', niveis: ['A2'], incluidos: [], tirados: [], avulsos: [{ nome: '', telefone: '1' }],
});

/* ---- o arquivo ---- */
igual('PDF certo passa', problemaDoArquivo('Conversation 01.pdf', 'application/pdf', 1000), '');
igual('Word não', problemaDoArquivo('material.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 1000), 'O material precisa ser um PDF.');
igual('PDF grande demais', problemaDoArquivo('a.pdf', 'application/pdf', 21 * 1024 * 1024), 'O PDF passa de 20 MB. Diminua o arquivo e tente de novo.');
igual('nome do arquivo sem acento nem barra', nomeDoArquivo('Conversation/Semana 1º — A2.PDF'), 'Conversation Semana 1 A2.pdf');
igual('nome vazio vira material', nomeDoArquivo(''), 'material.pdf');
igual('primeiro nome', primeiroNome('Giovana Lazzari'), 'Giovana');
igual('nome que é número não serve para o Oi', primeiroNome('5549991234567'), 'tudo bem');

/* ---- o andamento ---- */
const envios = [{ estado: 'enviado' }, { estado: 'pendente' }, { estado: 'falhou' }, { estado: 'pendente' }] as const;
igual('resumo', resumoDoDisparo([...envios]), { total: 4, enviados: 1, falhas: 1, pendentes: 2 });
igual('o próximo lote pega só os pendentes', proximosDoLote([...envios], 1), [1]);
igual('lote todo', proximosDoLote([...envios]), [1, 3]);
const agora = new Date('2026-12-03T15:00:00Z');
igual('lote começa sem trava', podeComecarLote({ estado: 'enviando' }, agora), true);
igual('lote não começa com trava valendo', podeComecarLote({ estado: 'enviando', travaAte: '2026-12-03T15:01:00Z' }, agora), false);
igual('lote começa com trava vencida', podeComecarLote({ estado: 'enviando', travaAte: '2026-12-03T14:59:00Z' }, agora), true);
igual('parado não manda', podeComecarLote({ estado: 'parado' }, agora), false);
igual('com pendente segue enviando', estadoDepoisDoLote({ estado: 'enviando' }, [...envios]), 'enviando');
igual('sem pendente conclui', estadoDepoisDoLote({ estado: 'enviando' }, [{ estado: 'enviado' }, { estado: 'falhou' }]), 'concluido');
igual('parado no meio fica parado', estadoDepoisDoLote({ estado: 'parado' }, [...envios]), 'parado');

/* ---- quem dispara ---- */
igual('recepção dispara', podeDisparar('recepcao'), true);
igual('gestão dispara', podeDisparar('gestor') && podeDisparar('admin'), true);
igual('coordenação não dispara', podeDisparar('coordenacao'), false);
igual('professor não dispara', podeDisparar('professor'), false);

/* ---- o PDF de exemplo ---- */
const pdf = new TextDecoder().decode(pdfDeExemplo());
igual('o exemplo começa como PDF', pdf.startsWith('%PDF-1.4'), true);
igual('e termina como PDF', pdf.trimEnd().endsWith('%%EOF'), true);
const startxref = Number(/startxref\n(\d+)/.exec(pdf)?.[1]);
igual('o startxref aponta para a tabela', pdf.slice(startxref, startxref + 4), 'xref');
const tabela = [...pdf.matchAll(/(\d{10}) 00000 n /g)].map((x) => Number(x[1]));
igual('cada entrada da tabela aponta para o seu objeto', tabela.map((p, i) => pdf.slice(p).startsWith(`${i + 1} 0 obj`)), [true, true, true, true, true]);

/* ---- o modelo com o PDF ---- */
const material = BIBLIOTECA.find((m) => m.nome === 'material_semana');
igual('o modelo do material existe e é Utilidade', [material?.categoria, material?.cabecalho], ['UTILITY', 'documento']);
if (material) {
  const pedido = pedidoParaMeta(material, 'HANDLE');
  igual('o pedido leva o cabeçalho de documento com o exemplo', pedido.components[0], {
    type: 'HEADER', format: 'DOCUMENT', example: { header_handle: ['HANDLE'] },
  });
  igual('e o corpo logo depois', (pedido.components[1] as { type: string }).type, 'BODY');
  const s = situacaoDaBiblioteca(material, 'aprovado', '2026-12-03T00:00:00Z');
  igual('a situação marca que tem arquivo', s.temArquivo, true);
  igual('modelo com arquivo não aparece na escolha da conversa',
    modelosParaEnviar([s]).length, 0);
}
const daMeta = situacaoDaMeta({
  id: '1', name: 'material_semana', language: 'pt_BR', status: 'APPROVED', category: 'UTILITY',
  components: [{ type: 'HEADER', format: 'DOCUMENT' }, { type: 'BODY', text: 'Oi, {{1}}! Material de {{2}} da semana, qualquer dúvida responda.' }],
}, '2026-12-03T00:00:00Z');
igual('a situação lida da Meta também marca o arquivo', daMeta.temArquivo, true);
const semArquivo = situacaoDaMeta({
  id: '2', name: 'chamada_aluno', language: 'pt_BR', status: 'APPROVED',
  components: [{ type: 'HEADER', format: 'TEXT', text: 'Nexus' }, { type: 'BODY', text: 'Oi, {{1}}!' }],
}, '2026-12-03T00:00:00Z');
igual('cabeçalho de texto não é arquivo', semArquivo.temArquivo, false);

const base = { modeloAprovado: true, listas: 1, numeros: 1, temPdf: true, assunto: 'conversation' };
igual('falta: tudo pronto, nada falta', oQueFaltaNoDisparo(base), null);
igual('falta: lista sem tocar e PDF sem escolher (o print de 04/12)', oQueFaltaNoDisparo({ ...base, listas: 0, numeros: 0, temPdf: false }),
  'Para enviar, falta tocar numa lista (ela fica laranja) e escolher o PDF.');
igual('falta: lista sem ninguém com celular', oQueFaltaNoDisparo({ ...base, numeros: 0 }), 'Para enviar, falta alguém com celular nas listas escolhidas.');
igual('falta: modelo, PDF e assunto', oQueFaltaNoDisparo({ ...base, modeloAprovado: false, temPdf: false, assunto: ' ' }),
  'Para enviar, falta a Meta aprovar o modelo, escolher o PDF e dizer do que é o material.');

if (falhas) {
  console.log(`disparos: ${falhas} caso(s) falharam`);
  process.exit(1);
}
console.log('disparos: tudo certo');
