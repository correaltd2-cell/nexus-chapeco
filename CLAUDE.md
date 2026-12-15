# Nexus Chapecó — Sistema da escola

Sistema próprio da **Nexus English Center, unidade Chapecó**. Atendimento no WhatsApp
oficial, quadros de trabalho, provas, marcação de aulas e relatórios, num lugar só.

Este arquivo é o contexto permanente do projeto. Leia antes de qualquer tarefa.

---

## 1. O negócio em uma tela

A escola vende curso de inglês presencial e online, em níveis (Starter, A1, A2, B1, B2)
e em trilha Kids. O aluno marca aula semana a semana, faz prova ao fim de cada módulo
e renova o contrato quando o curso acaba.

```
Lead → WhatsApp → Recepção → matrícula → aluno ativo
                                              ↓
          marcação semanal de aula → aula → prova → nota → renovação
```

**Os três gargalos que este sistema existe para resolver:**

1. O atendimento está espalhado: o aluno chama o vendedor, o financeiro ou a recepção
   em números diferentes, e ninguém enxerga a conversa inteira.
2. A marcação de aula vive numa planilha que só uma pessoa opera, e quem não agendou
   só aparece quando a semana já passou.
3. A prova é mandada e corrigida à mão, sem histórico ligado ao aluno.

Tudo o que for construído aqui deve atacar um dos três, ou não entra.

## 2. Vocabulário (usar exatamente estes termos no código e na UI)

| Termo | Significado |
|---|---|
| **Aluno** | Quem estuda. Tem contrato, nível, lição atual e responsável quando é menor. |
| **Responsável** | Quem responde pelo aluno Kids. Fala pelo WhatsApp no lugar dele. |
| **Trilha** | Adultos (Starter, A1, A2, B1, B2) ou Kids (Kids 1, 2, 3). |
| **Lição** | Posição do aluno dentro do nível, de 1 a 20. |
| **Marcação** | O ato de o aluno escolher o horário da aula da semana. |
| **Grade** | A semana inteira de horários com os alunos marcados. É a planilha de hoje. |
| **Reposição** | Aula extra para quem faltou. |
| **Prova** | Avaliação de fim de módulo. Tem envio, correção e nota. |
| **Setor** | Para onde a conversa vai: Recepção, Financeiro, Coordenação, Coordenação Kids, Suporte. |
| **Coexistência** | O número roda no app do WhatsApp Business E na API oficial ao mesmo tempo. |

## 3. Regras de negócio que não podem ser quebradas

- **Toda conversa cai na Recepção.** A Recepção é o coração da escola e o atendimento
  padrão. Setor é roteamento, não hierarquia.
- **A IA nunca conduz venda nem fecha matrícula.** Ela faz triagem, resolve o
  financeiro repetitivo (2ª via, situação) e passa para gente. Quem vende é vendedor.
- **Natan cuida dos adultos, Karina do Kids, Nadi (da Recepção) do Suporte e Jaziel
  (administrador) do Financeiro.** Conversa transferida para um desses setores avisa a
  pessoa no WhatsApp dela com link para responder pelo portal. A equipe inteira está na
  decisão de 03/12/2026, "A equipe".
- **O aluno é a chave, não o telefone.** Um responsável pode falar por mais de um
  aluno, e um aluno pode trocar de telefone. Conversa aponta para aluno.
- **Nota de prova nunca é apagada.** Correção gera versão nova, com quem corrigiu e
  quando. O histórico do aluno é registro.
- **A grade da semana tem uma fonte só por vez.** Desde 21/11/2026 a fonte é a agenda do
  sistema (`agendamentos`); no dia da virada, o ELLO e a planilha deixam de ser usados
  para marcar aula. Não existe cópia paralela divergindo.
- **Todo valor monetário é inteiro em centavos.** Nunca `float`.
- **Mensagem para aluno fora da janela de 24 horas só sai por template aprovado.**

## 3.1 Decisões já tomadas (não reabrir sem motivo novo)

| Quando | Decisão |
|---|---|
| 17/11/2026 | ~~**O número é o da recepção que já existe, com coexistência.**~~ Substituída em 18/11, abaixo. A recepção segue atendendo pelo celular e o sistema enxerga tudo. Foi descartado número novo porque conta recém-criada não é elegível para coexistência, e porque número que entra direto na API nunca mais volta para o app. Detalhes e passo a passo em `docs/whatsapp-coexistencia.md`. |
| 17/11/2026 | ~~**As provas são construídas aqui dentro**, exclusivas da unidade Chapecó. Não dependem do Nexus Hub nem de sistema de terceiro.~~ Substituída em 24/11, abaixo: a prova mora no portal de alunos. |
| 17/11/2026 | ~~**A grade de aulas continua no Google Sheets** enquanto a planilha for a fonte.~~ Substituída em 21/11, abaixo. |
| 17/11/2026 | **Firebase e Vercel**, não Supabase. |
| 18/11/2026 | **WhatsApp só na Cloud API, sem coexistência, com o número novo +55 49 98896-5170.** Toda conversa passa pelo sistema, sem resposta por fora no celular, e o atendimento automático não disputa com o app do WhatsApp Business. O número 8897-1344 ("Nexus Comercial", ligado à plataforma da Firma Moderna) já estava na API sem coexistência. O código da conexão por coexistência ficou no branch `whatsapp-coexistencia`, fora do ar. O token vem de um usuário de sistema do portfólio da Nexus, nas variáveis da Vercel; o app é o Nexus 1. Passo a passo em `docs/whatsapp-cloud.md`. **Antes de divulgar o número:** aviso de mensagem nova no celular e envio de áudio, foto e documento pela tela de conversas. |
| 18/11/2026 | **A triagem por palavra abre a tarefa, nunca responde o contato.** (Quem responde é o atendimento automático, decisão abaixo.) Mensagem que chega com assunto claro abre um cartão no quadro do setor. Sinal fraco não abre nada, e só existe uma tarefa aberta por conversa. Quem responde e quem move continua sendo gente. |
| 18/11/2026 | **A foto do contato mora no próprio documento da conversa**, reduzida para 256px em JPEG. É leve o bastante para caber no limite de 1 MB e aparecer na lista sem segunda ida ao servidor. |
| 18/11/2026 | **A etiqueta de assunto é automática.** A triagem pendura o assunto na conversa toda vez que o sinal é forte (Cancelamento, Financeiro, Marcação, Matrícula, Prova, Reposição, Coordenação), e ela aparece colorida na linha da lista. Nunca tira etiqueta que gente pôs à mão. |
| 18/11/2026 | **O atendimento automático responde o contato** (decidido com a Nadi). Conversa nova recebe saudação com 3 botões (Minhas aulas, Financeiro/contrato, Outro assunto); aulas e outro assunto vão para a Recepção, financeiro e contrato para o assistente (botões ou IA). **A Coordenação nunca é botão:** só recebe por transferência de dentro do sistema, com aviso no celular pessoal por modelo aprovado. Quem some recebe follow-up aos 15 min e encerramento aos 30 (desde 08/12/2026, 30 min e 1 hora, e a Recepção com gente não encerra: ver abaixo), **escritos pela IA lendo a conversa, no jeito de falar da escola**, nunca texto engessado; sem IA sai o texto de reserva. O relógio só corre quando a escola falou por último. Setor que não responde em 2 h devolve para a Recepção. Atendimento encerrado recomeça pela Recepção. Tudo editável em Configurações e **nasce desligado**. |
| 19/11/2026 | **Redesenho: cara de aplicativo, e a conversa com o jeito e as cores do WhatsApp** (pedido do cliente, com o app da Smiles como referência de estilo). Cantos bem redondos, cartões soltos sobre o fundo, botão e filtro em pílula, laranja forte onde se age; no celular, faixa laranja no alto da lista e barra de abas branca. Na conversa: bolha verde de quem envia e branca de quem chega, com a pontinha; papel de parede bege com **desenho próprio** de escola (nada copiado do WhatsApp, nem logo); visto azul; os botões da mensagem embaixo da bolha; emoji na caixa de escrever e botão redondo verde de enviar. Substitui o "não imita o WhatsApp" de 17/11: o time e os alunos já leem esse arranjo sem pensar. |
| 19/11/2026 | **Cada setor tem cor e ícone próprios, e o menu lateral é escolha de quem usa** (pedido do cliente: "não diz bem claro se está na Recepção ou na Coordenação" e "o menu ficou minimalista demais"). A etiqueta do setor tem cor cheia (Recepção laranja, Financeiro verde, Coordenação azul, Coordenação Kids roxo) e aparece na linha da lista, no topo da conversa e no painel; no celular a borda do cartão da conversa tem a cor do setor. O menu recolhido mostra ícone com nome curto embaixo, abre e recolhe por botão no próprio menu, e pode ser claro. |
| 19/11/2026 | **Logo própria em 3D e comemoração ao passar a conversa** (pedido do cliente: "uma coisa meio zoeira, mas rápida, que não atrapalhe a recepção"). A logo da Central de Atendimento é um balão laranja com o N em relevo, que brilha e tem um ponto verde "ao vivo" pulsando. Passar de setor mostra por menos de 2 s um cartão com o avatar de quem recebe ("Transferido para Natan!") e uma frase de zoeira; não pega clique e desliga em Configurações, Aparência. |
| 23/11/2026 | **Modo simulação dentro do sistema publicado** (pedido do cliente: "só para eu mostrar para a equipe como funciona"). Configurações, Entrar no modo simulação: o aparelho passa a mostrar os dados fictícios da demonstração (conversas, quadros, alunos, agenda, relatórios), com transferência, comemoração e a mensagem ao aluno, tudo em memória. Nada vai para o banco nem para o WhatsApp (a sessão fica sem usuário do Firebase), então não há dado para apagar: "Sair da simulação" na faixa do topo volta aos dados reais. A gestão esconde o botão da equipe numa chave. Escolhido no lugar de gravar dados de teste no banco, que se misturariam aos 264 alunos reais e poderiam disparar WhatsApp para número falso. Passo a passo: `docs/modo-simulacao.md`. |
| 24/11/2026 | **Alunos é só a planilha de marcação, em tela cheia e com jeito de Excel; o aluno entra por Cadastros, que junta alunos, professores, módulos e aulas** (pedido do cliente). A planilha ocupa o resto da tela com uma rolagem só e a barra sempre à vista; a borda do cabeçalho arrasta a largura da coluna (fica no aparelho, dois cliques voltam). Marcação: código, nome com " - menor" ao lado (a coluna Menor saiu), marcou e observação logo depois do nome (a observação quebra em linhas, como no Excel, e Alt+Enter pula linha), situação, livro, modalidade, App, Nex-IA, contrato e o horário fixo no fim; "falta livro" e a classificação saíram da tela (continuam no CSV). Telefones, responsável, e-mail, nascimento e CPF moram na planilha do cadastro. A ficha de cadastro passa cada campo pela regra da célula e o aluno nasce ativo, já na marcação, com o **próximo código da sequência** quando ninguém escreve outro. **Toda lista de alunos (as planilhas e a agenda) vai em ordem de código**, como número, e quem não tem código vai para o fim. **Aluno se apaga de vez** pelo número da linha: sai das próximas aulas (a que fica sem ninguém sai da agenda, com log), as aulas passadas e as provas ficam no histórico com o nome dele, as conversas perdem só a ligação; a tela diz tudo isso antes. Os cadastros da agenda saíram da aba da agenda para `/cadastros/professores` e `/cadastros/aulas`. **Cadastrar pelo contrato** (pedido do mesmo dia: "só subir o contrato e fazer o cadastro sozinho"): PDF, Word ou foto sobe para a pasta do aluno, a IA lê no servidor (`/api/alunos/contrato`) só o que está escrito, e as contas são regra (`dominio/contrato.ts`: fim = data + duração, menor pela idade); a ficha aparece preenchida com o que faltou, **a recepção confere e cadastra** (nada grava antes), e o contrato fica guardado no aluno (coluna Contrato). Passo a passo: `docs/alunos-planilha.md`. |
| 24/11/2026 | **Quadros com o jeito do Trello** (pedido do cliente: "copiar tudo do Trello"). Plano de fundo por quadro, com 12 prontos (degradês e desenhos nossos, sem foto de banco) e imagem própria no Storage; etiquetas **criadas por nome** em cada quadro (criar, renomear, trocar a cor e apagar levam os cartões junto; sem mexer, valem as padrão); **urgência** (baixa, média, alta, urgente, em laranja, porque o vermelho é só do atrasado); **prazo com data e hora**, com o cartão atrasado em destaque vermelho e o "vence em breve" (24 h) em amarelo, e o botão de atrasados no topo; **arquivado some do quadro mas a busca acha** (coluna "Arquivados que batem com a busca", restaurar e excluir de vez dentro do cartão); busca por palavra em título, descrição, etiqueta, checklist, comentário e pessoa; capa colorida; copiar cartão; arrastar a lista pelo cabeçalho; arrastar o fundo rola o quadro; descrição em campo grande. Regras em `dominio/quadros.ts`, prova em `testes/quadros.ts`. **Texto legível em qualquer fundo** (26/11/2026, "algumas escritas ficam invisíveis"): a cor do texto direto no fundo sai da conta do contraste com as cores dele (`textoBrancoNoFundo`; no Laranja e no Pôr do sol passou a ser escuro), vale igual nos dois temas, e abas, botões, busca e nova lista ganham fundo próprio; a aba escolhida tem anel; imagem própria ganha faixa escura no topo. |
| 24/11/2026 | **A prova mora no portal de alunos (nexusenglish.com.br); a central só vincula, consulta, libera e manda o link** (pedido do cliente). Questões, respostas, áudio, correção e tempo ficam no portal e nada disso é copiado para o Firebase. Aba Provas no painel da conversa e no cadastro do aluno (coluna Provas): ver as provas e o estado (bloqueada, liberada, iniciada, concluída), **Liberar e enviar**, **Reenviar mensagem** e Atualizar. O aluno guarda `portalStudentId`, gravado só pelo servidor depois que alguém autorizado busca, escolhe e confirma "é a mesma pessoa"; **nunca liga sozinho por nome ou telefone**. Só o servidor fala com o portal, com token e assinatura HMAC nas variáveis da Vercel. Liberar usa chave de idempotência por confirmação e uma trava por prova de cada aluno: clique repetido não duplica, liberação sem resposta fica "sem confirmação" (nenhuma mensagem sai; só a pessoa confere de novo, com a mesma chave) e tentativa em andamento nunca é reiniciada nem substituída. Liberação e envio são registrados separados, com quem fez; se o WhatsApp falha depois de liberar, Reenviar manda o link sem liberar de novo. A tela separa "aceita pelo WhatsApp" de "entregue" e "lida" (webhook). **A API do portal já existe** (27/11/2026: publicada pelo portal, variáveis na Vercel, consulta só de leitura conferida com o contrato em `docs/integracao-provas-portal.md`); falta a validação de ponta a ponta com um aluno de teste. Sem `PORTAL_API_URL`, `PORTAL_API_TOKEN` e `PORTAL_API_SEGREDO` a aba mostra "não configurada" e nada é chamado. Fora da janela de 24 horas só sai pelo modelo `prova_liberada`, que ainda não foi criado de propósito (depende do formato do link do portal). |
| 24/11/2026 | (Ajustada no mesmo dia, abaixo: a agenda abre na Semana, em hora cheia, e o "+N" saiu.) **A agenda abre na Grade: um dia por vez, uma coluna por professor; a Semana ficou enxuta e o domingo saiu** (pedido do cliente, depois de a agenda receber os dados do ELLO: 1.993 aulas, 632 bloqueios, 14 professores, e ficar ilegível). Feita aqui, sem plugin pago do calendário (`componentes/agenda/grade.tsx`, contas em `dominio/agenda-grade.ts`). Colunas: **"A definir" sempre primeiro** (a fila sem professor; aula de professor fora da equipe também cai nela), depois quem tem mais aula no dia, e a ordem fica parada enquanto a pessoa está no dia (arrastar não faz a coluna pular); mínimo de 150px e rolagem de lado, nunca espremer; cabeçalho e horas presos. Linhas de 30 min das 7h30 às 21h30, que **crescem para o cartão mostrar todos os alunos** (até 8; acima, 7 e "+N"). Cartão com a cor do professor suave no fundo e cheia na borda de 4px, bolinha de status, aula e um aluno por linha, quem faltou riscado. **Bloqueio do professor só na coluna dele**; o da escola atravessa todas. Clicar no horário vazio abre a aula nova com professor, dia e hora; **arrastar para outra coluna troca o professor** pela mesma conferência de conflito (série pergunta "só esta ou esta e as próximas"). Celular: um professor por vez, por seletor ou deslizando. **Semana:** bloco enxuto (hora, aula curta, quantos alunos; nomes no passar o mouse e no modal), **acima de 4 no mesmo horário mostra 3 e um "+N"** que abre a Grade ali; bloqueio de professor só com a chave "Mostrar bloqueios" (desligada, fica no aparelho, com a contagem do período); aula cancelada bem apagada e chave "Esconder canceladas". Contador no topo: "X aulas · Y alunos" (alunos diferentes) do dia ou do período. O texto sobre a cor do professor sai sempre do `textoSobre()`, e cor neon entra suave no fundo, nos dois temas. **Domingo fora** (`DIAS_FECHADOS = [0]` em `dominio/agenda.ts`): Semana e Mês de segunda a sábado, setas da Grade e do Dia pulam de sábado para segunda, Hoje e link que caem no domingo vão para a segunda seguinte. As regras de conflito, recorrência e permissão e o formato dos dados não mudaram. Passo a passo: `docs/agenda.md`, seção A Grade. |
| 24/11/2026 | (A hora cheia foi trocada pelas faixas da escola em 26/11, logo abaixo.) **A agenda abre na Semana, em hora cheia, com todas as aulas à vista** (pedido do cliente: "quero que caia na semana"; "quando tem mais de 3 aulas, fica aparecendo um +2. Não pode acontecer, tem que sempre mostrar todos"; "pode ser hora cheia"; "ainda está um pouco poluído"). A Semana passou a ser feita aqui (`componentes/agenda/semana.tsx`, contas em `dominio/agenda-grade.ts`: `montaSemana`, `bloqueiosDaSemana`): dias abertos nas colunas, **horas cheias** nas linhas (7h a 21h; aula fora disso abre a linha dela), e cada célula lista **todas** as aulas que começam naquela hora, uma embaixo da outra (horário, aula, professor e quantos alunos; os nomes no passar o mouse e no modal). **Nunca há "+N"**: a linha cresce o que precisar, e hora sem nada fica baixinha. Clique no vazio abre a aula nova naquela hora; arrastar leva a aula para outro dia e hora com os mesmos minutos, pela mesma conferência de conflito; o nome do dia abre a Grade. No celular, os dias empilhados, só com as horas que têm aula. **O Mês mostra quantas aulas e alunos tem cada dia**, sem "+N" (o dia abre a Grade). A Grade e o Dia também passaram a hora cheia (7h às 22h). Menos coisa em volta: legenda recolhida num botão e margens menores. Substitui, da decisão anterior, a Grade como padrão e o "acima de 4, mostra 3 e +N" da Semana. Passo a passo: `docs/agenda.md`, seção A Semana e as visões. |
| 26/11/2026 | **A agenda segue as faixas da escola, com borda grossa entre elas, e a aula longa aparece nos dois horários** (pedido do cliente: "a partir da tarde, a nossa agenda é com horário quebrado, da 1h30 até as 9h30. De manhã é horário cheio, das 8 ao meio-dia. O sábado também é horário cheio"; "a aula de B2 ocupa mais de 1 hora, tem que parecer que está em 2 horários, como era no ELLO"; "uma divisão maior entre os horários"). Segunda a sexta: 8h, 9h, 10h, 11h, o almoço (12h às 13h30) e 13h30, 14h30 ... 20h30; sábado em hora cheia, 8h ao meio-dia; aula fora disso abre a linha dela (`FAIXAS_DIA_UTIL`, `FAIXAS_SABADO`, `faixasCom` em `dominio/agenda-grade.ts`). A Semana usa as faixas do dia útil (sábado à tarde cai na faixa em que começa) e mostra a aula de mais de uma hora também na faixa seguinte em que fica meia hora ou mais, como continuação tracejada ("↳ até 20:00"), contada uma vez só; na Grade ela é um bloco que ocupa as linhas dela; o Dia passou a meia em meia hora. Borda de 2px entre as faixas. Aula nova do botão cai no começo da próxima faixa. Substitui a hora cheia o dia todo de 24/11. Passo a passo: `docs/agenda.md`, seção A Semana e as visões. |
| 26/11/2026 | **Cada um vê só o que é dele: o professor, só as aulas dele; a coordenação, só as conversas do setor** (pedido do cliente, ao criar os usuários). Professor: só o módulo Agenda, e nela só as aulas com o `professorId` dele (pede só elas ao banco; sem a ficha completa dos alunos; sem filtros de professor e aluno); não lê conversas, mensagens, quadros, mensagens programadas nem alunos. Coordenação: agenda inteira, alunos, quadros e cadastros, e **só as conversas dos setores marcados no perfil** (Natan, Coordenação; Karina, Coordenação Kids; quem é do Financeiro, papel Coordenação com o setor Financeiro). Recepção e gestão continuam vendo tudo (a Recepção, até 08/12/2026: ver abaixo). Corrigido junto: a lista de conversas pedia todas ao banco, e o Firestore recusava a consulta inteira para a coordenação, que não via nem as próprias; agora cada um pede já filtrado (`dados/conversas.ts`), e a conversa aberta pede só as mensagens dela, nunca as de todos os setores. As regras do Firestore conferem o mesmo e têm prova no emulador (`npm run test:regras`, precisa de Java); contra as regras antigas a prova acusou 20 furos. **Login de quem já está na equipe** (os professores do ELLO): em Configurações, Equipe, "Criar login" na linha da pessoa cria o login com o mesmo id do cadastro, para as aulas continuarem dela; a linha mostra "sem login", e "Papel" muda papel e setores com uma frase do que cada papel vê. **O aviso no WhatsApp de quem recebe a conversa vale também para o Financeiro** (texto aprovado igual, com "equipe do Financeiro" no lugar do setor). |
| 26/11/2026 | **O sistema pede login ao abrir, e Sair fica à vista** (pedido do cliente: "quero que tenha tela de login quando abre e também opção de sair da conta; está entrando direto toda vez"). O login vale só enquanto a aba (ou o aplicativo) está aberta: abriu de novo, pede e-mail e senha. Na entrada, "Continuar conectado neste aparelho" (desmarcada) deixa entrar direto ali até tocar em Sair; não marcar em computador de uso comum. Login lembrado de antes desta regra, sem marca nenhuma, sai sozinho. Depois de entrar, volta para a tela que a pessoa tentou abrir (o link do aviso no celular), só dentro do sistema. Sair fica no pé do menu (ícone com o nome) e em Configurações, Sua conta (no celular, o único caminho); tocar no próprio nome abre Configurações, não sai mais. Regra em `dominio/sessao.ts` (prova em `testes/sessao.ts`), marcas no navegador em `firebase/sessao-aparelho.ts`. Testado no emulador do Firebase: `NEXT_PUBLIC_FIREBASE_EMULADOR=127.0.0.1` liga login e banco no emulador, só na máquina de quem testa. |
| 26/11/2026 | **O assistente do financeiro atende, filtra, qualifica e só então passa para gente** (pedido do cliente: "quando entra no fluxo financeiro e pede os botões, tem que botar e atender... o financeiro é o único que vai atender, vai filtrar, vai qualificar e depois vai passar para uma pessoa"). Com a IA ligada, o botão Financeiro/contrato mandava só texto, sem a lista, e a IA passava a conversa sem perguntar nada. Agora o botão manda **sempre a lista** das dúvidas e "Falar com uma pessoa"; dúvida com resposta escrita é respondida com Era só isso, Outra dúvida (volta à lista do financeiro, não ao menu) e Falar com uma pessoa; o que a pessoa escreve vai à IA, que responde, **pergunta o que falta** (aluno, parcela ou mês, o que houve; no máximo 2 vezes) ou passa ao Financeiro com resumo. A IA ganhou a ação `perguntar`, além de responder e passar. Prompt padrão antigo salvo sem mexer vira o novo. Regras em `dominio/automatico.ts` (`vezDoAssistente`, `depoisDaIa`, `entradaDoFinanceiro`). |
| 26/11/2026 | **A Semana da agenda do jeito do ELLO, com a cor cheia do professor** (pedido do cliente com a foto da agenda antiga: "quero a agenda nesse mesmo formato, porque eu preciso saber quando preenche 2 horários" e "copiar exatamente as mesmas cores"). No computador, cada dia é uma coluna com a régua das faixas da escola e cada aula é um bloco na altura do horário dela, que desce até onde ela acaba (o B2 das 18h30 às 20h pega a faixa das 18h30 e metade da das 19h30); as que se sobrepõem ficam lado a lado e o dia alarga para caber (`encaixaSemana`, `larguraDoDia`, `SEMANA_ELLO` em `dominio/agenda-grade.ts`). Arrastar leva para outro dia e horário de 15 em 15 minutos; o bloqueio do professor entra ao lado das aulas, o da escola pinta o dia. No celular continua a lista por faixa (`montaSemana`). **O bloco é pintado com a cor cheia do professor em todas as visões e nos dois temas** (`tintaDoProfessor`), com o texto do `textoSobre`, que passou a cortar na luminância 0,195 para dar 4,5:1 em cima da cor cheia. Substitui a cor suave no fundo de 24/11 e as células com continuação tracejada de 26/11 no computador. As cores do ELLO: Natan verde escuro, Bruna verde claro, Felipe azul, Karina (Junior) rosa, Gabriela laranja, Mabel roxo, Karina Ribas verde-azulado, Ana amarelo, Laura rosa amarronzado (Cadastros, Professores). |
| 03/12/2026 | **O sistema é só do atendimento; a IA só lê; Painel novo; setor Suporte** (pedido do cliente: "o Jaziel está fazendo o sistema financeiro, ele achou melhor já vincular tudo. Agenda, enfim, toda a parte financeira, contrato... o nosso sistema vai ser focado 100% no atendimento"). **Agenda, Alunos, Provas e Cadastros saem das telas** (`MODULOS_DESLIGADOS` em `dominio/acessos.ts`; o código e os dados ficam, prontos para voltar ou para o sistema do Jaziel ler): ficam Conversas, Painel e Configurações; o professor fica sem tela e vê um aviso. **Os Quadros saíram também, no mesmo dia** ("esqueça quadros também"): a triagem não abre mais cartão e o painel do contato não mostra tarefas (`QUADROS_LIGADOS`); a etiqueta de assunto continua. Configurações passou a abrir para recepção e coordenação (Sua conta, assinatura, bonequinho e o Sair no celular; o que é da gestão ali só a gestão muda). Com a agenda desligada (`AGENDA_LIGADA`), "Minhas aulas" do menu vai para a Recepção, o lembrete da véspera não sai e a conversa não mostra aulas. **A IA fica em modo leitura** (`IA_SO_LEITURA` em `dominio/automatico.ts`): não escreve para o contato (o automático, se ligado, sai só com botões e textos de reserva) e lê cada conversa parada há 20 min, gravando em `conversas.analise` assunto, situação (resolvida, pendente, sem resposta), o que falta, nota de 1 a 5 do atendimento da equipe e sentimento; o assunto vira etiqueta, sem tirar a de gente (`dominio/leitura.ts`, `leitura-servidor.ts`, relógio `/api/cron/leitura` de 5 em 5 min, 12 por rodada, últimos 30 dias). **Painel** (gestão): tempo de resposta contado só no horário de atendimento (`minutosUteis`), com meta de 15 min, média, mediana, por pessoa e por setor; quem espera agora; mensagens por hora e com a escola fechada; principais situações; problemas sem resolver com link para a conversa; nota e piores atendimentos (`dominio/painel.ts`, somado no servidor por `/api/painel`). A espera abre na fala do contato e fecha na primeira mensagem de gente; o robô não fecha, e conversa encerrada antes de alguém responder não conta. No painel do contato, "Leitura da IA" mostra assunto, situação e o que falta; a nota só para a gestão. **Setor Suporte** (da Nadi, cor magenta, ícone de fone): igual aos outros, tudo chega pela Recepção e vai por transferência, com aviso no WhatsApp de quem escolheu o setor (a Nadi, da Recepção; ver "A equipe", logo abaixo). |
| 03/12/2026 | **A equipe** (pedido do cliente: "a Nadi é do suporte... usuário Nadi, recepção. E o usuário Naiuri, recepção... o usuário Jaziel, administrativo também. Assim como o Guilherme, administrativo"). Nadi: papel Recepção, atende Recepção e Suporte, recebe o aviso do Suporte. Naiuri: Recepção. Natan: Coordenação, setor Coordenação. Karina: Coordenação, setor Coordenação Kids. Jaziel: Administrador, atende o Financeiro e recebe o aviso dele. Guilherme: Administrador, sem setor nem aviso. Para caber: **os setores que a pessoa atende valem em qualquer papel** (Equipe, Papel; só o professor fica sem), e na Coordenação continuam dizendo o que ela vê; nos outros papéis, que veem tudo, dizem de onde vêm o som e o aviso de mensagem nova. **Quem é da Recepção atende sempre a Recepção** (`setoresQueAtende` em `dominio/avisos.ts`): até aqui a tela só deixava marcar setor na Coordenação e o login novo da Recepção nascia sem o aviso de mensagem nova. **O aviso no WhatsApp de cada setor é escolha por pessoa** (Equipe, Aviso no WhatsApp; campo `perfis.avisoDe`, `setoresDoAviso` em `dominio/automatico.ts`), em qualquer papel; quem nunca escolheu segue a regra de 26/11. Só a gestão muda `setores` e `avisoDe`, também nas regras do Firestore. A comemoração mostra "Transferido para Nadi!" no Suporte. |
| 03/12/2026 | **A 2ª via e o cancelamento passam para gente; o aviso do setor vale também quando quem passa é o assistente** (conferido antes de ir ao ar). A resposta padrão prometia chamar alguém e logo perguntava "posso te ajudar em mais alguma coisa?", e "Era só isso" encerrava sem ninguém do Financeiro ver. Cada pergunta do financeiro pode ser marcada "depois da resposta, passar para uma pessoa" (`PerguntaResposta.passa`, `respondeEPassa` em `whatsapp/automatico.ts`); a 2ª via e o cancelamento nascem marcados, e o texto padrão antigo salvo sem mexer vira o novo. A passagem do assistente agora manda o aviso no WhatsApp de quem recebe o setor, como a feita por gente (`avisaOSetor`). Passo a passo: `docs/atendimento-automatico.md`. |
| 03/12/2026 | **Excluir conversa** (pedido do cliente: "poder excluir as conversas também"). Só a gestão (`podeExcluirConversa` em `dominio/acessos.ts`), no pé do painel do contato, com dois toques: o primeiro diz o que sai e o que fica. Sai do sistema a conversa, as mensagens, as programadas, os arquivos da pasta dela no Storage e a ligação de algum cartão; fica o registro das provas do portal. **Não mexe no WhatsApp do contato**, e a próxima mensagem dele abre conversa nova. Fica em `exclusoes` um registro sem conteúdo (quem, quando, quantas mensagens, final do telefone), que só o servidor lê. Servidor em `src/lib/exclusao.ts`, rota `/api/conversas/excluir`; falha vira aviso `exclusao` na saúde. |
| 03/12/2026 | **Criar modelo de mensagem na tela, direto na Meta** (pedido do cliente: "um painel de criar templates, já integrado com a Meta... criar aprovado muito rápido alguma coisa que não esteja programada"). Configurações, Modelos de mensagem, Criar modelo (só a gestão): nome, tipo (Utilidade ou Marketing), grupo, texto com o que muda **entre colchetes** (`Oi, [primeiro nome]!`), um exemplo de cada campo, até 3 botões e a prévia. As regras são as da biblioteca, ditas em português antes de mandar (`modeloDoRascunho`, `problemasDoRascunho` em `dominio/modelos.ts`); o servidor manda para a Meta na hora (`criaModeloProprio`, ação `criar` em `/api/whatsapp/modelos`) e guarda título, grupo e campos em `templates.proprio`, que a conferência de hora em hora leva junto. Na conversa aparece com o título e os campos. A aprovação chega pela conferência, pelo botão e, se o webhook tiver `message_template_status_update` assinado, na hora (`mudouNaMeta`). Recusado não se edita: "Corrigir e criar outro" volta o texto para o formulário. Passo a passo: `docs/modelos-de-mensagem.md`. |
| 03/12/2026 | **As respostas do financeiro saem do contrato, e entram 7 modelos: o link da aula online e 6 para falar com o professor** (pedido do cliente com o contrato padrão: "sobre cancelamento, renovação, multa por atraso, segunda via, trancar curso... teria essas informações no contrato"; "precisa ter um template pronto do link do Zoom"; "sua aula foi cancelada, sua aula foi reagendada... teacher, preciso falar uma coisa contigo"). Trancar (cláusula 8) e cancelar (6 e 10) respondem com as regras do contrato; renovação, que o contrato não trata, responde só o que ele diz e passa; a 2ª via passa; **Multa por atraso fica sem resposta** (o contrato não fala de atraso nem de boleto) e vai direto ao Financeiro. Todas as que respondem também passam para gente (`AUTOMATICO_PADRAO.faq`; texto padrão antigo salvo sem mexer vira o novo por `FAQ_ANTIGAS`). O link do Zoom é o modelo `aula_online_link` (desde 08/12/2026 `link_aula_online`, só com o link: ver abaixo), **Utilidade e não Autenticação**: na Meta, Autenticação é só para código de verificação, com texto fixo, e recusaria link de aula. Grupo novo **Professores** (`professor_aula_cancelada`, `professor_aula_reagendada`, `professor_aula_nova`, `professor_mudanca_agenda`, `professor_pede_link`, `professor_recado`), todos Utilidade, enviados pela conversa do professor. A biblioteca passou a 39; vão para a Meta na conferência de hora em hora depois de publicar. Passo a passo: `docs/modelos-de-mensagem.md` e `docs/atendimento-automatico.md`. |
| 03/12/2026 | **Disparos: o material da semana em PDF para uma lista de alunos, pelo modelo aprovado** (pedido do cliente: "toda semana o professor coloca um PDF, que é o material de conversation da semana, que vai para os alunos A2 e B1... ter uma aba no sistema que são listas de disparo"). Menu Disparos (Atendimento), para administração, gestão e recepção (`podeDisparar`). **A lista é regra, não cópia:** os alunos ativos dos níveis marcados, mais quem foi posto à mão, menos quem foi tirado, mais contatos avulsos (`listas_disparo`; `listas` é dos Quadros). Kids vai para o responsável, pelo nome dele; adulto, para o celular do cadastro, depois o da conversa ligada, depois o do responsável; sem número fica de fora e a tela mostra quem antes de enviar; o mesmo número não recebe duas vezes, com ou sem o 9. **Sai pelo modelo `material_semana`** (Utilidade, com o PDF no cabeçalho), porque quase todos estão fora da janela de 24 horas; o PDF de exemplo que a Meta exige para aprovar é gerado pelo sistema e sobe pela API de upload do app (`META_APP_ID` opcional); fica fora da escolha da conversa. Confirmação em dois toques, envio de 15 em 15 com trava de 90 s, a tela pede lote atrás de lote e o relógio das programadas termina se a aba fechar; Parar e Retomar. Cada envio entra na conversa do número (achada pelo `wa_id` que a Meta devolve, ou nova e encerrada na Recepção) com o PDF e `disparoId`, e o Painel ignora essas mensagens no tempo de resposta e nas enviadas. Só o servidor grava `disparos`. Regras em `dominio/disparos.ts` (prova em `testes/disparos.ts`), servidor em `src/lib/disparos.ts`, rota `/api/disparos`. Passo a passo: `docs/disparos.md`. |
| 04/12/2026 | **Configurações da administração só para a administração, e cada um troca a própria senha** (pedido do cliente: "somente eu e o Jaziel podemos ter acesso a conseguir mudar as questões administrativas... a Nádia entrou com o perfil dela e conseguiu ver tudo"; "gera aquela senha louca e depois eu não consigo mudar a senha"). Quem não é da gestão (recepção e coordenação) vê em Configurações só o que é dela: Sua conta (com Mudar senha), assinatura, bonequinho, aparência, avisos no aparelho e, se a gestão liberar, o modo simulação; atendimento, automático, modelos, equipe, saúde e WhatsApp somem (antes apareciam só para leitura). As regras do Firestore não mudaram: config, templates e a equipe já eram só da gestão. **Senha:** o login criado em Equipe, o Criar login da linha e a Senha nova marcam `perfis.trocarSenha`, e o sistema mostra "crie a sua senha" antes de abrir (mínimo de 6 caracteres, pode ser fácil; logo depois de entrar o Firebase troca sem pedir a provisória de novo, e se o login for antigo pede); a própria pessoa tira a marca (a regra do perfil deixa). Em Configurações, Sua conta, **Mudar senha** a qualquer hora, com a senha atual. A linha da Equipe mostra "ainda com a senha provisória". Regras em `dominio/sessao.ts` (`problemaDaSenhaNova`, `explicaErroDaSenha`; prova em `testes/sessao.ts`), tela em `componentes/senha.tsx`, troca em `firebase/senha.ts`. Testado no emulador do Firebase com as regras reais. |
| 04/12/2026 | **Disparos: as listas vêm do Excel (ou à mão), o material sai sozinho todo sábado e o histórico fica em pastas por semana** (pedido do cliente: "deixe programado os próximos sábados e fique como se fosse uma pastinha com o histórico de disparos enviados naquela semana, com os que deram certo e os que deram erros"; "tá puxando da lista antiga dos alunos... que não vincule no disparo"; "um modelo de arrastar uma lista de Excel... mover de uma lista para outra... excluir facilmente... e também ter a opção de subir manualmente"). **A lista de disparo não lê mais a planilha de marcação nem o cadastro:** é uma lista de contatos (nome, celular e, no Kids, o responsável, que recebe e é cumprimentado). "Baixar as listas em Excel" traz uma linha por aluno com a coluna Lista; a recepção arruma no Excel (troca a Lista para mudar de nível, apaga a linha para tirar) e arrasta o arquivo de volta; a tela reconhece as colunas pelo cabeçalho e mostra, antes de salvar, quem entra, sai, fica e mudou de lista. Lista que não está no arquivo fica como está. Na tela, cada lista tem busca, Mover para…, Tirar e Pôr um contato à mão. Lista antiga (por nível) não manda para ninguém até receber contatos, e diz isso. **Envio de sábado:** listas, hora (padrão 9h, de 7h às 20h) e assunto; os próximos 4 sábados, cada um com o PDF da semana e "Não enviar neste sábado"; sai para as listas como estiverem na hora; **sem PDF não sai** e a Saúde avisa (PDF subido até 21h do sábado sai em minutos); falha de verdade só sai de novo por "Enviar agora". **Histórico em pastas por semana** (segunda a sábado) com deram certo, deram erro e sem celular. Relógio novo `/api/cron/disparos` de 2 em 2 min (o resto do lote saiu do relógio das programadas). As regras do Firestore não mudaram. Passo a passo: `docs/disparos.md`. |
| 04/12/2026 | **Respostas rápidas pelo "/", todos os emojis e figurinhas, como no WhatsApp** (pedido do cliente: "respostas rápidas igual no WhatsApp usando o /", "mandar vários emojis igual no WhatsApp", "visualizar e mandar figurinhas"). **A caixa de escrever passou a ter várias linhas:** Enter envia, Shift+Enter pula linha, no celular quem envia é o botão. **"/"** (no começo ou depois de espaço) abre a lista das respostas, o que vem depois filtra, ↑ ↓ e Enter ou Tab escolhem, e o "/atalho" vira o texto, com `{primeiro_nome}` preenchido; **nada sai sozinho**, quem envia é gente. As respostas são da escola inteira (`config/respostas_rapidas`, 5 prontas até alguém salvar) e **a equipe toda que atende cria, muda e apaga** (Gerenciar na lista e Configurações, Respostas rápidas), pelo servidor (`/api/respostas`), porque `config` só a gestão grava pelo banco. **Emojis:** os 1.870 do teclado, por categoria, com busca em português e recentes do aparelho; o painel fica aberto e cada toque põe um emoji no cursor; mensagem só de emoji (até 3) sai grande. **Figurinhas:** a que chega aparece solta, sem balão (antes virava a palavra "figurinha"); conta como fala do contato, mas o automático não responde. Mandar pela aba Figurinhas: as desta conversa e a coleção da escola (`config/figurinhas`, arquivos em `figurinhas/`, até 150), que recebe a que chegou pela estrela ou uma foto em "Criar figurinha" (o navegador faz o WebP 512 por 512 até 100 KB; não funciona no Safari). O servidor confere as regras da Meta, copia para a pasta da conversa e manda sem assinatura. As regras do Firestore e do Storage não mudaram. O botão de emoji voltou ao celular. Passo a passo: `docs/respostas-emojis-figurinhas.md`. |
| 08/12/2026 | **A conversa passada para outro setor some da tela da Recepção e volta quando voltar para ela** (pedido do cliente: "quando transfere para o financeiro, não pode ficar poluindo a tela do pessoal da recepção, porque eles acabam visualizando as conversas igual e daí o financeiro já vê a conversa lida... quando volta para a recepção, ela continua vendo tranquilo, ela consegue ver o histórico... essa lógica para todos os setores"). **Só a gestão vê todas as conversas.** A Recepção vê as da Recepção e as dos setores marcados para ela (a Nadi, o Suporte), como a coordenação vê as dela: a lista pede já filtrado, as regras do Firestore conferem o mesmo (conversa, mensagens e nota), e a rota de envio, a de encerrar e a de passar recusam conversa de setor que a pessoa não atende (`veSetor` e `conversasQueVe` em `dominio/acessos.ts`, sobre `setoresQueAtende`). A conversa aberta que vai para outro setor fecha e sai da lista, com o aviso "A conversa foi para outro setor e saiu da sua lista"; quando volta para a Recepção (passada de volta, devolvida pelas 2 h ou encerrada), aparece de novo com o histórico inteiro. **Abrir só tira o "não lida" de quem atende o setor da conversa** (`abrirMarcaLida`): o Guilherme olhando uma conversa do Financeiro não faz o Jaziel achá-la lida; responder tira de qualquer um. O resto da Recepção (Disparos, alunos, listas) não mudou. Prova: `testes/acessos.ts` e `npm run test:regras`. |
| 08/12/2026 | **As regras do banco sobem sozinhas a cada publicação** (pedido do cliente: "como faz pra já colocar nas regras do firebase pra eu não ficar fazendo manual"). No fim do build de produção da Vercel (`"build": "next build && node scripts/publica-regras.ts"`), o `firestore.rules` e o `storage.rules` vão para o Firebase com a mesma `FIREBASE_SERVICE_ACCOUNT` do sistema, sem chave nova; build que quebra não mexe nas regras, e o que já está igual no ar não vira versão nova. Só a produção publica: a prévia de cada branch e a máquina de quem programa nunca mexem no banco (`devePublicar` em `dominio/regras-do-banco.ts`, prova em `testes/regras-do-banco.ts`). Falha não derruba o deploy: vira aviso grave na Saúde do sistema (falha `regras`, com o conserto em português, como dar o papel Firebase Rules Admin à conta de serviço) e some na publicação seguinte que der certo; `config/saude.regrasEm` diz a última conferência. À mão: `npm run regras:publicar`; desligar: `PUBLICA_REGRAS=nao` na Vercel. Os índices (`firestore.indexes.json`) continuam pelo `firebase deploy`. Passo a passo: `docs/comecar.md`, seção 3. |
| 08/12/2026 | **Na Recepção, com gente, a conversa não encerra sozinha; nos outros setores, follow-up aos 30 minutos avisando e encerramento com 1 hora** (pedido do cliente: "quando o contato está com a recepção, eu não quero ter aquela regra de 15 minutos do follow-up e 30 minutos encerra, e daí a pessoa tem a lista de botão de novo... na recepção, dentro do horário comercial, dá para deixar sem um encerramento automático. Faz só o follow-up ali em 30 minutos e deixa aberto"; "nos outros setores... dá para dar uma pressionada a mais e dizer que vai encerrar... 30 minutos o follow-up e 1 hora encerra"). Recepção com alguém da equipe atendendo: aos 30 minutos sem resposta sai só o lembrete leve (`fu1Reserva`) e a conversa fica aberta; os minutos contam só no horário de atendimento (`minutosUteis`), então o lembrete nunca sai de noite, e depois dele o relógio para até alguém falar de novo. Financeiro, Coordenação, Coordenação Kids e Suporte: o lembrete dos 30 minutos diz que encerra em {prazo} (`fuSetorReserva`) e com 1 hora encerra. As etapas do robô (menu sem toque, assistente do financeiro) seguem 30 minutos e 1 hora, e o "algo mais?" sem resposta encerra aos 30, também na Recepção, porque ali o assunto acabou. Os tempos mudaram de nome (`followupMin` e `encerraMin`; os antigos `fu1Min` e `encMin`, de 15 e 30, salvos no banco, não valem mais) e seguem editáveis em Configurações. Conversa parada há 12 horas continua recomeçando pelo menu (decisão de 21/11). Regra em `ficaAberta`, `acaoDoRelogio` e `textoDoFollowup` (`dominio/automatico.ts`), prova em `testes/automatico.ts`. Passo a passo: `docs/atendimento-automatico.md`. |
| 08/12/2026 | **Nova conversa: chamar quem ainda não escreveu, por modelo aprovado** (pedido do cliente: "chamar um contato novo com o template aprovado... um contato que ainda não mandou mensagem... que fique ali na caixa de entrada essa opção"). Botão **Nova** no alto da lista de conversas, para quem atende algum setor: celular com DDD (sem DDD vale o 49; `celularParaChamar` em `dominio/contato.ts`, prova em `testes/contato.ts`), nome opcional e, para quem atende mais de um, o setor; depois a escolha do modelo aprovado, a mesma da conversa. O servidor (`/api/conversas/nova`) confere o setor (`veSetor`), o modelo aprovado e os campos, manda o modelo e **só então** cria a conversa, com o `wa_id` que a Meta devolve (o mesmo do webhook quando o contato responder), etapa `gente` e no setor escolhido: a resposta vai para a equipe, sem o menu. Número errado não deixa conversa vazia. Número que já tem conversa (com ou sem o 9) recebe o modelo nela, sem abrir outra; ~~se ela está num setor que a pessoa não atende, recusa e diz qual~~ (desde 11/12/2026 manda nela mesmo assim: ver abaixo). Falha de gravar depois do envio vira aviso `envio` na saúde. As regras do Firestore não mudaram (quem cria é o servidor). |
| 08/12/2026 | **Marcar como não lida** (pedido do cliente: "quero deixar como não lida no sistema também"). Botão **Não lida** no alto da conversa, ao lado de Encerrar: a conversa volta a ter o número de não lidas na lista (pelo menos 1) e fecha, como no WhatsApp, porque com ela aberta a próxima abertura tiraria a marca. Abrir de novo segue a regra de 08/12 (`abrirMarcaLida`: só quem atende o setor tira o "não lida"). Grava só `naoLidas` pela tela; as regras do Firestore já deixavam. |
| 08/12/2026 | **Reações às mensagens, como no WhatsApp** (pedido do cliente: "quero poder ver a reação da msg igual WhatsApp"). A reação do contato chega pelo webhook e fica **na mensagem reagida**, numa pílula embaixo da bolha, sem virar mensagem nova (antes virava a linha "reagiu a uma mensagem"); não abre a janela, não conta como não lida, não avisa e não chama o automático. Reagir de novo troca, tirar apaga; mensagem que o sistema não tem fica numa linha com o emoji. **A equipe reage** ao que o contato mandou: carinha ao lado da bolha no computador, toque na bolha no celular, bandeja com 👍 ❤️ 😂 😮 😢 🙏; a escola tem uma reação por mensagem (é uma conta só), tocar no mesmo tira, e só com a janela de 24 horas aberta. Sai pela rota `/api/whatsapp/reagir` (confere o setor com `veSetor`, manda pela Meta e só então grava `reacoes.escola` com quem reagiu). Regras em `dominio/reacoes.ts` (prova em `testes/reacoes.ts`), chegada em `recebeReacao` (`whatsapp/recebimento.ts`). As regras do Firestore não mudaram. **Todos os emojis, como no WhatsApp** (pedido do mesmo dia: "coloque completo, igual é o WhatsApp"): o **+** da bandeja abre o painel inteiro (o `SeletorDeEmojis` da caixa de escrever), e a reação de fora das seis fica acesa na bandeja (`emojisDaBandeja`); o cadastro das respostas rápidas ganhou o mesmo painel no botão **Emojis**, que põe cada emoji onde o cursor estava no texto. Passo a passo: `docs/respostas-emojis-figurinhas.md`, seções Reações e Respostas rápidas. |
| 08/12/2026 | **O cartão de contato que chega aparece inteiro, e a equipe chama o número com um toque** (pedido do cliente: "não recebemos contatos"). O "Compartilhar contato" do WhatsApp chegava só como a frase "cartão de contato" e o número se perdia. Agora o webhook guarda nome, telefones, e-mail e empresa em `mensagens.contatos` (`leCartoesDoWebhook`), a bolha mostra cada cartão como no WhatsApp e embaixo vem **Abrir conversa** (o número já tem conversa na lista, com ou sem o 9), **Chamar** (abre a Nova conversa preenchida, com o nome da base quando o número está nela) e **Copiar número**. A linha da lista diz "📇 Contato: Fulano", e o texto da mensagem leva nome e número para a busca e a leitura da IA. Cartão recebido antes não volta: a bolha pede para o contato mandar de novo. Regras em `dominio/cartao-de-contato.ts` (prova em `testes/cartao-de-contato.ts`), bolha em `componentes/cartao-de-contato.tsx`. As regras do Firestore não mudaram. Passo a passo: `docs/midia-e-avisos.md`, seção Cartão de contato. |
| 08/12/2026 | **Os nomes dos contatos vêm da base de alunos** (pedido do cliente com a planilha dos 208 alunos ativos: "quero cadastrar o nome dos contatos já exatamente como tá aí... quando entrar um telefone parecido, quero que você preste atenção no 9 também"). Configurações, **Nomes dos contatos** (só a gestão): arrastar o Excel (Nome e Telefone), a tela mostra o que leu, o que ficou de fora e quantas conversas trocam de nome, e só grava em **Salvar os nomes**. A conversa de cada número fica com o nome exatamente como na planilha; conversa nova de número da base (e a Nova conversa sem nome digitado) já nasce com ele, antes do cadastro antigo e do nome do perfil do WhatsApp. **O número é uma chave só** (`chaveDoCelular`: 55, DDD e o 9 do celular), então "49 9123-4567", "(49) 99123-4567" e o "554991234567" que a Meta às vezes manda batem. Número de mais de um aluno mostra os nomes juntos, separados por barra. A base nova substitui a anterior; o nome mudado à mão naqueles números vira o da planilha, e depois continua editável. A planilha de verdade nunca entra no repositório. Regras em `dominio/nomes-dos-contatos.ts` (prova em `testes/nomes-dos-contatos.ts`), servidor em `/api/contatos` (coleção `contatos`, só do servidor; resumo em `config/base_de_nomes`), conversa nova por `nomeDaBase` (`whatsapp/recebimento.ts`). **A Nova conversa busca o aluno na base** (pedido do mesmo dia: "ao invés dele digitar o celular, quero que ele já puxe a lista dos alunos"): o campo Aluno ou celular acha pelo nome (sem acento, em qualquer ordem) ou pelo número (com ou sem o 9), até 8 por vez, e o número fora da base continua valendo; a lista vem do `GET /api/contatos`, para todo mundo que atende (o professor não), só nome e número (`buscaNaBase`). Como a base vem em caixa alta, o primeiro nome dos modelos, das respostas rápidas e do automático sai sem grito (`semGrito` em `dominio/formato.ts`: "ELEISE" vira "Eleise"). Passo a passo: `docs/nomes-dos-contatos.md`. |
| 08/12/2026 | **21 modelos novos na biblioteca: renovação, trancamento, reposição, aulas particulares e contato** (pedido do cliente: "subir direto pelo sistema vários templates aprovados, de utilidade e de marketing... renovação, lembrando que o contrato está chegando ao fim... retomar um primeiro contato... trancamento... reposição de aulas... aulas particulares"). Renovação: conversa de fim de contrato, últimos dias (Utilidade), próximo nível, condição até uma data e convite para voltar depois do fim (Marketing), e o fim do contrato Kids para o responsável. Trancamento: pedido recebido, confirmado e hora de voltar. Reposição: pendente, prazo e horários livres. Aulas particulares: aula marcada (Utilidade), convite e reforço (Marketing). Contato: a equipe chama pelo próprio nome sobre um assunto (Utilidade), retomar interesse, primeiro contato e indique um amigo (Marketing). Recesso e volta às aulas (Utilidade). **Utilidade só informa o que o aluno já tem; convite e condição são Marketing**, senão a Meta reclassifica; a condição de renovação é sempre um campo que a equipe escreve, nunca promessa no texto fixo. A biblioteca passou a 61; vão para a Meta na conferência de hora em hora depois de publicar, ou na hora pelo "Conferir com a Meta". Os textos: `docs/modelos-de-mensagem.md`. |
| 08/12/2026 | **O link da aula online vai só com o link** (pedido do cliente: "só mandar o template só com o link, não precisa ter horário, não precisa ter confirmação de data nem nada, é só: aqui está o link para a sua aula"). Modelo novo `link_aula_online` (Utilidade): "Oi, [primeiro nome]! Aqui está o link para a sua aula: [link] Boa aula!", sem dia, horário nem botão; o primeiro nome já vem preenchido. Texto aprovado não se edita, então o antigo `aula_online_link` saiu da biblioteca e entrou em `FORA_DE_USO` (`dominio/modelos.ts`): se já estava aprovado, continua na Meta, mas não aparece na conversa nem na lista das Configurações. **Modelo trocado por outro vai para `FORA_DE_USO`**, senão aparece como "feito na Meta" com campos sem nome. A biblioteca segue com 61. Os textos: `docs/modelos-de-mensagem.md`. |
| 09/12/2026 | **Chat interno da equipe** (pedido do cliente: "um chat interno dos usuários da Nexus para ter uma comunicação entre os setores, para conseguir mandar contatos, informações sobre alunos, bem detalhado"). Menu **Chat interno**, logo abaixo de Conversas, para administração, gestão, recepção e coordenação (o professor fica fora). **Nada dali vai para o WhatsApp do aluno.** Canais **Geral** (a equipe toda lê e é avisada) e um por setor (Recepção, Financeiro, Coordenação, Coordenação Kids, Suporte: todos leem, e quem atende o setor, pela `setoresQueAtende`, mais quem já escreveu ali, é avisado), e a **conversa direta** com cada colega, que **só os dois veem, nem a gestão** (o id `dm_{uid}_{uid}` é conferido nas regras). Junto do texto vai: o **retrato da conversa** de um contato (nome, número, setor, assunto, situação, etiquetas, a leitura da IA, a última mensagem e a observação, como estava na hora; **Abrir conversa** só para quem atende o setor dela, e só manda quem vê a conversa, conferido com `veSetor`); um **contato** da base de nomes ou um celular com DDD (Abrir conversa, **Chamar**, que abre a Nova conversa preenchida por `/conversas?chamar=NUMERO&nome=`, e Copiar número); ou um **arquivo ou foto** de até 20 MB no Storage em `chat-interno/{chatId}/`. Quem escreveu **muda o texto** (fica "editada") e **apaga** ("Mensagem apagada", o anexo e o arquivo saem). No painel do contato, **Mandar no chat interno** abre o chat com a conversa anexada. Contador de não lidas no menu e em cada linha, o "plim" e a notificação com o sistema aberto (mesma chave de Avisos no aparelho, nunca para o chat aberto) e push com ele fechado. **Só o servidor grava** (`/api/chat-interno`); o navegador só lê, sem índice composto. Regras em `dominio/chat-interno.ts` (prova em `testes/chat-interno.ts`), servidor em `src/lib/chat-interno.ts`; `firestore.rules` e `storage.rules` provadas no emulador e publicadas com o deploy. Passo a passo: `docs/chat-interno.md`. |
| 09/12/2026 | **Grupos, áudio, fotos e vários arquivos no chat interno** (pedido do cliente: "a opção de criar grupos, também poder mandar áudio ali por dentro... poder subir arquivos, tirar foto, porque a gente manda comprovantes"). **Grupo** (`grupo-{id sorteado}`): **só quem está em `membros` vê, nem a gestão**; como o id não diz quem está, as regras do banco e do Storage leem o próprio documento do grupo (`membroDoGrupo` em `firestore.rules` e `storage.rules`). Na lista, entre Canais e Pessoas, com **Novo grupo** (nome até 50 letras, até 30 pessoas). Quem está no grupo muda o nome e põe gente; **tirar é de quem cuida do grupo** (quem criou; se sai, passa para o próximo; se saiu da equipe, qualquer um tira); sair, qualquer um. Cada mudança vira uma linha no meio do grupo (mensagem com `sistema: true`), e quem entra é avisado no aparelho e ganha o número de não lidas. Tudo pelo servidor numa transação (`mexeNoGrupo`, ação `grupo` em `/api/chat-interno`), com as regras puras em `planoDoGrupo` (`dominio/chat-interno.ts`). **Áudio:** com a caixa vazia o botão vira microfone, o mesmo gravador da conversa (`useGravador`); sai ao terminar, com a duração (`arquivo.duracao`) no player e na lista ("🎤 Áudio (0:12)"). **Arquivos:** até 10 de uma vez (cada um numa mensagem, o texto vai com o primeiro), colar print (Ctrl+V) e arrastar para dentro; **Tirar foto** abre a câmera de trás, só no celular e no tablet. A prova das regras do Storage entrou em `npm run test:regras` (`testes/regras-storage.mjs`). Passo a passo: `docs/chat-interno.md`. |
| 09/12/2026 | **O aplicativo instalado não sai mais sozinho da conta, e a barra de escrever fica presa embaixo no celular** (pedido do cliente: "o meu PWA às vezes fica saindo, fica meio bugado" e "segure a barra de escrever fixa embaixo para não ficar subindo"). O sistema instalado na tela de início (`display-mode: standalone`, ou `navigator.standalone` no iPhone) conta como "Continuar conectado": entra direto até tocar em Sair, porque o celular fecha o aplicativo por trás e o login "só desta aba" se perdia. Na entrada pelo aplicativo a caixa some e fica a frase; quem já estava logado no aplicativo passa a ficar guardado no aparelho (`ficaConectado` e `loginVale` em `dominio/sessao.ts`, `appInstalado` em `firebase/sessao-aparelho.ts`). Refina a decisão de 26/11 só no aplicativo; no navegador nada mudou. **Teclado:** a casca tem a altura e o topo da área que se vê (`visualViewport`, em `componentes/area-visivel.tsx`), a página nunca rola, só as listas; escrevendo, as abas de baixo saem; a lista de mensagens rola só por dentro e fica no fim quando encolhe (`componentes/fica-no-fim.ts`), na conversa e no chat interno. |
| 11/12/2026 | **A Nova conversa manda o modelo mesmo com o aluno em outro setor** (pedido do cliente: "como vamos mandar o link da aula online se a pessoa estiver conversando com o suporte ou outro... a recepção tem que estar autorizada para conseguir mandar mensagem a qualquer momento para o aluno, mesmo que esteja em outro setor"). Antes, o número com conversa num setor que a pessoa não atende era recusado. Agora o modelo sai e entra naquela conversa, que **continua com o setor dela** (nada é tirado de quem atende; refinado no mesmo dia, abaixo: vale quando quem chama é a Recepção, e quem chama de um setor específico traz a conversa); a tela não abre a conversa e avisa "Modelo enviado. A conversa continua com o Suporte, e a resposta do aluno chega lá". Vale para todo mundo que tem o botão Nova, e para o Chamar do cartão de contato. Mandar modelo não mostra nada da conversa: ver e escrever livre nela continua sendo de quem atende o setor (`veSetor`), e as regras do Firestore não mudaram. Rota `/api/conversas/nova` (`foraDaLista`). Passo a passo: `docs/atendimento-automatico.md`, seção Nova conversa. |
| 11/12/2026 | **A tela percebe quando sai versão nova e se atualiza** (o Nathan viu "Não consegui enviar agora" com o modelo saindo de verdade: o aplicativo dele estava aberto desde antes da publicação, e a tela antiga não entendeu a resposta nova do servidor). Desde 09/12 o aplicativo instalado fica aberto e conectado por dias, então a casca pergunta a versão no ar (`/api/versao`, o commit da publicação, sem login) ao abrir, a cada 5 minutos e ao voltar para a frente, e compara com a da tela (`NEXT_PUBLIC_VERSAO`, posta no build por `next.config.ts` a partir de `VERCEL_GIT_COMMIT_SHA`). Ficou para trás: faixa "Saiu uma versão nova do sistema" com **Atualizar**, e se o sistema ficou 1 minuto ou mais em segundo plano, recarrega sozinho ao voltar. Na máquina de quem programa (sem commit) não faz nada. Tela em `componentes/nova-versao.tsx`. **Toda mudança no formato de resposta de uma rota pensa na tela antiga**, que ainda pode estar aberta até perceber a versão nova. |
| 11/12/2026 | **Quem chama pela Nova conversa de um setor específico traz a conversa para o setor, e a resposta ao modelo vai para quem chamou mesmo no dia seguinte** (pedido do cliente: "o Natan mandou, só que a conversa foi parar na recepção. Quando é um setor específico que envia, não dá pra ficar no setor?"). A conversa de quem já falou com a escola quase sempre está encerrada, e a encerrada fica na Recepção: o modelo saía e a resposta caía na Recepção. Agora, número que já tem conversa vai para o setor escolhido na Nova conversa quando ele é Financeiro, Coordenação, Coordenação Kids ou Suporte, com o recado "Natan chamou pelo modelo e passou a conversa para a Coordenação", sem aviso no WhatsApp de ninguém e sem o "encaminhada" para o aluno; quando é a Recepção, a conversa fica onde está (o link da aula online para quem está com o Suporte). Regra em `setorDaChamada` (`dominio/contato.ts`, prova em `testes/contato.ts`). **Conversa parada não recomeça pelo menu quando a última fala foi um modelo da equipe** (`recomecaAtendimento`, campo `conversas.modeloEm`, gravado por `gravaSaidaDaEquipe`): vale para todo modelo mandado pela equipe; o material dos Disparos não passa por ali. A resposta da rota ganhou `trouxe` (o setor com artigo, `SETOR_COM_ARTIGO` em `dominio/acessos.ts`), que a tela antiga ignora. As regras do Firestore não mudaram. Passo a passo: `docs/atendimento-automatico.md`, seção Nova conversa. |
| 15/12/2026 | **Disparos: o Enviar agora manda também qualquer modelo aprovado, sem PDF** (pedido do cliente: "quero também poder mandar disparo sem precisar ser o PDF"; "quero mandar aviso das férias"). Em Disparos, Enviar agora, **O que vai**: Material em PDF (o de sempre) ou **Aviso por modelo aprovado**, que lista os mesmos modelos que a conversa manda (`modelosParaEnviar`); para as férias, **Recesso da escola**. A tela pede só os campos iguais para todos; o primeiro nome é o de cada um que recebe (no Kids, o responsável). O servidor confere de novo a aprovação e os campos (`mensagemDoPedido`) e guarda o texto e os valores no disparo (`disparos.mensagem`, sem `arquivo`), para os lotes e o relógio mandarem o mesmo texto; cada envio entra na conversa com o texto e os botões, com `disparoId`. O envio de sábado continua só com PDF. Regras em `dominio/disparos.ts` (`mensagemDoDisparo`, `valoresDoEnvio`, `textoDoEnvio`), prova em `testes/disparos.ts`. As regras do Firestore não mudaram. Passo a passo: `docs/disparos.md`, seção Aviso por modelo aprovado. |
| 27/11/2026 | **A semana inteira cabe na tela, com os dias bem separados** (pedido do cliente: "só consigo ver de segunda a quinta na minha tela... tem que ser adaptativo conforme cada tela, mas tem que visualizar a semana inteira" e "uma separação maior entre os dias"). Na Semana do computador as larguras dos dias encolhem na mesma proporção até caber no espaço que a tela dá (`largurasQueCabem`, medido ao vivo), o dia mais cheio continua o mais largo, e o bloco que fica estreito mostra menos (`tamanhoDoBloco`: inteiro, fino ou mínimo, só a aula; o professor fica na cor, no passar o mouse e no modal). Borda de 4px entre os dias. Substitui o "o dia alarga para caber, rola de lado" de 26/11. |
| 27/11/2026 | **O primeiro login não volta mais para a tela de entrar** ("dá erro no primeiro login, tem que fazer 2 vezes"). Entre o login e a leitura do perfil a sessão ficava "fora", e a casca mandava de volta para entrar; agora fica "carregando" (`sessao.tsx`). Reproduzido 3 de 3 no emulador antes e conferido depois. |
| 03/12/2026 | **A tela de entrar ganhou capa** (pedido do cliente: "faça uma capa mais bonita pra quando entra aqui"). No computador, um cartão laranja grande à esquerda com a logo, "Nexus Chapecó", a frase da central, os desenhos de escola em branco, o anel da marca e um pedacinho do sistema em uso (duas bolhas, a conversa passada para o Financeiro com o setor avisado e a etiqueta da Recepção; só enfeite, o leitor de tela pula; a frase e a vitrine falam só de conversa, porque o sistema é só do atendimento), e o login à direita, direto no fundo, com saudação pela hora ("Bom dia!", `saudacaoDaEntrada` em `dominio/sessao.ts`), ícone nos campos, botão de mostrar a senha e "Esqueceu a senha? Fale com a administração". No celular, a faixa laranja em cima e o login num cartão por cima dela. O laranja da capa é mais fundo que o da marca para o branco ler (medido no print, 4,4:1 a 5,8:1 atrás de cada texto) e é o mesmo nos dois temas. Em tela baixa a vitrine encolhe e, abaixo de 680px de altura, some. O login em si não mudou. |
| 26/11/2026 | **O aviso no WhatsApp de quem recebe a conversa nunca vai para a administração nem para a gestão** (pedido do cliente: "quando é encaminhado pro financeiro, vem pro meu número. Eu quero que vá pro número do Jaziel"). Quem é admin ou gestor marca todos os setores para ver as conversas, não para ser avisado. Regra em `recebeOAviso` (`dominio/automatico.ts`), usada no envio e na lista "Quem recebe". (Refinada em 03/12/2026, "A equipe": o aviso passou a ser escolha por pessoa, e o Jaziel, administrador, recebe o do Financeiro; quem nunca escolheu segue esta regra.) |
| 26/11/2026 | **Cada pessoa tem um bonequinho, que dá tchau quando o sistema abre** (pedido do cliente: "um avatar, como se fosse um emojizinho de cada usuário, para conseguir colocar cabelo", "aparecendo bem lá embaixo discreto" e "o bonequinho dando tchau em tela grande quando abre o sistema"). Desenho nosso em SVG (`componentes/avatar.tsx`), montado em Configurações, Seu bonequinho (pele, cabelo, cor do cabelo, roupa, fundo, barba, óculos) e gravado em `perfis/{uid}.avatar`; quem não montou ganha um padrão tirado do nome (`dominio/avatar.ts`, prova em `testes/avatar.ts`). Fica no rodapé do menu no lugar da inicial. O tchau (`componentes/tchau.tsx`) aparece uma vez por pessoa a cada vez que o sistema abre no navegador, por menos de 3 segundos, sem pegar clique; desliga no próprio bonequinho. |
| 21/11/2026 | **Horário de atendimento no atendimento automático** (pedido do cliente: "o atendimento tem que estar funcionando 100% já"). Segunda a sexta, 8h às 12h e 13h30 às 21h30; sábado, 9h às 12h; domingo fechado; editável por dia em Configurações e **ligado** por padrão (exceção ao "nasce desligado", pedido explícito). Fora do horário os botões funcionam igual e a IA avisa que a equipe está fora, diz quando volta ("amanhã às 8h") e pede para a pessoa já explicar o que precisa; conversa que já está com a equipe leva um aviso por fechamento, e só se ninguém da equipe falou depois que fechou. As 2 h para devolver à Recepção contam só horário de atendimento. Conversa parada há 12 h, sem o contato esperando resposta, recomeça pelo menu. Consulta do atendimento que depende de índice composto tem reserva sem índice (`firebase/indice.ts`): foi um índice faltando que calou o menu. Passo a passo: `docs/atendimento-automatico.md`. |
| 21/11/2026 | **Assunto resolvido pergunta "posso te ajudar em mais alguma coisa?" com botões; encerrar diz do que se tratou** (pedido do cliente: "se o assunto foi resolvido sempre pedir se precisa ajudar em algo mais com opção de botão; se a pessoa disser que não já encerra na hora"). Botões Não, era só isso (encerra na hora) e Sim, outra coisa (volta ao menu); sem resposta, encerra aos 15 min sem follow-up. Vale para agradecimento (a IA lê 2 min depois, se ninguém do time respondeu), dúvida do financeiro respondida e aula confirmada pelo Minhas aulas. Substitui a "despedida curta" de 18/11. Follow-up aos 15 min e encerramento aos 30, educados e rápidos, citando o assunto; encerrar na mão manda aviso claro com o assunto. Reserva sem IA usa `{sobre}` (o assunto que o contato escreveu por último). IA sem saldo ou com chave recusada vira alerta grave na saúde (`iaConta`). Texto salvo igual a um padrão antigo segue o padrão novo. |
| 21/11/2026 | **Passar a conversa de setor avisa o contato numa mensagem curta** (pedido do cliente). "{primeiro_nome}, tua conversa foi encaminhada para {setor}. Logo alguém te responde por aqui."; fora do horário, diz quando a equipe volta. Só com a janela de 24 horas aberta; texto e chave em Configurações, Atendimento (nasce ligada). Figurinha do setor foi feita e descartada no mesmo dia: o cliente quis só a mensagem, "mais profissional". |
| 21/11/2026 | **Os modelos de mensagem nascem no sistema e vão sozinhos para a Meta** (pedido do cliente: "pode criar pra mim direto"). A biblioteca de 32 modelos (40 desde 03/12/2026, 61 desde 08/12/2026; aulas, marcação, reposição, provas, financeiro, contrato, Kids para o responsável, chamar, urgente, retomar, aniversário, o aviso à coordenação e os dois lembretes da agenda) mora em `dominio/modelos.ts`; o relógio de hora em hora cria o que falta e anota a situação em `templates`. Apagado na Meta não volta sozinho. Texto aprovado não se edita: muda o nome. Na conversa só aparece o que a Meta aprovou, e o texto gravado vem do banco, não do navegador. |
| 21/11/2026 | **Foto, áudio, vídeo e documento nos dois sentidos, e aviso de mensagem nova** (o que faltava antes de divulgar o número). O que chega é baixado da Meta para o Storage, na pasta da conversa; o que sai sobe do navegador para o Storage e o servidor manda. Áudio gravado no Chrome (WebM) é reembalado em OGG no servidor, sem ffmpeg e sem recodificar. O aviso vai para quem é do setor da conversa e só quando ela está com gente: som e notificação com o sistema aberto, e push pelo Firebase Cloud Messaging com ele fechado (no iPhone, só instalado na tela de início). O push precisa da chave de Web Push do Firebase em `NEXT_PUBLIC_FIREBASE_VAPID_KEY`. Passo a passo: `docs/midia-e-avisos.md`. |
| 21/11/2026 | **A agenda de aulas mora no sistema** (pedido do cliente, com o ELLO como referência do que a escola usa hoje). Agendamento = uma aula num horário, um professor e vários alunos; status é da aula, presença, observação e notas são de cada aluno (subcoleção). Calendário com FullCalendar 7 (mês, semana, dia, 7h30 às 21h30), cor do professor no bloco, bolinha de status, selo do WhatsApp, alerta de presença. Bloqueio é tipo próprio, nunca aula falsa. Professor é a equipe (`perfis`, papel professor ou "dá aula"), não cadastro novo. Conflito avisa e só a administração passa por cima. Lembrete da véspera por modelo com Confirmar e Remarcar, resumo com IA no servidor, relatório com CSV e log de tudo. Professor só lança status e presença das aulas dele, também nas regras do Firestore. Passo a passo: `docs/agenda.md`. |
| 21/11/2026 | **A conversa e a agenda se falam** (pedido do cliente: "que fique um atalho no WhatsApp para já agendar um horário, para já confirmar, que fica tudo interligado"). O painel do contato mostra o aluno e as aulas dele, e um atalho na caixa de escrever confirma, remarca, agenda a próxima e avisa sem sair da conversa. O aviso nunca sai sozinho: vai para a caixa de escrever, ou abre o modelo aprovado preenchido com a janela fechada. Conversa nova se liga ao aluno pelo telefone dele ou do responsável, com ou sem o 9. No atendimento automático, **"Minhas aulas" passa a mostrar a próxima aula da agenda** com Confirmar presença, Remarcar e Falar com a recepção (refina a decisão de 18/11: sem aula marcada, ou no botão da recepção, segue para a Recepção); dia e hora vêm do banco, nunca da IA. Da agenda, cada aluno da aula abre a conversa dele, e "Ver na agenda" abre o calendário filtrado no aluno. Passo a passo: `docs/agenda.md`, seção Na conversa. |
| 21/11/2026 | ~~**Os alunos vêm da planilha do Google que a escola já mantém**~~ Adiada no mesmo dia, abaixo: a lista mora no sistema e a ligação com o Google ficou pronta e recolhida na tela. (Pedido do cliente: "tem como puxar aquela planilha para dentro do sistema?"). A planilha continua sendo onde a escola mexe; o sistema lê com a conta de serviço do Firebase (a escola compartilha a planilha com ela como leitor e liga a API do Google Sheets), reconhece as colunas pelo nome com ajuste na tela, mostra o que vai mudar antes de importar e acompanha de hora em hora. As conversas sem aluno se ligam pelo telefone. Célula vazia não apaga nada e aluno que sumiu da planilha não é desativado sozinho. Tela Alunos (menu Escola) com ativos, inativos e CSV. Passo a passo: `docs/alunos-planilha.md`. **Ajustado no mesmo dia à planilha de marcação da escola (aba ATIVOS):** COD é a chave; a coluna "yes" vira situação (ativo, trancado, off, obs) mais marcação da semana seguinte (quem não marcou aparece na hora, que é o gargalo 2); BOOK é quebrado em nível, tipo e professor; o horário fixo escrito à mão vira dia e hora. A aba não tem telefone: a conversa se liga pelo nome quando só um aluno bate, ou à mão com sugestão, e o número fica guardado no aluno. |
| 21/11/2026 | **A planilha de alunos mora no sistema** (pedido do cliente: "quero deixar planilha pra depois, quero criar uma interna dentro do sistema puxando os dados que já tem"). Tela Alunos com a planilha editável nas colunas da aba ATIVOS (COD, nome, yes como Marcou, situação, horário, BOOK, modalidade, classificação, App, Nex-IA, falta de livro, contrato, telefone, responsável, observação): clique ou digite na célula, Enter desce, Tab vai ao lado, setas andam. Cada célula grava os mesmos campos da importação (BOOK vira nível, tipo e professor; horário vira dia e hora). Na planilha interna apagar é apagar; código repetido não passa; ~~ninguém é apagado, sai por Situação~~ (desde 24/11 dá para apagar de vez, abaixo). A carga inicial é o arquivo que a escola já tem (Excel ou CSV), lido no navegador e conferido antes de gravar; reimportar não duplica. **Começar a semana nova** guarda quem marcou e quem não marcou (coleção `semanas`, só o servidor) e desmarca a coluna Marcou dos ativos, como a escola fazia apagando os "yes". Passo a passo: `docs/alunos-planilha.md`. |
| 21/11/2026 | **A mensagem da equipe sai assinada** (pedido do cliente): o nome de quem envia em negrito em cima do texto, no WhatsApp. Cada pessoa escolhe como o nome aparece (Configurações, Sua assinatura); a gestão liga e desliga (Atendimento) e nasce ligada. Vale para texto, legenda e mensagem programada; modelo aprovado sai sem assinatura. |
| 21/11/2026 | **Todo horário da agenda é clicável** (pedido do cliente). Clique ou toque no horário abre a aula nova, inclusive em cima de um bloqueio (a conferência de conflito avisa); o nome do bloqueio abre o bloqueio; no mês, o dia abre o dia. |
| 18/11/2026 | **O telefone do contato não se edita na tela.** Ele é a chave que casa a conversa com o que a Meta manda. Nome, foto e observação se editam; telefone novo é conversa nova. |

## 3.2 O que já está de pé no atendimento (18/11/2026)

- **Painel do contato**: foto, nome e observação do time editáveis, etiquetas, passar
  para qualquer setor (deixa recado na conversa), **tempo de aguardo** (vermelho depois
  de 30 minutos), tarefas ligadas à conversa e a fila de mensagens programadas.
- **Mensagem programada**: a equipe escreve agora e marca a hora. A fila é a coleção
  `agendadas`; quem envia é `/api/cron/agendadas`, chamada de dez em dez minutos pelo
  `vercel.json` com o `CRON_SECRET`. **A janela de 24 horas é conferida na hora de SAIR**,
  não na hora de programar: se ela fechou no caminho, a mensagem não vai calada, fica
  marcada com o motivo e o time decide se manda um modelo.
- **Triagem que abre tarefa**: `src/lib/dominio/triagem.ts` soma sinais por assunto
  (cancelamento pesa mais que matrícula, senão "cancelar minha matrícula" viraria lead
  novo) e `recebimento.ts` abre o cartão no quadro certo. Prova em `testes/triagem.ts`:
  `node --experimental-strip-types testes/triagem.ts`. **Rodar antes de mexer nos sinais.**
  `config/atendimento.abreTarefaNaTriagem = false` desliga sem deploy.
- **Os filtros da lista**: situação fica à vista numa fileira só (Todas, Não lidas,
  Retornos, Encerradas) e setor e assunto moram no funil ao lado da busca, para poderem
  ser combinados com qualquer situação. A lista de assuntos do funil se monta do que
  existe nas conversas, não de uma lista fixa. O cabeçalho mostra quantas conversas o
  filtro deixou, que é a leitura do resultado.
- **O relógio da tela** é `useAgora()` (`src/componentes/relogio.ts`), fonte externa que
  anda a cada meio minuto. Ler a hora no corpo do componente não é permitido pelas regras
  novas do React, e no servidor ela é outra: antes da hidratação devolve zero, e quem usa
  trata como "ainda não sei a hora" em vez de mostrar 1970.
- **Atendimento automático**: as regras são puras em `src/lib/dominio/automatico.ts`
  (configuração, roteamento, relógio, textos para a IA) e provadas em
  `node --experimental-strip-types testes/automatico.ts`. **Rodar antes de mexer nas
  regras.** Quem fala com banco, Meta e IA é `src/lib/whatsapp/automatico.ts`; a IA mora
  em `src/lib/ia/claude.ts` (saída estruturada, esforço baixo, texto de reserva quando
  falha). A configuração é `config/automatico`, editada na seção de Configurações com
  área de teste que não envia nada. Histórico importado do celular nunca dispara nada.
  O horário de atendimento é puro em `src/lib/dominio/horario.ts` (fuso de Chapecó),
  provado em `node --experimental-strip-types testes/horario.ts`. **Consulta nova no
  caminho do atendimento que pede índice composto vai por `comReserva`**
  (`src/lib/firebase/indice.ts`), com uma leitura simples de reserva.
  Passo a passo para ligar: `docs/atendimento-automatico.md`.

- **Modelos de mensagem** (21/11/2026): a biblioteca é `src/lib/dominio/modelos.ts`,
  provada em `node --experimental-strip-types testes/modelos.ts` (**rodar antes de mexer
  em qualquer texto**: a prova confere as regras da Meta). Quem fala com a Meta é
  `src/lib/whatsapp/modelos.ts`, chamado por `/api/cron/modelos` de hora em hora e pelo
  botão "Conferir com a Meta" (`/api/whatsapp/modelos`). Na conversa, o botão de modelo
  fica ao lado do relógio e vira o principal quando a janela fecha. Modelo criado na tela
  (03/12/2026) passa pelas mesmas regras (`modeloDoRascunho`, `problemasDoRascunho`) e
  guarda título, grupo e campos em `templates.proprio`; **quem mexer em `situacaoDaMeta`
  ou na conferência leva o `proprio` junto**, senão a conversa perde os nomes dos campos.
  Passo a passo e os textos: `docs/modelos-de-mensagem.md`.

- **Disparos** (03/12/2026; listas do Excel, sábado e pastas desde 04/12): listas de
  contatos próprias (sem a planilha de marcação) e o material da semana em PDF pelo modelo
  `material_semana`. Regras puras (contatos, leitura do Excel, plano da importação, para
  que número vai, lotes, sábado, semanas) em `src/lib/dominio/disparos.ts`, provadas em
  `node --experimental-strip-types testes/disparos.ts` (**rodar antes de mexer em quem
  recebe, no telefone, no Excel, no sábado ou nos lotes**); o Excel sai por `escreveXlsx`
  em `dominio/xlsx.ts`; servidor em `src/lib/disparos.ts` (cria, manda o lote com trava,
  grava na conversa, programa e dispara o sábado), rota `/api/disparos`, e o relógio
  `/api/cron/disparos` (de 2 em 2 min) cria o disparo do sábado (`disparaSabado`) e
  termina o que parou no meio (`continuaDisparos`). Desde 15/12/2026 o Enviar agora também manda
  qualquer modelo aprovado sem PDF (`disparos.mensagem`, `mensagemDoDisparo`); o sábado
  segue só com PDF. A programação é `config/disparo_sabado`,
  escrita só pelo servidor; um sábado nunca sai duas vezes (a semana é marcada numa
  transação e o disparo leva `sabado`). Modelo
  com cabeçalho (`cabecalho: 'documento'`) fica fora de `modelosParaEnviar` e sobe com
  arquivo de exemplo (`exemploDoArquivo` em `whatsapp/modelos.ts`). Mensagem com
  `disparoId` não conta no Painel. Passo a passo: `docs/disparos.md`.

- **Respostas rápidas, emojis e figurinhas** (04/12/2026): o "/" da caixa de escrever,
  o cadastro e o `{primeiro_nome}` em `src/lib/dominio/respostas.ts`, provados em
  `node --experimental-strip-types testes/respostas.ts`; emojis (busca, recentes, pôr no
  cursor, só emoji grande) em `dominio/emojis.ts`, com os dados gerados em
  `dominio/emojis-dados.ts` por `scripts/gera-emojis.mjs` (não editar à mão), e
  figurinhas (cabeçalho do WebP, regras da Meta, encaixe no quadrado) em
  `dominio/figurinhas.ts`, os dois provados em
  `node --experimental-strip-types testes/emojis.ts`. Telas em
  `componentes/respostas-rapidas.tsx` e `componentes/emojis.tsx`; quem grava a lista e
  a coleção é `/api/respostas` e `/api/figurinhas`; a figurinha sai pela rota de envio
  (`figurinha: { caminho }`), e a mensagem leva `figurinha: true`. Passo a passo:
  `docs/respostas-emojis-figurinhas.md`.

- **Chat interno** (09/12/2026): canais, conversa direta, grupos (`planoDoGrupo`), quem
  lê, quem é avisado, o retrato da conversa, o cartão de contato, o arquivo e o áudio, a
  prévia e as não lidas em
  `src/lib/dominio/chat-interno.ts`, provados em
  `node --experimental-strip-types testes/chat-interno.ts` (**rodar antes de mexer em
  quem lê ou quem é avisado**); servidor em `src/lib/chat-interno.ts` (rota
  `/api/chat-interno`), leitura ao vivo em `dados/chat-interno.ts`, tela em
  `componentes/chat-interno.tsx`, contador e som em `componentes/chat-aviso.tsx`.
  Coleção `chats` (resumo e `naoLidas` por pessoa) com a subcoleção `mensagens`; as
  regras separam `get` (pelo id do chat; no grupo, lendo o próprio chat) de `list`
  (`publico` ou `membros`), e `npm run test:regras` prova as duas e o Storage. Passo a
  passo: `docs/chat-interno.md`.

- **Mídia e avisos** (21/11/2026): regras em `src/lib/dominio/midia.ts` e
  `src/lib/dominio/ogg.ts`, provadas em `node --experimental-strip-types testes/midia.ts`
  (com uma gravação real do Chrome em `testes/amostras/`); a tela em
  `componentes/midia.tsx`. Quem recebe aviso e quando: `src/lib/dominio/avisos.ts`,
  provado em `testes/avisos.ts`; push em `src/lib/avisos.ts`, aparelhos em
  `dispositivos` (só o servidor grava, por `/api/avisos`), notificação em
  `public/aviso-sw.js`. O sistema é instalável (`app/manifest.ts`). Passo a passo:
  `docs/midia-e-avisos.md`.

- **Agenda** (21/11/2026): regras puras em `src/lib/dominio/agenda.ts`, provadas em
  `node --experimental-strip-types testes/agenda.ts` (**rodar antes de mexer em conflito,
  recorrência ou permissão**); semente fictícia em `dominio/agenda-exemplo.ts` (a mesma
  da demonstração e do botão de dados de teste); gravação em lote com log em
  `src/lib/dados/agenda.ts`; telas em `componentes/agenda/`; servidor (lembrete,
  resposta aos botões, resumo) em `src/lib/agenda-servidor.ts`. A resposta Confirmar ou
  Remarcar do lembrete é tratada em `recebimento.ts` antes da triagem e do atendimento
  automático. Passo a passo e a virada: `docs/agenda.md`.
  **A Semana e a Grade** (24/11/2026; faixas da escola desde 26/11): a Semana (padrão,
  faixas da escola, todas as aulas, sem "+N", aula longa com continuação) em
  `componentes/agenda/semana.tsx`, a Grade em `grade.tsx`, o Mês (contagem
  por dia) e o Dia no FullCalendar em `calendario.tsx`; as contas da tela (colunas,
  encaixe, altura das linhas, células da Semana, contador, nomes curtos, tinta do
  professor) em `dominio/agenda-grade.ts`, provadas em
  `node --experimental-strip-types testes/agenda-grade.ts` (**rodar antes de mexer na
  Grade ou na Semana**); o dia fechado é `DIAS_FECHADOS` em `dominio/agenda.ts`. O
  arraste que troca o professor passa por `remarca` e `confereRemarcacao` em
  `dados/agenda.ts` (`NovoLugar` com `professorId`).

- **Planilha de alunos** (21/11/2026, refeita em 24/11): a marcação em `/alunos` e o
  cadastro em `/cadastros`, as duas pela mesma planilha (`componentes/alunos-grade.tsx`,
  colunas redimensionáveis, número da linha que seleciona), com as colunas de cada uma, o
  que cada célula grava, a ficha de cadastro, a semana da marcação e quem sai das aulas
  ao apagar em `dominio/alunos.ts` (prova em `testes/alunos.ts`). Apagar de vez:
  `dados/alunos.ts` (plano e lote). A lista ao vivo, o CSV e a barra de selecionados:
  `componentes/alunos-comum.tsx`. Cadastrar pelo contrato: `dominio/contrato.ts` e
  `dominio/docx.ts` (prova em `testes/contrato.ts`), leitura em `/api/alunos/contrato`. A carga vem de um
  arquivo lido no navegador (`dominio/xlsx.ts`, com o fflate; prova em `testes/xlsx.ts`)
  e passa pela mesma conferência e pelas mesmas regras da planilha do Google
  (`dominio/planilha.ts`: `confere` e `escritasDaImportacao`; prova em
  `testes/planilha.ts`), gravando num lote pelo `grava`. **Rodar as três provas antes de
  mexer nas colunas, no telefone, na situação ou nas células.** A semana nova e o
  histórico: `/api/alunos/semana`. A planilha do Google (para depois): leitura em
  `src/lib/planilha.ts`, rota `/api/alunos/planilha`, relógio `/api/cron/planilha`.
  Passo a passo: `docs/alunos-planilha.md`.

- **Quadros** (24/11/2026, com o jeito do Trello): regras puras em `dominio/quadros.ts`
  (prazo com hora e `estadoDoPrazo`, urgência, busca que acha arquivado, etiquetas do
  quadro, fundos, ordem das listas, cópia), provadas em
  `node --experimental-strip-types testes/quadros.ts`; a tela em `componentes/quadros.tsx`,
  o cartão em `cartao-aberto.tsx` e os painéis de fundo e etiquetas em `quadro-paineis.tsx`.
  O prazo é `AAAA-MM-DD` (vale até o fim do dia) ou `AAAA-MM-DDTHH:mm` (vale na hora).

- **Assinatura** (21/11/2026): regras em `dominio/assinatura.ts` (prova em
  `testes/assinatura.ts`), servidor em `whatsapp/assinatura.ts`, usada pela rota de envio
  e pela fila de programadas. O texto gravado na conversa fica sem a assinatura; o nome
  usado vai em `mensagens.assinadaComo`.

- **A agenda na conversa** (21/11/2026): `componentes/aulas-na-conversa.tsx` (painel do
  contato e atalho da caixa de escrever), com as regras puras em `dominio/agenda.ts`
  (próximas e últimas aulas, texto do aviso, modelo com a janela fechada, resposta do
  "Minhas aulas", sugestão da próxima aula) e por quem o número fala em
  `dominio/contato.ts`, provado em `node --experimental-strip-types testes/contato.ts`.
  O servidor acha a próxima aula de quem escreve em `agenda-servidor.ts`
  (`aulasDoContato`), e o destino `aulas` do menu mora em `whatsapp/automatico.ts`.

- **Provas do portal** (24/11/2026): permissões, leitura das respostas do portal (zod,
  estado desconhecido vira "desconhecido"), erros, link, mensagem, canal e o que cada
  prova deixa fazer em `dominio/provas-portal.ts`; o fluxo (vincular, consultar, liberar
  e enviar, reenviar) em `provas-portal/fluxo.ts`, com o portal, o registro e o
  WhatsApp injetados, provado com dublês em
  `node --experimental-strip-types testes/provas-portal.ts` (**rodar antes de mexer no
  fluxo, na trava ou nos códigos de erro**; a prova também confere os exemplos JSON e os
  vetores de assinatura do documento do contrato). O cliente HTTP do portal é
  `provas-portal/cliente.ts` (só servidor; `redirect: 'error'`, tempo de 10 s e 20 s,
  falha anotada em `falhou('portal')`); a assinatura, `provas-portal/assinatura.ts`; o
  Firestore e o WhatsApp de verdade, `provas-portal/servidor.ts`. Coleções:
  `provas_portal` (cada liberação e seus envios), `provas_portal_travas` (uma liberação
  por vez por prova; sem regra, só o servidor) e `provas_portal_log` (quem fez o quê; a
  gestão lê). A mensagem entra na conversa por `whatsapp/envio.ts` (`gravaSaidaDaEquipe`,
  o mesmo final da rota de envio) com `provaEnvio`, que a tela usa para mostrar entregue
  e lida. A tela é `componentes/provas-portal.tsx`. Um código de erro novo do portal só
  destrava a prova se entrar em `RECUSAS_DEFINITIVAS`; o resto fica sem confirmação.
  A página `/provas` antiga continua em construção e não é esta integração.

- **Saúde do sistema** (19/11/2026, depois de um dia com o servidor sem gravar e
  ninguém sabendo): o servidor anota em `config/saude` a última vez que cada parte
  andou (chamada da Meta, mensagem de contato, envio aceito, relógio, fila) e a última
  falha de cada uma (`src/lib/saude.ts`: `bate` e `falhou`). As regras do aviso são
  puras em `src/lib/dominio/saude.ts`, provadas em
  `node --experimental-strip-types testes/saude.ts`. A gestão vê uma faixa vermelha no
  topo de todas as telas quando algo grave parou, e a seção Saúde do sistema nas
  Configurações. A Meta calada se percebe pelo envio: todo envio aceito volta como
  "enviado" pelo webhook em segundos. A falha do próprio banco não se anota nele: a
  tela pergunta à rota pública `/api/saude`, que responde só uma palavra. Recusa do dia
  a dia (janela fechada, número sem WhatsApp) não vira alarme. **Toda rota nova que
  fala com a Meta, a IA ou o banco anota a falha com `falhou`, nunca só `console.error`.**

## 4. Arquitetura

```
Next.js (App Router) ──► Vercel
        │
        ├── Firebase Auth            (login da equipe, papéis por custom claim)
        ├── Cloud Firestore          (dados + tempo real no inbox e nos quadros)
        ├── Firebase Storage         (anexos, áudios, PDFs de prova)
        └── Rotas de API no Vercel   (tudo que usa segredo)
              ├── /api/whatsapp/webhook     recebe da Cloud API
              ├── /api/whatsapp/enviar      manda pela Cloud API
              ├── /api/whatsapp/conexao     confere e configura a conexão
              ├── /api/whatsapp/modelos     confere os modelos com a Meta, cria o que falta e o modelo feito na tela
              ├── /api/whatsapp/reagir      a equipe reage a uma mensagem do contato, como no WhatsApp
              ├── /api/conversas/*          encerrar, passar de setor (com aviso), excluir (gestão) e nova (chamar quem ainda não escreveu)
              ├── /api/disparos             o material da semana em PDF para as listas, de lote em lote, e a programação do sábado
              ├── /api/contatos             a base de alunos dá o nome das conversas (gestão) e a lista da Nova conversa (quem atende), achando o número com ou sem o 9
              ├── /api/respostas            a equipe cria, muda e apaga as respostas rápidas do "/"
              ├── /api/figurinhas           a equipe salva e tira figurinhas da coleção da escola
              ├── /api/chat-interno         o chat da equipe: mandar (texto, conversa, contato, arquivo, áudio), lida, mudar, apagar e os grupos
              ├── /api/avisos               liga o push do aparelho e manda aviso de teste
              ├── /api/automatico/testar    a IA escreve sem enviar, para testar
              ├── /api/saude                o servidor alcança o banco? (público, uma palavra)
              ├── /api/versao               qual versão está no ar (público), para a tela aberta de antes se atualizar
              ├── /api/agenda/*             lembrete, resumo com IA e dados de teste da agenda
              ├── /api/alunos/planilha      lê a planilha de alunos do Google, confere e importa (para depois)
              ├── /api/alunos/semana        começa a semana nova da marcação e guarda o histórico
              ├── /api/alunos/contrato      a IA lê o contrato do aluno para preencher o cadastro
              ├── /api/painel               os números do Painel do atendimento (gestão)
              ├── /api/provas/portal/*      provas do portal: estado, buscar e vincular aluno, provas, liberar e enviar, reenviar
              └── /api/cron/*               programadas, disparos (o sábado e o resto do lote), relógio do atendimento, modelos, leitura da IA (lembretes e planilha fora do vercel.json desde 03/12)
```

**Modo simulação** (23/11/2026): com a marca `nexus-simulacao` no navegador, `fonte.ts`
liga `modoSimulacao` (e `modoDemo`) e tudo vem da base em memória da demonstração, sem
usuário do Firebase. **Toda tela nova que chama o servidor ou o banco sem passar por
`fonte.ts` confere `modoDemo` antes** (ou depende de `usuario`, que é nulo na simulação).

**Tempo real:** as telas que mudam sozinhas (inbox, quadros, grade) usam `onSnapshot`
do Firestore direto do navegador, com as regras de segurança valendo. O servidor só
entra onde há segredo ou integração.

## 5. Papéis e acesso

| Papel | Vê |
|---|---|
| `admin` | tudo, inclusive configurações e equipe (Guilherme; Jaziel, que atende o Financeiro) |
| `gestor` | tudo da operação |
| `recepcao` | as conversas da Recepção e dos setores marcados para ela (desde 08/12/2026; a passada para outro setor some até voltar, mas a Nova conversa manda modelo para o aluno mesmo assim, desde 11/12/2026), Disparos e Configurações só na parte dela (conta, senha, assinatura, bonequinho, aparência, avisos e as respostas rápidas, que são da equipe toda); atende a Recepção e o que estiver marcado (Nadi e Naiuri; a Nadi, também o Suporte) |
| `coordenacao` | só as conversas dos setores marcados no perfil (Natan, Coordenação; Karina, Coordenação Kids) e Configurações só na parte dela |
| `professor` | nada desde 03/12/2026 (a agenda saiu do sistema); antes, só as aulas dele |

Desde 09/12/2026 o Chat interno é de `admin`, `gestor`, `recepcao` e `coordenacao`; a conversa direta só os dois leem e o grupo só quem está nele, nem a gestão. Desde 08/12/2026 só `admin` e `gestor` veem todas as conversas; abrir uma conversa só tira o "não lida" de quem atende o setor dela (`abrirMarcaLida`). Desde 03/12/2026 o Painel é só de `admin` e `gestor`, os Disparos são de `admin`, `gestor` e `recepcao`, e Quadros, Agenda, Alunos, Provas
e Cadastros estão desligados para todos (`MODULOS_DESLIGADOS`).

O papel vive no **custom claim** do Firebase Auth e também em `perfis/{uid}`, porque as
regras do Firestore leem o claim e a interface lê o perfil. Quem está `ativo: false`
não passa nas regras. Ninguém muda o próprio papel pela interface.
O login vale só enquanto a aba está aberta, a não ser que a pessoa marque "Continuar
conectado neste aparelho" na entrada (`dominio/sessao.ts`, desde 26/11/2026). No
aplicativo instalado na tela de início, fica conectado até tocar em Sair (desde 09/12/2026). Login novo
pede a senha da pessoa no primeiro acesso, e cada um muda a sua em Configurações, Sua
conta (desde 04/12/2026).

**Telas e dados andam juntos** (26/11/2026): `dominio/acessos.ts` decide as telas
(`modulosDoPapel`) e quais conversas cada um pede (`conversasQueVe`); o
`firestore.rules` confere o mesmo, e o Firestore recusa a consulta inteira quando ela
poderia trazer algo proibido. Então **toda consulta nova de quem não vê tudo vai já
filtrada** (conversas por setor, mensagens por `conversaId`, agenda do professor por
`professorId`). Prova das telas: `node --experimental-strip-types testes/acessos.ts`;
prova das regras no emulador: `npm run test:regras` (**rodar antes de mexer em
`firestore.rules`**, que sobe sozinho para o Firebase na próxima publicação, desde 08/12/2026). Login de quem já está na equipe nasce com o mesmo id do cadastro
(`/api/equipe`, ação `login`).

## 6. Design

**O sistema visual é o mesmo da Luz por Assinatura, com a paleta da Nexus** (decidido
em 17/11/2026). A fonte da verdade são os tokens no topo de `src/app/globals.css`; a
referência de origem é `docs/design-tokens.css` e `docs/modelo-visual.html` daquele
projeto. `docs/demonstracao.html` guarda a demonstração que validou o ARRANJO das
telas com o cliente, não as cores: aquelas foram substituídas.

- **Paleta: preto, laranja, branco e cinza.** O escuro (`--ink` `#141414`) é do rail.
  O laranja (`--solar` `#F6821F`) é a marca E o único acento forte: nada mais compete
  com ele. O resto é branco, cinza e as escalas de texto.
- **A única cor fora da paleta é o vermelho** (`--alert`), e só para prazo estourado e
  mensagem que não entregou. Não dá para dizer "deu errado" com cinza. **Dentro da
  conversa** valem as cores do WhatsApp (tokens `--balao-*`, `--wa-*`, `--visto`):
  verde da bolha e do enviar, bege do fundo, azul do visto. Fora da conversa, não.
  **Setor tem cor própria** (`.st-recepcao`, `.st-financeiro`, `.st-coordenacao`,
  `.st-kids`): etiqueta de cor cheia com ícone (`SetorTag` em `componentes/setor.tsx`),
  de propósito diferente da etiqueta de assunto, que é clarinha. Setor diz quem
  atende; assunto diz do que se trata.
- **Forma de aplicativo** (19/11/2026): cartão com canto de 18px e sombra leve em vez
  de borda, campo com 12px, botão, filtro e etiqueta em pílula, título de tela grande
  em Bricolage 800. No computador o inbox são três cartões soltos sobre o fundo; no
  celular o alto da lista é a faixa laranja (`--solar-hero`, escura o bastante para o
  branco ler em cima) e a barra de abas é branca, com a aba atual em laranja.
- **Marca** (19/11/2026): logo própria em 3D (`componentes/logo.tsx`): balão laranja com
  o N em relevo, borda de espessura, brilho de vidro, uma faixa de luz a cada 6 s e o
  ponto verde "ao vivo" pulsando, que é a outra exceção à paleta. A mesma logo parada é
  o ícone da aba (`app/icon.svg`). Aparece no menu, na entrada e na tela vazia da
  conversa, onde flutua. Profundidade com moderação: brilho de cima e sombra colorida
  no botão principal, na aba atual, no enviar e na etiqueta de setor.
- **Comemoração ao passar a conversa** (`componentes/festa.tsx`): cartão que salta em
  3D com o avatar de quem recebe, aviãozinho e confete, por menos de 2 s, sem pegar
  clique (`pointer-events:none`). As frases e quem recebe ficam em `dominio/festa.ts`,
  provadas em `node --experimental-strip-types testes/festa.ts`. Pessoa vai pelo nome
  sem artigo ("para Natan"), setor com artigo ("para o Financeiro"). Desliga por
  aparelho em Configurações, Aparência; quem pede menos movimento vê o cartão parado.
- **Rail escuro com os nomes das seções** à esquerda, agrupadas (Atendimento, Escola,
  Gestão), e a interface clara ao lado. **Até 1440px o rail recolhe sozinho**, com o
  ícone e o nome curto embaixo, porque a escola trabalha com a tela dividida (decidido
  em 18/11/2026). **Quem usa escolhe** (19/11/2026): botão "Recolher menu" / "Abrir
  menu" no próprio rail, e em Configurações, Aparência, automático, aberto ou
  recolhido, e escuro ou claro. A escolha fica no aparelho (`preferencias.ts`) e vira
  classe na casca (`menu-aberto`, `menu-recolhido`, `menu-claro`). O painel do contato se recolhe pelo "x" e volta pelo botão de dados no
  topo da conversa, e a escolha fica guardada no aparelho (`painel-recolhido.ts`);
  abaixo de 1180px ele vira gaveta; no celular o rail sai e entra a barra de abas
  embaixo. Classe de layout do inbox (`c-open`, `p-open`) sai do estado do React,
  nunca de `classList` na mão: o React reescreve o `className` e apaga.
- **Tipografia:** Bricolage Grotesque nos títulos e números grandes, com moderação;
  Instrument Sans no corpo; JetBrains Mono em todo dado numérico, sempre com
  `tabular-nums` (a classe `.num`). A exceção é a hora na bolha e na linha da lista,
  em Instrument Sans com `tabular-nums`, como no WhatsApp. As três entram por `<link>` no documento, como no
  modelo da LPA, porque `next/font` busca a fonte no build e a rede daqui não alcança
  o Google. A pilha de reserva vive dentro do próprio token, então
  `font-family:var(--fonte-display)` sozinho já basta.
- **Agenda** (21/11/2026): o bloco tem a cor do professor (escolhida em Cadastros,
  Professores; desde 24/11 suave no fundo e cheia na borda de 4px, com o texto pelo
  `textoSobre()` e um par de cores para cada tema, `.ag-tinta`) e a bolinha de status nas cores que o cliente pediu (azul agendado, verde
  confirmado, preto realizado, cinza cancelado, roxo remarcado); bloqueio é faixa cinza
  listrada. No gráfico de notas, as quatro habilidades usam os quatro primeiros tons da
  paleta de visualização, conferidos para daltonismo nos dois temas. São exceções à
  paleta só dentro da agenda e do relatório, como as cores do WhatsApp na conversa.
- **Tema claro, escuro ou automático.** O automático segue o aparelho; a escolha feita
  em Configurações vale por cima, pela classe `t-escuro` ou `t-claro` no `body`. O
  escuro é **um cinza grafite só, sem outra cor misturada** (24/11/2026, pedido do
  cliente: "o mesmo modo dark sem ser muito dark"; laranja e verde na conversa foram
  testados e descartados no mesmo dia): fundo `#3A3A37`, cartões `#484844`, menu `#222220`.
- Interface clara por padrão, porque o time usa isso oito horas por dia.
- A tela de atendimento tem o arranjo e o visual do WhatsApp (lista, conversa com
  bolhas verdes e brancas sobre o fundo bege, dados do contato) porque o time e os
  alunos já sabem ler isso. O papel de parede é desenho nosso (`--wall-desenho`). O
  emoji é o painel do WhatsApp (todos, por categoria, com busca; os dados são um arquivo
  nosso, sem biblioteca na tela), com a aba de figurinhas, e desde 04/12/2026 o botão
  aparece também no celular, por causa delas. Botão que ainda não faz nada não entra antes de funcionar; o clipe e
  o microfone entraram em 21/11/2026, quando passaram a mandar de verdade.

### Escrita da interface
Português brasileiro, tom direto, frase em caixa baixa. O botão diz o que acontece:
"Enviar prova", não "Confirmar". A ação mantém o mesmo nome do começo ao fim do fluxo.
Erro explica o que houve e como resolver. Tela vazia é convite para agir.
Não usar travessão.

## 7. Convenções de código

- TypeScript estrito. Nada de `any`.
- Nomes de coleção e campo em **português**, no singular do conceito (`alunos`,
  `conversas`, `mensagens`, `cartoes`, `provas`, `marcacoes`).
- Server Components por padrão; `'use client'` só onde há interação real.
- Lógica de negócio em `src/lib`, nunca dentro de componente.
- Toda escrita que precisa de segredo passa por rota de API com o Admin SDK. A chave
  de serviço nunca chega ao navegador.
- Regras do Firestore são a trava de verdade; esconder o item do menu não é acesso
  negado.

## 8. Ordem de construção

1. **Casca, login e papéis** ← comece aqui
2. Conversas (inbox) + motor de triagem
3. WhatsApp oficial com coexistência
4. Quadros
5. Provas
6. Agenda de aulas no sistema (no lugar da planilha, desde 21/11/2026)
7. Relatórios e configurações

## 9. Segredos

Nunca commitar chave. Tudo em `.env.local` (ver `.env.example`) e nas variáveis da
Vercel. `FIREBASE_SERVICE_ACCOUNT`, `WHATSAPP_TOKEN`, `GOOGLE_SERVICE_ACCOUNT` e
`ANTHROPIC_API_KEY` só existem no servidor. A planilha de alunos usa a conta do
`FIREBASE_SERVICE_ACCOUNT`; `GOOGLE_SERVICE_ACCOUNT` é opcional. O portal de alunos usa
`PORTAL_API_URL` (base https da API), `PORTAL_API_TOKEN` e `PORTAL_API_SEGREDO` (a
assinatura de cada pedido), só no servidor; quem entrega os dois últimos é o portal.
`META_APP_ID` (o id do app Nexus 1, não é segredo) é opcional: só entra se a Meta não
disser sozinha qual é o app na hora de subir o PDF de exemplo do modelo do Disparos.
