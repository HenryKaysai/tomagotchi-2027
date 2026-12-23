# tomagotchi-2027 — instruções para a IA

## Idioma e escrita
- Documentos, commits, PRs, comentários e textos para o usuário em **português do Brasil**. **O código é em inglês** (classes, métodos, variáveis, arquivos, rotas, campos do JSON, códigos de erro, configuração, nomes de teste).
- Frases diretas, tabelas para comparações, links relativos entre documentos. Sem estimativas de horas, a menos que o usuário peça.
- Não invente fatos, mas **decida**: informação que falta não trava nada. O agente decide pelo produto e registra quando o tema pede (veja *Autonomia*).

## IDs rastreáveis
`RF-nnn`, `RNF-nnn`, `RN-nn` (PRD) · `ADR-nnn` · `EP-nn` · `UC-nn.nn` · `Snn` (sprint) · `Snn-BE-nn`, `Snn-FE-nn`, `Snn-TS-nn`, `Snn-DC-nn` (tasks por trilha). Commits citam o ID: `feat(UC-01.05): …` ou `feat(S01-BE-03): …`.

## Fluxo
`STATUS.md` diz a fase (calculada por `/forge-status`, não edite à mão). Ordem: `/forge-bootstrap` → `/forge-discovery` → `/forge-adr` → `/forge-epics` → `/forge-sprint` → `/forge-run` (sprints de **MVP**: o produto funcional em até 2 sprints; telas pelo `/forge-design` no Claude Design, sem validação visual; uma revisão final com o modelo mais forte e os testes unitários no fim da sprint) → `/forge-hardening` quando o usuário quiser rever as decisões sensíveis. Visão geral em [docs/processo/fluxo.md](docs/processo/fluxo.md).
- **Toda mudança de comportamento atualiza a documentação na mesma sessão** (sprint, épico/UC, ADR afetada).
- Decisões viram ADR. ADR aceita não é editada: mudança cria ADR nova que a substitui (um hook barra a edição; veja `docs/processo/fluxo.md › Guard rails`).
- O agente é aberto neste repositório; os de código entram como diretórios adicionais (`.claude/settings.json`). Ele lê a sprint inteira, não só a task.
- **Quadro das tasks:** `forge-kanban next|start|done|block` (skill `forge-kanban`; versão em `forge.toml › [kanban]`). Não edite a linha `| Status |` à mão quando ele estiver instalado.

## Autonomia
O foco é **o produto funcionando e a experiência de uso**, não caso de borda: o MVP sai em até 2 sprints, por mais longas que fiquem; o resto vira backlog pós-MVP. O visual é implementado pelo agente e revisado por pessoas (cliente, dev), nunca validado por máquina.

O forge é um orquestrador de agentes que **decidem sozinhos e não deixam de desenvolver nada**. Decide-se pelo **produto**, não pela legislação.
- **Do jeito correto desde o começo**: nome, estrutura, padrão, erro, validação; nunca o atalho "para depois". Isso o agente decide sem perguntar.
- **Tema jurídico, LGPD, segurança, dado pessoal ou regulação**: o agente pesquisa (`forge-deep-recon`), implementa o que a pesquisa mostrar ser o certo e registra em `docs/decisoes-sensiveis.md` (qual funcionalidade, o que decidiu, por que importa, fonte). Nunca trava task, sprint ou fase.
- **Nenhum bloqueio no código por esses temas** (recusa em produção, `fail-closed`, função que não roda sem consentimento). O que só deve valer em produção fica atrás da flag única `ENFORCE_COMPLIANCE` (desligada no desenvolvimento) e vai ao registro.
- **O que só o cliente responde**: o agente adota a opção mais provável e registra em `docs/perguntas-ao-cliente.md`. **O que só advogado ou custo aprovado resolve**: `docs/pendencias-pre-producao.md`.
- **Só se pergunta ao usuário** o que muda o formato do produto (escopo de UC, fluxo, o que a tela faz), sempre por caixa de diálogo. Mudança de contrato ou ADR não é pergunta: o agente grava o adendo ou a ADR nova e segue.
- As decisões sensíveis são revistas no `/forge-hardening`, quando o usuário chamar.

## Regras de segurança
- Nunca versionar dados reais de pessoas, credenciais, `.env` ou segredos. Dados de teste são sempre fictícios; há `.env.example`.
- **Pergunte antes** de qualquer coisa que gere cobrança: nuvem, provedores de IA, APIs pagas, domínios, certificados, lojas de aplicativos.
- **Só testes unitários, uma vez por sprint** (`forge.toml › [tests] at = "sprint"`): cada task escreve os testes unitários junto com o código e não os roda; no fim da sprint, uma **revisão final com o modelo mais forte** e uma rodada dos unitários. Nada de suíte com banco, integração, e2e ou estresse. Veja `docs/processo/fluxo.md › Testes`.
- **Sem CI de testes.** CI só no envio para o servidor/VPS (deploy), `forge.toml › [ci] deploy_only`. A trilha docs usa `feat/Snn-docs` com PR para a `main`; as de código, PR para a `staging`, sem esperar CI.

## Decisões vigentes
Ver [decisions/README.md](decisions/README.md). Regras derivadas de ADRs entram aqui como uma linha apontando para a ADR.

- **Stack desktop (`ADR-001`):** Tauri v2 (Rust em `app/src-tauri/` + TypeScript estrito, Vite e HTML5 Canvas 2D em `app/src/`) — ver [ADR-001](decisions/ADR-001-stack-e-motor-desktop.md).
- **Repositório único (`ADR-002`):** código em `app/`, código-fonte em inglês e textos/documentos em pt-BR, sem contrato HTTP externo — ver [ADR-002](decisions/ADR-002-organizacao-do-repositorio.md).
- **Testes unitários (`ADR-003`):** lógica pura isolada de DOM/Canvas/janela, testada com Vitest (`app/src/**/__tests__/`) e `cargo test` (`app/src-tauri/`) — ver [ADR-003](decisions/ADR-003-estrategia-de-testes.md).
- **Qualidade e ferramentas (`ADR-004`):** `tsc --noEmit`, Biome (`biome check src`), `cargo fmt --check` e `cargo clippy -- -D warnings`; sem telemetria/rede e sem CI de testes — ver [ADR-004](decisions/ADR-004-qualidade-e-ferramentas.md).
- **Releases (`ADR-005`):** tag `vX.Y.Z` dispara `.github/workflows/release.yml`, que publica os instaladores de Linux e Windows numa GitHub Release — ver [ADR-005](decisions/ADR-005-distribuicao-por-github-releases.md).
- **Estrutura e comandos de `app/`:** pré-requisitos, organização de `app/src/` e `app/src-tauri/` e comandos de dev, build, lint e testes em [app/README.md](app/README.md).
