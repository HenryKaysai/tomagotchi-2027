# Sprint S01 — Trilha Docs

> **Repositório:** tomagotchi-2027 · **Branch:** feat/S01-docs · **Equipe:** PM + Analista · **Voltar para a [sprint](README.md)**

## Contexto da trilha
Prepara as convenções de desenvolvimento em `app/README.md` e fecha a sprint S01 ao final da trilha `app`, registrando entregas, desvios e preparando a aprovação da S02.

---

## S01-DC-01 — Documentar estrutura inicial e comandos de execução em app/

| Campo | Valor |
|---|---|
| Épico / UC | EP-01 / UC-01.01 |
| Requisitos | RNF-002, RNF-004 |
| ADRs | ADR-001, ADR-002, ADR-003, ADR-004 |
| Contrato | nenhum |
| Repositório | app |
| Depende de | nenhuma |
| Revisão | auto |
| Teste focado | — |
| Telas | — |
| Status | feito |
| Agente | claude |

**Objetivo.** Registrar em `app/README.md` e `CLAUDE.md` a estrutura de pastas esperada para o projeto Tauri v2 e os comandos de build, lint e testes unitários.

**Escopo.** Atualizar `app/README.md` com os pré-requisitos locais (Rust, Node.js, dependências WebView2/GTK), organização de `app/src/` (módulos puros de simulação vs renderização Canvas 2D) e `app/src-tauri/` (janela overlay, tray, persistência), e adicionar em `CLAUDE.md` as referências curtas para `ADR-001` a `ADR-004`.

**Áreas do repositório.** `app/README.md`, `CLAUDE.md`.

**DONE WHEN**
- Dado um desenvolvedor abrindo o repositório pela primeira vez, quando lê `app/README.md`, então encontra todos os comandos de desenvolvimento, build, lint e testes unitários alinhados às ADRs 001–004.
- `CLAUDE.md` referencia `ADR-001` a `ADR-004` sem duplicar o texto das ADRs.

---

## S01-DC-02 — Fechamento da Sprint S01 (roda por último)

| Campo | Valor |
|---|---|
| Épico / UC | EP-01 / UC-01.01, UC-01.02, UC-01.03 · EP-02 / UC-02.01, UC-02.02, UC-02.03 |
| Requisitos | RF-001, RF-003, RF-004, RF-005, RF-007, RF-008, RF-010, RF-014, RF-015 |
| ADRs | ADR-001, ADR-002, ADR-003, ADR-004 |
| Contrato | nenhum |
| Repositório | tomagotchi-2027 |
| Depende de | S01-AP-05 |
| Revisão | auto |
| Teste focado | — |
| Telas | — |
| Status | feito |
| Agente | claude |

**Objetivo.** Consolidar o fechamento documental da Sprint S01 após a entrega da trilha `app`.

**Escopo.** Atualizar a seção `## Fechamento` em `sprints/S01/README.md` com resumo das entregas, eventuais desvios ou pendências para a S02, marcar os UCs concluídos em `epics/EP-01-overlay-e-bandeja/README.md` e `epics/EP-02-vida-travessuras-e-interacao/README.md`, e rodar `forge_status.py --write`.

**Áreas do repositório.** `sprints/S01/README.md`, `epics/EP-01-overlay-e-bandeja/README.md`, `epics/EP-02-vida-travessuras-e-interacao/README.md`, `STATUS.md`.

**DONE WHEN**
- Seção `## Fechamento` de `sprints/S01/README.md` preenchida com entregas reais e pontos para a S02.
- Status dos UCs entregues atualizados nos épicos correspondentes e `STATUS.md` sincronizado via script.
