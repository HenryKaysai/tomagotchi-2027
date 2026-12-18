# Sprint S01 — Overlay transparente, bandeja e Axolote vivo na tela

> **Status:** fechada (18/12/2026) · **Épicos:** EP-01, EP-02 · **Contrato:** nenhum (repositório único, `contract_format = "nenhum"`)

## Objetivo
Entregar o fluxo principal do **tomagotchi-2027** funcionando de ponta a ponta: o **Axolote** nadando suavemente em uma janela transparente *always-on-top* com *click-through* seletivo, controlado pela bandeja do sistema com Modo Foco, persistência local segura, travessuras configuráveis por Nível de Caos, gesto de chamar chacoalhando o mouse, carinho, cutucar ("bravinho fofo") e arrastar/soltar pela tela.

## Escopo
| Épico | UCs | Requisitos |
|---|---|---|
| [EP-01](../../epics/EP-01-overlay-e-bandeja/README.md) | UC-01.01, UC-01.02, UC-01.03 | RF-001, RF-008, RF-010, RNF-001, RNF-002, RNF-003, RNF-004, RNF-005, RN-02, RN-03, RN-05, RN-06 |
| [EP-02](../../epics/EP-02-vida-travessuras-e-interacao/README.md) | UC-02.01, UC-02.02, UC-02.03 | RF-003, RF-004, RF-005, RF-007, RF-014, RF-015, RNF-001, RNF-003, RN-01, RN-02, RN-03 |

**Fora desta sprint:** Petiscos (`UC-02.04`), bolhas estouráveis (`UC-02.05`), pousar na janela ativa (`UC-02.06`), Arraia, Água-viva e painel completo de personalização/autostart (`EP-03`) — todos planejados na **Sprint S02**.
**Correções herdadas:** nenhuma.

## Decisões aplicáveis
ADR-001, ADR-002, ADR-003, ADR-004.

## Trilhas (ordem de execução)
| Trilha | Repositório | Branch | Equipe | Tasks |
|---|---|---|---|---|
| Docs e organização | tomagotchi-2027 | feat/S01-docs | PM + Analista | [docs.md](docs.md) |
| App desktop | app | feat/S01-app | Dev + Arquiteto + UX | [app.md](app.md) |

## Definição de pronto da sprint
- Todas as tasks com DONE WHEN cumprido e testes unitários escritos; rodada única de testes do fim da sprint verde (`npm --prefix app run test -- --run && cargo test --manifest-path app/src-tauri/Cargo.toml`), além de `tsc --noEmit`, `biome check` e `cargo clippy`.
- Axolote funcional no overlay transparente com *click-through* seletivo, bandeja com Modo Foco e interações principais testadas localmente.
- Documentação atualizada na task final de Docs (`S01-DC-02`).

## Riscos
- Diferenças de *click-through* seletivo entre Windows (Win32/WebView2) e Linux (X11/Wayland); validar logo na `S01-AP-01`.

## Decisões tomadas pelos agentes
- `0` decisões sensíveis criadas na S01 (`0` abertas no total).
- `0` pendências de pré-produção criadas na S01 (`0` abertas no total).
- `4` perguntas ao cliente abertas no total (`0` criadas na S01; `PC-001` a `PC-004` herdadas do discovery inicial em [perguntas-ao-cliente](../../docs/perguntas-ao-cliente.md)).

## Lições da sprint
- S01-AP-05: Quando bandeja e frontend sincronizam preferências em disco, concentre a gravação em um único comando IPC por alteração e serialize o acesso ao arquivo de perfil no backend.

## Prontidão
**Resultado:** PASS · **Aprovada em:** 2026-12-17
Validada com `readiness.py --sprint S01`.

## Fechamento
### Entregas realizadas
- **Trilha Docs (`S01-DC-01`, `S01-DC-02`):** estrutura Tauri v2 e comandos documentados em [app/README.md](../../app/README.md), referências curtas às `ADR-001`–`ADR-004` em [CLAUDE.md](../../CLAUDE.md), atualização dos épicos `EP-01` (`entregue`) e `EP-02` (`em andamento`) e sincronização de [STATUS.md](../../STATUS.md).
- **Esqueleto, overlay e persistência (`S01-AP-01`):** projeto Tauri v2 + Vite + TypeScript estrito + Biome + Vitest em `app/`, janela transparente *always-on-top* com *click-through* seletivo e persistência local de `PetProfile` em JSON (`app_data_dir`) com fallback seguro para padrão (`UC-01.01`, `UC-01.03`).
- **Bandeja e Modo Foco (`S01-AP-02`):** `TrayIcon` em pt-BR ("Modo Foco (pausar)", submenu "Nível de Caos", "Configurações" placeholder para S02, "Sair"), ocultação imediata do pet, pausa do agendador e liberação de *click-through* (`UC-01.02`).
- **Nado autônomo e Axolote procedural (`S01-AP-03`):** `PetMotionEngine` puro (`swimming`, `floating`, `edge_peek`, suavização e respeito/correção nos limites da área útil) e renderização procedural em Canvas 2D do Axolote (`UC-02.01`).
- **Travessuras e chamado por mouse (`S01-AP-04`):** `MischiefScheduler` (`calm`, `normal`, `mischievous`), bolhas, balão carente, `MouseShakeDetector` e menu rápido de Nível de Caos (`UC-02.02`).
- **Interações diretas (`S01-AP-05`):** `PetInteractionController` para carinho (corações/brilho), cutucadas em janela deslizante (4+ cliques em 2s → `grumpy_cute` com bochechas infladas) e arraste/soltura dentro da tela (`UC-02.03`).
- **Correções da sprint (`S01-AP-06`, `S01-AP-07`):** eliminação de corrida de escrita em `pet-profile.json` com gravação única coordenada no runtime Tauri e mutex no backend (`S01-AP-06`), e ajuste de duração/velocidade em `triggerSummon`/`PetMotionEngine` para o Axolote alcançar o cursor mesmo em longas distâncias e modo `calm` (`S01-AP-07`).

### Revisão, testes e desvios do contrato
- **Desvios do contrato:** nenhum (`contract_format = "nenhum"`, `ADR-002`).
- **Revisão final (`app`):** veredito **AJUSTES** em [S01-final.md](revisoes/S01-final.md) (1 achado MÉDIA de corrida de escrita em `pet-profile.json`, resolvido em `S01-AP-06`).
- **Suíte automática da sprint (`app`):** `fast` verde após `S01-AP-07` (`b8e6bd1`) — Vitest **50/50** (7 arquivos) e `cargo test` **14/14** (0 falhas).
- **Verificações manuais pendentes:** execução em desktop real (overlay transparente e *click-through* seletivo sobre outras janelas, consumo em repouso, menu nativo da bandeja, renderização Canvas 2D, interações de ponteiro e persistência em runtime Tauri/navegador), consolidadas para o roteiro de teste da sprint.

### Pendências e pontos para a S02
- Planejamento/aprovação da [Sprint S02](../S02/README.md) cobrindo o restante de `EP-02` (`UC-02.04` petiscos, `UC-02.05` bolhas estouráveis, `UC-02.06` pousar na janela ativa) e `EP-03` (`UC-03.01` Arraia e Água-viva, `UC-03.02` personalização e autostart).
- Validação em campo no Windows 10/11 (instalador `.exe`/`.msi`) e Linux X11/XWayland, além do alinhamento das perguntas abertas `PC-001`–`PC-004` com o cliente.

## Testes da sprint
| Repositório | Suíte | Resultado |
|---|---|---|
| app | fast | OK Vitest: 50/50 passaram (7 arquivos); cargo test: 14/14 passaram (0 falhas) |

Sem prova automática: 15 item(ns) ([lista](nao-provado.md)). O que conferir à mão: [roteiro de teste](roteiro-de-teste.md).
