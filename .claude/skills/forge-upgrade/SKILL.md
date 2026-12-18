---
name: forge-upgrade
description: 'Atualiza um projeto para a versão mais nova do template forge: compara skills, hooks, tools e docs/processo com um clone do template e aplica só o que é do template, sem tocar na configuração e nos documentos do projeto. Use quando o usuário disser "forge upgrade", "atualizar o template" ou "puxar melhorias do template".'
---

# Forge — Upgrade do template

Comunique-se em pt-BR. O projeto nasceu de uma cópia do template; o template evoluiu. Esta skill leva as melhorias para o projeto **sem sobrescrever o que é do projeto**.

## Passos

1. **Rode tudo numa passada** (a partir do X-docs):
   `python3 .claude/skills/forge-upgrade/scripts/upgrade.py --tudo`
   - Ele baixa o template sozinho (`git clone`/`fetch` raso em `~/.cache/forge-template/`, com a chave SSH do usuário) de `forge.toml › [template] repo` e `branch` (padrão `forgewind/bmad-forgewind`, `main`). Sem acesso: `--template <pasta de um clone>`.
   - Se o template é mais novo que o `upgrade.py` do projeto, ele passa a vez para o `upgrade.py` do template; se é mais **velho** que o projeto, recusa.
   - Aplica: arquivos novos e alterados do template, apaga os que o template removeu, acrescenta seções e chaves novas do `forge.toml`, troca padrões antigos, acrescenta os hooks que faltam no `.claude/settings.json`, acerta o bloco `# forge:estado` do `.gitignore`, conecta o quadro (`--sem-kanban` pula) e depois refaz as cópias das skills (`tools/sync-skills.py`, que respeita `[project] mirrors`), a fase (`forge_status.py --write`) e o diagnóstico (`doctor.py`).
   - **Primeira vez num projeto de versão anterior a 0.31** (o `upgrade.py` dele não sabe baixar nem fazer `--tudo`): rode o do template, `python3 <clone>/.claude/skills/forge-upgrade/scripts/upgrade.py --project-root . --template <clone> --tudo`.
2. **Faça o que a seção `O AGENTE AINDA PRECISA` mandar**, na ordem, sem perguntar o que não muda o formato do produto:
   - arquivo do template alterado no projeto: compare; se for só versão velha, rode de novo com `--forcar <arquivo>`; se a mudança é do projeto, refaça-a sobre o arquivo novo;
   - `CLAUDE.md`: traga do template as regras que faltam, no lugar certo do arquivo do projeto, mantendo o que é dele (o script nunca o edita);
   - `legado/`, arquivos de `_bmad-output` versionados por engano: os comandos que ele mostra (`git rm --cached` mantém o arquivo no disco);
   - restos do modelo antigo (lacunas, testes com banco, OpenPencil): diga ao usuário que o próximo passo é o `/forge-purge`;
   - os `ERRO` e `AVISO` do doctor que o upgrade causou ou que se corrigem sem decisão do usuário.
3. **Commit** numa branch `chore/forge-upgrade-<versão>`: tudo o que mudou, inclusive `.gitignore`, `.claude/settings.json`, `forge.toml` e o estado das sprints que passou a ir para o git. Push só com pedido do usuário. No fim, diga em poucas linhas a versão de antes e de depois, o que mudou de comportamento (changelog do template) e o que ficou para o usuário (instalar o forge-kanban, push, `/forge-purge`).

Só o plano, sem mudar nada: sem `--tudo` nem `--apply`. As opções separadas (`--apply`, `--prune`, `--forge-toml`, `--novos-padroes`, `--hooks`, `--force`) continuam valendo.

## O que o script toca e não toca

Toca: `.claude/skills/*`, `.claude/hooks/*`, `tools/*`, `docs/processo/*`, o bloco do kanban no `AGENTS.md` (entre `<!-- forge:kanban -->`), e grava `.claude/forge-manifest.json` (hash de cada arquivo do template no projeto, para detectar alteração local).
Nunca toca (exceto o acréscimo de seções e padrões com `--forge-toml`/`--novos-padroes`, de hooks com `--hooks` e do bloco `# forge:estado` do `.gitignore`): `forge.toml`, `CLAUDE.md`, `STATUS.md`, `README.md`, `decisions/`, `epics/`, `sprints/`, `design/`, `meetings/`, `docs/` (fora de `docs/processo`), `.claude/settings.json`, `_bmad/`.
No primeiro upgrade não há manifesto: todo arquivo diferente é tratado como "do template" (veja o plano antes de aplicar).
