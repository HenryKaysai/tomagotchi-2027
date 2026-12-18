---
name: forge-doctor
description: 'Diagnostica o ambiente do projeto forge (forge.toml, repositórios, permissões e hooks, guard rail, STATUS.md, espelhos, versão, testes e confiança do workspace) e diz o que corrigir. Use quando o usuário disser "forge doctor", "diagnóstico", "por que o run pede aprovação", "o hook não funciona" ou antes do primeiro /forge-run.'
---

# Forge — Doctor

Comunique-se em pt-BR. Só lê; não altera nada.

1. Rode `python3 .claude/skills/forge-doctor/scripts/doctor.py` (acrescente `--json` se precisar processar).
2. Mostre os `ERRO` primeiro, depois os `AVISO`, cada um com a correção que o script indica. Não corrija sem o OK do usuário (as correções mexem em `.claude/settings.json`, repositórios e hooks).
3. Aviso mais comum: **workspace não confiável**. Sem aceitar o diálogo de confiança (abrir `claude` interativo na pasta uma vez), o Claude Code ignora permissões e hooks do `settings.json` no modo não interativo (`claude -p`), e o `/forge-run` para pedindo aprovação.
4. **Testes** (`forge.toml › [tests]`): o modelo é só unitários; se ainda houver suíte com banco (`db`), o script avisa para tirá-la (`/forge-purge`) e, enquanto ela existir, confere o prefixo de prioridade (`nice`), o limite de paralelismo (`max_workers` usado como `{workers}` em algum comando) e, pelo `db_compose` (`arquivo:serviço`), se o contêiner do banco de testes tem limite de CPU (`cpus`) e de memória (`mem_limit` ou `deploy.resources.limits.memory`). A correção é no `forge.toml` ou no compose do repositório de código, com OK. Também avisa dos arquivos que entram no contexto com frequência e cresceram demais (`CLAUDE.md` do docs e dos repositórios acima de 6 KB, `docs/lacunas.md` acima de 60 KB, `decisions/README.md` acima de 15 KB), com o que fazer (para o `CLAUDE.md`: `scripts/claude_md.py plano` lista as seções e `mover --secao "…" --palavras "…" --aplicar` leva uma para `docs/regras/`, lida só pelas tasks que citam as palavras-chave; mova só com o OK do usuário), e do repositório de código sem `[tests.<id>]`: os testes dele rodam fora do `suite.py`, cada comando passa pelo classificador de permissão e uma negação devolve a task (duas param o `/forge-run`).
5. **Antes de um `/forge-run Snn`**, rode com `--sprint Snn --testar`: confere ferramentas, telas com link e, com uma conversa curta, se o loop consegue gravar em cada repositório. É o mesmo teste que o `loop.py --detach` faz ao começar.
6. Depois de corrigir, rode de novo até `0 erro(s)`; o `/forge-status` mostra a fase.
