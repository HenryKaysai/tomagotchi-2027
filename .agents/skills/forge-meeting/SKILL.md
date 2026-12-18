---
name: forge-meeting
description: 'Registra uma reunião (transcrição ou anotações) em meetings/AAAA-MM-DD-slug.md e propõe, item a item, o que ela muda em PRD, registros, ADRs, épicos e sprint; nada é aplicado sem aprovação. Use quando o usuário disser "forge meeting", "registrar reunião", "processar transcrição" ou colar o texto de uma reunião.'
---

# Forge — Reuniões

Comunique-se em pt-BR. A reunião é **fonte**, não decisão: ela gera um resumo curto e uma lista de propostas. Quem decide é o usuário.

## 1. Receber e arquivar

1. Pegue o texto da reunião (arquivo, colagem ou caminho). Se o arquivo está **fora do projeto** e não dá para lê-lo, peça ao usuário que o copie para `meetings/_brutas/` (ou cole o texto) e pare; não contorne. Pergunte data e participantes por **papel** (cliente, produto, tech lead…); nomes de pessoas só se o usuário quiser registrá-los. **Sem interação possível** (modo não interativo): use a data que o texto traz; se não traz, registre `data não informada` como lacuna em vez de chutar, e nesse caso o arquivo usa `sem-data` no lugar da data. Data parcial ("02/11"): complete o ano com o da data de hoje e marque `[inferido]`.
2. O texto bruto pode ter dado pessoal ou sensível: guarde (copie ou renomeie, se já estiver em `_brutas/`) em `meetings/_brutas/AAAA-MM-DD-slug.md` (o padrão vem de `forge.toml › [meetings] name_pattern`; o `/forge-adopt` o ajusta ao que o projeto já usa, ex.: `DD-MM-AAAA`. Nomes antigos nunca são renomeados), que o `.gitignore` do projeto **não versiona**. Crie a pasta se não existir e confirme que `meetings/_brutas/` está no `.gitignore` (acrescente se faltar). Nunca copie trechos sensíveis para o resumo.
3. Se já existir resumo da mesma data/assunto, atualize-o em vez de duplicar.

## 2. Resumo

Escreva `meetings/AAAA-MM-DD-slug.md` com `assets/reuniao.md`: contexto, decisões tomadas, requisitos novos ou alterados, regras de negócio, perguntas abertas, respostas a perguntas ao cliente (PC-nnn) e a lacunas antigas, ações (quem/o quê, sem prazos inventados). Cada afirmação vem da reunião; o que foi inferido é marcado `[inferido]`. O resumo em si cabe em uma página; a lista de propostas pode ser maior (uma linha por item, com a frase da reunião).

## 3. Impacto (propostas)

**Confira o que foi dito contra os documentos**: número, regra ou prazo que alguém atribui ao PRD e o PRD não tem vira pergunta ao cliente (`registros.py add --tipo cliente`), não proposta de alteração. Cruze o resumo com o estado atual (`docs/produto/prd.md`, `docs/perguntas-ao-cliente.md`, `docs/decisoes-sensiveis.md`, `decisions/`, `epics/`, sprint ativa) e liste propostas numeradas, cada uma com destino, texto antes → depois e a frase da reunião que a motiva:

| Destino | Quando | Quem aplica |
|---|---|---|
| PRD (RF/RNF/RN) | requisito novo/alterado/removido | `forge-discovery` (atualizar) |
| Registros | pergunta ao cliente respondida, decisão sensível revista, ou nova | você, pelo script: `python3 .claude/skills/forge-discovery/scripts/registros.py resolve PC-nnn --nota "<resposta e onde>"` ou `add --tipo cliente|sensivel|pre-producao …`; resposta que muda o produto vira proposta de PRD/épico |
| ADR | decisão técnica ou de processo nova, ou que contradiz uma aceita | `forge-adr` (nova ou substituição) |
| Épico / UC | escopo, fluxo ou critério de aceite mudou | `forge-epics` (atualizar) |
| Sprint | afeta task `pendente` (ajuste) ou entregue (task de correção / backlog) | `forge-sprint` ajustar; nunca reescreva task `feito` |

Regras de prioridade de aplicação: PRD primeiro, depois ADRs, épicos e por último a sprint. Se a sprint está `em execução`, **não** altere arquivos de trilha: registre em `sprints/backlog.md` (itens de revisão) ou, para requisito novo vindo de reunião, na proposta ao PRD/épico da próxima sprint, ou avise o usuário para pausar o `forge-run`.

## 4. Checkpoint e aplicação

Apresente a lista curta (`#n · destino · resumo`) e peça uma decisão por item: **aprovar**, **editar**, **rejeitar**, **adiar**. Sem interação possível: não aplique nada, deixe todos como `proposto` no resumo e encerre. O usuário pode responder de uma vez (`aplicar 1,3,5`, `rejeitar 2`, `adiar 4`). Aplique só os aprovados, chamando a skill dona de cada destino, na ordem acima. Registre no fim do resumo da reunião a decisão de cada item e onde foi aplicada (link).

## 5. Fechamento

Mostre: resumo criado, itens aplicados/rejeitados/adiados, registros atualizados, próxima ação sugerida (ex.: `/forge-epics` para os UCs alterados). Rode `python3 .claude/skills/forge-status/scripts/forge_status.py --write` se algum PRD, ADR, épico ou sprint mudou de status.

## O que esta skill não faz

Não edita PRD, ADR, épico ou sprint por conta própria; não guarda transcrição bruta no git; não inventa o que a reunião não disse.
