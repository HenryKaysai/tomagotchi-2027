# Sprint S01 — Overlay transparente, bandeja e Axolote vivo na tela

> **Status:** em execução · **Épicos:** EP-01, EP-02 · **Contrato:** nenhum (repositório único, `contract_format = "nenhum"`)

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
A preencher no fechamento da sprint (ver [perguntas-ao-cliente](../../docs/perguntas-ao-cliente.md)).

## Prontidão
**Resultado:** PASS · **Aprovada em:** 2026-12-17
Validada com `readiness.py --sprint S01`.

## Fechamento
A preencher na task final de Docs (`S01-DC-02`).
