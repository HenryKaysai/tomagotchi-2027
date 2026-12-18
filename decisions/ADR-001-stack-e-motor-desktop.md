# ADR-001 — Stack e motor do aplicativo desktop

> **Tipo:** arquitetura · **Status:** Aceito (2026-12-17)
> **Data:** 2026-12-17 · **Decisores:** HenryKaysai
> **Relacionados:** [PRD](../docs/produto/prd.md) (RF-001, RF-002, RF-008, RF-012, RNF-001, RNF-002, RNF-003)

## Contexto
O **tomagotchi-2027** é um pet aquático desktop que precisa rodar sobre a tela do Windows 10/11 (alvo principal) e Linux (desenvolvimento) com:
- janela transparente sem bordas (*frameless*), sempre no topo (*always-on-top*);
- *click-through* seletivo nas áreas transparentes sem roubar foco do teclado (`RN-02`, `RN-03`);
- ícone na bandeja do sistema (*system tray*) com menu rápido e Modo Foco (`RF-008`);
- animações orgânicas suaves a 30–60 FPS (`RNF-003`) e baixo consumo de CPU/RAM (`RNF-001`: < 5% CPU, < 150 MB RAM);
- empacotamento simples para Windows sem exigir runtime externo (`RNF-002`).

## Opções consideradas
1. **Tauri v2 (Rust + TypeScript + HTML5 Canvas 2D)** *(recomendada)*
   - Prós: binário leve (~5–15 MB usando WebView2 nativo no Windows 10/11), RAM típica de 40–90 MB, suporte oficial a *system tray*, *autostart*, transparência *borderless*, *always-on-top* e `set_ignore_cursor_events` (click-through seletivo). Canvas 2D permite animação procedural muito fluida (cauda do axolote, asas da arraia, tentáculos da água-viva com física de molas/ondas) e UI de configurações limpa em HTML/CSS.
   - Contras: exige Rust + Node.js no ambiente de build; no Linux sob Wayland há limitações de posicionamento/click-through global (melhor em X11/XWayland; no Windows funciona nativamente).
2. **Godot 4 (GDScript)** *(alternativa forte)*
   - Prós: excelente para animação 2D, partículas (bolhas) e shaders (bioluminescência); possui `DisplayServer.window_set_mouse_passthrough` nativo no Windows; o autor já tem familiaridade no ecossistema (`raspa-fossil`).
   - Contras: executável maior (~60–90 MB), não traz *system tray* nativo no Windows/Linux sem plugin/GDExtension, e o uso contínuo de contexto GPU em segundo plano tende a consumir mais bateria/RAM do que um app leve de bandeja.
3. **Electron (TypeScript + HTML5 Canvas 2D)**
   - Prós: ecossistema maduro para overlay e *system tray*.
   - Contras: empacota Chromium completo (~150 MB+ no instalador e consumo de RAM frequentemente acima de 150–250 MB), contrariando `RNF-001`.

## Decisão
**Tauri v2 (Rust + TypeScript + Vite + HTML5 Canvas 2D).**
- Frontend (`app/src/`): TypeScript estrito, renderização procedural em Canvas 2D, máquina de estados do pet e painel leve de configurações.
- Backend nativo (`app/src-tauri/`): Rust com plugins oficiais `tauri-plugin-autostart` e API nativa de `TrayIcon`, gerenciamento de janela transparente *always-on-top*, *click-through* seletivo e persistência em JSON no diretório `app_data_dir`.

## Consequências
- **Positivas:** app pequeno, leve em RAM/CPU, nativo no Windows 10/11, *system tray* e *autostart* de primeira classe, animação procedural expressiva.
- **Negativas e custos:** precisa de toolchain Rust (`cargo`) e Node.js (`pnpm`/`npm`) instalados; build de `.exe`/`.msi` no Linux requer cross-compilation ou build em Windows (GitHub Actions ou máquina Windows).
- **O que muda nos repositórios:** `app/` receberá o projeto Tauri v2 na S01; `forge.toml` terá comandos de teste/build configurados após aceite da ADR-003 e ADR-004.

## Lacunas
Nenhuma bloqueante; ver `PC-001` e `PC-004` em [perguntas-ao-cliente.md](../docs/perguntas-ao-cliente.md).
