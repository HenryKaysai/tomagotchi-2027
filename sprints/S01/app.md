# Sprint S01 — Trilha App

> **Repositório:** app · **Branch:** feat/S01-app · **Equipe:** Dev + Arquiteto + UX · **Voltar para a [sprint](README.md)**

## Contexto da trilha
Cria o aplicativo desktop Tauri v2 em `app/`, implementa a janela overlay transparente *always-on-top* com *click-through* seletivo, bandeja com Modo Foco, persistência local segura, motor de nado e travessuras do Axolote, além de carinho, cutucar e arrastar/soltar.

---

## S01-AP-01 — Esqueleto Tauri v2, overlay transparente com click-through e persistência local

| Campo | Valor |
|---|---|
| Épico / UC | EP-01 / UC-01.01, UC-01.03 |
| Requisitos | RF-001, RF-010, RNF-001, RNF-002, RNF-003, RNF-004, RNF-005, RN-02, RN-03, RN-04 |
| ADRs | ADR-001, ADR-002, ADR-003, ADR-004 |
| Contrato | nenhum |
| Repositório | app |
| Depende de | S01-DC-01 |
| Revisão | completa — define fundação Tauri v2, janela overlay nativa e persistência local |
| Teste focado | storage |
| Telas | — |
| Status | feito |
| Agente | claude |

**Objetivo.** Inicializar o projeto Tauri v2 + Vite + TypeScript + Biome + Vitest em `app/`, configurando a janela overlay transparente *always-on-top* com *click-through* seletivo e a persistência local em JSON com recuperação segura.

**Escopo.** Criar o esqueleto em `app/` com janela *borderless* transparente cobrindo a área útil do monitor principal, `alwaysOnTop`, sem ícone na barra de tarefas e sem roubar foco de teclado. Implementar o mecanismo de *click-through* seletivo (comando Rust para alternar `set_ignore_cursor_events` conforme o cursor entra/sai das hitboxes interativas). Implementar o módulo de persistência `PetProfile` (`species`, `colorVariant`, `name`, `chaosLevel`, `autostart`, `version`) em `app_data_dir` com fallback limpo para padrão caso o JSON esteja ausente ou corrompido.

**Áreas do repositório.** `app/package.json`, `app/tsconfig.json`, `app/biome.json`, `app/src-tauri/`, `app/src/core/storage/`.

**DONE WHEN**
- Critérios de aceite de `UC-01.01` e `UC-01.03` atendidos.
- `PetProfile` validado e recuperado automaticamente diante de JSON inválido ou ausente sem panic.
- Testes unitários escritos em Vitest e `cargo test` cobrindo serialização, defaults e recuperação de estado corrompido, além de lógica de hitbox de *click-through*; lint e tipos configurados.

---

## S01-AP-02 — Bandeja do sistema (system tray) em pt-BR e Modo Foco

| Campo | Valor |
|---|---|
| Épico / UC | EP-01 / UC-01.02 |
| Requisitos | RF-008, RN-05, RN-06 |
| ADRs | ADR-001, ADR-003, ADR-004 |
| Contrato | nenhum |
| Repositório | app |
| Depende de | S01-AP-01 |
| Revisão | auto |
| Teste focado | focus |
| Telas | — |
| Status | feito |
| Agente | claude |

**Objetivo.** Implementar o ícone e menu da bandeja do sistema em pt-BR com alternância imediata de Modo Foco, seleção rápida de Nível de Caos e encerramento limpo.

**Escopo.** Configurar `TrayIcon` no Rust com menu em português ("Modo Foco (pausar)", submenu "Nível de Caos": Calmo / Normal / Travesso, "Configurações" placeholder para S02 e "Sair"). Ao ativar Modo Foco, emitir evento para ocultar o pet, pausar o loop de animação/agendador e liberar cliques na tela inteira; ao desativar, retomar suavemente.

**Áreas do repositório.** `app/src-tauri/src/tray.rs`, `app/src/core/state/appState.ts`.

**DONE WHEN**
- Critérios de aceite de `UC-01.02` atendidos.
- Em Modo Foco o loop de atualização não agenda travessuras nem dispara eventos de animação.
- Testes unitários escritos provando transição de `focusMode` e pausa do agendador.

---

## S01-AP-03 — Motor de nado autônomo e renderização procedural do Axolote

| Campo | Valor |
|---|---|
| Épico / UC | EP-02 / UC-02.01 |
| Requisitos | RF-003, RNF-001, RNF-003, RN-03 |
| ADRs | ADR-001, ADR-003, ADR-004 |
| Contrato | nenhum |
| Repositório | app |
| Depende de | S01-AP-01 |
| Revisão | auto |
| Teste focado | motion |
| Telas | — |
| Status | feito |
| Agente | claude |

**Objetivo.** Construir a simulação pura de movimento aquático com limites de tela e o renderizador procedural em Canvas 2D do Axolote (espécie padrão da S01).

**Escopo.** Implementar `PetMotionEngine` puro (estados `swimming`, `floating`, `edge_peek`, curvas suaves de direção, respeito aos limites da área útil e correção automática caso a tela redimensione). Criar o renderizador Canvas 2D do **Axolote** (estilo ilustrado fofo com cauda sinuosa animada proceduralmente, brânquias externas balançando e olhos expressivos) rodando em `requestAnimationFrame` com *delta time* limitado para cadência estável.

**Áreas do repositório.** `app/src/core/motion/`, `app/src/render/axolotl.ts`, `app/src/render/canvasLoop.ts`.

**DONE WHEN**
- Critérios de aceite de `UC-02.01` atendidos.
- Posição do pet sempre respeita os limites da área útil, inclusive após alteração de dimensões da tela.
- Testes unitários escritos para `PetMotionEngine` (transições de estado, suavização e clamp/desvio nas bordas).

---

## S01-AP-04 — Motor de travessuras por Nível de Caos, bolhas e gesto de chamar com o mouse

| Campo | Valor |
|---|---|
| Épico / UC | EP-02 / UC-02.02 |
| Requisitos | RF-004, RF-007, RF-014, RN-01, RN-02, RN-03 |
| ADRs | ADR-001, ADR-003, ADR-004 |
| Contrato | nenhum |
| Repositório | app |
| Depende de | S01-AP-02, S01-AP-03 |
| Revisão | auto |
| Teste focado | mischief |
| Telas | — |
| Status | feito |
| Agente | claude |

**Objetivo.** Implementar o agendador de travessuras regulado pelo Nível de Caos, emissão de bolhas, balões carentes e detecção de chacoalhar o mouse para chamar o pet.

**Escopo.** Criar `MischiefScheduler` puro com perfis `calm`, `normal` e `mischievous` (frequência, distância do cursor e preferência pelas bordas em `calm`). Suportar comportamentos: perseguir cursor, cruzar na frente do ponteiro soltando bolhas visuais, espiar nas bordas e exibir balãozinho carente após inatividade (sem punição/morte). Criar `MouseShakeDetector` puro que identifica reversões rápidas do ponteiro e dispara estado `summoned` para o pet nadar rapidamente até perto do mouse. Integrar mudança instantânea de Nível de Caos via bandeja e persistir em `PetProfile`.

**Áreas do repositório.** `app/src/core/mischief/`, `app/src/render/effects.ts`.

**DONE WHEN**
- Critérios de aceite de `UC-02.02` atendidos.
- Alterar o Nível de Caos atualiza imediatamente o agendador e persiste no perfil local.
- Testes unitários escritos cobrindo intervalos/regras dos 3 níveis de caos e detecção de `MouseShakeDetector` (positivos e falsos positivos em movimento normal).

---

## S01-AP-05 — Interações diretas: carinho, cutucar ("bravinho fofo") e arrastar/soltar

| Campo | Valor |
|---|---|
| Épico / UC | EP-02 / UC-02.03 |
| Requisitos | RF-005, RF-015, RN-01 |
| ADRs | ADR-001, ADR-003, ADR-004 |
| Contrato | nenhum |
| Repositório | app |
| Depende de | S01-AP-03 |
| Revisão | auto |
| Teste focado | interaction |
| Telas | — |
| Status | feito |
| Agente | claude |

**Objetivo.** Implementar as interações diretas de ponteiro no pet: carinho com corações/brilho, cutucar rápido até ficar "bravinho fofo" e arrastar/soltar pela tela.

**Escopo.** Criar `PetInteractionController` puro que diferencia carinho (clique suave ou movimento repetido sobre a hitbox), cutucada repetida (4+ cliques em janela deslizante de 2s → estado `grumpy_cute` com bochechas infladas no Axolote e retorno suave ao normal) e arraste (pressionar e mover → estado `dragging` com animação de segurado e clamp dentro da tela ao soltar). Renderizar partículas de coração/brilho e expressão correspondente no Canvas 2D.

**Áreas do repositório.** `app/src/core/interaction/`, `app/src/render/particles.ts`.

**DONE WHEN**
- Critérios de aceite de `UC-02.03` atendidos.
- Arraste e soltura mantêm o pet sempre dentro da área visível e retomam o nado suavemente.
- Testes unitários escritos provando detecção de carinho, janela deslizante de cutucadas (`grumpy_cute`) e fluxo completo de `dragStart`/`dragMove`/`dragEnd`.

---

## S01-AP-06 — Eliminar corrida de escrita em pet-profile.json ao alterar Nível de Caos (correção da revisão final)

| Campo | Valor |
|---|---|
| Épico / UC | EP-01 / UC-01.03 |
| Requisitos | RF-007, RF-010, RNF-002, RNF-005 |
| ADRs | ADR-001, ADR-003, ADR-004 |
| Contrato | nenhum |
| Repositório | app |
| Depende de | S01-AP-04 |
| Origem | revisão final |
| Revisão | auto |
| Teste focado | storage |
| Telas | — |
| Status | feito |
| Agente | claude |

**Objetivo.** Evitar escrita simultânea concorrente em `pet-profile.json` e `pet-profile.json.tmp` quando o `Nível de Caos` é alterado pelo menu rápido.

**Escopo.** Em `app/src/main.ts` (`appState.subscribe`), ao detectar mudança de `chaosLevel` iniciada no frontend, evitar disparar simultaneamente `trayBridge.setChaosLevel` e `repository.save(profile)` em Tauri (pois `save_pet_profile` já sincroniza o `TrayState` em `app/src-tauri/src/lib.rs`, e `set_chaos_level` já grava no disco via `persist_chaos_level` em `app/src-tauri/src/tray.rs`), mantendo o fallback em `localStorage` no navegador. Adicionalmente, em `app/src-tauri/src/storage.rs`, serializar acessos em `save_profile_at` / `load_or_init_profile_at` (com `Mutex` ou arquivo temporário único) para impedir colisão entre comandos IPC e ações da bandeja.

**Áreas do repositório.** `app/src/main.ts`, `app/src-tauri/src/storage.rs`.

**DONE WHEN**
- Alterar o `Nível de Caos` pelo menu rápido executa uma única gravação coordenada no runtime Tauri e continua persistindo no `localStorage` no navegador.
- Gravações concorrentes em `save_profile_at` no backend Rust são serializadas sem colisão de arquivo temporário ou leitura parcial.
- Teste unitário em `storage.rs` cobrindo escritas concorrentes sem corrupção ou falha.

## S01-AP-07 — Alcançar o cursor ao chamar o Axolote (triggerSummon e PetMotionEngine) (correção da suíte completa)

| Campo | Valor |
|---|---|
| Repositório | app |
| Depende de | S01-AP-06 |
| Revisão | auto |
| Teste focado | src/core/mischief/__tests__/mischief.test.ts |
| Origem | suíte completa do fim da trilha app (18/12/2026) |
| Status | feito |
| Agente | claude |

**Objetivo.** Garantir que, ao acionar MischiefScheduler.triggerSummon e aplicar o alvo no PetMotionEngine, o Axolote chegue próximo ao cursor (distância < 90 px) mesmo em longas distâncias (~900 px) e com ChaosLevel calm, ajustando duração/velocidade ou transição de summon para que stateRemainingSec não expire antes da chegada.

**DONE WHEN**
- O teste `summons the pet rapidly near the cursor even when ChaosLevel is calm` em `src/core/mischief/__tests__/mischief.test.ts:355` passa isolado e na suíte completa.
- Toda a suíte Vitest (`npm --prefix app run test -- --run`) passa (49/49) sem regressões.
