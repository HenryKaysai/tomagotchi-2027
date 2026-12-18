---
name: forge-purge
description: 'Torna autônomo um projeto que já usa o forge: converte lacunas e decisões provisórias nos registros novos, põe forge.toml e CLAUDE.md no modelo atual, substitui ADRs que impõem bloqueio e gera a sprint que tira os bloqueios do código, com um plano aprovado uma vez. Use quando o usuário disser "forge purge", "limpar as lacunas", "desmontar os bloqueios" ou quando o forge-status apontar lacunas antigas.'
---

# Forge — Purge (do modelo antigo ao autônomo)

Comunique-se em pt-BR. O modelo antigo parava o desenvolvimento por lacuna, decisão provisória, tema jurídico e bloqueio
"de produção". Esta skill desmonta isso de uma vez. Ela **decide** (pelo produto, com pesquisa quando o tema é sensível) e
**registra**; não pergunta item por item. O usuário aprova **um** plano e, no fim, vê o resultado.

Uso: `/forge-purge` · `--dry` (só o inventário e o plano) · `--sem-codigo` (não procura bloqueios no código).

## 0. Pré-condições

- Forge **0.26 ou mais novo** no projeto (`.claude/forge-version`). Mais velho: pare e diga para rodar `/forge-upgrade` antes.
- Árvore git limpa no docs e nos repositórios de código. Crie a branch `chore/purge` no docs (a partir da `main`).
- Nenhum loop do `forge-run` rodando (`loop.py --sprint <Snn> --status` da sprint aberta).

## 1. Inventário (só leitura)

`python3 .claude/skills/forge-purge/scripts/purge.py scan` e, para o detalhe, `--json`. Ele traz: lacunas abertas por
destino sugerido, sprints abertas com `## Lacunas aceitas`/`## Decisões provisórias` e tasks pendentes da trilha `testes`,
o que falta no `forge.toml`, regras do `CLAUDE.md`/`AGENTS.md` que travam, ADRs aceitas que **parecem** impor bloqueio e
os bloqueios no código dos repositórios irmãos (padrões `fail-closed`, recusa em produção, consentimento obrigatório, LGPD
que lança erro). Para cada ADR listada, leia a seção Decisão e confirme se ela **de fato** impõe bloqueio (o padrão
pega "proibida" de organização de código, por exemplo); as que não impõem saem do plano. Também lista o que o modelo
0.27 tira: **testes que não são unitários** (banco, integração, e2e, estresse), **workflows de CI** (só os de deploy ficam)
e **telas antigas** `.fig`/`.pen` (vão para o Claude Design). Leia ainda `epics/README.md` e as sprints para saber o que
falta para o **MVP** (o produto funcionando no fluxo principal).

## 2. Plano (uma aprovação)

Grave `_bmad-output/forge/purge/plano.md` com `assets/plano.md` e mostre ao usuário o resumo em tabela:
- **Lacunas** (N): quantas vão para cada destino (decididas pelo agente, `sensivel`, `cliente`, `pre-producao`, sprint de purge);
- **Sprint aberta**: o que acontece com `Lacunas aceitas`, `Decisões provisórias` e as tasks pendentes da trilha testes
  (as provisórias viram registros; as tasks de testes viram testes dentro da sprint de purge ou saem, com o motivo);
- **forge.toml** (`purge.py toml` mostra o diff), **CLAUDE.md/AGENTS.md** (as linhas que saem e a seção *Autonomia* que entra);
- **ADRs** que serão substituídas e o que a ADR nova diz em uma linha;
- **Código**: bloqueios por repositório, que a sprint de purge desmonta;
- **Testes e CI**: os testes pesados que saem (o que eles cobriam e importa vira teste unitário) e os workflows removidos;
- **Telas**: as que vão para o Claude Design antes de serem arquivadas;
- **MVP**: os UCs que faltam para o MVP e o recorte das próximas (no máximo 2) sprints que o fecham.
Uma pergunta (AskUserQuestion): **aplicar tudo** (recomendado) · **aplicar sem a sprint de purge** · **ajustar** (o usuário
diz o quê; refaça o plano). Com `--dry`, pare aqui.

## 3. Aplicar

Na ordem, comitando ao fim de cada passo na `chore/purge` (`chore(purge): …`):

1. **Registros.** Os três arquivos nascem vazios pelo `registros.py` na primeira gravação; nada a fazer antes.
2. **Lacunas, uma por uma, em lotes.** `purge.py lacunas --json --de 1 --ate 40` (e assim por diante). Cada lote vai a um
   subagente (até 4 em paralelo) com este pedido: "Para cada lacuna, decida pelo **produto** e pelo que o PRD, os UCs, as
   ADRs e o código já mostram, do jeito correto, sem a opção 'mais simples'. Tema jurídico, LGPD, segurança ou regulação:
   pesquise com `forge-deep-recon` antes de decidir. Devolva um JSON por lacuna: `lacuna`, `destino`, `funcionalidade`
   (`Épico/UC › funcionalidade`), `decisao`, `porque` (o que acontece se estiver errado, concreto), `fonte`, `reverter`.
   Destinos: `decidida` (decisão técnica ou de produto comum: registre só no mapa), `sensivel` (decisão tomada em tema
   sensível), `cliente` (só o cliente responde: diga a opção adotada), `pre-producao` (só advogado, custo aprovado ou
   contrato resolve), `sprint` (precisa de código ou de teste para fechar), `descartada` (não faz mais sentido, diga por
   quê). Nada fica aberto e nada bloqueia." Grave em `_bmad-output/forge/purge/decisoes-<lote>.json` e aplique com
   `purge.py aplicar --arquivo …`. Decisão `decidida` que muda um documento (PRD, UC) entra como edição nesse documento
   no mesmo commit; mudança que muda o formato do produto **não** é decidida aqui: vai como `cliente` com a recomendação.
3. **Sprint aberta.** Converta cada linha de `## Decisões provisórias` com `registros.py add` (sensível ou cliente,
   conforme o tema) e apague as seções `## Lacunas aceitas` e `## Decisões provisórias` do README da sprint, deixando a
   seção `## Decisões tomadas pelos agentes` do modelo novo. Tasks pendentes da trilha testes: o que testa algo da
   própria sprint vira item do DONE WHEN da task de código correspondente; o resto vai para a sprint de purge.
   Sprints fechadas ficam como estão (histórico).
4. **Arquivar.** `purge.py arquivar --aplicar` move `docs/lacunas.md` (e o arquivo e as decisões das lacunas) para
   `docs/arquivo/`, ao lado do mapa `lacunas-convertidas.md`. Ele recusa se sobrou lacuna aberta sem destino. Troque os
   links para `lacunas.md` nos documentos vivos (PRD, épicos, README) pelos registros novos (`grep -rln 'lacunas.md'`).
5. **forge.toml:** `purge.py toml --aplicar`. **CLAUDE.md e AGENTS.md:** tire as regras listadas no inventário (base legal
   em todo requisito, "vira lacuna", proibições de produção) e acrescente a seção *Autonomia* do `CLAUDE.md` do template;
   regra de domínio que continua verdadeira (o que é dado sensível, quem pode ver o quê) fica, reescrita como regra de
   produto, sem mandar parar nem bloquear.
6. **ADRs.** Para cada ADR confirmada no passo 1, `forge-adr` cria a ADR nova que a substitui, **aceita**: "a regra X vale
   em produção atrás de `ENFORCE_COMPLIANCE`; no desenvolvimento, a funcionalidade roda inteira", com a ligação para a
   decisão sensível correspondente. Em lote, sem party mode: o usuário já aprovou o plano.
7. **Sprint de purge** (se aprovada). Gere `sprints/Snn/` (próximo número) pelo formato do `forge-sprint`
   (`assets/sprint-purge.md` como README), com:
   - uma task por repositório com bloqueio (`purge.py codigo`): desmontar cada bloqueio listado (`arquivo:linha`), pondo a
     verificação atrás da flag única `ENFORCE_COMPLIANCE` (lida da configuração, desligada no desenvolvimento) ou
     removendo-a quando a ADR nova diz que não existe; os testes que esperavam o bloqueio passam a testar os dois estados da flag;
   - as tasks que vieram das lacunas `sprint` e das tasks de testes do passo 3;
   - **testes**, uma task por repositório: apagar os testes listados como pesados (banco, integração, e2e, estresse,
     Testcontainers e a configuração deles: compose de teste, fixtures de banco), escrever os unitários do que importava e
     tirar do `CLAUDE.md` do repositório os comandos que sumiram;
   - **CI**, uma task por repositório com workflow: apagar os workflows de teste e manter (ou criar, só se o projeto já
     faz deploy por CI) apenas o de envio para o servidor/VPS, sem etapa de teste pesado;
   - **telas** (task de docs, `forge-design migrar`): cada `.fig`/`.pen` vira artifact no Claude Design, indexado em
     `design/telas.md`; só depois de todas migradas os originais vão para `legado/design/`;
   - a task final de docs `(roda por último)`: rodar `purge.py codigo` e `purge.py scan --sem-codigo` e conferir **zero**
     bloqueio fora da flag, zero lacuna aberta, `forge.toml` sem achados, zero teste pesado, nenhum workflow de teste, zero
     tela antiga fora de `legado/`; o que sobrar vira task de correção.
   Depois da sprint de purge, rode `/forge-sprint` para a sprint que **fecha o MVP** (o recorte aprovado no plano).
   Marque a sprint `aprovada` (o usuário aprovou o plano) e rode `forge_status.py --write`.

## 4. Fim

Mostre em até 8 linhas: lacunas convertidas por destino, decisões sensíveis criadas, ADRs substituídas, bloqueios no código
por repositório, a sprint de purge e o próximo passo (`/forge-run Snn` da sprint de purge, depois a sprint que estava
aberta). Push/PR da `chore/purge` só com o OK do usuário.

## Regras

- Decide e segue: nenhuma lacuna fica aberta, nenhuma vira pergunta, salvo a que muda o formato do produto (vai como `cliente`).
- Não apaga história: lacunas e mapa ficam em `docs/arquivo/`; sprints fechadas e ADRs antigas ficam como estão.
- Não mexe em código fora da sprint de purge: o código muda pelo `forge-run`, com revisão.
