/* Prova das regras do Firestore (firestore.rules) no emulador: quem lê e grava o quê,
   papel por papel (26/11/2026). Dados inventados; nada toca o banco de verdade.
   Só a gestão vê todas as conversas; a Recepção, as da Recepção e as dos setores dela
   (08/12/2026); Natan e Karina (coordenação) só o setor de cada um;
   o professor só as aulas dele; quem está sem acesso, nada.
   Rodar (precisa de Java):  npm run test:regras
   (sobe o emulador do Firestore pelo firebase-tools e roda este arquivo) */
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, setDoc, addDoc, updateDoc, collection, query, where } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-nexus',
  firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
});
await env.clearFirestore();
await env.withSecurityRulesDisabled(async (ctx) => {
  const bd = ctx.firestore();
  const perfil = (id, papel, extra = {}) => setDoc(doc(bd, 'perfis', id), { nome: id, papel, ativo: true, setores: [], ...extra });
  await perfil('adm', 'admin');
  await perfil('rec', 'recepcao');
  await perfil('nadi', 'recepcao', { setores: ['recepcao', 'suporte'] });
  await setDoc(doc(bd, 'perfis', 'recsem'), { nome: 'x', papel: 'recepcao', ativo: true });
  await perfil('jaziel', 'admin', { setores: ['financeiro'] });
  await perfil('natan', 'coordenacao', { setores: ['coordenacao'] });
  await perfil('karina', 'coordenacao', { setores: ['kids'] });
  await setDoc(doc(bd, 'perfis', 'semsetor'), { nome: 'x', papel: 'coordenacao', ativo: true });
  await perfil('prof', 'professor');
  await perfil('prof2', 'professor');
  await perfil('fora', 'recepcao', { ativo: false });
  for (const [id, setor] of [['c1', 'recepcao'], ['c2', 'coordenacao'], ['c3', 'kids'], ['c4', 'financeiro'], ['c5', 'suporte']]) await setDoc(doc(bd, 'conversas', id), { setor, nome: id, naoLidas: 1 });
  for (const [id, c] of [['m1', 'c1'], ['m2', 'c2'], ['m3', 'c3'], ['m4', 'c4'], ['m5', 'c5']]) await setDoc(doc(bd, 'mensagens', id), { conversaId: c, texto: 'oi', criadaEm: '2026-11-26' });
  const aula = (id, professorId) => ({ inicio: '2026-11-27T21:30:00.000Z', fim: '2026-11-27T22:30:00.000Z', status: 'agendado', professorId, alunoIds: ['al1'], alunos: [{ id: 'al1', nome: 'A', presenca: null }], modalidade: 'presencial' });
  await setDoc(doc(bd, 'agendamentos', 'g1'), aula('g1', 'prof'));
  await setDoc(doc(bd, 'agendamentos', 'g2'), aula('g2', 'prof2'));
  await setDoc(doc(bd, 'agendamentos/g1/alunos', 'al1'), { alunoId: 'al1', nomeAluno: 'A', presenca: null, obs: '' });
  await setDoc(doc(bd, 'agendamentos/g2/alunos', 'al1'), { alunoId: 'al1', nomeAluno: 'A', presenca: null, obs: '' });
  await setDoc(doc(bd, 'alunos', 'al1'), { nome: 'A', telefone: '5549999999999' });
  await setDoc(doc(bd, 'quadros', 'q1'), { nome: 'Recepção' });
  await setDoc(doc(bd, 'cartoes', 'k1'), { titulo: 'x' });
  await setDoc(doc(bd, 'agendadas', 'ag1'), { conversaId: 'c1' });
  await setDoc(doc(bd, 'bloqueios', 'b1'), { tipo: 'reuniao', professorId: 'prof', inicio: 'a', fim: 'b' });
  await setDoc(doc(bd, 'modulos', 'mo1'), { nome: 'A' });
  await setDoc(doc(bd, 'provas_portal', 'op1'), { alunoId: 'al1' });
  await setDoc(doc(bd, 'config', 'atendimento'), { x: 1 });
  await setDoc(doc(bd, 'listas_disparo', 'ld1'), { nome: 'Conversation A2', niveis: ['A2'], incluidos: [], tirados: [], avulsos: [] });
  await setDoc(doc(bd, 'disparos', 'dp1'), { assunto: 'conversation', estado: 'concluido', envios: [] });
});

let falhas = 0;
async function deve(nome, pode, promessa) {
  try {
    if (pode) await assertSucceeds(promessa); else await assertFails(promessa);
  } catch (e) {
    falhas += 1;
    console.log(`  x ${nome}: esperava ${pode ? 'PODE' : 'NÃO PODE'} (${String(e.message || e).slice(0, 140)})`);
  }
}
const como = (uid) => env.authenticatedContext(uid).firestore();
const nota = (conversaId) => ({ conversaId, autor: 'humano', texto: 'nota', criadaEm: '2026-11-26' });

/* recepção (08/12/2026): só as conversas da Recepção e dos setores dela. A que foi
   passada para o Financeiro some da tela e volta, com o histórico, quando volta. */
{
  const bd = como('rec');
  const naRecepcao = query(collection(bd, 'conversas'), where('setor', 'in', ['recepcao']));
  await deve('recepção: listar todas as conversas é recusado', false, getDocs(collection(bd, 'conversas')));
  await deve('recepção: lista as conversas da Recepção', true, getDocs(naRecepcao));
  await deve('recepção: pedir o Financeiro junto é recusado', false, getDocs(query(collection(bd, 'conversas'), where('setor', 'in', ['recepcao', 'financeiro']))));
  await deve('recepção: abre a conversa da Recepção', true, getDoc(doc(bd, 'conversas', 'c1')));
  await deve('recepção: não abre a conversa que está com o Financeiro', false, getDoc(doc(bd, 'conversas', 'c4')));
  await deve('recepção: não abre a da Coordenação', false, getDoc(doc(bd, 'conversas', 'c2')));
  await deve('recepção: lê as mensagens da conversa dela', true, getDocs(query(collection(bd, 'mensagens'), where('conversaId', '==', 'c1'))));
  await deve('recepção: não lê as mensagens da do Financeiro', false, getDocs(query(collection(bd, 'mensagens'), where('conversaId', '==', 'c4'))));
  await deve('recepção: não lê mensagem do Financeiro pelo id', false, getDoc(doc(bd, 'mensagens', 'm4')));
  await deve('recepção: não marca como lida a do Financeiro', false, updateDoc(doc(bd, 'conversas', 'c4'), { naoLidas: 0 }));
  await deve('recepção: marca como lida a dela', true, updateDoc(doc(bd, 'conversas', 'c1'), { naoLidas: 0 }));
  await deve('recepção: grava nota na conversa dela', true, addDoc(collection(bd, 'mensagens'), nota('c1')));
  await deve('recepção: não grava nota na do Financeiro', false, addDoc(collection(bd, 'mensagens'), nota('c4')));
  await deve('recepção: lê quadros', true, getDocs(collection(bd, 'quadros')));
  await deve('recepção: lê alunos', true, getDocs(collection(bd, 'alunos')));
  await deve('recepção: lê a agenda inteira', true, getDocs(collection(bd, 'agendamentos')));
  await deve('recepção sem setor gravado: lista as da Recepção', true, getDocs(query(collection(como('recsem'), 'conversas'), where('setor', 'in', ['recepcao']))));
  await deve('nadi: lista Recepção e Suporte', true, getDocs(query(collection(como('nadi'), 'conversas'), where('setor', 'in', ['recepcao', 'suporte']))));
  await deve('nadi: abre a do Suporte', true, getDoc(doc(como('nadi'), 'conversas', 'c5')));
  await deve('nadi: não abre a do Financeiro', false, getDoc(doc(como('nadi'), 'conversas', 'c4')));
  await deve('jaziel: lista todas as conversas', true, getDocs(collection(como('jaziel'), 'conversas')));
  await deve('admin: lê as mensagens do Financeiro', true, getDocs(query(collection(como('adm'), 'mensagens'), where('conversaId', '==', 'c4'))));
  /* a conversa volta para a Recepção: aparece de novo, com as mensagens de antes */
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'conversas', 'c4'), { setor: 'recepcao' }));
  await deve('recepção: abre a que voltou do Financeiro', true, getDoc(doc(bd, 'conversas', 'c4')));
  await deve('recepção: lê o histórico da que voltou', true, getDocs(query(collection(bd, 'mensagens'), where('conversaId', '==', 'c4'))));
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'conversas', 'c4'), { setor: 'financeiro' }));
}
/* coordenação: só o setor dela */
for (const [uid, meu, outro, meuSetor, outroSetor] of [['natan', 'c2', 'c3', 'coordenacao', 'kids'], ['karina', 'c3', 'c2', 'kids', 'coordenacao']]) {
  const bd = como(uid);
  const [mMeu, mOutro] = [{ c2: 'm2', c3: 'm3' }[meu], { c2: 'm2', c3: 'm3' }[outro]];
  await deve(`${uid}: listar todas as conversas é recusado`, false, getDocs(collection(bd, 'conversas')));
  await deve(`${uid}: lista as conversas do setor dele`, true, getDocs(query(collection(bd, 'conversas'), where('setor', 'in', [meuSetor]))));
  await deve(`${uid}: pedir o setor do outro junto é recusado`, false, getDocs(query(collection(bd, 'conversas'), where('setor', 'in', [meuSetor, outroSetor]))));
  await deve(`${uid}: abre a conversa dele`, true, getDoc(doc(bd, 'conversas', meu)));
  await deve(`${uid}: não abre a conversa do outro`, false, getDoc(doc(bd, 'conversas', outro)));
  await deve(`${uid}: não abre a conversa da recepção`, false, getDoc(doc(bd, 'conversas', 'c1')));
  await deve(`${uid}: lê as mensagens da conversa dele`, true, getDocs(query(collection(bd, 'mensagens'), where('conversaId', '==', meu))));
  await deve(`${uid}: não lê as mensagens do outro`, false, getDocs(query(collection(bd, 'mensagens'), where('conversaId', '==', outro))));
  await deve(`${uid}: lê uma mensagem dele pelo id`, true, getDoc(doc(bd, 'mensagens', mMeu)));
  await deve(`${uid}: não lê mensagem do outro pelo id`, false, getDoc(doc(bd, 'mensagens', mOutro)));
  await deve(`${uid}: não lista todas as mensagens`, false, getDocs(collection(bd, 'mensagens')));
  await deve(`${uid}: grava nota na conversa dele`, true, addDoc(collection(bd, 'mensagens'), nota(meu)));
  await deve(`${uid}: não grava nota na do outro`, false, addDoc(collection(bd, 'mensagens'), nota(outro)));
  await deve(`${uid}: marca a conversa dele como lida`, true, updateDoc(doc(bd, 'conversas', meu), { naoLidas: 0 }));
  await deve(`${uid}: não mexe na conversa do outro`, false, updateDoc(doc(bd, 'conversas', outro), { naoLidas: 0 }));
  await deve(`${uid}: lê quadros e cartões`, true, getDocs(collection(bd, 'cartoes')));
  await deve(`${uid}: vê a agenda inteira`, true, getDocs(collection(bd, 'agendamentos')));
  await deve(`${uid}: lê alunos`, true, getDocs(collection(bd, 'alunos')));
}
await deve('coordenação sem setor não vê conversa nenhuma', false, getDocs(query(collection(como('semsetor'), 'conversas'), where('setor', 'in', ['coordenacao']))));
/* professor: só a agenda dele */
{
  const bd = como('prof');
  await deve('professor: lista as aulas dele', true, getDocs(query(collection(bd, 'agendamentos'), where('professorId', '==', 'prof'))));
  await deve('professor: não lista a agenda inteira', false, getDocs(collection(bd, 'agendamentos')));
  await deve('professor: não pede a semana de todos', false, getDocs(query(collection(bd, 'agendamentos'), where('inicio', '>=', '2026-11-23'))));
  await deve('professor: não pede as aulas de outro', false, getDocs(query(collection(bd, 'agendamentos'), where('professorId', '==', 'prof2'))));
  await deve('professor: abre a aula dele', true, getDoc(doc(bd, 'agendamentos', 'g1')));
  await deve('professor: não abre aula de outro', false, getDoc(doc(bd, 'agendamentos', 'g2')));
  await deve('professor: lê os alunos da aula dele', true, getDocs(collection(bd, 'agendamentos/g1/alunos')));
  await deve('professor: não lê os alunos da aula de outro', false, getDocs(collection(bd, 'agendamentos/g2/alunos')));
  await deve('professor: lança status na aula dele', true, updateDoc(doc(bd, 'agendamentos', 'g1'), { status: 'realizado', atualizadoPor: 'prof', atualizadoEm: 'x' }));
  await deve('professor: não lança na aula de outro', false, updateDoc(doc(bd, 'agendamentos', 'g2'), { status: 'realizado', atualizadoPor: 'prof', atualizadoEm: 'x' }));
  await deve('professor: lança presença na aula dele', true, updateDoc(doc(bd, 'agendamentos/g1/alunos', 'al1'), { presenca: 'presente' }));
  await deve('professor: lê bloqueios, perfis e módulos', true, Promise.all([getDocs(collection(bd, 'bloqueios')), getDocs(collection(bd, 'perfis')), getDocs(collection(bd, 'modulos'))]));
  await deve('professor: não lê conversa', false, getDoc(doc(bd, 'conversas', 'c1')));
  await deve('professor: não lista conversas de setor nenhum', false, getDocs(query(collection(bd, 'conversas'), where('setor', 'in', ['recepcao']))));
  await deve('professor: não lê mensagens', false, getDocs(query(collection(bd, 'mensagens'), where('conversaId', '==', 'c1'))));
  await deve('professor: não lê mensagem pelo id', false, getDoc(doc(bd, 'mensagens', 'm1')));
  await deve('professor: não grava nota', false, addDoc(collection(bd, 'mensagens'), nota('c1')));
  await deve('professor: não lê quadros', false, getDocs(collection(bd, 'quadros')));
  await deve('professor: não lê cartões', false, getDocs(collection(bd, 'cartoes')));
  await deve('professor: não lê mensagens programadas', false, getDocs(collection(bd, 'agendadas')));
  await deve('professor: não lê a ficha dos alunos', false, getDocs(collection(bd, 'alunos')));
  await deve('professor: não lê provas do portal', false, getDocs(collection(bd, 'provas_portal')));
}
/* o próprio perfil: a pessoa muda o nome dela, não os setores nem de onde vem o aviso no
   WhatsApp (03/12/2026: o aviso de cada setor é escolha da gestão, na Equipe) */
{
  const bd = como('natan');
  await deve('natan: muda a própria assinatura', true, updateDoc(doc(bd, 'perfis', 'natan'), { assinatura: 'Natan' }));
  await deve('natan: não se põe no Financeiro', false, updateDoc(doc(bd, 'perfis', 'natan'), { setores: ['coordenacao', 'financeiro'] }));
  await deve('natan: não escolhe receber o aviso do Financeiro', false, updateDoc(doc(bd, 'perfis', 'natan'), { avisoDe: ['financeiro'] }));
  await deve('admin: escolhe o aviso de quem é da equipe', true, updateDoc(doc(como('adm'), 'perfis', 'rec'), { avisoDe: ['suporte'], setores: ['recepcao', 'suporte'] }));
}
/* disparos (03/12/2026): recepção e gestão mexem nas listas; o disparo só o servidor grava */
{
  const lista = { nome: 'Conversation B1', niveis: ['B1'], incluidos: [], tirados: [], avulsos: [] };
  await deve('recepção: lê as listas de disparo', true, getDocs(collection(como('rec'), 'listas_disparo')));
  await deve('recepção: cria lista de disparo', true, addDoc(collection(como('rec'), 'listas_disparo'), lista));
  await deve('recepção: muda lista de disparo', true, updateDoc(doc(como('rec'), 'listas_disparo', 'ld1'), { niveis: ['A2', 'B1'] }));
  await deve('recepção: lê os disparos', true, getDocs(collection(como('rec'), 'disparos')));
  await deve('recepção: não grava disparo pelo navegador', false, addDoc(collection(como('rec'), 'disparos'), { estado: 'enviando', envios: [] }));
  await deve('admin: não muda disparo pelo navegador', false, updateDoc(doc(como('adm'), 'disparos', 'dp1'), { estado: 'enviando' }));
  await deve('natan: não lê as listas de disparo', false, getDocs(collection(como('natan'), 'listas_disparo')));
  await deve('natan: não cria lista de disparo', false, addDoc(collection(como('natan'), 'listas_disparo'), lista));
  await deve('natan: não lê os disparos', false, getDoc(doc(como('natan'), 'disparos', 'dp1')));
  await deve('professor: não lê as listas de disparo', false, getDocs(collection(como('prof'), 'listas_disparo')));
  await deve('inativo: não lê os disparos', false, getDocs(collection(como('fora'), 'disparos')));
}
/* chat interno (09/12/2026): canais para quem atende, direto só para os dois, nem a
   gestão lê o direto dos outros; ninguém grava pelo navegador (só o servidor) */
{
  await env.withSecurityRulesDisabled(async (ctx) => {
    const bd = ctx.firestore();
    await setDoc(doc(bd, 'chats', 'geral'), { tipo: 'geral', publico: true, naoLidas: {} });
    await setDoc(doc(bd, 'chats', 'setor-financeiro'), { tipo: 'setor', setor: 'financeiro', publico: true, naoLidas: {} });
    await setDoc(doc(bd, 'chats', 'dm_jaziel_natan'), { tipo: 'direto', publico: false, membros: ['jaziel', 'natan'], naoLidas: {} });
    await setDoc(doc(bd, 'chats/geral/mensagens', 'ci1'), { autorId: 'rec', texto: 'oi', criadaEm: '2026-12-09' });
    await setDoc(doc(bd, 'chats/dm_jaziel_natan/mensagens', 'ci2'), { autorId: 'natan', texto: 'boleto da Giovana', criadaEm: '2026-12-09' });
    await setDoc(doc(bd, 'chats', 'grupo-Ab12Cd34Ef56'), { tipo: 'grupo', publico: false, nome: 'Comprovantes', membros: ['rec', 'jaziel'], donoId: 'rec', naoLidas: {} });
    await setDoc(doc(bd, 'chats/grupo-Ab12Cd34Ef56/mensagens', 'ci3'), { autorId: 'rec', texto: 'comprovante da Giovana', criadaEm: '2026-12-09' });
  });
  const canais = (bd) => query(collection(bd, 'chats'), where('publico', '==', true));
  const diretos = (bd, uid) => query(collection(bd, 'chats'), where('membros', 'array-contains', uid));
  await deve('chat: a recepção lista os canais', true, getDocs(canais(como('rec'))));
  await deve('chat: a coordenação lista os canais', true, getDocs(canais(como('natan'))));
  await deve('chat: o Natan lista os diretos dele', true, getDocs(diretos(como('natan'), 'natan')));
  await deve('chat: ninguém lista os diretos dos outros', false, getDocs(diretos(como('rec'), 'natan')));
  await deve('chat: nem a gestão lista os diretos dos outros', false, getDocs(diretos(como('adm'), 'natan')));
  await deve('chat: listar todos os chats é recusado', false, getDocs(collection(como('adm'), 'chats')));
  await deve('chat: abre o canal do Financeiro', true, getDoc(doc(como('natan'), 'chats', 'setor-financeiro')));
  await deve('chat: abre o canal que ainda não existe', true, getDoc(doc(como('rec'), 'chats', 'setor-kids')));
  await deve('chat: o Jaziel abre o direto com o Natan', true, getDoc(doc(como('jaziel'), 'chats', 'dm_jaziel_natan')));
  await deve('chat: a gestão não abre o direto dos outros', false, getDoc(doc(como('adm'), 'chats', 'dm_jaziel_natan')));
  await deve('chat: abre o direto novo consigo', true, getDoc(doc(como('rec'), 'chats', 'dm_nadi_rec')));
  await deve('chat: canal inventado é recusado', false, getDoc(doc(como('rec'), 'chats', 'setor-vendas')));
  await deve('chat: lê as mensagens do Geral', true, getDocs(collection(como('karina'), 'chats/geral/mensagens')));
  await deve('chat: o Natan lê as mensagens do direto dele', true, getDocs(collection(como('natan'), 'chats/dm_jaziel_natan/mensagens')));
  await deve('chat: a recepção não lê as mensagens do direto dos outros', false, getDocs(collection(como('rec'), 'chats/dm_jaziel_natan/mensagens')));
  await deve('chat: a gestão não lê mensagem do direto dos outros pelo id', false, getDoc(doc(como('adm'), 'chats/dm_jaziel_natan/mensagens', 'ci2')));
  await deve('chat: o professor não lê o Geral', false, getDocs(collection(como('prof'), 'chats/geral/mensagens')));
  await deve('chat: o professor não lista os canais', false, getDocs(canais(como('prof'))));
  await deve('chat: inativo não lê o Geral', false, getDocs(collection(como('fora'), 'chats/geral/mensagens')));
  await deve('chat: ninguém grava mensagem pelo navegador', false, addDoc(collection(como('adm'), 'chats/geral/mensagens'), { autorId: 'adm', texto: 'x' }));
  await deve('chat: ninguém zera as não lidas pelo navegador', false, updateDoc(doc(como('natan'), 'chats', 'dm_jaziel_natan'), { 'naoLidas.natan': 0 }));
  await deve('chat: o Jaziel lista os grupos dele', true, getDocs(diretos(como('jaziel'), 'jaziel')));
  await deve('chat: quem está no grupo abre o grupo', true, getDoc(doc(como('rec'), 'chats', 'grupo-Ab12Cd34Ef56')));
  await deve('chat: quem está no grupo lê as mensagens', true, getDocs(collection(como('jaziel'), 'chats/grupo-Ab12Cd34Ef56/mensagens')));
  await deve('chat: quem não está no grupo não abre, nem a gestão', false, getDoc(doc(como('adm'), 'chats', 'grupo-Ab12Cd34Ef56')));
  await deve('chat: quem não está no grupo não lê as mensagens', false, getDocs(collection(como('natan'), 'chats/grupo-Ab12Cd34Ef56/mensagens')));
  await deve('chat: a gestão não lê mensagem do grupo pelo id', false, getDoc(doc(como('adm'), 'chats/grupo-Ab12Cd34Ef56/mensagens', 'ci3')));
  await deve('chat: grupo que não existe é recusado', false, getDocs(collection(como('rec'), 'chats/grupo-Zz99Zz99Zz99/mensagens')));
  await deve('chat: ninguém se põe no grupo pelo navegador', false, updateDoc(doc(como('natan'), 'chats', 'grupo-Ab12Cd34Ef56'), { membros: ['rec', 'jaziel', 'natan'] }));
  await deve('chat: ninguém cria grupo pelo navegador', false, setDoc(doc(como('rec'), 'chats', 'grupo-Novo1234567'), { tipo: 'grupo', membros: ['rec'] }));
  await deve('chat: ninguém cria canal pelo navegador', false, setDoc(doc(como('adm'), 'chats', 'setor-kids'), { tipo: 'setor', publico: true }));
}
/* sem acesso */
{
  const bd = como('fora');
  await deve('inativo: não lê conversa', false, getDoc(doc(bd, 'conversas', 'c1')));
  await deve('inativo: não lê agenda', false, getDocs(collection(bd, 'agendamentos')));
}
await env.cleanup();
if (falhas) { console.log(`regras: ${falhas} falha(s)`); process.exit(1); }
console.log('regras: tudo certo');
