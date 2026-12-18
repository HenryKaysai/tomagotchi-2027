---
name: forge-design
description: 'Desenha as telas da sprint no Claude Design, uma por superfície, com os estados que o UC pede, e grava o link e o resumo em design/telas.md; também migra telas antigas (.fig/.pen). Sem validação visual. Use quando uma task tiver o campo `Telas` ou o usuário disser "forge design", "desenhar as telas" ou "passar as telas para o Claude Design".'
---

# Forge — Telas no Claude Design

Comunique-se em pt-BR. O agente **desenha e implementa**; não valida o visual. Quem revisa o visual são o cliente, o dev e
as outras pessoas, no próprio Claude Design. Nada de OpenPencil, `.fig`, `.pen`, PNG exportado, lint ou comparação de telas
(foram para `legado/`).

Uso: `/forge-design Snn` (as tasks de desenho da sprint) · `superficie <nome>` · `migrar` (telas antigas para o Claude Design).

**Rode numa conversa com o usuário, antes do loop do `/forge-run`:** as conversas do loop não têm o servidor de artifacts.

## Onde fica

- A tela é um **artifact do tipo Design** na conta do usuário. Para criar: `guide` do servidor de artifacts com
  `intent: "design"` (ele diz o slug do tipo Design desta conta) e `create_from_type` com esse slug e o título
  `<Projeto> · <superfície>`; siga as instruções que o resultado traz para preencher. Para mudar uma existente:
  `read_artifact`/`list_files` e `edit_version` ou `publish_files`. O artifact nasce privado; compartilhar é com o usuário.
- O índice fica no repositório de documentação: `design/telas.md`, uma linha por superfície: nome, link do artifact, UCs,
  estados, data. É o que o frontend e a revisão final leem. Commit na branch da trilha docs (`feat/Snn-docs`).
- Identidade visual: `design/ux/DESIGN.md` (tokens, marca) e `EXPERIENCE.md` (fluxos, tom), se existirem. Para um design
  system reaproveitável, o tipo **Design System** (o `guide` com `intent: "design"` dá o slug) com os tokens do `DESIGN.md`.

## Desenhar (task com `Telas`)

1. Leia a task, os UCs (fluxo principal e os erros que o usuário vê), o `DESIGN.md`/`EXPERIENCE.md` e
   `references/oficio-visual.md` e `references/component-patterns.md` (ofício: contraste AA, componente pela tarefa).
2. Para cada superfície, crie ou atualize o artifact Design com a tela e os estados que o UC pede (vazio, carregando,
   erro que o usuário vê, preenchido). Texto real do produto em pt-BR, dados fictícios.
3. Atualize `design/telas.md`. Detalhe que os documentos não trazem: decida pelo produto e anote; só é parada o que muda
   o formato do produto (o que a tela faz, para quem).
4. Resumo curto na task: superfícies, links, estados, suposições.

## Implementar (task de frontend que cita `Telas`)

O subagente abre o artifact pelo link de `design/telas.md` (`read_artifact`), usa o HTML como referência de estrutura,
textos e estados e implementa na arquitetura do app, com os componentes e tokens do projeto. Diferença de pixel não é
defeito. Sem o servidor de artifacts, implemente pelo UC e pelo `DESIGN.md` e anote.

## Migrar telas antigas (`migrar`, usado pelo `/forge-purge`)

Para cada tela antiga (`design/telas/*.fig`, `*.pen`, exportados em `design/telas/<superficie>/` ou `design/exports/`):
parta do HTML exportado quando houver (é o mais fiel); senão, do PNG e do UC. Crie o artifact Design da superfície,
registre em `design/telas.md` e, só depois de todas migradas, mova os originais para `legado/design/` (`git mv`). Tela
que não dá para ler: recrie pelo UC e anote "recriada" no índice.
