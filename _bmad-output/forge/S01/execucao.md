| Data | Task | Evento | Detalhe |
|---|---|---|---|
| 2026-12-18 05:25 | S01-DC-01 | início |  |
| 2026-12-18 05:25 | S01-DC-01 | base | 3b1ad0c5e9cf2d1de9a30d3df2042435e8fd8dcb |
| 2026-12-18 05:27 | S01-DC-01 | contexto | subagente |
| 2026-12-18 05:27 | S01-DC-01 | commit | 2e6ba82da0bc61535f34a4d9247e6f7e3656eefe feat(S01-DC-01): documentar estrutura Tauri v2, comandos em app/README.md e referências às ADRs no CLAUDE.md |
| 2026-12-18 05:27 | S01-DC-01 | teste | nenhum (task de documentação; comandos Vitest e cargo test documentados conforme ADR-003) |
| 2026-12-18 05:27 | S01-DC-01 | precommit | OK — 2 arquivo(s) no índice, 0 bloqueante(s), 0 aviso(s) |
| 2026-12-18 05:27 | S01-DC-01 | feito | implementada; revisão final no fim da sprint |
| 2026-12-18 05:27 | S01-AP-01 | início |  |
| 2026-12-18 05:27 | S01-AP-01 | base | 2e6ba82da0bc61535f34a4d9247e6f7e3656eefe |
| 2026-12-18 05:34 | S01-AP-01 | contexto | subagente |
| 2026-12-18 05:34 | S01-AP-01 | commit | {'hash': 'c885b3cb6d5fe95ee8d72fbbab301fbb23819273', 'mensagem': 'feat(S01-AP-01): inicializar esqueleto Tauri v2, overlay click-through e persistência PetProfile'} |
| 2026-12-18 05:34 | S01-AP-01 | teste | Escritos testes unitários em app/src/core/storage/__tests__/petProfile.test.ts (validação, serialização e recuperação de PetProfile), app/src/core/overlay/__tests__/clickThrough.test.ts (hitbox, drag lock e Modo Foco), app/src-tauri/src/storage.rs (serialização camelCase e recuperação em disco) e app/src-tauri/src/overlay.rs (hit-testing DPI e alternância de click-through). |
| 2026-12-18 05:34 | S01-AP-01 | precommit | OK — 32 arquivo(s) no índice, 0 bloqueante(s), 0 aviso(s) |
| 2026-12-18 05:34 | S01-AP-01 | nota | DONE WHEN não provado: Instalar libwebkit2gtk-4.1-dev, libgtk-3-dev, libayatana-appindicator3-dev e librsvg2-dev no Linux (ou compilar no Windows 10/11) e executar cargo check --manifest-path app/src-tauri/Cargo.toml seguido de npm --prefix app run tauri dev: a janela overlay transparente deve abrir sem bordas, cobrir a área útil do monitor principal, permanecer always-on-top, sem ícone na barra de tarefas e sem roubar foco (UC-01.01). |
| 2026-12-18 05:34 | S01-AP-01 | nota | DONE WHEN não provado: Com o app aberto sobre um navegador ou editor de texto, clicar fora da silhueta central do axolote e verificar que o clique atinge a janela abaixo mantendo o foco de digitação; passar o cursor sobre o pet e verificar que o click-through é desativado na hitbox (UC-01.01, RN-02, RN-03). |
| 2026-12-18 05:34 | S01-AP-01 | nota | DONE WHEN não provado: Executar o app em repouso por 5 minutos desconectado da internet e observar no monitor do sistema consumo médio abaixo de 5% de CPU e 150 MB de RAM sem erros de rede (UC-01.01, RNF-001, RNF-004). |
| 2026-12-18 05:34 | S01-AP-01 | nota | ferramenta de qualidade faltando: Bibliotecas de sistema Linux ausentes para compilação Tauri/GTK (gobject-2.0, glib-2.0, gtk+-3.0, webkit2gtk-4.1, ayatana-appindicator3) impedem cargo check neste host. |
| 2026-12-18 05:34 | S01-AP-01 | nota | ferramenta de qualidade faltando: Componentes Rust clippy e rustfmt não estão instalados na toolchain stable-x86_64-unknown-linux-gnu. |
| 2026-12-18 05:34 | S01-AP-01 | nota | ferramenta de qualidade faltando: Em forge.toml › [tests.app], o comando build usa --prefix app mesmo quando suite.py já executa dentro da pasta app/. |
| 2026-12-18 05:34 | S01-AP-01 | feito | implementada; revisão final no fim da sprint |
| 2026-12-18 05:34 | S01-AP-02 | início |  |
| 2026-12-18 05:34 | S01-AP-02 | base | c885b3cb6d5fe95ee8d72fbbab301fbb23819273 |
| 2026-12-18 05:38 | S01-AP-02 | contexto | subagente |
| 2026-12-18 05:38 | S01-AP-02 | commit | {'hash': 'dcd4ad3c8193454630163dd1c36fb319214d46e7', 'mensagem': 'feat(S01-AP-02): implementar bandeja do sistema em pt-BR e Modo Foco'} |
| 2026-12-18 05:38 | S01-AP-02 | teste | Escritos testes unitários em app/src/core/state/__tests__/focusMode.test.ts (transições de focusMode, retomada suave, atualização de chaosLevel, pausa de UpdateLoopCoordinator e liberação de click-through) e em app/src-tauri/src/tray.rs (rótulos em pt-BR, mapeamento de ações de menu, alternância de estado da bandeja e integração com OverlayRuntimeState). |
| 2026-12-18 05:38 | S01-AP-02 | precommit | OK — 8 arquivo(s) no índice, 0 bloqueante(s), 0 aviso(s) |
| 2026-12-18 05:38 | S01-AP-02 | nota | DONE WHEN não provado: Executar npm --prefix app run tauri dev em ambiente com bibliotecas GTK/WebKitGTK (ou Windows 10/11), clicar no ícone da bandeja do sistema e conferir que todos os rótulos estão em pt-BR (Modo Foco (pausar), Nível de Caos > Calmo/Normal/Travesso, Configurações e Sair) e que a seleção de Nível de Caos persiste em pet-profile.json (UC-01.02, RN-06). |
| 2026-12-18 05:38 | S01-AP-02 | nota | DONE WHEN não provado: Com o pet visível na tela, marcar "Modo Foco (pausar)" na bandeja: o pet deve desaparecer imediatamente e cliques sobre a área antes ocupada por ele devem passar direto para as janelas abaixo; ao desmarcar, o pet deve reaparecer em transição suave (UC-01.02, RN-05). |
| 2026-12-18 05:38 | S01-AP-02 | nota | DONE WHEN não provado: Alterar o Nível de Caos na bandeja e clicar em "Sair": o processo deve encerrar de forma limpa sem erro e preservar a escolha ao reabrir o app (UC-01.02). |
| 2026-12-18 05:38 | S01-AP-02 | nota | ferramenta de qualidade faltando: Bibliotecas de sistema Linux ausentes para compilação Tauri/GTK (gobject-2.0, glib-2.0, gio-2.0) impedem cargo check neste host. |
| 2026-12-18 05:38 | S01-AP-02 | nota | ferramenta de qualidade faltando: Componentes Rust clippy e rustfmt não estão instalados na toolchain stable-x86_64-unknown-linux-gnu. |
| 2026-12-18 05:38 | S01-AP-02 | nota | ferramenta de qualidade faltando: Em forge.toml › [tests.app], o comando build usa --prefix app mesmo quando suite.py já executa dentro da pasta app/. |
| 2026-12-18 05:38 | S01-AP-02 | feito | implementada; revisão final no fim da sprint |
| 2026-12-18 05:38 | S01-AP-03 | início |  |
| 2026-12-18 05:38 | S01-AP-03 | base | dcd4ad3c8193454630163dd1c36fb319214d46e7 |
| 2026-12-18 05:42 | S01-AP-03 | contexto | subagente |
| 2026-12-18 05:42 | S01-AP-03 | commit | {'hash': '7f043aba8752e582286b9314e89eb4fc55a7e586', 'mensagem': 'feat(S01-AP-03): implementar motor de nado autônomo e renderização procedural do Axolote'} |
| 2026-12-18 05:42 | S01-AP-03 | teste | Escritos testes unitários em app/src/core/motion/__tests__/petMotionEngine.test.ts cobrindo clamp inicial e em viewports mínimos, redimensionamento via setBounds, alternância entre swimming/floating/edge_peek em 30s dentro dos limites visíveis, suavização de velocidade e facing, desvio nas bordas e proteção contra deltaMs inválido. |
| 2026-12-18 05:42 | S01-AP-03 | precommit | OK — 8 arquivo(s) no índice, 0 bloqueante(s), 0 aviso(s) |
| 2026-12-18 05:42 | S01-AP-03 | nota | DONE WHEN não provado: Abrir a tela com npm --prefix app run tauri dev (ou npm --prefix app run dev) e observar o Axolote por 30 segundos: a cauda sinuosa, brânquias externas e piscadas devem animar em cadência estável (30–60 FPS) sem flicker de transparência enquanto alterna entre nado suave, flutuação e espiada nas bordas (UC-02.01, RNF-003). |
| 2026-12-18 05:42 | S01-AP-03 | nota | DONE WHEN não provado: Com o app rodando em modo normal por 5 minutos em Windows 10/11 ou Linux X11/XWayland sobre outras janelas abertas, conferir no monitor do sistema que o uso médio fica abaixo de 5% de CPU e 150 MB de RAM e que nenhum comportamento autônomo rouba o foco de teclado (RNF-001, RN-03). |
| 2026-12-18 05:42 | S01-AP-03 | nota | DONE WHEN não provado: Redimensionar a janela ou alterar a resolução/área útil durante a execução: o Axolote deve permanecer visível dentro da área útil sem sair da tela nem perder o click-through seletivo sobre a hitbox móvel (UC-02.01). |
| 2026-12-18 05:42 | S01-AP-03 | nota | ferramenta de qualidade faltando: Em forge.toml › [tests.app], o comando build usa --prefix app mesmo quando suite.py já executa dentro de app/ (saída 254); build e checagens TS verificados diretamente via npm --prefix app run typecheck, lint e build. |
| 2026-12-18 05:42 | S01-AP-03 | feito | implementada; revisão final no fim da sprint |
| 2026-12-18 05:42 | S01-AP-04 | início |  |
| 2026-12-18 05:42 | S01-AP-04 | base | 7f043aba8752e582286b9314e89eb4fc55a7e586 |
| 2026-12-18 05:46 | S01-AP-04 | contexto | subagente |
| 2026-12-18 05:46 | S01-AP-04 | commit | {'hash': 'ff34ae2', 'mensagem': 'feat(S01-AP-04): implementar motor de travessuras, bolhas e chamar com o mouse'} |
| 2026-12-18 05:46 | S01-AP-04 | teste | app/src/core/mischief/__tests__/mischief.test.ts: perfis dos 3 níveis de caos em MischiefScheduler, atualização imediata e persistência no PetProfile, balão carente sem punição, pausa no Modo Foco, detecção positiva e falsos positivos em MouseShakeDetector, resposta summoned e ciclo de BubbleParticle/NeedyBubbleState. |
| 2026-12-18 05:46 | S01-AP-04 | precommit | OK — 15 arquivo(s) no índice, 0 bloqueante(s), 0 aviso(s) |
| 2026-12-18 05:46 | S01-AP-04 | nota | DONE WHEN não provado: Comportamento visual e de overlay em execução real no desktop (recepção de overlay://cursor-moved durante click-through, bolhas subindo, balão carente em pt-BR, menu rápido de clique direito e ausência de roubo de foco): rodar npm --prefix app run tauri dev, chacoalhar o mouse longe do Axolote para chamá-lo e clicar com o botão direito no pet para trocar o Nível de Caos. |
| 2026-12-18 05:46 | S01-AP-04 | nota | DONE WHEN não provado: Compilação e lint do backend Rust (app/src-tauri/src/overlay.rs): rodar cargo check --manifest-path app/src-tauri/Cargo.toml e cargo clippy --manifest-path app/src-tauri/Cargo.toml -- -D warnings em ambiente com GTK/WebKitGTK ou Windows. |
| 2026-12-18 05:46 | S01-AP-04 | nota | ferramenta de qualidade faltando: Pacotes de desenvolvimento GLib/GTK/WebKitGTK (gobject-2.0.pc, gio-2.0.pc, glib-2.0.pc) ausentes neste host Linux para cargo check/clippy do backend Tauri |
| 2026-12-18 05:46 | S01-AP-04 | nota | ferramenta de qualidade faltando: rustfmt (cargo-fmt) não instalado no toolchain Rust local |
| 2026-12-18 05:46 | S01-AP-04 | nota | comando negado, resolvido por outro caminho: python3 .claude/skills/forge-run/scripts/suite.py --repo app build executa npm --prefix app tendo app/ como diretório de trabalho (ENOENT em app/app/package.json); compilação e lint TypeScript validados diretamente na raiz com npm --prefix app run build e npm --prefix app run lint. |
| 2026-12-18 05:46 | S01-AP-04 | feito | implementada; revisão final no fim da sprint |
| 2026-12-18 05:46 | S01-AP-05 | início |  |
| 2026-12-18 05:46 | S01-AP-05 | base | ff34ae2b4f3100011236a6481efc8c73d647977d |
| 2026-12-18 05:50 | S01-AP-05 | contexto | subagente |
| 2026-12-18 05:50 | S01-AP-05 | commit | {'hash': 'c1436f6363a0e91565368a448e41ed5b34339634', 'message': 'feat(S01-AP-05): implementa interações de carinho, cutucada bravinho fofo e arraste'} |
| 2026-12-18 05:50 | S01-AP-05 | teste | Escritos testes unitários em app/src/core/interaction/__tests__/interaction.test.ts cobrindo carinho por clique/movimento, janela deslizante de cutucadas (grumpy_cute e retorno suave), fluxo dragStart/dragMove/dragEnd com clamp e retomada de nado, e ciclo de vida de partículas de coração/brilho (sem execução por [tests].at = "sprint"). |
| 2026-12-18 05:50 | S01-AP-05 | precommit | OK — 11 arquivo(s) no índice, 0 bloqueante(s), 0 aviso(s); npm --prefix app run build (tsc --noEmit + vite build) e npm --prefix app run lint (biome check src) passaram com código 0. |
| 2026-12-18 05:50 | S01-AP-05 | nota | DONE WHEN não provado: Renderização visual de corações/brilhos, bochechas infladas em grumpy_cute e pose de segurado/balançando no Canvas 2D: abrir `npm --prefix app run tauri dev` (ou `npm --prefix app run dev`), clicar/acariciar o Axolote para confirmar corações e brilhos subindo com expressão feliz, clicar 4+ vezes em menos de 2 s para confirmar bochechas infladas e retorno suave ao normal, e arrastar/soltar para confirmar pose de segurado e retomada suave do nado dentro da área visível. |
| 2026-12-18 05:50 | S01-AP-05 | nota | DONE WHEN não provado: Bloqueio interativo durante arraste rápido sobre outras janelas no desktop real: rodar `npm --prefix app run tauri dev`, segurar o botão esquerdo sobre o Axolote e arrastá-lo rapidamente pela área útil até próximo às bordas e soltar, verificando que o cursor não perde a captura durante o arraste e que o click-through volta a operar fora da hitbox após soltar. |
| 2026-12-18 05:50 | S01-AP-05 | feito | implementada; revisão final no fim da sprint |
| 2026-12-18 05:54 | S01-AP-05 | revisão | revisão final: AJUSTES · 1 achado(s) · 1 correção(ões): S01-AP-06 |
| 2026-12-18 05:54 | S01-AP-06 | início |  |
| 2026-12-18 05:54 | S01-AP-06 | base | c1436f6363a0e91565368a448e41ed5b34339634 |
| 2026-12-18 05:57 | S01-AP-06 | contexto | subagente |
| 2026-12-18 05:57 | S01-AP-06 | commit | {'hash': 'a1761affc5467c63719c1b45900a771eff2b06aa', 'message': 'feat(S01-AP-06): eliminar corrida de escrita em pet-profile.json ao alterar Nível de Caos'} |
| 2026-12-18 05:57 | S01-AP-06 | teste | Escritos testes unitários em app/src/core/state/__tests__/chaosSync.test.ts (gravação única coordenada via save_pet_profile no Tauri sem set_chaos_level simultâneo, deduplicação de evento da bandeja e persistência em localStorage no navegador) e em app/src-tauri/src/storage.rs (serializes_concurrent_saves_and_loads_without_corruption_or_temp_collision com 8 threads e 25 iterações cada), sem execução por [tests].at = "sprint". |
| 2026-12-18 05:57 | S01-AP-06 | precommit | OK — 6 arquivo(s) no índice, 0 bloqueante(s), 0 aviso(s); npm --prefix app run build (tsc --noEmit + vite build) e npm --prefix app run lint (biome check src) passaram com código 0. |
| 2026-12-18 05:57 | S01-AP-06 | nota | DONE WHEN não provado: Persistência coordenada no runtime desktop Tauri real ao alterar Nível de Caos pelo menu rápido: executar `npm --prefix app run tauri dev`, abrir o menu rápido com botão direito no Axolote, alternar entre Calmo, Normal e Travesso várias vezes seguidas e confirmar que a bandeja atualiza a marcação e `pet-profile.json` em `app_data_dir` mantém JSON válido sem arquivos `.tmp` residuais. |
| 2026-12-18 05:57 | S01-AP-06 | nota | DONE WHEN não provado: Persistência no navegador via Vite dev: executar `npm --prefix app run dev`, abrir o menu rápido no navegador, selecionar um Nível de Caos, recarregar a página e confirmar que o valor salvo em `localStorage` (`tomagotchi-2027.pet-profile`) é restaurado. |
| 2026-12-18 05:57 | S01-AP-06 | nota | ferramenta de qualidade faltando: cargo-fmt, cargo-clippy e bibliotecas de sistema GTK/GLib (glib-2.0, gio-2.0, gobject-2.0, gdk-3.0) ausentes neste ambiente Linux para compilar o backend Rust; suite.py --repo app build falhou ao executar --prefix app já dentro da pasta app/ (validado diretamente com npm --prefix app run build e npm --prefix app run lint). |
| 2026-12-18 05:57 | S01-AP-06 | feito | implementada; revisão final no fim da sprint |
| 2026-12-18 05:59 | S01-AP-06 | teste | suíte fast de app no fim da trilha app: FALHOU — Vitest: 48/49 passaram, 1 falha determinística (mischief.test.ts:355 — triggerSummon expira antes de alcançar o cursor); cargo test não rodou no fast e falha no host por falta de glib-2.0.pc |
| 2026-12-18 05:59 | S01-AP-07 | nota | task de correção criada pela suíte do fim da trilha app |
| 2026-12-18 05:59 | S01-AP-06 | nota | precisa do usuário: Executar `cargo test --manifest-path app/src-tauri/Cargo.toml` em ambiente com bibliotecas de sistema GTK/GLib/WebKitGTK (Linux: libwebkit2gtk-4.1-dev, libgtk-3-dev, libayatana-appindicator3-dev, librsvg2-dev) ou no Windows 10/11 (MSVC + WebView2), pois neste host Linux falta `glib-2.0.pc` para compilar `glib-sys`. |
| 2026-12-18 05:59 | S01-AP-07 | início |  |
| 2026-12-18 05:59 | S01-AP-07 | base | f00300dc60be139646c0b973c760c3ce929b5cab |
| 2026-12-18 06:03 | S01-AP-07 | contexto | subagente |
| 2026-12-18 06:03 | S01-AP-07 | commit | {'hash': 'b8e6bd110465ba95b40a31ecb6c6bd2bac0b8fce', 'message': 'feat(S01-AP-07): garante chegada do Axolote ao cursor ao ser chamado mesmo em longas distâncias e modo calm'} |
| 2026-12-18 06:03 | S01-AP-07 | teste | Adicionado teste unitário em app/src/core/motion/__tests__/petMotionEngine.test.ts (transitions to floating upon reaching an explicit swim target); suítes focadas src/core/mischief/__tests__/mischief.test.ts (10/10) e src/core/motion/__tests__/petMotionEngine.test.ts (9/9) passaram via suite.py. |
| 2026-12-18 06:03 | S01-AP-07 | precommit | OK — 4 arquivo(s) no índice, 0 bloqueante(s), 0 aviso(s); npm --prefix app run lint (biome check src) e npm --prefix app run build (tsc --noEmit && vite build) passaram com código 0. |
| 2026-12-18 06:03 | S01-AP-07 | nota | ferramenta de qualidade faltando: cargo check via suite.py --repo app build falhou por ausência das bibliotecas de sistema GTK/GLib (gdk-3.0.pc, glib-2.0, gio-2.0, gobject-2.0) neste ambiente; parte frontend (tsc --noEmit && vite build e biome check src) validada com código 0. |
| 2026-12-18 06:03 | S01-AP-07 | feito | implementada; revisão final no fim da sprint |
| 2026-12-18 06:04 | S01-AP-07 | teste | suíte fast de app no fim da trilha app: FALHOU — Vitest: 50/50 passaram (7 arquivos); cargo test falhou no host (saída 101) por falta de gobject-2.0.pc/glib-2.0.pc para glib-sys/gobject-sys |
| 2026-12-18 06:04 | S01-AP-07 | nota | precisa do usuário: Executar `cargo test --manifest-path app/src-tauri/Cargo.toml` em ambiente com bibliotecas de sistema GTK/GLib/WebKitGTK (Linux: libwebkit2gtk-4.1-dev, libgtk-3-dev, libayatana-appindicator3-dev, librsvg2-dev) ou no Windows 10/11 (MSVC + WebView2), pois neste host Linux faltam `glib-2.0.pc` e `gobject-2.0.pc` para compilar `glib-sys` e `gobject-sys`. |
| 2026-12-18 06:44 | S01-AP-07 | decisão | usuário instalou as bibliotecas GTK/GLib/WebKitGTK no host e autorizou continuar |
| 2026-12-18 06:44 | S01-AP-07 | retomada | retomando execução da suíte fast de app no fim da trilha app |
| 2026-12-18 06:46 | S01-AP-07 | teste | suíte fast de app no fim da trilha app: OK — Vitest: 50/50 passaram (7 arquivos); cargo test: 14/14 passaram (0 falhas) |
| 2026-12-18 06:47 | S01-DC-02 | início |  |
| 2026-12-18 06:47 | S01-DC-02 | base | b8e6bd110465ba95b40a31ecb6c6bd2bac0b8fce |
| 2026-12-18 06:49 | S01-DC-02 | contexto | subagente |
| 2026-12-18 06:49 | S01-DC-02 | commit | {'hash': '5692de95e2b5fe668cabdde51b3c7c99e03a7632', 'mensagem': 'feat(S01-DC-02): consolida fechamento da Sprint S01, atualiza épicos e sincroniza STATUS.md'} |
| 2026-12-18 06:49 | S01-DC-02 | teste | nenhum (task de documentação; fechamento documental da S01, atualização dos épicos EP-01/EP-02 e sincronização de STATUS.md via forge_status.py --write) |
| 2026-12-18 06:49 | S01-DC-02 | precommit | OK — 4 arquivo(s) no índice, 0 bloqueante(s), 0 aviso(s) (com --permitir sprints/S01/README.md, já modificado pela lição da sprint antes da task e parte do escopo de S01-DC-02) |
| 2026-12-18 06:49 | S01-DC-02 | feito | implementada; revisão final no fim da sprint |
| 2026-12-18 06:53 | S01-AP-07 | teste | suíte fast de app no fim da trilha app: OK — Vitest: 50/50 passaram (7 arquivos); cargo test: 14/14 passaram (0 falhas) |
