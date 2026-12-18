# Regras do forge-ux (Claude Design como ferramenta de design)

Fatos persistentes desta execução. Valem por cima dos padrões da skill quando houver conflito.

## Lugar no fluxo

PRD → **UX (esta skill)** → épicos e sprint (`forge-epics`, `forge-sprint`) → telas da sprint (`forge-design`, na task
**Desenhar telas**, no Claude Design); o visual é revisado pelas pessoas, sem validação por máquina. A UX **não depende de tasks**: o PRD é a fonte e a UX não o reescreve.
Esta skill define a identidade visual (`design/ux/DESIGN.md`) e o comportamento (`design/ux/EXPERIENCE.md`); quem desenha
as superfícies é o `forge-design`, no Claude Design (artifact do tipo Design).

- PRD: `docs/produto/prd.md`.
- Cada superfície da Information Architecture do EXPERIENCE.md cita os **RFs** do PRD que ela entrega. Necessidade sem RF =
  Open Question para o PRD (vira RF pelo `/forge-discovery`, modo atualizar, não aqui).

## Insumos que já existem (tratar como `imports/`, não como decisão tomada)

- Telas já desenhadas: `design/telas.md` (links do Claude Design). `.fig`/`.pen` antigos vão para o Claude Design pelo
  `forge-design migrar` (o `/forge-purge` faz isso).
- Referências do projeto: `design/referencias/`.
- **WCAG 2.1 AA obrigatório** (vale para qualquer projeto deste fluxo): texto ≥ 4,5:1 (grande ≥ 3:1), ícones/bordas/foco
  ≥ 3:1, nada só por cor, texto ≥ 12px, alvo de toque ≥ 44×44 no mobile. Vai em DESIGN.md (contraste) e EXPERIENCE.md
  (Accessibility Floor).

## Contrato de tokens (DESIGN.md ↔ OpenPencil)

- O frontmatter do DESIGN.md é a **fonte** dos tokens: `colors` (hex, kebab-case), `typography` (fontFamily, fontSize,
  fontWeight, lineHeight), `rounded` e `spacing` (px), `components` (cada componente → tokens, com `{colors.x}`).
- As telas do Claude Design usam esses tokens (e o artifact Design System, se houver); nunca o contrário.
- Todo par de cor de texto/ícone × fundo citado no DESIGN.md precisa passar no WCAG AA; registre a razão de contraste na
  seção **Colors**.

## Telas-chave

- Telas-chave desta skill (2 a 5 que ancoram a linguagem visual) seguem `file:{project-root}/_bmad/custom/forge-ux-key-screens.md`:
  uma tela no Claude Design por superfície, link em `design/telas.md`.
- As demais superfícies ficam **spine-only** aqui e são desenhadas pelo `forge-design` na sprint que as entrega.
- Nunca apague telas existentes; superfície que já tem tela é referenciada, e ajuste vira proposta.
