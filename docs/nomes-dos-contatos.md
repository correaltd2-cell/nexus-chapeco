# Nomes dos contatos pela base de alunos

Desde 08/12/2026, pedido do cliente: "essa é a nossa base de alunos que eu quero cadastrar
o nome dos contatos já exatamente como tá aí... quando entrar um telefone parecido, quero
que você preste atenção no 9 também".

## Como usar

1. Configurações, **Nomes dos contatos** (só a administração vê).
2. Arraste a planilha (Excel ou CSV) com as colunas **Nome** e **Telefone**. Também
   valem os títulos Aluno, Celular e WhatsApp. O cabeçalho pode estar em qualquer uma
   das 10 primeiras linhas e em qualquer aba.
3. A tela mostra quantos alunos e números leu, as linhas que ficaram de fora (sem nome,
   sem telefone ou com telefone incompleto) e, conferindo com as conversas, quantas
   trocam de nome, com a lista do nome antigo para o novo.
4. **Salvar os nomes**. Nada é gravado antes disso.

## O que acontece

- A conversa de cada número da planilha fica com o nome **escrito exatamente como está
  lá** (maiúsculas, " - menor" e tudo).
- Quem escrever depois, de um número da base, já chega com o nome da planilha. Vale
  também para a **Nova conversa** quando ninguém digita o nome.
- Número de mais de um aluno (irmãos, a mãe que também estuda) mostra os nomes juntos,
  separados por barra, quem não é menor primeiro.
- A base nova substitui a anterior: número que saiu da planilha sai da base (a conversa
  dele fica com o nome que já tinha).
- O nome que alguém mudou à mão numa conversa desses números passa a ser o da planilha.
  Depois de salvar, mudar o nome à mão na conversa continua valendo.

## A lista dos alunos na Nova conversa

Pedido do mesmo dia: "quando for chamar uma nova conversa... ao invés dele digitar o
celular, quero que ele já puxe a lista dos alunos". Quem atende (Recepção, Coordenação,
Suporte, Financeiro, todo mundo menos o professor) abre **Nova** no alto das conversas e
escreve no campo **Aluno ou celular**:

- Pelo nome: a lista mostra até 8 alunos da base, sem ligar para acento nem para a
  ordem das palavras ("girardi felipe" acha "FELIPE GIRARDI"). Setas e Enter (ou o
  clique) escolhem.
- Pelo número: 4 dígitos ou mais buscam na base, com ou sem o 9.
- Número que não está na base continua valendo: escreve o celular com DDD e, se quiser,
  o nome.

Escolhido o aluno, aparece o nome com o celular e o botão Trocar. Quem atende um setor só
vai direto para a escolha do modelo. A lista vem do servidor (`GET /api/contatos`, só nome
e número) a cada vez que a Nova conversa abre; enquanto a administração não subir a
planilha, o campo avisa isso e aceita o celular.

A base vem em caixa alta, então o primeiro nome dos modelos, das respostas rápidas e do
atendimento automático sai sem grito: "ELEISE" vira "Eleise" (`semGrito` em
`dominio/formato.ts`). Nome escrito de outro jeito fica como está.

## O 9 e o 55

O mesmo celular aparece de vários jeitos: "(49) 99123-4567", "49 9123-4567" (sem o 9),
"5549991234567", e a Meta às vezes manda "554991234567". Todos viram uma chave só, com o
55, o DDD e o 9 (`chaveDoCelular`). Fixo (que começa com 2 a 5) fica sem o 9. Telefone
com 10 ou 11 dígitos é sempre DDD e número, mesmo quando o DDD é 55 (Santa Maria).

## Onde mora

- Regras puras em `src/lib/dominio/nomes-dos-contatos.ts`, provadas em
  `node --experimental-strip-types testes/nomes-dos-contatos.ts` (nomes e números de
  mentira: a base de verdade nunca entra no repositório).
- A tela: `src/componentes/base-de-nomes.tsx`, que lê a planilha no navegador.
- O servidor: `/api/contatos` (`conferir` não grava; `salvar` grava a coleção
  `contatos`, com o id na chave do número, renomeia as conversas e guarda o resumo em
  `config/base_de_nomes`; o GET devolve a lista para a Nova conversa a quem atende).
- A busca da Nova conversa: `buscaNaBase` nas regras puras, a tela em
  `src/componentes/nova-conversa.tsx`.
- A conversa nova: `nomeDaBase` em `src/lib/whatsapp/recebimento.ts`, usada por
  `garanteConversa` e pela rota `/api/conversas/nova`.
- As regras do Firestore não mudaram: a coleção `contatos` é só do servidor.
