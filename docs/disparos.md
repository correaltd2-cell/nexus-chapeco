# Disparos: o material da semana em PDF para as listas de alunos

Pedido do cliente em 03/12/2026: "Toda semana o professor coloca um PDF, que é o
material de conversation da semana, que vai para os alunos A2 e B1... ter uma aba no
sistema que são listas de disparo... colocar os alunos A2, os alunos B1 e daí subir o
arquivo."

Refeito em 04/12/2026: "deixe programado os próximos sábados e fique como se fosse uma
pastinha com o histórico de disparos enviados naquela semana, com os que deram certo e
os que deram erros"; "tá puxando da lista antiga dos alunos... eu quero que não vincule
no disparo aquela lista antiga"; "eu quero ter um modelo de arrastar uma lista de
Excel... eles conseguem mover de uma lista para outra... conseguem excluir facilmente...
e também ter a opção de subir manualmente".

Menu **Disparos** (Atendimento), para administração, gestão e recepção.

Desde 15/12/2026 o **Enviar agora** também manda **qualquer modelo aprovado, sem PDF**
(pedido do cliente: "quero também poder mandar disparo sem precisar ser o PDF"; "quero
mandar aviso das férias"). Ver "Aviso por modelo aprovado", abaixo.

## As listas vêm do Excel (ou à mão), não da planilha de marcação

Desde 04/12/2026 a lista de disparo é **uma lista de contatos própria** (nome, celular e,
no Kids, o responsável). Ela não lê mais a planilha de marcação nem o cadastro de alunos:
quem está na lista é quem a recepção pôs nela.

**Pelo Excel** (o jeito da semana a semana):

1. "Baixar as listas em Excel" traz um arquivo com as listas como estão hoje (uma linha
   por aluno, coluna Lista) e uma aba "Como usar".
2. No Excel a recepção arruma: aluno que passou do A2 para o B1 troca o nome na coluna
   Lista; quem saiu, apaga a linha; quem entrou, ganha uma linha nova.
3. Arraste o arquivo para "Arraste o Excel das listas aqui" (ou "escolha o arquivo").
   O sistema reconhece as colunas pelo nome do cabeçalho:
   - **Lista** (ou Nível, Turma): em qual lista o aluno fica. Sem essa coluna, cada aba
     do arquivo vira uma lista com o nome da aba.
   - **Nome** (ou Aluno).
   - **Celular** (ou WhatsApp, Telefone, Número). Dois números na mesma célula: vale o
     primeiro celular. Número sem DDD não serve: a pessoa fica "sem celular" até
     alguém corrigir.
   - **Responsável** e **Celular do responsável**, no Kids: a mensagem vai para o
     responsável, chamado pelo nome dele.
   O cabeçalho pode estar até a linha 15 (título em cima não atrapalha), e aba sem esses
   cabeçalhos (como a "Como usar") é pulada.
4. **Conferir o Excel** mostra, para cada lista do arquivo, para onde ela vai (uma lista
   que já existe, uma lista nova ou "Não salvar") e o que muda: quem entra, quem sai,
   quem fica, e quem mudou de lista. Só grava em "Salvar". **Lista que não está no
   arquivo fica como está.**

**À mão:** em cada lista, "Editar" abre os contatos com busca. Cada linha tem
"Mover para…" (vai para outra lista ao salvar, com Desfazer) e "Tirar". "Pôr um contato à
mão" pede nome, celular e, no Kids, o responsável. "Nova lista à mão" cria uma do zero.

As listas antigas (de antes de 04/12, que eram uma regra por nível) aparecem com o aviso
de que eram pelos níveis da planilha de marcação: elas não têm contatos guardados e não
mandam para ninguém até receberem o Excel ou contatos à mão. Um contato avulso que já
existia nelas vira contato da lista.

## Envio de sábado

O material de conversation sai **todo sábado**, sozinho.

1. Em **Envio de sábado**, escolha as listas, a hora (padrão 9h; de 7h às 20h) e "Do que
   é o material" (vem "conversation"), e toque em "Salvar e ligar o envio de sábado".
   A chave Ligado/Pausado segura tudo sem perder a escolha.
2. Aparecem os **próximos 4 sábados**. Para cada um, "Escolher o PDF" sobe o material
   daquela semana (dá para deixar o mês inteiro pronto) e "Não enviar neste sábado" pula
   a semana (feriado, recesso).
3. No sábado, na hora marcada, o sistema manda para as listas **como elas estiverem
   naquela hora**. Por isso a recepção confere as listas antes, como pediu o cliente.

O que cada sábado mostra: "Programado para 9h", "Falta o PDF", "Não sai neste sábado",
"Enviando agora", "Enviado" ou "Não saiu" (com o motivo).

- **Sem PDF, o sábado não sai** e a Saúde do sistema avisa. Se o PDF subir mais tarde no
  mesmo sábado (até 21h), sai em poucos minutos.
- Sem nenhuma lista com celular, também não sai e avisa.
- Se o envio falhou de verdade (o modelo não está aprovado, por exemplo), não tenta de
  novo sozinho: aparece "Enviar agora" naquele sábado, para alguém mandar depois de
  resolver.
- Um sábado nunca sai duas vezes: o sistema marca a semana antes de criar o disparo, e o
  disparo leva a semana (`sabado: 'AAAA-MM-DD'`) como chave.

**Enviar agora**, embaixo, continua para o que não é do sábado: toque nas listas, confira
o assunto, escolha o PDF, veja a prévia e confirme.

## Aviso por modelo aprovado (sem PDF)

No **Enviar agora**, a escolha **O que vai** tem duas opções:

- **Material em PDF**: o de sempre, pelo modelo `material_semana`.
- **Aviso por modelo aprovado**: qualquer modelo que a Meta aprovou e que a conversa
  também mandaria (sem link a preencher, sem arquivo no cabeçalho, em português), na
  lista agrupada como na conversa. Para o aviso das férias, **Recesso da escola**
  (início, fim do recesso e volta das aulas); para a volta, **Volta às aulas**.

Escolhido o modelo, a tela pede só os campos que são **iguais para todos** (as datas, por
exemplo). O **primeiro nome** é o de cada um que recebe, como no material: no Kids, o do
responsável. A prévia mostra a mensagem como o primeiro da lista vai ler, com os botões
do modelo embaixo. Confirmação em dois toques, igual ao PDF.

O servidor confere de novo que o modelo está aprovado e que os campos estão preenchidos
(`mensagemDoPedido` em `src/lib/disparos.ts`), e guarda no disparo o texto do modelo e os
valores (`disparos.mensagem`), para os lotes seguintes e o relógio mandarem exatamente o
mesmo texto. Cada envio entra na conversa do número com o texto preenchido e os botões,
sem PDF, e com `disparoId`, como o material. Quem responde a um aviso cai na conversa
como hoje: a encerrada reabre na Recepção.

O **envio de sábado** continua só com o PDF do material. No histórico, o disparo com
modelo aparece com o título do modelo, e o detalhe mostra o texto.

Regras: `camposParaPreencher`, `faltaNoModelo`, `mensagemDoDisparo`, `valoresDoEnvio`,
`textoDoEnvio` e `nomeDoDisparo` em `src/lib/dominio/disparos.ts`, provadas em
`testes/disparos.ts`.

## O que já foi, por semana

Embaixo, cada semana (segunda a sábado) é uma **pasta**: quantos disparos, quantos deram
certo, quantos deram erro, quantos faltam e quantos ficaram sem celular. Abrindo a pasta,
cada disparo mostra a barra, quem deu erro (com o motivo), quem ficou de fora e, num
"Deram certo (N)", a lista de quem recebeu. O do sábado leva a etiqueta "sábado". Cada
envio também aparece na conversa do aluno, com o PDF, e o entregue e o lido chegam como
em qualquer mensagem. A tela mostra os últimos 60 dias.

## Quem recebe

- Aluno **Kids**: o **responsável**, chamado pelo nome dele. Sem celular do responsável,
  vai para o do aluno.
- Adulto: o celular da linha.
- Sem celular: o contato **fica de fora** e a tela diz quem é, antes de enviar.
- O mesmo número nunca recebe duas vezes no mesmo disparo, nem com e sem o 9, nem um
  responsável com dois filhos em listas diferentes. Dois irmãos com o mesmo celular na
  mesma lista continuam duas linhas na lista, mas recebem uma mensagem só.

## Por que sai pelo modelo `material_semana`

A maior parte dos alunos não falou com a escola nas últimas 24 horas, e fora dessa
janela a Meta só deixa sair **modelo aprovado**. O modelo leva o PDF em cima do texto:

> [PDF]  
> Oi, [primeiro nome]! Segue em anexo o material de [conversation] desta semana. Bons
> estudos, e qualquer dúvida é só responder por aqui.

É **Utilidade** (material de um curso que a pessoa já faz). A Meta pode reclassificar
como Marketing, que custa mais por envio; a tela de Configurações, Modelos de mensagem,
avisa se isso acontecer. Ele vai para a Meta sozinho na conferência de hora em hora
depois de publicar, com um PDF de exemplo de uma página que o próprio sistema gera
(a Meta exige um arquivo de exemplo para aprovar modelo com documento). Enquanto não for
aprovado, o Disparos mostra o estado dele e o botão de enviar fica parado. Ele não
aparece na escolha de modelo da conversa: só sai pelo Disparos.

Para subir o PDF de exemplo o servidor precisa do id do app da Meta (o Nexus 1). Ele
pergunta à própria Meta com o token; se a Meta não responder, ponha o id em
`META_APP_ID` nas variáveis da Vercel (não é segredo).

## Como sai, por dentro

- O PDF sobe do navegador para o Storage (`disparos/{id}/{nome}.pdf`; o do sábado em
  `disparos/sabado-AAAA-MM-DD/{nome}.pdf`; até 20 MB) e o servidor confere que é PDF,
  manda uma vez para a Meta e reaproveita o mesmo arquivo para todos.
- `/api/disparos` só aceita administração, gestão e recepção (`podeDisparar` em
  `src/lib/dominio/disparos.ts`). Ações: `criar`, `lote`, `parar`, `retomar`, e as do
  sábado: `sabado` (listas, hora, assunto, ligado), `semana` (o PDF ou o pular de um
  sábado) e `sabadoAgora` (manda o sábado que não saiu). A programação mora em
  `config/disparo_sabado`, que só a gestão escreve pelo banco; por isso a recepção mexe
  nela pelo servidor.
- O relógio `/api/cron/disparos` roda de 2 em 2 minutos (`vercel.json`): no sábado,
  da hora marcada até 21h (fuso de Chapecó), cria o disparo da semana
  (`disparaSabado`); a qualquer hora, termina o disparo que parou no meio
  (`continuaDisparos`). Até 04/12 o termina-o-que-faltou morava no relógio das
  programadas.
- Sai de 15 em 15 (`LOTE_DO_DISPARO`), com uma trava de 90 s por disparo, para a tela e o
  relógio nunca mandarem o mesmo lote duas vezes. A tela pede lote atrás de lote enquanto
  está aberta; se a aba fechar, o relógio termina. "Parar" segura o resto; "Retomar"
  continua de onde parou.
- Cada envio aceito entra na conversa do número (a que já existe, achada pelo número que
  a Meta devolve, com ou sem o 9; ou uma nova, encerrada, na Recepção) como mensagem da
  equipe com o PDF e `disparoId`. O Painel ignora essas mensagens no tempo de resposta e
  no total de enviadas, para o disparo não parecer atendimento.
- Se o envio saiu mas a gravação na conversa falhou, o envio continua contado como
  enviado e a Saúde do sistema anota (`disparo`).

## Dados

- `listas_disparo`: as listas (nome e `contatos`: nome, telefone e responsável). Os
  campos antigos `niveis`, `incluidos` e `tirados` ficam vazios e não valem mais; os
  `avulsos` de antes viram contatos. Recepção e gestão leem e escrevem; a coordenação não
  vê. A coleção `listas` é dos Quadros, outra coisa.
- `disparos`: cada disparo, com quem recebeu o quê e quem ficou de fora; o do sábado leva
  `sabado`; o de modelo sem PDF leva `mensagem` (título, texto, botões e valores) e não
  tem `arquivo` (desde 15/12/2026). Só o servidor grava; recepção e gestão leem.
- `config/disparo_sabado`: ligado, hora, listas, assunto e, por sábado, o PDF, o pular e
  o que aconteceu (guarda os últimos 70 dias).

Regras puras e prova: `src/lib/dominio/disparos.ts` (listas, Excel, plano da
importação, quem recebe, lotes, sábado, semanas) e
`node --experimental-strip-types testes/disparos.ts` (**rodar antes de mexer em quem
recebe, no telefone, no Excel, no sábado ou nos lotes**). O Excel é lido e escrito em
`src/lib/dominio/xlsx.ts` (`abreArquivo`, `escreveXlsx`). Servidor:
`src/lib/disparos.ts`. Tela: `src/componentes/disparos.tsx`. As regras do banco não
mudaram em 04/12 e seguem provadas em `npm run test:regras`.

## Limites do número

A Meta limita quantas pessoas **diferentes** o número pode chamar por modelo em 24 horas.
Número novo começa em 250 por dia e sobe sozinho (1.000, 10.000...) conforme a
qualidade das conversas. Se a lista passar disso, os que não couberem voltam com erro
em "Deram erro" e dá para mandar de novo no dia seguinte, só para eles, criando uma lista
à mão.
