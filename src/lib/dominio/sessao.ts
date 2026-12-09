/* O login em cada aparelho (26/11/2026, pedido do cliente: "quero que tenha tela de login
   quando abre e também opção de sair da conta; está entrando direto toda vez").
   Por padrão o login vale só enquanto a aba está aberta: abriu o sistema de novo, pede
   e-mail e senha. Quem marca "Continuar conectado neste aparelho" no login fica entrando
   direto ali até tocar em Sair. Regras puras; quem guarda a marca no navegador é
   src/lib/firebase/sessao-aparelho.ts.
   Prova: node --experimental-strip-types testes/sessao.ts */

/** O login que o navegador lembrou vale nesta aba? Só se a pessoa entrou nesta aba, ou
    se pediu para continuar conectada neste aparelho, ou se está no aplicativo instalado
    (09/12/2026, pedido do cliente: "o meu PWA às vezes fica saindo"). O celular fecha o
    aplicativo em segundo plano e, com ele, apaga a marca da aba; sem esta exceção a
    pessoa caía na tela de entrar a cada volta. Aplicativo instalado é aparelho de quem
    usa, então vale como "continuar conectado" até tocar em Sair. O resto (um login
    antigo, de antes desta regra, ou de outra aba do navegador) sai na hora. */
export const loginVale = (o: { manterConectado: boolean; entrouNestaAba: boolean; appInstalado?: boolean }) =>
  o.manterConectado || o.entrouNestaAba || Boolean(o.appInstalado);

/** Fica conectado depois de entrar? Quem marcou, e sempre no aplicativo instalado. */
export const ficaConectado = (o: { marcou: boolean; appInstalado: boolean }) => o.marcou || o.appInstalado;

/** Para onde ir depois de entrar: a tela que a pessoa tentou abrir (o link do aviso no
    celular, por exemplo), desde que seja do próprio sistema; senão, as conversas. */
export function destinoDepoisDeEntrar(volta: string | null | undefined): string {
  const v = (volta || '').trim();
  if (!v.startsWith('/') || v.startsWith('//') || v.startsWith('/\\') || /[\r\n]/.test(v)) return '/conversas';
  if (v === '/' || v.startsWith('/entrar')) return '/conversas';
  return v;
}

/** A saudação da capa de entrar (03/12/2026), pela hora do aparelho. Antes de saber a
    hora (no servidor e antes da hidratação), um "Olá!" que serve a qualquer hora. */
export function saudacaoDaEntrada(hora: number | null): string {
  if (hora === null || !Number.isFinite(hora)) return 'Olá!';
  if (hora >= 5 && hora < 12) return 'Bom dia!';
  if (hora >= 12 && hora < 18) return 'Boa tarde!';
  return 'Boa noite!';
}

/* ---------- a senha de cada um (04/12/2026) ----------
   Pedido do cliente: "gera aquela senha louca e depois eu não consigo mudar a senha...
   tem que dar a opção do usuário poder mudar a senha, botar uma mais fácil". O login
   criado em Configurações, Equipe (e a Senha nova de lá) nasce com perfis.trocarSenha,
   e o sistema pede a senha da pessoa antes de abrir; depois, Configurações, Sua conta,
   Mudar senha, a qualquer hora. O mínimo é o do Firebase: 6 caracteres. */
export const SENHA_MINIMA = 6;

/** O que impede a senha nova de ser salva, em português; nulo quando pode salvar. */
export function problemaDaSenhaNova(o: { nova: string; repetida: string; atual?: string }): string | null {
  if (!o.nova) return 'Escreva a senha nova.';
  if (o.nova.length < SENHA_MINIMA) return `A senha precisa de pelo menos ${SENHA_MINIMA} letras ou números.`;
  if (o.nova.trim() !== o.nova) return 'Tire o espaço do começo ou do fim da senha.';
  if (o.nova !== o.repetida) return 'As duas senhas não estão iguais. Escreva de novo.';
  if (o.atual !== undefined && o.atual === o.nova) return 'A senha nova é igual à atual. Escolha outra.';
  return null;
}

/** O erro do Firebase ao trocar a senha, em português. 'pede-atual' é o caso em que
    o login já é antigo e o Firebase só troca depois de conferir a senha atual: a tela
    mostra o campo da senha atual e tenta de novo. */
export function explicaErroDaSenha(codigo: string): { texto: string; pedeAtual: boolean } {
  const c = codigo || '';
  if (c.includes('requires-recent-login') || c.includes('user-token-expired')) {
    return { texto: 'Por segurança, escreva também a senha que você usou para entrar.', pedeAtual: true };
  }
  if (c.includes('wrong-password') || c.includes('invalid-credential') || c.includes('invalid-login-credentials')) {
    return { texto: 'A senha atual não confere. Confira e tente de novo.', pedeAtual: true };
  }
  if (c.includes('weak-password')) {
    return { texto: `Senha fraca demais: use pelo menos ${SENHA_MINIMA} letras ou números.`, pedeAtual: false };
  }
  if (c.includes('password-does-not-meet-requirements')) {
    return { texto: 'O Firebase da escola pede uma senha mais forte. Misture letras e números e tente de novo.', pedeAtual: false };
  }
  if (c.includes('too-many-requests')) {
    return { texto: 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.', pedeAtual: false };
  }
  if (c.includes('network-request-failed')) {
    return { texto: 'Sem internet agora. Confira a conexão e tente de novo.', pedeAtual: false };
  }
  return { texto: 'Não consegui trocar a senha agora. Tente de novo em instantes.', pedeAtual: false };
}
