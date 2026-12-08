/* Prova dos nomes dos contatos pela base de alunos (08/12/2026). Nomes e números de
   mentira: a base de verdade nunca entra no repositório.
   Rodar:  node --experimental-strip-types testes/nomes-dos-contatos.ts  */
import {
  chaveDoCelular, contatoValido, leBaseDeNomes, nomeDoNumero, planoDosNomes,
} from '../src/lib/dominio/nomes-dos-contatos.ts';

let falhas = 0;
function igual<T>(nome: string, veio: T, esperado: T) {
  if (JSON.stringify(veio) !== JSON.stringify(esperado)) {
    falhas += 1;
    console.log(`  x ${nome}\n    esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(veio)}`);
  }
}

/* o mesmo celular, de todo jeito, vira uma chave só (com o 9) */
const certo = '5549991234567';
igual('DDD e número', chaveDoCelular('49991234567'), certo);
igual('com máscara', chaveDoCelular('(49) 99123-4567'), certo);
igual('com +55', chaveDoCelular('+55 49 99123-4567'), certo);
igual('sem o 9 (10 dígitos)', chaveDoCelular('4991234567'), certo);
igual('sem o 9, com 55 (12 dígitos), como a Meta manda', chaveDoCelular('554991234567'), certo);
igual('completo', chaveDoCelular('5549991234567'), certo);
igual('com zero na frente', chaveDoCelular('049991234567'), certo);
igual('celular que começa com 8, sem o 9', chaveDoCelular('4988123456'), '5549988123456');
igual('DDD 55 (Santa Maria), 11 dígitos', chaveDoCelular('55991234567'), '5555991234567');
igual('fixo fica sem o 9', chaveDoCelular('4933221100'), '554933221100');
igual('curto demais', chaveDoCelular('99123456'), '');
igual('vazio', chaveDoCelular(''), '');
igual('13 dígitos sem o 9 não existe', chaveDoCelular('5549881234567'), '');
igual('com e sem o 9 batem', chaveDoCelular('554988123456') === chaveDoCelular('(49) 98812-3456'), true);

/* o nome de quem divide o número */
igual('um aluno', nomeDoNumero(['ANA SILVA']), 'ANA SILVA');
igual('adulto antes do menor', nomeDoNumero(['PEDRO SILVA - menor', 'ANA SILVA']), 'ANA SILVA / PEDRO SILVA - menor');
igual('dois menores na ordem da planilha', nomeDoNumero(['TIAGO - menor', 'BIA - menor']), 'TIAGO - menor / BIA - menor');

/* a planilha */
const base = leBaseDeNomes([{ nome: 'Sheet1', linhas: [
  ['Nome', 'Telefone'],
  ['ANA SILVA', '49991234567'],
  ['PEDRO SILVA - menor', '4991234567'],          // o mesmo número, sem o 9
  ['Carla  Souza', '(49) 98812-3456'],           // espaço sobrando sai, o resto fica como está
  ['SEM TELEFONE', ''],
  ['', '49999990000'],
  ['NUMERO CURTO', '9912345'],
  ['DOIS NUMEROS', '49 99111-2222 / 49 99333-4444'],
  ['ANA SILVA', '49991234567'],                   // repetida: não entra duas vezes
  ['', ''],
] }]);
igual('leu', base.ok, true);
if (base.ok) {
  igual('contatos', base.contatos.map((c) => [c.chave, c.nome]), [
    ['5549991234567', 'ANA SILVA / PEDRO SILVA - menor'],
    ['5549988123456', 'Carla Souza'],
    ['5549991112222', 'DOIS NUMEROS'],
    ['5549993334444', 'DOIS NUMEROS'],
  ]);
  igual('compartilhados', base.compartilhados, 1);
  igual('linhas lidas (a vazia não conta)', base.linhas, 8);
  igual('problemas', base.problemas.map((p) => [p.linha, p.nome, p.motivo]), [
    [5, 'SEM TELEFONE', 'sem telefone'],
    [6, '', 'sem nome'],
    [7, 'NUMERO CURTO', 'telefone incompleto'],
  ]);
}
igual('cabeçalho com outros nomes', leBaseDeNomes([{ nome: 'x', linhas: [['Aluno', 'WhatsApp'], ['ANA', '49991234567']] }]).ok, true);
igual('cabeçalho mais abaixo', leBaseDeNomes([{ nome: 'x', linhas: [['Base de alunos'], [], ['NOME', 'CELULAR'], ['ANA', '49991234567']] }]).ok, true);
const semColunas = leBaseDeNomes([{ nome: 'x', linhas: [['Fulano', 'Beltrano'], ['ANA', '49991234567']] }]);
igual('sem as colunas', semColunas.ok ? '' : semColunas.erro, 'Não achei as colunas Nome e Telefone. A primeira linha da planilha precisa ter esses dois títulos.');
const outraAba = leBaseDeNomes([{ nome: 'capa', linhas: [['Nexus']] }, { nome: 'alunos', linhas: [['Nome', 'Telefone'], ['ANA', '49991234567']] }]);
igual('acha na outra aba', outraAba.ok && outraAba.contatos.length, 1);

/* as conversas que já existem */
const plano = planoDosNomes(
  [{ chave: '5549991234567', nome: 'ANA SILVA' }, { chave: '5549988123456', nome: 'Carla Souza' }, { chave: '5549900000000', nome: 'NINGUEM' }],
  [
    { id: 'c1', waId: '554991234567', nome: 'Aninha 🌸' },     // a Meta mandou sem o 9
    { id: 'c2', waId: '5549988123456', nome: 'Carla Souza' },  // já está certo
    { id: 'c3', waId: '5547999990000', nome: 'Outro' },        // não está na base
  ],
);
igual('renomeia com e sem o 9', plano.renomear, [{ id: 'c1', de: 'Aninha 🌸', para: 'ANA SILVA' }]);
igual('iguais', plano.iguais, 1);
igual('sem conversa ainda', plano.semConversa, 1);

/* o que chega no servidor é conferido de novo */
igual('contato válido', contatoValido({ chave: '5549991234567', nome: ' ANA ' }), { chave: '5549991234567', nome: 'ANA' });
igual('chave que não é a canônica', contatoValido({ chave: '554991234567', nome: 'ANA' }), null);
igual('sem nome', contatoValido({ chave: '5549991234567', nome: '' }), null);
igual('tipo errado', contatoValido({ chave: 5549991234567, nome: 'ANA' }), null);

if (falhas) { console.log(`\n${falhas} falha(s) nos nomes dos contatos.`); process.exit(1); }
console.log('nomes dos contatos: tudo certo');
