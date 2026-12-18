# Paradas (detalhe)

O forge para **pouco**. Tema jurídico, LGPD, segurança em desenvolvimento, custo hipotético, falta de documento, mudança de
contrato ou de ADR e testes falhando **não** são parada: o agente decide e segue (`references/decisao-autonoma.md`).

Parada **não encerra a sprint por padrão** (`[run] stop_mode = "parcial"`): bloqueia a task e o que depende dela, e o run segue
com o resto. As perguntas se juntam e vão ao usuário **de uma vez**, quando nada mais pode rodar.

**Parada de task** (`log.py evento --evento parada --status bloqueado --motivo "…"`, com o motivo, as opções e a sua
recomendação no detalhe, e **segue**):
- **pergunta de produto**: a decisão muda o formato do produto (escopo do UC, fluxo do usuário, o que a tela faz, quem pode o quê);
- a ação geraria **cobrança real** (nuvem, API paga, domínio, certificado);
- a revisão deu **GRAVE** (perda ou corrupção de dados reais, ou decisão que inviabiliza as próximas tasks);

**Parada geral** (encerra na hora):
- segredo real no índice ou dado real de pessoa no repositório (o usuário precisa revogar ou limpar);
- mudança não commitada do usuário nos arquivos que você tocaria;
- o ambiente **negou duas vezes o trabalho da mesma task** (o `task.py` conta), o usuário interrompeu, ou a máquina pede pausa.

**Testes falhando não param**: só há testes unitários, rodados uma vez no fim da sprint; cada falha vira task de correção,
o agente corrige e roda de novo só o que falhou.

**Comando negado pelo ambiente**: não burle a permissão. Se a entrega saiu inteira por um caminho permitido, é só nota
(`negado_contornado`) e não conta. Se impediu parte da task, `negado` com a mensagem literal: o `task.py` devolve a task a
`pendente`, o run segue com as independentes e ela é tentada mais uma vez; negada de novo, parada geral. Evite a causa comum: um comando por chamada, sem `cd` nem
`&&`/`;` encadeados, sem prefixo `env VAR=`, `git -C <repo>`, testes pelo `suite.py` quando há `[tests]`, arquivos temporários
com a ferramenta de escrita numa pasta ignorada pelo git.

**Depois de cada parada de task**, `python3 .claude/skills/forge-run/scripts/next_tasks.py --sprint Snn` diz o que ainda roda.

**Quando nada mais roda**: `log.py passagem --sprint Snn`, apresente **todas as paradas juntas** (AskUserQuestion, até 4
perguntas por vez, a recomendada primeiro) e encerre; no loop, ele avisa o usuário e retoma quando houver resposta
(`/forge-run Snn --retomar --decisao "…"`).

## Mudança de contrato

Não é parada. Quando a implementação correta pede mudar o contrato fechado: grave o adendo em `contrato.md` (seção
`## Adendos` no fim do arquivo, com data, task, motivo e a forma nova; o hook aceita só acréscimo, nunca mudança no que já
estava escrito), registre o evento `desvio`, ajuste os consumidores na mesma sprint (task de correção na
trilha afetada) e siga. Só vira pergunta ao usuário se a mudança altera o formato do produto. Código que não cumpre o contrato
é bug (correção), não mudança.
