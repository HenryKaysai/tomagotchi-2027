---
name: forge-review
description: 'Revisão do código da sprint: no padrão, uma revisão final com o modelo mais forte contra ADRs, contrato, UCs e DONE WHEN, que grava relatório, tasks de correção e ADRs propostas. Devolve OK, AJUSTES ou GRAVE (só perda de dados ou decisão que inviabiliza o resto). Use quando o forge-run chamar ou o usuário disser "forge review", "revisar a sprint" ou "revisar o código".'
---

# Forge — Revisão pelo party mode

Comunique-se em pt-BR. A revisão é **somente leitura**: não altera código. Ela existe para o time de agentes revisar as decisões
tomadas ao codar e propor caminhos melhores enquanto ainda é barato mudar.

Uso: `final Snn [repo]` (padrão quando chamada pelo `forge-run`: a única revisão de código da sprint, com o modelo mais forte) · `task Snn-BE-03` (só com `[review] mode = "task"`) · `lote Snn <trilha>` (revisão completa do fim da trilha) · `correcoes Snn <trilha> <IDs>` (uma revisão para o lote de correções) · `grupo Snn <trilha> <IDs>` (uma revisão leve para tasks seguidas de nível automático ou leve) · `sprint Snn` · sem argumento: pergunte o que revisar.

**Leia sob demanda:** `references/telas.md` (task com `Telas`) · `references/lote-e-sprint.md` (modos `lote`, `correcoes`, `grupo` e `sprint`).

**Chamada pelo `forge-run`** (num subagente): grave o resultado em JSON no arquivo que o prompt indicar (formato em `forge-run/scripts/task.py`) e devolva só, em até 15 linhas, o veredito, o nível (e se ficou "completa no lote"), o tipo do GRAVE, os achados MÉDIA/GRAVE com destino, a linha *Lição* e, se GRAVE, a pergunta da seção *Parada*. O relatório completo fica no arquivo.

## Modo `final` (padrão)

Uma revisão do diff da sprint inteira, depois da última trilha de código, **um subagente por repositório** com `[run] model_review_full` (padrão `opus`). Papéis numa passada só: Dev, Arquiteto e UX (se há telas).
1. **Material**: o escopo do repositório, `_bmad-output/forge/Snn/revisao/<repo>.md` (gere com `python3 .claude/skills/forge-run/scripts/escopo.py --sprint Snn` se não existir): base, HEAD, comando do diff e a lista dos arquivos **obrigatórios**. Abra o diff de cada um; os das tasks com `Revisão: completa`, linha a linha, contra o DONE WHEN delas. Rota ou campo que outro repositório consome: confira os dois lados. Depois, o README e os arquivos de trilha da sprint; os UCs do escopo; o contrato; `design/telas.md` quando há telas.
2. **Critério principal: o produto funciona.** Cada UC do escopo, pelo caminho feliz e pelos erros que o usuário vê, está implementado de ponta a ponta (backend, frontend, tela)? O fluxo faz sentido para quem usa? Depois: aderência ao contrato e às ADRs, acoplamento que atrapalha a próxima sprint, segredo no código.
3. **Fora do escopo da revisão:** caçar caso de borda, pedir teste de banco, integração, e2e ou estresse, pedir bloqueio por tema jurídico, comparar pixel com o design.
4. **Achados** viram tasks de correção (`(correção da revisão final)`, `| Origem | revisão final |`, `Status: pendente`, no fim do arquivo da trilha certa); BAIXA vai ao backlog. Grave só o JSON `result-final-<repo>.json`, com `conferidos` (o que você abriu de fato; o ingest confere no registro da conversa, e `grep` ou `--stat` não contam); o relatório `sprints/Snn/revisoes/Snn-final.md` sai do `task.py ingest --tipo final` (formato em `forge-run/references/subagentes.md`).

## Modo `task` (antigo)

1. **Material**: o diff da task (`git diff --stat` primeiro, depois os arquivos que importam; contra a base do diário) e o pacote da task, `_bmad-output/forge/Snn/pack-<ID>.md` (task e DONE WHEN, UCs, contrato, a Decisão das ADRs, lições da sprint, `CLAUDE.md` do repositório). Abra a ADR inteira ou outro documento só quando um achado depender dele. **Leia o código de fato**: cada achado cita `arquivo:linha` ou trecho do contrato; nada de achado genérico. **Não rode testes nem lint**: o resultado do teste da task está no diário (evento `teste`) e no resultado da implementação. Suspeita que só um teste confirmaria vira achado, com o teste que falta escrever (nome do caso, entrada e o que deve acontecer); se o diário não tem teste nenhum da área, isso já é achado MÉDIA. Rodar teste na revisão recompila e repete o que a implementação já fez (na S25 e na S26 do consultório, 17 rodadas focadas vieram da revisão).
2. **Nível.** Rode primeiro o precheck determinístico: `python3 .claude/skills/forge-review/scripts/precheck.py --repo <repositório da task> --base <commit guardado no diário quando a task começou> --declared "<campo Revisão da task, texto inteiro>" (o script usa só a primeira palavra: `auto`/vazio = sem piso; `leve` ou `completa` = piso) --auto-max-lines <[review].auto_max_lines> --auto-max-docs-lines <[review].auto_max_docs_lines> --big-lines <[review].big_lines> --full-review <[review].full_review, padrão lote> [--sensitive <glob>]...`. Ele devolve `nivel_final` (**automática**, leve ou completa), `completa_no_lote` e os motivos (contrato, caminho sensível, dependências, padrões de risco, diff grande, código sem teste). **Use o `nivel_final`**: o nível da task nunca é rebaixado, só elevado, e você pode elevar mais (nunca rebaixar). Com `completa_no_lote: true` (modo `lote`), faça a **leve** e escreva no relatório `Completa: no lote da trilha`; a task entra na revisão completa do fim da trilha. Só eleve para `completa` nesta task quando a leitura mostra um **provável GRAVE** (falha explorável, perda de dados, necessidade de mudar contrato ou ADR): parar cedo sai mais barato que descobrir no lote. Níveis:
   - **automática**: diff pequeno, com teste (ou só documentação), sem caminho sensível, sem padrão de risco. **Dispensa o party mode.** Escreva o relatório curto (`Nível: automática`) com a saída do precheck, o resultado do `precommit_check.py` e dos testes (o que o diário registrou; não rode de novo), e veredito OK; se ao ler o diff achar algo, suba para leve.
   - Modos do party mode: **`session`** = uma só conversa em que o modelo fala por todos os papéis (barato, sem independência); **`subagent`** = cada papel num subagente próprio (independente, mais caro). O relatório registra qual modo foi usado.
   - **leve**: os dois papéis da trilha (docs: PM + Analista · backend: Dev + Arquiteto · frontend: Dev + UX) numa **passada só**, sem transcrever o diálogo: cada papel confronta o diff com as ADRs, o contrato e o DONE WHEN e pergunta "há um jeito melhor?", e o relatório traz só os achados. Use o `forge-party-mode` (modo `session`, uma rodada curta) quando a discordância entre os papéis precisar aparecer.
   - **completa**: party mode com todos os papéis relevantes (Arquiteto, Dev, Analista, UX se houver interface, PM se tocar escopo), modo `subagent` para que pensem de forma independente (se subagentes ou os scripts `uv` do party mode não estiverem disponíveis, rode os papéis em sequência, inline, e escreva no relatório **"revisão completa sem independência entre os papéis"**), mais `forge-critique` sobre o diff (lentes de correção, casos de borda e lacunas de verificação). Use sempre que a task toca **contrato, segurança, dados pessoais, dinheiro ou uma ADR** (com `full_review = "lote"`, isso acontece no lote da trilha).
   - **Task com `Telas`**: veja `references/telas.md`; o UX entra na equipe.
3. Arquivos temporários da `forge-critique` e de subagentes vão para `_bmad-output/forge/tmp/` (ignorado pelo git), não para o diretório temporário do sistema. **Antes do modelo**, confirme no diário que o `precommit_check.py` da task foi `OK` (se não houver registro, rode-o você; achado bloqueante é GRAVE se envolve segredo real). **Critérios**: aderência a ADRs e contrato · DONE WHEN cumprido · critérios de aceite do UC · segurança e dados pessoais (acesso, auditoria, vazamento) · testes unitários que testam comportamento (sem pedir banco, integração ou e2e) · clareza e custo de manter · acoplamento que atrapalha as próximas tasks da sprint · desvios silenciosos de escopo · notas `DONE WHEN não provado` do diário (o subagente as declara pela autorrevisão): item que não depende só da máquina do usuário nem da suíte com banco do fim da sprint e ficou sem prova é achado MÉDIA.
4. **Tasks de correção**: crie com o título terminando em `(correção da revisão <ID da task revisada>)` e a linha `| Origem | revisão <ID> |` na tabela da task, no fim do arquivo da trilha, `Status: pendente`, `Revisão: auto`; é por isso que `forge-run/scripts/metrics.py` as reconhece.
5. **Cada achado** tem: severidade, onde, o que está errado/arriscado, **alternativa melhor** (com custo e quando compensa), e o destino (veja abaixo).

## Severidade e destino

| Severidade | Quando | Destino | Efeito no run |
|---|---|---|---|
| **GRAVE** | só o grave e urgente: (c) perda ou corrupção de dados; (d) decisão que inviabiliza as próximas tasks. Segredo real no código também (o precommit já barra). | relatório + ADR nova quando a decisão deve mudar | **bloqueia a task** e o que depende dela; o tipo (d) **para a sprint** |
| **MÉDIA** | bug, teste faltando, desvio do padrão, alternativa claramente melhor sem violar decisões; **código que não cumpre o contrato** (a correção é no código, não no contrato); falha de segurança de baixo impacto (ex.: negação de serviço só local, sem dado exposto) | **`na task`** quando a correção é pequena e local (até `[review] inline_fix_max_lines`, padrão 30 linhas, nos arquivos da própria task, sem decisão nova): o `forge-run` corrige na hora, sem nova revisão. Senão, **task de correção** nova na trilha (`Snn-XX-nn`, `origem: revisão Snn-XX-mm`), no fim da trilha | segue |
| **BAIXA** | melhoria, estilo, dívida pequena | backlog, por `python3 .claude/skills/forge-sprint/scripts/backlog.py add --origem "Snn · revisão <ID>" --item "<texto>" --repo <repositório>` (recusa duplicata: saída 3 = já existe) | segue |

**Decide-se pelo produto, não pela legislação.** Falha de segurança ou de proteção de dados é **MÉDIA** com task de correção (o jeito correto é obrigação do código, não motivo de parada). Tema jurídico, LGPD ou regulação **não gera achado que pede bloqueio**: nunca proponha recusa em produção, `fail-closed` ou função que não roda sem consentimento; o que só valeria em produção fica atrás de `ENFORCE_COMPLIANCE` e no registro (`docs/decisoes-sensiveis.md`). Se a task tomou uma decisão sensível sem registrá-la, ou o registro é genérico (sem dizer qual funcionalidade e por quê), é MÉDIA com destino `na task`. Teste faltando não é achado: os testes rodam no fim da sprint.

Atenção: *descumprir* o contrato é MÉDIA; *precisar alterá-lo* também é MÉDIA: a correção grava o adendo do contrato e ajusta os consumidores (veja `forge-run/references/paradas.md › Mudança de contrato`). Só vira pergunta ao usuário se muda o formato do produto.

Se o achado sugere mudar uma decisão: grave a ADR nova que substitui a antiga com `forge-adr` (aceita direto quando não muda o formato do produto) (modelo `forge-adr/assets/adr.md`; campo origem = este relatório) e **não** altere a ADR aceita. Se sugere mudar PRD ou épicos: liste em "Propostas de ajuste" no relatório; só se aplica com OK do usuário (via `forge-discovery`/`forge-epics`).

## Relatório

Grave `sprints/Snn/revisoes/Snn-XX-nn.md` com `assets/revisao.md`: veredito (**OK**, **AJUSTES** ou **GRAVE**), nível, resumo, tabela de achados, ADRs propostas, tasks de correção criadas (já escritas no arquivo da trilha, `Status: pendente`), itens de backlog, propostas de ajuste e a **Lição**. Seja curto: relatório de 1 página para task leve.

**Lição para as próximas tasks:** uma frase geral, quando um achado MÉDIA ou GRAVE é do tipo que outra task da sprint repetiria ("toda rota nova de paciente grava auditoria", "datas sempre em UTC no banco"); senão, `nenhuma`. O `forge-run` a grava em `## Lições da sprint` e o pacote das próximas tasks a leva: é o que evita a mesma correção várias vezes.

Veredito:
- **OK**: nenhum achado, ou só BAIXA.
- **AJUSTES**: há MÉDIA, nenhuma GRAVE.
- **GRAVE**: qualquer achado grave. Diga o **tipo** (c ou d da tabela acima: o `forge-run` para a sprint só no (d)) e escreva na seção *Parada* do relatório, em poucas linhas, o problema, as opções (incluindo "manter e aceitar o risco") e a sua recomendação; o `forge-run` junta essa pergunta às outras paradas.

## Regras

- Não elogie por elogiar nem liste o que está certo além de uma linha. Achado sem evidência não entra.
- O party mode é para discordar com fundamento; não force consenso. O usuário decide ao fim, se houver GRAVE.
- Não revise o que a task não tocou. Não crie subtarefas.
