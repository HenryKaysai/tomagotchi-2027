# Sprint {Snn} — {objetivo em poucas palavras}

> **Status:** {planejada | aprovada | em execução | fechada} · **Épicos:** {EP-nn, EP-nn} · **Contrato:** [{contrato}]({arquivo}) ({rascunho | fechado})

## Objetivo
{um parágrafo: o que existe e funciona ao fim da sprint}

## Escopo
| Épico | UCs | Requisitos |
|---|---|---|
| [EP-nn](../../epics/EP-nn-slug/README.md) | UC-nn.01 … | RF-… |

**Fora desta sprint:** {o que ficou de fora e por quê}
**Correções herdadas:** {tasks de revisões anteriores, se houver}

## Decisões aplicáveis
{ADR-nnn, ADR-nnn}

## Trilhas (ordem de execução)
| Trilha | Repositório | Branch | Equipe | Tasks |
|---|---|---|---|---|
| Docs e organização | {x}-docs | feat/{Snn}-docs | PM + Analista | [docs.md](docs.md) |
| Backend | {x}-backend | feat/{Snn}-backend | Dev + Arquiteto | [backend.md](backend.md) |
| Frontend | {x}-frontend | feat/{Snn}-frontend | Dev + UX | [frontend.md](frontend.md) |

## Definição de pronto da sprint
- Todas as tasks com DONE WHEN cumprido e os testes escritos; a rodada única de testes do fim da sprint verde em cada repositório (sem CI de testes).
- Contrato implementado como fechado (ou desvios registrados em revisão).
- Documentação atualizada na mesma sessão (task final de Docs).

## Riscos
{riscos de produto ou técnicos; vazio se não houver}

## Decisões tomadas pelos agentes
{preenchido pelo forge-run no fechamento, só para informar: quantas decisões sensíveis, perguntas ao cliente e pendências de pré-produção a sprint criou, com o link de [decisoes-sensiveis](../../docs/decisoes-sensiveis.md), [perguntas-ao-cliente](../../docs/perguntas-ao-cliente.md) e [pendencias-pre-producao](../../docs/pendencias-pre-producao.md)}

## Prontidão
**Resultado:** {PASS | CONCERNS | FAIL} · **Aprovada em:** {data}
{observações}

## Fechamento
{preenchido na task final de Docs: entregas, desvios, revisões e plano da próxima sprint}
