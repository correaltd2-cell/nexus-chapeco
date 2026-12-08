/* Prova do cartão de contato: o que a Meta manda vira nome e telefones, e a equipe acha o
   número para chamar (com ou sem o 9).
   Rodar:  node --experimental-strip-types testes/cartao-de-contato.ts  */
import {
  chamaDaqui,
  conversaDoNumero, leCartoesDoWebhook, numeroParaChamar, previaDosCartoes, telefoneParaChamar, textoDosCartoes,
  tipoDoTelefone,
} from '../src/lib/dominio/cartao-de-contato.ts';

let falhas = 0;
function igual<T>(nome: string, veio: T, esperado: T) {
  if (JSON.stringify(veio) !== JSON.stringify(esperado)) {
    falhas += 1;
    console.log(`  x ${nome}\n    esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(veio)}`);
  }
}

/* o formato do webhook da Meta para type "contacts" (números de mentira) */
const doWebhook = {
  type: 'contacts',
  contacts: [{
    name: { formatted_name: 'Pedro  Daniel da Silva', first_name: 'Pedro', last_name: 'da Silva' },
    phones: [
      { phone: '+55 49 99123-4567', wa_id: '5549991234567', type: 'CELL' },
      { phone: '(49) 3322-1100', type: 'WORK' },
    ],
    emails: [{ email: 'pedro@exemplo.com', type: 'WORK' }],
    org: { company: 'Oficina Exemplo' },
  }],
};
const [pedro] = leCartoesDoWebhook(doWebhook);
igual('nome do cartão, sem espaço a mais', pedro.nome, 'Pedro Daniel da Silva');
igual('telefones com o wa_id e o tipo', pedro.telefones, [
  { numero: '+55 49 99123-4567', waId: '5549991234567', tipo: 'CELL' },
  { numero: '(49) 3322-1100', tipo: 'WORK' },
]);
igual('e-mail e empresa', [pedro.email, pedro.empresa], ['pedro@exemplo.com', 'Oficina Exemplo']);
igual('chama o que tem WhatsApp', telefoneParaChamar(pedro)?.numero, '+55 49 99123-4567');
igual('número para chamar é o wa_id', numeroParaChamar(pedro.telefones[0]), '5549991234567');
igual('tipo em português', [tipoDoTelefone('CELL'), tipoDoTelefone('work'), tipoDoTelefone('OUTRO')], ['celular', 'trabalho', '']);

/* sem formatted_name, sem wa_id: monta o nome e acha o número pelo celular escrito */
const [semWa] = leCartoesDoWebhook({ contacts: [{ name: { first_name: 'Ana', last_name: 'Souza' }, phones: [{ phone: '49 99887-7001' }] }] });
igual('nome pelas partes', semWa.nome, 'Ana Souza');
igual('sem campos vazios (o Firestore recusa undefined)', Object.keys(semWa).sort(), ['nome', 'telefones']);
igual('celular escrito sem 55 vira número de chamar', numeroParaChamar(semWa.telefones[0]), '5549998877001');
igual('número de fora sem wa_id não dá para chamar', numeroParaChamar({ numero: '+1 415 555 0100' }), '');

/* cartão estranho ou vazio não quebra */
igual('sem contacts', leCartoesDoWebhook({ type: 'contacts' }), []);
igual('contato só com telefone ganha o número de nome', leCartoesDoWebhook({ contacts: [{ phones: [{ wa_id: '5549991234567' }] }] })[0].nome, '5549991234567');
igual('contato sem nada some', leCartoesDoWebhook({ contacts: [{}, null, 'x'] }), []);
igual('no máximo 10 cartões', leCartoesDoWebhook({ contacts: Array.from({ length: 15 }, () => doWebhook.contacts[0]) }).length, 10);
igual('nome comprido é cortado', leCartoesDoWebhook({ contacts: [{ name: { formatted_name: 'x'.repeat(500) } }] })[0].nome.length, 120);

/* texto e prévia */
igual('texto da mensagem', textoDosCartoes([pedro]), '📇 Pedro Daniel da Silva: +55 49 99123-4567, (49) 3322-1100');
igual('prévia de um', previaDosCartoes([pedro]), '📇 Contato: Pedro Daniel da Silva');
igual('prévia de dois', previaDosCartoes([pedro, semWa]), '📇 2 contatos: Pedro Daniel da Silva, Ana Souza');
igual('sem cartão, a frase de antes', [textoDosCartoes([]), previaDosCartoes([])], ['📇 cartão de contato', '📇 cartão de contato']);

/* a conversa que já existe com o número, com ou sem o 9 */
const conversas = [{ id: 'a', waId: '554991234567' }, { id: 'b', waId: '5549988887777' }];
igual('acha a conversa sem o 9', conversaDoNumero(conversas, '5549991234567')?.id, 'a');
igual('número novo não tem conversa', conversaDoNumero(conversas, '5549911112222'), undefined);
igual('sem número, sem conversa', conversaDoNumero(conversas, ''), undefined);

/* a Nova conversa chama só celular do Brasil */
igual('celular daqui chama', chamaDaqui('5549998765432'), true);
igual('celular daqui sem o 9 chama', chamaDaqui('554998765432'), true);
igual('wa_id dos Estados Unidos não chama (pareceria DDD 14)', chamaDaqui('14155550123'), false);
igual('wa_id de Portugal não chama', chamaDaqui('351912345678'), false);
igual('vazio não chama', chamaDaqui(''), false);

if (falhas) { console.log(`\n${falhas} falha(s) no cartão de contato.`); process.exit(1); }
console.log('cartão de contato: tudo certo');
