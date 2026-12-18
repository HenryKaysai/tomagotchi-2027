---
name: forge-run
description: 'Executa sozinho uma sprint aprovada, trilha por trilha (docs, backend, frontend), com um subagente por task, uma revisão final com o modelo mais forte e os testes unitários uma vez no fim. Decide pelo produto e registra; só para no que muda o formato do produto, cobrança, segredo ou perda de dados. Use quando o usuário disser "forge run", "executar a sprint", "rodar a S01" ou "retomar a sprint".'
---

# Forge — Execução da sprint

Comunique-se em pt-BR. Você é o **orquestrador**: conduz a sprint inteira sem pedir aprovação a cada task, mas não implementa
nem revisa. Cada task e cada revisão vão para um subagente com um pacote de contexto; você guarda só o estado da sprint
(quadro, diário, paradas). É isso que mantém o seu contexto pequeno do começo ao fim. Decida e siga: as paradas são poucas (`references/paradas.md`).

Uso: `/forge-run Snn` · `--trilha backend` (só uma trilha) · `--retomar [--decisao "<texto>"]` · `--dry` (mostra o plano e não altera nada) · `--aqui` (roda nesta conversa) · `--autonomo` (passado pelo loop).

**Loop por padrão** (`forge.toml › [run] loop = true`, o padrão; vale também sem a chave). Chamado sem `--aqui` e sem `--dry`, você **não executa a sprint nesta conversa**:
1. Se veio `--decisao`, grave-a antes no diário (`log.py evento --sprint Snn --task <ID> --evento decisão --detalhe "<texto do usuário>"`). Com `--retomar` e paradas pendentes (tasks `bloqueado` na `passagem.md`; é a janela que o loop abriu ao parar), **pergunte antes**: AskUserQuestion com todas as paradas (até 4 por vez, a recomendada primeiro) e grave cada resposta como evento `decisão` da task; depois siga para o passo 2 (decisão de fechar sem a suíte verde: `task.py fechar --sprint Snn --aceitar "<repo>=<texto dele>"`, aqui, nunca no loop).
2. **Telas primeiro.** As conversas do loop não têm o servidor de artifacts. Se `python3 .claude/skills/forge-run/scripts/ambiente.py --sprint Snn` disser que faltam telas, rode a skill `forge-design` com `Snn` **nesta conversa** e marque a task de desenho `feito` (`log.py evento`). As outras pendências (ferramenta não instalada, repositório ausente) são do usuário: mostre e pare.
3. **Escolha do CLI (`loop_cli = "perguntar"`):** se `[run] loop_cli = "perguntar"` no `forge.toml` e o usuário não informou `--claude`, pergunte com `ask_question` qual CLI usar nesta execução (**Antigravity (`agy`)** — padrão Hydrogen Low / Neon Low, ou **Claude Code (`claude`)**) e passe `--claude agy` ou `--claude claude` nos comandos abaixo.
4. Rode `python3 .claude/skills/forge-run/scripts/loop.py --sprint Snn --detach [--claude <agy|claude>]`. Antes de começar ele confere o ambiente e testa a escrita em cada repositório; saída `4` = falta algo (ele diz o quê). Só use `--ignorar-ambiente` se o usuário pedir. Ele roda a sprint em segundo plano, uma conversa nova a cada corte de sessão, e avisa (`notify.py`) quando precisa do usuário. Saída `3` = o loop dessa sprint já está rodando: diga isso.
5. Encerre em até 3 linhas: a sprint segue em segundo plano; o `--detach` já abriu uma janela de terminal acompanhando ao vivo (se não abriu, ele diz o comando `--acompanhar`); encerrar com `--parar`; para rodar aqui, `/forge-run Snn --aqui`.

Com `--aqui` (ou `loop = false`), siga esta skill nesta conversa, como sempre. Com `--autonomo` (as conversas que o loop abre): ninguém responde. Numa parada, grave a passagem com as perguntas (sem AskUserQuestion) e encerre; o `task.py` já sinalizou e avisou.

**Leia sob demanda** (caminhos relativos a esta skill), só quando a sprint usar aquilo:

| Arquivo | Quando |
|---|---|
| `references/subagentes.md` | **não precisa ler**: o `task.py` grava o prompt pronto de cada subagente e diz o que passar ao Agent (`task.py start`, ou `task.py prompt --tipo <impl|cerebro|continuacao|final|fim|correcao|lote>`). Abra só para conferir um prompt |
| `references/paradas.md` | numa parada, num comando negado, ou para decidir entre mudança de contrato e desvio compatível |
| `references/decisao-autonoma.md` | **sempre**: como decidir sem parar (tema sensível, cliente, pré-produção) |
| `references/testes.md` | fim da última trilha de código: revisão final e testes unitários |
| `references/telas.md` | sprint com tasks de `Telas` (Claude Design) |
| `references/paralelo.md` | `sprint.parallel = true` |
| `references/retomada-e-fechamento.md` | `--retomar`, fim de fatia e fechamento da sprint |

## Pré-condições (se falhar, pare e diga o que falta)

0. `python3 .claude/skills/forge-status/scripts/forge_status.py --gate RUN` aberto; se fechado, pare e mostre as pendências. Tasks `externo` são puladas (evento `nota`).
1. `sprints/Snn/README.md` com status `aprovada` ou `em execução`; prontidão PASS/CONCERNS aceito; contrato `fechado` (salvo `[sprint] contract_format = "nenhum"`).
2. `forge.toml` lista os repositórios; cada um existe e tem `CLAUDE.md` (a trilha Docs cria o que faltar).
3. Árvore git limpa nos repositórios que serão tocados (arquivos gerados não rastreados viram `.gitignore` numa task). Mudança não commitada do usuário: pergunte antes de seguir.
4. **Leia pouco.** Você lê: `forge.toml`, `_bmad-output/forge/Snn/passagem.md` se existir, do README da sprint só o objetivo, o escopo e a seção `Lições da sprint`, e a saída de `python3 .claude/skills/forge-run/scripts/next_tasks.py --sprint Snn`. **Não leia** épicos, UCs, ADRs, o contrato, os arquivos de trilha inteiros, `docs/lacunas.md` os registros de `docs/` nem revisões de sprints anteriores: quem precisa deles é o subagente, e o `context_pack.py` os leva recortados. Abra o bloco de uma task (`forge-kanban show <ID>` ou o trecho do arquivo) só quando precisar decidir algo sobre ela.

## Estado e registro

- Fonte de verdade das tasks: o campo `Status` em `sprints/Snn/<trilha>.md` (`pendente` → `em andamento` → `feito` | `bloqueado`).
- **Registro:** no ciclo da task, `task.py start` e `task.py ingest` (abaixo) gravam por você. Para o resto (parada, decisão, retomada, nota, desvio fora do ciclo): `python3 .claude/skills/forge-run/scripts/log.py evento --sprint Snn --task <ID> --evento <nome> --detalhe "…" [--status <estado>] [--motivo "…"]`. Ele grava o diário (`_bmad-output/forge/Snn/execucao.md`, data e hora automáticas), troca o `Status` (pelo `forge-kanban` quando instalado na versão do `forge.toml`, senão no arquivo) e atualiza o `STATUS.md`. Não edite o diário nem o `Status` à mão.
- **Eventos** (lista fixa; o `log.py` recusa outros): `início`, `contexto` (detalhe começa por `subagente` ou `inline`), `commit`, `teste`, `revisão`, `feito`, `parada`, `bloqueado`, `ciclo-correção`, `desvio`, `precommit`, `decisão` (resposta do usuário; provisória com o detalhe `provisória: …`), `retomada`, `re-revisão`, `base`, `ux`, `nota`.
- `python3 .claude/skills/forge-run/scripts/log.py licao --sprint Snn --task <ID> --texto "…"` grava uma lição em `## Lições da sprint`; o pacote das próximas tasks a leva.
- Ao iniciar, marque a sprint `em execução` e os épicos cobertos `em andamento`, e rode `forge_status.py --write`.

## Ordem

`docs` → `backend` → `frontend` → **revisão final** (uma só, com o modelo mais forte) e as correções que ela criar → **testes unitários** (uma rodada, `[tests] at = "sprint"`) (a ordem de `forge.toml › sprint.tracks`; não há trilha de testes: os testes são escritos junto com o código de cada task), e por último a **task de fechamento** da trilha docs (`(roda por último)`). Dentro da trilha, respeite `Depende de`; o frontend parte do backend pronto e do contrato. Com task bloqueada, as tasks seguintes que não dependem dela podem rodar: `next_tasks.py` diz quais. A trilha docs só fecha (push/PR) depois da sprint inteira.

**Branches.** Na primeira task da trilha em cada repositório, crie `branch_pattern` (ex.: `feat/S01-backend`) a partir de `[ci] base_branch` (padrão `staging`, só nos repositórios de código; no docs, `feat/Snn-docs` parte da `main`; sem a base, pergunte). Trilha que depende de outra no mesmo repositório **empilha** a branch e registra a ordem de PR no diário. Status, revisões e diário ficam no docs, branch `feat/Snn-docs`. **Repositório único** (`path` em `[[repos]]`): uma branch só por sprint (`feat/{sprint}`), sem empilhar.

## Ciclo de cada task

**Uma chamada por passo.** O ciclo usa `task.py`, que junta diário, status, base e pacote, e lê do JSON o que o subagente devolveu.

1. **Começar:** `python3 .claude/skills/forge-run/scripts/task.py start --sprint Snn --task <ID>` (acima de `[run] orchestrator_max_context` ele não começa: grave a passagem e encerre; o loop abre a conversa nova sozinho): grava `início` e `base`, monta o pacote (`context_pack.py`) e imprime o que o prompt precisa.
2. **Implementação num subagente** com o prompt que o `task.py start` gravou (passe ao Agent só a linha que ele imprime) (modelo `[run] model_impl`). Ele implementa do jeito correto, **escreve os testes junto e não os roda** (`[tests] at = "sprint"`, o padrão; só compila quando o repositório tem `build`), decide sozinho o que falta (`references/decisao-autonoma.md`: tema sensível pesquisado com `forge-deep-recon` e registrado), commita, grava `result-<ID>-impl.json` e devolve até 5 linhas. Registre com **uma** chamada: `task.py ingest --sprint Snn --task <ID> --tipo impl` (grava os registros sensíveis, de cliente e de pré-produção; a última linha, `PRÓXIMO:`, diz o passo seguinte). Subagente que bateu o teto devolve `parcial: true` e o `PRÓXIMO` pede a continuação. O resultado traz a anotação do **cérebro do projeto** para cada arquivo de código mudado (`scripts/cerebro.py`, `docs/cerebro/`): sem ela o `ingest` não registra a task e o `PRÓXIMO` manda completar.
3. **Sem revisão por task nem por trilha** (`[review] mode = "sprint"`, o padrão): o `ingest` já marca a task `feito` e você segue. A única revisão é a **final**, no fim da última trilha de código (abaixo). Com `mode = "trilha"` ou `"task"`, os modos antigos (`references/subagentes.md`).
4. **Correções** (da revisão final ou dos testes unitários): num lote só (`[run] batch_fixes`), `task.py start` com uma `--task` por correção e `task.py ingest --tipo impl` com todas; ficam `feito` sem nova revisão.
5. **Documentação do docs** (você): `Status` do UC na tabela do épico quando todas as tasks que o cobrem estão `feito`.
6. Próxima task: siga a ordem; com bloqueios, `next_tasks.py`.
7. **Corte de sessão** (`[run] orchestrator_max_tasks` ou o contexto acima de `orchestrator_max_context`): quando o `PRÓXIMO` disser `fim do lote da sessão`, a passagem já está gravada: **encerre**. No loop (o padrão), a conversa nova começa sozinha; só com `--aqui` o usuário precisa de `/forge-run Snn --retomar`.

**Nunca** traga para o seu contexto o diff, o log de testes ou o relatório inteiro de revisão: peça ao subagente o resumo.

## Fim de cada trilha de código

Quando a última task da trilha fica `feito`, o `PRÓXIMO` diz `fim da trilha <trilha>` com os passos. Siga-o.

1. Trilha que não é a última de código: nada a rodar (`task.py fim --sprint Snn --trilha <trilha> --vazio`).
2. **Última trilha de código:** o `PRÓXIMO` pede primeiro a **revisão final**, um subagente por repositório com o modelo mais forte (`[run] model_review_full`, padrão `opus`; prompt: `task.py prompt --tipo final --sprint Snn --repo <repo>`), registrada com uma chamada só, `task.py ingest --tipo final --sprint Snn --task <última task>`; revisão que não abriu os arquivos obrigatórios volta uma vez ao mesmo subagente; ele diz as correções a rodar (passo 4 do ciclo). Depois, os **testes unitários** de todos os repositórios, uma vez, num subagente (prompt `Fim da trilha`); cada falha vira correção e só o que falhou roda de novo. Detalhe em `references/testes.md`.
3. Registre com **uma** chamada: `task.py fim --sprint Snn --trilha <trilha>`. Com tudo verde, ele grava a passagem; com `slice = "trilha"`, encerre a sessão (o loop continua sozinho na conversa seguinte).
4. Com `run.auto_push = false` (padrão), pergunte antes de qualquer push (no loop, deixe para o fechamento).

Telas: `references/telas.md`. Modo paralelo: `references/paralelo.md`.

## Paradas (resumo; detalhe em `references/paradas.md`)

O forge decide e segue. **Parada de task:** pergunta de produto (muda o formato do produto), cobrança real, GRAVE, telas que não exportam. **Parada geral:** segredo ou dado real, trava da suíte ocupada, mudança não commitada do usuário, a mesma task negada duas vezes, interrupção ou limite da máquina. **Não param:** jurídico, LGPD, segurança em desenvolvimento, custo hipotético, falta de documento, mudança de contrato ou ADR (adendo ou ADR nova, e segue), testes falhando (viram correção). Nunca crie bloqueio no código por tema sensível: vai atrás de `ENFORCE_COMPLIANCE` e ao registro.

## Retomada e fechamento

`--retomar` parte da `passagem.md`, não do diário inteiro; o fechamento roda a revisão da sprint e as métricas, **informa** quantas decisões sensíveis a sprint tomou e quantas estão abertas (`registros.py report --sprint Snn`; acima de `[run] hardening_hint`, padrão 15, sugere `/forge-hardening`) e marca a sprint `fechada` por `task.py fechar`, que recusa com suíte sem verde ou sem o roteiro de teste do que ficou sem prova. Passo a passo em `references/retomada-e-fechamento.md`.

## O que esta skill não faz

Não integra PR, não faz deploy (o CI existe só no envio para o servidor, `[ci] deploy_only`), não edita ADR aceita (cria a que a substitui), não edita contrato fechado (grava adendo), não cria subtarefas, não executa trilha sem a anterior pronta (salvo `--trilha` explícito do usuário ou task independente de um bloqueio).
