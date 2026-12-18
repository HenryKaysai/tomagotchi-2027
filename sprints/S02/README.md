# Sprint S02 — Arraia, Água-viva, petiscos, bolhas estouráveis e personalização

> **Status:** fechada (18/12/2026) · **Épicos:** EP-02, EP-03 · **Contrato:** nenhum (repositório único, `contract_format = "nenhum"`)

## Objetivo
Completar o MVP do **tomagotchi-2027** adicionando as outras duas espécies pedidas (**Arraia** e **Água-viva**) com animações procedurais e personalidades exclusivas, alimentação com petiscos, bolhas clicáveis/estouráveis, pousar/espiar no topo da janela ativa e o painel de configurações em pt-BR (espécie, variações de cor, nome, Nível de Caos e iniciar com o sistema).

## Escopo
| Épico | UCs | Requisitos |
|---|---|---|
| [EP-02](../../epics/EP-02-vida-travessuras-e-interacao/README.md) | UC-02.04, UC-02.05, UC-02.06 | RF-006, RF-013, RF-016, RN-01, RN-02, RN-03, RN-06 |
| [EP-03](../../epics/EP-03-especies-e-personalizacao/README.md) | UC-03.01, UC-03.02 | RF-002, RF-009, RF-010, RF-011, RF-012, RNF-003, RN-04, RN-06 |

**Fora desta sprint:** Múltiplos pets simultâneos, loja de acessórios, efeitos sonoros complexos e publicação na Microsoft Store (backlog pós-MVP).
**Correções herdadas:** nenhuma (`S01` fechada em 18/12/2026 com backlog zerado).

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
- `0` decisões sensíveis criadas na S02 (`0` abertas no total).
- `0` pendências de pré-produção criadas na S02 (`0` abertas no total).
- `4` perguntas ao cliente abertas no total (`0` criadas na S02; `PC-001` a `PC-004` herdadas do discovery inicial em [perguntas-ao-cliente](../../docs/perguntas-ao-cliente.md)).

## Prontidão
**Resultado:** PASS · **Aprovada em:** 2026-12-18
Validada com `readiness.py --sprint S02`.

## Fechamento
### Entregas realizadas
- **Trilha Docs (`S02-DC-01`):** guia de empacotamento/instalação Windows 10/11 (`.exe`/`.msi`) e checklist de verificação manual em [app/README.md](../../app/README.md), atualização de `EP-02` e `EP-03` para `entregue` (`UC-02.04`–`UC-02.06` e `UC-03.01`–`UC-03.02` marcados como `feito`) e sincronização de [STATUS.md](../../STATUS.md).
- **Sistema de petiscos e alimentação (`S02-AP-01`):** `TreatManager` puro em `app/src/core/treats/` (até 3 petiscos simultâneos, queda/flutuação suave na área útil, prioridade pelo petisco mais próximo e estados `chasing_treat`/`eating`), ação `"Dar petisco"` na bandeja (`"tray://feed-treat-requested"`, desabilitada durante o Modo Foco) e no menu de contexto em pt-BR, com renderização procedural e partículas festivas no Canvas 2D (`UC-02.04`).
- **Bolhas estouráveis com hitbox dinâmica (`S02-AP-02`):** evolução de `BubbleSystem` (`app/src/core/mischief/bubbles.ts`) com subida suave, desvanecimento gradual e descarte automático ao sair do topo sem acúmulo de memória, inclusão das hitboxes circulares no `ClickThroughController`, partículas de respingo e reação breve do pet ao estouro (`UC-02.05`).
- **Pouso e espiada no topo da janela ativa (`S02-AP-03`):** comando nativo `get_active_window_rect()` em `app/src-tauri/src/active_window.rs` via Win32 no Windows (ignorando a própria janela e sem roubar foco) com retorno `None` seguro em ambientes sem suporte (Linux Wayland e navegador), e `WindowPerchPlanner` puro em `app/src/core/motion/perch.ts` com fallback para as bordas da tela e retomada automática ao mover/maximizar/perder foco (`UC-02.06`).
- **Catálogo das 3 espécies e personalidades exclusivas (`S02-AP-04`):** `SpeciesCatalog` e `TentacleChainSimulation` em `app/src/core/species/`, unicidade de 1 pet ativo por vez (`RN-04`), fallback automático de variação de cor padrão na troca de espécie e renderizadores procedurais em Canvas 2D para **Axolote** (bocejo e apoio na borda), **Arraia** (ondulação das asas, planar amplo, pirueta e giro rápido) e **Água-viva** (cúpula pulsante, física de cadeia dos tentáculos, bioluminescência intensa ao toque e "choquinho" ao cutucar) (`UC-03.01`).
- **Painel de configurações em pt-BR e autostart (`S02-AP-05`):** janela secundária leve (`app/settings.html`, `app/src/settings/`, `settings_window.rs`), seletor visual das 3 espécies, variações de cor, edição de nome com fallback para o padrão da espécie, seletor de Nível de Caos, switch `"Iniciar com o sistema"` via `tauri-plugin-autostart` (com aviso curto em pt-BR sem travar em caso de recusa do SO) e sincronização em tempo real com overlay e tooltip da bandeja via `"profile://updated"` (`UC-03.02`).

### Revisão, testes e desvios do contrato
- **Desvios do contrato:** nenhum (`contract_format = "nenhum"`, `ADR-002`).
- **Revisão final (`app`):** veredito **OK** em [S02-final.md](revisoes/S02-final.md) (`0` achados GRAVE/MÉDIA; `2` achados BAIXA registrados no [backlog](../backlog.md): `B-001` sobre dupla rotação sutil em `jellyfish.ts` e `B-002` sobre mensagem dedicada na falha de `is_enabled()` em `autostart.rs`).
- **Suíte automática da sprint (`app`):** `fast` verde após `S02-AP-05` (`51a778c`) — Vitest **83/83** (12 arquivos) e `cargo test` **23/23** (0 falhas).
- **Ferramentas ausentes no host Linux:** `cargo fmt` (`rustfmt`) e `cargo clippy` não instalados na toolchain local durante a execução da sprint (`ADR-004`).
- **Verificações manuais pendentes:** validações visuais e de integração desktop em execução real (alimentação com petiscos, estouro de bolhas e *click-through*, pouso na janela ativa no Windows e fallback no Wayland, fluidez 30–60 FPS das 3 espécies, janela de configurações e autostart no SO, além de geração e teste do instalador `.exe`/`.msi` no Windows 10/11), consolidadas em [nao-provado.md](nao-provado.md) e no checklist de [app/README.md](../../app/README.md).

### Pendências e pontos pós-MVP
- Empacotamento e validação em campo no Windows 10/11 (`.exe` NSIS / `.msi`) seguindo o guia em [app/README.md](../../app/README.md), além do alinhamento das perguntas abertas `PC-001`–`PC-004` com o cliente.
- Itens de severidade BAIXA no [backlog](../backlog.md) (`B-001`, `B-002`) e funcionalidades pós-MVP (múltiplos pets simultâneos, loja de acessórios, efeitos sonoros opcionais e publicação em loja).

## Testes da sprint
| Repositório | Suíte | Resultado |
|---|---|---|
| app | fast | OK Vitest: 83/83 passaram (12 arquivos); cargo test: 23/23 passaram (0 falhas) |

Sem prova automática: 7 item(ns) ([lista](nao-provado.md)). O que conferir à mão: [roteiro de teste](roteiro-de-teste.md).
