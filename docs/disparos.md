# Disparos: o material da semana em PDF para uma lista de alunos

Pedido do cliente em 03/12/2026: "Toda semana o professor coloca um PDF, que é o
material de conversation da semana, que vai para os alunos A2 e B1... ter uma aba no
sistema que são listas de disparo... colocar os alunos A2, os alunos B1 e daí subir o
arquivo."

Menu **Disparos** (Atendimento), para administração, gestão e recepção.

## Como usar

1. **Crie as listas uma vez.** "Nova lista", dê um nome ("Conversation A2") e marque o
   nível. A lista é uma regra, não uma cópia: entram os alunos **ativos** daquele nível,
   e quem muda de nível ou entra na escola já cai na lista certa na semana seguinte.
   Dá para pôr um aluno à mão (pelo nome ou código, de qualquer situação), tirar alguém
   que não deve receber e pôr um contato que não é aluno (nome e celular).
2. **Toda semana:** em Novo disparo, toque nas listas (por exemplo, A2 e B1), confira
   "Do que é o material" (vem "conversation"), escolha o PDF e veja a prévia de como o
   aluno recebe. "Enviar para N números" pede a confirmação; "Confirmar o envio" manda.
3. **Acompanhe embaixo,** em Disparos feitos: a barra anda enquanto sai, com quantos já
   foram, quantos não foram (e o motivo) e quem ficou de fora. Cada envio também
   aparece na conversa do aluno, com o PDF, e o entregue e o lido chegam como em
   qualquer mensagem.

## Quem recebe

- Aluno **Kids** (ou menor): o **responsável**, chamado pelo nome dele. Se o responsável
  não tem número, vai para o do aluno.
- Adulto: o celular do cadastro; sem ele, o número da conversa ligada ao aluno; sem os
  dois, o do responsável.
- Sem número nenhum: o aluno **fica de fora** e a tela diz quem é, antes de enviar.
- O mesmo número nunca recebe duas vezes no mesmo disparo, nem com e sem o 9, nem um
  responsável com dois filhos em listas diferentes.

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

- O PDF sobe do navegador para o Storage (`disparos/{id}/{nome}.pdf`, até 20 MB) e o
  servidor confere que é PDF, manda uma vez para a Meta e reaproveita o mesmo arquivo
  para todos.
- `/api/disparos` (`criar`, `lote`, `parar`, `retomar`) só aceita administração, gestão
  e recepção (`podeDisparar` em `src/lib/dominio/disparos.ts`).
- Sai de 15 em 15 (`LOTE_DO_DISPARO`), com uma trava de 90 s por disparo, para a tela e o
  relógio nunca mandarem o mesmo lote duas vezes. A tela pede lote atrás de lote enquanto
  está aberta; se a aba fechar, o relógio das mensagens programadas (de 10 em 10 min)
  termina o que faltou. "Parar" segura o resto; "Retomar" continua de onde parou.
- Cada envio aceito entra na conversa do número (a que já existe, achada pelo número que
  a Meta devolve, com ou sem o 9; ou uma nova, encerrada, na Recepção) como mensagem da
  equipe com o PDF e `disparoId`. O Painel ignora essas mensagens no tempo de resposta e
  no total de enviadas, para o disparo não parecer atendimento.
- Se o envio saiu mas a gravação na conversa falhou, o envio continua contado como
  enviado e a Saúde do sistema anota (`disparo`).

## Dados

- `listas_disparo`: as listas (nome, níveis, incluídos, tirados, avulsos). Recepção e
  gestão leem e escrevem; a coordenação não vê. A coleção `listas` é dos Quadros, outra
  coisa.
- `disparos`: cada disparo, com quem recebeu o quê e quem ficou de fora. Só o servidor
  grava; recepção e gestão leem.

Regras puras e prova: `src/lib/dominio/disparos.ts` e
`node --experimental-strip-types testes/disparos.ts` (**rodar antes de mexer em quem
recebe, no telefone ou nos lotes**). Servidor: `src/lib/disparos.ts`. Tela:
`src/componentes/disparos.tsx`. Regras do banco provadas em `npm run test:regras`.

## Limites do número

A Meta limita quantas pessoas **diferentes** o número pode chamar por modelo em 24 horas.
Número novo começa em 250 por dia e sobe sozinho (1.000, 10.000...) conforme a
qualidade das conversas. Se a lista passar disso, os que não couberem voltam com erro
na linha "não foram" e dá para mandar de novo no dia seguinte, só para eles, criando
uma lista à mão.
