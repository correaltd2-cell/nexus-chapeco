/* Prova do login em cada aparelho (src/lib/dominio/sessao.ts).
   Rodar:  node --experimental-strip-types testes/sessao.ts  */
import { destinoDepoisDeEntrar, explicaErroDaSenha, ficaConectado, loginVale, problemaDaSenhaNova, saudacaoDaEntrada } from '../src/lib/dominio/sessao.ts';

let falhas = 0;
function igual<T>(nome: string, veio: T, esperado: T) {
  if (JSON.stringify(veio) !== JSON.stringify(esperado)) {
    falhas += 1;
    console.log(`  x ${nome}\n    esperado ${JSON.stringify(esperado)}\n    veio     ${JSON.stringify(veio)}`);
  }
}

igual('abriu o sistema de novo, sem marcar nada: pede login', loginVale({ manterConectado: false, entrouNestaAba: false }), false);
igual('entrou nesta aba: segue dentro ao recarregar', loginVale({ manterConectado: false, entrouNestaAba: true }), true);
igual('marcou "continuar conectado": entra direto', loginVale({ manterConectado: true, entrouNestaAba: false }), true);
igual('aplicativo instalado, o celular apagou a aba: segue dentro', loginVale({ manterConectado: false, entrouNestaAba: false, appInstalado: true }), true);
igual('navegador comum, aba nova, sem marcar: pede login', loginVale({ manterConectado: false, entrouNestaAba: false, appInstalado: false }), false);
igual('no aplicativo instalado fica conectado mesmo sem marcar', ficaConectado({ marcou: false, appInstalado: true }), true);
igual('no navegador fica conectado só se marcou', [ficaConectado({ marcou: false, appInstalado: false }), ficaConectado({ marcou: true, appInstalado: false })], [false, true]);

igual('volta para a conversa do link', destinoDepoisDeEntrar('/conversas?c=abc'), '/conversas?c=abc');
igual('volta para a agenda do dia', destinoDepoisDeEntrar('/aulas?data=2026-11-27&hora=18:30'), '/aulas?data=2026-11-27&hora=18:30');
igual('sem destino: conversas', [destinoDepoisDeEntrar(null), destinoDepoisDeEntrar(''), destinoDepoisDeEntrar('/')], ['/conversas', '/conversas', '/conversas']);
igual('nunca leva para fora do sistema', [destinoDepoisDeEntrar('https://golpe.com'), destinoDepoisDeEntrar('//golpe.com'), destinoDepoisDeEntrar('/\\golpe.com'), destinoDepoisDeEntrar('javascript:alert(1)')],
  ['/conversas', '/conversas', '/conversas', '/conversas']);
igual('não volta para a própria tela de entrar', destinoDepoisDeEntrar('/entrar?volta=/x'), '/conversas');

igual('capa: saudação pela hora', [5, 11, 12, 17, 18, 23, 0, 4].map(saudacaoDaEntrada),
  ['Bom dia!', 'Bom dia!', 'Boa tarde!', 'Boa tarde!', 'Boa noite!', 'Boa noite!', 'Boa noite!', 'Boa noite!']);
igual('capa: sem saber a hora, Olá', [saudacaoDaEntrada(null), saudacaoDaEntrada(Number.NaN)], ['Olá!', 'Olá!']);

igual('senha: 6 letras basta, mesmo fácil', problemaDaSenhaNova({ nova: 'nexus1', repetida: 'nexus1' }), null);
igual('senha: curta demais', problemaDaSenhaNova({ nova: 'abc12', repetida: 'abc12' }), 'A senha precisa de pelo menos 6 letras ou números.');
igual('senha: vazia', problemaDaSenhaNova({ nova: '', repetida: '' }), 'Escreva a senha nova.');
igual('senha: as duas não batem', problemaDaSenhaNova({ nova: 'nexus123', repetida: 'nexus124' }), 'As duas senhas não estão iguais. Escreva de novo.');
igual('senha: espaço sobrando no fim', problemaDaSenhaNova({ nova: 'nexus123 ', repetida: 'nexus123 ' }), 'Tire o espaço do começo ou do fim da senha.');
igual('senha: igual à atual', problemaDaSenhaNova({ nova: 'nexus123', repetida: 'nexus123', atual: 'nexus123' }), 'A senha nova é igual à atual. Escolha outra.');
igual('senha: diferente da atual passa', problemaDaSenhaNova({ nova: 'nexus123', repetida: 'nexus123', atual: 'Xk3pQ9mWzt' }), null);
igual('senha: login antigo pede a senha atual', explicaErroDaSenha('auth/requires-recent-login').pedeAtual, true);
igual('senha: senha atual errada pede de novo', explicaErroDaSenha('auth/invalid-credential'), { texto: 'A senha atual não confere. Confira e tente de novo.', pedeAtual: true });
igual('senha: fraca', explicaErroDaSenha('auth/weak-password').pedeAtual, false);
igual('senha: erro desconhecido diz para tentar de novo', explicaErroDaSenha('auth/qualquer').texto, 'Não consegui trocar a senha agora. Tente de novo em instantes.');

if (falhas) { console.log(`sessão: ${falhas} caso(s) falharam`); process.exit(1); }
console.log('sessão: tudo certo');
