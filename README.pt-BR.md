# NEAR

Aplicativo de gestão de projetos inspirado no Linear. Roda neste computador ou em um servidor próprio, para uma equipe. A interface está em inglês. O código, a marca e os dados do NEAR são independentes da conta do Linear.

## Usar na nuvem

Com `NEAR_ORIGIN` definido, `node server/main.ts` serve a interface, a API e o MCP em uma só porta, atrás de um proxy com HTTPS. O guia de instalação, migração, contas e backup está em [deploy/README.md](deploy/README.md). O que muda em relação à versão local:

- Só entra quem recebeu um convite. Há limite de tentativas de login.
- O trabalho fica em equipes, e o NEAR abre a última usada.
- Cada pessoa cria chaves de acesso para os próprios agentes em **Settings → Integrations**. Elas seguem as permissões da pessoa.
- O GitHub é conectado pela conta original, em cada equipe, com um token de leitura do servidor.
- O servidor faz uma cópia diária do banco. O **Agent** não está disponível, porque usa o modelo da Apple.

O restante deste guia descreve a versão local.

## Instalar o app

- [Baixar para Mac](https://github.com/ggds12/near/releases/latest/download/NEAR-mac.dmg) (macOS 13 ou mais novo): abra e arraste o NEAR para Aplicativos.
- [Baixar para Windows](https://github.com/ggds12/near/releases/latest/download/NEAR-windows.exe) (64 bits): abra e o NEAR se instala sozinho.

Os instaladores ainda não têm a assinatura paga da Apple e da Microsoft, então o sistema pede confirmação na primeira vez. No Mac, tente abrir o NEAR e depois escolha **Abrir Mesmo Assim** em **Ajustes do Sistema → Privacidade e Segurança**. No Windows, escolha **Mais informações → Executar assim mesmo**.

Na primeira abertura, escolha **On this computer**, com dados só nesta máquina, ou **Join a NEAR server**, com o endereço do servidor ou o link de convite. Para mudar depois, use **Change Where NEAR Runs…** no menu NEAR.

- **Atualizações:** o app procura uma versão nova a cada minuto e baixa sozinho. Quando está pronta, o ícone no canto superior direito vira o botão **Update**, que reinicia o app. Quem não clicar recebe a versão nova na próxima abertura. Se uma versão não abrir, o app volta para a anterior.
- **Publicar uma versão:** envie para a `main` um commit que comece com `feat:` ou `fix:`. Depois que todos os testes passam, o GitHub publica a versão e os instaladores. Outros prefixos, como `docs:`, não publicam.
- **Servidor:** no modo servidor, a interface vem do servidor. O botão atualiza só o app, e a tela muda quando o servidor é publicado.
- **Dados:** ficam em `~/Library/Application Support/NEAR` ou `%APPDATA%\NEAR`, separados dos dados desta pasta. A pasta `backups` guarda uma cópia de antes de cada uma das últimas cinco atualizações.

## Abrir no T3 Code

No projeto **NEAR**, execute **Iniciar NEAR**. O servidor escuta apenas em 127.0.0.1. Cada conta tem um espaço pessoal. O menu no canto superior esquerdo alterna entre ele e as suas equipes e permite sair com **Sign out**.

- [Personal workspace](http://127.0.0.1:5184/) começa sem tarefas ou projetos. Em **Settings → Local members**, edite o perfil **Me** ou adicione perfis locais.

### App para macOS a partir desta pasta

Execute `npm run desktop` e abra `desktop/build/NEAR.app`. Para deixá-lo no Dock, mantenha o ícone depois de abrir. O app usa o servidor que já estiver ligado ou inicia um próprio, encerrado ao sair. Se o T3 Code estiver usando esse servidor, ele também para ao fechar o app.

- O app depende desta pasta do projeto e do Node.js instalado. Se mover a pasta ou atualizar o Node por outro caminho, gere o app novamente. Ele é assinado só para este Mac e não serve para distribuição.
- A sessão é separada do navegador. Entre com a mesma conta. Links externos abrem no navegador padrão.

### App para Windows a partir desta pasta

Com o Node.js 26 instalado, execute `npm ci` e depois `npm run desktop`. O comando cria o atalho **NEAR** na Área de Trabalho e no Menu Iniciar. Ele inicia o servidor sem janela de terminal, abre o NEAR em uma janela própria do Microsoft Edge e encerra o servidor ao fechar. Para usar outro navegador baseado em Chromium, defina a variável `NEAR_BROWSER` com o caminho do executável.

- O atalho depende desta pasta e do Node.js. Se mover a pasta ou atualizar o Node por outro caminho, execute o comando novamente.
- A sessão é separada do navegador, em `%LOCALAPPDATA%\NEAR`. Os dados continuam em `.near`. O Windows não aplica as permissões restritas que o NEAR usa no Mac, então mantenha o projeto dentro da sua pasta de usuário.
- O assistente **Agent** usa o modelo da Apple e só funciona no Mac. O conector do GitHub precisa do [GitHub CLI](https://cli.github.com) instalado.

## Navegação

- A barra lateral segue a ordem **Inbox**, **Reviews**, **Issues** (as suas), **Documents** e **Agent**. Em **Workspace** ficam **Home** (painel), **Initiatives**, **Projects**, **Views**, **Automations** e **More** (Reports, Timeline, Customers, Triage e Archive). Cada equipe tem **Home**, **Issues**, **Cycles** (com o ciclo atual e o próximo), **Projects** e **Views**. **Triage** aparece na equipe quando há itens à espera.
- **Reviews** lista tarefas com pull request ligado pelo conector do GitHub.
- As abas mostram **Active**, **Backlog**, **All issues** e as visões salvas. Lista ou quadro, agrupamento e ordem ficam em **Display**. A tecla **[** mostra ou esconde a barra lateral.
- O menu **NEAR**, no topo, abre **Preferences…**, **Workspace settings** e **Invite and manage members**, troca de espaço e encerra a sessão. As configurações (**Settings** neste guia) abrem em uma janela sobre a página. Feche com **×**, **Esc** ou um clique fora. O tema fica em **Preferences**.
- Uma tarefa abre em página própria, com propriedades à direita. As alterações são salvas na hora. Título e descrição são salvos ao sair do campo. **J** e **K** passam para a próxima e a anterior, e **Esc** fecha. O botão de link copia o endereço da tarefa. Em **Inbox**, a tarefa abre ao lado da lista.
- Em **Home** da equipe e em **Overview** de um projeto, clique no ícone para enviar uma foto ou logo, ou escolher um emoji. A imagem é reduzida no navegador e aparece na barra lateral de todos. **Viewer** não pode alterar.
- Clique com o botão direito em uma tarefa, ou em **⋯** na página dela, para mudar propriedades, arquivar ou excluir. **Archive** guarda a tarefa e permite restaurar. **Delete…** apaga a tarefa, os comentários e os anexos para todos, sem volta. O número dela não é usado de novo.
- Um comentário não enviado fica guardado na aba até você enviar ou fechar a aba.
- Em **Settings → Profile**, altere foto e nome. O nome é atualizado nas tarefas, comentários, regras e painéis das suas equipes. Menções antigas mantêm o texto original. Em **Security & access**, troque a senha e encerre outras sessões.

## Contas e equipes privadas

**Crie sua conta antes de outras pessoas usarem esta instalação.** A primeira conta local recebe o espaço já existente e o acesso ao GitHub na interface. As contas seguintes começam com dados próprios. O e-mail funciona como identificador local. Não há envio, verificação de endereço ou recuperação de senha por e-mail. Use uma senha exclusiva com pelo menos 10 caracteres e guarde-a no seu gerenciador.

A senha é protegida com scrypt e sal individual. A sessão usa um cookie HttpOnly com SameSite Strict, expira em sete dias e é invalidada no servidor ao sair. Quem tem acesso à conta do macOS e aos arquivos da aplicação pode acessar o banco local. A autenticação da interface não protege contra acesso direto aos arquivos ou ao MCP local.

### Compartilhar uma equipe neste Mac

1. Abra **Teams & access → Create team** e escolha um nome. A equipe começa vazia. Os projetos pessoais continuam privados.
2. Na equipe, abra **Teams & access → Members**. Escolha **Viewer**, **Editor** ou **Owner** e use **Create invite**. Copie o link para entregá-lo em particular. Ele aparece uma vez, vale por 24 horas e só funciona para uma adesão. Até lá, o dono pode invalidá-lo com **Revoke**.
3. Em outro perfil do navegador ou janela privada, abra o mesmo endereço local, abra o link e crie uma conta com nome de exibição diferente. Quem já tem conta também pode colar o link em **Teams & access → Join team**. Quem tiver o link pode usá-lo. Não o envie em canais públicos.
4. Para mudar a permissão ou remover um integrante, use **Members**. A remoção encerra o acesso à equipe e deixa sem responsável as tarefas atribuídas à pessoa. O histórico permanece.

| Permissão | Acesso                                                                                                 |
| --------- | ------------------------------------------------------------------------------------------------------ |
| Owner     | Gerencia convites, permissões, workflow e metas de SLA. Pode editar o conteúdo e remover outros donos. |
| Editor    | Pode criar, comentar, editar e arquivar tarefas e gerenciar conteúdo da equipe.                        |
| Viewer    | Pode ler, pesquisar e exportar o conteúdo da equipe.                                                   |

A equipe usa uma lista própria de membros. Os perfis criados por **Settings → Local members** no espaço pessoal servem apenas para organizar tarefas e não dão acesso a ninguém.

### Colaboração em tempo real

O indicador de presença conta as contas conectadas à equipe. A API avisa o navegador por eventos do servidor (SSE) quando há uma nova revisão. Alterações externas aparecem ao fechar o formulário ou menu aberto. Edições em tarefas diferentes podem ser conciliadas automaticamente. Se duas pessoas alterarem a mesma tarefa simultaneamente, a segunda gravação pode exigir revisão. Exporte a cópia pendente antes de recarregar. Não há edição simultânea de texto caractere por caractere.

O servidor local aceita sessões distintas no mesmo Mac. Não está disponível pela rede nem na internet. Para uso remoto, veja [Usar na nuvem](#usar-na-nuvem).

## Primeiro projeto

1. Em **Projects → New project**, crie um projeto. A estrela o fixa na barra lateral.
2. Abra o projeto e pressione **C**. Escolha responsável, prioridade, etiqueta, prazo e ciclo conforme necessário. Use **Blocked by** para registrar uma dependência.
3. Na lista, clique no ícone de status para alterar a etapa ou no título para editar a tarefa. O clique direito permite duplicar, arquivar ou criar uma subtarefa.
4. Pressione **B** para alternar entre lista e quadro. Arraste um cartão para atualizar a propriedade que agrupa as colunas. Use **Display** para mudar o agrupamento e a ordenação.
5. Pressione **F**, escolha um filtro e use **Save** para guardar a visualização em **Views**.

| Atalho                | Ação                                                 |
| --------------------- | ---------------------------------------------------- |
| ⌘ K ou Ctrl K         | Comandos e busca                                     |
| /                     | Buscar tarefas e projetos                            |
| C                     | Criar tarefa                                         |
| ↑ ↓ e Enter           | Selecionar e abrir tarefa                            |
| S, P ou A             | Alterar status, prioridade ou responsável da seleção |
| ⌘ Enter ou Ctrl Enter | Salvar tarefa                                        |
| ?                     | Ver atalhos                                          |

## Documentos, anexos e notificações

Em **Documents** e na descrição de uma tarefa, use **Write** e **Preview** para alternar entre Markdown e texto formatado. A barra inclui títulos, negrito, itálico, código e listas de verificação. A prévia aceita tabelas, ignora HTML e exibe o texto alternativo de imagens externas. Use **Attach files** para anexar um arquivo local ou solte-o sobre o botão. Salve o documento ou a tarefa para compartilhar o anexo no espaço.

- Em **Documents**, o modo **Blocks** edita cada parágrafo, título, lista, citação ou trecho de código como um bloco. **Enter** cria o próximo, **Backspace** em um bloco vazio o remove. Passe o ponteiro para mudar o tipo, mover, adicionar ou excluir. O documento continua em Markdown, e trechos não editados ficam idênticos. Tabelas, listas aninhadas e HTML aparecem como **Raw Markdown**.
- Cada arquivo admite até 10 MB. O limite combinado de arquivos é 512 MB por espaço, incluindo rascunhos. O servidor limpa uploads sem vínculo com mais de 24 horas ao iniciar e ao receber outro upload. Ao salvar a remoção do último vínculo, o sistema exclui o arquivo do banco. Arquivar uma tarefa mantém os anexos.
- PNG, JPEG, GIF e WebP têm miniaturas. Os demais formatos podem ser baixados. Todos os membros com acesso ao espaço podem ver os anexos salvos. Apenas a conta que enviou um rascunho pode acessá-lo antes de salvar.
- Nos comentários de uma tarefa, digite **@** e selecione um nome. Em equipes, **Inbox** reúne menções, atribuições, tarefas em revisão e comentários de outras pessoas em tarefas que você criou, assumiu ou comentou. A leitura é individual por conta e espaço, inclusive para **Viewer**. Abra a notificação ou use **Mark all as read**. Um novo comentário pertinente volta a aparecer como não lido. As notificações ficam no NEAR.

## Templates, clientes e triagem

**Ready-made** traz 19 modelos prontos em inglês e português, como relato de bug, PRD, RFC, ata, OKRs e lançamento de produto. Abra um para ver o conteúdo, usar na hora ou guardar uma cópia na biblioteca.

Em [Templates](http://127.0.0.1:5184/#templates), crie um modelo de tarefa com título, descrição e prioridade. Para projetos, inclua também os títulos das tarefas, um por linha. Em **Use template**, revise a tarefa ou informe um nome de projeto disponível. Editar ou excluir o modelo preserva as cópias já criadas.

1. Em [Customers](http://127.0.0.1:5184/#customers), cadastre o cliente e use **New request**. Vincule o pedido a uma tarefa existente ou envie uma tarefa nova para a triagem. O cadastro é interno e todos os integrantes do espaço conseguem vê-lo. A exclusão de um cliente ou de uma solicitação preserva as tarefas criadas, inclusive seu texto.
2. Abra [Triage](http://127.0.0.1:5184/#triage) e use **Accept** para encaminhar a tarefa a **Todo** ou **Decline** para cancelá-la. Também é possível usar **New intake** ou marcar **Triage** no editor. Enquanto estiverem pendentes, as tarefas ficam fora da lista comum, do quadro e das análises.
3. Confira **Open SLAs** e **Resolved**. A triagem ativa o SLA de resolução. Para acompanhar outra tarefa, marque **Track SLA**. O servidor mede horas corridas desde a ativação. Por padrão, Urgent tem 4 h, High 12 h, Medium 24 h e Low ou No priority 72 h. Os últimos 20% do prazo aparecem como **At risk**. A fila atualiza os contadores a cada 30 segundos.
4. Alterar a prioridade aplica a meta correspondente a partir do início original. Concluir fixa o resultado em **Met** ou **Missed**. Cancelamentos aparecem como **Canceled**. Reabrir mantém o início. Desativar o acompanhamento apaga o relógio e uma nova ativação começa do zero.

### [Preferences](http://127.0.0.1:5184/#preferences) e [Statuses & SLAs](http://127.0.0.1:5184/#workflow)

Em **Preferences**, escolha entre 12 temas e a densidade da lista no computador. O padrão é **Dark**. Há também **Light** e dez paletas: Ember, Tide, Moss, Clay, Dusk, Fern, Cherry, Saffron, Abyss e Bloom. Elas foram [publicadas pela Polymet](https://x.com/polymetai/status/2133610446536011896) com cinco cores cada, e o app calcula os outros tons a partir delas. A cor de destaque pode ser trocada nos temas Dark e Light. As paletas já trazem a sua. Para trocar de tema pelo teclado, busque por "Change theme to" nos comandos. A aparência fica neste navegador por conta. Em **Statuses & SLAs**, para personalizar as seis etapas, altere os nomes, use as setas para reordenar e defina o estado inicial. O quadro, a lista e os seletores usam os nomes personalizados. As integrações continuam usando os identificadores originais.

**Save settings** aplica o workflow e as metas de SLA ao espaço. Em equipes, só o proprietário pode alterar essas configurações. Mudanças de meta preservam os prazos já ativos até que a prioridade mude. **Reset defaults** restaura os valores do formulário e requer salvar.

## Planejamento e análise

Os links abaixo abrem o espaço pessoal. Nas equipes, escolha os mesmos itens na barra lateral. Os filtros e regras são independentes em cada espaço. Em equipes, **Owner** e **Editor** configuram as regras e os painéis compartilhados. **Viewer** pode filtrar e exportar os relatórios.

### [Dashboard](http://127.0.0.1:5184/#dashboard)

Filtre por projeto ou responsável. O gráfico mostra tarefas criadas e tarefas atualmente concluídas com data de conclusão nos últimos 7, 14 ou 30 dias. Clique em um indicador, uma data, um projeto, um responsável ou um status para inspecionar as tarefas. **Save dashboard** salva os filtros e permite escolher os blocos exibidos. Para criar outro painel, selecione o padrão antes de salvar com um novo nome.

### [Reports](http://127.0.0.1:5184/#reports)

Agrupe por projeto, responsável, ciclo, prioridade, etiqueta ou status. As datas são inclusivas. Escolha criação, vencimento ou conclusão antes de definir o intervalo. Use **Save report** para guardar a configuração, **Export report** para o resumo e **Export issues** para as tarefas selecionadas em CSV. Painéis e relatórios salvos têm um limite combinado de 100 por espaço.

- O progresso é a proporção de tarefas concluídas entre as abertas e as concluídas. Arquivadas ficam fora do relatório. Canceladas entram no total, sem contar como abertas ou concluídas.
- O tempo médio usa dias corridos entre criação e conclusão. A entrega no prazo compara a data de conclusão com o vencimento atual. Os dois cálculos usam apenas registros com as datas necessárias.
- O sistema registra a data ao mover para **Done**. Reabrir a tarefa remove a data e concluir novamente registra uma nova. Esses indicadores refletem o estado atual. Tarefas antigas sem data de conclusão conhecida não recebem datas retroativas.

### [Timeline](http://127.0.0.1:5184/#timeline)

Alterne entre projetos e tarefas, navegue em janelas de 1, 4 ou 12 semanas e clique no nome ou na barra para editar datas. Um losango representa uma única data. Quando o projeto não tem datas próprias, o gráfico usa as datas das tarefas agendadas, considerando a criação como início se só houver vencimento. Os itens sem datas aparecem em **Unscheduled**.

### [Automations](http://127.0.0.1:5184/#automations)

Em **New rule**, escolha o evento, o projeto opcional e a ação. Por exemplo, selecione **Status changes to → In Review** e **Set assignee** para atribuir revisões a uma pessoa. Regras atuam em criações, mudanças de status, etiqueta, prioridade ou responsável e desbloqueios. Elas podem ajustar status, prioridade, responsável, etiqueta ou prazo em dias corridos a partir do evento.

O servidor avalia cada gravação uma vez, inclusive as originadas pelo GitHub e pelo MCP. Quando duas regras disputam o mesmo campo, vale a primeira aplicável na lista. Alterações feitas pelas regras não acionam outra rodada. Não há aplicação retroativa. Uma ação que aponta para alguém removido ou gera prazo anterior ao início é ignorada. **History** exibe as mudanças realizadas. Há um limite de 100 regras por espaço.

Para uma tarefa recorrente, defina **Repeat** e **Next due** no editor. Há frequências diária, semanal, quinzenal e mensal. **Recurring** lista as séries. A tarefa original serve de modelo e pode estar concluída. Cada nova ocorrência nasce em **Todo**, com prazo na data agendada e sem herdar bloqueios, ciclo, histórico ou links do GitHub. Regras de criação também se aplicam à nova cópia.

O agendador verifica o calendário local do Mac ao iniciar o servidor e a cada minuto. Se vários vencimentos passaram com o servidor parado, gera apenas a última ocorrência pendente. A frequência mensal preserva o dia original após meses mais curtos. Para parar, escolha **Does not repeat** no modelo. Cancelar ou arquivar o modelo suspende a geração.

### [History](http://127.0.0.1:5184/#history)

Mostra quem alterou cada tarefa, documento, projeto, regra, acesso ou integração, com busca e filtro por tipo. Inclui mudanças feitas pelo GitHub, pelo MCP e pelo agendador. O registro começa na versão que introduziu o recurso e guarda as 5.000 entradas mais recentes por espaço. Todos os integrantes da equipe podem ler. A interface não permite editar o histórico, mas quem acessa o arquivo SQLite consegue alterá-lo. Textos longos aparecem apenas como campo alterado, sem a versão anterior.

### [Assistant](http://127.0.0.1:5184/#assistant)

Responde perguntas sobre o espaço aberto com o modelo da Apple que roda neste Mac. Nada é enviado para a internet. Requer Apple Intelligence ativo e, na primeira vez, `npm run assistant`.

- O servidor calcula totais, atrasos, bloqueios e ordem sugerida e envia ao modelo as tarefas mais relacionadas à pergunta. Em espaços grandes, a resposta considera só uma parte, indicada abaixo do texto.
- O assistente não altera dados. **Draft issue** abre uma tarefa preenchida para você revisar e salvar.
- É um modelo pequeno. Cada pergunta é independente e a resposta pode conter erros. Confira antes de decidir.

## Importar do Linear

1. No Linear, abra uma lista ou projeto e use **⌘ K → Export issues as CSV**. Administradores também podem exportar tudo em **Settings → Administration → Import Export**.
2. No NEAR, escolha o espaço de destino e abra **Settings → Import & export → Import from Linear**. Selecione o arquivo, confira a prévia e ajuste a correspondência de status e responsáveis.
3. Use **Import**. A gravação é feita de uma vez. Repetir o mesmo arquivo ignora as tarefas já importadas, identificadas pelo código original. Tarefas existentes não são atualizadas.

São trazidos título, descrição, status, prioridade, responsável, etiqueta, projeto, ciclo, iniciativa, datas, tarefa pai e arquivamento. Cada tarefa recebe um código NEA novo e mantém o código do Linear. Etiquetas extras, estimativa e marco ficam na atividade. O CSV do Linear não contém comentários nem arquivos. Em equipes, responsáveis precisam ser membros. Regras de criação ativas também se aplicam. O arquivo é lido no navegador e nada muda no Linear.

## Slack e Discord

No espaço pessoal ou como dono de uma equipe, abra **Settings → Integrations → Notifications**. Crie um webhook de entrada no canal desejado e cole a URL no NEAR.

1. A conexão começa pausada. Use **Send test message** para conferir o canal.
2. Escolha **Status changes** ou **Created and status changes** para ativar.

Cada mensagem leva código, título e status. Descrições, comentários e anexos não são enviados. Todos no canal verão esses dados. O envio é só de ida, acontece com o servidor ligado e não é repetido se falhar. O resultado aparece na tela e em **History**. A URL fica no SQLite local, não volta para a interface e não entra na exportação. **Disconnect** a remove. Para invalidá-la por completo, exclua o webhook no Slack ou no Discord.

## GitHub e agentes

Abra [Integrations](http://127.0.0.1:5184/#integrations) no espaço pessoal. O app consulta um repositório por vez usando o login local do GitHub CLI em github.com. A sessão fica no CLI. O NEAR guarda o nome da conta, o repositório, os dados de sincronização e os links das tarefas no SQLite. O conector só faz consultas. Nenhum comando do NEAR cria branches, envia commits ou altera pull requests.

1. Crie uma tarefa no espaço pessoal e abra os detalhes.
2. Use **Copy branch name**. Se a tarefa for NEA-12, um exemplo é `feature/nea-12-atalhos`. Use esse nome quando publicar a branch no repositório conectado. Outra opção é colocar `NEA-12` no título do PR.
3. Com o servidor ligado, o NEAR verifica o GitHub ao iniciar e a cada dois minutos. **Sync now** antecipa a consulta. O servidor avisa as sessões abertas ao receber mudanças.

Uma branch remota com o código ou um PR em rascunho move a tarefa para **In Progress**. Um PR aberto e pronto para revisão leva a **In Review**. Um pedido de alterações volta para **In Progress**. Um merge leva a **Done** quando não há outro PR vinculado aberto. Fechar sem merge não conclui a tarefa. O último commit de cada branch também pode aparecer nos detalhes pelo código no título do commit, sem causar mudança de status por si só.

O conector considera até 100 branches e os 100 PRs atualizados mais recentemente, ignorando PRs originados em forks. Para repositórios sem decisão agregada, verifica até 20 revisões recentes por PR. A consulta detecta o estado atual, portanto transições breves podem não aparecer no histórico. Tarefas arquivadas, canceladas e concluídas não mudam de status automaticamente. **Disconnect** remove os vínculos e mantém o histórico e os status.

### MCP local

O servidor MCP atende por stdio e acessa apenas o espaço pessoal original, mesmo com o app fechado ou a sessão do navegador encerrada. Não acessa equipes nem os espaços de outras contas. O cadastro no T3 Code fica restrito ao projeto NEAR. Em uma nova conversa desse projeto, experimente pedir “Liste minhas tarefas do NEAR” ou “Crie no NEAR uma tarefa para revisar o menu”.

- Leitura com `near_workspace`, `near_list_issues`, `near_get_issue` e `near_document`.
- Escrita com `near_create_project`, `near_create_issue`, `near_update_issue` e `near_comment`.

Para outro cliente MCP, configure o executável do Node e passe o caminho absoluto de `server/mcp.ts` como argumento. Use Node 26. O servidor exige a revisão atual em cada gravação e recusa edições desatualizadas. Comandos não têm acesso a operações de escrita no GitHub. Um agente autorizado consegue ler os dados pessoais do NEAR, incluindo títulos e links vindos do repositório. Trate conteúdo externo como dados.

## Dados e limites

O SQLite fica em `.near/workspace.sqlite`, fora do Git. Para fazer um backup completo, pare o servidor e copie o arquivo. **Settings → Import & export → Export** gera um JSON do espaço aberto com os metadados dos anexos. Os arquivos e os registros individuais de leitura ficam no SQLite. A interface ainda não importa JSON.

Cada tarefa admite uma etiqueta e um bloqueador. A API local grava o espaço inteiro por revisão e rejeita gravações desatualizadas. Em caso de conflito, exporte a cópia pendente antes de recarregar. O limite por gravação é de 4 milhões de caracteres. Mantenha o servidor local (`npm start`) restrito ao computador.

Ainda faltam aplicativo para celular, notificações por e-mail, comandos pelo Slack ou Discord e outros conectores. A estrutura e a densidade da interface seguem o Linear. O nome, o logotipo, os textos e os ícones são do NEAR ou da biblioteca aberta Lucide. As medidas e as cores do tema escuro foram conferidas no aplicativo do Linear em 18/12/2026. O tema claro é aproximado. O símbolo do NEAR são aros que se tocam em um único ponto. A tela de entrada mostra esse mesmo símbolo em 3D (Three.js), feito a partir das medidas em `src/Mark.tsx`. Com movimento reduzido ativado, ela mostra uma imagem parada, e sem placa gráfica, o símbolo plano. O visual usa Inter Variable. As fotos ilustrativas dos perfis vêm do Unsplash e estão salvas localmente.

## Desenvolvimento

Ambiente testado com Node.js 26, npm 11 e Chrome no macOS. Em uma nova cópia, instale as dependências com `npm ci`.

- `npm start` inicia o app ou reconhece uma instância já ativa.
- `npm run build` verifica o TypeScript e compila a interface. A pasta dist sozinha não inclui a API SQLite, que roda com o servidor do Vite ou com `server/main.ts`.
- `npm run desktop` gera o app para macOS ou o atalho para Windows, e `npm run assistant` compila o assistente. No Mac, os dois requerem as ferramentas de linha de comando do Xcode.
- `npm test` precisa de um `npm run build` antes e executa testes do servidor, da versão em nuvem, das regras, dos conectores, da importação, dos blocos e do MCP, seguidos de testes Playwright na porta 5185. Todos usam bancos temporários. Requer Google Chrome.

## Licença

O NEAR é software livre, com a licença [GNU AGPL, versão 3](LICENSE). Quem modificar o NEAR e oferecer essa versão pela rede precisa dar acesso ao código dela.
