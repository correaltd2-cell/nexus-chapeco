/* Prova das regras do Storage (storage.rules) no emulador, para os arquivos do chat
   interno (09/12/2026): o direto só dos dois, o grupo só de quem está nele (lido do
   chat no banco), os canais de quem atende; o professor e quem está inativo, nada.
   Dados inventados; nada toca o Storage de verdade.
   Rodar (precisa de Java):  npm run test:regras
   (sobe os emuladores do Firestore e do Storage e roda este arquivo depois do outro).
   Atrás de um proxy (HTTPS_PROXY), rode sem ele: o emulador do Storage pergunta ao do
   Firestore pela rede local, e o proxy recusa ("request blocked"), o que faz toda
   regra que lê o banco falhar. */
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-nexus',
  firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  storage: { rules: readFileSync(new URL('../storage.rules', import.meta.url), 'utf8') },
});
await env.clearFirestore();
await env.clearStorage();
await env.withSecurityRulesDisabled(async (ctx) => {
  const bd = ctx.firestore();
  const perfil = (id, papel, extra = {}) => setDoc(doc(bd, 'perfis', id), { nome: id, papel, ativo: true, setores: [], ...extra });
  await perfil('adm', 'admin');
  await perfil('rec', 'recepcao');
  await perfil('jaziel', 'admin', { setores: ['financeiro'] });
  await perfil('natan', 'coordenacao', { setores: ['coordenacao'] });
  await perfil('prof', 'professor');
  await perfil('fora', 'recepcao', { ativo: false });
  await setDoc(doc(bd, 'chats', 'grupo-Ab12Cd34Ef56'), { tipo: 'grupo', nome: 'Comprovantes', membros: ['rec', 'jaziel'], donoId: 'rec' });
  const st = ctx.storage();
  for (const caminho of ['chat-interno/geral/1-a.pdf', 'chat-interno/dm_jaziel_rec/1-a.pdf', 'chat-interno/grupo-Ab12Cd34Ef56/1-a.pdf']) {
    await st.ref(caminho).put(new Uint8Array([1, 2, 3]));
  }
});

let falhas = 0;
async function deve(nome, pode, promessa) {
  try {
    await (pode ? assertSucceeds(promessa) : assertFails(promessa));
  } catch (e) {
    falhas += 1;
    console.log(`  x ${nome} (esperado ${pode ? 'pode' : 'não pode'})`, e?.message || e);
  }
}
const como = (uid) => env.authenticatedContext(uid).storage();
const le = (uid, caminho) => como(uid).ref(caminho).getMetadata();
const sobe = (uid, caminho, tamanho = 3) => como(uid).ref(caminho).put(new Uint8Array(tamanho));

await deve('storage: a recepção lê o arquivo do Geral', true, le('rec', 'chat-interno/geral/1-a.pdf'));
await deve('storage: a coordenação sobe no Geral', true, sobe('natan', 'chat-interno/geral/2-b.pdf'));
await deve('storage: o professor não lê o Geral', false, le('prof', 'chat-interno/geral/1-a.pdf'));
await deve('storage: inativo não lê o Geral', false, le('fora', 'chat-interno/geral/1-a.pdf'));
await deve('storage: o Jaziel lê o arquivo do direto dele', true, le('jaziel', 'chat-interno/dm_jaziel_rec/1-a.pdf'));
await deve('storage: a gestão não lê o direto dos outros', false, le('adm', 'chat-interno/dm_jaziel_rec/1-a.pdf'));
await deve('storage: quem está no grupo lê o comprovante', true, le('jaziel', 'chat-interno/grupo-Ab12Cd34Ef56/1-a.pdf'));
await deve('storage: quem está no grupo sobe a foto', true, sobe('rec', 'chat-interno/grupo-Ab12Cd34Ef56/2-foto.jpg'));
await deve('storage: quem não está no grupo não lê, nem a gestão', false, le('adm', 'chat-interno/grupo-Ab12Cd34Ef56/1-a.pdf'));
await deve('storage: quem não está no grupo não sobe', false, sobe('natan', 'chat-interno/grupo-Ab12Cd34Ef56/3-x.pdf'));
await deve('storage: grupo que não existe é recusado', false, sobe('rec', 'chat-interno/grupo-Zz99Zz99Zz99/1-x.pdf'));
await deve('storage: arquivo de 20 MB ou mais é recusado', false, sobe('rec', 'chat-interno/geral/4-grande.pdf', 20 * 1024 * 1024));
await deve('storage: a conversa segue para a equipe ativa', true, sobe('rec', 'conversas/c1/foto.jpg'));
await deve('storage: inativo não sobe na conversa', false, sobe('fora', 'conversas/c1/foto.jpg'));

await env.cleanup();
if (falhas) { console.log(`\n${falhas} falha(s) nas regras do Storage.`); process.exit(1); }
console.log('regras do storage: tudo certo');
