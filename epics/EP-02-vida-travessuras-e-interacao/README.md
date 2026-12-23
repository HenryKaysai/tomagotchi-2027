# EP-02 — Vida aquática, travessuras e interações na tela

> **Objetivo:** Dar vida ao pet com nado orgânico, travessuras configuráveis que "incomodam" de forma divertida na tela, carinho, arraste e alimentação com petiscos.
> **Requisitos:** RF-003 · RF-004 · RF-005 · RF-006 · RF-007 · RF-013 · RF-014 · RF-015 · RF-016 · RNF-001 · RNF-003 · RN-01 · RN-02 · RN-03 · RN-06
> **Decisões:** [ADR-001](../../decisions/ADR-001-stack-e-motor-desktop.md), [ADR-003](../../decisions/ADR-003-estrategia-de-testes.md)
> **Prioridade:** 2 · **Status:** entregue · **Sprint:** S01, S02

## 1. Por que este épico
É o coração do pedido original ("só quero que ele me incomode na tela"). Transforma o overlay em um companheiro aquático carismático, reativo e divertido de observar e cutucar durante o dia.

## 2. Escopo
### Dentro
- Máquina de estados de comportamento autônomo (nadar livre, flutuar/descansar, explorar bordas, espiar da lateral).
- Motor de travessuras regulado pelo **Nível de Caos** (`Calmo`, `Normal`, `Travesso`): perseguir o cursor, nadar na frente de onde o mouse está, espiar pela lateral, pousar no topo da janela ativa, soltar bolhas estouráveis pela tela e mostrar balãozinho carente quando ignorado.
- Interações diretas: fazer carinho (reação fofa com corações/brilho), cutucar várias vezes seguidas para deixá-lo "bravinho fofo", chacoalhar o mouse para chamar, estourar bolhas com clique e segurar/arrastar pela tela com retorno suave ao soltar.
- Ação "Dar petisco": solta um petisco na tela que o pet percebe, nada até alcançar e come com animação feliz.

### Fora
- Punições, barra de fome letal ou morte do pet (`RN-01`).
- Manipular o ponteiro real do mouse ou minimizar/fechar janelas do sistema (`PC-003`).

## 3. Casos de uso (visão geral)
| ID | Caso de uso | Ator | Requisitos | Repositórios | Status |
|---|---|---|---|---|---|
| UC-02.01 | Nadar de forma autônoma respeitando limites da tela | Usuário do PC | RF-003, RNF-001, RNF-003 | app | feito |
| UC-02.02 | Incomodar o usuário conforme o Nível de Caos e responder ao chamar com o mouse | Usuário do PC | RF-004, RF-007, RF-014, RN-01, RN-02, RN-03 | app | feito |
| UC-02.03 | Fazer carinho, cutucar e arrastar o pet pela tela | Usuário do PC | RF-005, RF-015, RN-01 | app | feito |
| UC-02.04 | Soltar petisco e alimentar o pet | Usuário do PC | RF-006, RN-01, RN-06 | app | feito |
| UC-02.05 | Estourar bolhas soltas pelo pet na tela | Usuário do PC | RF-013, RN-01, RN-02 | app | feito |
| UC-02.06 | Pousar e espiar sobre o topo da janela ativa | Usuário do PC | RF-016, RN-02, RN-03 | app | feito |
| UC-02.07 | Escolher o modo de movimentação e o tamanho do pet | Usuário do PC | RF-017, RF-018, RN-03 | app | feito |

## 4. Detalhe dos casos de uso

### UC-02.01 — Nadar de forma autônoma respeitando limites da tela
- **Ator e pré-condições:** Pet ativo na tela e fora do Modo Foco (`UC-01.01`).
- **Fluxo principal:**
  1. O motor de comportamento escolhe periodicamente entre nadar para um novo ponto suave, flutuar em repouso ou contornar a borda da área útil da tela.
  2. O movimento usa curvas suaves e orientação natural do corpo (virando suavemente para a direção do nado).
  3. Ao se aproximar das bordas da tela ou da barra de tarefas, o pet desvia suavemente sem sumir fora da área visível.
- **Fluxos alternativos e de erro:**
  - Se o pet ficar preso fora dos limites após mudança de tela, sua posição é corrigida suavemente para dentro da área útil.
- **Regras de negócio:** RN-03.
- **Critérios de aceite:**
  - Dado o pet ativo sem interação manual por 30 segundos, quando o usuário observa a tela, então o pet alterna entre nado suave e repouso mantendo-se dentro dos limites visíveis da área de trabalho.
- **Dados e contrato (alto nível):** `PetMotionState` (`x`, `y`, `vx`, `vy`, `facing`, `pitch`, `state`, `target`).
- **Orientação na direção do nado (adendo de 22/12/2026, a pedido do usuário):** o motor calcula `pitch`, a inclinação real do caminho (suavizada, até ~80° para cima ou para baixo, nivelando ao flutuar, parar ou espiar a borda), e o modelo 3D inteiro gira `facing × pitch` para o focinho apontar para onde o pet vai. A água-viva, que nada com o sino para cima, mantém a inclinação leve própria; arrastado, ninguém gira.
- **Interface:** Renderização em Canvas 2D a 30–60 FPS.
- **Rastro de nado (adendo de 22/12/2026, a pedido do usuário):** enquanto nada, o pet deixa um **rastro de água** bem sutil, formado como uma esteira de verdade: a cada ~10 px de caminho, um anel de onda difuso (degradê, sem linha dura) fica na **ponta do rabo** (o ponto da cauda de cada modelo 3D é projetado na tela a cada frame, então o rastro sai do rabo mesmo com o corpo ondulando; na água-viva, sai de baixo dos tentáculos), cresce e some em ~1,1 s, junto com um brilho bem leve de água mexida. Os anéis mais antigos estão maiores, então juntos formam um véu que se abre atrás do pet. Por serem só círculos, funcionam igual em qualquer direção e nas curvas. A direção vem do deslocamento real do pet na tela (suavizado), sem sorteio; saltos (soltar depois de arrastar, pousar) recomeçam o rastro. Opacidade máxima de 8,5% por anel, com uma sombra bem fraca na borda para aparecer de leve em papel de parede claro. Só muito de vez em quando sai uma microbolhinha (em média a cada ~14 s). Tudo acompanha o tamanho do pet, não aparece parado, arrastado, comendo ou pousado, some no Modo Foco e nunca é clicável (`app/src/core/effects/swimWake.ts`, `renderSwimWake`). Versões anteriores, descartadas a pedido do usuário: esteira em V de traços (não parecia água), arcos e redemoinhos sorteados (pareciam aleatórios), tracinhos retos e uma faixa contínua presa à cauda (deformava com o corpo e falhava em algumas direções).

### UC-02.02 — Incomodar o usuário conforme o Nível de Caos e responder ao chamar com o mouse
- **Ator e pré-condições:** Pet ativo na tela; cursor do mouse visível no monitor.
- **Fluxo principal:**
  1. Conforme o Nível de Caos configurado (`Calmo`, `Normal`, `Travesso`), o agendador dispara travessuras em intervalos proporcionais.
  2. Entre as travessuras disponíveis: perseguir o ponteiro do mouse a pequena distância, cruzar na frente do cursor soltando bolhas, espiar pela lateral/canto inferior da tela e exibir balãozinho expressivo pedindo carinho quando fica tempo sem interação.
  3. Quando o usuário chacoalha o mouse rapidamente de um lado para o outro (gesto de chamar), o pet detecta o movimento e nada rapidamente até próximo do cursor.
  4. Ao alterar o Nível de Caos no menu da bandeja ou clique direito, a frequência e proximidade das travessuras são atualizadas imediatamente.
- **Fluxos alternativos e de erro:**
  - Em `Calmo`, o pet prefere permanecer próximo às bordas da tela e raramente vai até o cursor por conta própria, mas ainda responde quando chamado ao chacoalhar o mouse.
  - Se o usuário passar dias sem interagir, o pet apenas exibe balãozinho de saudade e pede atenção extra, sem penalidade.
- **Regras de negócio:** RN-01, RN-02, RN-03.
- **Critérios de aceite:**
  - Dado o Nível de Caos em `Travesso`, quando o usuário movimenta o mouse pela tela, então o pet executa comportamentos de perseguição/bolhas ou aparição próxima ao cursor sem roubar foco nem bloquear cliques fora do corpo do pet.
  - Dado o Nível de Caos alterado para `Calmo`, quando o usuário continua usando o PC, então o pet reduz a frequência das travessuras e passa a priorizar as bordas da tela.
  - Dado o pet distante do cursor, quando o usuário chacoalha rapidamente o mouse de um lado para o outro, então o pet nada rapidamente até próximo ao ponteiro.
- **Dados e contrato (alto nível):** `ChaosLevel` (`calm` | `normal` | `mischievous`), `MischiefEvent`, `MouseShakeDetector`, `BubbleParticle`.
- **Interface:** Bolhas animadas, balões expressivos sobre o pet e menu rápido de Nível de Caos.
- **Balãozinho de fala (adendo de 22/12/2026, a pedido do usuário):** balão compacto (fonte 11 px, 23 px de altura, setinha menor e mais perto do pet) e 54 frases curtas em pt-BR (até 25 caracteres: pedidos de carinho e petisco, lembretes leves de água, pausa e postura, incentivos e brincadeiras de bicho d'água), em `NEEDY_PHRASES`. As frases saem de um baralho embaralhado: todas aparecem uma vez antes de qualquer repetição e nunca a mesma duas vezes seguidas.

### UC-02.03 — Fazer carinho, cutucar e arrastar o pet pela tela
- **Ator e pré-condições:** Pet visível na tela.
- **Fluxo principal:**
  1. Quando o usuário clica suavemente ou passa o mouse repetidamente sobre o pet (carinho), o pet entra em estado feliz, exibe partículas de coração/brilho e uma expressão contente.
  2. Quando o usuário cutuca o pet clicando várias vezes seguidas em curto intervalo (4+ cliques em 2 segundos), o pet entra em reação de "bravinho fofo" específica da espécie (axolote inflando bochechas, arraia dando giro rápido, água-viva dando um "choquinho" visual) e depois se acalma.
  3. Quando o usuário pressiona e segura o botão esquerdo sobre o pet e arrasta, o pet acompanha o cursor com animação de "segurado/balançando".
  4. Ao soltar o botão do mouse, o pet retoma o nado suavemente a partir da nova posição.
- **Fluxos alternativos e de erro:**
  - Se o usuário soltar o pet muito próximo à borda, a posição é ajustada para dentro da área visível.
- **Regras de negócio:** RN-01.
- **Critérios de aceite:**
  - Dado o pet nadando na tela, quando o usuário faz carinho clicando ou acariciando sobre ele, então o pet exibe reação visual imediata (corações/brilho e expressão feliz).
  - Dado o pet visível na tela, quando o usuário clica nele 4 ou mais vezes em 2 segundos, então o pet exibe a animação de "bravinho fofo" da sua espécie e retorna ao estado normal em seguida.
  - Dado o pet na tela, quando o usuário clica, arrasta para outro canto e solta, então o pet acompanha o movimento com reação de segurado e volta a nadar suavemente na nova posição.
- **Dados e contrato (alto nível):** Eventos de ponteiro (`pet`, `poke`, `dragStart`, `dragMove`, `dragEnd`) e contador de cliques em janela deslizante.
- **Interface:** Partículas de coração/brilho, efeito de "bravinho fofo"/choquinho e pose de arraste no Canvas 2D.

### UC-02.04 — Soltar petisco e alimentar o pet
- **Ator e pré-condições:** Pet ativo na tela e fora do Modo Foco.
- **Fluxo principal:**
  1. O usuário clica com o botão direito no pet (ou no menu da bandeja) e seleciona "Dar petisco".
  2. Um petisco aquático aparece flutuando/descendo lentamente na tela.
  3. O pet detecta o petisco, muda para o estado de busca e nada diretamente até ele.
  4. Ao alcançar o petisco, o pet o come com animação de satisfação e partículas festivas.
- **Fluxos alternativos e de erro:**
  - Se o usuário acionar "Dar petisco" enquanto já há petiscos ativos (limite de 3 simultâneos), o pet come em sequência do mais próximo ao mais distante.
- **Regras de negócio:** RN-01, RN-06.
- **Critérios de aceite:**
  - Dado o pet ativo na tela, quando o usuário aciona "Dar petisco" pelo menu de contexto ou bandeja, então um petisco aparece na tela e o pet nada até ele para comê-lo exibindo animação de satisfação.
- **Dados e contrato (alto nível):** `Treat` (`id`, `x`, `y`, `vy`), estado `chasing_treat` e `eating`.
- **Interface:** Menu de contexto em pt-BR e sprite/desenho do petisco na camada overlay.

### UC-02.05 — Estourar bolhas soltas pelo pet na tela
- **Ator e pré-condições:** Pet soltou uma ou mais bolhas subindo na tela (`UC-02.02`).
- **Fluxo principal:**
  1. As bolhas sobem suavemente pela tela com hitbox clicável individual (áreas fora das bolhas e do pet continuam com *click-through*).
  2. Quando o usuário clica em uma bolha, ela estoura imediatamente com animação de gotículas/respingo.
  3. O pet olha ou reage brevemente com curiosidade/alegria ao estouro.
- **Fluxos alternativos e de erro:**
  - Se o usuário não clicar na bolha, ela sobe até o topo da tela e desaparece suavemente sem acumular memória.
- **Regras de negócio:** RN-01, RN-02.
- **Critérios de aceite:**
  - Dado que há bolhas subindo na tela, quando o usuário clica sobre uma bolha, então a bolha estoura com animação de respingo e desaparece sem bloquear cliques fora da área da bolha.
- **Ajustes do usuário (adendo de 22/12/2026, a pedido do usuário):** as bolhas incomodavam na tela. Agora nascem pequenas e quase transparentes por padrão: `bubbleSizePercent` 35% (de 20% a 100%) e `bubbleOpacityPercent` 20% (de 0% a 100%), ajustáveis por dois controles deslizantes na seção "Bolhas na tela" das configurações. Com opacidade 0% o pet não solta bolhas, para não haver bolha invisível clicável.
- **Dados e contrato (alto nível):** `Bubble` (`id`, `x`, `y`, `radius`, `vy`, `popped`) incluída na lista de hitboxes interativas; `PetProfile.bubbleSizePercent` e `PetProfile.bubbleOpacityPercent` (inteiros, validados no TypeScript e no Rust).
- **Interface:** Bolhas translúcidas e partículas de estouro no Canvas 2D.

### UC-02.06 — Pousar e espiar sobre o topo da janela ativa
- **Ator e pré-condições:** Pet ativo na tela e outra janela aberta no sistema operacional (ex.: navegador).
- **Fluxo principal:**
  1. Quando o agendador escolhe o comportamento de "pousar na janela", a camada nativa consulta o retângulo da janela atualmente em foco no SO.
  2. Se a janela ativa tiver espaço visível acima da sua borda superior, o pet nada até lá e pousa/espia por cima dela balançando suavemente a cauda/tentáculos.
  3. Se a janela ativa se mover, minimizar ou perder foco, o pet volta a nadar livremente.
- **Fluxos alternativos e de erro:**
  - Se a janela estiver maximizada (sem margem no topo) ou o SO não expor a geometria da janela ativa (ex.: Linux Wayland), o pet faz fallback elegante pousando/espiando pela borda superior ou inferior da tela.
- **Regras de negócio:** RN-02, RN-03.
- **Critérios de aceite:**
  - Dado uma janela não maximizada em foco no Windows, quando o pet aciona o comportamento de pousar na janela, então ele se posiciona sobre a borda superior dessa janela sem roubar o foco de digitação.
  - Dado um ambiente onde a geometria da janela ativa não está disponível ou a janela está maximizada, quando o comportamento é acionado, então o pet faz fallback suave para a borda da tela sem erro.
- **Dados e contrato (alto nível):** Consulta nativa `get_active_window_rect()` (Win32 `GetForegroundWindow` + `GetWindowRect` no Windows; fallback em Linux).
- **Interface:** Pose de "pousado/espiando" sobre a borda da janela no Canvas 2D.

### UC-02.07 — Escolher o modo de movimentação e o tamanho do pet (adendo pós-MVP, 22/12/2026)
- **Ator e pré-condições:** Usuário com o painel de configurações aberto; pede menos interrupção ou um pet maior/menor.
- **Fluxo principal:**
  1. Na seção "Movimento na tela", o usuário vê os 5 modos ordenados do que mais atrapalha ao que menos atrapalha, cada um com um medidor de bolinhas e uma descrição curta.
  2. Ao escolher um modo, o pet muda o jeito de se mover na hora (sem reiniciar) e a escolha fica salva no perfil (`movementMode`).
  3. Na seção "Tamanho do pet", o usuário ajusta o controle deslizante de 50% a 200% (`petSizePercent`, padrão 100%); o desenho, a área de clique, a margem das bordas e o balão de fala acompanham o tamanho.
- **Modos (`app/src/core/motion/movementMode.ts`):**

| Modo | Onde anda sozinho | Ritmo | Travessuras que ainda acontecem |
| --- | --- | --- | --- |
| Explorador (padrão) | Tela toda | Normal | Todas |
| Tranquilo | Tela toda | 60% da velocidade, para 2,6× mais | Espiar na borda, pousar na janela, balão de carência |
| Pelas bordas | Anda ao redor da tela pelas beiradas, sem cruzar o meio; espia só na borda em que já está | 60% | Espiar na borda, balão de carência |
| Cantinho | Caixa no canto da tela mais próximo de onde foi deixado | 45%, para 2,6× mais | Balão de carência |
| Quietinho | Fica boiando no lugar onde foi deixado | Só flutua | Balão de carência |

- **Fluxos alternativos e de erro:**
  - Chamar chacoalhando o mouse, dar petisco e arrastar funcionam em todos os modos; no Cantinho e no Quietinho, o lugar onde o pet termina (ao soltar, comer ou atender o chamado) vira o novo canto/ponto.
  - Valor de modo inválido no perfil volta para Explorador e tamanho fora da faixa é limitado a 50%–200%, nos dois lados (TypeScript e Rust).
- **Regras de negócio:** RN-03.
- **Critérios de aceite:**
  - Dado o modo Quietinho, quando o pet fica 60 segundos sem interação, então ele permanece no mesmo lugar, só boiando.
  - Dado o modo Pelas bordas, quando o pet passeia sozinho, então ele nunca atravessa o meio da tela.
  - Dado o tamanho em 200%, quando o pet é exibido, então ele aparece com o dobro do tamanho, nítido, e a área de clique acompanha.
- **Dados e contrato (alto nível):** `PetProfile.movementMode` (`explorer` | `relaxed` | `edges` | `corner` | `still`) e `PetProfile.petSizePercent` (50–200); `PetMotionEngine.setMovementMode`, `setPetSize` e `getRoamBox`; filtro `movementModeAllowsMischief`.
- **Interface:** Seções "Movimento na tela" e "Tamanho do pet" na janela de configurações.

## 5. Dependências e riscos
- Depende de `EP-01` (janela overlay funcional e *click-through*).
- **Risco de UX:** equilíbrio da frequência das travessuras em `Normal` vs `Travesso` (ajustável facilmente via constantes testadas com a usuária).

## 6. Lacunas
Ver `PC-002` e `PC-003` em [perguntas-ao-cliente.md](../../docs/perguntas-ao-cliente.md).
