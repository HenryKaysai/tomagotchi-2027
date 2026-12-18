# Modos `lote`, `correcoes`, `grupo` e `sprint`

## Modo `lote`

Roda no fim de cada trilha de código, quando o `forge-run` anotou tasks com `completa no lote`. É **uma** revisão completa (party mode `subagent` com os papéis relevantes, mais `forge-critique`) no lugar de uma por task:
1. **Material**: o diff acumulado da trilha (a `base` da primeira task da trilha no diário → HEAD), com foco nos arquivos das tasks marcadas; os relatórios leves delas; UCs, contrato, ADRs e o `CLAUDE.md` do repositório. Os achados já corrigidos `na task` não voltam, a não ser que a correção esteja errada.
2. **Critérios** iguais aos do modo `task`, mais o que só aparece no conjunto: o mesmo erro repetido em várias tasks, contrato implementado de formas diferentes, regra de segurança ou de dados pessoais aplicada num lugar e esquecida em outro.
3. **Relatório** `sprints/Snn/revisoes/Snn-XX-lote.md` (`XX` = código da trilha, ex.: `S23-BE-lote.md`), nível `completa`, com a lista das tasks cobertas. Severidade, destino e veredito como no modo `task`: as tasks de correção entram no fim da trilha, antes da suíte completa; **GRAVE é parada** (de task ou geral, pelo tipo).

## Modo `correcoes`

Roda quando o `forge-run` executa as tasks de correção da trilha num subagente só (`[run] batch_fixes = true`). É **uma** revisão para todas elas:
1. **Material**: o diff de cada commit `fix(<ID>)` do lote (a `base` da primeira task do lote no diário → HEAD), os achados de origem (relatórios citados no campo `Origem`) e o DONE WHEN de cada task.
2. **Nível**: rode o precheck sobre o diff do lote; o piso é **leve** quando algum achado de origem é de segurança, dados pessoais ou contrato (nunca automática nesse caso).
3. **Critério principal**: cada achado de origem foi resolvido sem quebrar o resto. **A cadeia termina aqui**: só GRAVE, ou MÉDIA de contrato, segurança ou dados pessoais, cria nova task de correção; o resto vai para o backlog (`backlog.py add`).
4. **Relatório** `sprints/Snn/revisoes/Snn-XX-correcoes.md`, com a lista das tasks cobertas. O veredito vale para todas.

## Modo `grupo`

Com `[review] mode = "trilha"` (padrão) é **a** revisão da trilha: todas as tasks da trilha, uma vez, quando a trilha acaba. Com `mode = "task"`, junta tasks seguidas cujo precheck deu automática ou leve (`[review] group_light`). É **uma** revisão no lugar de uma por task:
1. **Material**: para cada task, os commits que citam o ID (`git log --grep=<ID> -p`, a partir da `base` da task no diário) e o pacote `_bmad-output/forge/Snn/pack-<ID>.md` (DONE WHEN, UCs, contrato). Não misture o diff de uma task com o de outra.
2. **Nível**: leve, com os mesmos papéis e critérios do modo `task`, aplicados a cada task; a task cujo precheck dá `completa` (contrato, segurança, ADR) recebe a passada completa dentro desta mesma revisão, sem revisão separada.
3. **Achados** com a task a que pertencem (campo `task` no JSON); o que aparece no conjunto (mesmo erro repetido) vai em cada task afetada. GRAVE: `grave_tasks` lista só as que precisam parar.
4. **Relatório** `sprints/Snn/revisoes/<ID1>-grupo.md`, com a lista das tasks cobertas e uma seção por task (DONE WHEN conferido e achados). Veredito geral = o pior das tasks.

## Modo `sprint`

Roda no fechamento. Leia todos os relatórios de `sprints/Snn/revisoes/` e o diário de execução, confira: cobertura dos UCs do escopo (cada UC com backend e frontend entregues e testes escritos), contrato implementado versus fechado (desvios), correções pendentes, ADRs `Proposto` esperando triagem, backlog acumulado. Grave `sprints/Snn/revisoes/sprint.md` (modelo `assets/revisao.md`, nível `sprint`) com a recomendação para a próxima sprint. FAIL de cobertura ou desvio de contrato não registrado é **MÉDIA** com task de correção; não para a sprint.

Todos rodam num subagente do `forge-run`, que recebe só o veredito, os achados MÉDIA/GRAVE com destino e, se GRAVE, a pergunta da seção *Parada*.
