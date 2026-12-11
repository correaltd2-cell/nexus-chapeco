# Atendimento automático

> **Desde 03/12/2026 a IA está em modo leitura** (`IA_SO_LEITURA` em
> `src/lib/dominio/automatico.ts`). Ela não escreve para o contato: com a chave ligada,
> a saudação, os botões e os avisos saem com os textos de reserva desta tela, e o
> financeiro funciona só pela lista de dúvidas e "Falar com uma pessoa". "Minhas aulas"
> vai para a Recepção, porque a agenda saiu do sistema. O que a IA faz agora é ler:
>
> - O relógio `/api/cron/leitura` (de 5 em 5 minutos, até 12 conversas por rodada,
>   últimos 30 dias) pega cada conversa parada há 20 minutos, ou encerrada, que mudou
>   desde a última leitura, e grava em `conversas.analise`: assunto, situação
>   (resolvida, pendente, sem resposta da equipe), o que ficou faltando, nota de 1 a 5
>   do atendimento da equipe, uma frase de avaliação e como o contato saiu.
> - O assunto vira etiqueta na conversa (só acrescenta; a etiqueta posta à mão fica).
> - Conversa em que só a escola falou não vai para a IA e fica fora das contas.
> - Sem `ANTHROPIC_API_KEY` não faz nada. Falha vai para a Saúde do sistema.
> - Regras e prova: `src/lib/dominio/leitura.ts`, `node --experimental-strip-types testes/leitura.ts`.
>
> O resultado aparece no **Painel** (só gestão): tempo de resposta contado só no horário
> de atendimento, com a meta de 15 minutos, por pessoa e por setor; quem espera agora;
> mensagens por hora; principais situações; problemas sem resolver; nota e piores
> atendimentos (`src/lib/dominio/painel.ts`, prova em `testes/painel.ts`; o servidor
> soma em `/api/painel`). Para a IA voltar a escrever, basta `IA_SO_LEITURA = false`.

O que acontece quando alguém escreve para o número da escola, decidido com a Nadi em
18/11/2026. Tudo é editável em **Configurações, Atendimento automático**, e **nasce
desligado**: até alguém ligar a chave, o sistema funciona como antes.

## O fluxo

```
contato escreve, sem atendimento aberto
│
├─ a mensagem já diz o assunto (boleto, reposição, cancelamento...)
│    └─ vai direto para o lugar certo, sem perguntar de novo
│
└─ não diz
     └─ saudação escrita pela IA, com 3 botões
          ├─ Minhas aulas ......... a próxima aula, lida da agenda
          │                           ├─ Confirmar presença → aula confirmada, atendimento encerrado
          │                           ├─ Remarcar → pendência no quadro e conversa na Recepção
          │                           └─ Falar com a recepção, ou sem aula marcada → Recepção
          ├─ Financeiro/contrato .. a lista das dúvidas, sempre, e o assistente atende
          │                           ├─ dúvida com resposta escrita → a resposta e "algo mais?"
          │                           ├─ 2ª via, cancelar, trancar, renovação (marcadas "passar") → a resposta e Financeiro
          │                           ├─ escreveu → a IA responde, ou pergunta o que falta (até 2 vezes)
          │                           └─ precisa de gente ou pediu pessoa → Financeiro, com resumo
          └─ Outro assunto ........ Recepção
```

- **A 2ª via e o cancelamento passam para gente** (03/12/2026). Antes, a resposta
  prometia chamar alguém e logo perguntava "posso te ajudar em mais alguma coisa?"; quem
  tocava em "Era só isso" encerrava a conversa sem ninguém do Financeiro ver. Agora cada
  pergunta do financeiro pode ser marcada em Configurações, Assistente, "Depois da
  resposta, passar para uma pessoa": a resposta sai e a conversa vai direto para o
  Financeiro, com o recado "Escolheu ... na lista do financeiro". A 2ª via e o
  cancelamento nascem marcados (texto padrão antigo salvo sem mexer vira o novo, que
  passa). Fora do horário, sai também o aviso de quando a equipe volta.
- **As respostas do financeiro saem do contrato do aluno** (03/12/2026, pedido do
  cliente com o contrato padrão de maior de idade). Trancar: até 60 dias, aviso de 7
  dias, 30% da mensalidade no período e o tempo somado no fim (cláusula 8). Cancelar: 30
  dias de aviso com os pagamentos em dia, parcela do mês devida, multa de 10% sobre o
  saldo em aberto dentro da fidelidade de 12 meses (ou do período do contrato, se for
  menor) e sem multa depois, sem devolução, com crédito que pode passar para outra pessoa
  se combinado (cláusulas 6 e 10). Renovação: o contrato não fala de renovação, então a
  resposta diz só que recessos e trancamento somam no fim (cláusulas 8 e 9) e passa para
  gente. A 2ª via passa para o Financeiro, e **Multa por atraso fica sem resposta**: o
  contrato não fala de atraso nem de boleto, e pergunta sem resposta vai direto para o
  Financeiro. Todas as que respondem também passam para gente. Aluno com contrato antigo
  pode ter outras condições: os textos se mudam em Configurações, Assistente. Texto
  padrão antigo salvo sem mexer vira o novo (`FAQ_ANTIGAS` em `dominio/automatico.ts`);
  texto que alguém escreveu fica como está.
- **Quem recebe o aviso do setor fica sabendo também quando quem passa é o assistente**
  (03/12/2026). Antes, só a passagem feita por gente mandava o modelo
  `aviso_demanda_coordenacao` no WhatsApp de quem recebe (o Jaziel, no Financeiro); a do
  assistente só tocava o push do sistema. As duas usam agora `avisaOSetor`
  (`whatsapp/automatico.ts`), com o recado na conversa dizendo se o aviso saiu.
- **Minhas aulas** (21/11/2026) mostra dia, hora, professor e aula da próxima aula, e a
  seguinte, com o texto fixo: dia e hora vêm do banco, nunca da IA. O aluno é achado
  pela conversa ligada ou pelo telefone (dele ou do responsável, com ou sem o 9). Os
  botões são os mesmos do lembrete da véspera (docs/agenda.md). Em Configurações, o
  destino do botão pode voltar a ser "vai para a Recepção".
- **Passar a conversa avisa o contato** (21/11/2026): quando alguém da equipe passa a
  conversa para outro setor, sai uma mensagem curta: "Guilherme, tua conversa foi
  encaminhada para o Financeiro. Logo alguém te responde por aqui." Fora do horário,
  ela diz também quando a equipe volta. Só com a janela de 24 horas aberta. O texto se
  muda e o aviso se desliga em Configurações, Atendimento. (Foi testada uma figurinha
  no lugar do texto; o cliente preferiu a mensagem, mais profissional.)
- **O financeiro atende, filtra, qualifica e só então passa** (26/11/2026, pedido do
  cliente: "quando entra no fluxo financeiro e pede os botões, tem que botar e atender").
  Tocou em Financeiro/contrato: vai sempre a lista com as dúvidas e "Falar com uma
  pessoa", com ou sem IA. Tocou numa dúvida com resposta escrita: a resposta, com Era só
  isso, valeu, Outra dúvida (volta à lista do financeiro) e Falar com uma pessoa. Escreveu
  a dúvida: com a IA ligada, o assistente responde o que está nas perguntas e respostas;
  quando precisa de alguém do time, primeiro pergunta o que falta para resolver de
  primeira (de qual aluno, qual parcela ou mês, o que aconteceu), no máximo 2 vezes, e só
  então passa para o Financeiro com o resumo no recado. Dúvida da lista sem resposta
  escrita também passa pela IA antes. Sem IA, o que a pessoa escrever depois da lista vai
  para gente. As decisões são puras (`vezDoAssistente`, `depoisDaIa` e
  `entradaDoFinanceiro` em `dominio/automatico.ts`) e provadas em `testes/automatico.ts`.
- **A Coordenação nunca é botão.** Ela só recebe conversa quando alguém do time passa
  pelo painel do contato. Quem escolheu receber o aviso daquele setor (Configurações, Equipe, Aviso no
  WhatsApp, em qualquer papel) recebe o aviso no celular pessoal: Natan, Coordenação;
  Karina, Coordenação Kids; Jaziel, Financeiro; Nadi, Suporte.
- **Relógio do follow-up**: só corre quando a escola falou por último. Se quem espera é o
  aluno, nada se encerra: o tempo de aguardo fica vermelho para o time. Desde 08/12/2026
  (pedido do cliente: "na recepção... faz só o follow-up ali em 30 minutos e deixa aberto,
  porque daí dá continuidade na conversa"), depende de com quem a conversa está:
  - **Na Recepção, com alguém da equipe atendendo:** aos 30 minutos sem resposta sai um
    lembrete leve, citando o assunto ("Conseguiu ver a mensagem sobre o boleto? Fico no
    aguardo por aqui"), e a conversa **fica aberta**, sem encerramento automático. Os 30
    minutos contam só no horário de atendimento: quem respondeu às 21h20 leva o lembrete
    às 8h20 do dia seguinte, nunca de noite. Depois do lembrete, nada mais sai até alguém
    falar de novo.
  - **Nos outros setores** (Financeiro, Coordenação, Coordenação Kids, Suporte): aos 30
    minutos o lembrete já avisa que vai encerrar ("Se não tiver retorno em 30 minutos, vou
    encerrar o atendimento por aqui, tá?"), e com 1 hora sem resposta encerra com educação,
    dizendo do que se tratava.
  - **Com o robô** (menu sem toque, assistente do financeiro): como nos outros setores, 30
    minutos e 1 hora; no menu, os botões vão de novo no lembrete.
  Os dois tempos e os textos mudam em Configurações, Atendimento automático, Tempos e
  follow-ups (`followupMin`, `encerraMin`, `fu1Reserva`, `fuSetorReserva`; os campos
  antigos `fu1Min` e `encMin`, de 15 e 30 minutos, não valem mais). Regra em
  `ficaAberta`, `acaoDoRelogio` e `textoDoFollowup` (`dominio/automatico.ts`).
- **Assunto resolvido** (21/11/2026): sai "posso te ajudar em mais alguma coisa?" com os
  botões **Não, era só isso** e **Sim, outra coisa**. Não encerra na hora, com uma frase
  rápida; Sim volta para o menu; outro assunto escrito segue para o lugar certo; sem
  resposta, encerra no tempo do 1º follow-up (30 minutos), sem follow-up, também na Recepção, porque ali o assunto já se resolveu. Vale quando o contato agradece (a IA
  lê a conversa 2 minutos depois, se ninguém do time respondeu antes), quando a dúvida do
  financeiro é respondida (botões Era só isso, valeu, Outra dúvida e Falar com uma pessoa)
  e quando ele confirma a aula pelo Minhas aulas.
- **Setor que não respondeu** em 2 horas de atendimento devolve a conversa para a
  Recepção, com recado. Fora do horário não conta: passar para o Financeiro às 21h não
  devolve às 23h.
- **Encerrar na mão**: o botão "Encerrar atendimento" no topo da conversa (dois toques).
  Sai um aviso claro de que o atendimento fechou, dizendo do que se tratou ("vou encerrar
  por aqui o atendimento sobre o boleto") e que é só chamar de novo.
- **Atendimento encerrado** recomeça pela Recepção, com o fluxo do começo.
- **Conversa parada** (ninguém encerrou) e o contato volta a escrever 12 horas depois:
  recomeça pelo menu, com recado para o time. Não quando ele está esperando resposta da
  gente, não no meio do menu, do assistente ou das aulas, e não quando a última fala foi
  um modelo da equipe (desde 11/12/2026): quem responde no dia seguinte ao "Chamar para
  conversar" está falando com quem chamou. As horas se mudam em Configurações (0 desliga).
- **A IA escreve no jeito de falar da escola**, lendo a conversa. Se ela estiver fora do
  ar, sai o texto de reserva das Configurações. Ela nunca inventa horário, valor ou
  regra, nunca vende e nunca fecha matrícula.
- **Mensagem antiga** que vem do celular na coexistência nunca dispara nada.

## Horário de atendimento (21/11/2026)

Segunda a sexta, das 8h às 12h e das 13h30 às 21h30; sábado, das 9h às 12h; domingo
fechado. Vem assim e se muda em **Configurações, Atendimento automático, Horário de
atendimento** (um campo por dia: `08:00-12:00, 13:30-21:30`; vazio é fechado). Conta no
fuso de Chapecó, mesmo com o servidor em UTC.

Fora do horário **os botões funcionam igual** (Minhas aulas confirma presença de
madrugada, o assistente do financeiro responde o que está escrito), e a IA muda o que
diz:

- **Saudação**: avisa que a equipe está fora, diz quando volta ("amanhã às 8h", "hoje às
  13h30", "segunda às 8h") e pede para a pessoa escolher a opção e já explicar o que
  precisa, para agilizar.
- **Indo para a fila** (Outro assunto, Falar com a recepção, o assistente passando para
  gente): "anotado, já me conta o que precisa, que amanhã às 8h a equipe te responde".
- **Conversa que já está com a equipe**: quem escreve fora do horário recebe um aviso de
  quando a equipe volta, uma vez por fechamento, e só se ninguém da equipe falou com ele
  depois que fechou (quem fica até mais tarde respondendo não leva aviso por cima).
- **Remarcar** pelo botão da aula, de noite: "a recepção está fora do horário agora e
  amanhã às 8h te chama por aqui".
- **Sem repetir**: se a saudação já avisou que a equipe está fora, o resto do
  atendimento não repete o aviso nem o horário; o aviso de fila só confirma ("Combinado,
  Guilherme! Pode escrever aqui o que tu precisa sobre as aulas.").
- **Minhas aulas sem aula marcada** (contato que não é aluno, ou aluno sem aula na
  agenda): "não encontrei aula marcada na agenda para este número. Me conta aqui o que
  tu precisa sobre as aulas, que a equipe te responde segunda às 8h". Texto fixo, porque é
  dado do banco.
- Sem a IA, saem os textos de reserva de fora do horário, com `{volta}` trocado pela
  hora da volta.

Na área de teste, "Como se fosse fora do horário" mostra o que a IA escreveria hoje às
22h30. As regras são puras em `src/lib/dominio/horario.ts`, provadas em
`node --experimental-strip-types testes/horario.ts`.

## Se a IA parar

Sem saldo na conta da Anthropic (foi o que aconteceu em 21/11/2026) ou com a chave
recusada, o atendimento não para: sai o texto de reserva de cada momento. Os textos de
reserva usam `{primeiro_nome}`, `{volta}` (quando a equipe volta) e `{sobre}` (o assunto
que o contato escreveu por último, como " sobre o boleto"), para não sair frase sem
contexto. A gestão vê a faixa vermelha "A IA parou" no topo das telas. Para voltar: pôr
crédito em console.anthropic.com, em Plans & Billing.

Ligar a chave grava a configuração inteira com os textos daquele dia. Texto que ainda é
exatamente um padrão antigo segue o padrão novo sozinho; texto que a escola escreveu fica.

## Se os botões não aparecem

1. **A chave está ligada?** Configurações, Atendimento automático, Ligado.
2. **A conversa de teste está aberta com a equipe?** O menu só aparece em conversa
   nova, encerrada, ou parada há mais de 12 horas. Encerre a conversa no topo dela e
   mande um "oi" de novo.
3. **Índice do banco faltando** não para mais o atendimento: a leitura usa uma reserva
   sem índice (`src/lib/firebase/indice.ts`) e avisa nos registros da Vercel com
   `[indice]`. Mesmo assim, rode `firebase deploy --only firestore:indexes` para ficar
   rápido. Em 21/11/2026 foi um índice faltando que calou o menu.

## Para ligar, na ordem

1. **Firebase e WhatsApp funcionando.** Hoje o site ainda está na demonstração. Siga
   `docs/comecar.md` e `docs/whatsapp-coexistencia.md` antes.
2. **Variáveis na Vercel** (Settings, Environment Variables, Production):
   - `ANTHROPIC_API_KEY`: a chave da API do Claude, criada em console.anthropic.com, em
     API Keys. Só o servidor lê. Sem ela tudo funciona, com os textos de reserva.
   - `CRON_SECRET`: uma senha longa qualquer. A Vercel manda ela no cron; sem ela o
     relógio do follow-up e as mensagens programadas não rodam.
3. **Plano da Vercel.** O relógio roda de minuto em minuto (`vercel.json`). Isso precisa
   do plano Pro: no Hobby a Vercel recusa cron mais frequente que um por dia.
4. **Índices do Firestore.** `firebase deploy --only firestore:indexes`. Entraram dois
   que o código já usava: mensagens programadas (estado, quando) e tarefas da triagem
   (listaId, arquivado, ordem).
5. **Celular da recepção.** No WhatsApp Business, em Ferramentas comerciais, desligar a
   Mensagem de saudação e a Mensagem de ausência. Senão o aluno recebe duas saudações.
6. **Modelo do aviso a quem recebe a conversa.** O sistema cria sozinho na Meta o
   `aviso_demanda_coordenacao`, junto com os outros modelos da escola
   (`docs/modelos-de-mensagem.md`). Espere ele aparecer como aprovado em Configurações,
   Modelos de mensagem. Depois, em Configurações, Equipe, toque em "Aviso no WhatsApp"
   no Natan, na Karina e em quem é do Financeiro (desde 26/11/2026), preencha o celular e
   marque o aviso. Por último, marque "Mandar o aviso no celular pessoal" no atendimento
   automático. Vale quando a conversa passa para a Coordenação, a Coordenação Kids ou o
   Financeiro; no Financeiro o texto diz "para a equipe do Financeiro".
7. **Escrever o conteúdo.** Em Configurações, o jeito de falar da Nexus (com mensagens
   reais da recepção) e as perguntas e respostas do financeiro e do contrato. As de
   trancamento e multa vêm vazias de propósito: o sistema não inventa regra da escola.
8. **Testar.** Na área "Testar a IA", escolha conversas de verdade e gere o follow-up, o
   encerramento e a saudação, e converse com o assistente como se fosse aluno. Nada é
   enviado. Ajuste o tom até ficar com a cara da escola.
9. **Ligar a chave.** Para desligar, é só desmarcar: vale na hora, sem deploy.

## Custos

- Saudação, assistente, follow-up e despedida saem dentro da janela de 24 horas, como
  resposta a quem escreveu.
- O aviso ao coordenador é modelo aprovado enviado a um número que não escreveu para a
  escola: a Meta cobra por envio.
- Cada mensagem escrita pela IA é uma chamada à API do Claude (modelo Claude Opus 5.5,
  esforço baixo), cobrada por uso na conta da Anthropic.

## Onde mora o quê

| O quê | Arquivo |
|---|---|
| Regras (puras, testadas) | `src/lib/dominio/automatico.ts`, prova em `testes/automatico.ts` |
| Horário de atendimento | `src/lib/dominio/horario.ts`, prova em `testes/horario.ts` |
| Consulta com reserva quando falta índice | `src/lib/firebase/indice.ts` |
| Fluxo com banco, Meta e IA | `src/lib/whatsapp/automatico.ts` |
| IA | `src/lib/ia/claude.ts` |
| Relógio (cron de minuto em minuto) | `src/app/api/cron/atendimento/route.ts` |
| Encerrar e passar de setor | `src/app/api/conversas/encerrar`, `src/app/api/conversas/transferir` |
| Testar sem enviar | `src/app/api/automatico/testar/route.ts` |
| Tela | `src/componentes/config-automatico.tsx` |
| Configuração salva | Firestore, `config/automatico` |

## Chamar quem ainda não escreveu (Nova conversa, 08/12/2026)

Na lista de conversas, o botão **Nova** abre: celular com DDD (sem DDD vale o 49), nome
(opcional) e o setor, para quem atende mais de um. Depois vem a escolha do modelo
aprovado, igual à da conversa: sem o contato ter escrito, o WhatsApp só deixa mandar
modelo. A conversa nasce quando a Meta aceita o envio, já com a equipe (sem o menu do
atendimento automático), e abre na tela. Se o número já tem conversa, o modelo vai nela.
Quem cria e manda é o servidor, em `/api/conversas/nova`.

**Aluno conversando com outro setor (11/12/2026).** Se o número já tem conversa com um
setor que a pessoa não atende (por exemplo, a Recepção chamando um aluno que está com o
Suporte), o modelo sai do mesmo jeito e entra naquela conversa, que **continua com o
setor dela**: ninguém tira a conversa de quem está atendendo. A tela não abre a conversa
(quem mandou não a lê) e avisa: "Modelo enviado. A conversa continua com o Suporte, e a
resposta do aluno chega lá". Na conversa, o setor vê o modelo com o nome de quem mandou.
Serve para o link da aula online e qualquer outro modelo aprovado, a qualquer hora.
Mandar o modelo não mostra nada da conversa: ver e escrever livre nela continua sendo de
quem atende o setor.

**Quem chama de um setor específico traz a conversa (11/12/2026).** Pedido do cliente: "o
Natan mandou, só que a conversa foi parar na recepção. Quando é um setor específico que
envia, não dá pra ficar no setor?". A conversa de quem já falou com a escola quase sempre
está encerrada, e a encerrada fica na Recepção. Agora:

- Quem chama do **Financeiro, Coordenação, Coordenação Kids ou Suporte** traz a conversa
  para o seu setor, com o recado "Natan chamou pelo modelo e passou a conversa para a
  Coordenação". A tela abre a conversa e avisa "Modelo enviado. A conversa veio para a
  Coordenação, e a resposta do aluno chega aqui". Sem aviso no WhatsApp de ninguém e sem
  mensagem de "encaminhada" para o aluno: quem chamou já é quem atende.
- Quem chama da **Recepção** deixa a conversa onde está (o caso do link da aula online
  para quem está com o Suporte, logo acima).
- Quem atende mais de um setor escolhe na própria Nova conversa, e vale o escolhido.
- A resposta do aluno vai para quem chamou **mesmo no dia seguinte**: a última fala foi
  um modelo da equipe, então a conversa parada não recomeça pelo menu
  (`recomecaAtendimento`, campo `conversas.modeloEm`). Vale para todo modelo mandado pela
  equipe, também pelo botão de modelo da conversa. O material da semana dos Disparos não
  conta: ele não passa por aqui.

A regra é `setorDaChamada` em `src/lib/dominio/contato.ts`, provada em
`testes/contato.ts`.
