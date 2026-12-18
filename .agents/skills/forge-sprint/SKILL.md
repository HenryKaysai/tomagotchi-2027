---
name: forge-sprint
description: 'Planeja uma sprint de um ou mais épicos inteiros: escopo com o usuário, contrato entre backend e frontend e sprints/Snn/ com README e um arquivo por trilha (docs, backend, frontend), com tasks grandes. Também ajusta uma sprint e confere a prontidão. Use quando o usuário disser "forge sprint", "planejar a sprint", "próxima sprint" ou quando o STATUS.md indicar a fase SPRINT.'
---

# Forge — Planejamento de sprint

Comunique-se em pt-BR. A sprint é a **unidade de contexto** dos agentes de desenvolvimento: ela existe para que o backend, o
frontend sejam construídos olhando o épico inteiro, e não uma feature isolada. Aqui só se planeja; a execução é do `forge-run`.

## Antes de começar

1. Leia `forge.toml` (trilhas, repositórios, `branch_pattern`, `contract_format`), `CLAUDE.md`, `STATUS.md`, `epics/README.md`, os épicos candidatos, `decisions/README.md` e as ADRs aceitas, os registros de `docs/` (`decisoes-sensiveis.md`, `perguntas-ao-cliente.md`, `pendencias-pre-producao.md`) e, se houver, a sprint anterior e os relatórios de revisão pendentes (`sprints/*/revisoes/`).
2. Modo: **criar** (próxima sprint, número `Snn` livre: o maior entre as pastas `sprints/Snn/` **e** os arquivos legados `sprints/Snn*.md`, mais um; o `forge-status` mostra), **ajustar** (sprint `planejada`; nunca reescreva uma `em execução` ou `fechada`: crie task de correção na seguinte) ou **validar** (só a checagem de prontidão).
3. **Portão:** rode `python3 .claude/skills/forge-status/scripts/forge_status.py --gate SPRINT`. Saída 0 = portão aberto; saída 1 = lista de pendências (PRD, ADRs obrigatórias (`[gates]`), épicos). Resumo do que ele confere: PRD `aprovado`; ADRs `Aceito` de stack, organização dos repositórios, contrato e **estratégia de testes**; épicos do escopo `pronto para sprint`. Se algo falhar, **não aprove a sprint**: no máximo faça um rascunho `planejada` se o usuário pedir explicitamente, registrando no README da sprint o que falta ("rascunho sem: …"). Lacunas abertas do escopo são tratadas na etapa 1b, antes das tasks.

## 0. Triagem do backlog (antes de escolher o escopo)

Rode `python3 .claude/skills/forge-sprint/scripts/backlog.py report`: total, por repositório, duplicatas prováveis e itens mais antigos. Faça com o usuário, item a item: **`promote Bnnn`** (vira semente de task desta sprint ou de uma correção), **`drop Bnnn --motivo ...`** (descartado) ou deixar. `dedupe` funde duplicatas óbvias. Acima de 15 itens, a triagem é obrigatória antes de planejar. Itens que "exigem decisão" (idempotência, limites, contrato) não viram task: viram ADR proposta (`forge-adr`) ou lacuna.

## 1. Escopo

1. **MVP primeiro.** Enquanto o MVP não está entregue, o escopo é o MVP: os épicos e UCs marcados `MVP` no `epics/README.md`. O MVP inteiro cabe em **no máximo 2 sprints**, por mais longas que fiquem: a **1ª** entrega o fluxo principal funcionando de ponta a ponta (o usuário consegue fazer a coisa principal do produto, com telas), a **2ª** completa o MVP. Projeto em andamento: a próxima sprint (ou as duas próximas) **fecha o MVP com o que falta**. Não há teto de tasks (`[sprint] max_tasks = 0`). Proponha o recorte em tabela (sprint, objetivo, UCs, o que fica para depois do MVP) e inclua as tasks de correção herdadas. Depois do MVP, uma sprint por épico ou grupo de UCs do backlog pós-MVP.
2. Uma rodada curta do **party mode** (PM + Arquiteto + Dev; `forge-party-mode`, modo `session`) para desafiar o recorte: algo que não é MVP entrou, algo sem o qual o produto não funciona ficou de fora.
3. O usuário decide. Registre o escopo e o que ficou fora no README da sprint.

## 1b. Decisões da sprint (sem parar ninguém)

Nada no planejamento espera resposta jurídica, de custo ou do cliente. Com o escopo escolhido:
1. **Levante o que falta** para o escopo: para cada UC, confira o que ele pede contra o código e os documentos (regra sem número, rota que não existe, valor sem fonte, erro não descrito).
2. **Decida você**, pelo produto e do jeito correto: o que é técnico entra direto nas tasks; tema jurídico, LGPD ou segurança passa por `forge-deep-recon` e vai a `registros.py add --tipo sensivel`; o que só o cliente responde, adote a opção mais provável e `--tipo cliente`; o que só advogado ou custo aprovado resolve, `--tipo pre-producao`.
3. **Pergunte ao usuário só o que muda o formato do produto** (escopo de UC, fluxo, o que a tela faz), num lote só (AskUserQuestion, até 4 por vez, a recomendada primeiro).
4. Nada disso deixa a prontidão em FAIL.

## 2. Contrato entre backend e frontend

Antes de qualquer task de código, **feche o contrato** da sprint, derivado dos UCs:
- `contract_format = "openapi"`: `sprints/Snn/contrato.openapi.yaml` (rotas, parâmetros, payloads, erros, autenticação). O frontend gera/escreve tipos a partir dele; o backend o implementa e os testes o validam.
- `markdown`: `sprints/Snn/contrato.md` com as mesmas informações.
- `definido-por-adr`: siga a ADR de contrato.
- `nenhum`: não há API entre as trilhas (ex.: jogo num repositório só, com simulação e interface no mesmo código). Não há contrato a fechar; as tasks citam os sistemas e arquivos que mudam, e a prontidão não cobra contrato.
O contrato nasce `rascunho`, passa pelo party mode (Arquiteto + Dev + UX, uma rodada) e vira `fechado` **com o OK do usuário**. Ele descreve o caminho feliz e os erros que o usuário vê; não se caçam casos de borda no planejamento (o agente decide o que aparecer, pelo produto, e grava adendo se precisar). Mudança depois de fechado: adendo, sem parar.

## 3. README da sprint e trilhas

Crie `sprints/Snn/README.md` (`assets/sprint-readme.md`) e um arquivo por trilha de `forge.toml` (`assets/trilha.md`): `docs.md`, `backend.md`, `frontend.md` (omita a trilha que não tem trabalho e diga por quê). **Não há `testes.md`**: cada task de código escreve os seus testes.

**Equipe fixa por trilha** (usada na execução e na revisão): docs = PM + Analista; backend = Dev + Arquiteto; frontend = Dev + UX. Ajuste só com motivo, no README.

**Tasks.** Grandes e de contexto amplo, **sem subtarefas**: cada task cobre uma fatia coerente (ex.: "API completa dos UCs de agenda", "telas e estados do fluxo de pedido"). Regras:
- ID `Snn-DC-nn`, `Snn-BE-nn`, `Snn-FE-nn`, `Snn-TS-nn`; backend e frontend são tasks **separadas**, ligadas pelo contrato.
- Toda task tem o campo `Repositório` (padrão: o da trilha; uma task de docs pode apontar para um repositório de código, ex.: o `README` dele) e cita: **EP e UC de origem**, **RF/RNF cobertos**, **ADRs aplicáveis**, **sprint e trilha**, trecho do contrato, escopo detalhado, **DONE WHEN** (critérios verificáveis, derivados dos critérios de aceite dos UCs) e dependências.
- **Task curta** (bloco até `[sprint] max_task_kb`, padrão 3 KB): cite os UCs, RFs e ADRs pelo ID e o contrato pela rota, **sem copiar o texto deles** (o `context_pack.py` leva o trecho ao subagente); o Escopo diz só o que o UC não diz (recorte, estados, decisões desta sprint) e o **DONE WHEN traz só o que vai além dos critérios de aceite dos UCs** citados, que valem por padrão. Task longa demais é sinal de duas tasks ou de texto copiado.
- **Campo `Revisão`** (piso do nível de revisão; o `forge-review` decide o resto pelo diff): `auto` (padrão, quando nada especial: o precheck escolhe entre automática, leve e completa), `leve` (piso; use quando a task merece sempre uma conversa) ou `completa — <motivo>` (a task toca contrato, segurança, dados pessoais ou uma ADR). Só a primeira palavra conta. Não declare `leve` por hábito: isso impede a revisão automática. Com `[review] full_review = "lote"` (padrão), `completa` não roda na task: ela tem revisão leve e entra na **revisão completa do lote**, no fim da trilha.
- **`sprint.parallel = true`** (padrão `false`; só se o usuário pediu): as tasks de frontend declaram `Depende de: contrato` em vez de tasks de backend, a trilha frontend abre com uma task de **mock do contrato** (servidor falso gerado do contrato, conforme a ADR de contrato/ferramentas) e `testes` depende de backend **e** frontend. Na prontidão, confira que nenhuma task de frontend depende de task de backend. Com `false` (padrão) planeje em ordem: o frontend depende do backend pronto.
- **Frontend com tela nova ou alterada** (`[design] tool = "claude-design"`, padrão): a trilha frontend abre com uma task **Desenhar telas** (`Repositório`: o de documentação; campo `Telas` com as superfícies), feita pelo `forge-design` no Claude Design na conversa com o usuário, antes de o loop começar (ele não abre o Claude Design); as tasks de implementação citam as mesmas superfícies em `Telas` e dependem dela. Sem validação visual.
- **Testes dentro da task:** o DONE WHEN de cada task de código pede os testes que provam os critérios do UC (só unitários). Eles são escritos com o código e rodam uma vez, no fim da sprint (`[tests] at = "sprint"`).
- **Teste focado:** toda task de código preenche o campo `Teste focado` (o filtro dos testes da área, usado por `suite.py … focused` quando há `[tests]`, ou o comando focado do `CLAUDE.md`), usado pelas correções do fim da sprint. **Nenhuma task exige rodar testes no DONE WHEN**: todas as suítes rodam uma vez, no fim da última trilha de código, pelo `forge-run`.
- Docs: atualizar PRD/épicos/ADRs afetados, `CLAUDE.md` dos repositórios de código, documentação do contrato e API, e a **task final de fechamento** `(roda por último)`: resumo das entregas, desvios do contrato, revisões e plano da próxima sprint. O DONE WHEN dela **não** exige `fechada`: quem marca a sprint `fechada` é o `forge-run`, depois da revisão da sprint.
- DONE WHEN só exige o que o repositório tem e roda localmente: testes e, se houver, lint e tipos. **Não escreva "CI verde" no DONE WHEN**: o CI existe só no envio para o servidor (`forge.toml › [ci] deploy_only`). Sem linter definido, o `forge-run` segue com os testes.
- Sem estimativas de horas.

## 4. Prontidão (obrigatória antes de liberar)

Rode primeiro o script, que faz as checagens mecânicas: `python3 .claude/skills/forge-sprint/scripts/readiness.py --sprint Snn` (ciclo de dependências, ordem das trilhas, ADRs citadas `Aceito`, DONE WHEN, requisitos, placeholders, contrato presente e fechado, repositórios existentes, tamanho (acima de `max_tasks` é CONCERNS); a task final de fechamento `(roda por último)` fica fora da checagem de ordem). `FAIL` bloqueia; `CONCERNS` o usuário aceita. O que o script não vê (cobertura de UC, contrato × escopo) você confere abaixo.

Confira e reporte **PASS / CONCERNS / FAIL** ao usuário:
- todo UC do escopo tem task em backend e frontend (ou justificativa), com os testes no DONE WHEN;
- todo item do contrato é coberto por uma task de backend e, **se a sprint tem trilha de frontend**, usado por uma de frontend;
- todo RF do escopo aparece em alguma task; toda ADR citada está `Aceito`; o fluxo principal de cada UC tem rota no contrato;
- dependências entre tasks não formam ciclo; ordem das trilhas respeitada (docs → backend → frontend, ou, com `parallel = true`, backend e frontend independentes entre si);
- repositórios e branches existem (ou o bootstrap precisa rodar): `branch_pattern` aplicado por trilha, ex.: `feat/S01-backend`.
Com PASS/CONCERNS aceitos, peça o OK final e marque a sprint `aprovada`.

## Fechamento

Atualize `sprints/README.md` (índice) e os épicos cobertos (campo Sprint); depois rode `python3 .claude/skills/forge-status/scripts/forge_status.py --write` (com a sprint `aprovada`, a fase passa a `RUN` e o próximo passo é `/forge-run Snn`). Mostre: escopo, nº de tasks por trilha, tasks com revisão completa, lacunas novas.

## O que esta skill não faz

**Trilhas extras** (repositórios de `forge.toml` além de backend/frontend, ex.: `exames-agent`, `whatsapp-gateway`): a task usa o código de duas letras das iniciais do id (`exames-agent` → `EA`, `whatsapp-gateway` → `WG`; sem hífen, as duas primeiras letras) e o mesmo modelo de trilha (`assets/trilha.md`); a ordem vem de `sprint.tracks`. **Status `externo`:** task de ação humana fora do repositório (reunião, jurídico, terceiros); o `forge-run` não a executa nem para por ela, e o `forge-status` a lista à parte.

Não escreve código, não cria ADR (se surgir decisão, chame `forge-adr`), não executa tasks e não cria subtarefas.
