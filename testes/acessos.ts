/* Prova de quem abre qual tela e pede quais conversas (src/lib/dominio/acessos.ts).
   As regras do banco têm a prova delas no emulador: npm run test:regras.
   Rodar:  node --experimental-strip-types testes/acessos.ts  */
import { abrirMarcaLida, conversasQueVe, modulosDoPapel, podeAbrir, podeExcluirConversa, SETORES, veSetor } from '../src/lib/dominio/acessos.ts';
import type { Papel, Setor } from '../src/lib/dominio/tipos.ts';

let falhas = 0;
function igual<T>(nome: string, veio: T, esperado: T) {
  if (JSON.stringify(veio) !== JSON.stringify(esperado)) {
    falhas += 1;
    console.log(`  x ${nome}\n    esperado ${JSON.stringify(esperado)}\n    veio     ${JSON.stringify(veio)}`);
  }
}

/* desde 03/12/2026 o sistema é só do atendimento: agenda, alunos, provas e cadastros
   ficam desligados (MODULOS_DESLIGADOS), e o professor fica sem tela nenhuma */
igual('a gestão abre conversas, chat interno, disparos, painel e configurações', modulosDoPapel('admin'), ['conversas', 'chat', 'disparos', 'painel', 'ajustes']);
igual('o gestor também', modulosDoPapel('gestor'), ['conversas', 'chat', 'disparos', 'painel', 'ajustes']);
igual('a recepção abre conversas, chat interno, disparos e configurações', modulosDoPapel('recepcao'), ['conversas', 'chat', 'disparos', 'ajustes']);
igual('a coordenação abre conversas, chat interno e configurações', modulosDoPapel('coordenacao'), ['conversas', 'chat', 'ajustes']);
igual('o professor fica sem tela', modulosDoPapel('professor'), []);
igual('ninguém abre quadros, agenda, alunos, provas nem cadastros', (['admin', 'gestor', 'recepcao', 'coordenacao', 'professor'] as const)
  .flatMap((p) => (['quadros', 'aulas', 'alunos', 'provas', 'cadastros'] as const).map((m) => podeAbrir(p, m))).some(Boolean), false);
igual('o painel é só da gestão', [podeAbrir('recepcao', 'painel'), podeAbrir('coordenacao', 'painel')], [false, false]);

igual('só a gestão pede todas as conversas', [conversasQueVe('admin', []), conversasQueVe('gestor', ['financeiro'])], ['todas', 'todas']);
/* 08/12/2026: a Recepção não vê mais a conversa que está com outro setor */
igual('Naiuri, da Recepção, pede só as da Recepção', [conversasQueVe('recepcao', []), conversasQueVe('recepcao', undefined)], [['recepcao'], ['recepcao']]);
igual('Nadi, da Recepção e do Suporte, pede as duas', conversasQueVe('recepcao', ['suporte']), ['recepcao', 'suporte']);
igual('a Recepção marcada também não repete', conversasQueVe('recepcao', ['recepcao', 'suporte']), ['recepcao', 'suporte']);
igual('Natan pede só as da Coordenação', conversasQueVe('coordenacao', ['coordenacao']), ['coordenacao']);
igual('Karina pede só as da Coordenação Kids', conversasQueVe('coordenacao', ['kids']), ['kids']);
igual('coordenação do Suporte pede só as dele', conversasQueVe('coordenacao', ['suporte']), ['suporte']);
igual('coordenação sem setor não pede nada', [conversasQueVe('coordenacao', []), conversasQueVe('coordenacao', undefined)], [[], []]);
igual('o professor não pede conversa', conversasQueVe('professor', ['recepcao']), []);
igual('setor repetido ou estranho sai do pedido', conversasQueVe('coordenacao', ['kids', 'kids', 'outro' as Setor]), ['kids']);

igual('quem vê a conversa de cada setor', [
  veSetor('coordenacao', ['coordenacao'], 'coordenacao'), veSetor('coordenacao', ['coordenacao'], 'kids'),
  veSetor('professor', ['recepcao'], 'recepcao'),
], [true, false, false]);
igual('a Recepção vê a Recepção e o que é dela, e não a do Financeiro', [
  veSetor('recepcao', [], 'recepcao'), veSetor('recepcao', [], 'financeiro'), veSetor('recepcao', [], 'kids'),
  veSetor('recepcao', ['suporte'], 'suporte'), veSetor('recepcao', ['suporte'], 'coordenacao'),
], [true, false, false, true, false]);
igual('a gestão vê todos os setores, com setor marcado ou sem', SETORES.flatMap((s) => [veSetor('admin', [], s), veSetor('gestor', ['financeiro'], s)]).every(Boolean), true);

igual('abrir tira o "não lida" só de quem atende o setor', [
  abrirMarcaLida('admin', ['financeiro'], 'financeiro'), // Jaziel
  abrirMarcaLida('admin', [], 'financeiro'), // Guilherme olhando
  abrirMarcaLida('admin', [], 'recepcao'),
  abrirMarcaLida('recepcao', [], 'recepcao'), // Naiuri
  abrirMarcaLida('recepcao', ['suporte'], 'suporte'), // Nadi
  abrirMarcaLida('coordenacao', ['kids'], 'kids'), // Karina
  abrirMarcaLida('professor', [], 'recepcao'),
], [true, false, false, true, true, true, false]);

igual('só a gestão exclui conversa', (['admin', 'gestor', 'recepcao', 'coordenacao', 'professor'] as Papel[]).map(podeExcluirConversa), [true, true, false, false, false]);

if (falhas) {
  console.log(`acessos: ${falhas} falha(s)`);
  process.exit(1);
}
console.log('acessos: tudo certo');
