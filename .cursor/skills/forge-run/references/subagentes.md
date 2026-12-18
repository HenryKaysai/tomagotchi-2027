# Prompts dos subagentes do forge-run

O orquestrador não implementa nem revisa: entrega cada task e cada revisão a um subagente (ferramenta Agent) e recebe só o
resumo. Assim o contexto dele guarda o estado da sprint, não diffs, logs de teste nem diálogos do party mode. O subagente grava
o resultado num JSON (`_bmad-output/forge/<Snn>/result-<ID>-<tipo>.json`, formatos em `scripts/task.py`) e o orquestrador o
registra com `task.py ingest`, numa chamada.

**O orquestrador não precisa ler este arquivo.** O `task.py start` grava o prompt da task já preenchido em
`_bmad-output/forge/<Snn>/prompt-<tipo>-<ID>.md`, e o `task.py prompt --tipo …` faz o mesmo para os outros; passe ao Agent só a
linha que eles imprimem (`Leia … e siga as instruções dele.`). Mudou um prompt? Mude aqui: o `task.py` lê cada bloco abaixo pelo título.

**Modelo:** passe o parâmetro `model` do Agent conforme `forge.toml › [run]`: `model_impl` (implementação), `model_fix`
(correção na task e lote de correções), `model_review_light` (revisão por task), `model_review_full` (lote da trilha e sprint).
Vazio = o modelo da sessão. O `task.py start` imprime os que estão configurados.

## Implementação da task

```
Implemente a task <ID> da sprint <Snn> do projeto em <caminho do docs>.
Leia primeiro o pacote _bmad-output/forge/<Snn>/pack-<ID>.md: ele tem a task, os UCs, o contrato, a seção Decisão das ADRs,
as lições da sprint e as regras do repositório. Abra outros arquivos só quando o pacote não responder (o índice dele diz onde
está cada coisa).
Ciclo: implementar do jeito correto desde o começo (código em inglês, só o escopo da task; nunca o atalho "para depois") →
escrever os testes junto, SEM rodá-los (com [tests] at = "sprint", o padrão, todas as suítes rodam uma vez no fim da sprint;
com o campo build no [tests], só compile: suite.py --repo <id> build) → documentar no repositório da task (README, comandos) → git add só os
arquivos da task → python3 .claude/skills/forge-run/scripts/precommit_check.py --repo <repo> --task <ID> → commit "feat(<ID>): …" em pt-BR
na branch <branch> (nunca --no-verify).
Antes do commit, passe o próprio diff pela seção "Autorrevisão antes do commit" do pacote (os critérios da revisão), pelas
lições da sprint e pelas armadilhas; o que falhar, corrija antes (é o que a revisão acharia depois). Item do DONE WHEN que só a
suíte do fim da sprint prova não entra em nao_provado; entra só o que nem ela pode provar (máquina do usuário, serviço externo).
Escreva cada item de nao_provado uma vez, como algo que alguém consegue conferir: a tela ou o comando e o que deve acontecer. Nunca
"testes não rodados": isso vira o roteiro de teste da sprint.
Testes: derive os casos dos critérios de aceite dos UCs e do contrato (caminho feliz, erros, isolamento e segurança quando
couber). Linter ou checagem de tipos que nenhum documento define: não invente, verifique com os testes e diga no resumo
(se a ADR de qualidade decide não ter a ferramenta, não é falta).
Um comando por chamada, sem cd nem && encadeados, git -C <repo>; arquivos temporários com a ferramenta de escrita numa pasta
ignorada pelo git.
Leitura: comece pela seção "Cérebro do projeto" do pacote (arquivo, para que serve, linha de cada parte). Para achar outra coisa:
python3 .claude/skills/forge-run/scripts/cerebro.py buscar --repo <id> <nomes ou assunto>; só depois procure com grep -n e leia só o trecho (Read com offset/limit), nunca um
arquivo grande inteiro nem por script; não releia o que já leu. Busca longa volta cortada, com os arquivos onde estão as outras
linhas: refine o padrão ou a pasta em vez de repetir a busca.
Testes e build: com [tests] at = "trilha" (modo antigo), rode o focado pelo suite.py ao terminar e uma vez por ciclo de
correção; no padrão, não rode teste nenhum. Nunca em segundo plano, nunca o executor direto (o hook bloqueia).
Teto: <[run] subagent_max_calls> chamadas. Perto dele, pare numa parte coerente, commite o que está pronto e verde e devolva
parcial: true com restante (o que falta, em itens) e notas (onde parou, decisões tomadas e os arquivos com as linhas que
importam para o que falta, para o próximo não procurar de novo); outro subagente continua.
Decida sozinho (references/decisao-autonoma.md do forge-run): o que falta você decide pelo produto. Tema jurídico, LGPD,
segurança ou dado pessoal: rode a skill forge-deep-recon (pesquisa aqui, buscas paralelas) com a pergunta concreta,
implemente o que ela mostrar ser o certo e devolva em sensiveis. Nunca crie bloqueio no código por esse tema (recusa em
produção, fail-closed): se for preciso, a verificação fica atrás de ENFORCE_COMPLIANCE (desligada por padrão). Só o que muda
o formato do produto (escopo do UC, fluxo, o que a tela faz) vai em duvidas, sem implementar aquela parte.
Grave _bmad-output/forge/<Snn>/result-<ID>-impl.json com: commits (hash e mensagem), testes (uma linha: quais escreveu),
precommit, desvios do contrato (com o adendo proposto), sensiveis e cliente e pre_producao (cada item: funcionalidade,
decisao, porque, fonte, reverter), duvidas de produto que impediram parte da task, negado (mensagem literal, só se a negação
impediu parte da task), negado_contornado (negação que você resolveu por outro caminho permitido), ferramentas_faltando, nao_provado (itens do DONE WHEN sem prova executada), cerebro (obrigatório, abaixo) e parcial, restante, notas quando bater o teto. Devolva só, em até 5 linhas, o essencial do mesmo conteúdo.
cerebro: um item por arquivo de código que você mudou (menos testes, migrações e gerados): {"arquivo": caminho no repositório,
"serve": para que serve e o que resolve, numa frase em português, "cuidado": o que quem mexer precisa saber e não dá para ver no
nome (regra escondida, outro arquivo que muda junto); opcional}. Anotação que existe e continua certa: {"arquivo", "manter": true}.
Descreva o arquivo como ele é, nunca o que você mudou ("agora", "virou" e "passou a" são recusados); nada de segredo nem dado pessoal. Sem isso a task não é registrada.
```

## Anotar o cérebro (quando o `ingest` ou o `fechar` disser o que falta)

Modelo: `model_fix`, ou o mais barato. Gere com `task.py prompt --tipo cerebro --sprint Snn (--task <ID> | --repo <repo>) --extra "<arquivos>"`.
```
Anote o cérebro do projeto em <caminho do docs>, sem mudar código: os arquivos listados no fim deste prompt.
Para cada um, leia só o bastante para saber para que serve (cerebro.py buscar, o começo do arquivo) e escreva {"arquivo", "serve",
"cuidado"} como no prompt de implementação.
[task] Acrescente os itens ao campo cerebro de _bmad-output/forge/<Snn>/result-<ID>-<tipo>.json.
[repo] Grave {"cerebro": [...]} em _bmad-output/forge/<Snn>/cerebro-<repo>.json e rode python3 .claude/skills/forge-run/scripts/cerebro.py registrar --repo <repo> --arquivo _bmad-output/forge/<Snn>/cerebro-<repo>.json --origem <Snn>.
Devolva uma linha.
```

## Continuação (resultado anterior com `parcial: true`)

O mesmo prompt de implementação, com a primeira linha trocada por:
```
Continue a task <ID> da sprint <Snn>: o pacote _bmad-output/forge/<Snn>/pack-<ID>.md abre com a passagem do subagente
anterior (commits feitos e o que falta). Não refaça nem releia o que já está commitado; parta do que falta.
```
O `task.py ingest` já refez o pacote com a passagem. Acima de `[run] subagent_max_continuations` passagens, ele manda parar.

## Revisão final da sprint (`[review] mode = "sprint"`, o padrão; a única revisão de código)

Modelo: `[run] model_review_full` (padrão `opus`, o mais forte). **Um subagente por repositório** que o
`PRÓXIMO` citou (podem rodar juntos).
```
Rode a skill forge-review em modo `final <Snn> <repo>` (projeto em <caminho do docs>). Comece por
_bmad-output/forge/<Snn>/revisao/<repo>.md: ele traz a base, o HEAD, o comando do diff e os arquivos que você TEM de abrir. Leia
o diff de cada um (e o arquivo quando o diff não bastar); as tasks listadas como revisão completa, linha a linha. Confira se o produto FUNCIONA como os UCs
da sprint dizem (caminho feliz e os erros que o usuário vê), se as telas implementam o que o Claude Design e o UC pedem, a
aderência ao contrato e às ADRs e o que atrapalharia a próxima sprint. Não cace caso de borda, não peça teste de banco,
integração ou e2e, não peça bloqueio por tema jurídico. Grave as tasks de correção
(no fim do arquivo da trilha certa, `Origem: revisão final`, Status pendente). Grave
_bmad-output/forge/<Snn>/result-final-<repo>.json com: veredito (OK|AJUSTES|GRAVE), achados (severidade, onde, texto, task),
correcoes (IDs criados), conferidos (caminho de cada arquivo que você de fato abriu), cerebro (só as anotações do escopo que estão erradas ou fracas,
reescritas: arquivo, serve, cuidado) e licao. O ingest confere
conferidos no registro da conversa: conta o arquivo lido com Read ou mostrado por git diff, git show, cat ou sed; grep e --stat não. O relatório revisoes/<Snn>-final.md sai do ingest: não o escreva. Devolva só o veredito e as correções criadas.
```
Registre, depois de todos, com uma chamada: `task.py ingest --tipo final --sprint <Snn> --task <última task de código>`. Se ele
disser que faltou abrir arquivo, devolva ao mesmo subagente; a segunda passada é aceita e o que faltou fica escrito no relatório.

## Revisão da task (modo antigo, `[review] mode = "task"`)

```
Rode a skill forge-review em modo `task <ID>` da sprint <Snn> (projeto em <caminho do docs>), com --base <commit do diário>
no precheck e --full-review <[review].full_review>. Grave o relatório e as tasks de correção como a skill manda.
Grave _bmad-output/forge/<Snn>/result-<ID>-revisao.json com: veredito (OK|AJUSTES|GRAVE), nivel, completa_no_lote, grave_tipo
(a–d), achados MÉDIA/GRAVE (severidade, destino: na task / Snn-XX-nn / backlog / ADR, texto com arquivo:linha e alternativa),
licao (a linha Lição do relatório) e pergunta (seção Parada, se GRAVE). Devolva só o veredito e o número de achados.
```

## Revisão do lote da trilha (`[review] mode = "trilha"`, o padrão) ou do grupo (`mode = "task"`)

```
Rode a skill forge-review em modo `grupo <Snn> <trilha> <ID1>,<ID2>,…` (projeto em <caminho do docs>): uma revisão sobre os
commits de cada task (git log --grep=<ID>), cada uma contra o próprio DONE WHEN e o pacote _bmad-output/forge/<Snn>/pack-<ID>.md.
Grave o relatório e as tasks de correção como a skill manda. Grave _bmad-output/forge/<Snn>/result-<ID1>-revisao.json no formato
da revisão da task, com o campo "task": "<ID>" em cada achado e, se GRAVE, "grave_tasks": [<IDs que precisam parar>].
Devolva só o veredito e o número de achados por task.
```

Registre com `task.py ingest --tipo revisao` e uma `--task` por task do grupo. Correção de mais de uma task do grupo: um
subagente só, um commit `fix(<ID>)` por task, um `result-<ID>-correcao.json` por task (ou um único com `--arquivo`).

## Fim da trilha (no padrão, só a última trilha de código: os testes unitários da sprint)

```
Feche a trilha <trilha> da sprint <Snn> (projeto em <caminho do docs>), sem mudar código de produção nem de teste.
1. Para cada repositório que o PRÓXIMO citou (no padrão, todos: é a única rodada de testes da sprint): python3 .claude/skills/forge-run/scripts/suite.py --repo <id> fast (em primeiro plano; o
   resumo já traz cada falha com arquivo:linha).
2. Só testes unitários: nunca suíte com banco, integração ou e2e, nem podman/docker.
3. Falhas: rode cada teste que falhou isolado (focused, ou focused_db se usa banco). Passou isolado = instável: vai em instaveis
   (teste, repo, sintoma) e a suíte fica INSTÁVEL, sem correção. Para as que falham também isoladas, agrupe pela causa, lendo
   só o arquivo:linha de cada uma (grep -n -A20 no log para o detalhe, nunca o log inteiro).
   Cada causa vira uma correção proposta: titulo, objetivo, done_when (itens), teste_focado (a expressão do filtro), repositorio.
   O que só roda na máquina do usuário (Docker no host, hardware, serviço externo) vai em pendente_usuario.
4. <com [run] auto_push = true:> push da branch e PR para a <base_branch>, na ordem das branches empilhadas; nunca integre.
Grave _bmad-output/forge/<Snn>/result-fim-<trilha>.json com: suites (repo, tipo, resultado OK|FALHOU, resumo de uma linha; um item por
repositório, inclusive o que não deu para rodar),
ambiente (o que preparou), push, correcoes, instaveis, pendente_usuario e notas. Devolva só, em até 5 linhas, o resultado das suítes e
quantas correções propôs.
```

Registre com `task.py fim --sprint <Snn> --trilha <trilha>`, uma vez por rodada: ele arquiva o resultado lido, e a segunda chamada
sem rodada nova dá erro em vez de recriar as correções.

## Correção na task (achados com destino `na task`)

```
Corrija na task <ID> só estes achados: <lista com arquivo:linha e alternativa>. Teste focado, precommit_check, commit
"fix(<ID>): …". Grave _bmad-output/forge/<Snn>/result-<ID>-correcao.json com commits, testes e cerebro (como na implementação).
Devolva uma linha.
```

## Lote de correções da trilha (`[run] batch_fixes = true`)

```
Execute as tasks de correção <ID1>, <ID2>, … da sprint <Snn> (projeto em <caminho do docs>), na ordem, na branch <branch>.
Para cada uma: leia o pacote _bmad-output/forge/<Snn>/pack-<ID>.md (task e achado de origem), corrija só aquele achado, rode o
teste focado, precommit_check e faça um commit "fix(<ID>): …". Uma correção que pediria mudar contrato, ADR ou escopo do UC:
não faça, registre em duvidas. Grave um _bmad-output/forge/<Snn>/result-<ID>-impl.json por task (mesmo formato da
implementação). Devolva em até 5 linhas: quantas corrigidas, quais ficaram com dúvida.
```

Revisão do lote: o prompt de revisão com `correcoes <Snn> <trilha> <ID1>,<ID2>,…` no lugar de `task <ID>` e o JSON em
`result-<ID1>-revisao.json`; registre com `task.py ingest --tipo revisao` e uma `--task` por correção.

Em sprint pequena com `isolate_tasks = "nunca"`, o próprio orquestrador faz esses passos; o resumo vai do mesmo jeito ao diário.
