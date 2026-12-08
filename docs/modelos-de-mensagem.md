# Modelos de mensagem

Modelo aprovado pela Meta é o único jeito de falar com quem não escreve para a escola há
mais de 24 horas, e o jeito de mandar aviso com botão (confirmar aula, pedir a 2ª via).

## Como funciona

- **A fonte é a biblioteca** em `src/lib/dominio/modelos.ts`. As regras da Meta (variável
  nunca no começo nem no fim, nunca grudada em outra, botão até 25 letras, exemplos) são
  conferidas ali e provadas em `node --experimental-strip-types testes/modelos.ts`.
  **Rodar antes de mexer em qualquer texto.**
- **O sistema manda sozinho para a Meta** o que a biblioteca tem e a conta não:
  `/api/cron/modelos`, de hora em hora (`vercel.json`), e o botão "Conferir com a Meta"
  em Configurações, Modelos de mensagem. A situação de cada um (aprovado, em análise,
  recusado e por quê, categoria que a Meta deu) fica na coleção `templates`.
- **Modelo apagado na Meta não volta sozinho.** A Meta nem deixa repetir o nome por um
  mês. Em Configurações dá para mandar de novo, um por um.
- **Pedido recusado na hora** (texto fora da regra, nome em uso) tenta de novo no dia
  seguinte, não a cada hora, e aparece na Saúde do sistema como aviso (não é alarme).
- **Mudar um texto que já foi aprovado** não muda nada na Meta: o sistema só cria o que
  falta. Para trocar o texto, crie um nome novo na biblioteca (por exemplo
  `confirmacao_aula_v2`) e ponha o antigo em `FORA_DE_USO`, para ele não aparecer na
  conversa enquanto continuar aprovado na Meta.
- **Acompanhar a aprovação sem abrir o banco** (08/12/2026): cada conferência escreve
  uma linha nos logs da Vercel, `[modelos] 58 aprovados | em_analise: ... | criados
  agora: ...` (`linhaDaConferencia`), só com nomes de modelo; e o aviso da Meta pelo
  webhook escreve `[modelos] a Meta avisou: nome (pt_BR) aprovado`. Nos logs, buscar
  por `[modelos]`.
- **Na conversa**, o botão de modelo fica ao lado do relógio, e vira o botão principal
  quando a janela de 24 horas fechou. O primeiro nome já vem preenchido; a prévia mostra
  o texto como o aluno vai ler. Quem envia é `/api/whatsapp/enviar`, que lê o texto do
  banco (não do navegador) e só aceita modelo aprovado.
- Modelo criado à mão no Gerenciador do WhatsApp também aparece, se estiver em português
  e aprovado, com campos genéricos ("campo 1").
- Modelo criado na tela (abaixo) aparece com o título e os campos que a pessoa escreveu.

## Criar um modelo na tela (03/12/2026)

Para o que não está na biblioteca (feriado, aviso de última hora, uma campanha), a
administração cria o modelo em **Configurações, Modelos de mensagem, Criar modelo**, sem
mexer no código e sem abrir o Gerenciador do WhatsApp.

1. **Nome do modelo**: o nome que aparece na conversa. O nome na Meta sai dele
   (minúsculas, sem acento, palavras ligadas por `_`) e não pode repetir um que já existe.
2. **Tipo**: Utilidade (aviso de algo que o aluno já tem: aula, prova, parcela) ou
   Marketing (convite, promoção, felicitação). Utilidade costuma ser aprovado em minutos;
   se a Meta achar promocional, ela troca para marketing, que custa mais, e a tela avisa.
3. **Grupo na conversa** e **quando usar**: onde o modelo aparece na lista da conversa.
4. **Texto**: o que muda a cada envio vai **entre colchetes**, do jeito que a pessoa lê:
   `Oi, [primeiro nome]! O professor precisou remarcar a sua aula de [dia].` O sistema
   troca cada colchete por `{{1}}`, `{{2}}`... na ordem. `[primeiro nome]` já vem
   preenchido na conversa.
5. **Um exemplo de cada campo**: a Meta pede para aprovar.
6. **Botões de resposta** (opcional, até 3, até 25 letras cada).

A prévia mostra o texto como o aluno lê, e a tela diz em português o que a Meta recusaria
(começar ou terminar com campo, campo demais para texto curto, travessão, botão longo)
antes de mandar. "Enviar para a Meta aprovar" manda na hora (`/api/whatsapp/modelos`,
ação `criar`; regras em `modeloDoRascunho` e `problemasDoRascunho`, provadas em
`testes/modelos.ts`). O modelo aparece no grupo **Criados aqui** com a situação. O título,
o grupo e o nome dos campos ficam guardados em `templates` (`proprio`), porque a Meta não
guarda; a conferência de hora em hora leva junto.

**A aprovação aparece sozinha**: pela conferência de hora em hora, pelo botão "Conferir
com a Meta" e, se o app Nexus 1 tiver o campo `message_template_status_update` assinado
no webhook (painel da Meta, WhatsApp, Configuração, Webhooks), na hora em que a Meta
decide.

**Recusado não se edita**: em "Corrigir e criar outro" (ou "Usar como base", em qualquer
modelo) o texto volta para o formulário, a pessoa corrige e dá outro nome.

## Custo

Utilidade (aula, prova, financeiro) custa menos que marketing (convite, aniversário).
Se a Meta discordar da categoria, ela troca sozinha e a tela avisa. Precisa de forma de
pagamento na conta do WhatsApp, senão nenhum modelo sai (erro 131042).

## O que precisa estar ligado

- `WHATSAPP_TOKEN` com a permissão de gerenciar a conta (`whatsapp_business_management`),
  além da de mandar mensagem. O usuário de sistema da Nexus com controle total já tem.
- `WHATSAPP_BUSINESS_ACCOUNT_ID` da conta do número novo (+55 49 98896-5170).
- `CRON_SECRET`, como nos outros relógios.

## A biblioteca (61 modelos)

Entre colchetes, o que a pessoa preenche na hora de enviar. Os dois lembretes da agenda
saem sozinhos na véspera (docs/agenda.md) e o material da semana sai pelo Disparos
(docs/disparos.md); esses três não aparecem na escolha da conversa.

### Aulas

**Marcação da semana** (`marcacao_aula_semana`, Utilidade)  
Quem ainda não marcou a aula da semana.

> Oi, [primeiro nome]! A grade de aulas da semana que começa em [início da semana] já está aberta e a sua aula ainda não foi marcada. Quer escolher o seu horário agora?
>
> Botões: Quero marcar · Já marquei

**Lembrete de marcação** (`marcacao_aula_lembrete`, Utilidade)  
A semana está passando e o aluno não marcou.

> Oi, [primeiro nome]! A semana está passando e a sua aula ainda não foi marcada. Responda aqui com o melhor dia e horário para você que a gente encaixa na grade.
>
> Botões: Quero marcar

**Confirmação de aula** (`confirmacao_aula`, Utilidade)  
Um dia antes da aula, para confirmar presença.

> Oi, [primeiro nome]! Passando para confirmar a sua aula de [dia], às [horário]. Podemos contar com você?
>
> Botões: Confirmo · Preciso remarcar

**Lembrete de aula hoje** (`lembrete_aula_hoje`, Utilidade)  
No dia da aula, algumas horas antes.

> Oi, [primeiro nome]! Hoje tem aula às [horário]. Se não puder vir, avise por aqui para a gente liberar o horário para outro aluno.
>
> Botões: Estarei lá · Não vou conseguir

**Aula cancelada** (`aula_cancelada`, Utilidade)  
A escola precisou cancelar a aula marcada.

> Oi, [primeiro nome]! A sua aula de [dia], às [horário], foi cancelada. Pedimos desculpas pelo transtorno. Responda esta mensagem para escolher um novo horário.
>
> Botões: Escolher horário

**Aula marcada** (`aula_marcada`, Utilidade)  
A aula foi marcada na agenda pela conversa e a janela de 24 horas já fechou.

> Oi, [primeiro nome]! A sua aula ficou marcada para [dia], às [horário]. Se precisar mudar, é só responder por aqui.
>
> Botões: Combinado · Preciso remarcar

**Aula remarcada** (`aula_remarcada`, Utilidade)  
A aula mudou de dia ou de horário.

> Oi, [primeiro nome]! A sua aula foi remarcada para [dia], às [horário]. Se esse horário não for bom para você, é só responder por aqui.
>
> Botões: Combinado · Não posso

**Falta e reposição** (`falta_reposicao`, Utilidade)  
O aluno faltou e pode marcar a reposição.

> Oi, [primeiro nome]! Sentimos a sua falta na aula de [dia]. Para você não perder o conteúdo, que tal marcar uma reposição? Responda aqui com o melhor horário.
>
> Botões: Quero repor · Vejo depois

**Reposição marcada** (`reposicao_marcada`, Utilidade)  
A reposição ficou marcada.

> Oi, [primeiro nome]! A sua reposição está marcada para [dia], às [horário]. Te esperamos na Nexus!
>
> Botões: Confirmo · Preciso remarcar

**Dia sem aula** (`aviso_sem_aula`, Utilidade)  
Feriado, recesso ou escola fechada.

> Oi, [primeiro nome]! Por causa de [motivo], não teremos aula em [dia]. As aulas seguem normalmente depois disso. Qualquer dúvida, é só responder por aqui.

**Lembrete da agenda** (`lembrete_aula_agenda`, Utilidade)  
Sai sozinho na véspera da aula marcada na agenda. Os botões mudam a aula na agenda.

> Oi, [primeiro nome]! Passando para lembrar da sua aula de amanhã, [dia], às [horário] ([aula]). Podemos contar com você? Toque em um dos botões abaixo.
>
> Botões: Confirmar · Remarcar

**Link da aula online** (`link_aula_online`, Utilidade)  
Mandar o link do Zoom que o professor passou, mesmo com a janela de 24 horas fechada.
É Utilidade, não Autenticação: na Meta, Autenticação só serve para código de
verificação (texto fixo com o código e o botão de copiar) e não aceita link de aula.
Desde 08/12/2026 vai só o link, sem dia, horário nem botão (pedido do cliente: "não
precisa ter horário, não precisa ter confirmação de data"). Na conversa, o primeiro
nome já vem preenchido: é só colar o link.

> Oi, [primeiro nome]! Aqui está o link para a sua aula:  
> [link do Zoom]  
> Boa aula!

O modelo de antes, `aula_online_link` (com dia, horário e os botões Recebi e Não
consigo entrar), saiu de uso: texto aprovado não se edita, então o novo nasceu com
outro nome. Se o antigo já estava aprovado, ele continua na Meta, mas não aparece mais
na conversa nem na lista das Configurações (`FORA_DE_USO` em `dominio/modelos.ts`).
Apagar o antigo no Gerenciador do WhatsApp da Meta é opcional.

**Material da semana (PDF)** (`material_semana`, Utilidade, com PDF)  
Sai só pelo Disparos (docs/disparos.md), com o PDF da semana em cima do texto, e não
aparece na escolha da conversa. Para aprovar modelo com documento a Meta pede um
arquivo de exemplo: o sistema gera um PDF de uma página e sobe pela Meta antes de pedir.

> [PDF]  
> Oi, [primeiro nome]! Segue em anexo o material de [conversation] desta semana. Bons
> estudos, e qualquer dúvida é só responder por aqui.

### Provas

**Prova marcada** (`prova_agendada`, Utilidade)  
A prova de fim de módulo ficou marcada.

> Oi, [primeiro nome]! A sua prova de fim de módulo está marcada para [dia], às [horário]. Revise as últimas lições e, se tiver alguma dúvida, é só responder por aqui. Boa prova!
>
> Botões: Confirmo · Preciso remarcar

**Prova pendente** (`prova_pendente`, Utilidade)  
O aluno terminou o módulo e ainda não fez a prova.

> Oi, [primeiro nome]! A sua prova de fim de módulo do [nível] ainda está pendente. Responda aqui para combinarmos o melhor dia para fazer.
>
> Botões: Quero marcar

**Resultado da prova** (`prova_resultado`, Utilidade)  
A prova foi corrigida.

> Oi, [primeiro nome]! O resultado da sua prova do [módulo] saiu: a sua nota foi [nota]. Se quiser conversar sobre a correção, é só responder por aqui.
>
> Botões: Ver a correção

**Passou de nível** (`prova_aprovacao`, Utilidade)  
O aluno passou na prova e sobe de nível.

> Parabéns, [primeiro nome]! Você passou na prova do [nível de agora] e segue agora para o [próximo nível]. Estamos muito felizes com a sua evolução!

### Financeiro

**Lembrete de vencimento** (`financeiro_vencimento`, Utilidade)  
Alguns dias antes de a parcela vencer.

> Oi, [primeiro nome]! Passando para lembrar que a parcela de [valor] vence em [vencimento]. Se precisar da segunda via, é só tocar no botão abaixo.
>
> Botões: Quero a 2ª via · Já paguei

**Parcela em aberto** (`financeiro_em_aberto`, Utilidade)  
A parcela venceu e não consta o pagamento.

> Oi, [primeiro nome]! Consta em aberto a parcela de [valor], que venceu em [vencimento]. Se já pagou, pode desconsiderar esta mensagem. Se precisar de ajuda, o nosso financeiro está por aqui.
>
> Botões: Quero a 2ª via · Já paguei · Falar com o financeiro

**Pagamento recebido** (`financeiro_pagamento_recebido`, Utilidade)  
O pagamento caiu.

> Oi, [primeiro nome]! Recebemos o pagamento de [valor], referente a [referente a]. Muito obrigado pela confiança e bons estudos!

**Assunto do financeiro** (`financeiro_conversar`, Utilidade)  
O financeiro precisa falar com o aluno sobre um assunto dele.

> Oi, [primeiro nome]! Aqui é do financeiro da Nexus English Center Chapecó. Precisamos falar com você sobre [assunto]. Pode responder por aqui quando tiver um minutinho?
>
> Botões: Pode falar

### Contrato

**Boas-vindas** (`matricula_boas_vindas`, Utilidade)  
Logo depois da matrícula.

> Oi, [primeiro nome]! Boas-vindas à Nexus English Center Chapecó! A sua matrícula no [nível] está confirmada e a primeira aula é em [dia da primeira aula]. Salve este número: é por aqui que você fala com a escola.

**Fim do contrato** (`contrato_terminando`, Utilidade)  
O contrato está perto do fim.

> Oi, [primeiro nome]! O seu contrato com a Nexus termina em [data do fim]. Se quiser saber como continuar os estudos no próximo nível, é só responder por aqui.
>
> Botões: Quero saber · Agora não

### Kids

**Lembrete da agenda (Kids)** (`lembrete_aula_kids`, Utilidade)  
Sai sozinho para o responsável na véspera da aula Kids marcada na agenda.

> Oi, [nome do responsável]! Passando para lembrar da aula de [nome do aluno] amanhã, [dia], às [horário]. Podemos contar com a presença? Toque em um dos botões abaixo.
>
> Botões: Confirmar · Remarcar

**Kids: confirmação de aula** (`kids_confirmacao_aula`, Utilidade)  
Para o responsável, um dia antes da aula.

> Oi, [nome do responsável]! Passando para confirmar a aula de [nome do aluno] em [dia e horário]. Podemos contar com a presença?
>
> Botões: Confirmo · Preciso remarcar

**Kids: falta na aula** (`kids_falta`, Utilidade)  
Para o responsável, quando o aluno faltou.

> Oi, [nome do responsável]! Sentimos falta de [nome do aluno] na aula de [dia]. Está tudo bem? Responda aqui para combinarmos uma reposição.
>
> Botões: Quero repor · Vejo depois

**Kids: resultado da prova** (`kids_resultado_prova`, Utilidade)  
Para o responsável, com a nota da prova.

> Oi, [nome do responsável]! O resultado da prova de [nome do aluno] saiu: a nota foi [nota]. Se quiser conversar sobre o desempenho, é só responder por aqui.
>
> Botões: Quero conversar

**Kids: recado da coordenação** (`kids_recado_coordenacao`, Utilidade)  
A Coordenação Kids quer falar com o responsável.

> Oi, [nome do responsável]! Aqui é da Coordenação Kids da Nexus. Queremos conversar com você sobre [assunto]. Pode responder por aqui quando tiver um minutinho?
>
> Botões: Pode falar

### Professores

Para a recepção falar com o professor quando a janela de 24 horas com ele está fechada
(03/12/2026). Saem da conversa do professor, como qualquer outro modelo; o primeiro
nome vem do contato.

**Professor: aula cancelada** (`professor_aula_cancelada`, Utilidade)  
Avisar o professor que uma aula dele foi cancelada.

> Oi, teacher [primeiro nome]! A aula de [dia], às [horário], com [aluno ou turma], foi cancelada. Esse horário ficou livre na sua agenda.
>
> Botões: Ciente · Preciso falar

**Professor: aula reagendada** (`professor_aula_reagendada`, Utilidade)  
Avisar o professor que uma aula dele mudou de dia ou de horário.

> Oi, teacher [primeiro nome]! A aula com [aluno ou turma] que estava marcada para [dia e horário de antes] foi reagendada para [dia e horário novo]. Pode conferir se ficou tudo certo na sua agenda?
>
> Botões: Tudo certo · Não consigo

**Professor: aula nova** (`professor_aula_nova`, Utilidade)  
Avisar o professor que entrou uma aula nova na agenda dele.

> Oi, teacher [primeiro nome]! Entrou uma aula nova na sua agenda: [dia], às [horário], com [aluno ou turma]. Pode confirmar se está tudo certo?
>
> Botões: Confirmo · Não consigo

**Professor: mudanças na agenda** (`professor_mudanca_agenda`, Utilidade)  
Chamar o professor para conversar sobre mudanças na agenda dele.

> Oi, teacher [primeiro nome]! Aqui é da recepção da Nexus. Preciso falar com você sobre umas mudanças na sua agenda. Quando puder, responda por aqui, por favor.
>
> Botões: Pode falar · Falo mais tarde

**Professor: pedir o link do Zoom** (`professor_pede_link`, Utilidade)  
Pedir ao professor o link do Zoom de uma aula online, para repassar ao aluno.

> Oi, teacher [primeiro nome]! Pode me mandar o link do Zoom da aula de [dia], às [horário], com [aluno ou turma]? Assim a gente já repassa para o aluno.

**Professor: recado** (`professor_recado`, Utilidade)  
Qualquer outro assunto com o professor, com a janela de 24 horas fechada.

> Oi, teacher [primeiro nome]! Aqui é da recepção da Nexus. Preciso falar com você sobre [assunto]. Quando puder, responda por aqui, por favor.
>
> Botões: Pode falar

### Contato

**Chamar para conversar** (`chamada_aluno`, Utilidade)  
Para abrir a conversa com quem não escreve há mais de 24 horas.

> Oi, [primeiro nome]! Aqui é da Nexus English Center Chapecó. A nossa equipe precisa falar com você. Pode responder esta mensagem quando tiver um minutinho?
>
> Botões: Pode falar

**Assunto urgente** (`assunto_urgente`, Utilidade)  
Quando a escola precisa de resposta logo.

> Oi, [primeiro nome]! Aqui é da Nexus English Center Chapecó. Precisamos falar com você com urgência sobre [assunto]. Por favor, responda esta mensagem assim que puder.
>
> Botões: Pode falar agora · Mais tarde

**Retomar o atendimento** (`retomada_atendimento`, Utilidade)  
A conversa ficou pela metade e a janela fechou.

> Oi, [primeiro nome]! A nossa conversa sobre [assunto] ficou pela metade e queremos te ajudar a resolver. Pode responder por aqui quando puder?
>
> Botões: Vamos continuar

**Retomar contato** (`retomada_contato`, Marketing)  
Ex-aluno ou interessado que sumiu. Quem conversa depois é o vendedor.

> Oi, [primeiro nome]! Aqui é da Nexus English Center Chapecó. Faz um tempo que a gente não conversa e queremos saber como está o seu inglês. Temos turmas e horários novos. Quer conhecer?
>
> Botões: Quero conhecer · Agora não

**Feliz aniversário** (`feliz_aniversario`, Marketing)  
No aniversário do aluno.

> Feliz aniversário, [primeiro nome]! Toda a equipe da Nexus English Center Chapecó deseja um ano incrível para você. Happy birthday! 🎉

### Pacote de 08/12/2026: renovação, trancamento, reposição, aulas particulares, contato

Utilidade só informa o que o aluno já tem (contrato, aula, trancamento); convite e
condição são Marketing, senão a Meta reclassifica sozinha. A condição de renovação vai
sempre escrita pela equipe no campo, do jeito que foi combinada, nunca no texto fixo.

#### Contrato

**Renovação: conversa de fim de contrato** (`renovacao_conversa`, Utilidade)  
Uns 30 dias antes do fim do contrato, para marcar uma conversa sobre como foi o curso e como funciona a continuação.

> Oi, [primeiro nome]! O seu contrato com a Nexus English Center Chapecó termina em [data do fim]. Queremos marcar uma conversa rápida com você para falar sobre como foi o curso até aqui e explicar como funciona a continuação. Qual o melhor horário para você?
>
> Botões: Quero conversar · Me chame depois · Não vou continuar

**Renovação: últimos dias** (`renovacao_ultimos_dias`, Utilidade)  
Faltando poucos dias para o fim do contrato, para o aluno não perder o horário.

> Oi, [primeiro nome]! Faltam [quantos dias faltam] dias para o fim do seu contrato com a Nexus. Para seguir com as aulas no mesmo horário a partir de [a partir de], a renovação precisa ser feita antes disso. Quer que a gente te explique como funciona?
>
> Botões: Quero renovar · Tenho dúvidas · Não vou continuar

**Renovação: próximo nível** (`renovacao_proximo_nivel`, Marketing)  
Quem está terminando o nível: comemora o que aprendeu e convida para o próximo.

> Parabéns, [primeiro nome]! Você está concluindo o [nível que termina] na Nexus English Center Chapecó, e a sua evolução no inglês aparece em cada aula. O próximo passo é o [próximo nível]. Quer saber como garantir a sua vaga e o seu horário?
>
> Botões: Quero continuar · Tenho dúvidas · Agora não

**Renovação: condição até uma data** (`renovacao_condicao`, Marketing)  
Para apresentar a condição de renovação que a escola tiver no momento. Escreva a condição no campo, do jeito que foi combinada.

> Oi, [primeiro nome]! Para quem renova o contrato com a Nexus até [renovando até], temos esta condição: [condição]. Assim você continua evoluindo no inglês sem pausa. Quer que a gente te explique os detalhes?
>
> Botões: Quero saber · Agora não

**Contrato encerrado: convite para voltar** (`renovacao_encerrado`, Marketing)  
Quem terminou o contrato e não renovou. Quem conversa depois é o vendedor.

> Oi, [primeiro nome]! O seu contrato com a Nexus English Center Chapecó terminou em [data do fim], e a gente sente a sua falta por aqui. Se quiser voltar a estudar, você segue do nível em que parou, no horário que for melhor para você. Vamos conversar?
>
> Botões: Quero voltar · Agora não

**Trancamento: pedido recebido** (`trancamento_pedido`, Utilidade)  
O aluno pediu para trancar e falta combinar o período e os detalhes.

> Oi, [primeiro nome]! Recebemos o seu pedido de trancamento do curso. Para concluir, precisamos combinar com você o período e alguns detalhes do contrato. Pode responder por aqui quando tiver um minutinho?
>
> Botões: Pode falar

**Trancamento confirmado** (`trancamento_confirmado`, Utilidade)  
O trancamento ficou registrado.

> Oi, [primeiro nome]! O trancamento do seu curso está registrado de [início] até [fim]. Nesse período as suas aulas ficam pausadas. Antes da volta, a gente te chama para marcar os horários.
>
> Botões: Entendi

**Trancamento: hora de voltar** (`trancamento_volta`, Utilidade)  
O trancamento está terminando e é hora de marcar a volta.

> Oi, [primeiro nome]! O trancamento do seu curso termina em [fim do trancamento]. Vamos combinar os seus horários para a volta às aulas?
>
> Botões: Quero marcar · Preciso de mais tempo

#### Kids

**Kids: fim do contrato** (`kids_renovacao`, Utilidade)  
Para o responsável, uns 30 dias antes do fim do contrato do aluno Kids.

> Oi, [nome do responsável]! O contrato de [nome do aluno] com a Nexus termina em [data do fim]. Queremos conversar com você sobre a evolução no inglês e explicar como funciona a continuação. Qual o melhor horário para falarmos?
>
> Botões: Quero conversar · Me chame depois

#### Aulas

**Reposição pendente** (`reposicao_pendente`, Utilidade)  
O aluno tem reposição para fazer e ainda não marcou.

> Oi, [primeiro nome]! Você ainda tem a reposição da aula de [dia da aula perdida] para fazer. Temos horários livres nesta semana. Quer escolher o seu?
>
> Botões: Quero repor · Vejo depois

**Reposição: prazo** (`reposicao_prazo`, Utilidade)  
A reposição tem data limite.

> Oi, [primeiro nome]! A reposição da aula de [dia da aula perdida] precisa ser feita até [prazo]. Responda por aqui com o melhor dia e horário para você que a gente encaixa na grade.
>
> Botões: Quero marcar

**Reposição: horários livres** (`reposicao_horarios`, Utilidade)  
Para mandar as opções de horário da reposição.

> Oi, [primeiro nome]! Estes são os horários livres para a sua reposição: [horários]. Qual fica melhor para você?
>
> Botões: Nenhum serve

**Aula particular marcada** (`aula_particular_marcada`, Utilidade)  
A aula particular ficou marcada.

> Oi, [primeiro nome]! A sua aula particular está marcada para [dia], às [horário], com [professor]. Se precisar mudar, é só responder por aqui.
>
> Botões: Confirmo · Preciso remarcar

**Aulas particulares: convite** (`aulas_particulares_convite`, Marketing)  
Para apresentar as aulas particulares a aluno ou interessado.

> Oi, [primeiro nome]! Sabia que a Nexus English Center Chapecó também tem aulas particulares? É uma aula só sua, no seu ritmo, com foco no que você precisa: conversação, viagem, trabalho ou entrevista. Quer saber os horários e os valores?
>
> Botões: Quero saber · Agora não

**Aulas particulares: reforço** (`aulas_particulares_reforco`, Marketing)  
Quem tem um objetivo com data (viagem, entrevista, prova) e pode querer reforço.

> Oi, [primeiro nome]! Que tal reforçar o seu inglês para [objetivo]? Com aulas particulares na Nexus, você treina o que mais precisa com um professor só para você. Posso te mandar os horários disponíveis?
>
> Botões: Quero os horários · Agora não

**Recesso da escola** (`recesso_escola`, Utilidade)  
Aviso de recesso (fim de ano, feriado prolongado) para quem estuda na escola.

> Oi, [primeiro nome]! A Nexus English Center Chapecó fica em recesso de [início do recesso] a [fim do recesso], e as aulas voltam em [volta das aulas]. Se precisar de algo nesse período, é só deixar a mensagem por aqui que a gente responde na volta.
>
> Botões: Entendi

**Volta às aulas** (`volta_as_aulas`, Utilidade)  
Depois do recesso, para marcar o horário da primeira semana.

> Oi, [primeiro nome]! As aulas na Nexus English Center Chapecó voltam em [data da volta]. Vamos marcar o seu horário da primeira semana?
>
> Botões: Quero marcar · Já marquei

#### Contato

**Contato da equipe sobre um assunto** (`contato_equipe_assunto`, Utilidade)  
Para alguém da equipe chamar pelo próprio nome sobre um assunto que o contato já tem com a escola.

> Oi, [primeiro nome]! Aqui é [seu nome], da equipe da Nexus English Center Chapecó. Estou entrando em contato sobre [assunto]. Quando puder, responda por aqui que eu te explico tudo.
>
> Botões: Pode falar · Mais tarde

**Retomar interesse** (`retorno_interesse`, Marketing)  
Quem perguntou sobre o curso e parou de responder. Quem conversa depois é o vendedor.

> Oi, [primeiro nome]! Aqui é da Nexus English Center Chapecó. Há um tempo você falou com a gente sobre [assunto]. Ainda tem interesse? A gente tira as suas dúvidas por aqui, sem compromisso.
>
> Botões: Tenho interesse · Agora não

**Primeiro contato** (`primeiro_contato`, Marketing)  
Quem deixou o contato (indicação, evento, site) e ainda não falou com a escola. Quem conversa depois é o vendedor.

> Oi, [primeiro nome]! Aqui é da Nexus English Center Chapecó, escola de inglês com aulas presenciais e online para adultos e crianças. Recebemos o seu contato e queremos te ajudar a escolher o melhor caminho para o seu inglês. Podemos conversar?
>
> Botões: Quero conhecer · É para uma criança · Agora não

**Indique um amigo** (`indicacao_amigo`, Marketing)  
Para aluno ativo indicar alguém que quer aprender inglês.

> Oi, [primeiro nome]! Que bom ter você estudando na Nexus English Center Chapecó. Tem alguém que também quer aprender inglês? Responda esta mensagem com o nome e o telefone de quem você quer indicar que a gente faz o convite.
>
> Botões: Quero indicar · Agora não


### Equipe

**Aviso à coordenação** (`aviso_demanda_coordenacao`, Utilidade)  
Sai sozinho para o Natan, a Karina ou o Financeiro quando a conversa passa para o setor deles (no Financeiro, o [setor] vai como "equipe do Financeiro").

> Oi, [nome de quem recebe]! Chegou uma conversa para a [setor] no sistema da Nexus: [contato]. Responda pelo sistema.
>
> Botões: Abrir conversa (link)

