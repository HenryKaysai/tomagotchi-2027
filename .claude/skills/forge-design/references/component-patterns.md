# Catálogo de decisão de componentes

Referência obrigatória do `forge-design`. Antes de montar cada região da tela, escolha o
componente **pela tarefa do usuário**, não pelo que parece mais rico. Cada escolha vai numa linha da
seção **Componentes escolhidos** do relatório da task: `região → componente (motivo em uma frase)`.

Fontes: blueprints do designsystems.surf (tabs, segmented control, chips), Visual Vocabulary do
Financial Times e o método do skill `dataviz` (forma → cor → marcas → acessibilidade).

## 1. Alternar o que a tela mostra

| Situação | Use | Não use |
|---|---|---|
| Recortes da **mesma lista**, com as mesmas colunas, em que a contagem importa (ex.: Urgentes / Todos / Arquivados) | **Abas de visualização** com contagem; a 1ª aba é a mais urgente (estilo em DESIGN.md › Components) | Seções empilhadas na mesma lista quando cada grupo passa de ~5 itens; botões soltos |
| 2–3 visões **do mesmo dado** com troca em outro eixo (Mês / Trimestre; Lista / Mapa) | **Segmented control** pequeno, alinhado à direita do título do bloco | Abas (sugerem conteúdo diferente); dropdown para só 2 opções |
| Seções **diferentes** do mesmo registro (ex.: Histórico / Pedidos / Dados) | **Abas** abaixo do cabeçalho do registro | Página longa com tudo empilhado; abas dentro de abas |
| Filtros combináveis (ex.: origem, cidade, situação) | **Chips de filtro** numa linha acima da lista + "Limpar" | Abas (são exclusivas); filtro escondido num modal |
| Mais de 5 opções exclusivas ou rótulos longos | **Select** | Segmented control ou abas que quebram linha |
| Ligar ou desligar uma preferência | **Switch** com rótulo | Checkbox para efeito imediato |

Regras das abas: no máximo 5, rótulos de até 2 palavras, uma sempre ativa, contagem quando o número
ajuda a decidir, abas nunca escondem a ação principal. Se uma aba fica vazia, ela continua visível
com `0` e o estado vazio aparece dentro dela.

## 2. Mostrar números

Decida a forma **antes** da cor. Às vezes a resposta não é gráfico.

| O dado é… | Use | Não use |
|---|---|---|
| Um valor atual + tendência | **Stat tile**: rótulo, valor em destaque e comparação (tipografia em DESIGN.md › Components), sparkline opcional (`forge-sparkline.js`) | Gráfico de uma barra; donut de 2 fatias |
| O número que a tela existe para mostrar | **Número de destaque** (o maior token tipográfico de número do DESIGN.md) com a comparação ao lado | Card com ícone colorido |
| Progresso contra uma meta | **Meter**: barra fina com o texto do valor ao lado (ex.: "412 de 500 · 82%") | Gauge circular; pizza |
| Comparar tamanhos entre itens | **Barras** (`forge-bar-chart.js`); horizontais quando os nomes são longos ou há mais de 7 itens | Pizza; barras 3D; cor diferente por barra |
| Evolução no tempo | **Linha** (`forge-line-chart.js`); área só para uma série | Barras para mais de 12 pontos |
| Realizado × projetado / meta | **Linha realizada (cor de resultado) + linha projetada (cor de contexto) + linha de meta** | Dois eixos Y |
| Uma série é a história, o resto é contexto | **Ênfase**: a série ou barra da história na cor de resultado, o resto na cor de contexto | Uma cor por série |
| Parte do todo, até 5 partes | **Barra empilhada horizontal** com rótulos | Pizza com mais de 5 fatias |
| Ranking (ex.: produtos, curva ABC) | **Tabela ordenada** com barra inline fina na coluna de valor | Gráfico de barras com 30 itens |
| Mais de 7 categorias que importam | **Tabela** (ou tabela + gráfico) | Mais cores |

Regras de gráfico (do `dataviz`):
- **Cor**: o papel da cor vem de DESIGN.md › Components › `chart` (cor de resultado e cor de contexto, decididas
  na entrevista de taste). A cor de contexto precisa de ≥ 3:1 (elemento gráfico). Cores de status só com
  significado de status. Nada de paleta arco-íris; com mais de 3 séries, valide com o `validate_palette.js` do
  `dataviz` ou facete em gráficos pequenos.
- **Um eixo só.** Duas grandezas diferentes → dois gráficos.
- **Marcas finas**: linha 2px, barra com no máximo 40px e topo arredondado 4px, grade e eixo em linhas finas
  (tokens em DESIGN.md › `chart`).
- **Rótulos seletivos**: valor só no ponto que importa (último, máximo, meta); texto sempre em token de
  texto, nunca na cor da série.
- **Legenda** obrigatória com 2+ séries; série única dispensa (o título nomeia).
- Título do gráfico diz a conclusão quando ela existe ("Outubro fecha 18% abaixo da meta"), não só o nome
  da métrica.
- Todo gráfico tem um jeito de ver os números (tooltip descrito no relatório ou tabela ao lado).

### Gráficos no HTML

Desenhe o gráfico como **SVG inline** no HTML da superfície (barras como `<rect>`, linha como `<polyline>` com os pontos
calculados), com as cores dos tokens de papel do DESIGN.md (resultado, contexto, grade e eixo, texto). O `draw.py` importa o SVG
como vetor editável. Regras: eixo e grade discretos, rótulo direto na série em vez de legenda quando couber, meta como linha
tracejada com rótulo, e os valores reais do domínio (fictícios). Precisa de um gráfico que não cabe em SVG simples (mapa,
sankey)? Registre a escolha no relatório e desenhe a versão mais simples que responde à tarefa.

## 3. Listas e registros

| Situação | Use | Não use |
|---|---|---|
| Registros com 3+ atributos comparáveis | **Tabela em linhas** com divisória fina (altura da linha pela calibração do DESIGN.md) | Grade de cards |
| Lista no mobile | **Linhas empilhadas** (nome em cima, metadados embaixo, chevron) | Tabela com rolagem horizontal |
| Itens visuais (fotos de produto) | Grade de cards | Tabela |
| Muitos registros | **Paginação** no rodapé ("1–20 de 46") | Rolagem infinita em telas de gestão |
| Ação por linha | Linha clicável + 1 ação explícita; demais em menu `…` | Vários botões coloridos por linha |
| Estado do registro | **Ícone + texto** neutros; cor só se o estado for urgente | Badge colorido para todo estado |
| Próxima ação num registro de processo | **Texto da ação** na linha ("Concluir revisão"), botão primário só no próximo da fila | Botão primário em toda linha |

## 4. Criar, editar e confirmar

| Situação | Use | Não use |
|---|---|---|
| Criar ou editar com até ~6 campos sem perder a lista | **Painel lateral** (acabamento e largura no DESIGN.md) | Modal pequeno com rolagem |
| Formulário longo ou com seções | **Página própria** com seções e salvar fixo no rodapé | Painel lateral comprido |
| Processo em etapas obrigatórias (ex.: cadastro → revisão → confirmação) | **Stepper** horizontal com etapas numeradas (concluída vira check) e a atual em ênfase | Abas (permitem pular etapa) |
| Confirmar ação irreversível | **Diálogo** com o nome do item e o botão de ação descrevendo o efeito ("Excluir item") | "Tem certeza?" com OK/Cancelar |
| Retorno de ação concluída | **Confirmação inline** curta ("Salvo") perto da ação | Modal de sucesso |
| Erro de campo | Mensagem abaixo do campo, com ícone, ligada ao campo | Toast genérico |
| Aviso que afeta a tela toda (ex.: conta inativa, desktop recomendado) | **Faixa** no topo, dispensável | Modal bloqueante |

## 5. Navegar

| Situação | Use |
|---|---|
| Áreas principais do perfil | Barra lateral (desktop) / barra de abas inferior (mobile, até 5) |
| Registro dentro de uma área | Breadcrumb curto ("Clientes / Nome do registro") |
| Ações secundárias raras | Menu `…` |
| Explicar um ícone sem rótulo | Tooltip (mas prefira o rótulo) |

## Antes de entregar

- Toda região tem uma linha em **Componentes escolhidos** no relatório da task.
- Nenhuma escolha cai na coluna "Não use".
- Controles iguais viraram componente reutilizável na tela (isso no `draw.py`); controle do mesmo
  tipo com aparência diferente sem motivo é sinal de inconsistência.
