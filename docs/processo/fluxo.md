# Fluxo de trabalho

O forge usa agentes como **tomadores de decisão**: eles ajudam a pensar, decidir e documentar, e implementam com o contexto da sprint inteira, em repositórios separados. Você decide nos pontos que importam (PRD, ADRs, épicos, sprint, paradas e custos); o resto anda sozinho e deixa rastro em arquivos.

Este documento tem duas partes: **como o fluxo funciona** (fases, sprint, telas, revisão, guard rails) e **[como usar e personalizar](#como-usar-e-personalizar-para-qualquer-projeto)** num projeto seu.

## Visão geral

```mermaid
flowchart LR
    BOOT["/forge-bootstrap<br/>repositórios e forge.toml"] --> DISC["/forge-discovery<br/>entrevista + party mode"]
    DISC --> PRD["Briefing · PRD · registros de decisão"]
    PRD -- "você aprova o PRD" --> ADR["/forge-adr<br/>decisões (ADRs)"]
    ADR -- "você aceita as ADRs" --> EP["/forge-epics<br/>épicos e casos de uso"]
    EP -- "você aprova os épicos" --> SP["/forge-sprint<br/>trilhas, tasks e contrato"]
    SP -- "você aprova a sprint" --> RUN["/forge-run<br/>execução autônoma"]
    RUN -- "revisão final<br/>(ADRs novas)" --> ADR
    RUN --> FIM["Fechamento<br/>testes verdes, métricas, roteiro de teste"]
    FIM -- "próxima sprint" --> SP
    MEET["/forge-meeting<br/>reunião nova"] -.-> PRD
    MEET -.-> ADR
    MEET -.-> EP
```

O `STATUS.md` diz em que fase o projeto está e qual é o próximo comando. Ele é **calculado pelos arquivos** (`/forge-status`), nunca editado à mão.

## Fases e comandos

| Fase | Comando | O que sai | Quem decide |
|---|---|---|---|
| BOOTSTRAP | `/forge-bootstrap` | `X-docs` personalizado, repositórios de código irmãos (`X-backend`, `X-frontend`…), `forge.toml`, `.claude/settings.json` | você aprova os nomes e a criação no GitHub |
| DISCOVERY | `/forge-discovery` | `docs/produto/brief.md`, `prd.md` (RF, RNF, RN), registros de decisão em `docs/` | você aprova o PRD (`Status: aprovado`) |
| ADR | `/forge-adr` | `decisions/ADR-nnn-*.md` | você aceita cada ADR |
| EPICS | `/forge-epics` | `epics/EP-nn-*/README.md` com casos de uso (UC), sem histórias | você aprova o recorte |
| SPRINT | `/forge-sprint` | `sprints/Snn/` com README, contrato e um arquivo por trilha | você aprova a sprint |
| RUN | `/forge-run` | código nos repositórios (uma branch por sprint e trilha), revisão final, testes unitários, roteiro do que conferir à mão | você resolve as paradas |
| — | `/forge-review` | revisão final da sprint, um revisor por repositório, e as tasks de correção (chamado pelo `forge-run`) | — |

Comandos de apoio, a qualquer momento:

| Comando | Para quê |
|---|---|
| `/forge-status` | fase calculada pelos arquivos, pendências e próximo comando (`--fila`: tudo que espera uma decisão sua) |
| `/forge-doctor` | diagnóstico do ambiente: settings, hooks, repositórios irmãos, ferramentas, confiança do workspace, versão do template, seções do `forge.toml`; com `--sprint Snn --testar`, o que o loop precisa |
| `/forge-design` | desenha as telas da sprint no Claude Design e indexa os links em `design/telas.md`; roda na conversa, antes do loop |
| `/forge-kanban` | quadro das tasks pelo CLI `forge-kanban` (Rust, versão fixada em `[kanban]`): `next` diz a próxima task, `start`/`done`/`block` mudam o `Status` no arquivo da sprint, `sync` envia o quadro aos quadros centrais da empresa; é o que faz Codex, Gemini e Cursor não se perderem (via `AGENTS.md`) |
| `/forge-meeting` | resumo de reunião e propostas item a item às skills donas (PRD, ADR, épicos, sprint) |
| `/forge-hardening` | quando você quiser: revisa as decisões sensíveis que os agentes tomaram, você decide em lote (manter, mudar, advogado) e sai o plano de pré-produção |
| `/forge-purge` | projeto do modelo antigo: converte lacunas e provisórias nos registros, desmonta os bloqueios e gera a sprint de purge |
| `/forge-upgrade` | leva as melhorias do template a um projeto já criado, sem tocar no que é do projeto |
| `/forge-adopt` | adota o forge num projeto que já existe (inventário, instalação sem sobrescrever, propostas, `verify`) |

Skills de apoio que as fases usam por baixo: `forge-party-mode` (mesa-redonda dos papéis PM, Analista, Arquiteto, Dev e UX), `forge-deep-recon` (pesquisa), `forge-critique` (revisão por lentes), `forge-advanced-elicitation` (aprofundar uma resposta), `forge-ux` (`DESIGN.md` e `EXPERIENCE.md`) e `forge-genjutsu` (movimento e polimento visual).

## Repositórios e branches

```mermaid
flowchart TB
    subgraph DOCS["X-docs (este repositório)"]
        D1["decisions · epics · sprints<br/>design/telas · meetings"]
        D2["feat/Snn-docs"] -- "PR" --> D3["main"]
    end
    subgraph CODE["Repositórios de código"]
        C1["feat/Snn-backend<br/>feat/Snn-frontend…"] -- "PR sem CI" --> C2["staging<br/>uso e revisão pelas pessoas"]
        C2 -- "quando você decidir" --> C3["servidor/VPS<br/>CI só de deploy"]
    end
    D1 -. "contexto da sprint inteira" .-> C1
```

- O agente é aberto **no `X-docs`**; os repositórios de código entram como diretórios adicionais (`.claude/settings.json`).
- **CI só no envio para o servidor** (`forge.toml › [ci] deploy_only`). Nenhum workflow de teste: os testes unitários rodam na máquina, no fim da sprint. O PR da sprint vai para `[ci] base_branch` (padrão `staging`) sem esperar CI.
- O `X-docs` não tem `staging`: a trilha docs usa `feat/Snn-docs` com PR para a `main`. O índice das telas mora aqui, em `design/telas.md`.
- O `forge-run` nunca integra PR nem faz deploy. Com `deny` em `git push` (padrão), ele também não envia nada sem você.

## A sprint por dentro

Cada sprint cobre **épicos inteiros** e se divide em **trilhas**, executadas em ordem. Tasks são grandes, sem subtarefas, e cada uma tem DONE WHEN verificável.

```mermaid
flowchart LR
    TL["Telas no Claude Design<br/>na conversa, antes do loop"] --> DC["Docs<br/>docs, CLAUDE.md,<br/>contrato"]
    DC --> BE["Backend<br/>API do contrato"]
    BE --> FE["Frontend<br/>a partir das telas e do contrato"]
    FE --> RV["Revisão final<br/>um revisor por repositório"]
    RV --> CO["Correções<br/>num lote só"]
    CO --> TS["Testes unitários<br/>uma rodada"]
    TS --> CL["Fechamento<br/>métricas e roteiro de teste"]
```

1. **Telas**: em sprint com telas, a task **Desenhar telas** (campo `Telas`) é feita pelo `/forge-design` na conversa, antes do loop.
2. **Docs e organização**: atualiza documentos impactados, `CLAUDE.md` dos repositórios de código, contrato e API. A última task, marcada `(roda por último)`, registra o fechamento (entregas, desvios do contrato, revisões, plano da próxima).
3. **Backend**: implementa o contrato fechado. **Frontend**: parte das telas, do contrato e do backend pronto; movimento e polimento usam `forge-genjutsu`.
4. **Revisão final, correções e testes unitários**, uma vez, no fim da última trilha de código ([Testes](#testes)). Não há trilha de testes: eles são escritos junto com o código de cada task.
5. **Fechamento** por `task.py fechar`: métricas em `sprints/Snn/metricas.md`, tokens e contexto em `sprints/Snn/uso.md` (`forge-run/scripts/usage.py`, lido dos registros do Claude Code), até 3 armadilhas propostas para `docs/armadilhas.md` e o **roteiro de teste** (`sprints/Snn/roteiro-de-teste.md`): o que os agentes não puderam provar, em poucos passos que uma pessoa executa.

Trilhas extras (agente local, gateway, mobile) entram em `forge.toml › sprint.tracks` com o próprio nome e código de duas letras nos IDs (ex.: `exames-agent` → `Snn-EA-nn`). Task de ação humana (reunião, jurídico, terceiros) tem status `externo`: o `forge-run` a pula e o `forge-status` a lista à parte.

**Prontidão.** Antes de liberar a sprint, `forge-sprint/scripts/readiness.py` dá PASS, CONCERNS ou FAIL: ciclos de dependência, ordem das trilhas, ADRs citadas `Aceito`, DONE WHEN, requisitos, placeholders, contrato fechado, repositórios, tamanho das tasks e, em sprint com telas, a task de desenho cobrindo as superfícies.

## Ciclo de cada task

```mermaid
flowchart TB
    A["task.py start<br/>em andamento, base, pacote"] --> B["Subagente implementa<br/>ADRs, contrato, CLAUDE.md"]
    B --> C["Escreve os testes unitários<br/>não os roda; compila se houver build"]
    C --> D["Autorrevisão do diff"]
    D --> E["precommit_check<br/>segredos, .env, arquivo alheio"]
    E --> F["Commit<br/>feat(Snn-XX-nn): …"]
    F --> G["task.py ingest<br/>feito, notas e registros"]
    G -- "pergunta de produto ou cobrança" --> K["PARADA da task<br/>o resto segue"]
```

**Revisão.** Uma só, no fim da última trilha de código (`[review] mode = "sprint"`, padrão), com o modelo mais forte e **um revisor por repositório**. Cada um recebe a lista de arquivos que tem de abrir (`forge-run/scripts/escopo.py`): os das tasks com `Revisão: completa` entram sempre, depois os de caminho sensível e os que mais mudaram. O `forge-run/scripts/leitura.py` confere no registro da conversa quais ele de fato abriu: o que faltar volta uma vez, e o que continuar faltando fica escrito no relatório `sprints/Snn/revisoes/Snn-final.md`. Os modos antigos (`mode = "trilha"` ou `"task"`, com os níveis automática, leve e completa) continuam disponíveis; veja `forge-review/SKILL.md`.

**Contexto.** O `forge-run` é um **orquestrador magro**: lê só o README da sprint (objetivo, escopo e lições), a passagem e a saída do `next_tasks.py`; não lê épicos, ADRs, contrato nem revisões antigas. Cada task vai para um **subagente** (`[run] isolate_tasks = "sempre"`, o padrão) com um pacote de até 40 KB (`forge-run/scripts/context_pack.py`): a task, o objetivo da sprint, só os UCs e requisitos citados, a seção **Decisão** das ADRs (o resto fica no arquivo), o contrato, as **lições da sprint**, as **armadilhas** do repositório (`docs/armadilhas.md`, até 10 por repositório, gravadas no fechamento com `log.py armadilha`), o `CLAUDE.md` do repositório, as **regras sob demanda** que a task pede (tabela `## Regras sob demanda` do `CLAUDE.md`, por palavra-chave) e, em task de tela, os links do Claude Design. Antes do commit, o subagente passa o próprio diff pela **autorrevisão** (`forge-run/references/autorrevisao.md`, levada no pacote de toda task de código), pelas lições e pelas armadilhas; o que não pôde provar devolve em `nao_provado`, que vira o roteiro de teste no fechamento. A revisão também roda em subagentes; todos gravam o resultado num JSON e devolvem poucas linhas. **Cada chamada do orquestrador reenvia o contexto dele inteiro**, por isso o ciclo de uma task tem 3 chamadas: `task.py start`, o subagente e `task.py ingest --tipo impl`. Cada subagente tem um teto de chamadas (`[run] subagent_max_calls`, padrão 40): perto dele, commita o que está pronto e devolve `parcial: true`; o `task.py` grava a passagem (`handoff-<task>.md`), refaz o pacote e um subagente novo continua, sem carregar o contexto do anterior (acima de `subagent_max_continuations` passagens, é parada). O pacote também traz os **arquivos prováveis** (pelo git log dos commits das dependências, da origem e dos mesmos UCs), e o subagente lê com grep e trechos, não arquivos inteiros. As tasks de correção vão juntas a um subagente, sem nova revisão (`[run] batch_fixes`). Cada tipo de subagente pode usar um modelo (`[run] model_impl`, `model_fix`, `model_review_light`, `model_review_full`; vazio = o da sessão). O resto do registro passa pelo `forge-run/scripts/log.py`. A skill fica em camadas: o `SKILL.md` traz o núcleo, e `references/` guarda paradas, decisão autônoma, testes, telas, modo paralelo, retomada e fechamento, lidos só quando a sprint usa aquilo.

**Cérebro do projeto.** Para o subagente não redescobrir o código a cada task, o pacote traz os arquivos mais ligados a ela, com para que servem e a linha de cada parte, e `cerebro.py buscar --repo <id> <nomes ou assunto>` responde o resto (onde está, para que serve, quem usa). São duas camadas:
- **Mapa:** lido do código na hora (tipos, métodos, rotas HTTP, comentário de documentação), por isso nunca fica velho. O pacote também lista, numa linha cada, os arquivos que **costumam mudar junto** com os da task, tirados do histórico do git (controlador, caso de uso, interface, registro de dependência).
- **Dentro do grep:** quando a busca de um subagente é longa, o hook `forge_grep.py` acrescenta para que servem os arquivos que mais aparecem nela.
- **Anotações:** `docs/cerebro/<repo>.json`, para que serve cada arquivo e o cuidado que ele pede. Cada uma guarda o hash do conteúdo que descreve: se o arquivo mudou depois, ela deixa de ser mostrada até alguém refazê-la.

Atualizar não depende da boa vontade do agente. O hook `forge_cerebro.py` (`SubagentStop`) não deixa o subagente terminar sem anotar cada arquivo de código que a task mudou; o `task.py ingest` não registra a task; e o `task.py fechar` não fecha a sprint com arquivo mudado sem anotação atual, mesmo mudado à mão. O script recusa anotação vazia, repetida ou que só conta o que mudou; se ela está **certa**, quem confere é a revisão final, que recebe as anotações dos arquivos que abre e corrige as erradas. Testes, migrações e código gerado ficam de fora. O `uso.md` da sprint ganha a seção **Cérebro do projeto**: buscas, consultas ao cérebro, releituras e quantos dos arquivos editados o pacote já mostrava. Projeto que já existe começa só com o mapa e ganha as anotações conforme os arquivos mudam. `[run] brain = false` desliga.

**Lições da sprint.** A revisão que acha um MÉDIA ou GRAVE do tipo que outra task repetiria escreve uma *Lição* de uma frase; o `forge-run` a grava em `## Lições da sprint` no README e o pacote das próximas tasks a leva.

**Fatias.** Com `[run] slice = "trilha"` (padrão), o run termina cada trilha de código gravando `_bmad-output/forge/Snn/passagem.md` (quadro por trilha, próximas tasks, bloqueios, provisórias, lições, branches e últimos eventos) e encerra. A trilha seguinte começa numa conversa nova com `/forge-run Snn --retomar`, que lê a passagem em vez do histórico. `slice = "sprint"` segue direto, mas grava a passagem do mesmo jeito. A sessão também é cortada pelo tamanho: acima de `[run] orchestrator_max_context` (padrão 160 mil), o `task.py` não começa task e corta a sessão depois da task em curso (na S25 do consultório, o run começou numa conversa de planejamento já com cerca de 200 mil). O fim da trilha não depende só da instrução: quando a última task da trilha fica `feito`, o `PRÓXIMO` do `task.py` diz `fim da trilha`. Na última trilha, os testes unitários, o diagnóstico das falhas e o push vão a **um subagente**, e `task.py fim` registra o resultado numa chamada: cria as tasks de correção que os testes pedirem, para no que só o usuário pode rodar, ou grava a passagem e manda encerrar. Dentro da trilha, o `task.py` também corta a sessão a cada `[run] orchestrator_max_tasks` tasks feitas (padrão 8; 0 desliga): grava a passagem e manda retomar numa conversa nova, para o contexto do orquestrador nunca acumular a trilha inteira (na S23 do consultório, uma sessão chegou a 367 mil tokens).

**Autonomia (0.26).** O forge decide pelo **produto**, não pela legislação, e não deixa de desenvolver nada. Detalhes técnicos: do jeito correto desde o começo, sem perguntar. Tema jurídico, LGPD, segurança, dado pessoal ou regulação: o agente pesquisa (`forge-deep-recon`), implementa o que for correto e registra em `docs/decisoes-sensiveis.md` (qual funcionalidade, decisão, por que importa, fonte, como reverter). O que só o cliente responde: opção mais provável e `docs/perguntas-ao-cliente.md`. O que só advogado ou custo aprovado resolve: `docs/pendencias-pre-producao.md`. Nenhum bloqueio no código por esses temas: o que só deve valer em produção fica atrás de `ENFORCE_COMPLIANCE`. Não há teto de decisões nem confirmação no fechamento: a sprint só informa quantas tomou, e o `/forge-hardening`, quando você chamar, revisa os registros e gera a sprint de pré-produção. Projeto do modelo antigo (lacunas, provisórias, bloqueios): `/forge-purge`.

**Paradas.** Com `[run] stop_mode = "parcial"` (padrão), a parada **não encerra a sprint**: a task fica `bloqueado`, as que dependem dela esperam e o run segue com as independentes, inclusive as da trilha seguinte (`forge-run/scripts/next_tasks.py` diz quais). Quando nada mais pode rodar, o run apresenta **todas as paradas juntas**, cada uma com as opções e a recomendação.
- **Parada de task:** pergunta de produto (muda o formato do produto: escopo do UC, fluxo, o que a tela faz), cobrança real, revisão GRAVE (perda de dados). **Não param:** jurídico, LGPD, segurança em desenvolvimento, falta de documento, mudança de contrato ou ADR (adendo ou ADR nova e segue), testes falhando (viram correção).
- **Parada geral** (encerra na hora): GRAVE que inviabiliza as próximas tasks, segredo ou dado real no repositório, mudança não commitada sua, a mesma task negada duas vezes na sprint, interrupção ou limite da máquina.
- **Comando negado pelo ambiente:** se a entrega saiu inteira por outro caminho permitido, é só nota; se impediu parte da task, ela volta a `pendente` e o run segue; a mesma task negada duas vezes para tudo. O loop passa as permissões na chamada de cada conversa e as testa antes de começar. O `forge-doctor` avisa dos repositórios cujos testes rodam fora do `suite.py`, que é onde a maioria das negações nasce.

Você decide (corrigir, aceitar o risco ou replanejar) e retoma com `/forge-run Snn --retomar --decisao "<texto>"`. `stop_mode = "total"` volta ao comportamento antigo.

## Rodar a sprint sem você por perto

Cada corte de sessão (fim do lote, fim da trilha, conversa grande) pede uma conversa nova, e cada parada pede uma resposta sua. Na S26 do consultório, de 47 h de janela, 7,9 h foram de trabalho e 39 h de pausa esperando alguém.

- **Loop por padrão.** Com `[run] loop = true` (padrão), `/forge-run Snn` numa conversa inicia o `loop.py --detach` em segundo plano e encerra: a sprint segue sozinha e você recebe um aviso quando ela precisa de você. O `--detach` abre uma janela de terminal com o `loop.py --acompanhar`: o quadro da sprint (feito, em andamento, pendente, bloqueado) e uma linha por passo, ao vivo (scripts do forge com o `PRÓXIMO`, subagentes, testes), lida do `claude -p --output-format stream-json`. A janela vem de `[run] loop_terminal` ("auto": ptyxis, kgx, gnome-terminal, konsole, xfce4-terminal, alacritty, kitty, foot, wezterm ou xterm, no host quando dentro de um distrobox; "nunca"; ou um comando com `{cmd}`). Fechar a janela não para o loop. `loop.py --sprint Snn --status` mostra se está rodando e o fim do `loop.log`; `--parar` encerra. `/forge-run Snn --aqui` roda na conversa, como antes. Respostas às paradas: `/forge-run Snn --retomar --decisao "…"` (grava a decisão e volta ao loop).
- **Loop.** `python3 .claude/skills/forge-run/scripts/loop.py --sprint Snn` (num terminal; de dentro de uma conversa, com `--detach`) roda `claude -p "/forge-run Snn --retomar --aqui --autonomo"` numa conversa nova a cada volta, sem as variáveis da conversa de origem. Continua sozinho quando o `task.py` sinaliza `retomar` (`_bmad-output/forge/Snn/proximo.json`) e encerra quando sinaliza `parar`, quando a sprint fecha, quando uma volta não mexe no diário ou depois de `--max-sessoes` (padrão 12). As permissões vão na chamada (`[run] loop_permission_mode` e `loop_allow`), somadas às do `.claude/settings.json`; o que ainda pedir aprovação é negado. Opções depois de `--` vão para o `claude` (ex.: `-- --model sonnet`). As respostas de cada conversa ficam em `_bmad-output/forge/Snn/loop/`.
- **Antes de começar (0.28).** O loop confere ferramentas (inclusive fora do PATH), telas com link em `design/telas.md` e, com uma conversa curta, a escrita em cada repositório; faltando algo, sai com 4 e diz o quê (`--ignorar-ambiente` segue assim mesmo). As telas são desenhadas na conversa, antes do loop.
- **Limite de uso da conta (0.28).** O loop espera a hora em que o limite volta e continua sozinho (`[run] loop_wait_limit_h`, padrão 6 h).
- **Fechamento (0.28).** Só `task.py fechar` marca a sprint `fechada`: exige todas as tasks feitas, a revisão final, o roteiro de teste quando algo ficou sem prova e a suíte verde no último commit de cada repositório mudado, ou o seu aceite escrito. O README da sprint mostra o resultado dos testes e o que ficou sem prova.
- **Aviso.** Quando o run para esperando você (pergunta de produto, GRAVE, nada mais roda sem decisão, trilha que só você roda), o loop abre uma janela com `claude "/forge-run Snn --retomar"`, que faz as perguntas em caixa de diálogo e põe o loop de volta (`[run] loop_ask`), e o `notify.py` avisa: área de trabalho por padrão (`notify-send`, ou o do host num distrobox), comando próprio (`[notify] command`) ou celular pelo ntfy (`[notify] ntfy_topic`; a mensagem leva só projeto, sprint e motivo curto). `FORGE_NOTIFY=off` desliga.

## Testes

**Só testes unitários.** Cada task escreve os testes unitários junto com o código e não os roda. No fim da última trilha
de código: uma **revisão final** da sprint inteira com o modelo mais forte (`[run] model_review_full`, padrão `opus`), as
correções que ela criar num lote só, e **uma** rodada dos testes unitários de todos os repositórios. Não há suíte com
banco, integração, e2e, estresse nem teste visual. Detalhe em `.claude/skills/forge-run/references/testes.md`.

**CI:** nenhum workflow de teste. O CI existe só no envio para o servidor/VPS (deploy), `forge.toml › [ci] deploy_only`.

## Telas (Claude Design)

As telas são desenhadas pelo `/forge-design` no **Claude Design** (artifact do tipo Design no Claude), uma por
superfície, com o índice em `design/telas.md`. O frontend implementa a partir delas. **Sem validação visual**: o visual é
revisado pelas pessoas (cliente, dev). OpenPencil, `.fig`/`.pen`, lint, comparação de telas e a etapa de UX com operadores
fictícios estão em `legado/`.

## MVP em até 2 sprints

O `/forge-epics` marca cada UC como `MVP` ou `pós-MVP`; o MVP cabe em até 2 sprints, por mais longas que fiquem. A 1ª
sprint entrega o fluxo principal de ponta a ponta; a 2ª completa o MVP. Projeto em andamento: a próxima sprint fecha o MVP
com o que falta. Os critérios de aceite são o caminho feliz e os erros que o usuário vê; não se caçam casos de borda.

## Guard rails (hooks)

Regras escritas viram **barreiras reais** pelo hook `PreToolUse` do Claude Code (`.claude/hooks/forge_guard.py`, instalado pelo bootstrap). Ele recusa, com o motivo para o agente:
- editar uma ADR `Aceito` (só vale marcá-la `Substituído por ADR-nnn`; mudança de decisão é ADR nova);
- mudar o contrato de uma sprint depois de `fechado`; acrescentar um adendo no fim pode (reescrever: o usuário autoriza criando `_bmad-output/forge/allow-contract-edit`);
- gravar `.env` real (só `.env.example`) e criar as autorizações `_bmad-output/forge/allow-*` (são do usuário);
- editar à mão os espelhos `.agents/skills` e `.cursor/skills` (a fonte é `.claude/skills`, depois `tools/sync-skills.py`);
- `git commit --no-verify`, `git push --force` e `git commit` direto em `main`/`master` com sprint `em execução` (`[guard] protected_branches` ajusta a lista).
- com sprint `em execução`, chamar direto o executor de testes ou de build que o `[tests]` já cobre (`dotnet test`, `npm test`, `pytest`, `dotnet build`…) em vez do `suite.py` (o usuário abre exceção criando `_bmad-output/forge/allow-direct-tests`).

**Busca curta nos subagentes.** O hook `PostToolUse` (`.claude/hooks/forge_grep.py`) corta a saída de `grep`, `rg` e `git grep` dos subagentes em `[run] subagent_grep_max_chars` (padrão 4000 caracteres) e diz quantas linhas ficaram de fora e em que arquivos. `git diff`, `cat`, `sed`, testes e build saem inteiros, e a sua conversa e a do orquestrador não mudam. Projeto que já existe liga o hook com `/forge-upgrade` (`--hooks`).

O hook de `SessionStart` mostra a fase e o próximo passo no começo da sessão. Desligar é escolha **sua**: `FORGE_GUARD=off` no ambiente (ou `--no-hooks` no bootstrap). Erro interno do guard **não bloqueia** (falha aberta).

## Regra de fase

```mermaid
flowchart LR
    B["BOOTSTRAP"] -- "forge.toml e repositórios" --> D["DISCOVERY"]
    D -- "PRD aprovado" --> A["ADR"]
    A -- "ADRs obrigatórias Aceito" --> E["EPICS"]
    E -- "épicos prontos para sprint" --> S["SPRINT"]
    S -- "sprint aprovada ou em execução" --> R["RUN"]
    R -- "todos os épicos entregues" --> C["CONCLUÍDO"]
```

O `STATUS.md` só avança quando as pré-condições da fase seguinte estão cumpridas. As ADRs obrigatórias vêm de `forge.toml › [gates] required_adrs` (padrão: stack, organização dos repositórios, contrato, estratégia de testes e qualidade/ferramentas). Épicos `roadmap`, `futuro`, `adiado` ou `backlog` ficam fora do portão. Com pendência, a fase não avança e o `STATUS.md` lista cada item e o comando que o resolve. A cobertura dos requisitos pelos épicos tem validador próprio (`forge-epics/scripts/check_coverage.py`).

## Onde fica cada coisa

| Arquivo ou pasta | Quem escreve | O que é |
|---|---|---|
| `STATUS.md` | `forge-status` | fase e próximos passos (não edite) |
| `docs/produto/brief.md`, `prd.md` | `forge-discovery` | produto e requisitos (RF, RNF, RN) |
| `docs/decisoes-sensiveis.md` · `docs/perguntas-ao-cliente.md` · `docs/pendencias-pre-producao.md` | todas | decisões que os agentes tomaram e o que espera cliente, advogado ou custo (`DS-`, `PC-`, `PP-nnn`); nada bloqueia; revistos no `/forge-hardening` |
| `decisions/ADR-nnn-*.md` | `forge-adr` | decisões; aceita não se edita |
| `epics/EP-nn-*/README.md` | `forge-epics` | épicos e casos de uso (`UC-nn.nn`) |
| `sprints/Snn/` | `forge-sprint`, `forge-run` | README, contrato, uma trilha por arquivo, `revisoes/`, `metricas.md`, `uso.md`, `nao-provado.md`, `roteiro-de-teste.md` |
| `sprints/backlog.md` | `forge-review`, `backlog.py` | itens de baixa severidade |
| `sprints/Snn/historico-kanban.md`, `KANBAN.md` | `forge-kanban` | histórico das mudanças de estado e o quadro gerado (não edite à mão) |
| `design/ux/DESIGN.md`, `EXPERIENCE.md` | `forge-ux` | forma (tokens) e comportamento (superfícies, fluxos, tom) |
| `design/telas.md` | `forge-design` | índice das telas no Claude Design: superfície, link, UCs, estados |
| `meetings/` | `forge-meeting` | resumos de reunião (`meetings/_brutas/` fica fora do git) |
| `_bmad-output/forge/Snn/execucao.md`, `passagem.md`, `fechamento.json` | `forge-run` | diário, ponto de retomada e fechamento da sprint: **vão para o git**, para a sprint continuar em outra máquina |
| resto do `_bmad-output/` | `forge-run` e outras | trabalho temporário (pacotes, prompts, resultados, logs de teste): fora do git; o `task.py fechar` apaga o das sprints já fechadas |

---

# Como usar e personalizar para qualquer projeto

O roteiro para sair do template e chegar a um projeto seu. As diferenças entre tipos de produto estão em [Receitas por tipo de projeto](#receitas-por-tipo-de-projeto).

## 1. Antes de começar

| Preciso de | Para quê | Como conferir |
|---|---|---|
| Claude Code (CLI ou app) | rodar as skills `/forge-*` | `claude --version` |
| `git` e `gh` autenticado | clonar o template e criar repositórios | `gh auth status` |
| Python 3.11 ou mais novo | scripts determinísticos (status, bootstrap, validadores, execução) | `python3 --version` |
| `uv` | scripts do party mode e de algumas skills de apoio | `uv --version` |
| Conta com Claude Design (servidor de artifacts) | desenhar as telas, se houver interface | `/forge-design` numa conversa interativa |

Decida antes (evita retrabalho):
- **Nome do projeto** em kebab-case, sem acento (ex.: `acme-tarefas`). Ele vira o prefixo dos repositórios: `acme-tarefas-docs`, `acme-tarefas-backend`…
- **Dono no GitHub** (usuário ou organização) e se os repositórios serão **privados** (padrão).
- **Quais repositórios de código** existem: `backend` e `frontend` por padrão; só um deles, ou extras como `agent`, `gateway`, `mobile`. Cada um vira uma trilha.
- **Há API entre os componentes?** Se não, remova `contrato` das ADRs obrigatórias (veja [O que personalizar](#4-o-que-personalizar)).
- **Há interface?** Se sim, as telas são desenhadas no Claude Design antes de cada sprint com telas; se não, `[design] tool = "nenhum"`.
- **Tem dado pessoal ou sensível?** Acrescente as regras de privacidade ao `CLAUDE.md` antes da primeira entrevista (LGPD, saúde, financeiro…).
- **Custos:** o fluxo pergunta antes de qualquer coisa paga (nuvem, APIs, domínios, certificados).

## 2. Passo a passo

1. **Criar o repositório de documentação a partir do template**
   ```bash
   gh repo create <dono>/<X>-docs --template forgewind/bmad-forgewind --private --clone
   ```
   O repositório do template precisa estar marcado como *template repository*. Sem isso, clone, apague o `.git`, rode `git init -b main` e crie o repositório com `gh repo create … --source . --push`.
2. **Abrir o agente dentro do `X-docs`** (não na pasta pai). Na primeira vez, aceite o diálogo de confiança da pasta: sem isso o Claude Code ignora permissões, hooks e os repositórios de código listados em `.claude/settings.json`.
3. **`/forge-bootstrap`**: pergunta nome, dono, visibilidade e repositórios, pede seu OK e cria os repositórios de código irmãos (sem stack e sem código). A criação no GitHub exige um segundo OK.
4. **`/forge-discovery`**: entrevista em 6 blocos (ou 3, com `--rapido`), com o party mode debatendo cada um. Gera `brief.md`, `prd.md` e os registros de decisão. **Você aprova o PRD** trocando o `Status` do cabeçalho para `aprovado`.
5. **`/forge-adr`**: lote inicial de decisões. Aceite uma a uma; só `Aceito` conta.
6. **`forge-ux`** (se houver interface): `DESIGN.md` (tokens no frontmatter) e `EXPERIENCE.md` (superfícies, fluxos, tom). É a base do desenho das telas.
7. **`/forge-epics`**: épicos com casos de uso. Rode `validar` e aprove o recorte; os épicos passam a `pronto para sprint`.
8. **`/forge-sprint`**: escolhe os épicos, fecha o contrato e gera as trilhas (com a task **Desenhar telas** se houver interface). Confira a prontidão e **aprove a sprint**.
9. **Antes de cada run:** com telas na sprint, `/forge-design Snn` na conversa; depois `/forge-doctor`, com `--sprint Snn --testar`.
10. **`/forge-run S01`**: executa trilha por trilha em segundo plano e, no fim, faz a revisão final, as correções e os testes unitários; só para quando há pergunta de produto, cobrança, risco de perda de dados ou limite da máquina.
11. **No fechamento:** siga o `sprints/Snn/roteiro-de-teste.md`, leia a revisão final, decida as ADRs propostas (`/forge-adr`) e o backlog, e volte ao passo 8.
12. **Levar ao ar:** abra os PRs para a `staging`, use o produto, rode `/forge-hardening` e faça o envio para o servidor.

A qualquer momento, **`/forge-status`** mostra a fase, as pendências e o próximo comando. Reunião nova ou mudança de escopo: **`/forge-meeting`**.

> Os pontos em que **só você** decide: aprovar o PRD, aceitar ADRs, aprovar épicos, aprovar a sprint, autorizar custos e criar repositórios no GitHub, resolver paradas do `forge-run` e integrar PRs.

## 3. Antes de cada fase (checklist rápido)

- **Antes da sprint:** PRD `aprovado`; ADRs obrigatórias `Aceito`; validação dos épicos em PASS (ou CONCERNS aceito); repositórios de código como pastas irmãs; tooling definido na ADR de qualidade.
- **Antes do `/forge-run`:** sprint `aprovada`; contrato `fechado`; prontidão PASS (ou CONCERNS aceito); árvore git limpa nos repositórios; permissões configuradas; `/forge-doctor` sem erro.
- **Com telas:** toda superfície da sprint com link em `design/telas.md` (o loop não começa sem isso).
- **Depois do `/forge-run`:** seguir `sprints/Snn/roteiro-de-teste.md`, conferir `sprints/Snn/revisoes/Snn-final.md` e abrir PR para a `staging`.

## 4. O que personalizar

| Onde | O que mudar | Quando |
|---|---|---|
| `forge.toml` › `[project]` | `name`, `org`, `language_docs`, `language_code` | feito pelo bootstrap; revise |
| `forge.toml` › `[[repos]]` | um bloco por repositório de código (`id`, `name`, `tracks`); `path = "pasta"` quando o código está dentro deste repositório (repositório único, como num jogo) em vez de pasta irmã | bootstrap; ao adicionar um repositório depois, edite aqui **e** em `sprint.tracks` |
| `forge.toml` › `[sprint]` | `tracks` (ordem), `branch_pattern`, `contract_format` (`openapi`, `markdown`, `definido-por-adr` ou `nenhum`, sem API entre trilhas) `parallel` (padrão `false`; [veja abaixo](#modo-paralelo-opcional)) `max_tasks` (teto de tasks planejadas, padrão 0 = sem teto) e `max_task_kb` (bloco de uma task, padrão 3 KB: cite UC, contrato e ADR pelo ID e deixe no DONE WHEN só o que vai além dos critérios do UC) | antes da primeira sprint |
| `forge.toml` › `[run]` | `auto_push`, `max_fix_cycles`, `review_default`, `isolate_tasks` (`sempre`, padrão; `nunca` ou `auto`), `isolate_threshold`, `slice` (`trilha` ou `sprint`), `loop_permission_mode`, `loop_allow`, `loop_probe` e `loop_wait_limit_h` (o loop), `hardening_hint`, `stop_mode` (`parcial` ou `total`), `batch_fixes` (correções da trilha num subagente só, padrão `true`), `subagent_max_calls` e `subagent_max_continuations` (teto por subagente e passagens), `subagent_grep_max_chars` (tamanho da saída de busca dos subagentes, padrão 4000; 0 = sem limite), `brain` (cérebro do projeto, padrão `true`), `orchestrator_max_tasks` (tasks por sessão do orquestrador, padrão 8) e `model_impl`, `model_fix`, `model_review_light`, `model_review_full` (modelo de cada tipo de subagente; vazio = o da sessão; modelo menor custa menos) | antes do primeiro `/forge-run` |
| `forge.toml` › `[tests]` | `nice`, `max_workers`, `at` (`sprint`, padrão) e, por repositório (`[tests.<id>]`), `fast` (os testes unitários), `focused` (com `{filter}`, nas correções) e `build` (compila na task, opcional). Vazio = os comandos do `CLAUDE.md` | quando a ADR de testes decidir a ferramenta |
| `forge.toml` › `[design]` | `tool = "claude-design"`: telas no Claude Design, índice em `design/telas.md`; `"nenhum"` sem interface | antes da primeira sprint com telas |
| `forge.toml` › `[kanban]` | `version` e `install` do `forge-kanban` (o doctor confere a versão) e `boards_repo` (clone local de `forgewind/forge-kanban`; vazio usa `FORGE_KANBAN_BOARDS` ou `~/.config/forge-kanban/config.toml`, que vale para todos os projetos da máquina). O bootstrap, o upgrade e o adopt inscrevem o projeto no painel (`forge-kanban register`) e o servidor passa a acompanhá-lo sozinho | antes do primeiro `/forge-run` |
| `AGENTS.md` | instruções para Codex, Gemini, Cursor e outros: apontam para o `CLAUDE.md` e trazem o bloco "Tasks (forge-kanban)" | se usar outros agentes além do Claude |
| `forge.toml` › `[ci]` | só para os repositórios de código: `base_branch` (padrão `staging`, PR sem CI) e `deploy_only` (CI só no envio para o servidor) | antes do primeiro `/forge-run` |
| `forge.toml` › `[review]` | `mode` (`sprint`, padrão), `final_max_files` (arquivos que a revisão final de cada repositório tem de abrir, padrão 40) e `sensitive_globs` (caminhos que entram primeiro nessa lista). As outras chaves são dos modos antigos | antes do primeiro `/forge-run` |
| `forge.toml` › `[gates]` | `required_adrs`: trechos que devem aparecer no nome/título de ADRs aceitas. Remova `contrato` sem API; acrescente `seguranca` ou `dados` em projeto regulado | antes das ADRs |
| `forge.toml` › `[meetings]` | `name_pattern` dos resumos (`AAAA-MM-DD-slug` ou o padrão que o projeto já usa) | se o projeto tiver outro padrão |
| `CLAUDE.md` | idioma, convenções, regras de segurança e de dados do **seu** domínio; regras de ADRs entram como uma linha apontando para a ADR | antes do discovery e a cada ADR |
| `.claude/settings.json` | `additionalDirectories` (bootstrap) e as **permissões** do modo autônomo (exemplo abaixo) | antes do primeiro `/forge-run` |
| `_bmad/core/config.yaml` e `_bmad/bmm/config.yaml` | `communication_language`, `document_output_language`, `user_name` | se o idioma ou o seu nome não forem os padrões |
| `_bmad/config.toml` › `[agents.*]` | nome, persona e descrição dos papéis do party mode (PM, Analista, Arquiteto, Dev, UX) | se quiser outros papéis ou outra voz nas revisões e decisões |
| `_bmad/custom/*.toml` | override por skill (`forge-ux.toml`, `forge-deep-recon.toml`…): fatos fixos, pastas de saída | quando uma skill precisar de regra do seu projeto |
| Equipes por trilha | README da sprint (padrão: docs = PM + Analista; backend = Dev + Arquiteto; frontend = Dev + UX) | por sprint |

**Permissões para o `/forge-run` autônomo.** O `personalize.py` escreve `allow` (git, python3, ls, cat, mkdir) e `deny` (`git push`, `rm -rf`); libere o toolchain da stack com `--stack node` (ou python, go, java, rust, dotnet, php, ruby; repetível), `--allow "Bash(<ferramenta>:*)"` para outras, e `--no-permissions` para não escrever nada:
```json
{
  "permissions": {
    "additionalDirectories": ["../X-backend", "../X-frontend"],
    "allow": ["Bash(git:*)", "Bash(python3:*)", "Bash(npm:*)", "Bash(dotnet:*)"],
    "deny": ["Bash(git push:*)", "Bash(rm -rf:*)"]
  }
}
```
Com `deny` em `git push`, o `forge-run` não envia nada sozinho; remova essa linha só se decidir usar `run.auto_push = true`.


## Modo paralelo (opcional)

O padrão é **sequencial**: docs → backend → frontend, uma trilha por vez. É o recomendado: mais previsível, e o frontend nunca assume o que o backend não entregou.

Com `sprint.parallel = true`:
- o contrato fechado vira a fronteira: o frontend depende do **contrato** (e de uma task de mock gerado dele), não do backend;
- backend e frontend rodam ao mesmo tempo, cada um num subagente e num worktree próprio; `docs` vem antes; a revisão final e os testes unitários, depois dos dois;
- achado grave em uma trilha para as duas.

Para voltar, `parallel = false` (sprints já planejadas em paralelo precisam ser replanejadas). **Experimental:** ainda não foi testado de ponta a ponta.

## Receitas por tipo de projeto

| Tipo | Comando do bootstrap | Ajustes |
|---|---|---|
| **Web completo** (API + painel) | `--repo backend="API" --repo frontend="Painel"` | padrão: `forge-ux` → `forge-design` → `forge-run` |
| **Só API / serviço** | `--repo backend="API"` | `sprint.tracks = ["docs","backend"]`; `[design] tool = "nenhum"` |
| **Só frontend / site** | `--repo frontend="Site"` | tire `contrato` de `[gates]` se não houver API |
| **Com componentes extras** (agente local, gateway, mobile) | `--repo backend=… --repo frontend=… --repo agent="Agente local"` | cada extra vira trilha com o próprio nome; descreva a ordem no README da sprint |
| **Um repositório só** (monorepo) | `--repo app="Aplicação"` | a trilha é `app`; use pastas internas por área e cite-as na ADR de organização |
| **Jogo** (ex.: Godot, código dentro do próprio repositório) | adoção (`/forge-adopt`) ou bootstrap sem `--create-repos` | `[[repos]]` com `path = "game"`; `sprint.tracks = ["docs","jogo"]`, `branch_pattern = "feat/{sprint}"` (uma branch por sprint), `contract_format = "nenhum"`, `[gates]` sem `contrato`, `[design] tool = "nenhum"` (a UI é código); `--stack godot` libera `godot` e `flatpak run` |
| **Documentação/pesquisa, sem código** | pule `--create-repos` e deixe `repos` vazio | use discovery, ADRs e épicos; ignore `forge-run` |

Direto pelo script (o `/forge-bootstrap` faz o mesmo depois de conversar com você):
```bash
python3 .claude/skills/forge-bootstrap/scripts/personalize.py \
  --name acme-tarefas --org minha-org --user "Seu Nome" \
  --repo backend="API de tarefas" --repo frontend="Painel web" --stack node --create-repos
```
`--dry-run` mostra o que seria escrito, sem alterar nada. O script nunca sobrescreve uma pasta de repositório que já existe.

## 5. Quando algo dá errado

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| O agente não enxerga `../X-backend` | diálogo de confiança não aceito | abra o `X-docs` interativamente e aceite; no modo não interativo use `--add-dir` |
| `/forge-run` pede aprovação a cada comando | workspace não confiável ou ferramenta fora do `allow` | aceite a confiança da pasta; libere a ferramenta em `permissions.allow` (o `/forge-doctor` aponta) |
| `STATUS.md` não bate com o que você vê | alguém editou à mão | `python3 .claude/skills/forge-status/scripts/forge_status.py --write` |
| `/forge-sprint` recusa aprovar | PRD não aprovado, ADR obrigatória sem `Aceito` ou épico `em definição` | `forge_status.py --gate SPRINT` lista cada pendência e o comando |
| Prontidão FAIL ou CONCERNS | ciclo, trilha fora de ordem, ADR sem `Aceito`, sem DONE WHEN, task acima de `max_task_kb`, tela sem task de desenho | `python3 .claude/skills/forge-sprint/scripts/readiness.py --sprint Snn` lista cada item |
| `[forge-guard] …` ao editar ou commitar | o guard barrou algo que o fluxo proíbe | siga o caminho indicado na mensagem; só desligue com `FORGE_GUARD=off` se a regra não se aplica |
| `/forge-run` para sozinho | nada mais roda sem decisão (paradas de task juntas) ou parada geral: GRAVE que inviabiliza o resto, segredo, a mesma task negada duas vezes | leia `sprints/Snn/revisoes/` e o diário `_bmad-output/forge/Snn/execucao.md`; decida e rode `/forge-run Snn --retomar --decisao "<texto>"` |
| `precommit_check.py` disse "arquivo alheio" | configuração do Claude Code ou arquivo já mudado antes da task no índice | tire do índice; se é mesmo da task, `--permitir <arquivo>` |
| `precommit_check.py` bloqueou | possível segredo ou arquivo proibido | variável de ambiente e `.env.example`; falso positivo de fixture: `forge-allow-secret` num comentário da linha |
| O loop não começa (saída 4) | ferramenta não instalada, tela sem link ou repositório sem escrita | resolva o que a mensagem diz; `/forge-design Snn` na conversa para as telas |
| `task.py fechar` recusa | teste sem verde no último commit, revisão final ou roteiro de teste faltando | rode o que falta; aceitar sem verde é decisão sua (`--aceitar`) |
| Task de ação humana trava a sprint | não é execução de código | marque a task `externo` |
| Skills divergentes entre `.claude`, `.agents` e `.cursor` | edição em só uma cópia | edite `.claude/skills/` e rode `python3 tools/sync-skills.py` |

## 6. Mantendo o template

- Mudanças nas skills vão em `.claude/skills/`; depois `python3 tools/sync-skills.py` replica para `.agents/skills/` e `.cursor/skills/` (`--check` só confere).
- **O template não tem CI.** Antes de cada push na `main`: `python3 tools/check-template.py`, os testes de cada skill (`scripts/tests/`) e `python3 tools/smoke-e2e.py` (ponta a ponta sem IA: bootstrap, status, doctor, upgrade, guard e prontidão).
- Mudou algo? Entrada no [changelog](changelog.md) e `.claude/forge-version` novo. Projetos já criados não se atualizam sozinhos: `/forge-upgrade`.
- Créditos e licenças de terceiros: [NOTICE.md](../../NOTICE.md).

## Qual skill usar

| Quero… | Use |
|---|---|
| Planejar o projeto do zero (brief + PRD) | `/forge-discovery` |
| Ajustar um ponto do PRD ou do brief já aprovado | `/forge-discovery` (modo atualizar: pergunta só o que mudou) |
| Decidir stack, contrato, testes, qualidade, arquitetura | `/forge-adr` |
| Definir identidade visual e comportamento da interface | `forge-ux` |
| Desenhar ou redesenhar uma tela | `/forge-design` (`superficie <nome>`) |
| Registrar uma reunião e o que ela muda | `/forge-meeting` |
| Revisar as decisões sensíveis antes de produção | `/forge-hardening` |
| Tirar de um projeto antigo o que trava a autonomia | `/forge-purge` |
| Pesquisar mercado, domínio ou tecnologia | `forge-deep-recon` |
| Ouvir vários papéis sobre uma decisão | `forge-party-mode` |

## Projeto que já existe (adoção)

`/forge-adopt` encaixa o forge num projeto em andamento sem reescrever nada:
1. `adopt.py scan` (só leitura) e leia o relatório.
2. `install` em branch própria (`--dry-run` antes): instala skills, hooks e configuração sem sobrescrever; acrescenta ao `forge.toml` existente só as seções que faltam; troca o motor `_bmad/` (cópia do antigo em `_bmad-output/forge/adopt/_bmad-antigo`).
3. Leia as propostas numeradas em `_bmad-output/forge/adopt/propostas.md` (ADRs retroativas `Proposto`, status dos épicos, `CLAUDE.md` dos repositórios, limpeza de skills antigas) e decida item a item.
4. `adopt.py verify` e `/forge-status`.

Épicos distantes recebem `roadmap` para não travar o portão; sprints antigas (`Snn.md`) ficam como histórico e a próxima usa número livre. Sprint legada em curso pode ser migrada para `sprints/Snn/`; a prontidão mostra o que ajustar.

## Diagnóstico e fila de decisões

- `/forge-doctor` (`doctor.py`): confere o ambiente e diz o que corrigir, inclusive ferramentas, seções novas do `forge.toml` e arquivos que todo agente lê e cresceram demais (`CLAUDE.md` acima de 6 KB, `decisions/README.md` acima de 15 KB). Para o `CLAUDE.md`, `forge-doctor/scripts/claude_md.py plano` lista as seções e `mover --secao … --palavras … --aplicar` leva uma para `docs/regras/`, lida só pelas tasks que citam as palavras-chave.
- `forge_status.py --fila`: tudo que espera uma decisão sua (paradas, ADRs propostas, sprint planejada, propostas de reunião).
- **Primeiro uso:** abra `claude` interativo na pasta do docs e aceite o diálogo de confiança. Sem isso, o modo não interativo ignora permissões e hooks e o `/forge-run` para pedindo aprovação.

## Atualizar um projeto com o template novo

```bash
git clone https://github.com/forgewind/bmad-forgewind /tmp/forge-template
python3 /tmp/forge-template/.claude/skills/forge-upgrade/scripts/upgrade.py --template /tmp/forge-template          # plano
python3 /tmp/forge-template/.claude/skills/forge-upgrade/scripts/upgrade.py --template /tmp/forge-template --apply --forge-toml --prune
python3 tools/sync-skills.py && python3 tools/check-template.py
```

Use o `upgrade.py` do template novo (o do projeto pode não conhecer as opções recentes). `--forge-toml` só **acrescenta** seções e chaves novas ao `forge.toml`, com valores padrão para você revisar; o plano lista em `padroes_antigos` as chaves que ainda têm o padrão de uma versão anterior (ex.: `auto_max_lines = 40`) e `--novos-padroes` troca só essas; `--prune` apaga as skills que o template removeu (e as pastas que ficam vazias). O que você alterou num arquivo do template depois do último upgrade é listado e fica como está (`--force` sobrescreve).
