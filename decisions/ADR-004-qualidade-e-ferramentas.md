# ADR-004 — Qualidade, ferramentas e convenções de código

> **Tipo:** código · **Status:** Aceito (2026-12-17)
> **Data:** 2026-12-17 · **Decisores:** HenryKaysai
> **Relacionados:** [ADR-001](ADR-001-stack-e-motor-desktop.md), [ADR-003](ADR-003-estrategia-de-testes.md)

## Contexto
O `/forge-run` precisa de regras objetivas de lint, formatação, tipagem e dependências para manter o código limpo desde a primeira task sem precisar adivinhar ferramentas.

## Opções consideradas
1. **Biome (TS lint + format) + `tsc --noEmit` + `cargo fmt` + `cargo clippy`** *(recomendada, alinhada à ADR-001)*
   - Prós: Biome substitui ESLint + Prettier em um único binário ultrarrápido com configuração mínima; TypeScript em modo `strict` evita bugs de estado; `clippy` + `rustfmt` são padrão no ecossistema Rust.
   - Contras: adiciona Biome como devDependency no `app/package.json`.
2. **ESLint + Prettier + `tsc` + `cargo clippy`**
   - Prós: mais tradicional no ecossistema JS.
   - Contras: mais arquivos de configuração e dependências transitivas para um projeto pequeno.

## Decisão
**Biome + TypeScript `strict` no frontend e `rustfmt` + `clippy` no backend Rust, sem CI de testes.**
- **Verificação de tipos:** `npx --prefix app tsc --noEmit`
- **Lint e formatação TS:** `npx --prefix app biome check src`
- **Lint e formatação Rust:** `cargo fmt --manifest-path app/src-tauri/Cargo.toml --check` e `cargo clippy --manifest-path app/src-tauri/Cargo.toml -- -D warnings`
- **Política de dependências:** priorizar Canvas 2D nativo e bibliotecas mínimas; não adicionar frameworks pesados de UI nem bibliotecas de telemetria/rede (`RNF-001`, `RNF-004`).
- **CI:** sem CI de testes (regra do forge 0.29); workflow de build/release do instalador Windows (`.exe`/`.msi`) é opcional e só entra quando o autor quiser empacotar via GitHub Actions.
- **Idioma:** identificadores, arquivos de código e comentários técnicos em inglês (`en`); textos exibidos ao usuário em português (`pt-BR`).

## Consequências
- **Positivas:** código consistente, tipado e leve desde o primeiro commit.
- **Negativas e custos:** nenhum custo financeiro.
- **O que muda nos repositórios:** arquivos de configuração em `app/` na S01 (`tsconfig.json`, `biome.json`).

## Lacunas
Nenhuma.
