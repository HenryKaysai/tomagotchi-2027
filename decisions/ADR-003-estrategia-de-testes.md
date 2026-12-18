# ADR-003 — Estratégia de testes unitários

> **Tipo:** implementação · **Status:** Aceito (2026-12-17)
> **Data:** 2026-12-17 · **Decisores:** HenryKaysai
> **Relacionados:** [ADR-001](ADR-001-stack-e-motor-desktop.md), [PRD](../docs/produto/prd.md) (RNF-005)

## Contexto
Seguindo o modelo `forge` 0.29, o projeto adota **apenas testes unitários** (sem suítes e2e de janela, sem banco de dados e sem CI de testes). Os testes são escritos junto com o código de cada task e executados no fechamento da sprint, após a revisão final.

## Opções consideradas
1. **Vitest (TypeScript) + `cargo test` (Rust) com lógica pura desacoplada do SO** *(recomendada, alinhada à ADR-001)*
   - Prós: execução em milissegundos, sem precisar abrir janela gráfica ou display X11/Windows; cobre 100% da máquina de estados do pet, física de limites de tela, agendador de travessuras (Nível de Caos), seleção de espécie/cor, e leitura/recuperação segura do JSON de estado (`RNF-005`).
   - Contras: comportamento visual de transparência e *click-through* depende de validação manual no Windows/Linux (o que já é previsto pelo modelo forge).
2. **Sem testes automatizados (apenas teste manual)**
   - Prós: zero configuração.
   - Contras: regressões silenciosas na máquina de estados, na física de bordas e na recuperação de estado corrompido.

## Decisão
**Testes unitários puros com Vitest (camada TS em `app/src/**/__tests__/`) e `cargo test` (camada Rust em `app/src-tauri/`).**
- Toda lógica de comportamento (estados do pet, Nível de Caos, reação a carinho/arrastar/petisco, colisão com bordas da área útil, serialização e fallback de estado corrompido) fica em módulos puros sem dependência de DOM/Canvas ou APIs de janela.
- Comandos planejados para `forge.toml › [tests.app]` após o setup da S01:
  - `fast`: `npm --prefix app run test -- --run && cargo test --manifest-path app/src-tauri/Cargo.toml`
  - `focused`: `npm --prefix app run test -- --run {filter}`
  - `build`: `npm --prefix app run build && cargo check --manifest-path app/src-tauri/Cargo.toml`

## Consequências
- **Positivas:** feedback rápido, alta confiabilidade nas regras de negócio (`RN-01` a `RN-06`) e código naturalmente modular.
- **Negativas e custos:** transparência, *always-on-top*, *click-through* e *system tray* precisam de checklist de verificação manual na entrega de cada sprint.
- **O que muda nos repositórios:** `app/` e seção `[tests.app]` em `forge.toml`.

## Lacunas
Nenhuma.
