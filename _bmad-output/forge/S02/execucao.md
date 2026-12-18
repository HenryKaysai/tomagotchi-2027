| Data | Task | Evento | Detalhe |
|---|---|---|---|
| 2026-12-18 08:19 | S02-AP-01 | nota | branch feat/S02 empilhada a partir de feat/S01 (ad8b0eb); ordem de PR: feat/S01 -> main, depois feat/S02 -> main |
| 2026-12-18 08:20 | S02-AP-01 | início |  |
| 2026-12-18 08:20 | S02-AP-01 | base | ad8b0ebf8bee1b61524e4ab2f2207b5ebc8921c5 |
| 2026-12-18 08:23 | S02-AP-01 | contexto | subagente |
| 2026-12-18 08:23 | S02-AP-01 | commit | {'hash': '7a7c66b184b6e07aa3005eb4a0664b1061df7078', 'message': 'feat(S02-AP-01): implementa sistema de petiscos e alimentação na tela'} |
| 2026-12-18 08:23 | S02-AP-01 | teste | Escritos testes unitários em app/src/core/treats/__tests__/treats.test.ts cobrindo spawn dentro da área útil, queda/flutuação suave, limite de 3 petiscos simultâneos, prioridade do petisco mais próximo (inclusive troca dinâmica), consumo com transição para eating e partículas festivas, pausa e clear() (sem execução por [tests].at = "sprint"), além de asserções de rótulo e ID em app/src-tauri/src/tray.rs. |
| 2026-12-18 08:23 | S02-AP-01 | precommit | OK — 12 arquivo(s) no índice, 0 bloqueante(s), 0 aviso(s); suite.py --repo app build (tsc --noEmit + vite build + cargo check) e npm --prefix app run lint (biome check src) passaram com código 0. |
| 2026-12-18 08:23 | S02-AP-01 | nota | DONE WHEN não provado: Fluxo visual de alimentação pelo menu de contexto e pela bandeja do sistema no aplicativo desktop: rodar `npm --prefix app run tauri dev`, clicar com o botão direito no pet (ou abrir o ícone da bandeja) e acionar "Dar petisco" até 3 vezes seguidas, verificando que os petiscos descem/flutuam na tela, o pet nada até o mais próximo com expressão curiosa, mastiga feliz ao alcançar com partículas festivas e que o item "Dar petisco" da bandeja fica desabilitado durante o Modo Foco. |
| 2026-12-18 08:23 | S02-AP-01 | nota | ferramenta de qualidade faltando: cargo-fmt (rustfmt) não está instalado na toolchain stable-x86_64-unknown-linux-gnu |
| 2026-12-18 08:23 | S02-AP-01 | nota | ferramenta de qualidade faltando: cargo-clippy não está instalado na toolchain stable-x86_64-unknown-linux-gnu |
| 2026-12-18 08:23 | S02-AP-01 | feito | implementada; revisão final no fim da sprint |
| 2026-12-18 08:23 | S02-AP-02 | início |  |
| 2026-12-18 08:23 | S02-AP-02 | base | 7a7c66b184b6e07aa3005eb4a0664b1061df7078 |
| 2026-12-18 08:29 | S02-AP-02 | contexto | subagente |
| 2026-12-18 08:29 | S02-AP-02 | commit | {'hash': 'fab662c5aef12734ae3ea4cd0760cf3dc6a02dbc', 'message': 'feat(S02-AP-02): bolhas estouráveis com hitbox dinâmica e respingo'} |
| 2026-12-18 08:29 | S02-AP-02 | teste | Escritos testes unitários em app/src/core/mischief/__tests__/bubbles.test.ts (BubbleSystem: subida, limite de memória, detecção circular de clique/estouro, partículas de respingo, descarte ao sair do topo e integração com ClickThroughController) e adicionados testes de hitbox circular em app/src/core/overlay/__tests__/clickThrough.test.ts (sem execução por [tests].at = "sprint"). |
| 2026-12-18 08:29 | S02-AP-02 | precommit | OK — 10 arquivo(s) no índice, 0 bloqueante(s), 0 aviso(s); suite.py --repo app build (tsc --noEmit + vite build + cargo check) e npm --prefix app run lint (biome check src) passaram com código 0. |
| 2026-12-18 08:29 | S02-AP-02 | nota | DONE WHEN não provado: Comportamento visual e click-through seletivo em tempo real sobre outros aplicativos: rodar `npm --prefix app run tauri dev`, aguardar o pet soltar bolhas (travessura cross_front_bubbles ou chamar com o mouse), clicar em uma bolha para conferir a explosão de gotículas e a reação breve de curiosidade/alegria do pet, clicar fora das bolhas e do pet para confirmar que o clique atravessa para a janela de trás e observar bolhas não clicadas desaparecerem suavemente no topo da tela. |
| 2026-12-18 08:29 | S02-AP-02 | feito | implementada; revisão final no fim da sprint |
| 2026-12-18 08:29 | S02-AP-03 | início |  |
| 2026-12-18 08:29 | S02-AP-03 | base | fab662c5aef12734ae3ea4cd0760cf3dc6a02dbc |
| 2026-12-18 08:34 | S02-AP-03 | contexto | subagente |
| 2026-12-18 08:34 | S02-AP-03 | commit | {'hash': '5cc78a6', 'mensagem': 'feat(S02-AP-03): implementa pouso no topo da janela ativa e fallback seguro'} |
| 2026-12-18 08:34 | S02-AP-03 | teste | app/src/core/motion/__tests__/perch.test.ts (WindowPerchPlanner: janela normal com margem, janela maximizada/sem margem, None/fallback, perda de foco/movimento/maximização e integração com MischiefScheduler) e app/src-tauri/src/active_window.rs (normalize_window_rect com DPI, exclusão da própria janela, minimizada/invisível, maximizada e fallback em plataformas sem suporte) |
| 2026-12-18 08:34 | S02-AP-03 | precommit | OK — 12 arquivo(s) no índice, 0 bloqueante(s), 0 aviso(s) |
| 2026-12-18 08:34 | S02-AP-03 | nota | DONE WHEN não provado: Executar npm --prefix app run tauri dev no Windows 10/11 com outra janela não maximizada em foco (ex.: navegador); quando o pet acionar window_perch, deve pousar sobre a borda superior da janela sem roubar o foco de teclado e retomar o nado livremente ao mover, minimizar, maximizar ou trocar a janela ativa. |
| 2026-12-18 08:34 | S02-AP-03 | nota | DONE WHEN não provado: Executar npm --prefix app run tauri dev em sessão Linux Wayland; quando window_perch acionar, get_active_window_rect() deve retornar None sem erro e o pet deve fazer fallback pousando/espiando na borda superior ou inferior da tela. |
| 2026-12-18 08:34 | S02-AP-03 | nota | ferramenta de qualidade faltando: cargo fmt (componente rustfmt ausente na toolchain stable-x86_64-unknown-linux-gnu) |
| 2026-12-18 08:34 | S02-AP-03 | nota | ferramenta de qualidade faltando: cargo clippy (componente clippy ausente na toolchain stable-x86_64-unknown-linux-gnu) |
| 2026-12-18 08:34 | S02-AP-03 | feito | implementada; revisão final no fim da sprint |
| 2026-12-18 08:34 | S02-AP-04 | início |  |
| 2026-12-18 08:34 | S02-AP-04 | base | 5cc78a628b88f5ed49134586956a25521e2d810b |
| 2026-12-18 08:39 | S02-AP-04 | contexto | subagente |
| 2026-12-18 08:39 | S02-AP-04 | commit | {'hash': '62d3be3', 'mensagem': 'feat(S02-AP-04): adiciona catalogo das 3 especies, renderizadores procedurais e personalidades exclusivas'} |
| 2026-12-18 08:39 | S02-AP-04 | teste | app/src/core/species/__tests__/species.test.ts (catálogo das 3 espécies, paletas e fallback de cor, unicidade de pet ativo RN-04, troca imediata preservando posição, comportamentos exclusivos e física de cadeia dos tentáculos; não executados por [tests] at = "sprint") |
| 2026-12-18 08:39 | S02-AP-04 | precommit | OK — 13 arquivo(s) no índice, 0 bloqueante(s), 0 aviso(s); build (tsc --noEmit && vite build + cargo check) e biome check src passaram |
| 2026-12-18 08:39 | S02-AP-04 | nota | DONE WHEN não provado: No aplicativo desktop (npm --prefix app run tauri dev), confirmar visualmente a renderização em 30–60 FPS das 3 espécies (Axolote com bocejo/grudar na borda, Arraia com ondulação das asas, planar amplo, pirueta ao carinho e giro rápido ao cutucar, e Água-viva com cúpula pulsante, tentáculos fluidos, bioluminescência intensa ao toque e choquinho visual ao cutucar). |
| 2026-12-18 08:39 | S02-AP-04 | feito | implementada; revisão final no fim da sprint |
| 2026-12-18 08:39 | S02-AP-05 | início |  |
| 2026-12-18 08:39 | S02-AP-05 | base | 62d3be391ebda59388dda72604330bbb32cd7081 |
| 2026-12-18 08:44 | S02-AP-05 | contexto | subagente |
| 2026-12-18 08:44 | S02-AP-05 | commit | {'hash': '51a778c', 'mensagem': 'feat(S02-AP-05): painel de configuracoes em pt-BR e autostart'} |
| 2026-12-18 08:44 | S02-AP-05 | teste | Escritos testes unitarios Vitest em app/src/settings/__tests__/settings.test.ts (validacao/normalizacao de nome, atualizacao de PetProfile, erro de permissao no autostart e TauriAutostartBridge), app/src/core/storage/__tests__/petProfile.test.ts e app/src/core/state/__tests__/chaosSync.test.ts, alem de testes Rust em app/src-tauri/src/autostart.rs, storage.rs e tray.rs (nao executados conforme [tests] at = "sprint"; build e Biome executados e aprovados). |
| 2026-12-18 08:44 | S02-AP-05 | precommit | OK — 21 arquivo(s) no indice, 0 bloqueante(s), 0 aviso(s) (precommit_check.py --repo tomagotchi-2027 --task S02-AP-05) |
| 2026-12-18 08:44 | S02-AP-05 | nota | DONE WHEN não provado: Em `npm --prefix app run tauri dev`, abrir a janela de Configurações pelo menu da bandeja ('Configurações') e pelo clique direito no pet ('Configurações...'), alterar espécie, variação de cor, nome e Nível de Caos, conferir atualização imediata no overlay/tooltip da bandeja/balões e confirmar preservação ao reiniciar o aplicativo. |
| 2026-12-18 08:44 | S02-AP-05 | nota | DONE WHEN não provado: Na janela de Configurações em execução desktop (`npm --prefix app run tauri dev`), ativar e desativar o switch 'Iniciar com o sistema' e confirmar o registro no autostart do sistema operacional (ou exibição do aviso curto em pt-BR sem travar caso o SO recuse permissão). |
| 2026-12-18 08:44 | S02-AP-05 | nota | ferramenta de qualidade faltando: cargo-fmt (componente rustfmt ausente na toolchain stable-x86_64-unknown-linux-gnu) |
| 2026-12-18 08:44 | S02-AP-05 | nota | ferramenta de qualidade faltando: cargo-clippy (componente clippy ausente na toolchain stable-x86_64-unknown-linux-gnu) |
| 2026-12-18 08:44 | S02-AP-05 | feito | implementada; revisão final no fim da sprint |
| 2026-12-18 08:47 | S02-AP-05 | revisão | revisão final: OK · 2 achado(s) · 0 correção(ões) |
| 2026-12-18 08:48 | S02-AP-05 | teste | suíte fast de app no fim da trilha app: OK — Vitest: 83/83 passaram (12 arquivos); cargo test: 23/23 passaram (0 falhas) |
| 2026-12-18 08:48 | S02-DC-01 | retomada | retomando S02 na trilha docs (S02-DC-01) e fechamento da sprint |
| 2026-12-18 08:49 | S02-DC-01 | início |  |
| 2026-12-18 08:49 | S02-DC-01 | base | 51a778c542fafd336955a0e24f0db212556070e2 |
| 2026-12-18 08:50 | S02-DC-01 | contexto | subagente |
| 2026-12-18 08:50 | S02-DC-01 | commit | {'hash': '36d67d4680ac14bffb13fa2a5a3750f3f2f6418c', 'message': 'feat(S02-DC-01): documenta entrega no Windows, consolida fechamento da Sprint S02 e sincroniza épicos e STATUS.md'} |
| 2026-12-18 08:50 | S02-DC-01 | teste | Task exclusivamente de documentação; nenhum arquivo de código ou teste alterado. |
| 2026-12-18 08:50 | S02-DC-01 | precommit | OK — 5 arquivo(s) no índice, 0 bloqueante(s), 0 aviso(s) (precommit_check.py --repo tomagotchi-2027 --task S02-DC-01 --permitir STATUS.md --permitir epics/EP-03-especies-e-personalizacao/README.md --permitir sprints/S02/README.md; arquivos previamente atualizados pelo orquestrador ao iniciar a S02 e previstos no escopo da S02-DC-01). |
| 2026-12-18 08:50 | S02-DC-01 | feito | implementada; revisão final no fim da sprint |
| 2026-12-18 08:53 | S02-AP-05 | teste | suíte fast de app no fim da trilha app: OK — Vitest: 83/83 passaram (12 arquivos); cargo test: 23/23 passaram (0 falhas) |
