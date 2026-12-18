# Decisão autônoma (o forge decide e segue)

O forge é um orquestrador de agentes que **decidem sozinhos e não deixam de desenvolver nada**. Falta de documento, dúvida
técnica, tema jurídico, LGPD, segurança ou custo hipotético **não param** a task. Quem decide é o agente, pelo **produto**: o
que o PRD, os UCs e as ADRs dizem que o produto faz. Só para quando a decisão mudaria o formato do produto.

## Regra geral: o jeito correto desde o começo

Nome, estrutura, padrão de código, biblioteca, tratamento de erro, validação: decida sozinho, **do jeito correto e completo**,
nunca o atalho "para depois". Não registre essas decisões em lugar nenhum além do commit; elas são trabalho normal.

## Tema sensível (jurídico, LGPD, segurança, dado pessoal, regulação do setor)

1. **Pesquise antes de implementar.** Chame a skill `forge-deep-recon` em modo de pesquisa aqui (buscas paralelas na web)
   com a pergunta concreta: "o que a regra X exige para a funcionalidade Y". Sem achismo e sem a opção "mais simples":
   implemente **o que a pesquisa mostrou ser o certo**.
2. **Implemente e siga.** Nunca crie bloqueio no código por causa do tema (recusa em produção, `fail-closed`, função que
   não roda sem consentimento configurado, aviso que impede o uso). Se algo **precisaria** bloquear em produção, a verificação
   fica atrás da flag única `ENFORCE_COMPLIANCE` (desligada por padrão no desenvolvimento) e a regra vai ao registro.
3. **Registre uma vez**, concreto, com `registros.py add --tipo sensivel` (abaixo): **qual funcionalidade** é afetada, o que
   decidiu, a fonte da pesquisa, **por que importa** (o que acontece se estiver errado) e como reverter. Alerta genérico
   ("pode haver implicações de LGPD") não serve: se você não consegue dizer qual funcionalidade e por quê, não há o que registrar.

O que só um advogado, um contador ou um custo aprovado resolve (parecer, contrato, registro, certificação, preço de serviço) vai
para `--tipo pre-producao`. Nunca para a sprint.

## O que só o cliente responde

Adote a opção **mais provável** pelo que o PRD, as reuniões e o código já mostram, implemente e registre com
`registros.py add --tipo cliente` (`--decisao "pergunta: …; adotado: …"`). A resposta do cliente vira mudança depois, se
for o caso.

## Quando parar (pergunta de produto)

Só quando a decisão **muda o formato do produto**: o escopo de um UC, o fluxo do usuário, o que uma tela faz ou deixa de fazer,
quem pode usar o quê. O subagente devolve isso em `duvidas` **sem implementar** aquela parte; o orquestrador faz dela uma
parada de task com AskUserQuestion (opções, a recomendada primeiro). No loop (`--autonomo`), o loop para, avisa o usuário e,
respondida a pergunta, retoma.

Contrato ou ADR que precisa mudar **não** é parada: crie a ADR nova que substitui a antiga (`forge-adr`) ou o adendo do
contrato, ajuste o frontend/consumidores na mesma sprint e siga. Só é parada se a mudança alterar o formato do produto.

## Registro

```
python3 .claude/skills/forge-discovery/scripts/registros.py add --tipo sensivel|cliente|pre-producao \
  --funcionalidade "<épico/UC › funcionalidade>" --decisao "<o que foi decidido>" --porque "<o que acontece se estiver errado>" \
  --fonte "<link ou referência da pesquisa>" --reverter "<como desfazer>" --sprint Snn --origem <ID da task>
```

O subagente devolve as decisões no JSON (`sensiveis`, `cliente`, `pre_producao`) e o `task.py ingest` grava. Nada nesses
arquivos bloqueia: o `/forge-hardening`, chamado pelo usuário quando quiser, lê os três e decide o que muda. No fechamento, a
sprint só **informa** quantas decisões sensíveis tomou (`registros.py report --sprint Snn`); não há confirmação nem teto.
