# Telas-chave no Claude Design (renderizador FORGE)

Substitui, neste projeto, o renderizador HTML de telas-chave na Finalize. A spine é o contrato, a tela ilustra.

1. O usuário escolhe 2 a 5 superfícies que ancoram a linguagem visual (entrada do perfil prioritário, tela mais complexa
   do fluxo principal, um formulário, a visão de gestão).
2. Leia `.claude/skills/forge-design/references/oficio-visual.md`, `component-patterns.md` e DESIGN.md › Brand & Style.
3. Para cada superfície, crie o artifact do tipo **Design** no Claude (`guide` do servidor de artifacts com
   `intent: "design"`, depois `create_from_type`), com os tokens do DESIGN.md, texto real em pt-BR e dados fictícios.
   Opcional: um artifact **Design System** com os tokens. Registre o link em `design/telas.md`.
4. Sem lint, PNG ou comparação: o visual é revisado pelas pessoas.

Retorno ao pai: por superfície, o link, uma linha de legenda e a linha **Componentes escolhidos** (`região → componente (motivo)`).
