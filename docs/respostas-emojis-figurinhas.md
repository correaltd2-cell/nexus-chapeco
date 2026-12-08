# Respostas rápidas, emojis, figurinhas e reações

Desde 04/12/2026, pedido do cliente: "quero poder adicionar respostas rápidas igual no
WhatsApp usando o /", "quero poder mandar vários emojis igual no WhatsApp" e "quero poder
visualizar e mandar figurinhas".

As três ficam na caixa de escrever da conversa.

## A caixa de escrever

A caixa agora aceita várias linhas, como no WhatsApp Web:

- **Enter** envia;
- **Shift+Enter** pula linha;
- no celular, o Enter do teclado pula linha e quem envia é o botão verde.

A caixa cresce com o texto até umas 6 linhas e rola dali para baixo.

## Respostas rápidas (o "/")

Cada resposta tem um **atalho** e um **texto**. Para usar:

1. Na caixa de escrever, digite `/`. Funciona no começo ou depois de um espaço; `http://` e
   `1/2` não abrem a lista.
2. O que vem depois do `/` filtra a lista. Primeiro aparecem os atalhos que começam com o
   que foi digitado, depois os que têm aquilo no meio, depois os textos que têm aquilo.
3. Para escolher, use ↑ e ↓ e depois Enter ou Tab, ou clique na resposta.
4. O `/atalho` vira o texto da resposta, e o cursor fica no fim. **Nada sai sozinho:** quem
   envia é a pessoa, e ela pode mudar o texto antes.
5. Esc fecha a lista. Ela volta quando o texto muda.

Onde aparecer `{primeiro_nome}` no texto, entra o primeiro nome do contato. A lista já
mostra o texto com o nome preenchido. Se o nome da conversa for só o número, o
`{primeiro_nome}` sai junto com a vírgula de antes ("Bom dia! Como posso te ajudar?").

**Quem cuida:** a equipe toda que atende (administração, gestão, recepção e coordenação)
cria, muda e apaga. Há dois lugares para isso:

- na conversa, no **Gerenciar** da lista do `/`. Se a busca não achou nada, o botão
  **Criar /atalho** já abre o formulário com o atalho escrito;
- em **Configurações, Respostas rápidas**.

As respostas são da escola inteira: todo mundo vê as mesmas.

**Regras do cadastro:**

- O atalho vira minúsculas, sem acento, só com letras, números, `-` e `_`, e tem até 24
  letras. "/Bom Dia!" vira `bomdia`.
- Não pode haver dois atalhos iguais.
- O texto tem até 1.500 letras.
- Cabem 200 respostas.
- Apagar pede dois toques.

**Emoji no texto** (08/12/2026, pedido do cliente: "eu não consigo criar com emoji ali as
respostas rápidas"): embaixo do texto, o botão **Emojis** abre o mesmo painel da caixa de
escrever, com todos, por categoria, com busca e os recentes do aparelho. Cada toque põe um
emoji onde o cursor estava no texto (mesmo depois de usar a busca) e o painel fica aberto
para pôr vários. **Fechar emojis** recolhe.

Até alguém salvar a primeira vez, valem 5 respostas prontas:

| Atalho | Texto |
|---|---|
| `/bomdia` | Bom dia, {primeiro_nome}! Como posso te ajudar? |
| `/boatarde` | Boa tarde, {primeiro_nome}! Como posso te ajudar? |
| `/aguarde` | Só um instante, {primeiro_nome}, que eu já confiro para você. |
| `/horario` | O horário de atendimento da escola |
| `/obrigado` | Nós que agradecemos, {primeiro_nome}! Qualquer coisa, é só chamar por aqui. |

**Onde mora:**

- `config/respostas_rapidas`, no formato `{ itens: [{ id, atalho, texto, criadaPor, criadaEm, mexidaPor, mexidaEm }] }`.
- Pelo banco, só a gestão grava em `config`. Por isso a equipe grava pela rota
  `/api/respostas` (ações `salvar` e `apagar`), que confere o papel e grava numa
  transação. Falha vira aviso `colecao` na Saúde.
- As regras puras estão em `src/lib/dominio/respostas.ts`, com prova em
  `node --experimental-strip-types testes/respostas.ts`.
- A tela está em `src/componentes/respostas-rapidas.tsx`.

## Emojis

O botão de carinha abre o painel de **Emojis e figurinhas**. No celular o botão também
aparece, por causa das figurinhas.

- São 1.870 emojis, por categoria como no teclado do WhatsApp: recentes, carinhas, pessoas,
  natureza, comida, atividades, viagens, objetos, símbolos e bandeiras.
- Tem **busca em português**: "coração", "livro", "obrigado".
- O painel **fica aberto**: cada toque põe um emoji onde está o cursor, e dá para pôr
  quantos quiser. Fecha no X, com Esc ou no botão de carinha.
- Os **recentes** ficam no aparelho (`nexus-emojis-recentes`) e começam pelos de toda hora
  da escola. A última aba usada (Emojis ou Figurinhas) também fica no aparelho.
- **Mensagem só de emoji** (até 3) aparece grande na bolha, como no WhatsApp.

**De onde vêm os emojis:**

- Os nomes e as palavras da busca vêm do emojibase-data 18.0.0 (licença MIT), só até a
  versão 15.0 do Unicode, para todo celular mostrar, e sem os tons de pele.
- O arquivo `src/lib/dominio/emojis-dados.ts` é gerado por `scripts/gera-emojis.mjs` e não
  se edita à mão.
- A tela só carrega esse arquivo quando o painel abre.

**Onde mora o resto:**

- As regras (busca, recentes, pôr no cursor, contar se é só emoji) estão em
  `src/lib/dominio/emojis.ts`.
- A prova é `node --experimental-strip-types testes/emojis.ts`.
- O painel está em `src/componentes/emojis.tsx`.

## Figurinhas

### Ver

A figurinha que chega é baixada da Meta (um WebP) para a pasta da conversa no Storage,
como foto. Ela aparece **solta, sem balão**, com a hora numa pílula embaixo. Antes,
aparecia só a palavra "figurinha".

- Na lista de conversas, a prévia é "✨ Figurinha".
- Figurinha conta como fala do contato: abre a janela de 24 horas, soma não lida e avisa a
  equipe.
- O **atendimento automático não responde figurinha**. Ela fica só para a equipe.

### Mandar

No painel, aba **Figurinhas**, tocar numa figurinha manda na hora, como no WhatsApp. A aba
tem duas partes:

- **Desta conversa**: as que já passaram ali, a mais nova primeiro.
- **Da escola**: a coleção, igual para toda a equipe (até 150).

Para pôr figurinhas na coleção:

- **Salvar figurinha:** é a estrela na figurinha que chegou (embaixo dela na conversa, ou
  no canto dela na aba). O servidor copia o arquivo para a pasta `figurinhas/` e não
  repete figurinha que já está lá.
- **Criar figurinha:** escolha uma foto (JPG, PNG ou WebP). O navegador põe a foto num
  quadrado de 512 por 512, sem cortar e com fundo transparente, e salva em WebP de até
  100 KB. **Não funciona no Safari**, que não salva WebP: a tela pede o Chrome ou o Edge.
- **Tirar da coleção:** é o X no canto, com dois toques. A figurinha que já foi mandada
  continua na conversa, porque cada envio guarda uma cópia na pasta da conversa.

**As regras da Meta:** figurinha é WebP de 512 por 512, com até 100 KB parada e até 500 KB
animada. O servidor confere de novo antes de mandar e diz em português o que está errado.
Figurinha que chegou animada continua animada na coleção.

**Como sai:**

- A rota `/api/whatsapp/enviar` recebe `{ conversaId, figurinha: { caminho } }`.
- O caminho só pode ser da coleção ou da própria conversa.
- O servidor copia o arquivo para a pasta da conversa, sobe para a Meta e manda com
  `type: 'sticker'`.
- Figurinha sai **sem assinatura** (a Meta não aceita legenda nela) e só com a janela de
  24 horas aberta, como qualquer mensagem livre.

**Onde mora:**

- A coleção fica em `config/figurinhas` `{ itens: [{ id, caminho, animada?, salvaPor, salvaEm }] }`,
  com os arquivos em `figurinhas/{id}.webp` no Storage.
- Quem grava é a rota `/api/figurinhas` (ações `salvar` e `tirar`), pelo mesmo motivo das
  respostas rápidas.
- As regras puras (ler o cabeçalho do WebP, conferir tamanho e peso, encaixar no
  quadrado) estão em `src/lib/dominio/figurinhas.ts`.
- A prova fica em `testes/emojis.ts`, com uma figurinha de verdade em
  `testes/amostras/figurinha.webp`.
- A mensagem leva `figurinha: true`.

As regras do Firestore e do Storage não mudaram.

## Reações

Desde 08/12/2026, pedido do cliente: "quero poder ver a reação da msg igual WhatsApp".

### Ver

Quando o contato reage a uma mensagem pelo celular, a reação aparece numa pílula
embaixo da bolha, como no WhatsApp, e não vira mensagem nova. Reagir de novo troca o
emoji; tirar a reação some com a pílula. Passar o mouse na pílula diz quem reagiu com o
quê. A reação não abre a janela de 24 horas, não conta como não lida, não toca o aviso
e não chama o atendimento automático.

Se a mensagem reagida não está no sistema (de antes dele), fica uma linha no histórico,
"reagiu com 👍 a uma mensagem", como era antes.

### Reagir

A equipe reage ao que o contato mandou: no computador, passe o mouse na mensagem e toque
na carinha ao lado dela; no celular, toque na bolha. Abre a bandeja com 👍 ❤️ 😂 😮 😢 🙏
e o **+**, que abre todos os emojis, como no WhatsApp (08/12/2026, pedido do cliente:
"coloque completo, igual é o WhatsApp"): os 1.870, por categoria, com busca e os recentes.
Quem reagiu com um emoji de fora das seis vê ele aceso na bandeja, para tirar com um toque.
A escola é uma conta só no WhatsApp, então tem uma reação por mensagem, como cada pessoa no
WhatsApp: reagir de novo troca, e tocar no mesmo emoji tira. A pílula mostra quem da equipe
reagiu.

A reação é mensagem como outra qualquer para a Meta, então a carinha só aparece com a
janela de 24 horas aberta. Se a Meta recusar (mensagem antiga demais ou apagada pelo
contato), o aviso aparece na conversa.

### Onde mora

- A reação fica na própria mensagem, em `reacoes.contato` e `reacoes.escola`
  (emoji, quando e, na da escola, quem).
- Regras puras em `src/lib/dominio/reacoes.ts` (ler o webhook, a bandeja com
  `emojisDaBandeja`, tocar de novo tira, a pílula), provadas em
  `node --experimental-strip-types testes/reacoes.ts`, que também confere que todos os
  emojis do painel valem como reação.
- O painel de todos os emojis é o `SeletorDeEmojis` de `src/componentes/emojis.tsx`, o
  mesmo da caixa de escrever e do cadastro das respostas rápidas.
- A que chega: `recebeReacao` em `src/lib/whatsapp/recebimento.ts`, chamada pelo webhook.
- A que sai: rota `/api/whatsapp/reagir`, que confere o setor (`veSetor`), manda pela Meta
  (`mandaReacao` em `whatsapp/cloud.ts`) e só grava depois que a Meta aceita.

As regras do Firestore não mudaram: quem grava a reação é o servidor.

## Na demonstração

A conversa do Jonas tem uma figurinha que chegou, uma mensagem só de emoji e um 👍 do
Jonas na mensagem do Natan, e a coleção da escola tem 3 figurinhas. São desenhos nossos, em `public/demo/figurinha-*.webp`.
Criar figurinha na demonstração fica só no navegador e some ao recarregar.
