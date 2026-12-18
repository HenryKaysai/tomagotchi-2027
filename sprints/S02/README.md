# Sprint S02 — Arraia, Água-viva, petiscos, bolhas estouráveis e personalização

> **Status:** planejada · **Épicos:** EP-02, EP-03 · **Contrato:** nenhum (repositório único, `contract_format = "nenhum"`)

## Objetivo
Completar o MVP do **tomagotchi-2027** adicionando as outras duas espécies pedidas (**Arraia** e **Água-viva**) com animações procedurais e personalidades exclusivas, alimentação com petiscos, bolhas clicáveis/estouráveis, pousar/espiar no topo da janela ativa e o painel de configurações em pt-BR (espécie, variações de cor, nome, Nível de Caos e iniciar com o sistema).

## Escopo
| Épico | UCs | Requisitos |
|---|---|---|
| [EP-02](../../epics/EP-02-vida-travessuras-e-interacao/README.md) | UC-02.04, UC-02.05, UC-02.06 | RF-006, RF-013, RF-016, RN-01, RN-02, RN-03, RN-06 |
| [EP-03](../../epics/EP-03-especies-e-personalizacao/README.md) | UC-03.01, UC-03.02 | RF-002, RF-009, RF-010, RF-011, RF-012, RNF-003, RN-04, RN-06 |

**Fora desta sprint:** Múltiplos pets simultâneos, loja de acessórios, efeitos sonoros complexos e publicação na Microsoft Store (backlog pós-MVP).
**Correções herdadas:** a verificar no fechamento da S01.

## Decisões aplicáveis
ADR-001, ADR-002, ADR-003, ADR-004.

## Trilhas (ordem de execução)
| Trilha | Repositório | Branch | Equipe | Tasks |
|---|---|---|---|---|
| Docs e organização | tomagotchi-2027 | feat/S02-docs | PM + Analista | [docs.md](docs.md) |
| App desktop | app | feat/S02-app | Dev + Arquiteto + UX | [app.md](app.md) |

## Definição de pronto da sprint
- Todas as tasks com DONE WHEN cumprido e testes unitários escritos; rodada única de testes do fim da sprint verde (`npm --prefix app run test -- --run && cargo test --manifest-path app/src-tauri/Cargo.toml`), além de `tsc --noEmit`, `biome check` e `cargo clippy`.
- As 3 espécies (Axolote, Arraia, Água-viva), interações completas e painel de configurações em pt-BR funcionando e empacotáveis para Windows.
- Documentação atualizada na task final de Docs (`S02-DC-01`).

## Riscos
- Consulta de janela ativa (`UC-02.06`) depende de API nativa Win32 no Windows e pode não estar disponível sob Wayland no Linux; mitigado por fallback explícito para as bordas da tela.

## Decisões tomadas pelos agentes
A preencher no fechamento da sprint.

## Prontidão
**Resultado:** PASS · **Aprovada em:** pendente (aprovar após fechamento da S01)
Validada com `readiness.py --sprint S02`.

## Fechamento
A preencher na task final de Docs (`S02-DC-01`).
