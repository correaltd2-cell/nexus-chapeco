/* As regras do banco sobem sozinhas no deploy (08/12/2026, pedido do cliente: "como faz
   pra já colocar nas regras do firebase pra eu não ficar fazendo manual").
   No fim do build de produção da Vercel, scripts/publica-regras.ts manda o
   firestore.rules e o storage.rules para o Firebase com a mesma conta de serviço do
   sistema (FIREBASE_SERVICE_ACCOUNT). Aqui ficam as contas puras: quando publicar, se o
   que está no ar já é igual, e como explicar uma recusa.
   Prova: node --experimental-strip-types testes/regras-do-banco.ts */

export interface AmbienteDoBuild {
  VERCEL_ENV?: string;
  PUBLICA_REGRAS?: string;
}

/** Publica no build de produção da Vercel, ou quando alguém roda à mão
    (npm run regras:publicar). O build de prévia (cada push de branch) e o da máquina de
    quem programa nunca mexem no banco. PUBLICA_REGRAS=nao na Vercel desliga sem mexer
    no código. */
export function devePublicar(amb: AmbienteDoBuild, aMao: boolean): { publica: boolean; porque: string } {
  if ((amb.PUBLICA_REGRAS || '').trim().toLowerCase() === 'nao') {
    return { publica: false, porque: 'PUBLICA_REGRAS=nao: as regras ficam como estão no Firebase.' };
  }
  if (aMao) return { publica: true, porque: 'publicação pedida à mão.' };
  if (amb.VERCEL_ENV === 'production') return { publica: true, porque: 'build de produção da Vercel.' };
  return {
    publica: false,
    porque: amb.VERCEL_ENV
      ? `build de ${amb.VERCEL_ENV} na Vercel: as regras só sobem com a produção.`
      : 'fora da Vercel: as regras só sobem com a produção (ou com npm run regras:publicar).',
  };
}

/** O texto que vale para comparar: sem diferença de fim de linha nem espaço sobrando. */
const normaliza = (texto: string) => texto.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trimEnd()).join('\n').trim();

/** O que está no ar já é este arquivo? Então não cria uma versão nova à toa. */
export const mesmaRegra = (noAr: string, arquivo: string) => normaliza(noAr) === normaliza(arquivo);

/** A recusa do Firebase, dita para quem vai resolver. */
export function explicaFalhaDasRegras(mensagem: string): string {
  const m = mensagem || '';
  if (/FIREBASE_SERVICE_ACCOUNT/.test(m)) {
    return 'Falta a FIREBASE_SERVICE_ACCOUNT no build da Vercel (Settings, Environment Variables, marcada para Production).';
  }
  if (/invalid_grant|access token|Credential implementation|UNAUTHENTICATED/i.test(m)) {
    return 'O Google recusou a FIREBASE_SERVICE_ACCOUNT da Vercel (a chave foi apagada ou trocada no Firebase). '
      + 'Gere uma chave nova em Configurações do projeto, Contas de serviço, e troque a variável na Vercel.';
  }
  if (/permission|PERMISSION_DENIED|does not have|forbidden|403/i.test(m)) {
    return 'A conta de serviço do Firebase não tem permissão para publicar regras. No Google Cloud, IAM, '
      + 'dê a ela o papel "Firebase Rules Admin" (Administrador do Firebase Rules) e publique de novo.';
  }
  if (/compil|syntax|invalid-argument|INVALID_ARGUMENT|Unexpected|mismatched/i.test(m)) {
    return 'O Firebase recusou o arquivo de regras por erro de escrita, e as regras anteriores continuam valendo. '
      + `Rode npm run test:regras para achar o erro. Detalhe: ${m.slice(0, 200)}`;
  }
  if (/ENOTFOUND|ECONNRESET|ETIMEDOUT|deadline|unavailable|503/i.test(m)) {
    return 'O Firebase não respondeu na hora do build. Publique de novo (Redeploy na Vercel) que as regras sobem.';
  }
  return `O Firebase recusou as regras: ${m.slice(0, 200) || 'sem detalhe.'}`;
}
