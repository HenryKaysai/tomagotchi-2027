# Ofício visual, acessibilidade e Frontend Design

Regras absolutas de qualidade para qualquer tela desenhada pelo `forge-design` (e revisada pelo `forge-review`). A identidade (cor, fonte, raio, densidade) vem do `DESIGN.md`; estas regras valem para qualquer produto.

## Acessibilidade — WCAG AA (obrigatório)

Toda cor que você usar ou criar precisa passar no WCAG 2.1 nível AA, medido com a cor **resolvida** contra o
fundo real atrás dela (o fundo do contêiner mais próximo, com transparência aplicada):

- texto normal: contraste **≥ 4,5:1**;
- texto grande (≥ 24px, ou ≥ 18,66px com peso ≥ 700): **≥ 3:1**;
- ícones, bordas de campos e controles, foco e indicadores de estado: **≥ 3:1** contra o fundo;
- informação nunca só por cor (estado, erro, tráfego): acompanhe com texto, ícone ou rótulo;
- tamanho mínimo de texto 12px; alvo de toque no mobile ≥ 44×44.

Se um token existente do arquivo não passar no uso que você precisa, **não use o token reprovado**: escureça ou
clareie o valor (preferindo ajustar o token, para corrigir em todas as telas) até passar, e registre a troca no relatório da task. Nunca entregue a tela com falha de contraste.

## Ofício visual — sem cara de IA (obrigatório)

Calibração deste produto: leia `DESIGN.md › Brand & Style › Calibração` antes de desenhar.

**Não faça** (são os sinais de tela gerada por IA):
- fileira automática de cards de KPI quando a task não pede indicador;
- ícone dentro de círculo ou quadrado colorido ao lado de títulos e cards;
- emoji, ilustração genérica e sombra, gradiente ou vidro/blur que o DESIGN.md não preveja;
- saudação ("Bem-vindo de volta, Ana 👋") ou texto de marketing dentro do produto;
- badge, ícone ou cor em tudo; card dentro de card; listas desenhadas como grade de cards;
- tudo centralizado, ou todos os blocos com o mesmo peso e o mesmo espaçamento;
- dados-fantasma: "Lorem ipsum", "Cliente 1", "João Silva" repetido, valores redondos (1.000, 2.500).

**Faça:**
- uma coisa dominante por tela (o título e a lista, ou o número de resultado); o resto recua em tamanho,
  peso e cor (`fg-secondary`, `fg-muted`);
- ritmo de espaçamento: apertado dentro do grupo (4–8px), largo entre grupos (24–32px), sempre na escala;
- tudo alinhado a uma mesma grade e ao mesmo eixo esquerdo; tabelas como linhas com divisória fina;
- números e valores à direita, em `data`; elevação e bordas conforme o DESIGN.md;
- altura de linha e respiro entre blocos conforme a calibração; nada de espaço vazio decorativo;
- **dados do domínio** (fictícios, mas com cara de reais): nomes de tamanhos diferentes (inclua um longo que trunca com "…"),
  valores quebrados, datas relativas e pelo menos uma linha com campo vazio ("—"), para provar que o layout
  aguenta o caso real.

## Frontend Design (Anthropic) — qualidade de execução, não identidade (obrigatório)

Se a skill `frontend-design` estiver disponível, use-a ao desenhar esta tela, com esta divisão de papéis:

- **O DESIGN.md e o EXPERIENCE.md mandam** na identidade: cor (incluindo a cor de estado), tipografia, raio, densidade
  e componentes. Quando existir um design system-base indicado pelo usuário, a tipografia e o raio dele valem; não invente
  paleta. Se a skill sugerir outra paleta, fonte, sombra ou "ousadia" visual,
  ignore a sugestão e siga os documentos.
- **A skill serve para execução:** hierarquia (uma coisa dominante por tela), ritmo de espaçamento, alinhamento,
  estados vazios/erro, copy direta (a conclusão da tela em uma frase, sem texto de marketing) e revisão por screenshot.
- **Ordem de trabalho:** (1) leia DESIGN.md e EXPERIENCE.md; (2) rascunhe em uma linha o plano da tela (região
  dominante, o que recua, onde a cor significa estado); (3) desenhe; (4) exporte o PNG (`handoff.py`) e critique contra o
  **Ofício visual**; (5) corrija e repita uma vez.
- **Não apague telas existentes:** variação ou melhoria vira um estado novo ou outra superfície; mudança numa tela já implementada passa pelo `snapshot.py check` e pela task de correção.
- **Cor só significa estado:** use exatamente a semântica do DESIGN.md. Sem badge para o que pode ser texto e sem cor de categoria
  que o sistema real não tem.
- **Mostre só o que pode estar errado:** o normal fica discreto (tom claro, sem rótulo); o que exige atenção recebe cor
  forte e valor escrito.

