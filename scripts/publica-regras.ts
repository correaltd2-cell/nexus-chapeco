/* Publica as regras do Firestore e do Storage no Firebase, sozinho, no fim do build de
   produção da Vercel (08/12/2026, pedido do cliente: "pra eu não ficar fazendo manual").
   Roda depois do next build (package.json, "build"): build que quebra não mexe nas
   regras. Usa a mesma conta de serviço do sistema (FIREBASE_SERVICE_ACCOUNT); nenhuma
   chave nova.

   - Só publica na produção (a prévia de cada branch e a máquina de quem programa nunca
     mexem no banco); à mão: npm run regras:publicar, com a FIREBASE_SERVICE_ACCOUNT no
     ambiente. PUBLICA_REGRAS=nao na Vercel desliga.
   - O que já está igual no ar não vira versão nova.
   - Falha não derruba o deploy: vira aviso na Saúde do sistema (falha "regras"), com o
     que fazer, e some na próxima publicação que der certo. A conferência fica em
     config/saude.regrasEm.
   - Os índices (firestore.indexes.json) continuam pelo firebase deploy: o atendimento
     tem leitura de reserva quando falta índice (firebase/indice.ts).
   As contas puras moram em src/lib/dominio/regras-do-banco.ts. */
import { readFileSync } from 'node:fs';
import { cert, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getSecurityRules, type Ruleset } from 'firebase-admin/security-rules';
import { devePublicar, explicaFalhaDasRegras, mesmaRegra } from '../src/lib/dominio/regras-do-banco.ts';

const diz = (texto: string) => console.log(`[regras] ${texto}`);

async function principal() {
  const { VERCEL_ENV, PUBLICA_REGRAS } = process.env;
  const decisao = devePublicar({ VERCEL_ENV, PUBLICA_REGRAS }, process.argv.includes('--agora'));
  if (!decisao.publica) { diz(`não publiquei: ${decisao.porque}`); return; }

  const bruto = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!bruto) { console.warn(`[regras] não publiquei: ${explicaFalhaDasRegras('FIREBASE_SERVICE_ACCOUNT')}`); return; }
  let conta: { project_id: string; client_email: string; private_key: string };
  try {
    conta = JSON.parse(bruto);
  } catch {
    console.warn('[regras] não publiquei: a FIREBASE_SERVICE_ACCOUNT não é um JSON válido.');
    return;
  }
  const bucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || '';
  const app = initializeApp({
    credential: cert({ projectId: conta.project_id, clientEmail: conta.client_email, privateKey: conta.private_key.replace(/\\n/g, '\n') }),
    storageBucket: bucket || undefined,
  }, 'publica-regras');
  const regras = getSecurityRules(app);
  const bd = getFirestore(app);

  async function sobe(nome: string, arquivo: string, noAr: () => Promise<Ruleset>, solta: (fonte: string) => Promise<Ruleset>) {
    const fonte = readFileSync(new URL(`../${arquivo}`, import.meta.url), 'utf8');
    const atual = await noAr().catch(() => null); // sem permissão de ler, a publicação diz o porquê
    if (atual?.source.some((f) => mesmaRegra(f.content, fonte))) return `${nome}: já estavam no ar`;
    const nova = await solta(fonte);
    return `${nome}: publicadas (${nova.name.split('/').pop()})`;
  }

  const feitas: string[] = [];
  const falhas: string[] = [];
  const tenta = async (nome: string, passo: () => Promise<string>) => {
    try { feitas.push(await passo()); } catch (e) {
      falhas.push(`${nome}: ${explicaFalhaDasRegras(e instanceof Error ? e.message : String(e))}`);
    }
  };
  await tenta('Firestore', () => sobe('Firestore', 'firestore.rules',
    () => regras.getFirestoreRuleset(), (f) => regras.releaseFirestoreRulesetFromSource(f)));
  if (bucket) {
    await tenta('Storage', () => sobe('Storage', 'storage.rules',
      () => regras.getStorageRuleset(bucket), (f) => regras.releaseStorageRulesetFromSource(f, bucket)));
  } else {
    falhas.push('Storage: falta NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET no build, então as regras dos arquivos não subiram.');
  }

  if (feitas.length) diz(feitas.join('; '));
  const agora = new Date().toISOString();
  const anota = falhas.length
    ? { falhas: { regras: { motivo: falhas.join(' ').slice(0, 300), em: agora, vezes: FieldValue.increment(1) } } }
    : { regrasEm: agora, falhas: { regras: { vezes: 0 } } }; // deu certo: o aviso antigo some
  if (falhas.length) console.warn(`[regras] o sistema foi publicado, mas: ${falhas.join(' ')}`);
  await bd.doc('config/saude').set(anota, { merge: true })
    .catch((e) => console.warn('[regras] não consegui anotar na Saúde do sistema:', e instanceof Error ? e.message : e));
}

/* nunca derruba o deploy: o pior caso é o aviso na Saúde do sistema */
await principal().catch((e) => console.warn('[regras] não publiquei:', e instanceof Error ? e.message : e));
