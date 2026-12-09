/* Prova do chat interno da equipe: quem lê cada chat, quem é avisado, o que a mensagem
   leva e como aparece na lista.
   Rodar:  node --experimental-strip-types testes/chat-interno.ts  */
import {
  CANAIS, ID_GERAL, avisoDoChat, idDoCanal, idDoDireto, leArquivo, leContato, leIdDoChat, limpaTexto,
  naoLidasDe, nomeDoChat, outroDoDireto, pastaDoChat, pessoasDoChat, podeLerChat, podeMexer, previaDaMensagem,
  problemaDaMensagem, quemRecebe, retratoDaConversa, tamanhoLegivel, totalNaoLidas, usaOChat,
  duracaoDoAudio, idDoGrupo, leMudancaDoGrupo, listaDeNomes, naoLidasDoGrupo, planoDoGrupo, previaDoArquivo,
} from '../src/lib/dominio/chat-interno.ts';
import type { Papel, Setor } from '../src/lib/dominio/tipos';

let falhas = 0;
function igual<T>(nome: string, veio: T, esperado: T) {
  if (JSON.stringify(veio) !== JSON.stringify(esperado)) {
    falhas += 1;
    console.log(`  x ${nome}\n    esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(veio)}`);
  }
}

/* a equipe de Chapecó (ids de mentira) */
const p = (id: string, nome: string, papel: Papel, setores: Setor[] = [], ativo = true) => ({ id, nome, papel, setores, ativo });
const EQUIPE = [
  p('gui', 'Guilherme', 'admin', ['recepcao', 'financeiro', 'coordenacao', 'kids', 'suporte']),
  p('jaziel', 'Jaziel', 'admin', ['financeiro']),
  p('nadi', 'Nadi', 'recepcao', ['recepcao', 'suporte']),
  p('naiuri', 'Naiuri', 'recepcao'),
  p('natan', 'Natan', 'coordenacao', ['coordenacao']),
  p('karina', 'Karina', 'coordenacao', ['kids']),
  p('bruna', 'Bruna', 'professor'),
  p('saiu', 'Quem saiu', 'recepcao', ['recepcao'], false),
];

/* ---------- ids ---------- */
igual('direto tem o mesmo id quem quer que comece', idDoDireto('natan', 'jaziel'), idDoDireto('jaziel', 'natan'));
igual('direto: os dois uids em ordem', idDoDireto('natan', 'jaziel'), 'dm_jaziel_natan');
igual('canal do setor', idDoCanal('financeiro'), 'setor-financeiro');
igual('a lista de canais: Geral e os 5 setores', CANAIS, ['geral', 'setor-recepcao', 'setor-financeiro', 'setor-coordenacao', 'setor-kids', 'setor-suporte']);
igual('lê o geral', leIdDoChat(ID_GERAL), { tipo: 'geral' });
igual('lê o canal', leIdDoChat('setor-kids'), { tipo: 'setor', setor: 'kids' });
igual('setor que não existe não é chat', leIdDoChat('setor-vendas'), null);
igual('lê o direto', leIdDoChat('dm_jaziel_natan'), { tipo: 'direto', membros: ['jaziel', 'natan'] });
igual('direto fora de ordem não vale (seriam dois chats para o mesmo par)', leIdDoChat('dm_natan_jaziel'), null);
igual('direto consigo mesmo não vale', leIdDoChat('dm_natan_natan'), null);
igual('direto com três não vale', leIdDoChat('dm_a_b_c'), null);
igual('qualquer outro nome não é chat', leIdDoChat('conversas'), null);
igual('uid do Firebase cabe no direto', leIdDoChat(idDoDireto('Xk3P9aBcDeF0gH1iJ2kL3mN4oP5q', 'u-natan'))?.tipo, 'direto');

/* ---------- quem lê ---------- */
igual('professor não usa o chat', usaOChat('professor'), false);
igual('recepção usa o chat', usaOChat('recepcao'), true);
igual('todo mundo que atende lê o Geral', ['gui', 'nadi', 'natan'].map((u) => podeLerChat(u, 'recepcao', 'geral')), [true, true, true]);
igual('a coordenação lê o canal do Financeiro (é para pedir coisa a ele)', podeLerChat('natan', 'coordenacao', 'setor-financeiro'), true);
igual('o professor não lê o Geral', podeLerChat('bruna', 'professor', 'geral'), false);
igual('o direto é dos dois', podeLerChat('natan', 'coordenacao', 'dm_jaziel_natan'), true);
igual('nem a gestão lê o direto dos outros', podeLerChat('gui', 'admin', 'dm_jaziel_natan'), false);
igual('sem login não lê', podeLerChat('', 'admin', 'geral'), false);
igual('id inventado não se lê', podeLerChat('gui', 'admin', 'setor-vendas'), false);
igual('o outro do direto', outroDoDireto('dm_jaziel_natan', 'natan'), 'jaziel');
igual('o outro do direto, do outro lado', outroDoDireto('dm_jaziel_natan', 'jaziel'), 'natan');

/* ---------- nomes ---------- */
igual('nome do Geral', nomeDoChat('geral', 'gui', EQUIPE), 'Geral');
igual('nome do canal', nomeDoChat('setor-kids', 'gui', EQUIPE), 'Coordenação Kids');
igual('no direto aparece o nome do outro', nomeDoChat('dm_jaziel_natan', 'natan', EQUIPE), 'Jaziel');
igual('direto com quem saiu da equipe', nomeDoChat('dm_natan_zzz', 'natan', EQUIPE), 'Alguém que saiu da equipe');

/* ---------- quem é avisado ---------- */
igual('Geral: a equipe toda que atende, menos quem escreveu, o professor e o inativo',
  quemRecebe('geral', 'nadi', EQUIPE), ['gui', 'jaziel', 'naiuri', 'natan', 'karina']);
igual('canal do Financeiro: quem atende o Financeiro (gestão marcada também)',
  quemRecebe('setor-financeiro', 'nadi', EQUIPE), ['gui', 'jaziel']);
igual('canal do Financeiro: quem já escreveu ali fica sabendo da resposta',
  quemRecebe('setor-financeiro', 'jaziel', EQUIPE, ['nadi', 'jaziel']), ['gui', 'nadi']);
igual('canal da Recepção: a Naiuri atende a Recepção sem marcar',
  quemRecebe('setor-recepcao', 'natan', EQUIPE), ['gui', 'nadi', 'naiuri']);
igual('canal do Suporte: a Nadi', quemRecebe('setor-suporte', 'naiuri', EQUIPE), ['gui', 'nadi']);
igual('direto: só o outro', quemRecebe('dm_jaziel_natan', 'natan', EQUIPE), ['jaziel']);
igual('direto com quem saiu: ninguém', quemRecebe('dm_natan_saiu', 'natan', EQUIPE), []);
igual('id inventado: ninguém', quemRecebe('xyz', 'natan', EQUIPE), []);

/* ---------- a mensagem ---------- */
igual('texto limpo nas pontas, quebras mantidas', limpaTexto('  oi\r\n\r\ntudo bem?  '), 'oi\n\ntudo bem?');
igual('muitas linhas em branco viram três', limpaTexto('a\n\n\n\n\n\nb'), 'a\n\n\nb');
igual('vazio não vai', problemaDaMensagem({ texto: '   ' }), 'Escreva a mensagem ou anexe alguma coisa.');
igual('só o contato vai', problemaDaMensagem({ texto: '', contato: { nome: 'A', numero: '5549991234567' } }), '');
igual('texto comprido não vai', problemaDaMensagem({ texto: 'a'.repeat(4001) }).startsWith('A mensagem passou'), true);
igual('contato com número daqui', leContato({ nome: '  Rafael   Lazzari ', numero: '(49) 99876-5432' }), { nome: 'Rafael Lazzari', numero: '5549998765432' });
igual('contato sem nome leva o número', leContato({ nome: '', numero: '49 99876-5432' }), { nome: '+5549998765432', numero: '5549998765432' });
igual('contato sem número não vai', leContato({ nome: 'Fulano', numero: 'abc' }), null);
igual('contato de fora não vai', leContato({ nome: 'Fulano', numero: '+1 415 555 0123' }), null);

const arq = { caminho: `${pastaDoChat('setor-financeiro')}/123-boleto.pdf`, nome: 'boleto.pdf', mime: 'application/pdf', tamanho: 120000 };
igual('arquivo da pasta do chat vale', leArquivo('setor-financeiro', arq), arq);
igual('arquivo de outra pasta não vale', leArquivo('geral', arq), null);
igual('arquivo com .. não vale', leArquivo('geral', { ...arq, caminho: 'chat-interno/geral/../dm_a_b/x.pdf' }), null);
igual('arquivo grande demais não vale', leArquivo('setor-financeiro', { ...arq, tamanho: 21 * 1024 * 1024 }), null);
igual('tipo esquisito não vale', leArquivo('setor-financeiro', { ...arq, mime: 'text/html; <script>' }), null);
igual('tamanho em KB', tamanhoLegivel(120000), '117 KB');
igual('tamanho em MB', tamanhoLegivel(2.5 * 1024 * 1024), '2,5 MB');

/* ---------- o retrato da conversa ---------- */
const conversa = {
  id: 'c1', nome: 'Giovana Bortolini', waId: '5549999207743', setor: 'financeiro' as Setor,
  etiquetas: ['Financeiro', 'Boleto'], observacao: '  mãe do Pedro   (Kids 2) ',
  ultimaPreviaTexto: 'Consegue me mandar a 2ª via?', ultimaEm: '2026-12-09T10:40:00Z',
  analise: {
    assunto: 'Financeiro', situacao: 'pendente', resumo: 'Pediu a 2ª via do boleto de dezembro.',
    problema: 'Boleto vencido, quer pagar sem multa.', nota: 4, avaliacao: '', sentimento: 'neutro', ate: '', em: '',
  },
};
igual('o retrato leva o que a equipe precisa', retratoDaConversa(conversa as never), {
  conversaId: 'c1', nome: 'Giovana Bortolini', waId: '5549999207743', setor: 'financeiro',
  etiquetas: ['Financeiro', 'Boleto'], observacao: 'mãe do Pedro (Kids 2)',
  ultima: 'Consegue me mandar a 2ª via?', ultimaEm: '2026-12-09T10:40:00Z',
  assunto: 'Financeiro', situacao: 'pendente', resumo: 'Pediu a 2ª via do boleto de dezembro.',
  problema: 'Boleto vencido, quer pagar sem multa.',
});
igual('sem leitura da IA, o retrato fica sem ela',
  retratoDaConversa({ id: 'c2', nome: '', waId: '5549991234567', setor: 'recepcao', etiquetas: [] } as never),
  { conversaId: 'c2', nome: '+5549991234567', waId: '5549991234567', setor: 'recepcao' });

/* ---------- a lista ---------- */
igual('prévia do texto', previaDaMensagem({ texto: 'Jaziel, a Giovana\npediu a 2ª via' }), 'Jaziel, a Giovana pediu a 2ª via');
igual('prévia da conversa', previaDaMensagem({ texto: '', conversa: { nome: 'Giovana' } as never }), '💬 Conversa: Giovana');
igual('prévia do contato', previaDaMensagem({ texto: '', contato: { nome: 'Rafael', numero: '55' } }), '📇 Contato: Rafael');
igual('prévia do arquivo', previaDaMensagem({ texto: '', arquivo: arq }), '📎 boleto.pdf');
igual('prévia da apagada', previaDaMensagem({ texto: 'x', apagada: true }), 'Mensagem apagada');
igual('prévia comprida corta', previaDaMensagem({ texto: 'a'.repeat(200) }).length, 120);
igual('quem escreveu mexe', podeMexer({ autorId: 'nadi' }, 'nadi'), true);
igual('ninguém mexe na dos outros', podeMexer({ autorId: 'nadi' }, 'gui'), false);
igual('a apagada não se mexe mais', podeMexer({ autorId: 'nadi', apagada: true }, 'nadi'), false);
const chats: { id: string; naoLidas?: Record<string, number>; ultimaEm?: string }[] = [
  { id: 'geral', naoLidas: { nadi: 2, gui: 1 }, ultimaEm: '2026-12-09T10:00:00Z' },
  { id: 'dm_jaziel_nadi', naoLidas: { nadi: 3 }, ultimaEm: '2026-12-09T11:00:00Z' },
  { id: 'setor-kids' },
];
igual('não lidas de uma pessoa', naoLidasDe(chats[0], 'nadi'), 2);
igual('não lidas de quem não tem', naoLidasDe(chats[2], 'nadi'), 0);
igual('total do menu', totalNaoLidas(chats, 'nadi'), 5);
igual('pessoas: quem conversou por último primeiro, depois por nome, sem professor nem inativo',
  pessoasDoChat(EQUIPE, 'nadi', chats).map((x) => x.id), ['jaziel', 'gui', 'karina', 'naiuri', 'natan']);

/* ---------- o aviso no aparelho ---------- */
igual('aviso do canal', avisoDoChat('setor-financeiro', 'Financeiro', 'Nadi', 'a Giovana pediu a 2ª via'), {
  titulo: 'Financeiro: Nadi', corpo: 'a Giovana pediu a 2ª via', link: '/chat?c=setor-financeiro', tag: 'chat-setor-financeiro',
});
igual('aviso do direto', avisoDoChat('dm_jaziel_nadi', 'Jaziel', 'Nadi', 'oi').titulo, 'Nadi (chat interno)');

/* ---------- os grupos ---------- */
const G = idDoGrupo('Ab12Cd34Ef56');
igual('lê o grupo', leIdDoChat(G), { tipo: 'grupo' });
igual('grupo de chave curta não é chat', leIdDoChat('grupo-abc'), null);
igual('grupo com caractere estranho não é chat', leIdDoChat('grupo-Ab12Cd34/x'), null);
igual('quem está no grupo lê', podeLerChat('nadi', 'recepcao', G, ['nadi', 'jaziel']), true);
igual('quem não está no grupo não lê, nem a gestão', podeLerChat('gui', 'admin', G, ['nadi', 'jaziel']), false);
igual('sem a lista de quem está, ninguém lê o grupo', podeLerChat('nadi', 'recepcao', G), false);
igual('o professor não lê nem estando na lista', podeLerChat('bruna', 'professor', G, ['bruna', 'nadi']), false);
igual('o nome do grupo vem do chat', nomeDoChat(G, 'nadi', EQUIPE, { nome: 'Comprovantes' }), 'Comprovantes');
igual('grupo: avisa quem está nele, menos quem escreveu, inativo e professor',
  quemRecebe(G, 'nadi', EQUIPE, [], ['nadi', 'jaziel', 'gui', 'saiu', 'bruna']), ['gui', 'jaziel']);
igual('lista de nomes: um', listaDeNomes(['Nadi']), 'Nadi');
igual('lista de nomes: dois', listaDeNomes(['Nadi', 'Jaziel']), 'Nadi e Jaziel');
igual('lista de nomes: três', listaDeNomes(['Nadi', 'Jaziel', 'Natan']), 'Nadi, Jaziel e Natan');

const NADI = { uid: 'nadi', nome: 'Nadi' };
const criado = planoDoGrupo(null, NADI, { acao: 'criar', nome: '  Comprovantes  ', membros: ['jaziel', 'gui', 'jaziel', 'nadi', 'bruna', 'saiu'] }, EQUIPE);
igual('criar: nome limpo', criado.nome, 'Comprovantes');
igual('criar: quem cria primeiro, sem repetir, sem professor nem inativo', criado.membros, ['nadi', 'jaziel', 'gui']);
igual('criar: quem cria cuida do grupo', criado.donoId, 'nadi');
igual('criar: os outros são avisados', criado.ganham, ['jaziel', 'gui']);
igual('criar: o aviso no grupo', criado.aviso, 'Nadi criou o grupo "Comprovantes"');
igual('criar sem nome', planoDoGrupo(null, NADI, { acao: 'criar', nome: ' ', membros: ['jaziel'] }, EQUIPE).erro, 'Dê um nome ao grupo.');
igual('criar sem ninguém', planoDoGrupo(null, NADI, { acao: 'criar', nome: 'X', membros: ['nadi', 'bruna'] }, EQUIPE).erro,
  'Escolha pelo menos uma pessoa para o grupo.');
igual('nome comprido corta em 50', planoDoGrupo(null, NADI, { acao: 'criar', nome: 'a'.repeat(80), membros: ['jaziel'] }, EQUIPE).nome.length, 50);

const grupo = { nome: 'Comprovantes', membros: ['nadi', 'jaziel', 'gui'], donoId: 'nadi' };
const JAZIEL = { uid: 'jaziel', nome: 'Jaziel' };
igual('renomear: qualquer um do grupo', planoDoGrupo(grupo, JAZIEL, { acao: 'renomear', nome: 'Comprovantes do mês' }, EQUIPE).aviso,
  'Jaziel mudou o nome do grupo para "Comprovantes do mês"');
igual('renomear para o mesmo nome não faz nada', planoDoGrupo(grupo, JAZIEL, { acao: 'renomear', nome: 'Comprovantes' }, EQUIPE).nada, true);
igual('quem não está no grupo não mexe', planoDoGrupo(grupo, { uid: 'natan', nome: 'Natan' }, { acao: 'renomear', nome: 'Y' }, EQUIPE).erro,
  'Você não está mais neste grupo.');
const pos = planoDoGrupo(grupo, JAZIEL, { acao: 'por', membros: ['natan', 'karina', 'nadi', 'bruna'] }, EQUIPE);
igual('pôr: só quem ainda não está e pode', pos.ganham, ['natan', 'karina']);
igual('pôr: entram no fim', pos.membros, ['nadi', 'jaziel', 'gui', 'natan', 'karina']);
igual('pôr: o aviso', pos.aviso, 'Jaziel pôs Natan e Karina no grupo');
igual('pôr ninguém novo', planoDoGrupo(grupo, JAZIEL, { acao: 'por', membros: ['nadi'] }, EQUIPE).erro, 'Escolha alguém que ainda não está no grupo.');
igual('tirar: só quem cuida', planoDoGrupo(grupo, JAZIEL, { acao: 'tirar', uid: 'gui' }, EQUIPE).erro,
  'Só quem cuida do grupo tira alguém. Peça para Nadi.');
const tirado = planoDoGrupo(grupo, NADI, { acao: 'tirar', uid: 'gui' }, EQUIPE);
igual('tirar: quem cuida tira', [tirado.membros, tirado.saem, tirado.aviso], [['nadi', 'jaziel'], ['gui'], 'Nadi tirou Guilherme do grupo']);
const saiu = planoDoGrupo(grupo, JAZIEL, { acao: 'tirar', uid: 'jaziel' }, EQUIPE);
igual('sair: qualquer um sai', [saiu.membros, saiu.aviso], [['nadi', 'gui'], 'Jaziel saiu do grupo']);
const donoSaiu = planoDoGrupo(grupo, NADI, { acao: 'tirar', uid: 'nadi' }, EQUIPE);
igual('quem cuida e sai passa para o próximo', donoSaiu.donoId, 'jaziel');
igual('quem cuidava saiu da equipe: qualquer um tira',
  planoDoGrupo({ ...grupo, membros: ['saiu', 'nadi', 'jaziel'], donoId: 'saiu' }, JAZIEL, { acao: 'tirar', uid: 'saiu' }, EQUIPE).erro, '');

igual('não lidas: quem entra ganha 1, quem sai some, quem mexeu zera',
  naoLidasDoGrupo({ nadi: 2, jaziel: 3, gui: 1 }, { membros: ['nadi', 'jaziel', 'natan'], ganham: ['natan'] }, 'jaziel'),
  { nadi: 2, jaziel: 0, natan: 1 });
igual('pedido de criar', leMudancaDoGrupo({ acao: 'criar', nome: 'X', membros: ['a', 'b/../c', 3] }), { acao: 'criar', nome: 'X', membros: ['a'] });
igual('pedido de tirar sem quem', leMudancaDoGrupo({ acao: 'tirar' }), null);
igual('pedido estranho', leMudancaDoGrupo({ acao: 'apagar' }), null);

/* ---------- áudio e foto ---------- */
igual('duração do áudio', [duracaoDoAudio(7), duracaoDoAudio(62), duracaoDoAudio(725)], ['0:07', '1:02', '12:05']);
igual('prévia do áudio gravado', previaDoArquivo({ nome: 'audio.m4a', mime: 'audio/mp4', duracao: 42 }), '🎤 Áudio (0:42)');
igual('prévia da foto', previaDoArquivo({ nome: 'image.jpg', mime: 'image/jpeg' }), '📷 Foto');
igual('prévia do comprovante em PDF', previaDoArquivo({ nome: 'comprovante.pdf', mime: 'application/pdf' }), '📎 comprovante.pdf');
const audio = leArquivo('geral', { caminho: 'chat-interno/geral/1-audio.webm', nome: 'audio.webm', mime: 'audio/webm;codecs=opus', tamanho: 9000, duracao: 12.4 });
igual('áudio: o tipo sem o codec e a duração arredondada', [audio?.mime, audio?.duracao], ['audio/webm', 12]);
igual('duração só no áudio', leArquivo('geral', { caminho: 'chat-interno/geral/1-a.pdf', nome: 'a.pdf', mime: 'application/pdf', tamanho: 9, duracao: 3 })?.duracao, undefined);
igual('aviso do grupo vindo do próprio grupo', avisoDoChat(G, 'Comprovantes', '', 'Nadi pôs você no grupo').titulo, 'Comprovantes');
igual('aviso do grupo com quem escreveu', avisoDoChat(G, 'Comprovantes', 'Nadi', 'oi').titulo, 'Comprovantes: Nadi');
igual('aviso do grupo não se mexe', podeMexer({ autorId: 'nadi', sistema: true }, 'nadi'), false);

if (falhas) { console.log(`\n${falhas} falha(s) no chat interno.`); process.exit(1); }
console.log('chat interno: tudo certo');
