# {X}-{id} — instruções para a IA

Repositório de código do projeto **{X}** ({descrição}). A documentação, as decisões e o planejamento ficam em `../{X}-docs`; **leia lá antes de implementar**:
- `../{X}-docs/CLAUDE.md` (convenções, idioma, segurança, IDs)
- `../{X}-docs/decisions/` (ADRs: stack, organização do código, contrato, testes, qualidade e ferramentas)
- `../{X}-docs/sprints/` (sprint atual: tasks da trilha, contrato) e `../{X}-docs/epics/` (casos de uso)

## Regras
- Código em inglês; mensagens de commit e comentários em pt-BR. Commits citam o ID: `feat(S01-BE-03): …`.
- Branch por sprint e trilha, conforme `../{X}-docs/forge.toml` (`branch_pattern`). Nunca commitar direto na `main`.
- Nunca versionar segredos, `.env`, credenciais ou dados reais de pessoas; use `.env.example`.
- Rode os testes da task localmente antes de abrir PR: só os focados da área (com `../{X}-docs/forge.toml › [tests]`, pelo `suite.py`, que aplica a prioridade baixa e o limite de paralelismo). A suíte completa com banco roda uma vez, no fim da sprint, e só uma por vez na máquina (o `suite.py` recusa o `db` antes disso). O CI só roda e só precisa estar verde ao promover a `staging` para a `dev` (`../{X}-docs/forge.toml › [ci]`): PR para a `staging` não espera CI, e falha da promoção se corrige na `staging`. Nunca promova com CI vermelha.
- Mudança de comportamento atualiza a documentação no `../{X}-docs` na mesma sessão.

## Stack e comandos
{Preenchido na primeira sprint, a partir das ADRs aceitas.}
