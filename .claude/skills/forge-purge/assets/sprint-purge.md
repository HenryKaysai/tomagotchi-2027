# {Snn} — Purge: desmontar os bloqueios

> **Status:** aprovada ({AAAA-MM-DD}, plano do /forge-purge) · **Épicos:** nenhum (sprint técnica) · **Contrato:** nenhum

## Objetivo
Deixar o produto inteiro testável no desenvolvimento: todo bloqueio de compliance ("fail-closed", recusa em produção,
consentimento obrigatório) passa a ficar atrás da flag única `ENFORCE_COMPLIANCE`, desligada no desenvolvimento, ou sai
quando a ADR nova diz que não existe.

## Escopo
- Bloqueios no código listados por `purge.py codigo` em {data}, por repositório.
- Tasks vindas das lacunas de destino `sprint` e das tasks de testes pendentes da sprint anterior.
- Testes: só unitários (os de banco, integração, e2e e estresse saem); CI: só o de deploy.
- Telas antigas (`.fig`/`.pen`) para o Claude Design, depois arquivadas em `legado/design/`.
- Conferência final: zero bloqueio fora da flag, zero lacuna aberta, `forge.toml` sem achados, zero teste pesado, nenhum
  workflow de teste, zero tela antiga fora de `legado/`.
- Próximo: a sprint que fecha o MVP ({UCs que faltam}).

## Trilhas
| Trilha | Repositório | Branch | Equipe | Tasks |
|---|---|---|---|---|
| Docs e organização | {x}-docs | feat/{Snn}-docs | PM + Analista | [docs.md](docs.md) |
| {trilha} | {repositório} | feat/{Snn}-{trilha} | Dev + Arquiteto | [{trilha}.md]({trilha}.md) |

## Definição de pronto da sprint
- Cada bloqueio listado está atrás de `ENFORCE_COMPLIANCE` ou removido, com teste dos dois estados da flag.
- `purge.py codigo` sai com 0; `purge.py scan` sem lacuna aberta, achado no `forge.toml`, teste pesado, workflow de teste
  nem tela antiga fora de `legado/`.
- Os testes unitários de cada repositório passam.

## Decisões tomadas pelos agentes
{preenchido no fechamento}

## Prontidão
**Resultado:** PASS · **Aprovada em:** {data} (plano do purge)
