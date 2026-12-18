---
name: forge-epics
description: 'Gera os épicos do projeto a partir do PRD e das ADRs aceitas, cada um como pasta epics/EP-nn-slug/ com README e casos de uso (UC), sem histórias e sem tasks, e confere se todo requisito foi coberto. Também atualiza e valida épicos existentes. Use quando o usuário disser "forge epics", "gerar épicos", "criar épico", "adicionar caso de uso", "validar cobertura dos requisitos" ou quando o STATUS.md indicar a fase EPICS.'
---

# Forge — Épicos e casos de uso

Comunique-se em pt-BR. **Não existem histórias neste fluxo.** O épico agrupa uma capacidade do produto e seus casos de uso;
quem transforma isso em trabalho é a sprint (`forge-sprint`), que cobre um ou mais épicos inteiros. Aqui não se geram tasks.

## Antes de começar

1. Leia `forge.toml`, `CLAUDE.md`, `STATUS.md`, `docs/produto/prd.md`, os registros de `docs/`, `decisions/README.md` e as ADRs aceitas.
2. **Pré-requisitos** (avise, mas deixe o usuário decidir se segue): PRD existe; as ADRs obrigatórias de `forge.toml › [gates]` (padrão: stack, organização dos repositórios, contrato, estratégia de testes e qualidade/ferramentas) estão `Aceito`. Sem isso, os épicos nascem com suposições: escreva-as no UC.
3. Modo pelo pedido: **criar** (não há épicos), **adicionar/atualizar** (há épicos; o pedido cita um deles ou um requisito novo) ou **validar** (só conferir cobertura, não escreve épico).

## Criar

1. **Recorte o MVP primeiro.** Marque cada UC como `MVP` (sem ele o produto não faz a coisa principal) ou `pós-MVP`. O MVP inteiro precisa caber em **até 2 sprints**: se não cabe, corte UC para `pós-MVP` até caber, priorizando o fluxo principal de ponta a ponta e a experiência de uso, não casos de borda. **Agrupe** os RF/RNF/RN do PRD em capacidades coerentes, com objetivo único. Proponha a lista em tabela (EP-nn, nome, objetivo, RF/RNF cobertos, prioridade, dependências) e discuta com o usuário. Requisito que não coube em nenhum épico é listado como **não coberto** (decisão: criar épico, adiar ou descartar).
2. **Party mode opcional** (`forge-party-mode`, uma rodada): PM + Arquiteto + UX desafiam o recorte (épico grande demais, dependência escondida, requisito órfão). O usuário decide.
3. Para cada épico aprovado, crie `epics/EP-nn-slug/README.md` com `assets/epic.md`:
   - cabeçalho com objetivo, requisitos, ADRs aplicáveis, prioridade e status;
   - escopo dentro/fora;
   - **tabela de casos de uso** (UC-nn.nn: nome, ator, requisitos, repositórios afetados, **status** `pendente`/`feito`, que o `forge-run` atualiza);
   - **detalhe de cada UC** (pré-condições, fluxo principal, os erros que o usuário vê (sem caçar caso de borda), regras, **critérios de aceite** verificáveis, dados e contrato HTTP envolvidos em alto nível, estados de tela se houver interface);
   - dependências entre épicos e riscos.
4. Um UC deve ser implementável por inteiro em backend + frontend (com testes unitários); se só faz sentido pela metade, está mal recortado.
5. Atualize `epics/README.md` (índice, a coluna **MVP** de cada UC e matriz de cobertura RF → EP/UC). A seção `## MVP` do índice lista os UCs do MVP e a sprint (1 ou 2) de cada um.

## Atualizar

Novo UC ou mudança de escopo: edite o README do épico, mantenha IDs estáveis (UC removido fica marcado `descartado`, não renumerado), atualize a matriz e, se mudar algo decidido, registre uma ADR (`forge-adr`) em vez de só editar o texto.

## Validar (cobertura e prontidão)

Rode primeiro `python3 {skill-root}/scripts/check_coverage.py --project-root .` (só biblioteca padrão; `--json` para máquina): ele confere, de forma determinística, cobertura de RF/RNF/RN, UCs duplicados, critérios de aceite no formato Dado/quando/então, requisito citado por UC e ADRs citadas (existência e status), e sai com 0 (PASS), 1 (CONCERNS) ou 2 (FAIL). Se não puder rodar, faça a conferência à mão. Depois complete o que o script não vê (dependências entre épicos sem ciclo, lacunas que bloqueiam UC) e reporte **PASS**, **CONCERNS** ou **FAIL**. A lista completa:
- todo RF/RNF do PRD aparece em algum UC (ou está explicitamente adiado);
- todo UC cita ao menos um requisito e tem critério de aceite verificável;
- as ADRs citadas existem e não estão `Substituído`;
- dependências entre épicos não formam ciclo;
Corrigir aqui é mais barato do que na sprint.

No modo **validar** você não reescreve épicos, mas **deve**: registrar o resultado em `epics/README.md` (seção Validação, com data), rebaixar para `em definição` os épicos marcados `pronto para sprint` quando a Regra de fase não está cumprida, corrigir no `epics/README.md` e no log qualquer frase que diga que a fase avançou, e rodar o `forge_status.py --write` (a fase recua sozinha).

## Regras

- IDs: `EP-nn` (dois dígitos), `UC-nn.nn` (épico.caso), nunca reutilizados.
- Sem estimativas de horas. Sem tasks, sem histórias, sem subtarefas.
- Contrato HTTP detalhado (rotas, payloads, erros) **não** entra no épico: é gerado na sprint, a partir dos UCs.
- Dado pessoal ou sensível: o UC diz o que o produto faz com ele (quem vê, o que se audita); a parte jurídica vai a `docs/decisoes-sensiveis.md`, sem travar o UC.

## Fechamento

Mostre: épicos criados, matriz de cobertura, requisitos não cobertos e o resultado PASS/CONCERNS/FAIL.
### Regra de fase (calculada por script, não por você)
Depois de criar ou validar os épicos, rode `python3 .claude/skills/forge-status/scripts/forge_status.py --write`. O script decide a fase pelos arquivos (`forge-status`): só passa para `SPRINT` com PRD `aprovado`, ADRs obrigatórias `Aceito` (stack, organização dos repositórios, contrato, estratégia de testes e qualidade/ferramentas, ou o que `[gates]` definir), e épicos `pronto para sprint`. **Você não escreve a fase no `STATUS.md`.** Seu papel é só manter o campo `Status` dos épicos fiel:
- crie os épicos como `em definição`; passe a `pronto para sprint` **só** com o OK do usuário **e** a validação PASS ou CONCERNS aceito;
- se o usuário mandou seguir sem cumprir a regra, mantenha os épicos `em definição` e registre a exceção no `epics/README.md` ("seguiu sem: …") e em `## Notas` do `STATUS.md` (o script preserva essa seção);
- mostre ao usuário a saída do script (fase e pendências), sem reescrevê-la.
