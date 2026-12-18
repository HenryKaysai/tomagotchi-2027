# Taste no forge-ux (direção visual e escolha de componentes)

Fatos persistentes desta execução. O "taste" tem duas camadas, tratadas de jeitos diferentes:

| Camada | O que é | Como o forge-ux trata |
|---|---|---|
| **Relativa** | O gosto deste produto: calibração, referências, assinatura, tipografia, papel da cor nos gráficos, preferências de componente | **Elicitar** no Discovery (nunca supor), registrar no memlog e destilar no DESIGN.md |
| **Absoluta** | Regras de qualidade que valem para qualquer produto: WCAG AA, sinais de tela gerada por IA, semântica de componentes, regras de gráfico | **Não perguntar**: aplicar ao desenhar e verificar na revisão. Fontes abaixo |

## Camada absoluta (fontes, carregar quando for desenhar ou revisar)

- Ofício visual (sinais de IA, hierarquia, ritmo, dados do domínio): `{project-root}/.claude/skills/forge-design/references/oficio-visual.md`.
- Escolha de componentes e gráficos: `{project-root}/.claude/skills/forge-design/references/component-patterns.md`.
- Direção estética intencional: carregue a skill `frontend-design:frontend-design` (Anthropic) antes de propor a Calibração e
  antes de desenhar/revisar. Ela só orienta a *direção* (tipografia, composição, evitar defaults); não substitui o Ofício
  visual, o catálogo nem o WCAG AA, e no conflito vencem as regras do projeto (o DESIGN.md manda na identidade e nos tokens; sombra, gradiente e vidro só se ele os prever).
- Gráficos: SVG inline no HTML da tela (ver o catálogo, seção "Gráficos no HTML").
- Contraste: confira a razão de cada par de cor do DESIGN.md (WCAG AA).

Se o usuário pedir algo que fere uma regra absoluta (ex.: "quero pizza com 9 fatias", "badge verde em todo status"),
explique a regra em uma frase, mostre a alternativa do catálogo e deixe a decisão com ele. Se ele mantiver,
registre como `override` no memlog e como exceção nas Do's and Don'ts.

## Camada relativa — entrevista de taste (Discovery)

Rode depois do brain dump e antes de fechar cores e componentes. Uma pergunta por vez, sempre com exemplo
concreto. Quando ver ajudar, use as creative tools (`design-directions.md`, `color-themes.md`) ou registre telas reais
de referência em `design/referencias/` (com a fonte). Nunca proponha uma resposta como se fosse a decisão; ofereça 2–3 opções e deixe
o usuário escolher.

| # | Pergunta (adapte ao produto) | Onde fica no DESIGN.md |
|---|---|---|
| 1 | **Referências:** "Quais 2–3 produtos têm o jeito que você quer? O que levar de cada um?" (sugira exemplos do mesmo tipo de produto se ele travar) | Brand & Style › **Referências** (produto → o que aproveitar); telas em `imports/` |
| 2 | **Densidade:** "Ferramenta de uso diário, com muita informação por tela, ou uma interface arejada com pouca coisa por vez?" (1–10) | Brand & Style › **Calibração** `VISUAL_DENSITY` |
| 3 | **Variação de layout:** "Grade previsível e sóbria ou composição mais autoral, assimétrica?" (1–10) | Brand & Style › **Calibração** `DESIGN_VARIANCE` |
| 4 | **Assinatura:** "Qual é o traço reconhecível do produto? O que a cor principal *significa*?" | Brand & Style › **Assinatura** + Colors |
| 5 | **Tipografia:** "Uma família só, sóbria, ou um contraste título × texto?" (mostre 2–3 pares) | Typography + tokens `typography` |
| 6 | **Cor nos gráficos:** "Nos gráficos, a cor destaca só o resultado ou diferencia séries?" | Components › **Gráficos** (`chart`) |
| 7 | **Preferências de componente:** "Algum padrão que você quer ou não quer ver?" (ex.: abas × seções, painel × modal, cards × tabela) | Components + Do's and Don'ts; padrões de comportamento no EXPERIENCE.md › Component Patterns |
| 8 | **Proibições do produto:** "Algo que nunca deve aparecer?" | Do's and Don'ts |

Cada resposta → `memlog.py append --type decision`. Resposta "tanto faz" → `assumption`, com a opção mais sóbria,
marcada `[ASSUMPTION]` no DESIGN.md.

### Decisões já tomadas

Este arquivo não guarda decisões do projeto: elas moram no `.memlog.md` e no DESIGN.md › Brand & Style da spec
mais recente. Em **Update**, não pergunte o que já está lá (só confirme se o usuário quiser revisar). Em **Create**,
pergunte tudo: uma spec anterior apagada não conta como decisão.

## Formato no DESIGN.md (subseções de Brand & Style, porque a ordem das seções é fixa)

```markdown
### Referências
- **<Produto>**: <o que aproveitar>.

### Calibração
- `VISUAL_DENSITY: <n>/10` — <o que isso significa na tela>.
- `DESIGN_VARIANCE: <n>/10` — <idem>.

### Assinatura
**<frase curta>.** <onde aparece e onde nunca aparece>.
```

## Telas-chave e revisão

- O renderizador `forge-ux-pen-key-screens.md` aplica as duas camadas e registra a linha **Componentes escolhidos**.
- Na **Reviewer Gate**, ofereça a lente **taste** (`finalize_reviewers`).
