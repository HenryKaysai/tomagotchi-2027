# Sprint S02 — Trilha Docs

> **Repositório:** tomagotchi-2027 · **Branch:** feat/S02-docs · **Equipe:** PM + Analista · **Voltar para a [sprint](README.md)**

## Contexto da trilha
Fecha o MVP na conclusão da Sprint S02, documentando o guia de empacotamento/instalação no Windows (`.exe`/`.msi`) e atualizando épicos e `STATUS.md`.

---

## S02-DC-01 — Fechamento da Sprint S02 e guia de entrega no Windows (roda por último)

| Campo | Valor |
|---|---|
| Épico / UC | EP-02 / UC-02.04, UC-02.05, UC-02.06 · EP-03 / UC-03.01, UC-03.02 |
| Requisitos | RF-002, RF-006, RF-009, RF-011, RF-012, RF-013, RF-016, RNF-002 |
| ADRs | ADR-001, ADR-002, ADR-003, ADR-004 |
| Contrato | nenhum |
| Repositório | tomagotchi-2027 |
| Depende de | S02-AP-05 |
| Revisão | auto |
| Teste focado | — |
| Telas | — |
| Status | feito |
| Agente | claude |

**Objetivo.** Consolidar o fechamento do MVP na Sprint S02 e documentar o passo a passo de build e instalação no Windows 10/11.

**Escopo.** Atualizar `app/README.md` com instruções de geração do instalador Windows (Tauri bundle) e checklist de verificação manual (transparência, *click-through*, bandeja, autostart). Preencher `## Fechamento` em `sprints/S02/README.md`, atualizar status dos UCs e épicos entregues (`EP-02`, `EP-03`) e rodar `forge_status.py --write`.

**Áreas do repositório.** `app/README.md`, `sprints/S02/README.md`, `epics/EP-02-vida-travessuras-e-interacao/README.md`, `epics/EP-03-especies-e-personalizacao/README.md`, `STATUS.md`.

**DONE WHEN**
- Guia de empacotamento Windows e checklist manual adicionados em `app/README.md`.
- Seção `## Fechamento` de `sprints/S02/README.md` preenchida, UCs marcados como `feito` e `STATUS.md` sincronizado via script.
