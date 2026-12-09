# Chat interno da equipe

Desde 09/12/2026, pedido do cliente: "um chat interno dos usuários da Nexus para ter uma
comunicação entre os setores, para conseguir mandar contatos, informações sobre alunos,
bem detalhado".

Fica no menu, logo abaixo de Conversas, com o nome **Chat interno**. **Nada daqui vai
para o WhatsApp do aluno:** é a equipe falando entre si.

## Quem usa

Administração, gestão, recepção e coordenação. O professor não entra (ele não tem tela
desde 03/12/2026).

## Canais e pessoas

A lista tem duas partes.

**Canais**

| Canal | Quem lê | Quem é avisado |
|---|---|---|
| Geral | a equipe toda | a equipe toda, menos quem escreveu |
| Recepção, Financeiro, Coordenação, Coordenação Kids, Suporte | a equipe toda | quem atende o setor e quem já escreveu naquele canal |

Os canais de setor são abertos para quem quiser ler. O canal serve para chamar o setor:
"Financeiro, a mãe da Helena quer saber da turma de sábado". O aviso vai para quem atende
o setor (`setoresQueAtende`, a mesma regra do som de mensagem nova). Quem escreveu ali de
fora entra na conversa e passa a ser avisado das respostas.

**Pessoas:** a conversa direta com cada colega. **Só os dois veem.** Nem a administração
lê a conversa direta dos outros. A regra do banco confere isso pelo nome do chat
(`dm_{uid}_{uid}`), e quem está fora recebe recusa.

A lista mostra primeiro quem conversou por último e depois os outros, em ordem de nome.
Quem está inativo some da lista.

## Mandar

Escreva na caixa. **Enter** envia e **Shift+Enter** pula linha. No celular, quem envia é
o botão. O botão de emoji abre o mesmo painel da conversa do WhatsApp.

O clipe abre três opções:

- **Conversa de um contato:** busca pelo nome ou pelo número. Vai o **retrato da
  conversa**: nome, número, setor, assunto, situação, etiquetas, a leitura da IA (resumo e
  o que falta resolver), a última mensagem com a hora e a observação do time. É uma foto do
  momento em que foi mandado, e o botão **Abrir conversa** leva à conversa de verdade.
- **Contato:** um aluno da base de nomes (busca pelo nome ou pelo número, com ou sem o 9)
  ou qualquer celular com DDD, com nome se quiser. Embaixo do cartão vêm **Abrir conversa**
  (o número já tem conversa) ou **Chamar** (abre a Nova conversa com o número e o nome
  preenchidos) e **Copiar número**.
- **Arquivo ou foto**, até 20 MB. A foto aparece na mensagem e o documento abre numa aba
  nova.

O anexo fica num cartão em cima da caixa até a mensagem sair, e dá para mandar texto junto.

**Do painel do contato:** na conversa do WhatsApp, o botão **Mandar no chat interno**, logo
abaixo de "Passar para", abre o chat com a conversa já anexada. Basta escolher para quem
ela vai (um canal ou uma pessoa) e escrever o recado.

**A conversa só abre para quem pode ver.** O retrato mostra os dados para todo mundo que
está no chat, mas o **Abrir conversa** só aparece para quem atende o setor dela. Os outros
veem "A conversa está num setor que você não atende". Para mandar uma conversa, a pessoa
precisa ver a conversa. O servidor confere isso com `veSetor`, então ninguém manda o
retrato de uma conversa que não enxerga.

## Mudar e apagar

Na sua mensagem, o menu tem duas opções:

- **Mudar o texto:** a mensagem fica marcada como "editada".
- **Apagar:** pede confirmação ("Para todos, e não volta"). No lugar da mensagem fica
  "Mensagem apagada", e o anexo e o arquivo guardado saem de vez.

Só quem escreveu muda ou apaga a própria mensagem. Diferente do WhatsApp do aluno, aqui as
duas coisas funcionam, porque o chat é do próprio sistema.

## Avisos

- **Contador no menu:** o item Chat interno mostra quantas mensagens a pessoa ainda não
  leu, somando todos os chats. Cada linha da lista mostra o seu número.
- **Som e notificação com o sistema aberto:** toca o mesmo "plim" de mensagem nova, com a
  mesma chave de som de Configurações, Avisos no aparelho. Não toca para o chat que está
  aberto na tela.
- **Push com o sistema fechado:** pelo mesmo Firebase Cloud Messaging do aviso de
  conversa. O título diz quem escreveu e em que canal, e tocar abre o chat certo.
- Abrir o chat zera o contador daquela pessoa.

## Como funciona por dentro

- **Coleções:** `chats/{chatId}` guarda o resumo (última mensagem, quem participa e as não
  lidas de cada um em `naoLidas`), e `chats/{chatId}/mensagens` guarda as mensagens. Os
  ids são `geral`, `setor-{setor}` e `dm_{uidA}_{uidB}`, com os dois ids em ordem.
- **Só o servidor grava** (`/api/chat-interno`, ações `enviar`, `lida`, `editar` e
  `apagar`). O navegador só lê, com `onSnapshot`, e as regras do Firestore recusam
  qualquer escrita dele. A tela mostra as últimas 300 mensagens de cada chat.
- **Arquivos:** ficam no Storage em `chat-interno/{chatId}/`. As regras do Storage
  deixam ler e subir só quem pode ler aquele chat. A conversa direta, só os dois.
- **Nenhum índice composto:** as consultas são `publico == true`,
  `membros array-contains` e as mensagens por data.
- **Regras puras** (ids, quem lê, quem é avisado, o retrato da conversa, o cartão de
  contato, o arquivo, a prévia da lista, as não lidas e a ordem das pessoas):
  `src/lib/dominio/chat-interno.ts`, provadas em
  `node --experimental-strip-types testes/chat-interno.ts`.
- **Servidor:** `src/lib/chat-interno.ts`. **Leitura e envio pela tela:**
  `src/lib/dados/chat-interno.ts`. **Tela:** `src/componentes/chat-interno.tsx`.
  **Contador e som:** `src/componentes/chat-aviso.tsx`.
- **Regras do banco:** `firestore.rules` (bloco `chats`) e `storage.rules`
  (`chat-interno/`), provadas no emulador em `npm run test:regras`. As duas sobem sozinhas
  na próxima publicação.
- **Modo simulação:** traz três conversas de exemplo (Geral, Financeiro com uma conversa
  anexada e uma conversa direta com um contato) e tudo funciona em memória, sem gravar
  nada.
