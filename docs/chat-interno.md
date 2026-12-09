# Chat interno da equipe

Desde 09/12/2026, pedido do cliente: "um chat interno dos usuários da Nexus para ter uma
comunicação entre os setores, para conseguir mandar contatos, informações sobre alunos,
bem detalhado".

Fica no menu, logo abaixo de Conversas, com o nome **Chat interno**. **Nada daqui vai
para o WhatsApp do aluno:** é a equipe falando entre si.

## Quem usa

Administração, gestão, recepção e coordenação. O professor não entra (ele não tem tela
desde 03/12/2026).

## Canais, grupos e pessoas

A lista tem três partes.

**Canais**

| Canal | Quem lê | Quem é avisado |
|---|---|---|
| Geral | a equipe toda | a equipe toda, menos quem escreveu |
| Recepção, Financeiro, Coordenação, Coordenação Kids, Suporte | a equipe toda | quem atende o setor e quem já escreveu naquele canal |

Os canais de setor são abertos para quem quiser ler. O canal serve para chamar o setor:
"Financeiro, a mãe da Helena quer saber da turma de sábado". O aviso vai para quem atende
o setor (`setoresQueAtende`, a mesma regra do som de mensagem nova). Quem escreveu ali de
fora entra na conversa e passa a ser avisado das respostas.

**Grupos** (desde 09/12/2026, pedido do cliente: "a opção de criar grupos"): para juntar
quem cuida do mesmo assunto, como os comprovantes com o Financeiro. **Só quem está no
grupo vê.** Nem a administração lê um grupo em que não está. Veja a seção Grupos, abaixo.

**Pessoas:** a conversa direta com cada colega. **Só os dois veem.** Nem a administração
lê a conversa direta dos outros. A regra do banco confere isso pelo nome do chat
(`dm_{uid}_{uid}`), e quem está fora recebe recusa.

A lista mostra primeiro quem conversou por último e depois os outros, em ordem de nome.
Quem está inativo some da lista.

## Grupos

- **Criar:** em Grupos, **Novo grupo**. Dê um nome (até 50 letras) e marque quem entra
  (até 30 pessoas, contando você). Quem entra recebe o aviso "Fulano criou o grupo com
  você" no aparelho, e o grupo aparece na lista dela com o número de não lidas.
- **Participantes:** toque no nome do grupo, no alto, ou no ícone de pessoas ao lado.
  - **Mudar o nome:** qualquer um que está no grupo.
  - **Pôr pessoas:** qualquer um que está no grupo.
  - **Tirar:** só quem **cuida do grupo**, que é quem criou. Se essa pessoa sai, o grupo
    passa para o próximo da lista. Se ela saiu da equipe, qualquer um tira.
  - **Sair do grupo:** qualquer um, com confirmação. Quem sai deixa de ver o grupo e as
    mensagens dele.
- Cada mudança fica escrita no meio do grupo, numa linha cinza: "Nadi criou o grupo",
  "Guilherme pôs Natan no grupo", "Nadi tirou Jaziel do grupo".
- Quem foi tirado com o grupo aberto vê "Você não está neste grupo", e o grupo some da
  lista. Quem está no grupo pode pôr a pessoa de volta.
- Não existe apagar o grupo. Quando todos saem, ele fica guardado sem ninguém.

## Mandar

Escreva na caixa. **Enter** envia e **Shift+Enter** pula linha. No celular, quem envia é
o botão. O botão de emoji abre o mesmo painel da conversa do WhatsApp.

**Áudio:** com a caixa vazia, o botão redondo vira um microfone. Toque para gravar. Aparece
"Gravando" com o tempo. A lixeira apaga a gravação e a seta manda. O áudio sai assim que a
gravação termina e aparece com o player e a duração, e na lista como "🎤 Áudio (0:12)". O
navegador pede para usar o microfone na primeira vez. O áudio gravado no Chrome pode não
tocar em iPhone antigo. Nesse caso aparece **Baixar**.

O clipe abre estas opções:

- **Conversa de um contato:** busca pelo nome ou pelo número. Vai o **retrato da
  conversa**: nome, número, setor, assunto, situação, etiquetas, a leitura da IA (resumo e
  o que falta resolver), a última mensagem com a hora e a observação do time. É uma foto do
  momento em que foi mandado, e o botão **Abrir conversa** leva à conversa de verdade.
- **Contato:** um aluno da base de nomes (busca pelo nome ou pelo número, com ou sem o 9)
  ou qualquer celular com DDD, com nome se quiser. Embaixo do cartão vêm **Abrir conversa**
  (o número já tem conversa) ou **Chamar** (abre a Nova conversa com o número e o nome
  preenchidos) e **Copiar número**.
- **Fotos e arquivos:** comprovante, PDF, planilha, até **10 de uma vez** e 20 MB cada. A
  foto aparece na mensagem e o documento abre numa aba nova.
- **Tirar foto** (só no celular e no tablet): abre a câmera de trás. A foto tirada entra
  nos anexos como qualquer outra.

Também dá para **colar** um print (Ctrl+V na caixa) e **arrastar** arquivos para dentro do
chat no computador.

Os anexos ficam em cima da caixa até a mensagem sair, com a miniatura de cada foto e um X
para tirar. O texto, a conversa e o contato vão com o primeiro arquivo. Cada outro arquivo
sai numa mensagem. Se um falhar, os que faltam continuam anexados para tentar de novo.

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
  ids são `geral`, `setor-{setor}`, `dm_{uidA}_{uidB}`, com os dois ids em ordem, e
  `grupo-{id sorteado}`. O grupo guarda `nome`, `membros`, `donoId` e `ultimaSistema`
  (a última foi um aviso do grupo). O aviso do grupo é uma mensagem com `sistema: true`.
- **Áudio:** o arquivo leva `duracao` em segundos. A gravação usa o mesmo gravador da
  conversa do WhatsApp (`useGravador` em `componentes/midia.tsx`).
- **Só o servidor grava** (`/api/chat-interno`, ações `enviar`, `lida`, `editar`,
  `apagar` e `grupo`, que cria o grupo ou muda nome e participantes numa transação). O navegador só lê, com `onSnapshot`, e as regras do Firestore recusam
  qualquer escrita dele. A tela mostra as últimas 300 mensagens de cada chat.
- **Arquivos:** ficam no Storage em `chat-interno/{chatId}/`. As regras do Storage
  deixam ler e subir só quem pode ler aquele chat. A conversa direta, só os dois. O
  grupo, só quem está em `membros`: aqui o nome do chat não diz quem está, então as
  regras do banco e do Storage leem o próprio documento do grupo.
- **Nenhum índice composto:** as consultas são `publico == true`,
  `membros array-contains` e as mensagens por data.
- **Regras puras** (ids, quem lê, quem é avisado, o retrato da conversa, o cartão de
  contato, o arquivo e a duração do áudio, a prévia da lista, as não lidas, a ordem das
  pessoas e o que cada mudança faz no grupo, `planoDoGrupo`):
  `src/lib/dominio/chat-interno.ts`, provadas em
  `node --experimental-strip-types testes/chat-interno.ts`.
- **Servidor:** `src/lib/chat-interno.ts`. **Leitura e envio pela tela:**
  `src/lib/dados/chat-interno.ts`. **Tela:** `src/componentes/chat-interno.tsx`.
  **Contador e som:** `src/componentes/chat-aviso.tsx`.
- **Regras do banco:** `firestore.rules` (bloco `chats`) e `storage.rules`
  (`chat-interno/`), provadas no emulador em `npm run test:regras`
  (`testes/regras-firestore.mjs` e `testes/regras-storage.mjs`). As duas sobem sozinhas
  na próxima publicação. Atrás de um proxy, rode a prova sem ele: o emulador do Storage
  pergunta ao do Firestore pela rede local.
- **Modo simulação:** traz quatro chats de exemplo (Geral, Financeiro com uma conversa
  anexada, uma conversa direta com um contato e o grupo Comprovantes com a foto de um
  Pix) e tudo funciona em memória, sem gravar nada. A foto e o áudio mandados na
  simulação ficam só no navegador, até recarregar.
