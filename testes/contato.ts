/* Prova do contato: as grafias do celular e por quem o número fala.
   Rodar:  node --experimental-strip-types testes/contato.ts  */
import { alunosDoContato, celularParaChamar, falaComoResponsavel, mesmoTelefone, setorDaChamada, variantesDoTelefone } from '../src/lib/dominio/contato.ts';

let falhas = 0;
function igual<T>(nome: string, veio: T, esperado: T) {
  if (JSON.stringify(veio) !== JSON.stringify(esperado)) {
    falhas += 1;
    console.log(`  x ${nome}\n    esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(veio)}`);
  }
}

/* ---- telefone ---- */
igual('com o 9 gera sem o 9', variantesDoTelefone('5549998965170'), ['5549998965170', '554998965170']);
igual('sem o 9 gera com o 9', variantesDoTelefone('554998965170'), ['554998965170', '5549998965170']);
igual('sem o 55 ganha o 55', variantesDoTelefone('(49) 99896-5170'), ['49998965170', '5549998965170', '554998965170']);
igual('fixo não ganha 9', variantesDoTelefone('554933221100'), ['554933221100']);
igual('vazio', variantesDoTelefone(''), []);
igual('mesmo celular com e sem o 9', mesmoTelefone('+55 49 99896-5170', '554998965170'), true);
igual('celulares diferentes', mesmoTelefone('5549998965170', '5549998965171'), false);
igual('sem telefone não casa', mesmoTelefone('', '5549998965170'), false);

/* ---- por quem o contato fala ---- */
const pedro = { id: 'pedro', nome: 'Pedro', telefone: '', responsavelTelefone: '5549988453310', trilha: 'kids', ativo: true };
const lia = { id: 'lia', nome: 'Lia', telefone: '', responsavelTelefone: '554988453310', trilha: 'kids', ativo: true };
const ana = { id: 'ana', nome: 'Ana', telefone: '5549991112222', ativo: true, trilha: 'adultos' };
const velho = { id: 'velho', nome: 'Velho', telefone: '5549991112222', ativo: false, trilha: 'adultos' };
const todos = [pedro, lia, ana, velho];
igual('responsável fala pelos dois filhos', alunosDoContato(todos, { waId: '5549988453310' }).map((a) => a.id), ['pedro', 'lia']);
igual('o ligado à mão vem primeiro', alunosDoContato(todos, { alunoId: 'lia', waId: '5549988453310' }).map((a) => a.id), ['lia', 'pedro']);
igual('aluno pelo próprio número, o ativo antes do trancado', alunosDoContato(todos, { waId: '554991112222' }).map((a) => a.id), ['ana', 'velho']);
igual('ligado à mão mesmo com outro número', alunosDoContato(todos, { alunoId: 'ana', waId: '5549900000000' }).map((a) => a.id), ['ana']);
igual('número desconhecido', alunosDoContato(todos, { waId: '5549900000000' }), []);
igual('é o responsável', falaComoResponsavel(pedro, '5549988453310'), true);
igual('é o próprio aluno', falaComoResponsavel(ana, '5549991112222'), false);
igual('Kids ligado à mão, número sem cadastro: fala o responsável', falaComoResponsavel({ ...pedro, responsavelTelefone: '' }, '5549900000000'), true);

/* chamar um contato novo (08/12/2026): o celular digitado vira o número da Meta */
igual('com tudo escrito', celularParaChamar('+55 (49) 99123-4567'), '5549991234567');
igual('com DDD, sem o 55', celularParaChamar('49 99123-4567'), '5549991234567');
igual('sem DDD é de Chapecó', celularParaChamar('99123-4567'), '5549991234567');
igual('sem o 9 também serve', celularParaChamar('(54) 9912-3456'), '555499123456');
igual('com o zero do DDD', celularParaChamar('049 99123 4567'), '5549991234567');
igual('curto demais não serve', celularParaChamar('9912'), '');
igual('de fora do Brasil não serve', celularParaChamar('+1 415 555 0100'), '');
igual('vazio não serve', celularParaChamar(''), '');

/* para que setor vai a conversa de quem é chamado (11/12/2026) */
igual('número novo nasce no setor de quem chamou', setorDaChamada(null, 'coordenacao'), 'coordenacao');
igual('número novo chamado pela Recepção nasce na Recepção', setorDaChamada(null, 'recepcao'), 'recepcao');
igual('o Natan chama quem estava na Recepção: a conversa vai para a Coordenação', setorDaChamada({ setor: 'recepcao' }, 'coordenacao'), 'coordenacao');
igual('o Financeiro chama quem estava com o Suporte: vai para o Financeiro', setorDaChamada({ setor: 'suporte' }, 'financeiro'), 'financeiro');
igual('a Recepção manda o link para quem está com o Suporte: fica no Suporte', setorDaChamada({ setor: 'suporte' }, 'recepcao'), 'suporte');
igual('a Recepção chama quem estava na Recepção: fica', setorDaChamada({ setor: 'recepcao' }, 'recepcao'), 'recepcao');
igual('o mesmo setor: fica', setorDaChamada({ setor: 'kids' }, 'kids'), 'kids');

if (falhas) { console.log(`\n${falhas} falha(s) no contato.`); process.exit(1); }
console.log('contato: tudo certo');
