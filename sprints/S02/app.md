# Sprint S02 — Trilha App

> **Repositório:** app · **Branch:** feat/S02-app · **Equipe:** Dev + Arquiteto + UX · **Voltar para a [sprint](README.md)**

## Contexto da trilha
Estende o aplicativo entregue na S01 com alimentação por petiscos, bolhas clicáveis/estouráveis, pousar no topo da janela ativa, renderização e personalidades exclusivas da Arraia e da Água-viva, e painel de configurações com cores, nome e autostart.

---

## S02-AP-01 — Sistema de petiscos e alimentação na tela

| Campo | Valor |
|---|---|
| Épico / UC | EP-02 / UC-02.04 |
| Requisitos | RF-006, RN-01, RN-06 |
| ADRs | ADR-001, ADR-003, ADR-004 |
| Contrato | nenhum |
| Repositório | app |
| Depende de | nenhuma |
| Revisão | auto |
| Teste focado | treats |
| Telas | — |
| Status | feito |
| Agente | claude |

**Objetivo.** Permitir que o usuário solte petiscos na tela pelo menu de contexto ou bandeja e faça o pet nadar até eles para comer com animação feliz.

**Escopo.** Criar `TreatManager` puro (até 3 petiscos simultâneos, queda/flutuação suave na área útil, seleção do petisco mais próximo, estados `chasing_treat` e `eating`). Conectar a ação "Dar petisco" no menu da bandeja e no menu de contexto (clique direito no pet) em pt-BR, e renderizar o petisco e partículas de satisfação no Canvas 2D.

**Áreas do repositório.** `app/src/core/treats/`, `app/src/render/treats.ts`, `app/src/render/quickMenu.ts`, `app/src-tauri/src/tray.rs`.

**DONE WHEN**
- Critérios de aceite de `UC-02.04` atendidos.
- Limite de 3 petiscos simultâneos e prioridade do mais próximo respeitados.
- Testes unitários escritos para `TreatManager` (spawn, limite, perseguição do mais próximo e consumo).

---

## S02-AP-02 — Bolhas estouráveis com hitbox dinâmica

| Campo | Valor |
|---|---|
| Épico / UC | EP-02 / UC-02.05 |
| Requisitos | RF-013, RN-01, RN-02 |
| ADRs | ADR-001, ADR-003, ADR-004 |
| Contrato | nenhum |
| Repositório | app |
| Depende de | nenhuma |
| Revisão | auto |
| Teste focado | bubbles |
| Telas | — |
| Status | feito |
| Agente | claude |

**Objetivo.** Tornar as bolhas soltas pelo pet clicáveis e estouráveis sem comprometer o *click-through* das áreas vazias da tela.

**Escopo.** Evoluir `app/src/core/mischief/bubbles.ts` (ciclo de vida, subida suave, remoção ao sair do topo sem vazamento de memória e teste de ponto dentro de círculo para clique) e incluir as bolhas ativas na lista de hitboxes interativas de `app/src/core/overlay/clickThrough.ts`. Ao clicar em uma bolha, disparar partículas de respingo e reação breve de curiosidade/alegria no pet.

**Áreas do repositório.** `app/src/core/mischief/bubbles.ts`, `app/src/core/overlay/clickThrough.ts`, `app/src/render/effects.ts`, `app/src/main.ts`.

**DONE WHEN**
- Critérios de aceite de `UC-02.05` atendidos.
- Bolhas não clicadas são descartadas automaticamente ao deixar a tela; áreas fora das bolhas e do pet continuam com *click-through*.
- Testes unitários escritos para `BubbleSystem` (movimento, detecção de clique/estouro e descarte fora dos limites).

---

## S02-AP-03 — Pousar e espiar no topo da janela ativa com fallback seguro

| Campo | Valor |
|---|---|
| Épico / UC | EP-02 / UC-02.06 |
| Requisitos | RF-016, RN-02, RN-03 |
| ADRs | ADR-001, ADR-003, ADR-004 |
| Contrato | nenhum |
| Repositório | app |
| Depende de | nenhuma |
| Revisão | completa — integra API Win32 de janela ativa e fallback multiplataforma |
| Teste focado | perch |
| Telas | — |
| Status | feito |
| Agente | claude |

**Objetivo.** Permitir que o pet pouse/espie sobre a borda superior da janela em foco no Windows, com fallback elegante para as bordas da tela quando não aplicável.

**Escopo.** Implementar comando Rust `get_active_window_rect()` usando Win32 (`GetForegroundWindow` + `GetWindowRect` ignorando a própria janela do pet) no Windows e retorno `None` seguro em ambientes sem suporte (ex.: Linux Wayland). Criar `WindowPerchPlanner` puro no TS que calcula o ponto de pouso sobre o topo da janela ativa quando há margem suficiente e faz fallback para a borda superior/inferior da tela quando maximizada ou indisponível, soltando o pet suavemente se a janela mudar de posição/foco.

**Áreas do repositório.** `app/src-tauri/src/active_window.rs`, `app/src/core/motion/perch.ts`.

**DONE WHEN**
- Critérios de aceite de `UC-02.06` atendidos.
- Nenhuma chamada nativa rouba foco de teclado nem falha quando a janela ativa é nula/maximizada.
- Testes unitários escritos para `WindowPerchPlanner` (janela normal com margem, janela maximizada, `None`/fallback e perda de foco).

---

## S02-AP-04 — Catálogo das 3 espécies (Axolote, Arraia, Água-viva) e personalidades exclusivas

| Campo | Valor |
|---|---|
| Épico / UC | EP-03 / UC-03.01 |
| Requisitos | RF-002, RF-011, RN-04, RNF-003 |
| ADRs | ADR-001, ADR-003, ADR-004 |
| Contrato | nenhum |
| Repositório | app |
| Depende de | S02-AP-01 |
| Revisão | auto |
| Teste focado | species |
| Telas | — |
| Status | feito |
| Agente | claude |

**Objetivo.** Entregar o catálogo completo com Axolote, Arraia e Água-viva, cada uma com renderização procedural, variações de cor e comportamento exclusivo.

**Escopo.** Criar `SpeciesCatalog` puro com paletas (mínimo 2–3 variações por espécie) e fallback seguro de cor ao trocar de espécie. Implementar os renderizadores procedurais em Canvas 2D da **Arraia** (ondulação suave das asas, cauda fluida, planar amplo e pirueta ao carinho/giro rápido ao cutucar) e da **Água-viva** (cúpula pulsante, tentáculos com física de cadeia/molas, bioluminescência intensa ao toque e "choquinho" visual ao cutucar), além do bocejo/grudar na borda do **Axolote**. Garantir sempre 1 pet ativo por vez (`RN-04`).

**Áreas do repositório.** `app/src/core/species/`, `app/src/render/stingray.ts`, `app/src/render/jellyfish.ts`, `app/src/render/axolotl.ts`.

**DONE WHEN**
- Critérios de aceite de `UC-03.01` atendidos.
- Trocar de espécie aplica imediatamente a nova animação procedural e garante variação de cor válida para a espécie selecionada.
- Testes unitários escritos para `SpeciesCatalog` (troca de espécie, unicidade de pet ativo, fallback de cor e disparo de comportamento exclusivo).

---

## S02-AP-05 — Painel de configurações em pt-BR e iniciar com o sistema (autostart)

| Campo | Valor |
|---|---|
| Épico / UC | EP-03 / UC-03.02 |
| Requisitos | RF-009, RF-010, RF-012, RN-06 |
| ADRs | ADR-001, ADR-003, ADR-004 |
| Contrato | nenhum |
| Repositório | app |
| Depende de | S02-AP-04 |
| Revisão | auto |
| Teste focado | settings |
| Telas | — |
| Status | feito |
| Agente | claude |

**Objetivo.** Construir a janela leve de configurações em pt-BR para escolher espécie, variação de cor, nome do pet, Nível de Caos e ativar/desativar início automático com o sistema.

**Escopo.** Criar janela secundária leve de configurações aberta pela bandeja ou clique direito no pet, toda em pt-BR: seletor visual das 3 espécies, bolinhas de variação de cor, campo de nome (com fallback para nome padrão da espécie se vazio), seletor de Nível de Caos e toggle "Iniciar com o sistema" integrado ao `tauri-plugin-autostart` (tratando eventual erro de permissão com aviso curto sem travar). Aplicar todas as mudanças em tempo real no overlay e persistir em `PetProfile`.

**Áreas do repositório.** `app/src/settings/`, `app/src-tauri/src/autostart.rs`, `app/src-tauri/src/tray.rs`, `app/src/render/quickMenu.ts`, `app/src/core/storage/`.

**DONE WHEN**
- Critérios de aceite de `UC-03.02` atendidos.
- Nome vazio aplica o nome padrão da espécie; erro no autostart exibe aviso amigável em pt-BR sem travar o app.
- Testes unitários escritos cobrindo validação de nome, atualização de `PetProfile` e tratamento de erro do autostart.
