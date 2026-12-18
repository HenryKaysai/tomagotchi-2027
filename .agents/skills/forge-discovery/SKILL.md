---
name: forge-discovery
description: 'Planejamento inicial do projeto: conduz uma entrevista em blocos, com o party mode debatendo cada bloco e o usuário decidindo, e gera o briefing, o PRD (RF/RNF/RN), os registros de decisão (sensíveis, perguntas ao cliente, pré-produção) e, se pedido, o estudo de caso e a pesquisa. Use quando o usuário disser "forge discovery", "planejamento inicial", "começar o projeto", "entrevista do projeto", "gerar briefing e PRD" ou quando o STATUS.md indicar a fase DISCOVERY.'
---

# Forge — Discovery (planejamento inicial)

Comunique-se em pt-BR. Você ajuda o usuário a **pensar o projeto e decidir com segurança**. Nada é inventado, e nada fica parado: o que faltar,
você propõe a decisão pelo produto (a opção recomendada primeiro) e o usuário escolhe; o que só o cliente, um advogado ou um custo
resolvem vai para os registros e não trava nada. O resultado são documentos na raiz do repositório de documentação; nenhum código é escrito aqui.

## Antes de começar

1. Leia `forge.toml` (nome do projeto, repositórios, idioma) e `STATUS.md`. Sem `forge.toml`, pergunte o nome do projeto e crie-o a partir de `assets/forge.toml`.
2. Leia `CLAUDE.md` (convenções: IDs, idioma, regras de segurança). Respeite-as.
3. Se já existir `docs/produto/brief.md` ou `prd.md`, o modo é **atualizar**: leia-os, pergunte só o que mudou e edite sem apagar decisões já tomadas. Caso contrário, é **criar**.
4. Registre o andamento em `_bmad-output/forge/discovery-log.md` (interno): decisões por bloco, uma linha cada. Isso permite retomar depois.

## A entrevista

**Modo rápido** (`/forge-discovery --rapido`, para projetos pequenos ou protótipos): 3 blocos em vez de 6, **sem party mode** durante a entrevista e só uma rodada curta no fim: (A) objetivo, problema e usuários; (B) escopo do primeiro corte, restrições e dados sensíveis; (C) solução, repositórios e riscos. Gera os mesmos documentos (brief, PRD com RF/RNF/RN, lacunas), com requisitos mais enxutos. Declare no cabeçalho do PRD `Modo: rápido` e liste como lacuna o que a entrevista curta deixou sem resposta. Vale para qualquer projeto que você possa refinar depois com `/forge-discovery` (atualizar).

São 6 blocos. Em cada um: (a) faça **3 a 4 perguntas curtas por vez**, de preferência como caixas de escolha (AskUserQuestion) com uma opção recomendada e "Other" aberto; (b) quando o bloco estiver respondido, chame o **party mode** (`forge-party-mode`, modo `session`, **uma rodada curta**) com o elenco do bloco para desafiar as respostas, apontar riscos e propor alternativas; (c) o usuário decide; (d) grave a decisão no log. Não avance com ambiguidade: se o usuário não souber, registre como lacuna e siga.

| Bloco | Perguntas-guia | Party mode (elenco) |
|---|---|---|
| 1. Objetivo e problema | Que problema resolve? Para quem? Como se mede sucesso? O que acontece se não existir? | Analista (Mary) + PM (John) |
| 2. Usuários e contexto | Quem usa, em que situação, com que dor hoje? Há sistema atual ou concorrente? | Analista + UX (Sally) |
| 3. Escopo | O que entra no primeiro corte? O que fica explicitamente fora? Prioridade entre capacidades. | PM + Analista |
| 4. Restrições | Prazo, orçamento, regulatório, dados sensíveis, integrações obrigatórias, equipe. Tema jurídico ou de LGPD não trava o bloco: pesquise (`forge-deep-recon`), proponha o que for correto e registre em `decisoes-sensiveis`. | PM + Arquiteto (Winston) |
| 5. Solução e repositórios | Tipo de produto (web, mobile, API, agentes), quais repositórios de código além de backend/frontend, hospedagem, preferências de stack. | Arquiteto + Dev (Amelia) |
| 6. Riscos e incógnitas | O que pode inviabilizar? O que ainda ninguém sabe? Quem valida o quê? | Todos (rodada final) |

Regras do party mode aqui: curto, sem resumo final forçado; o usuário pode encerrar a rodada a qualquer momento; o que o
grupo levantar e o usuário não decidir fica com a opção recomendada, registrada (`registros.py`), e segue.

**Pesquisa opcional.** Se um bloco depender de fato externo (mercado, norma, concorrente, tecnologia), ofereça
`forge-deep-recon` e grave o resultado em `docs/pesquisas/<tema>/`. Se o usuário quiser um estudo de caso do cliente ou do
domínio, gere `docs/produto/estudo-de-caso.md` com `assets/estudo-de-caso.md`.

## Documentos gerados

Use os modelos em `assets/` (copie a estrutura, preencha com o que foi decidido):

| Arquivo | Modelo | Conteúdo |
|---|---|---|
| `docs/produto/brief.md` | `assets/brief.md` | visão, problema, público, escopo inicial, sucesso, restrições (1–2 páginas) |
| `docs/produto/prd.md` | `assets/prd.md` | requisitos **RF-nnn**, **RNF-nnn** e regras de negócio **RN-nn**, cada um com critério verificável e prioridade; questões em aberto |
| `docs/decisoes-sensiveis.md`, `docs/perguntas-ao-cliente.md`, `docs/pendencias-pre-producao.md` | criados pelo script | **DS-nnn / PC-nnn / PP-nnn**: decisão jurídica, de LGPD ou segurança tomada com pesquisa; o que só o cliente responde (com a opção adotada); o que só advogado ou custo aprovado resolve. **Use o script**: `python3 .claude/skills/forge-discovery/scripts/registros.py add --tipo sensivel|cliente|pre-producao --funcionalidade "…" --decisao "…" --porque "…" --fonte "…"`, `resolve <ID> --nota "…"`, `report`. **Nada nesses arquivos bloqueia** ADR, épico, sprint ou run; o `/forge-hardening` os revisa quando o usuário quiser. O `docs/lacunas.md` é do modelo antigo (`lacunas.py` segue funcionando só para projetos que ainda não passaram pelo `/forge-purge`) |
| `docs/produto/estudo-de-caso.md` | `assets/estudo-de-caso.md` | só se pedido |
| `forge.toml` | `assets/forge.toml` | repositórios de código e convenções do projeto (atualize com o bloco 5) |

Regras de escrita:
- IDs estáveis e nunca reutilizados. Requisito sem critério verificável não entra: proponha o critério e o usuário escolhe.
- Requisito que toca dado pessoal ou sensível diz o que o produto faz com ele; a parte jurídica vai a `docs/decisoes-sensiveis.md` (pesquisada) ou `docs/pendencias-pre-producao.md` (advogado), sem travar nada.
- Sem estimativas de horas. Sem nome de pessoas reais em arquivos do template; no projeto, só quem o usuário citar.
- Links relativos entre documentos. Texto direto, tabelas para comparações.

## Fechamento

1. Releia PRD e briefing contra o log: algum requisito sem origem? alguma decisão sem requisito? Corrija.
2. Rode uma checagem curta de consistência (você mesmo, sem subagentes): requisitos duplicados ou conflitantes, RF sem critério.
3. Mostre ao usuário: resumo do PRD (contagem de RF/RNF/RN), as decisões registradas e as **decisões de arquitetura candidatas** que surgiram (serão a pauta de `forge-adr`).
4. Rode `python3 .claude/skills/forge-status/scripts/forge_status.py --write`: o script calcula a fase (inclusive a linha BOOTSTRAP, conferindo `forge.toml` e as pastas irmãs). Não escreva a fase à mão.
