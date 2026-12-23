# app/ — aplicativo desktop tomagotchi-2027

Código-fonte do aplicativo desktop **tomagotchi-2027** em **Tauri v2** (Rust + TypeScript estrito + Vite + HTML5 Canvas 2D), com operação 100% offline e sem telemetria ([ADR-001](../decisions/ADR-001-stack-e-motor-desktop.md), [ADR-002](../decisions/ADR-002-organizacao-do-repositorio.md), [ADR-004](../decisions/ADR-004-qualidade-e-ferramentas.md)).

## Pré-requisitos locais

- **Node.js (LTS)** e `npm`
- **Rust** (toolchain estável via `rustup`, com `cargo`, `rustfmt` e `clippy`)
- **Windows 10/11 (alvo principal, `RNF-002`):**
  - Microsoft Edge WebView2 (nativo nas versões atuais do Windows 10/11)
  - Microsoft C++ Build Tools (*Desktop development with C++*) para compilação do backend Rust
- **Linux (desenvolvimento, sessão X11 ou XWayland conforme `UC-01.01`):**
  - Bibliotecas de sistema para GTK / WebKitGTK e bandeja do sistema (ex. em Debian/Ubuntu: `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`, `libxdo-dev`, `libssl-dev`, `build-essential`)
  - Preferir sessão X11/XWayland no Linux para transparência e *click-through* global ([ADR-001](../decisions/ADR-001-stack-e-motor-desktop.md))

## Estrutura esperada do projeto

```text
app/
├── package.json            # Scripts Vite, Vitest, Tauri CLI, TypeScript e Biome
├── tsconfig.json           # TypeScript em modo strict
├── biome.json              # Configuração de lint e formatação TS
├── vite.config.ts          # Build e servidor de desenvolvimento Vite
├── index.html              # Ponto de entrada do overlay transparente
├── settings.html           # Ponto de entrada da janela secundária de configurações (S02-AP-05)
├── src/                    # Frontend TypeScript + Canvas 2D
│   ├── core/               # Lógica pura de simulação (sem DOM, Canvas ou API de janela)
│   │   ├── overlay/        # Click-through seletivo por hitbox e ponte com a janela nativa
│   │   ├── storage/        # Schema, validação e fallback seguro do PetProfile
│   │   ├── state/          # Estado global da aplicação (ex.: Modo Foco, S01-AP-02)
│   │   ├── motion/         # Motor de nado autônomo, limites da área útil e pouso em janela (S01-AP-03, S02-AP-03)
│   │   ├── mischief/       # Agendador de travessuras e chacoalhar do mouse (S01-AP-04)
│   │   ├── treats/         # Sistema de petiscos e alimentação na tela (S02-AP-01)
│   │   ├── species/        # Catálogo das 4 espécies, paletas e física de tentáculos (S02-AP-04)
│   │   └── interaction/    # Máquina de interações (carinho, cutucar, arrastar/soltar, S01-AP-05)
│   ├── render/             # Renderização procedural das 4 espécies (3D em three/), efeitos e menu rápido (S01-AP-03+)
│   ├── settings/           # Painel leve de configurações em pt-BR, autostart bridge e view (S02-AP-05)
│   ├── main.ts             # Inicialização do canvas transparente, motor de nado e pontes Tauri/navegador
│   └── **/__tests__/      # Testes unitários Vitest colocalizados aos módulos
└── src-tauri/              # Backend nativo Rust (Tauri v2)
    ├── Cargo.toml          # Dependências Tauri v2 e plugins (ex.: tauri-plugin-autostart)
    ├── tauri.conf.json     # Janela overlay transparente, frameless, always-on-top e sem foco automático
    ├── capabilities/       # Permissões ACL das janelas main (default.json) e settings (settings.json)
    ├── icons/              # Ícones PNG/ICO usados no bundle e janela
    └── src/                # Janela overlay (overlay.rs), janela ativa (active_window.rs), configurações (settings_window.rs), autostart (autostart.rs), bandeja (tray.rs), persistência (storage.rs) e comandos (lib.rs)
```

> **Separação entre simulação e renderização ([ADR-003](../decisions/ADR-003-estrategia-de-testes.md)):** toda regra de comportamento, física simplificada, colisões de borda, agendador e serialização fica em `app/src/core/` como funções/classes puras testáveis sem DOM/Canvas; `app/src/render/` apenas consome o estado calculado e desenha no Canvas 2D.

## Comandos

Execute os comandos a partir da raiz do repositório (`tomagotchi-2027`).

### Desenvolvimento

```bash
# Instalar dependências JS
npm --prefix app install

# Iniciar o aplicativo desktop completo (Vite + Tauri v2)
npm --prefix app run tauri dev

# Iniciar apenas o frontend Vite (para iterar no Canvas sem janela nativa)
npm --prefix app run dev
```

### Build e compilação

```bash
# Verificar build do frontend e compilação Rust (equivalente a forge.toml › [tests.app].build)
npm --prefix app run build && cargo check --manifest-path app/src-tauri/Cargo.toml

# Gerar executável / instalador desktop (Tauri v2)
npm --prefix app run tauri build
```

### Testes unitários ([ADR-003](../decisions/ADR-003-estrategia-de-testes.md))

```bash
# Suíte completa unitária: Vitest (TS) + Cargo (Rust) (forge.toml › [tests.app].fast)
npm --prefix app run test -- --run && cargo test --manifest-path app/src-tauri/Cargo.toml

# Apenas testes TypeScript (Vitest)
npm --prefix app run test -- --run

# Teste focado TypeScript por filtro (forge.toml › [tests.app].focused)
npm --prefix app run test -- --run <filtro>

# Apenas testes Rust (Cargo)
cargo test --manifest-path app/src-tauri/Cargo.toml
```

No fluxo do Forge, o orquestrador executa as suítes via `suite.py`:

```bash
python3 .claude/skills/forge-run/scripts/suite.py --repo app fast
python3 .claude/skills/forge-run/scripts/suite.py --repo app focused --filter <filtro>
python3 .claude/skills/forge-run/scripts/suite.py --repo app build
```

### Verificação de tipos, lint e formatação ([ADR-004](../decisions/ADR-004-qualidade-e-ferramentas.md))

```bash
# Checagem estrita de tipos TypeScript
npm --prefix app run typecheck

# Lint e formatação TypeScript (Biome)
npm --prefix app run lint
npm --prefix app run format

# Checagem de formatação Rust
cargo fmt --manifest-path app/src-tauri/Cargo.toml --check

# Lint estrito Rust (Clippy)
cargo clippy --manifest-path app/src-tauri/Cargo.toml -- -D warnings
```

## Empacotamento e entrega no Windows 10/11 (`RNF-002`)

O alvo principal de distribuição do MVP é **Windows 10/11 (x64)** via instalador gerado pelo **Tauri v2** (`app/src-tauri/tauri.conf.json` com `bundle.active = true` e `targets = "all"`). Execute o empacotamento nativamente em uma máquina Windows para gerar os binários e instaladores finais.

### 1. Pré-requisitos de build no Windows

- **Node.js (LTS)** e `npm`
- **Rust** via `rustup` com toolchain MSVC (`x86_64-pc-windows-msvc`)
- **Microsoft C++ Build Tools** (*Desktop development with C++*)
- **Microsoft Edge WebView2 Runtime** (nativo no Windows 11 e atualizado na maioria das instalações do Windows 10)

### 2. Geração do executável e dos instaladores

Execute os comandos a partir da raiz do repositório (`tomagotchi-2027`):

```powershell
# 1. Instalar dependências do frontend
npm --prefix app install

# 2. (Opcional) Validar qualidade, build e testes unitários antes de empacotar
npm --prefix app run typecheck
npm --prefix app run lint
npm --prefix app run test -- --run
cargo test --manifest-path app/src-tauri/Cargo.toml

# 3. Gerar executável portátil e instaladores Windows (.exe NSIS e .msi)
npm --prefix app run tauri build
```

Para gerar apenas um formato específico de instalador:

```powershell
# Apenas instalador NSIS (.exe)
npm --prefix app run tauri build -- --bundles nsis

# Apenas pacote Windows Installer (.msi)
npm --prefix app run tauri build -- --bundles msi
```

**Artefatos gerados em `app/src-tauri/target/release/`:**
- **Executável portátil:** `tomagotchi-2027.exe`
- **Instalador NSIS (recomendado para entrega direta, `PC-004`):** `bundle/nsis/tomagotchi-2027_0.1.0_x64-setup.exe`
- **Instalador MSI:** `bundle/msi/tomagotchi-2027_0.1.0_x64_en-US.msi`

### 3. Instalação e execução na máquina de destino

1. Copie o instalador (`tomagotchi-2027_0.1.0_x64-setup.exe` ou `.msi`) para o PC com **Windows 10/11**. Não é necessário instalar Node.js, Rust ou ferramentas de desenvolvimento na máquina da usuária final (`RNF-002`).
2. Caso o **Windows Defender SmartScreen** exiba aviso por se tratar de build local ainda sem certificado de assinatura digital, clique em **Mais informações** → **Executar assim mesmo**.
3. Conclua o assistente de instalação (se o **WebView2 Runtime** estiver ausente em versões antigas do Windows 10, o instalador Tauri realiza o download/instalação automática do bootstrapper).
4. Ao iniciar, o aplicativo abre sem ícone na barra de tarefas, exibe o pet sobre a área útil e cria o ícone na área de notificação (bandeja do sistema). As preferências locais são salvas em `%APPDATA%\com.henrykaysai.tomagotchi2027\pet-profile.json`.

### 4. Checklist de verificação manual (Windows 10/11 e desktop)

Antes de entregar o instalador ou validar uma release, confira os itens abaixo em desktop real:

- [ ] **Transparência e overlay:** a janela abre sem bordas ou barra de título, transparente, *always-on-top*, sem aparecer na barra de tarefas e sem roubar foco ao digitar em outro aplicativo (ex.: navegador ou editor de texto).
- [ ] ***Click-through* seletivo:** cliques em áreas vazias fora do pet e fora das bolhas atingem normalmente as janelas abaixo; apenas o corpo do pet, bolhas clicáveis e menu rápido de clique direito interceptam o cursor; ao arrastar o pet rapidamente sobre outras janelas e soltar, o cursor não perde captura e o *click-through* volta a liberar cliques externos.
- [ ] **Bandeja do sistema e Modo Foco:** ícone aparece na bandeja com tooltip exibindo o nome do pet e menu completo em pt-BR (`"Dar petisco"`, `"Modo Foco (pausar)"`, `"Nível de Caos"` com `"Calmo"`, `"Normal"`, `"Travesso"`, `"Configurações"`, `"Sair"`). Ativar `"Modo Foco (pausar)"` oculta o pet, desabilita `"Dar petisco"` na bandeja e libera cliques em toda a tela; desmarcar retoma o nado suavemente. Clicar em `"Sair"` encerra o processo de forma limpa preservando `pet-profile.json` sem arquivos `.tmp` residuais.
- [ ] **Espécies, interações e janela ativa:** em `"Configurações"`, trocar entre **Axolote**, **Arraia** e **Água-viva** substitui o pet imediatamente (sempre 1 ativo), altera variações de cor e nome em tempo real (campo vazio volta ao nome padrão da espécie), `"Dar petisco"` solta até 3 petiscos com perseguição/consumo, bolhas estouram com clique sem bloquear cliques externos, chacoalhar o mouse chama o pet, e com outra janela não maximizada em foco no Windows o pet pousa na borda superior dela sem roubar foco (fazendo fallback para as bordas da tela se maximizada ou sem suporte).
- [ ] **Autostart (`"Iniciar com o sistema"`):** ativar e desativar o switch em `"Configurações"` atualiza o registro de inicialização do usuário no Windows (verificável no Gerenciador de Tarefas → *Inicializar* ou reiniciando a sessão) e, caso o sistema recuse permissão, exibe aviso curto em pt-BR sem travar o aplicativo.
- [ ] **Operação 100% offline e desempenho:** rodando por ~5 minutos desconectado da internet, não há erros de rede e o uso médio permanece leve (< 5% de CPU e < 150 MB de RAM).

## Fundação nativa (S01-AP-01)

- **Janela overlay (`app/src-tauri/tauri.conf.json`, `src/overlay.rs`):** transparente, sem bordas, `alwaysOnTop`, `skipTaskbar`, `focus: false`, ajustada à `work_area` do monitor principal e com evento `"overlay://bounds-changed"` ao alterar escala/resolução.
- **Click-through seletivo:** inicia ignorando eventos de cursor (`set_ignore_cursor_events(true)`), monitora a posição global do cursor no backend Rust contra as hitboxes registradas e aceita bloqueio temporário durante arraste (`set_interactive_lock`).
- **Comandos Tauri expostos:** `load_pet_profile`, `save_pet_profile`, `set_ignore_cursor_events`, `update_hitboxes`, `set_interactive_lock`, `sync_overlay_bounds`, `get_active_window_rect`, `get_app_state`, `set_focus_mode`, `set_chaos_level`, `get_autostart_enabled`, `set_autostart_enabled`, `open_settings_window`.
- **Persistência local (`pet-profile.json` em `app_data_dir`):** schema `PetProfile` (`species`, `colorVariant`, `name`, `chaosLevel`, `autostart`, `version`) com valores padrão (`axolotl`, `pink`, `"Axolote"`, `normal`, `false`, `1`), fallback por espécie para nome/cor vazios, acesso serializado por `Mutex` + arquivo temporário único em `src-tauri/src/storage.rs` e recuperação automática diante de JSON ausente ou corrompido.

## Bandeja do sistema e Modo Foco (S01-AP-02)

- **Menu nativo em pt-BR (`app/src-tauri/src/tray.rs`):** `TrayIcon` com `"Dar petisco"`, `"Modo Foco (pausar)"`, submenu `"Nível de Caos"` (`"Calmo"`, `"Normal"`, `"Travesso"`), `"Configurações"` (abre ou foca a janela secundária de configurações) e `"Sair"` (persiste o perfil atual antes de encerrar o processo), além de tooltip dinâmico com o nome do pet.
- **Eventos e sincronização (`app/src/core/state/`):** `"tray://focus-mode-changed"` e `"tray://chaos-level-changed"` mantêm `AppStateController` e `UpdateLoopCoordinator` sincronizados com a bandeja. Em Modo Foco, o pet desaparece imediatamente, o loop de animação/agendador pausa e a janela libera cliques em toda a tela; ao desativar, o pet retoma suavemente.

## Motor de nado autônomo e renderização do Axolote (S01-AP-03)

- **Simulação pura (`app/src/core/motion/petMotionEngine.ts`):** `PetMotionEngine` alterna entre os estados `swimming`, `floating` e `edge_peek` com curvas suaves de direção, orientação gradual (`facing` e `tilt`), desvio preventivo nas bordas, correção automática quando a área útil redimensiona e cálculo de hitbox dinâmica.
- **Renderização Canvas 2D (`app/src/render/axolotl.ts`, `app/src/render/canvasLoop.ts`):** `renderAxolotl` desenha o Axolote em estilo ilustrado fofo com cauda sinuosa procedural, brânquias externas balançando e olhos expressivos com piscada natural (suportando variantes de cor do `PetProfile`); `PetCanvasLoop` gerencia o ciclo `requestAnimationFrame` com *delta time* limitado (máx. 100 ms) e sincronizado com o Modo Foco.

## Motor de travessuras, bolhas e chamar com o mouse (S01-AP-04)

- **Agendador por Nível de Caos (`app/src/core/mischief/mischiefScheduler.ts`):** `MischiefScheduler` regula frequência, distância do cursor e preferência pelas bordas segundo `CHAOS_PROFILES` (`calm`, `normal`, `mischievous`), disparando eventos `chase_cursor`, `cross_front_bubbles`, `edge_peek`, `needy_bubble` (após inatividade, sem punição, `RN-01`) e `summoned`. Alterações de `chaosLevel` via bandeja ou menu rápido de clique direito (`app/src/render/quickMenu.ts`) atualizam o agendador imediatamente e persistem no `PetProfile` de forma coordenada via `ChaosLevelSyncCoordinator` (`app/src/core/state/chaosSync.ts`), com gravação única por `save_pet_profile` no Tauri e fallback em `localStorage` no navegador.
- **Detecção de chamar com o mouse (`app/src/core/mischief/mouseShakeDetector.ts`):** `MouseShakeDetector` identifica reversões rápidas do ponteiro dentro da janela temporal (filtrando movimentos lineares, curvos ou micro-tremores) e dispara `summoned` mesmo em `calm`, recebendo coordenadas globais do cursor via `"overlay://cursor-moved"` (`app/src-tauri/src/overlay.rs`) quando a janela está em *click-through*.
- **Efeitos visuais (`app/src/core/mischief/bubbles.ts`, `app/src/render/effects.ts`):** partículas de bolhas (`BubbleParticle`) que sobem com oscilação suave e balãozinho carente em pt-BR (`NeedyBubbleState`), compacto, posicionado sobre o pet dentro da área visível; 54 frases curtas em `NEEDY_PHRASES`, sorteadas em baralho embaralhado sem repetição seguida.

## Interações diretas de ponteiro (S01-AP-05)

- **Controlador de interações (`app/src/core/interaction/petInteractionController.ts`):** `PetInteractionController` diferencia carinho (clique suave ou movimento contínuo sobre a hitbox → estado `petted` com expressão `happy`), cutucada repetida (4+ cliques em janela deslizante de 2 s → estado `grumpy_cute` com bochechas infladas e retorno suave ao normal) e arraste (`dragStart`, `dragMove`, `dragEnd` com bloqueio interativo durante o arraste, *clamp* dentro da área visível e retomada suave do nado via `PetMotionEngine.resumeSwimming`).
- **Partículas e poses (`app/src/core/interaction/particles.ts`, `app/src/render/particles.ts`, `app/src/render/axolotl.ts`):** `renderInteractionParticles` desenha corações e brilhos em Canvas 2D durante o carinho, enquanto `renderAxolotl` exibe bochechas infladas em `grumpy_cute` e pose de segurado/balançando durante `isDragging`.

## Sistema de petiscos e alimentação (S02-AP-01)

- **Simulação pura (`app/src/core/treats/treatManager.ts`):** `TreatManager` gerencia até 3 petiscos ativos simultâneos (`Treat`), queda/flutuação suave dentro da área útil, seleção automática do petisco mais próximo e transição entre `chasing_treat` (`curious`) e `eating` (`happy`) com partículas de satisfação.
- **Ações na bandeja e menu rápido (`app/src-tauri/src/tray.rs`, `app/src/core/state/trayBridge.ts`, `app/src/render/quickMenu.ts`, `app/src/render/treats.ts`):** a ação `"Dar petisco"` está disponível na bandeja do sistema (`"tray://feed-treat-requested"`, desabilitada durante o Modo Foco) e no menu de contexto de clique direito sobre o pet, com renderização procedural dos petiscos (`renderTreats`) e animação de mastigação feliz em `renderAxolotl`.

## Bolhas estouráveis com hitbox dinâmica (S02-AP-02)

- **Ciclo de vida e hit-testing (`app/src/core/mischief/bubbles.ts`, `app/src/core/overlay/clickThrough.ts`):** `BubbleSystem` gerencia bolhas clicáveis (`Bubble`) com subida suave, desvanecimento gradual próximo ao topo, descarte automático fora da tela sem acúmulo de memória, detecção circular (`isPointInBubble` / `isPointInCircleHitbox`) e emissão de partículas de respingo (`BubbleSplashParticle`).
- **Click-through seletivo e reação (`app/src/render/effects.ts`, `app/src/main.ts`):** `ClickThroughController` inclui as hitboxes circulares das bolhas ativas (`setCircleHitboxes` / `getInteractiveHitboxRects`) para que apenas o pet e as bolhas interceptem cliques; ao clicar em uma bolha, `renderBubbleSplashParticles` desenha o respingo e o pet olha/reage brevemente com expressão `curious` ou `happy`.

## Pouso e espiada no topo da janela ativa (S02-AP-03)

- **Consulta nativa sem roubar foco (`app/src-tauri/src/active_window.rs`, `app/src/core/overlay/overlayBridge.ts`):** comando `get_active_window_rect()` consulta a janela em foco via Win32 (`GetForegroundWindow`, `IsWindowVisible`, `IsIconic`, `IsZoomed` e `GetWindowRect`) no Windows — ignorando a própria janela do pet e convertendo para coordenadas lógicas da área útil — e retorna `None` com segurança em ambientes sem suporte (Linux/Wayland e navegador).
- **Planejador puro e fallback (`app/src/core/motion/perch.ts`, `app/src/core/mischief/mischiefScheduler.ts`, `app/src/render/axolotl.ts`):** `WindowPerchPlanner` calcula o pouso sobre a borda superior da janela ativa quando há margem visível, faz fallback para a borda superior ou inferior da tela quando maximizada/indisponível e libera o pet suavemente via `PetMotionEngine.resumeSwimming()` se a janela perder foco, se mover ou for maximizada; `renderAxolotl` aplica a pose de espiada olhando para baixo com balanço suave da cauda.

## Catálogo das 4 espécies e personalidades exclusivas (S02-AP-04)

- **Catálogo puro e unicidade (`app/src/core/species/catalog.ts`, `app/src/core/species/tentacleChain.ts`):** `SpeciesCatalog` reúne as definições de **Axolote** (`pink`, `lavender`, `golden`, `mint`), **Arraia** (`ocean`, `coral`, `midnight`) e **Água-viva** (`bioluminescent`, `amethyst`, `rose`) e **Sapinho** (nome padrão "Perereco"; `leaf`, `dart`, `tangerine`), garante exatamente 1 pet ativo por vez (`RN-04`), aplica fallback seguro para a cor padrão ao trocar para uma espécie sem a variação anterior (`UC-03.01`) e orquestra os comportamentos exclusivos (`yawn`/`edge_cling`, `broad_glide`/`pirouette`/`rapid_spin`, `bell_pulse`/`bioluminescent_pulse`/`mini_shock`, `croak`/`big_hop`). `TentacleChainSimulation` calcula a física de cadeia/molas dos tentáculos da Água-viva sem depender de DOM/Canvas.
- **Orientação na direção do nado (`pitch` em `petMotionEngine.ts`, `petHeadingRotation` em `app/src/render/three/threePetEngine.ts`):** o modelo 3D gira para apontar ao longo do caminho real; a água-viva mantém a inclinação própria.
- **Efeitos de nado (`app/src/core/effects/swimWake.ts`, `renderSwimWake` em `app/src/render/effects.ts`):** rastro de água saindo da ponta do rabo (ponto da cauda de cada modelo 3D projetado na tela; `getLastPetTailPoint`), com anéis de onda difusos a cada ~10 px de caminho que crescem e somem em ~1,1 s, formando um véu que se abre; guiado pelo deslocamento real na tela (opacidade máxima de 8,5% por anel); raramente, uma microbolhinha. Sem área de clique, proporcionais à velocidade e ao tamanho do pet.
- **Renderizadores procedurais (`app/src/render/axolotl.ts`, `app/src/render/stingray.ts`, `app/src/render/jellyfish.ts`, `app/src/render/frog.ts`, `app/src/render/petRenderer.ts`, rigs 3D em `app/src/render/three/`):** `renderPet` despacha em tempo real para o renderizador da espécie ativa mantendo a posição na tela, aplicando bocejo e apoio nas bordas no Axolote, ondulação das asas (com pintas, olhos, espiráculos e carocinhos da espinha acompanhando a pele), corpo central elevado, borda clara, nadadeiras pélvicas, cauda anelada com ferrãozinho, fendas branquiais na barriga, planar amplo e pirueta/giro rápido na Arraia, e cúpula pulsante, bioluminescência intensa ao toque e arcos de "choquinho" ao cutucar na Água-viva, e no Sapinho (montado por partes em `frog3d.ts`: corpo longo e cabeça pontuda, faixa escura no flanco, pernas traseiras compridas em quatro segmentos e dedos longos com membrana, vista quase de perfil ao nadar) nado de peito ao se mover (`frogKickExtension`: chute, planeio e recuperação), papo inflado ao coaxar e pernada forte ao ser cutucado.
- **8 espécies novas (`app/src/render/three/critterKit.ts`, `critterRigs.ts`, `fish3d.ts`, `pufferfish3d.ts`, `turtle3d.ts`, `octopus3d.ts`, `seahorse3d.ts`, `penguin3d.ts`, `otter3d.ts`, `whale3d.ts`; `app/src/render/critters.ts`):** Peixinho, Baiacu, Tartaruga, Polvinho, Cavalo-marinho, Pinguim, Lontra e Baleinha usam um kit comum (materiais pela paleta, olhos de pontinho que piscam, bochechas, sorriso, membranas translúcidas com raios pintados, tubos afinados para tentáculos e rabos, peças achatadas de borda macia como caudas e pés (`createPaddle`), pintas por direção (`spotMask`), relógio de nado acumulado por quadro); cada rig se escala (`MODEL_SCALE`) para ficar do tamanho do axolote. Cada rig tem `tailAnchor` para o rastro e um movimento exclusivo guiado por `specialIntensity` (`getExclusiveRenderParams` em `catalog.ts`): abrir as nadadeiras, inflar, esconder no casco, soltar tinta, enrolar o rabo e dançar, bater as asinhas, boiar de barriga para cima e esguichar. Sem WebGL, `renderCritter` desenha um marcador 2D simples nas cores do pet.
- **10 cores por espécie (`colorVariants` em `app/src/core/species/catalog.ts`):** cada pet tem 10 paletas (ids estáveis; as antigas mantidas), mostradas em grade de 5 colunas em `settingsView.ts`.
- **Iluminação e cores (`app/src/render/three/threePetEngine.ts`, paletas em `catalog.ts`):** luz principal quente, preenchimento frio e contraluz forte, com pouca luz ambiente e pouco brilho próprio nos materiais, para os pets terem volume e cores saturadas em vez de aparência lavada; a Arraia tem degradê do dorso (mais escuro na espinha, mais claro nas pontas das asas).

## Painel de configurações em pt-BR e autostart (S02-AP-05)

- **Janela secundária leve (`app/settings.html`, `app/src/settings/`, `app/src-tauri/src/settings_window.rs`, `app/src-tauri/capabilities/settings.json`):** aberta pelo item `"Configurações"` da bandeja ou `"Configurações..."` do menu rápido de clique direito, com prévia animada, seletor visual das 12 espécies, bolinhas de variação de cor, campo de nome (com fallback automático para o nome padrão da espécie se vazio), seletor de Nível de Caos, seção `"Movimento na tela"` com os 5 modos de movimentação do mais ao menos invasivo (Explorador, Tranquilo, Pelas bordas, Cantinho, Quietinho; perfis em `app/src/core/motion/movementMode.ts`, aplicados pelo `PetMotionEngine`), controle `"Tamanho do pet"` (50% a 200%; escala o desenho, a área de clique e a resolução do render 3D), controles deslizantes de tamanho e opacidade das bolhas (`"Bolhas na tela"`, discretas por padrão: 35% e 20%) e switch `"Iniciar com o sistema"`.
- **Sincronização em tempo real e autostart (`app/src-tauri/src/autostart.rs`, `app/src-tauri/src/lib.rs`, `app/src/settings/settingsController.ts`):** alterações são gravadas em uma única chamada IPC (`save_pet_profile`) e propagadas ao overlay via evento `"profile://updated"` (ou `BroadcastChannel` no navegador), atualizando o tooltip da bandeja e os balões ocasionais com o nome do pet. O plugin `tauri-plugin-autostart` é encapsulado pelos comandos `get_autostart_enabled` e `set_autostart_enabled`, exibindo aviso curto em pt-BR sem travar quando o SO recusa permissão.

## Convenções do projeto

- **Idioma ([ADR-002](../decisions/ADR-002-organizacao-do-repositorio.md), [ADR-004](../decisions/ADR-004-qualidade-e-ferramentas.md)):** identificadores, arquivos de código, campos JSON, rotas/comandos e comentários técnicos em inglês (`en`); textos exibidos ao usuário e documentação em português do Brasil (`pt-BR`).
- **Offline e minimalismo ([ADR-004](../decisions/ADR-004-qualidade-e-ferramentas.md)):** não adicionar bibliotecas de telemetria, chamadas de rede externas ou frameworks pesados de UI.

## Releases para Linux e Windows (ADR-005)

- **Como publicar:** com tudo commitado na `main`, alinhe a versão em `app/src-tauri/tauri.conf.json`, `app/src-tauri/Cargo.toml` e `app/package.json` e envie a tag: `git tag v0.2.0 && git push origin v0.2.0`. O workflow `.github/workflows/release.yml` compila no Ubuntu e no Windows do GitHub e publica a Release com os instaladores (também dá para rodar à mão pela aba **Actions › release › Run workflow**).
- **O que sai em Assets:** Windows `*_x64-setup.exe` e `*_x64_en-US.msi`; Linux `*_amd64.AppImage`, `*_amd64.deb` e `*.x86_64.rpm`.
- **Avisos:** os instaladores não são assinados (o Windows SmartScreen pede "Mais informações › Executar assim mesmo"); com o repositório privado, só quem tem acesso a ele baixa.

