# ADR-002 — Organização do repositório único

> **Tipo:** processo · **Status:** Aceito (2026-12-17)
> **Data:** 2026-12-17 · **Decisores:** HenryKaysai
> **Relacionados:** [forge.toml](../forge.toml), [PRD](../docs/produto/prd.md)

## Contexto
O projeto **tomagotchi-2027** é um aplicativo desktop local, 100% offline (`RNF-004`), sem API remota nem separação de microsserviços. O template `bmad-forgewind` suporta tanto multirepo quanto repositório único com o código numa subpasta.

## Opções consideradas
1. **Repositório único com código em `app/`** *(recomendada)*
   - Prós: tudo versionado junto (docs, ADRs, épicos, sprints e código); zero atrito de sincronizar branches entre repositórios; segue o mesmo padrão já adotado em projetos solo do autor (`raspa-fossil`).
   - Contras: histórico git mistura commits de documentação e de código (mitigado por prefixos convencionais `docs:` / `feat:` e trilhas separadas `docs` → `app`).
2. **Multirepo (`tomagotchi-2027-docs` + `tomagotchi-2027-app`)**
   - Prós: separa completamente o histórico de planejamento do código.
   - Contras: overhead desnecessário para um app desktop pessoal sem backend separado.

## Decisão
**Repositório único (`tomagotchi-2027`) com o código do aplicativo em `app/`.**
- `forge.toml` configurado com `[[repos]] id = "app"`, `path = "app"`, `tracks = ["app"]`.
- Ordem das trilhas nas sprints: `["docs", "app"]`.
- `contract_format = "nenhum"` (sem contrato HTTP externo; a comunicação interna entre UI e camada nativa segue os comandos tipados definidos na stack).
- Branch principal: `main` (`[ci] base_branch = "main"`).
- Código-fonte em inglês (`language_code = "en"`); documentação e textos da interface em português (`language_docs = "pt-BR"`, `RN-06`).

## Consequências
- **Positivas:** setup enxuto, ideal para MVP em até 2 sprints e manutenção solo.
- **Negativas e custos:** nenhum custo extra.
- **O que muda nos repositórios:** `forge.toml`, `README.md` e pasta `app/`.

## Lacunas
Nenhuma.
