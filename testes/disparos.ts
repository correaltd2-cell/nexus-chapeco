/* Prova dos disparos: quem está na lista, o Excel que vai e volta, para que número vai,
   o envio de sábado, as pastas por semana e o andamento.
   Rodar:  node --experimental-strip-types testes/disparos.ts  */
import {
  AJUDA_DO_EXCEL, SABADO_PADRAO, camposParaPreencher, celularDaPlanilha, faltaNoModelo, mensagemDoDisparo, nomeDoDisparo, textoDoEnvio, valoresDoEnvio, chaveDoContato, contaDaLista, destinatariosDoDisparo, destinoDoContato,
  destinoSugerido, diaEmChapeco, ehSabado, estadoDepoisDoLote, horaDoSabadoValida, leContato, leEnvioDeSabado, leExcelDasListas,
  leLista, linhasDoExcel, listaParaGravar, nomeDoArquivo, oQueFaltaNoDisparo, oQueFazNoSabado, pdfDeExemplo, planoDaImportacao,
  podeComecarLote, podeDisparar, porSemana, primeiroCelular, primeiroNome, problemaDoArquivo, proximosDoLote, proximosSabados,
  resumoDoDisparo, semanasParaGuardar, situacaoDoSabado, telefoneDeEnvio, vezDoSabado,
  type EnvioDeSabado, type GrupoDoExcel, type ListaDeDisparo,
} from '../src/lib/dominio/disparos.ts';
import { abreXlsx, escreveXlsx } from '../src/lib/dominio/xlsx.ts';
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

/* ---- a linha da lista ---- */
igual('primeiro celular que serve, de dois na célula', primeiroCelular('49 3322-11 / (49) 99123-4567'), { telefone: '5549991234567', ok: true });
igual('nenhum serve: os números como vieram', primeiroCelular('99123-4567'), { telefone: '991234567', ok: false });
igual('celular legível na planilha', celularDaPlanilha('5549991234567'), '(49) 99123-4567');
igual('fixo legível na planilha', celularDaPlanilha('554933221100'), '(49) 3322-1100');
igual('incompleto fica como veio', celularDaPlanilha('991234567'), '991234567');
igual('o mesmo contato com e sem o 9', chaveDoContato({ nome: 'Ana Souza', telefone: '5549991234567' }) === chaveDoContato({ nome: 'ana  souza', telefone: '554991234567' }), true);
igual('irmãos com o celular da mãe são duas linhas', chaveDoContato({ nome: 'Ana', telefone: '5549991234567' }) === chaveDoContato({ nome: 'Beto', telefone: '5549991234567' }), false);

igual('adulto recebe no próprio número', destinoDoContato({ nome: 'Ana Souza', telefone: '49991234567' }),
  { ok: true, destino: { nome: 'Ana Souza', telefone: '5549991234567' } });
igual('Kids: o responsável recebe e é cumprimentado', destinoDoContato({ nome: 'Lucas', telefone: '5549988453310', responsavel: 'Cláudia Bortoli' }),
  { ok: true, destino: { nome: 'Cláudia Bortoli', telefone: '5549988453310', aluno: 'Lucas' } });
igual('sem celular fica de fora', destinoDoContato({ nome: 'Ana', telefone: '' }), { ok: false, motivo: 'sem celular' });
igual('celular incompleto fica de fora', destinoDoContato({ nome: 'Ana', telefone: '991234' }), { ok: false, motivo: 'celular incompleto' });

/* ---- o disparo inteiro: só as listas, nada da planilha de marcação ---- */
const lista = (id: string, nome: string, contatos: ListaDeDisparo['contatos']): ListaDeDisparo => ({ id, nome, contatos });
const a2 = lista('a2', 'Conversation A2', [
  { nome: 'Ana', telefone: '5549991000001' },
  { nome: 'Beto', telefone: '5549991000002' },
  { nome: 'Caio', telefone: '' },
  { nome: 'Lucas', telefone: '5549988453310', responsavel: 'Cláudia' },
  { nome: 'Lara', telefone: '554988453310', responsavel: 'Cláudia' },        // irmã, sem o 9
]);
const b1 = lista('b1', 'Conversation B1', [
  { nome: 'Dani', telefone: '5549991000003' },
  { nome: 'Ana', telefone: '5549991000001' },                                 // está nas duas
]);
const d = destinatariosDoDisparo([a2, b1]);
igual('A2 e B1: cada número uma vez', d.destinatarios.map((x) => x.nome), ['Ana', 'Beto', 'Cláudia', 'Dani']);
igual('cada um diz de que lista veio', d.destinatarios.map((x) => x.lista), ['Conversation A2', 'Conversation A2', 'Conversation A2', 'Conversation B1']);
igual('irmãos e quem está nas duas listas contam como repetidos', d.repetidos, 2);
igual('quem não tem celular aparece fora, com a lista', d.fora, [{ nome: 'Caio', motivo: 'sem celular', lista: 'Conversation A2' }]);
igual('conta da lista', contaDaLista(a2), { contatos: 5, numeros: 3, semCelular: 1 });

/* ---- a lista digitada ---- */
igual('contato sem nome', leContato('  ', '49991234567'), { ok: false, erro: 'Escreva o nome do aluno.' });
igual('contato sem DDD', leContato('Bruna', '991234567'), { ok: false, erro: 'Escreva o celular com DDD, por exemplo (49) 99123-4567.' });
igual('contato certo', leContato(' Teacher  Bruna ', '(49) 99123-4567'), { ok: true, contato: { nome: 'Teacher Bruna', telefone: '5549991234567' } });
igual('contato do Kids com responsável', leContato('Lucas', '49988453310', ' Cláudia '), { ok: true, contato: { nome: 'Lucas', telefone: '5549988453310', responsavel: 'Cláudia' } });
igual('gravar limpa, tira a linha repetida e apaga o que era da lista antiga', listaParaGravar({
  nome: '  Conversation   A2 ',
  contatos: [{ nome: 'X  Y', telefone: '5549991234567' }, { nome: 'x y', telefone: '554991234567' }, { nome: 'Z', telefone: '(49) 9912' }],
}), { nome: 'Conversation A2', contatos: [{ nome: 'X Y', telefone: '5549991234567' }, { nome: 'Z', telefone: '499912' }], niveis: [], incluidos: [], tirados: [], avulsos: [] });
igual('ler do banco sem confiar no formato', leLista({ id: 'x', contatos: [{ telefone: '1' }, 'lixo', { nome: 'A', telefone: '2', responsavel: 3 }] }), {
  id: 'x', nome: 'Lista sem nome', contatos: [{ nome: '', telefone: '1' }, { nome: 'A', telefone: '2' }],
});
igual('lista antiga por nível: não traz ninguém da marcação, avisa e guarda o avulso', leLista({
  id: 'v', nome: 'Conversation A2', niveis: ['A2'], incluidos: ['aluno1'], tirados: [], avulsos: [{ nome: 'Teacher', telefone: '5549991230000' }],
}), { id: 'v', nome: 'Conversation A2', contatos: [{ nome: 'Teacher', telefone: '5549991230000' }], antiga: true });

/* ---- o Excel que a recepção arrasta ---- */
const excel = leExcelDasListas([
  { nome: 'Como usar', linhas: [['Como usar esta planilha'], ['Cada linha é um aluno.']] },
  { nome: 'Listas', linhas: [
    ['Lista de envio de dezembro'],                                         // um título antes dos títulos
    ['Nível', 'Nome do aluno', 'WhatsApp', 'Responsável', 'Celular do responsável'],
    ['A2', 'Ana Souza', '(49) 99100-0001', '', ''],
    ['A2', 'Lucas', '', 'Cláudia', '49 98845-3310'],                        // Kids: o celular é o da mãe
    ['', '', '', '', ''],                                                   // linha em branco
    ['B1', 'Beto', '49 99100-0002 / 49 3322-1100', '', ''],
    ['b1 ', 'Caio', '9912', '', ''],                                         // celular incompleto
    ['B1', 'beto', '554991000002', '', ''],                                  // a mesma linha, sem o 9
  ] },
]);
igual('Excel: lê por lista, pula a aba de ajuda e a linha em branco', excel.ok && {
  grupos: excel.grupos.map((g) => [g.nome, g.contatos.length, g.repetidos, g.semCelular]),
  coluna: excel.temColunaDeLista, ignoradas: excel.abasIgnoradas, linhas: excel.linhas,
}, { grupos: [['A2', 2, 0, 0], ['B1', 2, 1, 1]], coluna: true, ignoradas: ['Como usar'], linhas: 5 });
igual('Excel: o Kids leva o responsável e o celular dele', excel.ok && excel.grupos[0].contatos[1], { nome: 'Lucas', telefone: '5549988453310', responsavel: 'Cláudia' });
igual('Excel: de dois números na célula, o primeiro que serve', excel.ok && excel.grupos[1].contatos[0].telefone, '5549991000002');
const porAba = leExcelDasListas([
  { nome: 'Conversation A2', linhas: [['Nome', 'Celular'], ['Ana', '49991000001']] },
  { nome: 'Conversation B1', linhas: [['Aluno', 'Telefone'], ['Dani', '49991000003']] },
]);
igual('Excel sem coluna Lista: cada aba é uma lista', porAba.ok && porAba.grupos.map((g) => g.nome), ['Conversation A2', 'Conversation B1']);
igual('Excel sem títulos', leExcelDasListas([{ nome: 'P', linhas: [['Ana', '49991000001']] }]),
  { ok: false, erro: 'Não achei os títulos Nome e Celular. A primeira linha do Excel precisa ter os títulos (Lista, Nome, Celular). Baixe as listas em Excel para ver o modelo.' });
igual('Excel só com títulos', leExcelDasListas([{ nome: 'P', linhas: [['Nome', 'Celular']] }]),
  { ok: false, erro: 'O Excel não tem nenhum contato embaixo dos títulos.' });
igual('o código do aluno não é confundido com o celular', leExcelDasListas([{ nome: 'P', linhas: [['Cod', 'Nome', 'Número', 'Celular'], ['15', 'Ana', '3', '49991000001']] }]).ok, true);

/* ---- o que muda ao salvar o Excel ---- */
const existentes = [a2, b1, lista('k', 'Kids sábado', [{ nome: 'Zeca', telefone: '5549991000099' }])];
igual('"A2" no Excel acha "Conversation A2"', destinoSugerido('A2', existentes), { tipo: 'lista', id: 'a2' });
igual('nome igual, sem acento nem caixa', destinoSugerido('conversation b1', existentes), { tipo: 'lista', id: 'b1' });
igual('sem certeza vira lista nova', destinoSugerido('B2', existentes), { tipo: 'nova', nome: 'B2' });
const grupos: GrupoDoExcel[] = [
  { nome: 'A2', repetidos: 0, semCelular: 0, contatos: [{ nome: 'Ana', telefone: '5549991000001' }, { nome: 'Eva', telefone: '5549991000005' }] },
  { nome: 'B1', repetidos: 0, semCelular: 0, contatos: [{ nome: 'Dani', telefone: '5549991000003' }, { nome: 'Beto', telefone: '554991000002' }] },
  { nome: 'B2', repetidos: 0, semCelular: 0, contatos: [{ nome: 'Fábio', telefone: '5549991000006' }] },
];
const plano = planoDaImportacao(grupos, existentes, {});
const resumo = plano.listas.map((p) => ({ nome: p.nome, entram: p.entram.map((c) => c.nome), saem: p.saem.map((c) => c.nome), ficam: p.ficam }));
igual('o plano diz quem entra, quem sai e quem fica em cada lista', resumo, [
  { nome: 'Conversation A2', entram: ['Eva'], saem: ['Beto', 'Caio', 'Lucas', 'Lara'], ficam: 1 },
  { nome: 'Conversation B1', entram: ['Beto'], saem: ['Ana'], ficam: 1 },
  { nome: 'B2', entram: ['Fábio'], saem: [], ficam: 0 },
]);
igual('quem saiu de uma lista do Excel e entrou em outra mudou de lista', plano.movidos, [
  { nome: 'Beto', de: 'Conversation A2', para: 'Conversation B1' },
]);
igual('a lista que não está no Excel fica como está', plano.listas.some((p) => p.nome === 'Kids sábado'), false);
const naoImporta = planoDaImportacao(grupos, existentes, { B2: { tipo: 'nao' }, B1: { tipo: 'lista', id: 'a2' } });
igual('não importar um grupo, e juntar dois grupos na mesma lista', [naoImporta.ignorados, naoImporta.listas.map((p) => [p.nome, p.grupos, p.contatos.length])],
  [1, [['Conversation A2', ['A2', 'B1'], 4]]]);

/* ---- e o Excel que a tela baixa volta igual ---- */
const linhas = linhasDoExcel([a2]);
igual('o Excel baixado tem os títulos e uma linha por contato', [linhas[0], linhas.length, linhas[4]],
  [['Lista', 'Nome', 'Celular', 'Responsável'], 6, ['Conversation A2', 'Lucas', '(49) 98845-3310', 'Cláudia']]);
const arquivo = escreveXlsx([{ nome: 'Listas', linhas, titulos: true, larguras: [22, 30, 18, 24] }, { nome: 'Como usar', linhas: AJUDA_DO_EXCEL }]);
const pasta = abreXlsx(arquivo);
igual('o .xlsx gerado abre com as duas abas', pasta.abas, ['Listas', 'Como usar']);
igual('e a aba das listas volta como foi escrita', pasta.linhas('Listas'), linhas.map((l) => { const c = [...l]; while (c.length && !c[c.length - 1]) c.pop(); return c; }));
const deVolta = leExcelDasListas(pasta.abas.map((nome) => ({ nome, linhas: pasta.linhas(nome) })));
igual('baixar e subir sem mexer não muda nada na lista', deVolta.ok && planoDaImportacao(deVolta.grupos, existentes, {}).listas.map((p) => [p.nome, p.entram.length, p.saem.length]),
  [['Conversation A2', 0, 0]]);
igual('texto com & e < não quebra o arquivo', abreXlsx(escreveXlsx([{ nome: 'A/B', linhas: [['Nome', 'Celular'], ['Tom & <Jerry>', '49991000001']] }])).linhas('A B'),
  [['Nome', 'Celular'], ['Tom & <Jerry>', '49991000001']]);

/* ---- o envio de sábado ---- */
const sex = new Date('2026-12-04T15:00:00Z');                 // sexta, 12h em Chapecó
const sab = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 5, h + 3, m));   // sábado 05/12, hora de Chapecó
igual('o dia em Chapecó, não em Londres', diaEmChapeco(new Date('2026-12-05T02:30:00Z')), '2026-12-04');
igual('os próximos sábados a partir de sexta', proximosSabados(sex, 3), ['2026-12-05', '2026-12-12', '2026-12-19']);
igual('no sábado, o de hoje entra', proximosSabados(sab(15), 2), ['2026-12-05', '2026-12-12']);
igual('sábado de verdade', [ehSabado('2026-12-05'), ehSabado('2026-12-06'), ehSabado('2026-13-05')], [true, false, false]);
const cfg = (o: Partial<EnvioDeSabado> = {}): EnvioDeSabado => ({ ...SABADO_PADRAO, ligado: true, listaIds: ['a2'], ...o });
const comPdf = { '2026-12-05': { pdf: { caminho: 'disparos/sabado-2026-12-05/m.pdf', nome: 'm.pdf', tamanho: 10, por: 'Nadi', em: '' } } };
igual('sábado antes das 9h: ainda não', vezDoSabado(cfg({ semanas: comPdf }), sab(8, 59)), null);
igual('sábado às 9h: é a vez', vezDoSabado(cfg({ semanas: comPdf }), sab(9)), '2026-12-05');
igual('sexta não é sábado', vezDoSabado(cfg({ semanas: comPdf }), sex), null);
igual('desligado não manda', vezDoSabado(cfg({ ligado: false, semanas: comPdf }), sab(10)), null);
igual('depois das 21h o sábado passou', vezDoSabado(cfg({ semanas: comPdf }), sab(21)), null);
igual('já enviado não volta', vezDoSabado(cfg({ semanas: { '2026-12-05': { estado: 'enviado' } } }), sab(10)), null);
igual('faltou PDF às 9h: tenta de novo quando subirem', vezDoSabado(cfg({ semanas: { '2026-12-05': { estado: 'sem_pdf' } } }), sab(10)), '2026-12-05');
igual('falhou na Meta: não insiste sozinho', vezDoSabado(cfg({ semanas: { '2026-12-05': { estado: 'falhou' } } }), sab(10)), null);
igual('criando há pouco: outra rodada está nele', vezDoSabado(cfg({ semanas: { '2026-12-05': { estado: 'criando', em: sab(9, 55).toISOString() } } }), sab(10)), null);
igual('criando há muito: a rodada caiu, confere de novo', vezDoSabado(cfg({ semanas: { '2026-12-05': { estado: 'criando', em: sab(9).toISOString() } } }), sab(10)), '2026-12-05');
igual('sem PDF: não manda', oQueFazNoSabado(cfg(), '2026-12-05'), { faz: 'sem_pdf', motivo: 'Ninguém subiu o PDF desta semana.' });
igual('sem lista: não manda', oQueFazNoSabado(cfg({ listaIds: [], semanas: comPdf }), '2026-12-05').faz, 'sem_lista');
igual('pulado: não manda', oQueFazNoSabado(cfg({ semanas: { '2026-12-05': { ...comPdf['2026-12-05'], pular: true } } }), '2026-12-05').faz, 'pulado');
igual('com tudo: manda o PDF da semana', oQueFazNoSabado(cfg({ semanas: comPdf }), '2026-12-05').faz, 'enviar');
igual('a tela: programado', situacaoDoSabado(cfg({ semanas: comPdf }), '2026-12-05', sex), { texto: 'Programado para 9h', tom: 'pronto' });
igual('a tela: hora quebrada', situacaoDoSabado(cfg({ hora: '09:30', semanas: comPdf }), '2026-12-05', sex).texto, 'Programado para 9h30');
igual('a tela: falta o PDF', situacaoDoSabado(cfg(), '2026-12-12', sex), { texto: 'Falta o PDF', tom: 'falta' });
igual('a tela: sábado que passou sem sair', situacaoDoSabado(cfg(), '2026-11-28', sex), { texto: 'Não saiu', tom: 'ruim' });
igual('a tela: enviado', situacaoDoSabado(cfg({ semanas: { '2026-11-28': { estado: 'enviado' } } }), '2026-11-28', sex).tom, 'feito');
igual('ler a configuração sem confiar no formato', leEnvioDeSabado({ ligado: 'sim', hora: '25:00', listaIds: ['a2', 3, 'x/y'], semanas: { lixo: {}, '2026-12-05': { estado: 'zzz', pular: true } } }),
  { ligado: false, hora: '09:00', listaIds: ['a2'], assunto: 'conversation', semanas: { '2026-12-05': { pular: true } } });
igual('hora do sábado: das 7h às 20h', [horaDoSabadoValida('07:00'), horaDoSabadoValida('06:59'), horaDoSabadoValida('20:00'), horaDoSabadoValida('20:15')], [true, false, true, false]);
igual('guarda só as semanas dos últimos 70 dias', Object.keys(semanasParaGuardar({ '2026-09-19': {}, '2026-09-26': {}, '2026-12-12': {} }, sex)), ['2026-09-26', '2026-12-12']);

/* ---- o histórico em pastas por semana ---- */
const disp = (criadoEm: string, estados: ('enviado' | 'falhou' | 'pendente')[], fora = 0) => ({
  criadoEm, envios: estados.map((estado) => ({ nome: 'x', telefone: '1', estado })), fora: Array.from({ length: fora }, () => ({ nome: 'y', motivo: 'sem celular' })),
});
const semanas = porSemana([
  disp('2026-12-05T12:00:00Z', ['enviado', 'enviado', 'falhou'], 1),   // sábado 05/12
  disp('2026-12-01T13:00:00Z', ['enviado']),                            // terça 01/12
  disp('2026-11-28T12:00:00Z', ['enviado', 'pendente']),                // sábado 28/11
  disp('2026-11-30T02:00:00Z', ['falhou']),                             // domingo 29/11 à noite em Chapecó
]);
igual('pastas por semana, a mais nova em cima', semanas.map((s) => [s.rotulo, s.disparos.length, s.enviados, s.falhas, s.pendentes, s.fora]), [
  ['30/11 a 05/12', 2, 3, 1, 0, 1],
  ['23/11 a 28/11', 2, 1, 1, 1, 0],
]);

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

/* ---- disparo com outro modelo aprovado, sem PDF (15/12/2026: "quero mandar aviso das férias") ---- */
{
  const recesso = BIBLIOTECA.find((m) => m.nome === 'recesso_escola')!;
  const [m] = modelosParaEnviar([situacaoDaBiblioteca(recesso, 'aprovado', '2026-12-15T00:00:00Z')]);
  igual('o recesso aprovado pode ir no disparo', m?.situacao.nome, 'recesso_escola');
  igual('o primeiro nome não se preenche: sai o de cada um', camposParaPreencher(m).map((c) => c.rotulo),
    ['início do recesso', 'fim do recesso', 'volta das aulas']);
  igual('diz o que falta, sem o primeiro nome', faltaNoModelo(m, ['', '20/12', '', '']), ['fim do recesso', 'volta das aulas']);
  igual('campo em branco não passa', mensagemDoDisparo(m, ['', '20/12', ' ', '12/01']),
    { ok: false, erro: 'Falta preencher: fim do recesso.' });
  const r = mensagemDoDisparo(m, ['Qualquer', '20/12', '11/01', '12/01']);
  igual('o primeiro nome digitado é ignorado e o campo dele fica vazio', r.ok && r.mensagem.valores, ['', '20/12', '11/01', '12/01']);
  igual('guarda o campo do nome', r.ok && r.mensagem.doNome, [0]);
  igual('guarda os botões do modelo', r.ok && r.mensagem.respostas, ['Entendi']);
  if (r.ok) {
    const d = { assunto: r.mensagem.titulo, mensagem: r.mensagem };
    igual('cada um recebe o próprio primeiro nome', valoresDoEnvio(d, 'MARIA EDUARDA SOUZA'), ['Maria', '20/12', '11/01', '12/01']);
    igual('nome que é só número: o modelo não sai vazio', valoresDoEnvio(d, '5549991234567')[0], 'tudo bem');
    igual('o texto como o aluno lê', textoDoEnvio(d, 'Bruno Lima'),
      'Oi, Bruno! A Nexus English Center Chapecó fica em recesso de 20/12 a 11/01, e as aulas voltam em 12/01. Se precisar de algo nesse período, é só deixar a mensagem por aqui que a gente responde na volta.');
    igual('o nome do disparo na tela é o título do modelo', nomeDoDisparo(d), 'Recesso da escola');
  }
  igual('o material continua com o primeiro nome e o assunto', valoresDoEnvio({ assunto: 'conversation' }, 'Ana Paula'), ['Ana', 'conversation']);
  igual('o material na tela é o nome do PDF', nomeDoDisparo({ arquivo: { caminho: 'x', nome: 'aula.pdf', tamanho: 1 } }), 'aula.pdf');
  igual('o que falta no disparo com modelo: escolher o modelo',
    oQueFaltaNoDisparo({ modeloAprovado: false, listas: 1, numeros: 3, temPdf: false, assunto: '', modelo: { escolhido: false, falta: [] } }),
    'Para enviar, falta escolher o modelo.');
  igual('o que falta no disparo com modelo: os campos',
    oQueFaltaNoDisparo({ modeloAprovado: false, listas: 1, numeros: 3, temPdf: false, assunto: '', modelo: { escolhido: true, falta: ['fim do recesso'] } }),
    'Para enviar, falta preencher fim do recesso.');
  igual('disparo com modelo pronto não pede PDF nem o modelo do material',
    oQueFaltaNoDisparo({ modeloAprovado: false, listas: 1, numeros: 3, temPdf: false, assunto: '', modelo: { escolhido: true, falta: [] } }), null);
}

if (falhas) {
  console.log(`disparos: ${falhas} caso(s) falharam`);
  process.exit(1);
}
console.log('disparos: tudo certo');
