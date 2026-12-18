---
name: forge-bootstrap
description: 'Inicia um projeto novo a partir do template forge: cria e personaliza o repositório X-docs e os de código (X-backend, X-frontend e extras) como pastas irmãs e no GitHub. Use quando o usuário disser "forge bootstrap", "novo projeto", "criar os repositórios do projeto" ou "configurar este template".'
---

# Forge — Bootstrap do projeto

Comunique-se em pt-BR. Esta skill monta a estrutura multirepo **uma vez por projeto**. Criar repositório no GitHub é uma ação
externa: **liste nomes, dono e visibilidade e peça o OK explícito antes de criar qualquer um**. Visibilidade padrão: privado.

## 0. Onde você está?

Rode `git remote get-url origin` e leia `forge.toml`.
- **Dentro do template** (`origin` é o repositório do próprio template, ou o nome ainda é `meu-projeto` e nunca foi personalizado e o usuário só quer *olhar* o template): **não personalize o template**. Vá para *1* e, no passo 3, crie o X-docs novo a partir dele.
- **Dentro de um X-docs recém-criado do template** (`forge.toml` com `name = "meu-projeto"`): pule o passo 3 e personalize esta cópia (passo 4).
- **Projeto já personalizado** (`name` diferente de `meu-projeto`): só crie repositórios que faltarem (passo 5); não reescreva nada.

## 1. Perguntas (3 a 4 por vez, com caixas de escolha quando possível)

| Dado | Padrão |
|---|---|
| Nome do projeto `X` (kebab-case, sem acento): prefixo dos repositórios | — |
| Dono no GitHub (usuário ou organização) | o `gh` logado |
| Visibilidade dos repositórios | **privado** |
| Repositórios de código | `backend` e `frontend`; extras com `id` e propósito (ex.: `agent`, `gateway`, `mobile`) |
| Pasta onde ficam os repositórios | pasta pai do repositório atual |
| Idioma dos documentos / do código | pt-BR / en |

Confirme um resumo (nomes completos `X-docs`, `X-backend`, `X-frontend`, …, dono, visibilidade, pasta) e peça o OK.
Cheque antes: `gh auth status`; `gh repo view <dono>/<nome>` para cada nome (se existir, pare e pergunte); pastas irmãs com o mesmo nome (se existir, nunca sobrescreva).

## 2. Como o agente deve ser aberto (explique ao usuário)

Skills e `_bmad/` são relativos ao **projeto**. Por isso o agente deve ser aberto **dentro do X-docs**, e os repositórios de código entram como **diretórios adicionais** (`.claude/settings.json › permissions.additionalDirectories`, criado no passo 4). O efeito é o planejado: um agente com o docs e os repositórios lado a lado, lendo a sprint inteira. Abrir na pasta pai quebraria a resolução das skills e do `_bmad`. **Aviso:** o Claude Code ignora `additionalDirectories` até o usuário aceitar o diálogo de confiança da pasta: peça que abra `X-docs` interativamente uma vez e aceite.

## 3. Criar o X-docs a partir do template (só se estiver dentro do template)

Com o OK: `gh repo create <dono>/X-docs --template <dono-do-template>/<repo-do-template> --private --clone` na pasta escolhida. Se o template não estiver marcado como *template repository*, avise o usuário (Settings › Template repository) e ofereça o plano B: `git clone` do template em `X-docs`, remover o `.git`, `git init -b main`, commit inicial e `gh repo create <dono>/X-docs --private --source . --push`. Depois, diga ao usuário para **abrir o agente em `X-docs`** e rodar `/forge-bootstrap` de novo; encerre aqui.

## 4. Personalizar o X-docs e criar os repositórios de código

Tudo isto é feito por **um script determinístico**, não por edição manual. Com o OK do passo 1, rode (a partir do X-docs):

```bash
python3 .claude/skills/forge-bootstrap/scripts/personalize.py --name X --org <dono> --user "<nome do usuário>" \
  --repo backend="<descrição>" --repo frontend="<descrição>" [--repo <id>="<descrição>" ...] [--allow "Bash(<ferramenta>:*)" ...] --create-repos
```

Use `--dry-run` antes se quiser mostrar o que será escrito. O script (idempotente, nunca sobrescreve pasta de repositório que já existe):
1. `forge.toml`: `project.name`, `org` e um `[[repos]]` por `--repo` (`name = X-<id>`); mantém `[sprint]`, `[run]` e `[gates]`.
2. `CLAUDE.md`: troca `{projeto}` e remove a nota inicial do modelo.
3. `README.md`: troca pelo README do projeto (tabela com os repositórios).
4. `.claude/settings.json`: `additionalDirectories` com `../X-<id>` de cada repositório **e permissões mínimas para o `/forge-run` autônomo** (`allow`: git, python3, ls, cat, mkdir; `deny`: `git push`, `rm -rf`), mesclando com o que já existir; **e os hooks** de guard rail (`.claude/hooks/forge_guard.py`, que barra editar ADR `Aceito`, editar contrato `fechado`, gravar `.env` real, editar os espelhos de skills à mão, `--no-verify`, `push --force` e commit direto em `main` com sprint em execução) e de resumo da sessão (fase e próximo passo). `--no-hooks` não os escreve. Libere o toolchain da stack com `--stack node|python|go|java|rust|dotnet|php|ruby` (repetível; sem isso o `/forge-run` para a cada teste/build) ou com `--allow "Bash(<ferramenta>:*)"` para outras; `--no-permissions` não escreve `allow`/`deny`.
5. `_bmad/config.toml`, `_bmad/bmm/config.yaml` e `_bmad/core/config.yaml`: `project_name` e `user_name`, que as skills herdadas usam em saudações e nomes de pasta.
6. Apaga `legado/` (histórico do template) e as cópias das skills que o projeto não usa: `--espelhos codex,cursor` (padrão), `codex`, `cursor` ou `nenhum`, gravado em `forge.toml › [project] mirrors`. Pergunte junto com o nome do projeto se a equipe usa Codex ou Cursor; sem resposta, fique com o padrão.
7. Com `--create-repos`: cria cada pasta irmã com `CLAUDE.md` (apontando para o X-docs), `README.md`, `.gitignore`, `.env.example` e um commit inicial local, **sem stack e sem código de aplicação** (a stack só existe depois das ADRs; o esqueleto entra na primeira sprint).

Depois: rode `python3 .claude/skills/forge-status/scripts/forge_status.py --write` (BOOTSTRAP passa a cumprido e a fase vira `DISCOVERY`) e faça o commit no X-docs: `chore: bootstrap do projeto X`. Push só se o usuário confirmar.

## 5. Criar os repositórios no GitHub (ação externa: peça o OK, de novo, listando nomes e visibilidade)

Para cada repositório criado no passo 4, com o OK do passo 1: `gh repo create <dono>/<nome> --private --source <pasta> --push` (branch `main`; outras branches, como `staging` ou `dev`, só se uma ADR mandar). O X-docs já existe no GitHub se foi criado a partir do template (passo 3).

## 5b. Conectar ao quadro das tasks (forge-kanban)

O `AGENTS.md` do template já ensina o quadro a Codex, Gemini e Cursor. Depois que o repositório de documentação existe no GitHub (passo 5), inscreva o projeto no painel: `forge-kanban register --commit` (grava nome, remoto e branch `auto` no `projects.toml` do repositório central; o servidor passa a acompanhar o projeto sozinho). Sem o binário, ofereça instalar com o comando de `forge.toml › [kanban] install` (compila do repositório privado; só com OK). Sem o repositório central configurado (`[kanban] boards_repo`, `FORGE_KANBAN_BOARDS` ou `~/.config/forge-kanban/config.toml`), diga como configurar e siga. O push do repositório central é do usuário.

## 6. Fechamento

Mostre: repositórios criados (links), pasta de trabalho, como abrir o agente (`cd X-docs && claude`; no app, abra a pasta `X-docs`), e o próximo passo: `/forge-discovery`. Registre no diário `_bmad-output/forge/bootstrap.md` (interno) o que foi criado. Nada de segredos, tokens ou dados reais em nenhum arquivo.

## O que esta skill não faz

Não escolhe stack, não escreve código de aplicação, não configura CI/hospedagem (são ADRs), não marca o template como *template repository* sozinha e não cria nada no GitHub sem o OK do usuário.
