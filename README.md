# Pedidos de material – IEMA - Instituto Estadual de Meio Ambiente

> **Endereço do site:** `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`
> Esta página é o código. O site fica no endereço acima, depois de ativar o GitHub Pages (Parte 1).

## Versão 53 – itens AV sem trava de quantidade e botão "Limitar quantidade solicitada"

**Itens AV (qualquer código que comece com as letras AV).** O reconhecimento ficou à prova de falhas: espaços, caracteres invisíveis, travessões diferentes, `av` minúsculo ou `AV 123` não atrapalham mais. Para esses itens o sistema não confere nem baixa estoque, e o solicitante pode pedir qualquer quantidade (até 99.999), mesmo que o gestor veja estoque 0 – a menos que o gestor defina um limite no botão novo (abaixo).

> **Importante:** a mensagem *"A quantidade solicitada de AV-… não está disponível no momento"* só pode aparecer se o `Code.gs` publicado no Apps Script for uma versão **antiga**. As regras de AV ficam no servidor, então é preciso colar o novo `Code.gs` no Apps Script e **publicar uma nova versão da implantação** (Implantar → Gerenciar implantações → lápis → Versão: *Nova versão* → Implantar). A partir desta versão, se o Apps Script publicado estiver desatualizado, a área do gestor mostra um aviso amarelo no topo e a tela do solicitante explica o motivo junto da mensagem de erro.

**Catálogo e estoque – coluna "Limitar quantidade solicitada".** Substitui a coluna "Sob consulta". Em cada material há um botão (não é mais chave deslizante): ao clicar abre um pop-up onde o gestor informa a quantidade máxima por pedido e salva (ou usa "Retirar limite"). Depois de salvo, o botão mostra "Máx. N", a coluna "Limite por pedido" mostra o valor, o solicitante não consegue pedir mais que isso e a alteração fica registrada no Histórico. Vale para qualquer material, inclusive os de código AV. A marca "Sob consulta" continua disponível dentro de **Editar** (caixa "Sob consulta") para quem ainda precisar dela.

## Versão 53 – e-mail de confirmação na primeira etapa

Assim que o solicitante **envia o pedido** (primeira etapa, status *Em Análise / Separação*), ele recebe um e-mail de confirmação no endereço informado no pedido:
- assunto **"Pedido 2026-0000X recebido – IEMA - Instituto Estadual de Meio Ambiente (não responda)"**;
- conteúdo: número do pedido, data e hora do envio, status, lista de materiais com as quantidades solicitadas, observação (se houver), link para acompanhar o pedido e telefone do almoxarifado;
- é só informativo: sai como **"não responda"**, sem possibilidade de resposta;
- o almoxarifado (e-mail cadastrado em *Gestores e contato*) recebe uma cópia oculta; o solicitante não vê;
- na janela "Pedido enviado" aparece "Uma confirmação foi enviada para …" quando o e-mail foi disparado.

Não há e-mail nas etapas intermediárias; continuam os dois avisos que já existiam (*Aguardando retirada* e *Recusado*). Se preferir **somente** o e-mail da primeira etapa, deixe `const EMAILS_DE_ETAPA = [];` no início do `Code.gs`; para desligar o e-mail da primeira etapa, use `const EMAIL_AO_ENVIAR = false;`. O envio só funciona com a Planilha Google ligada (no modo demonstração não há e-mail). Depois de colar o novo `Code.gs`, publique uma nova versão da implantação.

## Versão 52 – contraste e suavização (modo claro e escuro)

Só aparência (nenhuma regra do sistema mudou). Foi medido o contraste texto × fundo (WCAG AA, mínimo 4,5:1) em todas as telas do solicitante e do gestor, nos dois temas: de **2.882 textos abaixo do mínimo para praticamente zero**.
- Textos secundários (unidades, "antes: CAT-…", cabeçalhos de tabela, legendas, "Governo do Estado…") ficaram mais firmes no claro e mais claros no escuro.
- Linhas de materiais ocultos, indisponíveis ou zerados deixaram de ficar apagadas: o texto mantém o contraste e só a foto esmaece.
- Modo escuro: faixa verde do topo com gradiente calmo (antes tinha um trecho claro atrás do texto branco); rótulos e botões de cor cheia com texto escuro; barra de ferramentas, linhas de grupo do catálogo, cartões e bordas do gestor acertados (sobravam áreas claras e bordas brancas).
- Modo claro: bordas, fundos e textos do gestor agora seguem as mesmas variáveis de cor dos dois temas, sem valores fixos que "vazavam" para o escuro.

## Versão 51 – modo claro / escuro e códigos AV sempre pedíveis

**Modo claro e modo escuro.** Nas telas do solicitante e do gestor (e na página inicial) aparece o seletor **☀ Claro | ☾ Escuro**: no solicitante fica na faixa superior; no gestor fica no alto da página (ao lado de "Atualizado às") e também na tela de entrada. A escolha fica salva no navegador de cada pessoa; enquanto ninguém escolher, vale o tema do aparelho. Os gráficos do gestor são redesenhados com as cores do tema escolhido. Arquivo novo na montagem: `parts/js/tema.js` (já embutido nas páginas – a estrutura de 9 arquivos não muda).

**Códigos AV sempre podem ser pedidos, mesmo com estoque 0.**
- O reconhecimento do código AV ficou mais flexível: `AV-026868`, `AV 026868`, `AV026868` (maiúsculas ou minúsculas) valem como AV.
- A marca automática de "Indisponível" (estoque zerado) **nunca** vale para AV, nem na leitura do catálogo, nem no pedido.
- Uma única vez, ao abrir o sistema após atualizar o `Code.gs`, a rotina `liberarAV_V51` retira da planilha as marcas antigas de "Indisponível" (automáticas ou gravadas por engano) dos materiais AV e registra isso no Histórico. Depois disso, o gestor continua podendo bloquear um item AV de propósito ligando o botão **Indisponível** ou **Sob consulta** no Catálogo.
- Materiais que não são AV continuam como antes: estoque zero deixa o item indisponível e a quantidade pedida não pode passar do estoque.

**Para atualizar:** substitua os arquivos no GitHub e cole o novo `Code.gs` no Apps Script (Implantar → Gerenciar implantações → Editar → Nova versão). Abra a página uma vez para a limpeza das marcas rodar.

## Versão 50 – cor da área do gestor

- Toda a área do gestor (tela de entrada, menu, Visão geral, Pedidos, Demandas, Catálogo, Relatórios, Histórico e Gestores) trocou o amarelo por um **azul-petróleo escuro** (`#243447`, com menu lateral escuro e fundos `#EEF2F6`/bordas `#DCE3EA`), inclusive os gráficos, o modo escuro e o cartão "Área do gestor" da página inicial. As cores de status (verde, azul, vermelho e âmbar de "em análise") continuam como antes.
- Atualização: substitua os 9 arquivos; o `Code.gs` não mudou.

## Versão 49 – tela de entrada do gestor

- A tela de usuário e senha (e o primeiro acesso) do gestor usa a mesma paleta do cartão "Área do gestor": painel creme `#FBF5E4`, borda `#EADFB9`, títulos e botão em dourado-marrom `#7A5A14`, campos em creme com foco dourado. Celular e modo escuro ajustados.
- Atualização: substitua os 9 arquivos; o `Code.gs` não mudou.

## Versão 48 – assistente e área do gestor

- **Assistente:** saiu a frase "Eu nunca mostro as quantidades em estoque". O menu lateral deixou de repetir as perguntas que já aparecem dentro do chat (Como faço um pedido, Acompanhar meu pedido, Ver se um material está disponível, Quando posso retirar e Falar com o almoxarifado); elas continuam no chat.
- **Solicitante:** removido o link **Área do gestor** do canto superior direito.
- **Área do gestor:** nova identidade visual nas cores do cartão "Área do gestor" da página inicial: creme `#FBF5E4`, borda `#EADFB9` e dourado-marrom `#7A5A14`, no menu lateral, botões, filtros, tabelas, indicadores, gráficos, demandas e modo escuro.
- Atualização: substitua os 9 arquivos; o `Code.gs` não mudou.

## Versão 47 – página inicial

- Os cartões **Área do solicitante** e **Área do gestor** começam abaixo da faixa verde do título, sem sobrepô-la.
- A faixa superior da página inicial ficou só com a opção **Início**.
- Atualização: substitua os 9 arquivos; o `Code.gs` não mudou.

## Versão 46 – página inicial e solicitante mais limpas

- **Página inicial:** saiu o brasão grande do topo; o título e o texto ficaram menores. Os cartões **Área do solicitante** (verde suave) e **Área do gestor** (dourado suave) ficaram menores, sem as pílulas (Fazer pedido, Assistente virtual, Acompanhar pedido, Pedidos, Estoque, Relatórios), com texto mais curto e um botão cada.
- **Solicitante:** removidas as pílulas de etapas **Seus dados**, **Materiais** e **Enviar** do topo do pedido.
- **Assistente:** saiu do menu lateral a pergunta "O que é um item com código AV?" e a frase "Eu nunca mostro as quantidades em estoque" da resposta sobre Disponível, Indisponível e Sob consulta.
- **Atualização:** substitua os 9 arquivos; o `Code.gs` não mudou nesta versão.

## Versão 45 – assistente virtual (chatbot), demandas para o gestor e visual minimalista

**Solicitante**
- A aba **Acompanhar pedido** virou **Assistente**: um chatbot no lugar da tela de consulta, com a lista de assuntos ao lado (no celular, os assuntos aparecem como botões dentro do chat).
- **Perguntas frequentes**, cada uma com **perguntas relacionadas** logo abaixo da resposta: como fazer um pedido, quando posso retirar, como funciona a retirada, acompanhar meu pedido, alterar ou cancelar, disponibilidade de um material, o que significam Disponível, Indisponível e Sob consulta, o que é código AV, as imagens são fiéis, quem pode pedir, meus dados estão seguros e falar com o almoxarifado.
- **Acompanhar pedido pelo chat:** o assistente pede o número e o e-mail do pedido e mostra um cartão com o status, a linha do tempo e os itens, com os botões **Planilha** e **PDF**. Depois disso responde sobre status, retirada e itens atendidos daquele pedido.
- **Disponibilidade:** digite o nome ou o código do material ("tem caneta?"); o chat responde só "Disponível", "Indisponível" ou "Sob consulta", sem quantidades.
- **Mensagem para o almoxarifado:** se a resposta não bastar, o solicitante escreve a mensagem (o chat pede nome e e-mail ou telefone, quando ainda não os conhece). A resposta do gestor aparece no próprio chat em até 20 segundos, vai por e-mail (se informado) e, quando a conversa é sobre um pedido, também fica na conversa do pedido.
- **Menos repetição na tela:** saíram os 4 contadores do topo, a data de acesso, o botão Enviar pedido duplicado, os botões Acompanhar e Imprimir, o aviso de imagens ilustrativas repetido (agora só no rodapé) e as mensagens de ajuda repetidas dos dados. O link ?acompanhar=1 abre o assistente e ?pedido=NÚMERO pede o e-mail do pedido.

**Gestor – nova aba Demandas**
- Cada conversa de um solicitante com o assistente vira **uma demanda** (protocolo DEM-0001…), criada sozinha na aba **Demandas** da Planilha Google.
- A lista mostra quem é, o setor, a última mensagem, a situação (**Nova**, **Em atendimento**, **Resolvida**) e um ponto vermelho quando não foi lida. Filtros: Aguardando resposta, Todas, Em atendimento, Resolvidas e Só navegaram.
- Ao abrir uma demanda o gestor vê, em ordem: o que o solicitante **perguntou**, os **materiais que procurou**, os **pedidos que consultou** e as **mensagens** escritas, com data e hora. Dali ele **responde**, muda a situação ou usa **Responder e marcar como resolvida**, e abre o pedido relacionado.
- A aba mostra o número de demandas aguardando resposta; novas mensagens aparecem em aviso na tela e por e-mail ao contato do almoxarifado. Responder exige a permissão **Atender pedidos**; as respostas ficam no Histórico.
- O vínculo com um pedido só é feito quando o e-mail digitado confere com o e-mail do pedido.

**Visual**
- Cabeçalho mais enxuto, abas em pílula, campos e tabelas com cantos arredondados e foco com halo verde, cartões com sombra suave, rótulos de tabela em caixa alta pequena, modo escuro e celular ajustados.

**Atualização:** substitua os 9 arquivos e publique o novo `Code.gs` (Implantar > Gerenciar implantações > Editar > Nova versão). A aba **Demandas** é criada sozinha no primeiro uso; nada mais precisa ser feito.

## Versão 44 – códigos AV com quantidade 0, "Sob consulta" de volta e visual premium

- **Códigos AV (Catálogo GOV ES):** todo material cujo código começa por **AV** (já cadastrado ou cadastrado depois) tem a **quantidade disponível sempre 0**, automaticamente (ao cadastrar, editar, importar backup ou atualizar o `Code.gs`). Mesmo assim o solicitante **pede normalmente** a quantidade que precisar (limite por pedido, se houver; senão até 999 por material). Não há baixa nem devolução de estoque, alerta de estoque mínimo ou "Indisponível" automático para eles. Todos os **demais materiais mantêm a lógica de estoque** de sempre.
- **Sob consulta (azul):** o botão deslizante **Quantidade disponível** foi removido. A coluna **Sob consulta**, com o botão azul, voltou ao catálogo (à direita de Indisponível). Ligado, o material aparece para o solicitante com o balão azul **Sob consulta** e a etiqueta azul no catálogo do gestor, mas **não pode ser pedido**. Há filtro "Sob consulta" no catálogo, e o Excel e os relatórios trazem a coluna.
- **Na tela do gestor:** a coluna **Disponível** mostra o controle de quantidade dos materiais comuns e um **0** fixo nos materiais AV. Na janela **Editar material**, o campo de quantidade fica travado em 0 quando o código é AV.
- **Visual premium** no solicitante e no gestor: cabeçalho e etapas mais enxutos, avisos discretos, cartões limpos com linhas finas e sombras suaves, indicadores sem faixas coloridas, detalhes em dourado, barra lateral refinada.
- **Planilha:** na aba Catálogo, a coluna R voltou a ser **Sob consulta** e a coluna U (**Controla quantidade**) passa a ser preenchida sozinha (AV = NÃO). A atualização é automática, uma única vez, ao abrir o sistema com o novo `Code.gs`. Observação: materiais que a versão 42 converteu de "Sob consulta" para "Indisponível" continuam Indisponíveis; ligue "Sob consulta" neles se quiser.
- **Como atualizar:** substitua os 9 arquivos no GitHub e cole o novo `Code.gs` no Apps Script (Implantar › Gerenciar implantações › Editar › **Nova versão**). A URL não muda.

> As seções "Versão 42" e "Versão 43" abaixo descrevem o botão "Quantidade disponível", que foi **substituído** nesta versão.

## Versão 43 – nova área do gestor

- **Catálogo e estoque:** a coluna **Quantidade disponível** agora fica à **direita** do interruptor **Indisponível** (ordem: Visível › Indisponível › Quantidade disponível › Editar). Os textos "Sob demanda" foram retirados da tela do catálogo do gestor (coluna, etiqueta na descrição, filtro e legenda); desligado, o material continua podendo ser pedido sem quantidade cadastrada.
- **Layout do gestor redesenhado:** menu lateral em grupos (Operação, Análise, Administração) que vira barra de ícones em telas médias e abas roláveis no celular; cabeçalho mais compacto com fundo suave; margens fluidas que acompanham a largura da tela; filtros reunidos em um único cartão; gráficos em grade de 12 colunas; tabelas com cabeçalhos padronizados; aviso do modo demonstração recolhível; transição suave entre abas.
- **Histórico** paginado: 60 registros por vez, com o botão **Mostrar mais**.
- Nada muda na planilha nem na URL: basta substituir os 9 arquivos (e o `Code.gs` no Apps Script, se quiser manter tudo na mesma versão).

## Versão 42 – "Quantidade disponível", layout renovado e relatórios por codificação

### Quantidade disponível (substitui "Sob consulta")
- No **Catálogo e estoque**, a coluna **Quantidade disponível** reúne o interruptor e a quantidade de cada material.
  - **Ligado (direita):** o gestor informa a quantidade (mínimo 1). O sistema controla o estoque: reserva, devolve e avisa o estoque mínimo, como antes.
  - **Desligado:** o solicitante vê e pede o material normalmente, **sem que exista quantidade cadastrada** (aparece como **Sob demanda**). Não há baixa de estoque, nem alerta de mínimo; o limite por pedido (ou 999 unidades, se não houver limite) continua valendo.
- Ao ligar, abre uma janela pedindo a quantidade; ao desligar, o sistema pede confirmação. Tudo fica registrado no Histórico.
- A janela **Editar material** tem o mesmo interruptor. O filtro **Sob demanda** substitui o antigo "Sob consulta".
- **Planilha:** a aba Catálogo ganhou a coluna **U – "Controla quantidade"** (SIM/NÃO). Ao atualizar o `Code.gs`, uma migração automática (uma vez só) liga a coluna para todos os materiais; os que estavam **Sob consulta** ficam com a chave ligada e marcados como **Indisponível** (como já não podiam ser pedidos), para o gestor decidir o que fazer com cada um.

### Relatórios por codificação (AV ou outros)
- Novos filtros em **Relatórios**: **Codificação** (Código AV, Outros códigos, Código de estoque, Código interno) e **Código contém** (trecho do código atual ou anterior), com atalhos **Todos / Código AV / Outros códigos** e contagem. Valem para todos os relatórios em tabela, para o dashboard e para o link do Looker Studio (`cod=AV|OUTROS|EST|ALM` e `cb=trecho`).
- Colunas **Tipo de código** (AV, Estoque, Interno, Outro) em Pedidos por material, Consumo, Posição do estoque e Reposição; no PDF e no Excel os filtros usados aparecem no quadro de filtros.
- Novo relatório **Codificação dos materiais**: o catálogo inteiro por tipo de código, com código anterior, situação, quantidade disponível (ou Sob demanda) e pedidos/solicitado/atendido do período, mais gráfico por tipo de código.
- O backup (Excel/PDF/JSON) e o Excel do catálogo trazem "Tipo de código" e "Quantidade disponível / Sob demanda".

### Layout
- Cartões e indicadores com mais respiro e faixa de cor, cabeçalhos de tabela uniformes, catálogo do gestor com colunas reorganizadas (unidade junto da descrição, uma só coluna de quantidade), legenda recolhível, relatórios agrupados por assunto e filtros em grade; solicitante com faixa de abertura e indicadores renovados. Mantidos o modo escuro e o layout de celular.

### Como atualizar
Substitua os 9 arquivos no GitHub e cole o novo `Code.gs` no Apps Script (Implantar › Gerenciar implantações › Editar › **Nova versão**). Nada muda na URL.

## Versão 41 – indicadores no Dashboard e comparação entre meses

### Indicadores no Dashboard
Em **Relatórios › Dashboard com gráficos**, acima dos gráficos, aparecem os mesmos indicadores da Visão geral, calculados com os filtros dos relatórios:
- **pedidos no filtro**, **aguardando ação**, **unidades solicitadas** e **unidades atendidas**;
- em cada um, a **variação em relação ao período anterior equivalente** (ex.: "▲ +71% · antes: 7");
- logo abaixo, as datas do período usado na comparação.

O período anterior é escolhido assim (vale também na Visão geral):
- **meses inteiros** (ex.: setembro a novembro): os mesmos tantos meses imediatamente antes (junho a agosto);
- **mês atual até hoje** (ex.: 1º a 26/11): os mesmos dias do mês anterior (1º a 26/10);
- **Este ano**: o mesmo período do ano anterior;
- outros períodos: a mesma quantidade de dias imediatamente antes.

Os indicadores também vão para o **PDF do dashboard**.

### Comparar meses
Acima dos filtros dos relatórios (tabela e dashboard), a faixa **Comparar meses** escolhe o período em meses inteiros:
- atalhos: **3 meses**, **6 meses**, **12 meses** (até o mês atual), **Este ano** e **Ano anterior**;
- ou o **mês inicial** e o **mês final**, nas listas "De … até …".

Com o período escolhido:
- **Dashboard:** o novo gráfico **Evolução mês a mês** mostra cada mês, com as **unidades solicitadas e atendidas** em barras e o **número de pedidos** numa linha. Ao passar o mouse, mostra a variação em relação ao mês anterior. O subtítulo traz a variação do último mês.
- **Relatórios em tabela:** o novo relatório **Evolução mês a mês** (os atalhos já o selecionam) traz uma linha por mês: pedidos, variação de pedidos, solicitado, atendido, variação do atendido, taxa de atendimento, recusados, materiais diferentes e setores. Também mostra os números principais (média de pedidos por mês, mês com mais pedidos, último mês em relação ao anterior) e o gráfico. Exporta para Excel e PDF.
- Os demais filtros (setor, status, natureza e material) valem para a comparação.
- O gráfico Evolução mês a mês também pode ser usado no link do Looker Studio (opção "Só: Evolução mês a mês").

## Versão 40 – novo visual, códigos AV do Catálogo GOV ES e novos relatórios

### Códigos do Catálogo GOV ES (AV), em verde
- Os **118 materiais com código interno CAT** (CAT-001 a CAT-118) passam a usar o código do Catálogo GOV ES: **AV-** + o "Cód. Item" do catálogo (ex.: CAT-070 → **AV-100012451**). **Os demais códigos não mudam** (ex.: 48288-1, ALM-008).
- Os códigos AV aparecem **em verde** em todas as telas (catálogo, página de pedidos, janela do pedido, relatórios, histórico) e nos documentos (PDF e Excel).
- O código antigo fica guardado na nova coluna **Código anterior** (coluna T da aba *Catálogo* da planilha) e aparece em cinza, logo abaixo do código AV. A busca encontra o material pelos dois códigos, inclusive o filtro "Material" dos relatórios e o link do Looker Studio.
- O item **AV-050868 – CLIPS NIQUELADO GO OFFICE N°8/0 CX 25UN**, do catálogo, que não estava na lista de 26/11/2026, é cadastrado sozinho, **sem estoque** e indisponível, com a foto do catálogo. Basta lançar a quantidade quando houver entrada.
- A troca é feita **uma única vez**, no primeiro acesso depois da atualização, e cada mudança fica no histórico ("Código padronizado (Catálogo GOV ES)"). Pedidos antigos guardam o código com que foram feitos; nas telas e nos documentos aparece o código atual.
- Backups antigos importados depois da atualização recebem o código AV automaticamente.
- Arquivo de apoio (não precisa ir para o GitHub): **`Lista_de_materiais_atualizada_2026-11-26.xlsx`** – a lista de 26/11/2026 com os códigos AV em verde, a coluna Código anterior, o clipe incluído e a aba "Alterações (Catálogo GOV ES)".

### Novo visual
- **Área do gestor** com barra lateral (no celular e no tablet vira uma barra no topo, com as abas roláveis), o título de cada seção no topo e o indicador **Atualizado às**. Entrada em dois painéis.
- **Página do solicitante** com as etapas no topo (**Seus dados → Materiais → Enviar**), os grupos de materiais em botões e o painel **Seu pedido**, ao lado da lista: itens escolhidos, quantidades, botão para tirar um item, total de unidades e Enviar pedido.
- **Página inicial** com as duas áreas e o passo a passo do pedido.
- Fonte Archivo, cores da identidade (verde-mata, folha, ipê e rio) e **modo escuro automático**, conforme o aparelho.

### Filtros
- **Visão geral:** períodos rápidos em botões (Hoje, 7, 30 e 90 dias, Este mês, Mês anterior, Este ano, Tudo) e os filtros ativos com **×** para remover. Os indicadores comparam com o **período anterior equivalente** (os mesmos dias do mês anterior, o mesmo período do ano anterior ou a mesma quantidade de dias antes).
- **Pedidos:** botões de status com a quantidade de pedidos em cada um; períodos "Este mês" e "Mês anterior"; a busca aceita o código atual ou o anterior.
- **Catálogo:** botões de filtro com contagem (Estoque mínimo, Indisponíveis, Ocultos, Sob consulta, Sem imagem, **Código AV**, Não salvos).
- **Histórico:** filtro de período e contagem de registros.
- **Relatórios:** período "Mês anterior" e filtros ativos com **×**.

### Gráficos
- **Visão geral:** pedidos ao longo do tempo em linha, status em rosca com percentual, setores e materiais com **solicitado × atendido**.
- **Dashboard:** novo gráfico **Situação do estoque** (disponível, no estoque mínimo, sem estoque, indisponível, sob consulta e oculto), também disponível no link do Looker Studio.

### Relatórios novos
- **Tempo de atendimento:** cada pedido entregue, com o tempo até a separação, aguardando retirada e total; média, mediana, o mais rápido e o mais demorado; gráfico com a média por setor.
- **Reposição de estoque:** materiais sem estoque ou no estoque mínimo, com o consumo do período e a **sugestão de reposição** = o maior valor entre o dobro do estoque mínimo e o consumo do período, menos o disponível.

### Documentos (PDF e Excel)
- **PDF:** quadro "Filtros aplicados", faixa com o título nas páginas seguintes, rodapé com o órgão, a data e **Página X de Y**, status e situações coloridos, códigos AV em verde e a observação do relatório.
- **Excel:** cabeçalho e rodapé de impressão (com Página X de Y), linhas zebradas, códigos AV em verde, nova aba **Sobre o relatório** (o que mostra, filtros, números principais e como ler) e a coluna **Código anterior** no catálogo exportado.
- O PDF e a planilha do pedido mostram o código atual de cada material.

## Relatório "Posição do estoque": materiais na zona de estoque mínimo

Em **Relatórios › Relatórios em tabela › Posição do estoque**, os materiais cuja quantidade disponível está **igual ou abaixo do estoque mínimo** aparecem destacados, com a mesma **bolinha amarela** do catálogo. Vale para a tela, o **PDF**, a **impressão** e o **Excel**:
- **Coluna Alerta:** logo depois da imagem, traz a bolinha amarela nos materiais na zona de estoque mínimo.
- **Linha em amarelo claro:** a linha inteira do material fica em destaque.
- **Legenda:** uma faixa amarela acima da tabela informa a contagem (por exemplo, "126 de 254 materiais"). No PDF e no Excel a legenda fica fixa no topo.
- **Total:** a linha de total também informa quantos materiais estão na zona.
- **Excel:** use o filtro da coluna **Alerta** para listar só os materiais na zona de estoque mínimo.
- **Filtros do relatório:** a contagem acompanha os filtros escolhidos (por exemplo, por natureza de despesa).

## Relatórios em tabela: carregam ao escolher

Em **Relatórios › Relatórios em tabela**, o relatório e o gráfico carregam assim que você escolhe um dos 10 quadros, ao mudar um filtro ou ao marcar "Incluir gráfico" ou "Incluir imagens". Não há botão "Gerar relatório". Os botões **Baixar Excel**, **Baixar PDF** e **Imprimir** ficam habilitados sozinhos.

Cada relatório mostra:
- **Cabeçalho** com o título, os filtros e o número de linhas.
- **Números principais** em caixas (pedidos, unidades solicitadas e atendidas, taxa de atendimento, tempo médio até a entrega, materiais na zona de estoque mínimo etc., conforme o relatório). Aparecem também no PDF, na impressão e no Excel.
- **Gráfico com título e subtítulo.**
- **Tabela.**

**Gráficos:**
- Onde há "solicitado" e "atendido" (pedidos por material, consumo por material e por setor), uma **barra larga** mostra o solicitado e uma **barra estreita**, por cima, o atendido. O rótulo diz "83 de 98".
- O relatório de setores mostra os **15 maiores** e soma os demais numa barra ("Demais setores").
- Os valores ficam sempre ao lado da barra, sem cobrir os nomes.

**Gráficos de PDF, impressão e Excel:** são redesenhados fora da tela, em tamanho de papel, com fonte maior e nomes mais curtos, para não se sobreporem. No Excel, o título fica ao lado do brasão, a aba "Gráfico" cabe numa página e o resumo aparece abaixo do cabeçalho. No PDF do dashboard, os gráficos ocupam a página inteira, 2 linhas por página.

## Relatórios legíveis (tela, Excel, PDF e impressão)

- **PDF e impressão:**
  - fonte de 8,8 pt;
  - colunas curtas (pedido, código, data, unidade, números) inteiras numa linha, e descrições e detalhes com o espaço restante;
  - linhas em faixas alternadas;
  - cabeçalho repetido em todas as páginas e total só na última;
  - gráficos desenhados em tamanho próprio para papel, com nomes e valores legíveis.
- **Excel:** fonte de 10,5, altura das linhas ajustada ao texto, faixas alternadas, números sem casas decimais e cabeçalho repetido na impressão.
- **Tela:** números de pedido, códigos e datas não quebram no meio, e o gráfico cresce com o número de linhas.

## Os 9 arquivos

| Arquivo | Para quê |
|---|---|
| `index.html` | Página inicial: fazer pedido, acompanhar pedido, área do gestor |
| `solicitante.html` | Catálogo, pedido (dados obrigatórios), planilha Excel e acompanhamento. Sem login |
| `painel.html` | Painel só com gráficos, para incorporar no **Google Looker Studio** (link gerado na área do gestor) |
| `gestor.html` | Área do gestor: até 5 logins com perfis de acesso, pedidos, painel, catálogo, relatórios, histórico |
| `imagens.js` | Miniaturas das fotos do Catálogo GOV ES (carregam com a página) |
| `imagens-hd.js` | Imagens em alta resolução (400×400), carregadas em segundo plano para o painel lateral e a ampliação |
| `config.js` | Configuração. É o único arquivo a editar (`API_URL`) |
| `Code.gs` | Servidor: colar no Google Apps Script |
| `README.md` | Este guia |

Não há pastas. Envie os 9 arquivos lado a lado na raiz do repositório.

Todas as páginas têm o nome do órgão, **IEMA - Instituto Estadual de Meio Ambiente**, e o logotipo oficial (Governo do Estado do Espírito Santo, Secretaria do Meio Ambiente e Recursos Hídricos e IEMA). O nome também aparece no título das abas do navegador, nas planilhas Excel, nos PDFs e nos e-mails.

## Catálogo para consulta e pré-aprovação

A página inicial e o topo da página de pedidos trazem o aviso institucional:

> *Prezado(a) servidor(a), informamos que este catálogo destina-se à consulta da disponibilidade de materiais e à pré-aprovação dos pedidos pelo Almoxarifado.*

O aviso não aparece nos pedidos (confirmação, pedido enviado, acompanhamento, PDF, planilha e e-mails). Todo pedido enviado entra automaticamente em **Em Análise / Separação**.

Para mudar a redação, altere `AVISO_SIADES_TITULO` e `AVISO_SIADES` no `config.js`.

## Mini imagens dos materiais em pedidos e relatórios

As tabelas passam a ter uma coluna com a mini imagem de cada material. Os materiais sem foto aparecem com um quadrinho em branco.

| Onde | Na tela | Excel | PDF e impressão |
|---|---|---|---|
| Pedido (confirmação, pedido enviado, acompanhamento, detalhe do gestor) | ✓ | ✓ | ✓ |
| Lista de pedidos do gestor (até 4 imagens por pedido) | ✓ | ✓ | – |
| Exportação do catálogo | – | ✓ | – |
| Relatórios por pedido, por material, consumo, estoque e histórico | ✓ | ✓ | ✓ |
| Dashboard: materiais com estoque baixo | ✓ | – | ✓ |

A impressão usa o próprio PDF, então sai igual a ele, com as imagens. Nos relatórios, a opção **Incluir imagens dos materiais** pode ser desmarcada para gerar arquivos mais leves. O relatório **Pedidos (resumo)** nunca traz imagens dos itens (tela, PDF, impressão e Excel); nele a opção fica desligada.

## Gráficos e dashboard (aba Relatórios)

A aba **Relatórios** tem dois modos, com os mesmos filtros.

**Filtros:**
- período rápido: 7, 30 e 90 dias, este mês, este ano, 12 meses ou todo o período;
- datas De e Até;
- setor;
- situação;
- natureza de despesa;
- material, digitando o código ou o nome;
- botão **Limpar filtros**.

**Relatórios em tabela:** 10 relatórios (os 7 de antes, mais **Evolução mês a mês**, **Tempo de atendimento** e **Reposição de estoque**). Com **Incluir gráfico** marcado, cada relatório mostra um gráfico próprio, que vai junto para o PDF (na primeira página) e para o Excel (aba "Gráfico"):

| Relatório | Gráfico |
|---|---|
| Resumo | Situação dos pedidos |
| Evolução mês a mês | Unidades solicitadas e atendidas (barras) e pedidos (linha) por mês |
| Por material e consumo | 15 materiais mais pedidos |
| Setores | Solicitado e atendido por setor |
| Tempo de atendimento | Tempo médio por setor (até a separação e aguardando retirada) |
| Estoque | Disponível e reservado por natureza |
| Reposição de estoque | Os 15 materiais com maior sugestão: disponível agora e o que falta comprar |
| Histórico e excluídos | Registros por tipo e por responsável |

**Dashboard com gráficos:** somente gráficos, sem tabelas nem quadros de números.
- **Largura total:** "Materiais mais solicitados" e "Consumo por natureza de despesa" ocupam a largura toda.
  - Os nomes dos materiais aparecem inteiros, numa linha, sem sobreposição.
  - A pizza de natureza tem a legenda à esquerda, com o nome completo e o percentual.
- **Visual profissional:**
  - os gráficos mostram **só nomes** (materiais, naturezas de despesa e setores), sem códigos; os códigos continuam nos filtros;
  - valores escritos nas barras, eixos com título e grades discretas;
  - nomes longos quebrados em duas linhas.
- **Gráficos de pizza:** ao passar o mouse, mostram a **quantidade e o percentual**, e a legenda também traz o percentual.
- **Os 13 gráficos:**
  - evolução por dia ou mês;
  - **evolução mês a mês** (novo, para comparar meses);
  - pedidos por status;
  - **tempo médio de atendimento**;
  - materiais mais solicitados;
  - consumo por setor;
  - consumo por natureza;
  - estoque por natureza (disponível e reservado);
  - materiais com estoque baixo por natureza;
  - **situação do estoque** (novo);
  - taxa de atendimento por setor;
  - pedidos por dia da semana;
  - pedidos por horário.
- **Tempo médio de atendimento:** mede o tempo da **solicitação até a entrega realizada**, separado em duas fases:
  - **em análise / separação**: da solicitação ao status "Aguardando retirada";
  - **aguardando retirada**: até a entrega ("Entrega total realizada" ou "Entrega parcial realizada").
  - O gráfico mostra a **média geral** e a média **por setor**, em minutos, horas ou dias, conforme o tamanho, e considera só os pedidos já entregues no período.
- **Atualização:** muda na hora ao trocar um filtro e se atualiza sozinho quando chegam pedidos.
- **Exportação:** **Baixar PDF do dashboard** e **Imprimir dashboard** geram um relatório em paisagem só com os gráficos.

### Dashboard no Google Looker Studio

**Botão de período (somente consulta):** o painel tem, no topo, um botão **Período**. Quem estiver vendo o painel pode escolher últimos 7, 30 ou 90 dias, este mês, mês anterior, este ano, últimos 12 meses, todo o período ou um intervalo **Personalizado** (De/Até). "Padrão do link" volta ao período do link.
- **Não altera nada:** o painel só lê dados. A escolha vale apenas para quem a fez, no próprio navegador, e não muda o link, o portal nem os dados.
- **Esconder o botão:** no diálogo do link, desmarque "Mostrar o botão de período no painel" (o link ganha `pf=0`).


O botão **Link para o Looker Studio**, em *Relatórios › Dashboard com gráficos*, gera o link do painel de gráficos (`painel.html`). Colado no Looker Studio, o painel mostra os gráficos e **se atualiza sozinho**.

**Como gerar o link:**
1. Abra **Relatórios › Dashboard com gráficos** e escolha os filtros que o painel deve usar (por exemplo, período rápido "Últimos 30 dias" e setor).
2. Clique em **Link para o Looker Studio**. Na primeira vez, clique em **Criar link** (é preciso a permissão "Configurações e regras").
3. Escolha **Todos os gráficos** ou **Só: (um gráfico)**, e se quer mostrar o título do painel.
4. Clique em **Copiar link**. Para conferir antes, use **Abrir o painel (pré-visualizar)**.

**Como colar no Looker Studio:**
1. Abra o relatório no Looker Studio e clique em **Editar**.
2. No menu, escolha **Inserir › Incorporar URL** (*Embed URL*).
3. Desenhe o quadro na página e cole o link em **URL do conteúdo incorporado**.
4. Ajuste o tamanho do quadro.

Para montar o relatório gráfico por gráfico, gere um link "Só: …" para cada gráfico e coloque cada um num quadro.

**Atualização automática:** o painel confere as novidades a cada minuto e se redesenha sozinho quando chegam pedidos ou o estoque muda. Com um período rápido ("Últimos 30 dias", "Este mês" etc.), o período avança sozinho com os dias. Datas fixas (De/Até) ficam fixas.

**Segurança:**
- **Código secreto:** o link tem um código que só funciona enquanto estiver ativo.
- **Dados entregues:** o servidor envia ao painel apenas números agregados dos pedidos (data, situação, setor e materiais) e do estoque, **nunca** nomes, e-mails, telefones ou observações.
- **Cortar o acesso:** **Gerar novo link** ou **Desativar link** derruba na hora todos os links já distribuídos, inclusive os colados no Looker Studio.
- **Registro:** criar e desativar o link fica no histórico.
- **Requisito:** o link só funciona com a Planilha Google ligada (fora do modo demonstração).

## Colunas do catálogo de estoque (área do gestor)

Em **Catálogo e estoque**, a tabela mostra as colunas nesta ordem:

| Coluna | O que é |
|---|---|
| **Imagem, Código, Descrição, Unidade** | Identificação do material. Código **AV** em verde = padronizado pelo Catálogo GOV ES, com o código anterior logo abaixo |
| **Limite por solicitação** | Quantidade máxima por pedido (vazio = sem limite) |
| **Alerta de estoque mínimo** | Estoque mínimo do material; só muda com a senha do gestor |
| **Estoque** | Quantidade física no almoxarifado = Disponível + Reservado (calculado) |
| **Reservado** | Em pedidos em aberto ou separado aguardando retirada |
| **Disponível** | **Estoque − Reservado**, calculado automaticamente. Pode ser **editado manualmente** se necessário; ao editar, o Estoque se recalcula na hora |

Na versão 42 as colunas são: Imagem, Código, Descrição (com a unidade), Limite por pedido, Estoque mínimo, Estoque, Reservado, **Quantidade disponível** (interruptor + quantidade), Visível, Indisponível e Editar. A coluna "Disponível" passou a fazer parte de Quantidade disponível. A planilha **Exportar Excel** do catálogo usa a mesma ordem, com a coluna **Código anterior** logo depois do Código.

## Estoque mínimo por material

**Coluna "Estoque mínimo":** em **Catálogo e estoque**, cada material tem o seu estoque mínimo, numa coluna logo à esquerda de "Disponível".

**Valor inicial:** foi sugerido analisando item a item a **descrição** e a **unidade**:
- **Consumo diário**, como copo descartável, café, açúcar, papel higiênico, canetas e marcadores: mínimo maior (10).
- **Limpeza:** 6.
- **EPIs:** cerca de 4.
- **Bens duráveis**, como calculadora, tesoura, garrafa, xícara e chuveiro: 1.
- **Embalagens com muitas unidades**, como caixa com 1.000 grampos: mínimo menor.
- **Limite pelo estoque original:** o mínimo nunca passa de 25% do estoque do relatório original.

**Alterar:** clique no valor (com o cadeado), informe o novo mínimo e **digite a sua senha**. Exige a permissão **Ajustar estoque**. Cinco senhas erradas bloqueiam por 10 minutos, e cada alteração fica no histórico.

**Alerta amarelo:** uma **bolinha amarela**, sem texto, aparece ao lado da quantidade disponível quando o material está na **zona de estoque mínimo** (quantidade igual ou abaixo do mínimo). A legenda fica logo acima da tabela.

**Onde o mínimo também vale:**
- o filtro **Na zona de estoque mínimo**;
- a lista de estoque baixo da Visão geral;
- o gráfico "Materiais com estoque baixo" do dashboard;
- o relatório **Posição do estoque**, que marca os materiais na zona de estoque mínimo (veja abaixo);
- a planilha do catálogo.

## Acompanhar pedido e assistente do pedido (até a versão 44)

> Na versão 45 essa tela foi substituída pelo **Assistente** (veja "Versão 45" acima). O texto abaixo vale para o acompanhamento de pedidos e a conversa do pedido.

**Aba "Acompanhar pedido":**
- A página do solicitante tem duas abas no cabeçalho: **Fazer pedido** e **Acompanhar pedido**.
- O acompanhamento é uma página própria, e não uma janela flutuante. O solicitante informa o número do pedido e o e-mail e vê, na própria página:
  - o status em destaque e a linha do tempo;
  - os materiais;
  - os botões **Conversar com o assistente** (anil), **Baixar planilha** (azul), **PDF** (cinza) e **Consultar outro pedido**.

**Assistente do pedido (chatbot integrado):**
- **Início:** abre dentro da página, sem balão flutuante. Cumprimenta o solicitante pelo nome ("Bom dia, Maria!") e já informa o número, o status e o total do pedido.
- **Perguntas frequentes** (botões):
  - status do pedido;
  - quando posso retirar;
  - itens atendidos;
  - disponibilidade de um material (só "disponível", "indisponível" ou "sob demanda", sem quantidades);
  - alterar ou cancelar;
  - como funciona a retirada;
  - contato do almoxarifado.
- **Perguntas digitadas:** também entende palavras-chave ("posso cancelar?", "quando retiro?", "tem caneta?").
- **"Essa informação ajudou?":** aparece depois de cada resposta. Em **"Não, quero deixar uma mensagem"**, o solicitante escreve e a mensagem fica **registrada no pedido**. O almoxarifado recebe um aviso por e-mail, no e-mail do contato cadastrado.
- **Respostas:** quando o gestor responde, a resposta aparece no assistente (sozinha, se a conversa estiver aberta) e vai por e-mail ao solicitante.
- **Local e horário:** onde e quando retirar os materiais são configurados em `LOCAL_RETIRADA` e `HORARIO_ATENDIMENTO`, no `config.js`.
- **Por que não Typebot ou Landbot:** o assistente é próprio do sistema, sem serviços externos, então as conversas ficam na Planilha Google, junto com o pedido (LGPD).

**Gestor:**
- **Botão Conversa:** na janela de cada pedido há o botão **Conversa** (anil), em todos os status, com a marca **nova** quando há mensagem sem resposta. A lista de pedidos mostra **💬 nova mensagem** nesses pedidos.
- **Responder:** na conversa, o gestor lê as mensagens e responde, com confirmação em pergunta.
- **Registro e permissão:** as mensagens e as respostas ficam no histórico. Responder exige a permissão **Atender pedidos**.

## Perfis de acesso dos gestores

Na aba **Gestores e contato**, quem tem a permissão **Usuários e perfis** (o gestor principal sempre tem) cadastra até 5 gestores. Para cada um, escolhe o **tipo de perfil** e pode ajustar as permissões marcando as caixinhas. Se as caixinhas marcadas não corresponderem a nenhum perfil pronto, o perfil vira **Personalizado**. Se corresponderem, recebe o nome do perfil.

**Todos os perfis sempre podem visualizar**, em tempo real, o painel, os pedidos, o catálogo, o saldo e a disponibilidade dos materiais.

| Permissão | O que libera |
|---|---|
| Atender pedidos | Aprovar, atender, atender em parte e recusar |
| Excluir pedidos | Excluir com motivo (devolve o estoque reservado) |
| Ajustar estoque | Alterar as quantidades disponíveis |
| Editar catálogo | Cadastrar, editar e remover materiais; imagens; Visível, Quantidade disponível e Indisponível |
| Relatórios e exportações | Gerar relatórios e baixar Excel e PDF |
| Histórico e auditoria | Ver o histórico completo, com responsável |
| Backup | Gerar e enviar o backup |
| Importar backup | Restaurar dados de um arquivo de backup |
| Configurações e regras | Contato do almoxarifado, alerta de estoque mínimo, backup mensal |
| Usuários e perfis | Cadastrar, editar e remover gestores; perfis; senhas |

| Perfil pronto | Permissões |
|---|---|
| **Administrador do Sistema** | Todas: controle total do estoque, catálogo, pedidos, relatórios, auditoria, backup, regras de negócio e gestão de usuários e perfis |
| **Gestor operacional** | Tudo do dia a dia, sem gerenciar usuários nem importar backup (é o perfil dado aos gestores cadastrados antes desta versão) |
| **Almoxarife (estoque e catálogo)** | Atender pedidos, ajustar estoque, editar catálogo, relatórios |
| **Atendimento de pedidos** | Atender pedidos e relatórios; não mexe no estoque nem no catálogo |
| **Auditor** | Histórico, relatórios e backup; não altera nada |
| **Visualizador (leitura)** | Só consulta: painel, pedidos, estoque e histórico em tempo real. **Bloqueado para qualquer alteração, inserção ou exclusão** |
| **Personalizado** | As caixinhas que você marcar |

**Segurança das permissões:**
- **Conferência no servidor:** além de esconder os botões, o servidor confere a permissão em **cada ação**. Quem não tem permissão recebe a mensagem "Seu perfil não tem permissão para…".
- **Dados restritos:** sem a permissão de auditoria, o histórico nem é enviado ao navegador. Sem a permissão de usuários, o gestor vê só o próprio cadastro.
- **Limites para todos:** ninguém altera o próprio perfil, e ninguém altera, remove ou troca a senha do gestor principal.
- **Registro:** cada cadastro e cada mudança de perfil ficam no histórico, com o antes e o depois.

**Regra de negócio, alerta de estoque mínimo:** em *Gestores e contato › Regras do estoque*, quem tem **Configurações e regras** define a partir de quantas unidades um material aparece como estoque baixo no painel e no catálogo.

## Celular, tablet e computador

As três páginas se ajustam sozinhas ao tamanho da tela, sem rolagem para os lados. Funcionam em celular (a partir de 320 px), tablet em pé ou deitado e computador.

| Tela | Como fica |
|---|---|
| **Computador** (acima de 1100 px) | Layout completo, com tabelas e o painel lateral de imagem do solicitante |
| **Tablet** (600 a 900 px) | Materiais e catálogo em **cartões, duas colunas**; pedidos, histórico e relatórios em cartões |
| **Celular** (até 760 px) | Cartões em uma coluna; barra fixa **"Enviar pedido"** no rodapé, com o total de itens e unidades; filtros e botões na largura toda; diálogos em tela cheia; detalhe do pedido do gestor como uma folha que sobe do rodapé; áreas de toque maiores |

Os dados e as funções são os mesmos em qualquer tela. No celular, tocar na imagem de um material abre a imagem ampliada, e tocar num pedido (gestor) abre o detalhe com todos os botões.

## O que o sistema faz

**Solicitante (`solicitante.html`)**
- A página segue o modelo do Relatório de Itens em Estoque: materiais agrupados por natureza de despesa, com totais. No cabeçalho aparece só a data e hora de acesso.
- Os materiais do catálogo do fornecedor mostram a foto do produto; os demais ficam em branco até o almoxarifado inserir a imagem. Ao passar o mouse sobre o quadrinho, o painel lateral mostra a imagem em alta resolução e os detalhes do material.
- **Sem estoque nem conta contábil para o solicitante:**
  - a página do solicitante **não mostra a quantidade em estoque** nem o saldo; a coluna "Disponibilidade" mostra apenas **Disponível** (balão verde), **Sob demanda** (balão azul, material sem quantidade cadastrada, que pode ser pedido) ou **Indisponível** (balão vermelho) (e o limite por pedido, quando houver);
  - os materiais são agrupados só pelo nome do grupo, **sem códigos de conta contábil** (natureza de despesa);
  - o próprio servidor deixa de enviar a quantidade e a conta à página do solicitante;
  - se alguém pedir mais do que existe, o envio é recusado com uma mensagem sem números. O controle de estoque fica só na área do gestor.
- **Quantidades sem casas decimais:** todas as quantidades aparecem como números inteiros, sem vírgula (ex.: 1.287), nas páginas, planilhas, PDFs e e-mails.
- Nome completo, setor (lista suspensa de siglas), telefone e e-mail são obrigatórios.
- **Nome completo em CAIXA ALTA:** o campo mostra e grava o nome sempre em letras maiúsculas, tamanho 11, qualquer que seja o teclado ou o texto colado. Os nomes de pedidos antigos também passam para maiúsculas automaticamente na atualização.
- **Acompanhar pedido:** a consulta abre numa janela maior, com o **status em destaque** e uma **linha do tempo horizontal**, em forma de checklist: **Pedido recebido → Em Análise / Separação → Aguardando retirada → Entrega realizada**. As etapas concluídas aparecem coloridas com ✓, a próxima com um relógio e as futuras em cinza. Num pedido recusado, a última etapa aparece em vermelho com ✗.
- **Só e-mail institucional:** o pedido só é aceito com e-mail terminado em **@iema.es.gov.br**. O nome antes do @ pode ser qualquer um (ex.: `maria.souza@iema.es.gov.br`). Outros domínios são recusados, inclusive variações como `@iema.es.gov.br.com` ou `@sub.iema.es.gov.br`. A regra vale na página e também no servidor (`DOMINIO_EMAIL` no `Code.gs` e no `config.js`).
- Materiais com **Quantidade disponível desligada** aparecem com o balão azul "Sob demanda" e podem ser pedidos normalmente, sem baixa de estoque.
- Não aceita materiais indisponíveis nem quantidade acima do disponível ou do limite por pedido.
- Os materiais ocultados pelo gestor não aparecem.
- Ao clicar em **Enviar pedido**:
  - o pedido recebe um número único;
  - aparece na hora para os gestores;
  - a planilha Excel do pedido é baixada, com as imagens.
- **Acompanhar pedido:** informe o número e o e-mail usado no pedido.
- **E-mails automáticos** a cada pedido e a cada mudança de situação. São somente para consulta e não podem ser respondidos (veja "E-mails").
- **Aviso de privacidade (LGPD)** na página. Explica quais dados são coletados, para quê, quem tem acesso, por quanto tempo ficam guardados e como falar com o encarregado.
- **"Não lembrar meus dados neste computador"**: **já vem marcada**. Com ela marcada, nada do solicitante fica guardado no navegador (nem os dados, nem a lista "Meus pedidos"). Quem usa o próprio computador pode **desmarcar**: aí os dados e a lista "Meus pedidos" passam a ser lembrados nos próximos pedidos. Marcar de novo apaga o que estava guardado.

**Gestor (`gestor.html`)**
- **Até 5 logins** (usuário e senha), que podem usar o sistema **ao mesmo tempo**. Cada um tem um **perfil de acesso** (veja "Perfis de acesso"). As telas se atualizam sozinhas a cada 6 segundos.
- Cada ação fica no histórico com o nome de quem fez.
- **Pedidos:**
  - **Fluxo (status):**
    - **Em Análise / Separação** → **Aguardando retirada** → **Entrega total realizada** ou **Entrega parcial realizada**. Um pedido em análise também pode ser **Recusado**.
    - **Em Análise / Separação** é automático: todo pedido enviado já entra nessa etapa, logo após o "Pedido recebido".
    - Ao confirmar o **Atendimento total** ou o **Atendimento parcial**, o pedido passa para **Aguardando retirada**.
    - O botão **Entrega realizada** conclui o pedido como **Entrega total realizada** (todas as unidades atendidas) ou **Entrega parcial realizada** (houve atendimento parcial).
    - Os filtros de status têm só estas cinco opções.
  - **O que a lista mostra:** por padrão, só os pedidos em **Em Análise / Separação** e **Aguardando retirada**. Os já concluídos (**Entrega total realizada**, **Entrega parcial realizada**) e os **Recusados** aparecem quando você aciona um filtro: escolha o status (a opção **Todos os status** mostra tudo), ou use a busca, o setor ou o período. Um aviso acima da tabela informa quantos pedidos estão ocultos. A exportação para Excel segue o que está na tela.
  - **Abrir um pedido:** clique no **número do pedido**, no **nome do solicitante** ou nos **materiais**. O pedido abre numa janela com os dados do solicitante, os materiais e o andamento.
  - **Status e linha do tempo:** a janela mostra o **status em destaque** e a mesma **linha do tempo horizontal** do solicitante.
  - **Colunas de cada material:** **Estoque inicial · Pedido · Atendido · Estoque final**, em tempo real.
  - **Botões de um pedido em análise / separação:**

    | Botão | Cor | O que faz |
    |---|---|---|
    | **Atendimento total** | verde | Separa todas as unidades. O pedido passa **automaticamente** para **Aguardando retirada** |
    | **Atendimento parcial** | laranja | Abre o editor dentro da janela: informe quanto de cada material será entregue. **Salvar** guarda um rascunho, para voltar ao pedido e continuar depois (também em outro computador). **Confirmar** separa as quantidades, devolve a diferença ao estoque e passa o pedido para **Aguardando retirada** |
    | **Recusar** | vermelho | Pede o motivo e devolve tudo ao estoque |
    | **Planilha Excel** | azul | Baixa a planilha do pedido |
    | **PDF** | cinza | Baixa o PDF do pedido |
    | **Imprimir** | roxo | Imprime o pedido |
    | **Excluir pedido** | bordô | Pede o motivo e **a senha do gestor** (5 tentativas erradas bloqueiam por 10 minutos). Devolve ao estoque o que estava reservado ou separado e fica registrado no histórico |

  - **Tamanho dos botões:** todos têm o mesmo tamanho, em grade (4 por linha no computador e 2 no celular). **Entrega realizada** é verde-azulado.
  - **Trava de segurança do atendimento parcial:**
    - quando há um atendimento parcial **salvo** no pedido, o botão **Atendimento total** aparece com um cadeado;
    - se for clicado, nenhuma ação é feita: aparece o aviso **"Atendimento parcial em andamento"**, com os botões *Voltar ao pedido* e *Abrir atendimento parcial*;
    - para liberar o atendimento total, abra o atendimento parcial e use **Desfazer atendimento parcial** (com pergunta de confirmação; nada muda no estoque e a ação fica no histórico), ou conclua o atendimento parcial;
    - o servidor aplica a mesma trava, então o atendimento total também é recusado por qualquer outro caminho.
  - **Confirmação:** cada botão pede confirmação **em forma de pergunta, dentro da própria janela** (por exemplo: "Confirma o atendimento total do pedido 2026-00012?"). **Não, voltar** retorna ao pedido.
  - **Depois da ação:** confirmada a ação, a janela fecha e volta para a lista.
  - **Aguardando retirada:** a janela mostra **apenas** o botão **Entrega realizada**, a última etapa. Ao confirmar, o pedido termina como **Entrega total realizada** ou **Entrega parcial realizada**, conforme o atendimento feito.
  - **E-mails:** o solicitante recebe e-mail **somente em três etapas**: **Pedido recebido** (primeira etapa, assim que envia o pedido; ver Versão 53), **Aguardando retirada** ("Materiais disponíveis para retirada", com a lista e as quantidades, onde e quando retirar e o link de acompanhamento; no atendimento parcial, quantas unidades foram separadas) e **Recusado** ("Pedido recusado", com o motivo informado pelo almoxarifado e os itens do pedido). São só informativos: saem como **"não responda"**, sem possibilidade de resposta. Nas outras etapas (entregas) não há e-mail; o solicitante acompanha pela aba *Acompanhar pedido*.
  - **Pedidos já existentes:** na atualização, os status antigos são convertidos sozinhos: Pendente e Aprovado → **Em Análise / Separação**; Atendido → **Entrega total realizada**; Parcialmente atendido → **Entrega parcial realizada**; Entrega realizada → total ou parcial, conforme as quantidades. Os nomes antigos deixam de existir.
- **Visão geral:** indicadores e gráficos com **filtros** de período (incluindo datas escolhidas), setor, situação e natureza de despesa.
- **Catálogo e estoque:**
  - **Visível**: desligado, o material some da página de pedidos;
  - **Quantidade disponível** (interruptor verde): ligado, o gestor informa a quantidade e o estoque é controlado. Desligado, o material aparece com o balão azul **Sob demanda** e pode ser pedido sem quantidade cadastrada (sem baixa de estoque).
- **Indisponível** (interruptor vermelho): ligado, o material aparece com o balão vermelho **Indisponível**, e o solicitante não consegue fazer nenhuma ação sobre ele. Se já estava no pedido em montagem, sai sozinho, com um aviso.
- **Estoque zero liga o Indisponível sozinho:** quando a quantidade de um material chega a 0 (por um pedido, uma devolução, um ajuste ou a edição do material), o interruptor **Indisponível** liga automaticamente, e o solicitante passa a ver o balão vermelho. Na planilha, a coluna *Indisponível* mostra **AUTO**. Quando o estoque é reposto, o que foi ligado sozinho **desliga sozinho**. O gestor pode **ligar ou desligar à mão** quando quiser: o que ele desliga fica desligado até o estoque zerar de novo, e o que ele liga (**SIM**) só ele desliga. Cada ligação ou desligamento automático fica no histórico. Na atualização, os materiais que já estavam zerados são marcados uma única vez.
  - **Indisponível**: ligado, o material aparece marcado como INDISPONÍVEL;
  - alterar quantidades (com motivo);
  - cadastrar, editar ou remover materiais;
  - **inserir, trocar ou retirar a imagem** de cada material: clique na imagem do material na lista. Dá para escolher o arquivo, arrastar a foto ou colar com Ctrl+V. O sistema recorta as bordas e ajusta qualquer foto ao quadrinho padrão de 600×600, com fundo branco. Também há o botão **Usar a imagem padrão do catálogo**.
- **Relatórios:**
  - tipos: pedidos (resumo), pedidos por material, consumo por material, consumo por setor, posição do estoque, histórico e auditoria, pedidos excluídos;
  - filtros de período, setor, situação e natureza;
  - visualização na tela, **Excel**, **PDF** e impressão.
- **Histórico:** tudo o que aconteceu, com filtros por tipo e por responsável. **O histórico não pode ser apagado pelo sistema**: não existe botão para zerar. As abas *Histórico* e *Pedidos* da planilha também ficam protegidas contra edição manual (veja "Backup").
- **Backup:** o botão **Gerar backup** (em *Relatórios* e em *Histórico*) baixa três arquivos com as solicitações, o histórico e o estoque: **PDF**, **Excel** e **JSON**. Além disso, **todo dia 1º do mês** o sistema envia por e-mail o backup do **mês anterior** (veja "Backup").
- **Gestores e contato:**
  - o gestor principal cadastra até 2 outros logins, remove logins e redefine senhas;
  - cada gestor troca a própria senha;
  - contato do almoxarifado.

### Status do pedido

| Status | Estoque |
|---|---|
| Em Análise / Separação | Quantidades **reservadas** (saem do disponível) |
| Aguardando retirada | Materiais **separados** (total ou parcial). Num atendimento parcial, o que não será entregue **volta** ao estoque |
| Entrega total realizada / Entrega parcial realizada | Baixa definitiva. Última etapa do pedido |
| Recusado | Tudo **volta** ao estoque |
| Excluído (pelo gestor, com senha) | Sai da lista. O que estava reservado ou separado **volta** ao estoque. A exclusão fica no histórico |

### Catálogo e imagens

O catálogo tem **254 materiais**:
- 136 do Relatório de Itens em Estoque de 17/10/2026;
- 118 do Catálogo GOV ES (BrSupply).

Do Catálogo GOV ES não foram trazidos código do fornecedor, NCM nem preço. Os 118 materiais novos receberam os códigos internos `CAT-001` a `CAT-118`, que podem ser trocados em **Editar**. Eles começam com quantidade 0 e aparecem como INDISPONÍVEL até o gestor informar a quantidade.

**Imagens:**
- **150 materiais têm a foto do Catálogo GOV ES**, extraída do PDF na resolução original. São os 118 materiais novos e os materiais da lista original que são os mesmos itens do catálogo, como açúcar, adoçante, copos, apontador, clipes, lápis, lapiseiras, grafites, envelopes e pilhas.
- **Os demais materiais ficam com o quadrinho em branco**, prontos para o almoxarifado inserir a imagem.
- **Para inserir uma imagem**, vá em *Catálogo e estoque*, use o filtro **Sem imagem (para inserir)** e clique no quadrinho em branco ("+ imagem"). Você pode escolher o arquivo, arrastar a foto ou colar com Ctrl+V. O sistema ajusta a foto sozinho ao quadrinho padrão.

---

## Parte 1 – Colocar o site no ar (5 minutos)

1. Descompacte o `.zip`.
2. No GitHub, crie um repositório:
   - clique em **New**, dê um nome (ex.: `almoxarifado`), marque **Public** e clique em **Create repository**;
   - clique em **uploading an existing file**, selecione **os 9 arquivos**, arraste para a página e clique em **Commit changes**.
3. Em **Settings › Pages**, escolha *Branch* `main` e a pasta `/ (root)`, e clique em **Save**.
4. Aguarde 1 a 2 minutos. O endereço do site aparece em **Settings › Pages**, no botão **Visit site**.

O site já abre em **modo demonstração**, mas nesse modo cada computador tem uma cópia própria dos dados. **Para uso simultâneo em qualquer máquina, a Parte 2 é obrigatória.**

> **Aparece só texto?** Ou você está no endereço do repositório (`github.com/...`) em vez do site (`...github.io/...`), ou os arquivos ficaram dentro de uma pasta.
> **A página abre sem formatação?** Apague arquivos de versões antigas e suba os 9 desta versão. Depois aperte Ctrl+F5.

## Parte 2 – Ligar o banco de dados (10 minutos, uma vez só)

1. No Google Drive da conta do almoxarifado, crie uma **Planilha Google** em branco.
2. Na planilha, clique em **Extensões › Apps Script**.
3. Apague o que houver no editor, cole **todo** o conteúdo do `Code.gs` e clique em **Salvar**.
4. Volte para a planilha, recarregue a página (F5) e use **Almoxarifado › Configurar sistema (primeira vez)**:
   - autorize o acesso: *Continuar › sua conta › Avançado › Acessar (não seguro) › Permitir*;
   - cadastre o **gestor principal**: nome, usuário, senha e **e-mail** (usado para recuperar a senha);
   - o catálogo de 254 materiais é carregado automaticamente.
   - o backup mensal por e-mail (dia 1º, para subad@iema.es.gov.br, subad.iema2026@gmail.com e almoxarifado@iema.es.gov.br) é ativado, e as abas de registros são protegidas.
5. No Apps Script, clique em **Implantar › Nova implantação**:
   - escolha **App da Web**;
   - em *Executar como*, escolha **Eu**;
   - em *Quem pode acessar*, escolha **Qualquer pessoa**;
   - clique em **Implantar** e copie a URL, que termina em `/exec`.
6. Abra `gestor.html`, cole a URL no quadro **Ligar ao banco de dados**, clique em **Testar** e depois em **Abrir config.js no GitHub**. Troque a linha `API_URL: "",` e clique em **Commit changes**.
7. Aguarde 1 a 2 minutos. Entre na área do gestor com o usuário e a senha do gestor principal.
8. Na aba **Gestores e contato**, cadastre os outros gestores (até 4, cada um com o seu perfil), preencha o contato do almoxarifado e, se quiser, o alerta de estoque mínimo.

Quando o aviso amarelo de "Modo demonstração" sumir das páginas, o sistema está compartilhado por todas as máquinas.

### Atualizar uma instalação que já existe

1. No Apps Script, apague o código antigo, cole o `Code.gs` novo e salve.
2. Publique a versão nova: **Implantar › Gerenciar implantações › lápis › Versão: Nova versão › Implantar**. A URL não muda.
   - **Se o Google pedir autorização**, clique em **Autorizar acesso**, escolha a conta, depois **Avançado › Acessar (não seguro)** e por fim **Permitir**. O pedido aparece porque o backup usa novas permissões (gerar o PDF e o Excel e agendar o envio do dia 1º).
   - Depois disso, abra a área do gestor: o backup mensal se ativa sozinho.
3. No GitHub, substitua os arquivos pelos 9 desta versão. Mantenha a sua linha `API_URL` no `config.js`.

Os dados da planilha são mantidos. **Na atualização para a versão 40**, no primeiro acesso:
- a aba *Catálogo* ganha a coluna **Código anterior** (T);
- os 118 códigos **CAT** viram **AV** (Catálogo GOV ES), com o código antigo guardado e registro no histórico;
- o item AV-050868 (clipe 8/0) é cadastrado sem estoque;
- nada mais muda: estoque, pedidos, histórico, gestores e configurações continuam como estão.

Em atualizações a partir de versões bem antigas, no primeiro acesso também:
- os 118 materiais novos e as fotos são incluídos sozinhos;
- **a senha única antiga vira o usuário `gestor`**, com a mesma senha. Entre com ele e cadastre os demais logins.
- **gestores já cadastrados** (além do principal) recebem o perfil **Gestor operacional**, com as mesmas permissões que tinham antes. O gestor principal pode mudar o perfil de cada um em *Gestores e contato › Editar perfil*.
- **todos os gestores precisam entrar de novo** uma vez, porque as sessões passam a seguir a regra de 15 minutos de inatividade. A opção "Manter conectado por 30 dias" deixou de existir.
- as imagens aproximadas colocadas pela versão anterior nos materiais fora do Catálogo GOV ES são retiradas, e esses quadrinhos ficam em branco. As imagens que o gestor já tinha inserido ou trocado são mantidas.
- **o histórico é zerado uma única vez**;
- gestores cadastrados antes desta versão não têm e-mail. Cada um deve cadastrar o seu em *Gestores e contato › Meu e-mail de recuperação*, ou o gestor principal pode usar **Alterar e-mail**.

---

## Gestores e senhas

- **Até 5 logins.** O primeiro é o **gestor principal (master)**: tem todas as permissões e não pode ser alterado nem removido por ninguém.
- **Encerramento por inatividade (regra de segurança):** depois de **15 minutos** sem mexer na página (mouse, teclado, toque ou rolagem), a sessão do gestor é encerrada.
  - **Aviso:** no último minuto aparece o aviso com contagem regressiva e o botão **Manter conectado**. Nesse minuto, só o botão renova o tempo, para confirmar que há alguém de fato na frente da tela.
  - **No servidor:** a regra também vale lá. As atualizações automáticas da tela não contam como uso, então uma sessão esquecida aberta expira mesmo que o computador continue ligado.
  - **Duração máxima:** mesmo com uso, a sessão termina após 10 horas.
  - **Página do solicitante:** a mesma regra vale lá. Após 15 minutos sem uso, a página é reiniciada e os dados digitados e os itens escolhidos são apagados da tela.
- **Login removido:** quem teve o login removido perde o acesso na hora, em todos os computadores.
- **Esqueci minha senha**, na tela de entrada:
  1. Informe o usuário ou o e-mail do gestor.
  2. O sistema envia um **código de 6 números** para o e-mail cadastrado. O código vale por 15 minutos, pode ser usado uma única vez e aceita no máximo 5 tentativas.
  3. Digite o código e a nova senha. Você já entra conectado.
  4. A troca fica registrada no histórico.
- **E-mail obrigatório:** todo gestor precisa ter e-mail. Cada um altera o seu em *Gestores e contato*, e o gestor principal pode alterar o de qualquer gestor.
- **Senha cadastrada presencialmente:** o gestor principal tem o botão **Cadastrar senha (presencial)** ao lado de cada gestor. O próprio gestor digita a nova senha no computador do principal, e as sessões abertas dele são encerradas.
- **O próprio gestor principal esqueceu a senha e não tem acesso ao e-mail?** Use **Almoxarifado › Redefinir a senha de um gestor**, na planilha.
- **Bloqueio por tentativas:** depois de 8 senhas erradas, aquele usuário fica bloqueado por 10 minutos.

## Backup

**Backup manual:** na área do gestor, aba *Relatórios* ou *Histórico*, clique em **Gerar backup (PDF, Excel e JSON)**. São baixados três arquivos com data e hora no nome:

| Arquivo | Conteúdo |
|---|---|
| `Backup_Almoxarifado_IEMA_AAAA-MM-DD_HHMM.pdf` | Relatório para leitura e impressão: pedidos, itens dos pedidos, histórico e estoque |
| `….xlsx` | Abas Resumo, Pedidos, Itens dos pedidos, Histórico e Estoque |
| `….json` | Cópia completa dos dados, para restauração ou migração |

Se o navegador perguntar, permita baixar vários arquivos. Cada backup baixado fica registrado no histórico.

**Backup automático mensal (envio retroativo, sempre no dia 1º do mês seguinte):**
- **Quando e para quem:** todo **dia 1º, às 6h**, o sistema gera o PDF, o Excel e o JSON e envia por e-mail o backup do **mês anterior**. Exemplo: em 01/11/2026 sai o backup de **outubro de 2026**. Os destinatários são **subad@iema.es.gov.br**, **subad.iema2026@gmail.com** e **almoxarifado@iema.es.gov.br**, definidos em `BACKUP_EMAILS`, no início do `Code.gs`.
- **O que vai no e-mail:** o assunto traz o mês ("Backup mensal – outubro de 2026"), e os anexos levam o mês no nome (`Backup_Almoxarifado_IEMA_2026-10.pdf`, `.xlsx` e `.json`). A aba **Resumo** do Excel e o corpo do e-mail mostram os números do mês: pedidos recebidos, unidades solicitadas e atendidas, entregas concluídas, registros de histórico e materiais na zona de estoque mínimo. As demais abas e o JSON trazem todos os dados do sistema (não só o mês), para servirem de cópia de segurança completa.
- **Primeiro mês e retroativos:** a contagem começa em **outubro de 2026** (`BACKUP_MES_INICIAL`). Ao publicar esta versão, o backup de outubro/2026 é enviado assim que um gestor abrir a área do gestor, ou na hora, com o botão **Enviar backup de outubro de 2026 agora** (aba *Relatórios*). Se algum mês ficar para trás, ele é enviado depois, marcado como "envio retroativo". Cada mês só é enviado **uma vez**.
- **Várias camadas de segurança**, para o envio não depender de um único gatilho:
  1. **Gatilho do dia 1º às 6h** (horário de Brasília).
  2. **Verificação diária às 7h**, que envia qualquer mês que não tenha saído.
  3. **Primeiro acesso de um gestor**, que envia o que estiver pendente.
  4. **Contingência:** se o PDF e o Excel não puderem ser gerados no servidor, sai ao menos o **JSON**, com todos os dados, e o e-mail avisa.
  5. **Aviso de falha:** se nada puder ser enviado, os mesmos e-mails recebem um alerta com o motivo (no máximo um a cada 3 dias), e o sistema tenta de novo no dia seguinte.
- **Ativação automática:** não é preciso usar o menu da planilha. Os gatilhos se instalam sozinhos no primeiro acesso de um gestor depois da atualização (quem já tinha o gatilho antigo é atualizado, sem duplicar). Se ainda aparecer "não ativado", clique em **Ativar backup mensal** na aba *Relatórios*.
- **Envio manual:** o botão **Enviar backup por e-mail agora** envia na hora um backup avulso (foto dos dados de agora); ele não conta como o backup mensal. No menu **Almoxarifado › Enviar backups pendentes por e-mail agora** (ou executando `enviarBackupsPendentesAgora` no Apps Script) saem os meses pendentes.

**Importar backup:** botão **Importar backup (JSON)**, na aba *Relatórios*, disponível só para o gestor principal.
1. Escolha o arquivo `.json` do backup, gerado pelo botão ou recebido no e-mail.
2. O sistema mostra antes o que vai entrar: pedidos que faltam, registros de histórico que faltam e materiais com diferença no estoque.
3. **Nada é apagado.** Pedidos e registros de histórico que já existem continuam como estão; entram só os que faltam. O histórico fica em ordem de data.
4. Os materiais do backup atualizam os dados e as quantidades do estoque. Cada mudança de quantidade vai para o histórico.
5. Por padrão, o sistema baixa antes um backup do estado atual, por segurança.
6. A importação fica registrada no histórico. Importar o mesmo arquivo de novo não duplica nada.

O PDF e o Excel servem para leitura. A restauração usa o arquivo **JSON**.

**Proteção dos registros:** quando o backup mensal é ativado, as abas *Histórico* e *Pedidos* da planilha ficam protegidas. Só o dono da planilha consegue editá-las à mão; o sistema continua gravando normalmente.

**Onde guardar:** os arquivos contêm dados pessoais. Guarde-os em local de acesso restrito, como uma pasta do Porta-arquivos do Comunica ES. **Nunca** coloque backups no repositório do GitHub, que é público.

## LGPD

- **Aviso de privacidade:** fica na página de pedidos, logo abaixo dos dados do solicitante, e também abre pelo link no rodapé.
- **Contato do encarregado:** preencha `ENCARREGADO_NOME` e `ENCARREGADO_EMAIL` no `config.js` com o contato do Encarregado pelo Tratamento de Dados Pessoais (DPO) do IEMA. Enquanto estiverem vazios, o aviso orienta a procurar o canal do encarregado no site oficial do IEMA.
- **Prazo de guarda:** `PRAZO_GUARDA` define o texto sobre por quanto tempo os dados ficam guardados. O padrão remete à Tabela de Temporalidade de Documentos.
- **Dados no navegador:** a caixa "Não lembrar meus dados neste computador" **vem marcada** na página do solicitante e no login do gestor. O solicitante ou o gestor pode desmarcá-la no seu próprio computador. No login do gestor, desmarcada, o usuário (nunca a senha) fica salvo e o acesso continua aberto ao fechar o navegador; marcada, nada fica guardado e o acesso vale só enquanto a aba estiver aberta.
- **Revisão:** valide o texto do aviso com o encarregado ou a assessoria jurídica do IEMA.
- **Proteção contra fórmulas:** textos digitados nos formulários (nome, observação etc.) são sempre gravados na planilha como texto e nunca viram fórmulas.

## E-mails (somente consulta)

- **Quando são enviados:** o solicitante recebe e-mail somente nas etapas **Aguardando retirada** e **Recusado**. Não há e-mail de pedido recebido nem de entrega realizada.
- **Escolher as etapas com e-mail:** a lista `EMAILS_DE_ETAPA`, no início do `Code.gs`, define as etapas que geram e-mail (hoje, `'Aguardando retirada'` e `'Recusado'`). Para avisar também em outras, acrescente o nome: `'Em Análise / Separação'` (confirmação do pedido, com cópia oculta ao almoxarifado), `'Entrega total realizada'` ou `'Entrega parcial realizada'`. Com `ENVIAR_EMAIL = false`, nenhum e-mail de etapa é enviado.
- **Continuam sendo enviados** (não são e-mails de etapa): o aviso ao almoxarifado quando o solicitante deixa uma mensagem, a resposta do gestor ao solicitante, o código de recuperação de senha e os backups.
- **Materiais disponíveis para retirada:** ao passar para **Aguardando retirada**, sai um e-mail específico ("Materiais disponíveis para retirada – pedido …"), no lugar do e-mail genérico de mudança de status. O local e o horário citados vêm de `LOCAL_RETIRADA` ("no Almoxarifado do IEMA") e `HORARIO_RETIRADA` ("em horário de expediente"), no início do `Code.gs`.
- **Sem resposta:** todos os e-mails do sistema saem como "não responda" (`noReply`). Em contas Gmail comuns, que não aceitam esse recurso, a resposta é desviada para um endereço inexistente, então ninguém recebe respostas.
- **Aviso no e-mail:** a mensagem informa, em destaque, que é **automática e não deve ser respondida**, e traz o link para acompanhar o pedido.
- **Cópia ao almoxarifado:** o e-mail do contato do almoxarifado recebe **cópia oculta** de cada pedido novo. O solicitante não vê esse endereço.
- **Contas Google Workspace (institucionais):** o e-mail sai de um endereço **no-reply** do domínio, que não aceita resposta.
- **Contas Gmail comuns:** o Google não oferece o remetente no-reply. A resposta é desviada para um endereço inexistente, então ninguém a recebe.
- **Desligar os e-mails:** mude `ENVIAR_EMAIL` para `false` no início do `Code.gs` e publique uma nova versão.
- **Limite diário do Google:** cerca de 100 e-mails por dia em contas Gmail e 1.500 em contas Workspace.

## Problemas comuns

**O catálogo não aparece em outra máquina, ou os pedidos não chegam ao gestor**
- **Aviso amarelo de "Modo demonstração" na página:** o `API_URL` está vazio. Faça a Parte 2.
- **Mensagem de erro no lugar do catálogo:** confira três coisas:
  - a URL termina em `/exec`;
  - o tipo da implantação é **App da Web**;
  - "Quem pode acessar" está como **Qualquer pessoa**.
- **Trocou o `Code.gs`?** Publique uma **nova versão** da implantação.

**Depois de atualizar, a área do gestor mostra erro de autorização**
Isso acontece quando o Google não pediu a autorização das novas permissões ao publicar a versão. Para resolver:
1. No Apps Script, escolha a função **instalarBackupMensal** na lista ao lado de **Executar** e clique em **Executar**.
2. Autorize o acesso.

Isso é feito uma única vez.

**Aparece "Erro no servidor: Invalid time value"**
O servidor encontrou, numa planilha, uma data inválida (por exemplo, texto ou valor estranho numa célula de data). Nesta versão isso não trava mais nenhuma tela: a linha aparece sem data.
1. Cole o `Code.gs` novo no Apps Script e publique uma **nova versão** da implantação.
2. Para achar as células com problema, abra a planilha e use o menu **Almoxarifado › Verificar datas da planilha**. Ele lista a aba, a linha e a coluna. Corrija ou apague a data dessas células.
3. Se uma mensagem de erro aparecer de novo, ela traz a ação entre colchetes (ex.: `[ação: painel]`), e o detalhe fica em *Execuções* no Apps Script.

**O backup mensal não chegou aos e-mails**
Confira nesta ordem:
1. **Pasta de spam** de subad@iema.es.gov.br, subad.iema2026@gmail.com e almoxarifado@iema.es.gov.br. O remetente é o próprio endereço da conta que publicou o Apps Script.
2. Na área do gestor, aba *Relatórios*, o quadro do backup mostra se o envio está **ativo**, se há mês **pendente** e o último erro ("Atenção: …").
3. Se aparecer **"Backup pendente"**, clique em **Enviar backup de … agora**. Para enviar direto pelo Apps Script, execute a função **enviarBackupsPendentesAgora** e autorize o acesso quando o Google pedir.
4. Se aparecer **"Envio do dia 1º ainda não ativado"**, execute **instalarBackupMensal** como acima. Isso instala o gatilho do dia 1º (6h) e a verificação diária (7h).
5. Em *Gatilhos* (ícone de relógio, no menu do Apps Script), devem existir dois: `backupMensal` (mensal, dia 1º) e `verificarBackupPendente` (diário).
6. Em caso de falha, os próprios endereços recebem um e-mail "ATENÇÃO: backup mensal não enviado" com o motivo.

**As fotos não aparecem**
Confira se o arquivo `imagens.js` foi enviado ao repositório, na raiz, junto com os outros.

## Configurações (`config.js`)

| Opção | Para que serve |
|---|---|
| `API_URL` | Endereço do App da Web. Vazio = modo demonstração |
| `ESTOQUE_BAIXO` | A partir de quantas unidades o material aparece como estoque baixo |
| `ATUALIZAR_A_CADA` | Intervalo (segundos) da atualização em tempo real (padrão 6) |
| `SETORES` | Lista suspensa de setores (siglas) |
| `DOMINIO_EMAIL` | Domínio de e-mail aceito nos pedidos (`iema.es.gov.br`) |
| `ENCARREGADO_NOME`, `ENCARREGADO_EMAIL` | Contato do Encarregado de Dados (DPO) do IEMA, mostrado no Aviso de privacidade |
| `PRAZO_GUARDA` | Texto sobre o prazo de guarda dos dados no Aviso de privacidade |
| `GOVERNO`, `ORGAO`, `ALMOXARIFADO` | Textos do cabeçalho, planilhas e relatórios |

No início do `Code.gs`: `MAX_GESTORES` define o número de logins (3), `BACKUP_EMAILS` os destinatários do backup mensal, `BACKUP_MES_INICIAL` o primeiro mês de referência e `ORGAO` o nome do órgão nos e-mails.

## Planilha Google (banco de dados)

| Aba | Conteúdo |
|---|---|
| *Catálogo* | Materiais, quantidades, limite, indisponível, oculto, imagem, estoque mínimo e **Código anterior** (coluna T, preenchida quando o código CAT virou AV) |
| *Pedidos* | Pedidos e andamento |
| *Histórico* | Todas as ações, com a coluna **Responsável** |
| *Imagens enviadas* | Fotos enviadas pelos gestores |
| *Configuração* | Contato do almoxarifado |

Faça as alterações pelo painel do gestor, para que fiquem registradas no histórico.
