---
name: forge-status
description: 'Mostra e atualiza a fase do projeto forge calculada por script a partir dos arquivos (PRD aprovado, ADRs obrigatórias aceitas, épicos prontos, sprint aprovada/em execução, repositórios irmãos), com as pendências e o próximo comando. É a única fonte da regra de fase: as outras skills a chamam em vez de editar o STATUS.md à mão. Use quando o usuário disser "forge status", "em que fase estamos", "o que falta", "qual o próximo passo" ou "atualizar o STATUS".'
---

# Forge — Status do projeto

Comunique-se em pt-BR. O `STATUS.md` **não é escrito pelo modelo**: é calculado pelo script desta skill, para que a regra de fase
seja a mesma em todas as skills e verificável.

## Como usar

1. Rode `python3 {skill-root}/scripts/forge_status.py --project-root .` (mostra) ou com `--write` (grava o `STATUS.md`). `--json` devolve o estado para máquina.
2. Resuma ao usuário: fase atual, pendências em ordem e o comando seguinte. Não invente pendência que o script não listou; se achar que falta algo, diga que é observação sua.
3. Se o script não puder rodar (sem Python), calcule à mão seguindo a tabela abaixo e avise que o resultado não é verificado.

## Regra de fase (o que o script implementa)

| Fase | Cumprida quando |
|---|---|
| BOOTSTRAP | `forge.toml` não é mais o modelo (`project.name ≠ meu-projeto`) |
| DISCOVERY | existem `docs/produto/brief.md` e `prd.md`, e o PRD está `aprovado` |
| ADR | cada decisão de `[gates] required_adrs` (padrão: stack, repositórios, contrato, testes, qualidade) tem uma ADR `Aceito` |
| EPICS | há épicos, todos `pronto para sprint` (ou além) e a cobertura não está em FAIL |
| SPRINT | existe sprint `aprovada` ou `em execução` |
| RUN | todas as sprints `fechada` e todos os épicos `entregue` |

A **fase atual** é a primeira não cumprida; com tudo cumprido, `CONCLUÍDO`. Repositórios de código ausentes aparecem como pendência
do RUN. `--gate FASE` sai com 0 só se as fases anteriores a FASE estão cumpridas, e é o que `forge-epics` e `forge-sprint` usam.

## Quem muda o quê

O script só **lê** os campos `**Status:**` dos arquivos. Quem os altera é a skill dona: `forge-discovery` (PRD → `aprovado`, só com OK do usuário), `forge-adr` (ADR), `forge-epics` (épico), `forge-sprint` e `forge-run` (sprint). Depois de mudar qualquer um, a skill roda `forge_status.py --write`.

## Configuração

`forge.toml › [gates] required_adrs = ["stack", "repositor", "contrato", "teste", "qualidade"]` — trechos que devem aparecer no nome/título de uma ADR aceita. Ajuste por projeto (ex.: remova `contrato` se não houver API).

## O que esta skill não faz

Não aprova PRD, ADR, épico nem sprint; não muda campos de status; não decide por você se uma pendência pode ser ignorada (isso é do usuário, e deve ficar registrado em `## Notas` do `STATUS.md`).
