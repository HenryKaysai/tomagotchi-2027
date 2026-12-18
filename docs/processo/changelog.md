# Changelog do template forge

Versão atual em `.claude/forge-version`. `/forge-upgrade` mostra a versão do projeto e a do template.

## 0.31.1
- **Purge sem falsos positivos.** O inventário não conta mais como bloqueio: links e nomes de arquivo de ADR, "dependência proibida" de arquitetura, cookie `Secure` e configuração de ambiente, erro de validação ou de não encontrado, e gatilhos de auditoria das migrações. Conta ambiente que recusa (`IsProduction()` com `throw`/`return 403`) e ADR que proíbe em produção, sem consentimento ou com dado real.
- **Workflow de teste reconhecido.** URL com "releases" e comentário não fazem um workflow virar deploy; o que roda testes é de teste, e o que publica imagem (registro, `cosign`, `packages: write`) é de deploy.
- **Upgrade:** o aviso de OpenPencil só aparece com arquivo `.pen`/`.fig` em `design/` ou `[design] tool = "open-pencil"`; telas exportadas não contam.

## 0.31.0
- **Cérebro do projeto.** `cerebro.py` (novo) põe no pacote de cada task os arquivos mais ligados a ela, com para que servem, o cuidado que pedem e a linha de cada parte, e responde buscas (`buscar`). O mapa sai do código na hora; as anotações ficam em `docs/cerebro/<repo>.json` e somem da vista quando o arquivo muda.
- **Atualização obrigatória.** Cada arquivo de código mudado precisa de anotação no resultado da task. Cobram: o hook `forge_cerebro.py` (`SubagentStop`, novo), o `task.py ingest` e o `task.py fechar`. A revisão final recebe as anotações e corrige as erradas.
- **Arquivos que mudam juntos.** O pacote lista os arquivos que o histórico do git mostra mudando junto com os da task. Em 55 tasks já feitas do consultório, o pacote passou a mostrar 59% dos arquivos que a task de fato mudou (37% sem o histórico; 30% no pacote antigo).
- **Cérebro dentro do grep.** Busca longa de subagente vem com para que servem os arquivos que mais aparecem nela.
- **Medido por sprint.** O `uso.md` ganha a seção "Cérebro do projeto": buscas, consultas, releituras e quanto do que foi editado o pacote já mostrava.
- **Medido antes de entrar.** Três tarefas reais da S28 do consultório, com o cérebro ainda sem anotações e já contando o custo de escrevê-las: 20% menos tokens de entrada, 9% menos chamadas e custo 6% menor, diferença que ainda cabe na variação entre rodadas (2 com, 3 sem, por tarefa). Com o histórico e o grep, nova rodada nas mesmas tarefas: custo igual ao do forge sem cérebro (diferença menor que a variação entre rodadas). O ganho em custo ainda não está provado; a seção do `uso.md` responde na próxima sprint. O CodeGraph, testado nas mesmas tarefas, não mostrou ganho que pagasse a dependência externa.
- **Prompts prontos.** O `task.py start` grava o prompt do subagente já preenchido em `_bmad-output/forge/<Snn>/prompt-*.md`, e o `task.py prompt --tipo …` faz o mesmo para revisão final, fim de trilha, correção, continuação e cérebro. O orquestrador passa ao Agent uma linha e não lê mais o `subagentes.md` (13,7 mil caracteres, o arquivo de skill mais relido na S28: 28 vezes).
- **Auditoria das skills.** Regras do modelo antigo corrigidas: ADR de testes só com unitários, `paralelo.md` sem suíte com banco nem parada por contrato, `block` do kanban sem esperar o usuário, doctor avisando de suíte com banco que sobrou, revisão sem os modos e formatos antigos. As descrições das skills, que entram em toda conversa, caíram de 11,9 mil para 8,4 mil caracteres.
- **Estado da sprint no git.** O diário (`execucao.md`), a passagem e o fechamento de cada sprint passam a ir para o git (bloco `# forge:estado` do `.gitignore`): a sprint pode ser retomada em outra máquina. O resto do `_bmad-output/` continua fora. O `/forge-upgrade --apply` acerta o `.gitignore` do projeto e tira as linhas antigas que escondiam tudo.
- **Limpeza no fechamento.** O `task.py fechar` apaga o temporário das sprints já fechadas (pacotes, prompts, resultados, diffs e logs de teste antigos); ficam o diário, a passagem e o fechamento.
- **Modelo antigo fora do código.** Saíram dos scripts o OpenPencil (`Pen frames`, `design/exports`, `tools/design/op.py`), a etapa de UX com validação visual e o `/forge-ux-operator`, e a checagem morta de lacunas na prontidão. O template não cria mais `docs/lacunas.md` nem as pastas `design/exports`, `referencias` e `telas`; projeto antigo com lacunas segue lido até o `/forge-purge`.
- **Projeto novo mais enxuto.** O bootstrap apaga `legado/` e as cópias das skills que a equipe não usa: `--espelhos codex,cursor|codex|cursor|nenhum`, gravado em `forge.toml › [project] mirrors`, que o `tools/sync-skills.py` respeita.
- **Upgrade automático.** `/forge-upgrade` roda `upgrade.py --tudo`: baixa o template do GitHub (`forge.toml › [template]`), passa a vez para o script do template quando ele é mais novo, recusa template mais velho que o projeto, aplica arquivos, forge.toml, hooks e `.gitignore`, refaz as cópias, a fase e o diagnóstico, e lista o que o agente ainda faz (regras que faltam no `CLAUDE.md`, arquivo alterado no projeto, `legado/`, `_bmad-output` versionado, `/forge-purge`, commit).
- **Ligar num projeto que já existe:** na primeira vez, o script do template: `python3 <clone>/.claude/skills/forge-upgrade/scripts/upgrade.py --project-root . --template <clone> --tudo`; depois, só `/forge-upgrade`. `[run] brain = false` desliga.

## 0.30.0
Subagentes mais leves. Na S28 do consultório eles foram 79% da entrada do run, e cada linha que uma busca traz é relida em todas as chamadas seguintes.
- **Busca limitada.** `forge_grep.py` (hook `PostToolUse`, novo) corta a saída de `grep`, `rg` e `git grep` dos subagentes em `[run] subagent_grep_max_chars` (4000) e diz onde estão as linhas que faltaram. Na S28, isso tiraria 39% do texto das buscas.
- **Subagentes menores.** `[run] subagent_max_calls` passa de 60 para 40. Quem para no teto deixa nas `notas` os arquivos e as linhas que importam, para o próximo não procurar de novo.
- **Upgrade dos hooks.** `upgrade.py --hooks` acrescenta ao `.claude/settings.json` os hooks que faltam, sem mudar o que existe; o plano e o `/forge-doctor` avisam.

## 0.29.0
- **A revisão final é conferida no registro.** `leitura.py` (novo) lê a conversa do revisor e vê que arquivos ele de fato abriu; declarar em `conferidos` não basta, e `grep` ou `--stat` não contam. O que faltar volta uma vez e depois fica escrito no relatório, que também diz se a conferência veio do registro ou só da declaração.
- **Roteiro de teste.** `roteiro.py` (novo) junta as notas `não provado`, sem as repetidas e sem "testes não rodados" (na S28 do consultório, 66 viram 45), e o fechamento escreve `sprints/Snn/roteiro-de-teste.md`: até 10 passos na tela e 5 no terminal, com o resultado esperado. O `task.py fechar` não fecha sem ele quando algo ficou sem prova.
- **Documentação em dia.** O `fluxo.md` descreve o fluxo atual: saíram a trilha de testes, a etapa de UX, o `[ux]`, o OpenPencil, o contrato interrogado e a promoção com CI. O `/forge-sprint` deixou de pedir teste de integração e e2e no DONE WHEN, e o `/forge-bootstrap` de oferecer o OpenPencil.

## 0.28.0
O run para menos e fecha com prova. Na primeira sprint real com a 0.27 (S28 do consultório) o loop parou 8 vezes por permissão e 2 pelo limite de uso, a revisão final não abriu o diff, 5 correções nasceram repetidas e a sprint fechou com a suíte de um repositório sem rodar.
- **Permissões do loop.** Cada conversa recebe `--permission-mode` (`[run] loop_permission_mode`, padrão `acceptEdits`), as pastas dos repositórios e as ferramentas da stack na chamada. `ambiente.py` (novo) confere ferramentas, telas e repositórios, e testa a escrita com uma conversa curta antes de começar (`loop_probe`). Negação resolvida por outro caminho é só nota; para tudo só a mesma task negada duas vezes.
- **Limite de uso da conta.** O loop espera a hora em que ele volta e continua (`loop_wait_limit_h`, padrão 6).
- **Revisão final com cobertura.** Um subagente por repositório, com a lista dos arquivos que ele tem de abrir (`escopo.py`, novo; `[review] final_max_files`); os das tasks com `Revisão: completa` entram sempre. Arquivo não aberto devolve a revisão uma vez, e o relatório, gerado pelo `task.py`, diz o que ficou de fora.
- **Fechamento por script.** `task.py fechar` só marca `fechada` com tasks feitas, revisão final e suíte verde no último commit de cada repositório mudado, ou com o aceite do usuário. Ferramenta fora do PATH (`~/.cargo/bin` e outras) é encontrada.
- **Sem correção repetida.** `task.py fim` arquiva o resultado lido e recusa registrá-lo de novo; a correção vai para a trilha do repositório dela.
- **Telas antes do loop**, na conversa com o usuário: o loop não tem o servidor de artifacts e não começa com tela sem link.
- **Adendo de contrato.** O hook aceita acréscimo numa seção de adendo do contrato fechado; mudar o que já estava escrito continua barrado.
- **Repositórios e branches.** `Repositório` aceita id ou nome, e trilhas próprias dão a branch certa (`feat/S28-exames-agent`, não `feat/S28-ea`; sprint já começada com o nome antigo continua nele).
- **Métricas.** Leem a revisão final, separam correção da revisão e dos testes, apontam as repetidas e contam commits por id ou nome do repositório.
- **Commit sem arquivo alheio.** `precommit_check.py --task <ID>` barra configuração do Claude Code e o que já estava mudado antes da task (`--permitir` libera pelo nome).

## 0.27.0
Foco no produto funcionando e na experiência de uso: MVP em até 2 sprints, só testes unitários, uma revisão final e telas no Claude Design, sem validação visual.
- **MVP em até 2 sprints.** O `/forge-epics` marca cada UC como `MVP` ou `pós-MVP` e corta até o MVP caber em 2 sprints. O `/forge-sprint` planeja a 1ª com o fluxo principal de ponta a ponta e a 2ª completando o MVP; em projeto andando, a próxima sprint fecha o MVP. Sem teto de tasks (`[sprint] max_tasks = 0`).
- **Sem caça a casos de borda.** Saiu o interrogatório do contrato (`interrogar-contrato.md`, agora em `legado/`). Critério de aceite: caminho feliz e os erros que o usuário vê. A autorrevisão e a revisão não pedem borda.
- **Uma revisão só, no fim da sprint**, com o modelo mais forte (`[review] mode = "sprint"`, `[run] model_review_full = "opus"`): `forge-review final Snn` e `task.py ingest --tipo final`. As correções rodam num lote sem nova revisão. `mode = "trilha"`/`"task"` continuam disponíveis.
- **Só testes unitários**, uma rodada no fim da sprint, depois da revisão final. Nada de suíte com banco, integração, e2e ou estresse: as chaves `db`, `focused_db`, `db_up` etc. saíram do `[tests]`. `references/testes.md` no lugar de `testes-banco.md`.
- **Sem CI de testes.** CI só no envio para o servidor/VPS (`[ci] deploy_only = true`).
- **Telas no Claude Design** (`[design] tool = "claude-design"`). O `/forge-design` cria um artifact do tipo Design por superfície (pelo `guide` com `intent: "design"` e `create_from_type`) e indexa em `design/telas.md`; o frontend implementa a partir dele. Sem validação visual: o visual é revisado pelas pessoas. `forge-design migrar` leva `.fig`/`.pen` antigos para o Claude Design.
- **Para `legado/`:** `forge-ux-operator` (etapa de UX com operadores fictícios), `tools/design` (OpenPencil, lint, comparação de telas), o SKILL antigo do `forge-design` e o plano do OpenPencil. 23 skills.
- **`/forge-purge` também:** acha testes que não são unitários, workflows de CI e telas antigas (`purge.py scan`); o `purge.py toml` tira `[ux]`, a suíte de banco e o OpenPencil e põe `review mode = "sprint"`, `design = claude-design`, `ci deploy_only`; a sprint de purge apaga os testes pesados, deixa só o workflow de deploy, migra as telas para o Claude Design antes de arquivar e aponta a sprint que fecha o MVP.

## 0.26.0
O forge decide pelo produto e não para por legislação. No consultório, 221 de 247 lacunas estavam abertas (24 jurídicas, 15 de custo, 121 de decisão), e bloqueios de "produção" impediam testar o próprio programa.
- **Decisão autônoma** (`forge-run/references/decisao-autonoma.md`, no lugar de `decisao-provisoria.md`). Detalhe técnico: do jeito correto desde o começo, sem perguntar. Tema jurídico, LGPD, segurança ou dado pessoal: o agente pesquisa com `forge-deep-recon`, implementa o que for correto e registra. Só para por pergunta que muda o formato do produto, cobrança real, segredo ou perda de dados. Mudança de contrato ou ADR não para: adendo ou ADR nova e segue. Sem teto de decisões (`[run] provisional_max = 0`) e sem confirmação no fechamento.
- **Registros no lugar das lacunas.** `forge-discovery/scripts/registros.py` mantém `docs/decisoes-sensiveis.md` (DS-nnn), `docs/perguntas-ao-cliente.md` (PC-nnn) e `docs/pendencias-pre-producao.md` (PP-nnn). O subagente devolve `sensiveis`, `cliente` e `pre_producao` no JSON; o `task.py ingest` grava. Nada bloqueia: a prontidão da sprint ignora lacunas, o `forge-status` deixa de listar lacunas bloqueantes e provisórias e mostra só a contagem. O fechamento informa quantas decisões a sprint tomou e, acima de `[run] hardening_hint` (15), sugere `/forge-hardening`.
- **Nenhum bloqueio no código por tema sensível.** Nada de recusa em produção ou `fail-closed`: o que só vale em produção fica atrás da flag única `ENFORCE_COMPLIANCE`, desligada no desenvolvimento. A revisão não pede bloqueio; segurança vira MÉDIA com correção; GRAVE fica para perda de dados e decisão que inviabiliza o resto.
- **Testes uma vez por sprint** (`[tests] at = "sprint"`, padrão). A task escreve os testes e não os roda; o fim das trilhas não roda suíte; no fim da última trilha de código, todas as suítes rodam uma vez, e cada falha vira correção. Sem trilha de testes: `sprint.tracks` padrão é `docs, backend, frontend`, e o `forge-ux-operator` continua. `at = "trilha"` volta ao modo antigo.
- **Revisão uma vez por trilha** (`[review] mode = "trilha"`, padrão). A task fica `feito` e entra na fila; quando a trilha acaba, uma revisão do lote inteiro. `mode = "task"` volta ao modo antigo.
- **Loop pergunta e retoma.** Quando o loop para esperando você, abre uma janela com `claude "/forge-run Snn --retomar"`, que faz as perguntas em caixa de diálogo, grava as respostas e põe o loop de volta (`[run] loop_ask`).
- **CLAUDE.md**: seção *Autonomia*; sai a regra "todo requisito registra base legal, retenção e auditoria".
- **`/forge-hardening`** (nova): quando o usuário quiser, agrupa os registros abertos por funcionalidade (`hardening.py`), um subagente por grupo explica cada decisão sensível conferindo o código, o usuário decide em lote (manter, mudar, advogado) e sai `docs/hardening/AAAA-MM-DD.md` com o checklist de pré-produção (inclusive ligar `ENFORCE_COMPLIANCE`). Nunca bloqueia nada.
- **`/forge-purge`** (nova): leva um projeto do modelo antigo ao autônomo. `purge.py scan` faz o inventário (lacunas por destino, sprints abertas com provisórias, `forge.toml`, `CLAUDE.md`, ADRs que impõem bloqueio, bloqueios no código); o usuário aprova um plano; subagentes decidem cada lacuna em lotes (`purge.py aplicar`), o modelo antigo vai para `docs/arquivo/`, `purge.py toml --aplicar` ajusta o `forge.toml`, ADRs novas substituem as de bloqueio e sai a sprint de purge, que põe os bloqueios atrás de `ENFORCE_COMPLIANCE` e confere que não sobrou nenhum (`purge.py codigo` sai com 0).

## 0.25.0
- **Loop ao vivo.** Cada conversa do loop roda com `--output-format stream-json`, e o `loop.log` ganha uma linha por passo: scripts do forge com o `PRÓXIMO` e o resultado dos testes, subagentes (`◆`) e o que eles rodam (`↳`), e a resposta final. A saída crua fica em `loop/<…>-conversaN.jsonl`.
- **`loop.py --acompanhar` numa janela própria.** O quadro da sprint e o log ao vivo, com cores; o `--detach` abre essa janela sozinho (`[run] loop_terminal = "auto"`: o terminal da máquina, no host quando dentro de um distrobox; `"nunca"`; ou um comando com `{cmd}`; `--sem-terminal` não abre). Fechar a janela não para o loop; quando o loop para, a janela mostra o motivo e espera um Enter.

## 0.24.0
- **Loop por padrão.** `[run] loop = true` (padrão, também sem a chave): `/forge-run Snn` numa conversa grava a `--decisao` se houver, inicia `loop.py --detach` e encerra; a sprint roda em segundo plano, uma conversa nova a cada corte de sessão, com aviso quando precisa de você. `/forge-run Snn --aqui` roda na conversa, como antes; as conversas do loop recebem `--aqui --autonomo` (sem ninguém para responder, a parada grava as perguntas na passagem e encerra).
- **`loop.py --detach | --status | --parar`.** Segundo plano separado do terminal e da conversa (`loop.log`, `loop.pid`, um loop por sprint), situação com o fim do log, e encerramento. Cada volta roda sem as variáveis da conversa de origem (`CLAUDECODE`, `CLAUDE_CODE_*`).

## 0.23.0
Na S26 do consultório, de 47 h de janela, 7,9 h foram de trabalho: o resto foi pausa esperando alguém retomar ou responder.
- **Loop sem você.** `forge-run/scripts/loop.py --sprint Snn` roda `claude -p "/forge-run Snn --retomar"` numa conversa nova a cada corte de sessão, até a sprint precisar de você (ou fechar, ou uma volta não mexer no diário, ou `--max-sessoes`). O `task.py` grava o sinal em `_bmad-output/forge/Snn/proximo.json`: `retomar` no fim do lote, no fim da trilha e na conversa grande; `parar` no teto de provisórias, no GRAVE geral, quando nada mais roda sem decisão e na trilha que só o usuário roda.
- **Aviso quando para.** `forge-run/scripts/notify.py` e `forge.toml › [notify]`: área de trabalho por padrão (`notify-send`, ou o do host num distrobox), comando próprio ou celular pelo ntfy. O `task.py` avisa a cada `parar`; o loop avisa quando encerra por outro motivo. `FORGE_NOTIFY=off` desliga.
- O teto de contexto mede a conversa atual pelo `CLAUDE_CODE_SESSION_ID` quando o Claude Code o informa.

## 0.22.0
Menos testes, medidos nos logs do `suite.py` do consultório (1 a 5/12, S25 e S26): cerca de 260 min, dos quais 121 min em 163 rodadas focadas do backend, cada uma recompilando (mediana de 31 s de rodada para 14 s de teste); 38 rodadas numa task só (teste de corrida rodado várias vezes); 17 rodadas vindas da revisão; e a suíte rápida rodando os mesmos testes que a com banco.
- **Compila uma vez.** `[tests.<id>] no_build` (no .NET, `--no-build`): o `suite.py` guarda a impressão do código (HEAD + mudanças não commitadas) da última rodada que compilou e, com o código igual, acrescenta a opção e não recompila.
- **`--repeat N`.** Teste de corrida em várias rodadas numa chamada: compila uma vez, roda N vezes e responde "N de N rodadas passaram" (com o resumo da primeira que falhou).
- **Orçamento de rodadas por task.** O prompt pede o focado ao terminar e uma vez por ciclo de correção; o `suite.py` avisa a partir da 4ª rodada desde o início da task (`[tests] focused_budget`, padrão 3); o `uso.md` ganha a coluna de rodadas de teste e minutos por task, com ⚠ acima de 6.
- **Revisão sem rodar testes.** O `forge-review` usa o resultado registrado no diário; suspeita vira achado com o teste a escrever.
- **Fim de trilha sem suíte rápida redundante.** A rápida só roda nos repositórios sem `db` (`[tests] fast_with_db = false`, padrão), porque a com banco do fim da sprint roda os mesmos testes; sem nada a rodar, o `PRÓXIMO` manda `task.py fim --vazio`, sem subagente.

## 0.21.0
Ajustes medidos na S25 e na S26 do consultório (0.19.0): 5,2 M e 4,2 M de entrada por task (12,2 M na S23), mas 37 provisórias, 5 paradas pelo teto e 16 retomadas na S26.
- **Contrato interrogado no planejamento.** O `/forge-sprint` manda um subagente listar o que o contrato não decide (regra na criação e na alteração, limites e paginação, versão, efeito de desativar, dados de fora, erros, permissão, campos; `forge-sprint/references/interrogar-contrato.md`); as respostas vão para `## Decisões de borda` do contrato. A prontidão dá CONCERNS sem a linha `Interrogado em`. Metade das provisórias da S26 e três paradas de task eram lacunas do contrato.
- **Testes de banco por task e banco pelo `suite.py`.** Tipos novos em `[tests.<id>]`: `focused_db` (só as classes de banco da task), `db_up` (sobe o banco e espera; roda sozinho antes de `db` e `focused_db`) e `db_down`. Na S26, testes de banco novos ficaram "não provados" e uma task parou "sem PostgreSQL"; na S25, um `podman rm` negado parou o run.
- **Corte de sessão pelo contexto.** `[run] orchestrator_max_context` (padrão 160 mil): acima, o `task.py start` não começa a task (`--forcar` ignora) e o `ingest` corta a sessão depois da task. Lê a conversa mais recente do projeto em `~/.claude/projects`. O fechamento manda planejar a próxima sprint numa conversa nova. Na S25, o run começou numa conversa de planejamento com cerca de 200 mil e foi a 366 mil.
- **Teste instável e nova rodada só do que falhou.** O subagente de fim da trilha roda isolado cada teste que falhou; o que passa isolado vai em `instaveis` (backlog, sem correção). Depois das correções, o fim da trilha roda de novo só as suítes que falharam (`fim-<trilha>.json`). Na S25, a bateria do frontend rodou três vezes por testes instáveis.
- **Medição.** As provisórias aceitam `decisao`, `adotado` e `escolha` além de `opcao` (o diário mostrava "adotado:" vazio); "suíte completa" sai do `nao_provado`; o fechamento grava `sprints/Snn/uso.json` e o `--comparar` usa o gravado (ou as tabelas do `uso.md`) quando as sessões da sprint já sumiram do disco, como aconteceu com a S24.

## 0.20.0
- **Suíte com banco só no fim da sprint.** Nova chave `[tests] db_at = "sprint"` (padrão): por task, só o `focused`; no fim de cada trilha de código, só o `fast`; o `db` roda uma vez, no fim da última trilha de código, para todos os repositórios com `db`, e de novo só quando as correções que ele criar acabarem. O `suite.py` recusa `db` sem `--final` (saída 5), e o `PRÓXIMO` do `task.py` só pede a suíte com banco no fim da última trilha. `db_at = "trilha"` mantém o comportamento anterior (no fim de cada trilha). Nenhuma task exige a suíte com banco no DONE WHEN; a autorrevisão e a revisão não a tratam como prova que falta.

## 0.19.1
- **`forge-kanban` 0.12.0** (tag `v0.12.0`): o painel pega os projetos registrados com o servidor rodando, sem reiniciar, e um projeto que ainda não clonou (acesso não liberado) não derruba o servidor: ele tenta de novo sozinho. O `register` não mudou. `[kanban] version` e `install` passam para 0.12.0; no projeto, `/forge-upgrade` lista os dois em `padroes_antigos` e `--novos-padroes` troca (depois, reinstale com o `install`).

## 0.19.0
- **Autorrevisão antes do commit.** O pacote de toda task de código leva `forge-run/references/autorrevisao.md`: os critérios em que a revisão mais achou MÉDIA na S24 (linha do DONE WHEN sem prova executada, ramo de erro sem teste pelo caminho real, regra de ADR aplicada pela metade, contagem velha na documentação), mais segurança, contrato e teste que confere o critério. O que o subagente não pôde provar volta em `nao_provado`: o `task.py` grava no diário e a revisão o trata como MÉDIA quando não depende só da máquina do usuário. Na S24, 52% das tasks foram de correção.
- **Fim da trilha num subagente.** O `PRÓXIMO` do fim da trilha manda um subagente preparar o ambiente de teste, rodar a suíte completa, agrupar as falhas por causa e, com `auto_push`, fazer push e PR; `task.py fim --sprint Snn --trilha <trilha>` lê `result-fim-<trilha>.json`, grava as suítes, cria as tasks de correção no arquivo da trilha, para no que só o usuário pode rodar e, com tudo verde, grava a passagem e manda encerrar. Na S24, o orquestrador subiu contêiner, diagnosticou falhas e escreveu tasks por heredoc no fim da trilha de testes.
- **`[tests]` faltando à vista.** `task.py start` avisa, uma vez por sprint e repositório, quando o repositório da task não tem `[tests.<id>]` (sem prioridade baixa, sem resumo das falhas, sem o bloqueio do hook). O consultório rodou sprints assim com o aviso só no doctor.
- **`usage.py --comparar S23 S24`.** Tabela por task de várias sprints (tasks e correções, entrada do orquestrador e dos subagentes, chamadas, maior contexto, chamadas acima de 150 mil, subagentes acima de 200 mil) com a variação da última para a primeira. O fechamento a usa quando há sprint anterior medida.

## 0.18.0
Ajustes medidos na S24 do consultório, primeira sprint na 0.17.0: por task, 57% menos tokens de entrada que a S23 (orquestrador −61%, subagentes −55%), só 1 subagente acima de 200 mil (eram 10) e maior contexto do orquestrador em 237 mil (era 367 mil).
- **Fim de trilha pelo `task.py`.** Quando a última task de uma trilha de código fica `feito`, o `PRÓXIMO` diz `fim da trilha` com o que falta (lote, se alguma task ficou `completa no lote`; suíte completa; push com `auto_push`) e manda gravar a passagem e encerrar. Na S24, uma sessão atravessou as trilhas de frontend e testes inteiras (138 chamadas, 75 acima de 150 mil).
- **Revisão em grupo aceita `Origem`.** As três tasks de revisão automática da S24 tinham `Origem` (falha de suíte, backlog, revisão) e o grupo nunca disparou. Correção da revisão continua no lote de correções, que não passa pelo grupo.
- **Teto de provisórias conferido.** `task.py ingest --tipo impl` conta as provisórias desde a última parada do teto; acima de `[run] provisional_max`, é parada geral com todas juntas. A S24 teve 22 com teto 6, sem parada.
- **`uso.md` por task sem sobreposição.** O subagente conta para a task do próprio prompt (`+N` = lote) e a chamada do orquestrador, para a última task iniciada. Antes, a janela do diário se estendia com eventos tardios (o lote registrado na BE-01) e atribuía subagentes à task errada.
- **Resumo de falhas do dotnet em português.** `Com falha`, `Mensagem de erro:` e `:linha N` também viram `✗ nome — mensagem (arquivo:linha)`.

## 0.17.0
- **Sessão do orquestrador em lotes.** `[run] orchestrator_max_tasks` (padrão 8; 0 desliga): depois de N tasks feitas desde a última retomada, com mais tasks na trilha, o `task.py ingest` grava a passagem e o `PRÓXIMO` manda encerrar e seguir com `/forge-run Snn --retomar` numa conversa nova. Antes, a fatia era só por trilha; na S23 do consultório o orquestrador fez 1005 chamadas e uma sessão chegou a 367 mil tokens de contexto.
- **Revisão em grupo.** `[review] group_light` (padrão 3; 1 desliga): a task cujo precheck dá revisão automática ou leve, sem `Origem`, `Telas`, `Revisão: completa` nem caminho sensível, entra em `grupo-revisao-<trilha>.json` e o run segue para a próxima task; quando o grupo enche ou a trilha acaba, **um** subagente revisa todas (`forge-review grupo Snn <trilha> <IDs>`, relatório `<ID1>-grupo.md`). Os achados citam a task (`"task"`), e só as citadas vão à correção; GRAVE para só as de `grave_tasks`. O `next_tasks.py` mostra as tasks da fila à parte.
- **Falhas de teste resumidas.** O `suite.py` mostra, quando falha, uma linha por teste: `✗ nome — mensagem (arquivo:linha)`, até 10, com o caminho relativo ao repositório (dotnet test, pytest, vitest, jest, go test, cargo test e erro de compilação). O fim do log só aparece quando o formato não é reconhecido.

## 0.16.0
- **Teto por subagente, com passagem.** `[run] subagent_max_calls` (padrão 60): perto do teto, o subagente commita o que está pronto e devolve `parcial: true` com o que falta; `task.py ingest` grava `_bmad-output/forge/Snn/handoff-<task>.md`, refaz o pacote com a passagem no topo e indica um subagente de continuação, que começa com contexto limpo. Acima de `subagent_max_continuations` (padrão 3) passagens, é parada: a task é grande demais. Na S23 do consultório, 10 subagentes passaram de 200 mil tokens de contexto, um deles com 199 chamadas.
- **Arquivos prováveis no pacote.** `context_pack.py` lista os arquivos alterados pelos commits que citam as tasks de que esta depende, a task de origem (correções), a própria task (continuação) e os mesmos UCs, para o subagente começar por eles em vez de procurar.
- **Testes e build sempre pelo `suite.py`.** Novo tipo `build` (`[tests.<id>] build`). O `forge_guard.py` bloqueia, com sprint `em execução`, o executor chamado direto (`dotnet test`, `npm test`, `pytest`, `dotnet build`…) quando o `[tests]` já o cobre; exceção pontual com `_bmad-output/forge/allow-direct-tests`, criado pelo usuário. O prompt proíbe teste em segundo plano esperado com `Monitor`.
- **Leitura econômica.** O prompt do subagente pede grep e trechos (Read com offset/limit), nunca arquivo grande inteiro nem leitura por script, começando pelos arquivos prováveis.
- **Subagentes no `uso.md`.** `usage.py` mostra os 10 subagentes mais caros da sprint (task, chamadas, chamadas de leitura, contexto máximo, entrada) e avisa os que passaram de 200 mil.

## 0.15.0
- **Menos chamadas no orquestrador.** `forge-run/scripts/task.py`: `start` grava início e base e monta o pacote numa chamada; `ingest --tipo impl|revisao|correcao` lê o JSON que o subagente gravou (`_bmad-output/forge/Snn/result-<ID>-<tipo>.json`) e registra commits, testes, precommit, desvios, provisórias, revisão, lição, `feito` ou parada de uma vez, terminando com `PRÓXIMO:`. O ciclo de uma task cai para cerca de 5 chamadas; cada uma reenviava o contexto inteiro do orquestrador (na S23 do consultório, 560 chamadas com 226 mil tokens de média numa sessão).
- **Menos correções na origem.** `docs/armadilhas.md` (seção por repositório e `## Todos os repositórios`, até 10 itens): o pacote leva as do repositório da task e o subagente confere o diff contra o DONE WHEN, as lições e as armadilhas antes do commit. No fechamento, as até 3 regras propostas viram armadilhas (`log.py armadilha --repo … --texto …`) em vez de crescer o `CLAUDE.md`.
- **Correções em lote.** `[run] batch_fixes = true` (padrão): as tasks de correção da trilha vão a um subagente só, com um commit por task e **uma** revisão (`forge-review correcoes Snn <trilha> <IDs>`, relatório `Snn-XX-correcoes.md`). A cadeia termina nela: só GRAVE ou MÉDIA de contrato, segurança ou dados pessoais vira nova correção.
- **Modelo por tipo de subagente.** `[run] model_impl`, `model_fix`, `model_review_light`, `model_review_full` (vazio = o modelo da sessão). `task.py start` mostra os configurados.
- **Medição mais limpa.** `usage.py` conta só as sessões que tocaram a sprint (`--todas-sessoes` desliga; `--filtro REGEX` troca), mostra as chamadas do orquestrador por task e aceita `--desde/--ate` para medir outros períodos, como o planejamento.
- **`CLAUDE.md` com regras sob demanda.** `forge-doctor/scripts/claude_md.py plano` lista as seções e o tamanho; `mover --secao … --palavras … --aplicar` leva a seção para `docs/regras/<slug>.md` e a registra na tabela `## Regras sob demanda`. O `context_pack.py` leva o arquivo só às tasks que citam alguma palavra-chave (`sempre` = todas). O aviso de tamanho do doctor aponta o comando.

## 0.14.0
- **Medir em vez de supor.** `forge-run/scripts/usage.py --sprint Snn` lê os registros do Claude Code (`~/.claude/projects/…`) na janela do diário e grava `sprints/Snn/uso.md`: tokens de entrada e saída do orquestrador e dos subagentes, contexto do orquestrador por sessão (máximo, médio, chamadas acima de 100 mil e de 150 mil) e tokens por task. O fechamento da sprint roda e mostra o resumo. Na S23 do consultório: o orquestrador chegou a 367 mil tokens de contexto numa sessão.
- **Upgrade traz chaves e padrões novos.** `upgrade.py --forge-toml` acrescenta também as **chaves** novas dentro de seções que já existem (antes, só seções inteiras). O plano lista `padroes_antigos` (chaves com o padrão de uma versão anterior, como `auto_max_lines = 40` e `isolate_tasks = "auto"`) e `--novos-padroes` troca só essas, mantendo o comentário.
- **Acervo menor.** `lacunas.py arquivar [--aplicar]` move as lacunas fechadas para `docs/lacunas-arquivo.md` (o próximo ID continua contando com elas). `forge-doctor` avisa quando arquivos lidos por todo agente passam do tamanho: `CLAUDE.md` (6 KB, também nos repositórios de código), `docs/lacunas.md` (60 KB) e `decisions/README.md` (15 KB).
- **Tasks curtas.** `forge-sprint`: a task cita UC, RF, ADR e contrato pelo ID, sem copiar o texto, e o DONE WHEN traz só o que vai além dos critérios de aceite do UC. `readiness.py` dá CONCERNS para bloco de task acima de `[sprint] max_task_kb` (padrão 3; 0 desliga).

## 0.13.0
- **Orquestrador magro.** O `forge-run` lê só o README da sprint (objetivo, escopo, lacunas aceitas, provisórias, lições), a passagem e o `next_tasks.py`; deixa de ler épicos, ADRs, contrato, arquivos de trilha inteiros e as revisões de todas as sprints anteriores (mais de 1 MB no consultório). `[run] isolate_tasks = "sempre"` por padrão; a revisão também roda num subagente; os dois devolvem até 15 linhas (prompts em `forge-run/references/subagentes.md`).
- **Pacote enxuto.** `context_pack.py` leva só a seção Decisão das ADRs (`--adr-full` para a ADR inteira), deixa o `CLAUDE.md` do docs só para task de docs, inclui as lições da sprint e o teto cai de 120 KB para 40 KB (S23-BE-01 do consultório: de 66 KB para 36 KB).
- **Testes com saída resumida.** `suite.py` grava o log em `_bmad-output/forge/tmp/tests/` e mostra só o resultado, os totais e as linhas de falha; `--full` mostra tudo.
- **Skills em camadas.** `forge-run/SKILL.md` de 28 KB para cerca de 11 KB; paradas, decisão provisória, testes com banco, telas e UX, modo paralelo, retomada e fechamento vão para `references/`. `forge-review` leva telas e os modos `lote` e `sprint` para `references/`; a revisão leve é uma passada sem transcrição do diálogo.
- **Lições da sprint.** O relatório de revisão ganha a linha *Lição*; o `forge-run` a grava em `## Lições da sprint` e o pacote das próximas tasks a leva, para a mesma correção não se repetir.
- **`forge-run/scripts/log.py`**: `evento` (diário, `Status` pelo `forge-kanban` ou no arquivo e `STATUS.md` numa chamada; recusa evento fora da lista), `licao` e `passagem`.
- **Fatias.** `[run] slice = "trilha"` (padrão): ao fim de cada trilha de código, o run grava `_bmad-output/forge/Snn/passagem.md` e encerra; a próxima trilha começa com contexto limpo (`--retomar`, que lê a passagem em vez do diário). `slice = "sprint"` segue direto.

## 0.12.0
- **Parada que não derruba a sprint.** `[run] stop_mode = "parcial"` (padrão): a parada de task (GRAVE dos tipos a a c, decisão faltando, mudança de contrato ou ADR, testes falhando, custo, exportação de telas) bloqueia só a task e as que dependem dela; o run segue com as independentes, inclusive da trilha seguinte, e apresenta todas as perguntas juntas quando nada mais roda. Parada geral continua encerrando na hora: GRAVE tipo (d), segredo ou dado real, trava da suíte com banco, mudança não commitada do usuário, segunda negação de comando, interrupção ou limite da máquina. `stop_mode = "total"` mantém o comportamento antigo.
- `forge-run/scripts/next_tasks.py`: lista as tasks executáveis, as que esperam decisão (dependência direta, transitiva ou correção da revisão de task bloqueada) e as que aguardam dependência; o fechamento espera tudo.
- `forge-review`: o GRAVE diz o tipo (a, b, c ou d) e a pergunta vai para a seção *Parada* do relatório, que o `forge-run` junta às outras.
- **Comando negado**: a primeira negação devolve a task a `pendente` e o run segue; a segunda para. Arquivos temporários numa pasta ignorada pelo git, sem `rm -rf`/`sed -i` encadeados. `forge-doctor` avisa dos repositórios cujos testes rodam fora do `suite.py`.
- **Sprints menores**: `[sprint] max_tasks` (padrão 20; correções, externas e o fechamento não contam). `readiness.py` dá CONCERNS acima do teto e o `forge-sprint` propõe dividir o escopo.

## 0.11.0
- **Lacunas decididas no planejamento.** `forge-sprint` ganhou a etapa 1b: levanta as lacunas abertas do escopo e as escondidas (o que o UC pede e o código ou os documentos não definem) e pergunta tudo de uma vez, em lotes, com a opção recomendada. `readiness.py` confere as lacunas abertas que citam UC, requisito ou task da sprint: bloqueante em UC ou task é **FAIL**; as listadas em `## Lacunas aceitas` no README saem da conta. Lê também o formato de tabela dos projetos adotados (âncora `<a id>`, coluna `Situação`, `Decidida`).
- **Decisão provisória no `forge-run`.** Falta de documento com decisão reversível, fora de segurança, dados pessoais, dinheiro real, cobrança e jurídico, e com padrão defensável não para mais a sprint: o executor decide, registra (lacuna `em parte`, `## Decisões provisórias` no README, diário `decisão` com `provisória:`) e segue. No fechamento, você confirma ou reverte todas de uma vez. `[run] provisional_decisions` (padrão `true`) e `provisional_max` (padrão 6). `forge_status.py --fila` lista as pendentes; `metrics.py` as conta.
- **Revisão completa por lote.** `[review] full_review = "lote"` (padrão): por task, no máximo revisão leve; as tasks que pediriam completa recebem uma só revisão completa no fim da trilha (`forge-review lote Snn <trilha>`, relatório `Snn-XX-lote.md`). `precheck.py --full-review lote` devolve `completa_no_lote`. `full_review = "task"` mantém o comportamento antigo.
- **Correção na própria task.** Achado MÉDIA pequeno e local (até `[review] inline_fix_max_lines`, padrão 30) tem destino `na task`: o `forge-run` corrige na hora, sem nova task de correção nem nova revisão.
- `auto_max_lines` passa de 40 para 120 (mais diffs pequenos com teste caem na revisão automática). Projetos existentes mantêm o valor do próprio `forge.toml`; ajuste à mão se quiser o novo.
- `context_pack.py` leva só as lacunas **abertas** que citam a task, mais as lacunas aceitas e as decisões provisórias da sprint; o `forge-run` deixa de ler o `docs/lacunas.md` inteiro.

## 0.10.0
- **Testes com banco sem derrubar a máquina local.** `forge.toml › [tests]` (opcional; vazio = comportamento de antes): `nice`, `max_workers`, `db_suite_lock` e, por repositório, `fast`, `db`, `focused` (`{filter}`) e `db_compose`.
- `forge-run/scripts/suite.py`: roda os testes com prioridade baixa e paralelismo limitado (`{workers}` e `FORGE_TEST_WORKERS`); a suíte com banco pega uma trava única da máquina (outros agentes e projetos esperam, nunca rodam em paralelo); `lock-status` mostra quem a segura. Uma chamada `python3`, sem `nice`/`flock` encadeados que parariam o run por permissão.
- `forge-run`: por task e nos ciclos de correção, só os testes focados (campo novo `Teste focado`); a suíte completa com banco roda uma vez no fim da trilha, pelo orquestrador; no modo paralelo, uma trilha por vez. O pacote de contexto do subagente traz "Testes nesta máquina".
- `forge-review` confirma suspeita só com o teste focado; `forge-sprint` põe o comando focado no DONE WHEN (a suíte inteira só na última task de código da trilha); `forge-adr` pergunta como o banco de testes é preparado (modelo pelo hash das migrações, unidade de isolamento) e o teto local; `forge-ux-operator` (`app.py up`) espera a trava e sobe o app com o mesmo `nice`; `forge-adopt` propõe o `[tests]`.
- `forge-doctor` confere prioridade, paralelismo e o limite de CPU e memória do contêiner do banco de testes (`db_compose`).
- Teste do doctor do kanban isolado do `~/.config` real.

## 0.9.0
- **Projetos conectados ao painel automaticamente.** `forge-upgrade --apply` e `forge-adopt install` acrescentam ao `AGENTS.md` o bloco do kanban (ou criam o arquivo) e, com o binário instalado, rodam `forge-kanban register --commit` e geram o `KANBAN.md`; o `forge-bootstrap` registra o projeto depois de criá-lo no GitHub. `--sem-kanban` pula.
- `forge-kanban` 0.11.0 (tag `v0.11.0`): registro `projects.toml` no repositório central; o `serve` clona e atualiza sozinho cada projeto registrado e segue a branch `feat/Snn-docs` da sprint em andamento; repositório central também por `FORGE_KANBAN_BOARDS` ou `~/.config/forge-kanban/config.toml`.
- `forge-doctor` confere o bloco do kanban no `AGENTS.md` e se o projeto está inscrito no painel.

## 0.8.0
- **`/forge-kanban`**: quadro das tasks pelo CLI `forge-kanban` (Rust, só biblioteca padrão, repositório privado `forgewind/forge-kanban`, tag `v0.1.0`). A verdade continua no `Status` dos arquivos da sprint: `next` diz a próxima task (dependências, ordem das trilhas, fechamento por último), `start`/`done`/`block` mudam só aquela linha e gravam `| Agente |`, `| Bloqueio |` e `sprints/Snn/historico-kanban.md`; `board --write` gera o `KANBAN.md`; `sync` envia a foto para `boards/<projeto>/` do repositório central; `serve` mostra todos os quadros numa página só de leitura para o servidor da empresa.
- `forge.toml › [kanban]` (`version`, `install`, `boards_repo`); `forge-doctor` confere a versão instalada; `forge-run` usa o quadro para as mudanças de estado quando instalado.
- `AGENTS.md` no template: Codex, Gemini e Cursor leem o `CLAUDE.md` e seguem o bloco "Tasks (forge-kanban)".
- Instalação do `forge-kanban` com `CARGO_NET_GIT_FETCH_WITH_CLI=true` (o fetch interno do cargo não usa a chave SSH do usuário e falhava com "failed to authenticate").

## 0.7.0
- **Projeto em repositório único** (ex.: jogo): `[[repos]]` aceita `path = "pasta"` (código dentro do repositório de documentação). `doctor`, `forge-status`, `readiness`, `context_pack`, `metrics` e o `verify` do adopt resolvem a pasta por ele; o `forge-run` usa uma branch só por sprint.
- **Sprint sem contrato:** `contract_format = "nenhum"` (sem API entre trilhas); a prontidão e o `forge-run` deixam de cobrar contrato.
- **Etapa de UX em jogo ou app nativo:** `[ux] driver = "jogo"` com `game_driver` (comando que captura e clica na janela real) e `operate_game.py` (o operador enxerga pela captura de tela); `app.py` ganhou `ready_cmd` (pronto quando o comando sai com 0, ex.: a janela existe). A etapa também roda quando o README da sprint marca `UX: sim`.
- `personalize.py --stack godot` (libera `godot` e `flatpak run`); receita "Jogo" no tutorial.
- `forge-adopt`: `--repo-path jogo=game` adota código dentro do próprio repositório; sem pastas irmãs com o prefixo, as vizinhas não entram mais como repositórios (antes, num projeto sem `-docs`, entravam projetos sem relação); stack `godot` detectada por `project.godot`; projeto sem motor recebe o `_bmad/` do template (antes ficava sem ele e o party mode não funcionava).

## 0.6.0
- **Pen.dev extinto.** Saem `forge-pen-telas`, `forge-pen-prompt`, `forge-pen-snapshot`, `forge-pen-sync` e `forge-frontend-pen`, o `design/pen-manifest.json` e os scripts de gráfico do Pen. Tudo passa pelo OpenPencil.
- `tools/design/frames.py`: exporta quadros de um `.fig` ou de um `.pen` antigo (sem app aberto) para `design/exports/<quadro>/`, com a janela por cima exportada à parte (o OpenPencil perde a posição absoluta do `.pen` na tela composta) e as limitações em `design-metadata.json`. Destravou as 7 tasks de tela da S20 do consultório quando o app do Pen não respondia.
- Tasks com o campo antigo `Pen frames` seguem funcionando: o `forge-run` exporta pelo `frames.py` e implementa como task de tela; o `context_pack` leva o HTML e os PNGs exportados.
- `capture.mjs` e `visual-diff.py` (captura Playwright e comparação com o PNG) foram para `tools/design/`; o catálogo de componentes e o ofício visual (WCAG AA, sinais de tela gerada, Frontend Design) para `forge-design/references/`. Gráficos passam a ser SVG no HTML.
- `forge-ux`: o override desenha as telas-chave pelo `draw.py` e leva os tokens com o `tokens.py`; nada de preparar `.pen`.
- `forge-genjutsu`: a base estática vem do export do OpenPencil (modo DESIGN AUTO); o `pen_cache.py` lê os ids do OpenPencil.

## 0.5.8
- **Componentes base:** `tools/design/components.py` transforma botões, campos e seletores iguais de uma tela em componente + instâncias (texto de cada um preservado), com o nome do `components` do DESIGN.md quando a cor casa (ex.: `button/primary`). O `draw.py` faz isso depois dos tokens (`--sem-componentes` pula). Vale dentro de cada `.fig`: biblioteca entre arquivos o OpenPencil 0.16 só publica pelo editor.
- **Sem CI no template:** o `check.yml` saiu (a cota do Actions não comporta e o template recebe push direto na `main`). A bateria (`check-template.py`, testes dos scripts e `smoke-e2e.py`) roda localmente antes de cada push; o `forge-upgrade` não instala nem rastreia mais o workflow.
- `forge-upgrade --prune` também remove as pastas que ficam vazias (antes, a pasta de uma skill removida continuava aparecendo na lista).

## 0.5.7
- **12 skills removidas** (não entravam em nenhuma etapa do fluxo): `forge-brainstorming`, `forge-idea`, `forge-project-context`, `forge-customize`, as 5 `forge-agent-*` e `forge-prd`, `forge-product-brief`, `forge-architecture`. Ficam 26.
- Os papéis do party mode (PM, Analista, Arquiteto, Dev, UX) continuam: vêm de `_bmad/config.toml › [agents.*]`, não das pastas de skill.
- PRD e brief passam a ter uma porta só: `/forge-discovery` no modo atualizar (o `forge-design`, o operador de UX e o legado do Pen apontam para ele). Decisão de arquitetura é ADR (`/forge-adr`).
- `forge-adopt` reconhece as skills legadas de PRD e de brief como cobertas pelo `forge-discovery` e as demais como removidas no forge; o marcador do motor passou a ser `_bmad/custom/forge-ux.toml`.
- Projetos existentes: `/forge-upgrade --apply --prune` apaga do projeto as skills que o template removeu.

## 0.5.6
- **Tokens do design no `.fig`:** `tools/design/tokens.py` lê o frontmatter do `DESIGN.md` (cores, raios, espaçamentos e tipografia) e importa como a coleção de variáveis `forge-tokens` (`import_design_tokens`), depois roda `lint --fix`, que liga às variáveis as cores iguais. O `draw.py` faz isso sozinho quando há `design/ux/DESIGN.md`; trocar a cor da marca passa a ser mudar a variável.
- `[ux] ready_urls`: o `app.py up` só dá o app como pronto quando o `app_url` **e** cada URL da lista respondem (no primeiro teste real, o painel respondia antes da API).

## 0.5.5
- **Segurança:** o log do operador (`steps.jsonl`) não grava mais o valor de campo de senha ou credencial, só a quantidade de caracteres (achado no primeiro teste contra um app real).
- `[ux] test_accounts` aceita uma lista de arquivos (e-mail num, senha noutro); a skill orienta esperar telas de "carregando" antes de concluir que travou.

## 0.5.4
- `[ux] start`/`stop`/`ready_timeout` e `forge-ux-operator/scripts/app.py up|down|status`: sobe o app (comandos em segundo plano), espera o `app_url` responder (só localhost) e derruba no fim; sem `start`, a skill propõe gravá-lo.
- `[ux] test_accounts`: as contas do operador vêm só do seed/fixture do projeto (fictícias); app com login sem esse arquivo é parada. A prontidão cobra `start`/`app_url` e `test_accounts`.
- `[ux] max_sessions` (6) limita o custo da rodada; `report.py --max-sessions` avisa quando passa.
- `--repetir-falhas`: `report.py --falhas` lista o que repetir; a rodada mais recente de cada persona × cenário vale e as anteriores aparecem na coluna **Antes**.
- `metrics.py` resume a etapa UX no `metricas.md` do fechamento (sessões, conclusão, achados, correções).
- `.gitattributes` no template (`*.fig`, `*.png` binários) e aviso no `doctor`; `forge-design` exporta PNG só da versão final (as voltas vão para `_bmad-output/`).
- Regra de branch do `[ci]` explícita: vale só para os repositórios de código; o docs usa `feat/Snn-docs` → `main`.
- Smoke e2e passa por referências, prontidão com `Telas`, métricas do operador, `metrics.py` e, com o OpenPencil instalado, desenho e foto.

## 0.5.3
- `context_pack.py`: task com `Telas` leva ao subagente as superfícies, os PNGs, o HTML exportado e o `DESIGN.md`/`EXPERIENCE.md`; a task **Desenhar telas** recebe a instrução de rodar `forge-design`.
- `precheck.py`: desenho de tela (`design/telas/`, `.fig`, `.pen`) e arquivos binários nunca caem em revisão automática (o diff não os mede).
- `forge-review`: como revisar telas (PNGs, estados × UCs, campos × contrato, `snapshot.py check`, lint de acessibilidade, captura × PNG); o UX entra na equipe sempre que há `Telas`.
- `readiness.py`: sprint com `Telas` precisa de task **Desenhar telas** que cubra as superfícies e de que as tasks de tela dependam; etapa UX prevista sem Playwright no frontend é CONCERNS.
- `forge-status`: etapa UX pendente, correções da UX em aberto, achado BLOQUEANTE e OpenPencil não instalado aparecem nas pendências da RUN.
- `forge-design`/`forge-sprint`/`forge-run`: o desenho fica no repositório de documentação (`design/telas/`, branch `feat/Snn-docs`).
- `forge-upgrade --forge-toml` acrescenta ao `forge.toml` só as seções novas do template; o plano avisa quando faltam; `forge-doctor` avisa; `forge-adopt` acrescenta ao instalar em projeto que já tem `forge.toml`.

## 0.5.2
- **`/forge-ux-operator`** e a **etapa ux** do `forge-run` (entre `frontend` e `testes`): personas e cenários dos UCs, operadores fictícios (um subagente por persona e cenário) usando o app rodando por Playwright, métricas de fricção, relatório em `sprints/Snn/ux/`, tasks `(correção da UX Snn)` e referências novas. BLOQUEANTE é parada.
- Driver do operador: `operator_server.mjs` (Chromium só em localhost, requisição externa bloqueada, observação textual numerada, log por passo) e `operate.py` (start, observe, click, fill, select, press, tab, goto, back, scroll, resize, shot, note, done, stop); `report.py` mede passos, tempo, ações sem efeito, voltas, erros de console/HTTP, alvos < 24 px e desistências.
- `forge.toml › [ux]` (`mode`, `max_personas`, `max_steps`, `app_url`); evento `ux` no diário da execução.

## 0.5.1
- **`/forge-design`** (skill curta, sem agente desenhista): consulta o banco de referências, escreve um HTML por superfície com seus estados, importa para `design/telas/<superficie>.fig` vinculado à task, roda o lint, exporta PNG e HTML+Tailwind e grava a foto JSON.
- `tools/design/`: `draw.py` (HTML com estados → `.fig` com vínculo `forge` por frame e lint `strict`), `handoff.py` (PNG 2x e HTML Tailwind por frame), `snapshot.py write|check` (foto JSON sem posição, para diff em PR), `refs.py search|add|list` (referências em Markdown com busca FTS5 sem acento; 14 referências base em `tools/design/referencias-base/`, as do projeto em `design/referencias/`).
- `forge-sprint`: tasks de frontend com tela ganham o campo `Telas` e uma task inicial **Desenhar telas**; `forge-run` usa `forge-design` nelas. Projeto no Pen continua com `Pen frames` e `forge-frontend-pen`.
- A etapa de UX (operador fictício) fica para a 0.5.2.

## 0.5.0
- **OpenPencil fixado em `tools/design/`** (início da troca do Pen.Dev, ver `docs/open-pencil-plano.md`): `package.json` com versão exata (0.16.0) e lockfile, wrapper `op.py` (`--install`, `--check`, `--mcp` e qualquer comando do `openpencil`), sem `npx`.
- `forge.toml › [design]` (`tool`, `version`, `source`); `forge-doctor` confere Node, instalação e versão; teste de integração (import de HTML, `pluginData`, PNG e HTML+Tailwind) no CI do template.
- Caminho com acento ou espaço (ex.: `Área de trabalho`): o OpenPencil 0.16.0 falha ao carregar o `canvaskit.wasm`; o `op.py` instala então em `~/.cache/forge-design/<versão>`.
- As skills do Pen continuam funcionando; ainda não foram trocadas (fases 0.5.1 e 0.5.2).

## 0.4.0
- **CI só na promoção `staging` → `dev`.** Task, trilha e PR de sprint para a `staging` não exigem nem esperam CI: o `forge-run` verifica só localmente e abre PR para a `base_branch`. O CI roda (e precisa estar verde) ao promover a `staging` para a `dev`; falha da promoção se corrige na `staging`.
- Nova seção `forge.toml › [ci]` (`base_branch = "staging"`, `promote_to = "dev"`). Projetos existentes: acrescente-a ao `forge.toml` (o `/forge-upgrade` não toca nesse arquivo).
- DONE WHEN não cita mais "CI verde"; `CLAUDE.md` e `repo-claude.md` trazem a regra nova.

## 0.3.2
- `readiness.py`: contrato "não fechado" não passa mais como fechado; tarefa `externo` fora da checagem de ordem; `n/a (motivo)` vale como requisito.
- `forge-status` mostra a prontidão da sprint ativa em FAIL como pendência.
- `forge-adr`: aceitar em uma gravação só. Transcrição: skill fina sobre o `forge-meeting` (padrão do consultório).

## 0.3.1
- `forge-sprint/scripts/readiness.py`: prontidão determinística (ciclos, ordem das trilhas, ADRs `Aceito`, DONE WHEN, placeholders, contrato); trilhas extras com código de duas letras; status `externo`.
- `forge-status` avisa quando a sprint existe com portões anteriores abertos; `forge-run` exige `--gate RUN` aberto.
- `forge-adopt`: migração de sprint legada orientada (resumir DONE WHEN, reagrupar por task), `[meetings] name_pattern`.

## 0.3.0
- `/forge-adopt`: adoção em projeto já em andamento (inventário só de leitura, instalação sem sobrescrever, propostas item a item); testado em cópia de um projeto real com 40 ADRs, 21 épicos e 4 repositórios.
- `forge-status`: status em prosa vira rótulo do vocabulário, épicos `roadmap`/`futuro`/`adiado`/`backlog` ficam fora do portão EPICS, aceita `briefing.md`, ignora ADR substituída, mostra sprints legadas e o próximo número livre, saída determinística.
- `forge-upgrade --exclude` (persistente no manifesto); `doctor` aceita `_bmad-output/forge/` no `.gitignore`.

## 0.2.0
- `/forge-doctor` (diagnóstico do ambiente), `/forge-upgrade` (atualiza o projeto com o template), `forge_status.py --fila` (decisões pendentes).
- `forge-run`: retomada com decisão, fim da cadeia de correções, parada por comando negado, métricas de tempo e isolamento.
- `personalize.py --stack` (permissões por stack); guard rails por hook; modo rápido do discovery.
- `forge-run`: sem prefixo `env VAR=` nos comandos de teste (`python3 -B`); permissões de ferramenta por stack (`--stack`).
- Smoke e2e no CI; versão do template em `.claude/forge-version`.
- `forge-meeting` robusto a arquivo fora do projeto, data parcial e afirmação sem origem.

## 0.1.0
- Primeira versão: bootstrap, discovery, ADR, épicos, sprint, run, review, status, meeting.
