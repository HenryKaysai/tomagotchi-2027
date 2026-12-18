# Instruções para agentes (Codex, Gemini, Cursor e outros)

As regras do projeto estão em [CLAUDE.md](CLAUDE.md): leia-o inteiro antes de trabalhar (idioma, IDs, fluxo, segurança). As skills ficam em `.agents/skills/` (espelho de `.claude/skills/`).

## Tasks (forge-kanban)
- Antes de trabalhar: `forge-kanban next` (ou `forge-kanban show <ID>` da task pedida). Não comece task que o `next` não oferece sem dizer por quê.
- Ao começar: `forge-kanban start <ID> --agente <seu nome>`. Ao terminar (DONE WHEN cumprido, testes escritos, commit feito; os testes rodam no fim da sprint): `forge-kanban done <ID>`.
- Decida sozinho e siga (seção *Autonomia* do CLAUDE.md). Só bloqueie por pergunta que muda o formato do produto: `forge-kanban block <ID> --motivo "<o que falta>"`.
- Task `em andamento` com outro agente não é sua. Nunca edite à mão a linha `| Status |` nem o `KANBAN.md`.
- Sem o binário: `forge.toml › [kanban] install` diz como instalar (versão fixada); sem acesso, edite o `Status` à mão e avise.
