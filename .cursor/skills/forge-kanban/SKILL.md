---
name: forge-kanban
description: 'Quadro kanban das tasks pelo CLI forge-kanban: próxima task, início, fim e bloqueio no campo Status, histórico, KANBAN.md e envio aos quadros da empresa. Use quando o usuário disser "kanban", "quadro", "qual a próxima task", "marcar task como feita", "em que pé está a sprint" ou "instalar o forge-kanban".'
---

# Forge — Quadro das tasks (forge-kanban)

Comunique-se em pt-BR. O quadro é uma **vista**: a verdade é o campo `| Status |` de cada task em `sprints/Snn/<trilha>.md`. O `forge-kanban` lê esse campo e o muda com regras; nunca edite a linha `Status` nem o `KANBAN.md` à mão quando ele estiver instalado.

## Instalação (versão fixada)

1. Versão e comando em `forge.toml › [kanban]` (`version`, `install`). Confira: `forge-kanban version`.
2. Ausente ou de outra versão: peça o OK (compila do repositório privado `forgewind/forge-kanban`) e rode o `install` do `forge.toml`, ex.:
   `CARGO_NET_GIT_FETCH_WITH_CLI=true cargo install --git ssh://git@github.com/forgewind/forge-kanban --tag v0.1.0 --locked`.
   Sem a variável, o `cargo` baixa com a própria biblioteca de git, que só tenta o `ssh-agent` e falha com "failed to authenticate" mesmo quando o `git` funciona; para fixar, `[net] git-fetch-with-cli = true` em `~/.cargo/config.toml`.
3. Sem `cargo` ou sem acesso ao repositório: diga o que falta e siga editando o `Status` à mão, como antes (o fluxo não depende do quadro).

## Comandos

| Quero… | Comando |
|---|---|
| ver o quadro | `forge-kanban board` (`--json` para ler por programa; `--write` grava `KANBAN.md`) |
| saber o que fazer agora | `forge-kanban next` (respeita `Depende de`, a ordem das trilhas e a task de fechamento) |
| ver uma task | `forge-kanban show <ID>` |
| começar | `forge-kanban start <ID> --agente <nome do modelo>` |
| terminar | `forge-kanban done <ID>` (só depois do DONE WHEN, testes locais verdes e commit) |
| parar por decisão | `forge-kanban block <ID> --motivo "<o que falta>"` |
| task de ação humana | `forge-kanban set <ID> externo --forcar` |
| enviar para o quadro central | `forge-kanban sync --commit` (repositório em `[kanban] boards_repo`); o push é do usuário |

Sprint diferente da ativa: `--sprint Snn`. O agente também pode vir de `FORGE_AGENT`. Cada mudança vai para `sprints/Snn/historico-kanban.md`.

## Regras para qualquer agente

- Comece pela pergunta "o que fazer agora?": `forge-kanban next`. Task pedida pelo usuário fora da ordem: tudo bem, mas diga qual era a próxima.
- Um agente por task: `start` grava quem pegou (`| Agente |`). Task `em andamento` com outro agente não é sua; pergunte antes de assumir.
- `done` só com o DONE WHEN cumprido. Pular etapa (pendente → feito) exige `--forcar` e motivo dito ao usuário.
- `block` só para o que a task não resolve sozinha: a task fica bloqueada com o motivo e você segue com as outras. Só se pergunta ao usuário o que muda o formato do produto (`CLAUDE.md › Autonomia`).
- Em projetos com `AGENTS.md`, mantenha lá o bloco "Tasks (forge-kanban)" (o template traz); é por ele que Codex, Gemini e Cursor sabem usar o quadro.

## Conexão com o painel (automática)

- Todo projeto se inscreve uma vez com `forge-kanban register --commit`: o `forge-bootstrap` faz isso ao criar o projeto, e o `forge-upgrade` e o `forge-adopt` em cada atualização. O servidor lê o `projects.toml` do repositório central, clona e atualiza cada projeto sozinho e segue a branch `feat/Snn-docs` da sprint em andamento (`branch = "auto"`). Status mudado e enviado ao GitHub aparece no painel sem `sync`.
- Onde fica o repositório central: `[kanban] boards_repo` do projeto, `FORGE_KANBAN_BOARDS` ou, para todos os projetos da máquina, `boards_repo = "~/…/forge-kanban"` em `~/.config/forge-kanban/config.toml`.
- O push do repositório central (registro e fotos) é do usuário.

## Quadros centrais e página da empresa

- `[kanban] boards_repo` aponta para o clone local de `forgewind/forge-kanban`. `sync` grava `boards/<projeto>/` (board.json, KANBAN.md, index.html) e refaz o índice. Faça o `sync` ao fechar cada task ou ao fim do dia; o push daquele repositório é do usuário.
- A página web (`forge-kanban serve --dir <clone> --pull-every 300`) roda no servidor da empresa atrás do proxy reverso dela; é só leitura. Subir ou mudar o servidor é ação externa: só com o OK do usuário.

## O que esta skill não faz

Não cria nem apaga tasks (isso é do `forge-sprint`), não muda escopo nem DONE WHEN, não faz push, não publica a página sem OK.
