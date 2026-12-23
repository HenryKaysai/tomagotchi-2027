# ADR-005 — Distribuição dos instaladores por GitHub Releases

> **Tipo:** processo · **Status:** Aceito (2026-12-22)
> **Data:** 2026-12-22 · **Decisores:** HenryKaysai
> **Relacionados:** [ADR-001](ADR-001-stack-e-motor-desktop.md), [ADR-003](ADR-003-estrategia-de-testes.md), [ADR-004](ADR-004-qualidade-e-ferramentas.md)

## Contexto
O usuário pediu que o GitHub tenha uma versão para Linux e outra para Windows, para baixar direto de lá. A [ADR-004](ADR-004-qualidade-e-ferramentas.md) já previa um workflow opcional de build e release, sem CI de testes.

## Opções consideradas
1. **GitHub Actions com `tauri-apps/tauri-action`, disparado por tag `v*`** *(escolhida)*
   - Prós: gera os instaladores nativos de cada sistema em máquinas do próprio GitHub (Ubuntu e Windows) e anexa tudo a uma Release; nada roda em push comum.
   - Contras: consome minutos do GitHub Actions (em repositório privado, o plano gratuito tem cota mensal, e o Windows conta em dobro).
2. **Compilar localmente e subir os arquivos à mão**
   - Prós: zero minutos de Actions.
   - Contras: o instalador do Windows exige uma máquina Windows (ou compilação cruzada frágil); processo manual e fácil de esquecer.

## Decisão
**Workflow `.github/workflows/release.yml`, disparado ao enviar uma tag `vX.Y.Z` (ou à mão pela aba Actions).**
- **Linux (`ubuntu-22.04`):** `.AppImage`, `.deb` e `.rpm`.
- **Windows (`windows-latest`):** instalador `.exe` (NSIS) e `.msi`.
- A Release é publicada (não fica em rascunho), com instruções curtas em pt-BR de qual arquivo baixar.
- **Sem testes no workflow:** os unitários continuam locais, no fim da sprint ([ADR-003](ADR-003-estrategia-de-testes.md)).
- **Versão:** a tag segue a versão de `app/src-tauri/tauri.conf.json`, `app/src-tauri/Cargo.toml` e `app/package.json`, que andam juntas.

## Consequências
- **Positivas:** um link de download por sistema a cada versão, sem precisar compilar na máquina de quem usa.
- **Negativas e custos:** minutos do GitHub Actions a cada tag; não há assinatura de código, então o Windows SmartScreen mostra o aviso de "editor desconhecido" (assinar exige certificado pago, fora do escopo). Com o repositório privado, só quem tem acesso a ele consegue baixar.
- **O que muda nos repositórios:** novo `.github/workflows/release.yml`; nova versão a cada release (`0.2.0` nesta).
