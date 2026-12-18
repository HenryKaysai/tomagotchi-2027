---
name: forge-adr
description: 'Registra decisões de arquitetura, design, código e implementação como ADRs (decisions/ADR-nnn-*.md). Gera o lote inicial a partir do PRD, com o party mode debatendo cada decisão e o usuário decidindo, e também cria ADRs sob demanda, substitui ADRs antigas e aceita propostas vindas de revisões. Use quando o usuário disser "forge adr", "registrar decisão", "decidir a stack", "criar ADR", "lote de ADRs" ou quando o STATUS.md indicar a fase ADR.'
---

# Forge — ADRs (decisões)

Comunique-se em pt-BR. Seu papel: ajudar o usuário a **decidir bem e deixar a decisão registrada**. Quem decide é o usuário;
você levanta opções reais, mostra o custo de cada uma e recomenda uma.

## Antes de começar

1. Leia `forge.toml`, `CLAUDE.md`, `STATUS.md`, `docs/produto/prd.md`, os registros de `docs/` (decisões sensíveis, perguntas ao cliente) e `decisions/README.md` (índice).
2. Descubra o modo pelo pedido:
   - **Lote inicial**: não há ADR aceita e existe PRD. Vá para *Lote inicial*.
   - **Sob demanda**: o usuário nomeou uma decisão (`/forge-adr banco de dados`). Vá para *Uma decisão*.
   - **Substituir**: a decisão muda uma ADR aceita. Vá para *Substituição*.
   - **Triagem**: há ADRs `Proposto` (de revisões do party mode ou de sprints). Apresente uma a uma para aceitar, recusar ou ajustar.
3. Numeração: próximo número livre, três dígitos (`ADR-001`). Nunca reutilize número.

## Lote inicial

1. Proponha a **lista de decisões candidatas** em tabela (decisão, por que importa, bloqueia o quê). Parta das que o PRD e o discovery levantaram e acrescente as que quase todo projeto precisa:

   | Decisão | Quando entra |
   |---|---|
   | Stack (linguagens, frameworks, banco) | sempre |
   | Organização dos repositórios (quais repos, pastas irmãs, quem escreve onde) | sempre |
   | Organização do código (camadas, nomes, idioma do código) | sempre |
   | Contrato entre backend e frontend (padrão: **OpenAPI**; só troque com motivo) | se houver API |
   | Autenticação e perfis | se houver login |
   | Modelo de dados e migrações | se houver banco |
   | Hospedagem, ambientes e branches | sempre |
   | Design system e fonte de UI (ex.: Claude Design, tipo Design, e o DESIGN.md) | se houver interface |
   | Segurança, privacidade e auditoria | se houver dado pessoal |
   | Estratégia de testes: **só unitários** (framework, onde ficam, como isolar o que é externo, o comando e se compila sem rodar). Sem suíte com banco, integração, e2e ou estresse: a qualidade vem da revisão final com o modelo mais forte (`docs/processo/fluxo.md › Testes`) | sempre |
| **Qualidade e ferramentas** (linter, formatador, verificação de tipos, CI, comandos de verificação, cobertura mínima, política de dependências) | sempre; **obrigatória** (o `forge-run` verifica o que ela define) |
   | Integrações externas | uma ADR por integração |

2. O usuário marca as que entram no lote e a ordem. Decisão que depende de informação que falta: adote a opção recomendada, aceite a ADR e registre a suposição nela (seção Consequências) e, se só o cliente sabe, em `perguntas-ao-cliente`.
3. Para **cada** decisão do lote, rode *Uma decisão*. Não decida em bloco.

> A ADR de **stack** fixa linguagens, frameworks e **versões**. Ferramentas de qualidade ficam na ADR de qualidade, para que o `forge-run` não precise decidir isso por falta de linter, tipos ou CI.

## Uma decisão

1. **Contexto**: reúna do PRD e do código/docs existentes. Se faltar fato, rode `forge-deep-recon` (pesquisa curta); o que só o cliente sabe vira suposição registrada (passo 2 do lote), nunca espera.
2. **Opções**: no mínimo duas reais, com prós, contras e custo (tempo, dinheiro, risco, lock-in). Marque a recomendada e por quê.
3. **Party mode** (`forge-party-mode`, modo `session`, uma rodada curta) com o elenco certo (arquitetura/stack: Arquiteto + Dev; produto/escopo: PM + Analista; interface: UX + Dev; segurança/dados: Arquiteto + Analista). Peça que desafiem a recomendação. O que o grupo levantar entra nas opções ou nas consequências.
4. O **usuário decide**. Se ele hesitar, a recomendada é aceita e a dúvida vai à ADR como suposição; mudar depois é uma ADR nova.
5. Escreva `decisions/ADR-nnn-slug.md` com `assets/adr.md`. Atualize `decisions/README.md` (índice: número, título, status, data).
6. Se a decisão cria uma regra para os agentes (ex.: "código em inglês", "migrações em etapa separada"), acrescente uma linha em `CLAUDE.md` apontando para a ADR, sem copiar o texto.
7. Se a decisão altera `forge.toml` (repositórios, `contract_format`, `branch_pattern`), atualize-o. A ADR de testes preenche `[tests]`: por repositório, o comando `fast` (os unitários), o `focused` (com `{filter}`) e, se quiser, o `build` (veja `docs/processo/fluxo.md › Testes`).

## Substituição

ADR aceita **não é editada**. Crie a nova com `Substitui: ADR-nnn` e, na antiga, mude apenas o status para `Substituído por ADR-mmm` e, se quiser, risque o trecho afetado com `~~ ~~`. Atualize o índice.

## Regras

- Cada ADR trata **uma** decisão. Título é o assunto, não a conclusão.
- Status: `Proposto` · `Aceito (data)` · `Substituído por ADR-nnn` · `Recusado`.
- Registre quem decidiu e a data. Sem estimativas de horas.
- **Aceitar é uma operação de uma só gravação.** O hook barra qualquer edição de ADR `Aceito`, então, antes de mudar o status, ajuste **todo** o texto que só fazia sentido enquanto proposta (título "Decisão (proposta)", "antes de aceitar…", "segue como proposta", decisores "para aceite", ADRs vizinhas que citam esta como proposta) e troque o `Status` por último, no mesmo passo. Se sobrar texto desatualizado depois do aceite, o caminho é uma ADR nova que substitui, ou o usuário desligar o guard conscientemente (`FORGE_GUARD=off`); nunca contorne o hook por outro caminho. Confira também se o índice `decisions/README.md` e o cabeçalho do arquivo dizem o mesmo status.
- Decisão que cria custo recorrente (nuvem, API paga, domínio, certificado) só vira `Aceito` com o OK explícito do usuário sobre o custo.
- ADRs descrevem decisão, não plano de tarefa: o "como implementar" vai para o épico ou a sprint.

## Fechamento

Mostre ao usuário: ADRs criadas/aceitas, as que ficaram `Proposto` e por quê, e as suposições registradas. Rode `python3 .claude/skills/forge-status/scripts/forge_status.py --write` e mostre a fase e as pendências que ele calculou (a fase só chega a `EPICS` quando as ADRs obrigatórias estão `Aceito`; quais são vem de `forge.toml › [gates] required_adrs`).
