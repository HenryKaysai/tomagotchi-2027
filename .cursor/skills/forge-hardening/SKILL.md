---
name: forge-hardening
description: 'Revê, antes de produção, as decisões que os agentes tomaram sozinhos (decisões sensíveis, perguntas ao cliente, pendências): explica cada uma, o usuário decide em lote e sai o relatório, a sprint de pré-produção e a pauta do cliente e do advogado. Nunca bloqueia o desenvolvimento. Use quando o usuário disser "forge hardening", "revisar as decisões sensíveis" ou "preparar para produção".'
---

# Forge — Hardening (revisão das decisões dos agentes)

Comunique-se em pt-BR. Durante as sprints, o forge decide sozinho pelo produto e anota o que é sensível; **aqui** o usuário
olha tudo de uma vez e decide o que muda antes de produção. Só roda quando o usuário chama. A responsabilidade de saber o
que o produto faz e o que isso implica é do time: seu papel é explicar com clareza, não assustar.

Uso: `/forge-hardening` (tudo o que está aberto) · `--grupo "<funcionalidade>"` (só um grupo) · `--dry` (só mostra o resumo).

## 1. Resumo

`python3 .claude/skills/forge-hardening/scripts/hardening.py resumo` agrupa os itens abertos dos três registros pela
funcionalidade (o trecho antes de `›`, ex.: "Prontuário") e conta por tipo. Mostre ao usuário a tabela: grupo, decisões
sensíveis, perguntas ao cliente, pendências de pré-produção. Com `--dry`, pare aqui.

## 2. Explicar cada grupo (num subagente por grupo, em paralelo, até 4)

Para cada grupo, `hardening.py grupo "<nome>" --json` dá os itens. O subagente (modelo da sessão) devolve, para cada decisão
sensível, em até 6 linhas:
- **o que a funcionalidade faz** hoje no código (confira no repositório, `grep -n`, não no documento);
- **o que foi decidido** e **por quê**, com a fonte registrada;
- **o que acontece se estiver errado**, concreto ("a secretária vê o exame do paciente"), nunca genérico ("risco de LGPD");
- **a fonte ainda vale?** Se a fonte é fraca ou ausente, rode `forge-deep-recon` (pesquisa aqui) e diga o que mudou;
- a **recomendação**: manter, mudar (o quê, em uma frase) ou levar ao advogado.
Item cujo "o que acontece se estiver errado" não se sustenta (o agente se preocupou à toa) é recomendado como **manter e
fechar**: diga isso com todas as letras.

## 3. O usuário decide, em lote

AskUserQuestion, até 4 perguntas por vez, uma por decisão sensível (ou uma por grupo quando todas têm a mesma
recomendação), a recomendada primeiro: **manter** · **mudar** (o usuário pode detalhar em "Other") · **advogado**
(vira `PP-nnn`). Perguntas ao cliente: mostre a lista como pauta; o usuário responde as que já sabe, o resto fica para a
reunião (`/forge-meeting`). Pendências de pré-produção: mostre como checklist; não há o que decidir aqui além de
"já resolvido".

Grave cada resposta:
- manter: `python3 .claude/skills/forge-discovery/scripts/registros.py resolve DS-nnn --nota "hardening AAAA-MM-DD: mantido"`;
- mudar: `resolve DS-nnn --nota "hardening AAAA-MM-DD: muda — <o quê>"` e o item entra no plano de pré-produção (passo 4);
- advogado: `registros.py add --tipo pre-producao --funcionalidade "<a mesma>" --decisao "parecer: <pergunta ao advogado>" --origem DS-nnn` e `resolve DS-nnn --nota "hardening: levado ao advogado (PP-nnn)"`;
- pergunta respondida: `resolve PC-nnn --nota "<resposta>"`; se a resposta muda o produto, vai ao plano.

## 4. Plano de pré-produção

Grave `docs/hardening/AAAA-MM-DD.md` com `assets/relatorio.md`: grupos revisados, o que se manteve, o que muda, o que foi
ao advogado, a pauta do cliente e o checklist de pré-produção. Inclua sempre a linha de **ligar `ENFORCE_COMPLIANCE` em
produção** e a lista das verificações que ficam atrás dela (`grep -rn ENFORCE_COMPLIANCE` nos repositórios de código).

O que muda vira trabalho no fluxo normal, sem atalho:
- mudança pequena e local: tasks numa sprint (`/forge-sprint`, que as recebe como escopo);
- mudança que é produto (novo UC, fluxo diferente): `/forge-epics` cria ou ajusta o épico `Pré-produção`;
- mudança de decisão de arquitetura: `/forge-adr` (ADR nova que substitui).
Diga ao usuário qual comando vem a seguir; não chame as outras skills sozinho.

## 5. Fim

Rode `python3 .claude/skills/forge-status/scripts/forge_status.py --write` e mostre em até 5 linhas: quantas decisões
revistas, quantas mudam, quantas foram ao advogado, o arquivo do relatório e o próximo comando.

## Regras

- Nunca bloqueia nada: o hardening não muda status de sprint, épico ou fase.
- Explicação concreta ou nada: se não dá para dizer qual funcionalidade e o que acontece, o item é fechado como ruído.
- Não reescreve código aqui: o que muda vai para sprint, épico ou ADR.
