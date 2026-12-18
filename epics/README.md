# Épicos

Cada épico é uma pasta `EP-nn-slug/` com `README.md` (objetivo, escopo e casos de uso). Não há histórias: a sprint cobre um ou
mais épicos inteiros. Criados com `/forge-epics`.

## Índice
| Épico | Objetivo | Prioridade | Status |
|---|---|---|---|
| [EP-01 — Overlay transparente, bandeja e base do pet](EP-01-overlay-e-bandeja/README.md) | Janela transparente *always-on-top* com *click-through*, bandeja com Modo Foco e persistência local segura | 1 | pronto para sprint |
| [EP-02 — Vida aquática, travessuras e interações na tela](EP-02-vida-travessuras-e-interacao/README.md) | Nado orgânico, travessuras por Nível de Caos, carinho, arrastar/soltar e petiscos | 2 | pronto para sprint |
| [EP-03 — As três espécies, personalização e início com o sistema](EP-03-especies-e-personalizacao/README.md) | Axolote, Arraia e Água-viva com personalidades exclusivas, cores, nome e autostart | 3 | pronto para sprint |

## MVP (até 2 sprints)
| UC | Caso de uso | Corte | Sprint |
|---|---|---|---|
| UC-01.01 | Abrir overlay transparente com click-through seletivo | MVP | 1 |
| UC-01.02 | Controlar o pet pela bandeja e Modo Foco | MVP | 1 |
| UC-01.03 | Persistir e recuperar preferências locais | MVP | 1 |
| UC-02.01 | Nadar de forma autônoma respeitando limites da tela | MVP | 1 |
| UC-02.02 | Incomodar o usuário conforme o Nível de Caos e responder ao chamar com o mouse | MVP | 1 |
| UC-02.03 | Fazer carinho, cutucar e arrastar o pet pela tela | MVP | 1 |
| UC-02.04 | Soltar petisco e alimentar o pet | MVP | 2 |
| UC-02.05 | Estourar bolhas soltas pelo pet na tela | MVP | 2 |
| UC-02.06 | Pousar e espiar sobre o topo da janela ativa | MVP | 2 |
| UC-03.01 | Trocar entre Axolote, Arraia e Água-viva com personalidades exclusivas | MVP | 2 |
| UC-03.02 | Personalizar nome, cor e início automático com o sistema | MVP | 2 |

> **Recorte das 2 sprints:** A **Sprint 1** entrega o fluxo principal ponta a ponta com o **Axolote** já nadando, incomodando na tela (Nível de Caos), recebendo carinho/arraste, com bandeja/Modo Foco e estado salvo. A **Sprint 2** completa o MVP com **Arraia**, **Água-viva**, personalidades exclusivas, petiscos, cores, nome e autostart.

## Cobertura dos requisitos
| Requisito | Épico / UC |
|---|---|
| RF-001 | EP-01 / UC-01.01 |
| RF-002 | EP-03 / UC-03.01 |
| RF-003 | EP-02 / UC-02.01 |
| RF-004 | EP-02 / UC-02.02 |
| RF-005 | EP-02 / UC-02.03 |
| RF-006 | EP-02 / UC-02.04 |
| RF-007 | EP-02 / UC-02.02 |
| RF-008 | EP-01 / UC-01.02 |
| RF-009 | EP-03 / UC-03.02 |
| RF-010 | EP-01 / UC-01.03, EP-03 / UC-03.02 |
| RF-011 | EP-03 / UC-03.01 |
| RF-012 | EP-03 / UC-03.02 |
| RF-013 | EP-02 / UC-02.05 |
| RF-014 | EP-02 / UC-02.02 |
| RF-015 | EP-02 / UC-02.03 |
| RF-016 | EP-02 / UC-02.06 |
| RNF-001 | EP-01 / UC-01.01, EP-02 / UC-02.01 |
| RNF-002 | EP-01 / UC-01.01 |
| RNF-003 | EP-01 / UC-01.01, EP-02 / UC-02.01, EP-03 / UC-03.01 |
| RNF-004 | EP-01 / UC-01.01, EP-01 / UC-01.03 |
| RNF-005 | EP-01 / UC-01.03 |
| RN-01 | EP-02 / UC-02.02, UC-02.03, UC-02.04 |
| RN-02 | EP-01 / UC-01.01, EP-02 / UC-02.02 |
| RN-03 | EP-01 / UC-01.01, EP-02 / UC-02.01, UC-02.02 |
| RN-04 | EP-01 / UC-01.03, EP-03 / UC-03.01 |
| RN-05 | EP-01 / UC-01.02 |
| RN-06 | EP-01 / UC-01.02, EP-02 / UC-02.04, EP-03 / UC-03.02 |
