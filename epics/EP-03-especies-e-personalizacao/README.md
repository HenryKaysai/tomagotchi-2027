# EP-03 — As três espécies, personalização e início com o sistema

> **Objetivo:** Entregar as três espécies aquáticas desejadas (Axolote, Arraia e Água-viva) com visual polido, personalidades exclusivas, variações de cor, nomeação e opção de iniciar com o sistema.
> **Requisitos:** RF-002 · RF-009 · RF-010 · RF-011 · RF-012 · RNF-003 · RN-04 · RN-06
> **Decisões:** [ADR-001](../../decisions/ADR-001-stack-e-motor-desktop.md), [ADR-004](../../decisions/ADR-004-qualidade-e-ferramentas.md)
> **Prioridade:** 3 · **Status:** pronto para sprint · **Sprint:** S02

## 1. Por que este épico
A usuária pediu especificamente um **axolote, uma arraia ou uma água-viva** com visual muito superior aos apps da Microsoft Store. Este épico completa o MVP trazendo as três espécies com animações procedurais próprias, variações de cor fofas e o painel limpo de configurações.

## 2. Escopo
### Dentro
- **Axolote:** cauda sinuosa, brânquias externas fofas que balançam, variações de cor (Rosa Leucístico, Dourado, Melanóide/Roxo), comportamento exclusivo (bocejo fofo e espiar grudado na borda).
- **Arraia:** batida ondulatória suave das "asas", cauda fina acompanhando o rastro, variações de cor (Azul Oceano, Rosa Pastel, Pintada), comportamento exclusivo (planar amplo pela tela e pirueta ao receber carinho).
- **Água-viva:** cúpula pulsante com tentáculos em física de cadeia/molas, efeito bioluminescente, variações de cor (Lavanda Neon, Azul Água, Coral), comportamento exclusivo (pulso bioluminescente intenso ao toque/carinho).
- Painel compacto de configurações em pt-BR: trocar espécie, escolher variação de cor, editar nome do pet, escolher Nível de Caos e ativar/desativar "Iniciar com o sistema".

### Fora
- Múltiplos pets simultâneos (`RN-04`).
- Chapéus/acessórios desbloqueáveis (pós-MVP).

## 3. Casos de uso (visão geral)
| ID | Caso de uso | Ator | Requisitos | Repositórios | Status |
|---|---|---|---|---|---|
| UC-03.01 | Trocar entre Axolote, Arraia e Água-viva com personalidades exclusivas | Usuário do PC | RF-002, RF-011, RN-04, RNF-003 | app | pendente |
| UC-03.02 | Personalizar nome, cor e início automático com o sistema | Usuário do PC | RF-009, RF-010, RF-012, RN-06 | app | pendente |

## 4. Detalhe dos casos de uso

### UC-03.01 — Trocar entre Axolote, Arraia e Água-viva com personalidades exclusivas
- **Ator e pré-condições:** Aplicativo em execução; painel de configurações ou menu rápido aberto.
- **Fluxo principal:**
  1. O usuário seleciona uma das três espécies: **Axolote**, **Arraia** ou **Água-viva**.
  2. O pet ativo na tela é substituído imediatamente pela espécie escolhida (sempre 1 pet por vez), mantendo a posição visível na tela.
  3. O renderizador aplica a animação procedural característica da espécie em 30–60 FPS e ativa seu comportamento exclusivo (Axolote: bocejo/grudar na borda; Arraia: planar amplo/pirueta; Água-viva: pulso bioluminescente ao toque).
- **Fluxos alternativos e de erro:**
  - Se a variação de cor anteriormente selecionada não existir na nova espécie, aplica automaticamente a variação padrão da espécie escolhida.
- **Regras de negócio:** RN-04.
- **Critérios de aceite:**
  - Dado o Axolote ativo na tela, quando o usuário seleciona Arraia ou Água-viva, então o pet muda imediatamente para a nova espécie mantendo apenas 1 pet ativo na tela.
  - Dado cada uma das três espécies ativas, quando recebem carinho ou executam comportamento autônomo, então cada espécie apresenta sua animação procedural e comportamento exclusivo sem quedas bruscas de fluidez.
- **Dados e contrato (alto nível):** Catálogo `SpeciesDefinition` (`axolotl`, `stingray`, `jellyfish`), paletas de cor e comportamento exclusivo por espécie.
- **Interface:** Seletor visual das 3 espécies no painel de configurações e renderização procedural no Canvas 2D.

### UC-03.02 — Personalizar nome, cor e início automático com o sistema
- **Ator e pré-condições:** Painel de configurações aberto via bandeja do sistema ou clique direito no pet.
- **Fluxo principal:**
  1. O usuário edita o nome do pet (exibível no tooltip da bandeja e nos balões ocasionais).
  2. O usuário escolhe entre as variações de cor disponíveis para a espécie ativa (mínimo 2 variações por espécie).
  3. O usuário marca ou desmarca a opção "Iniciar com o sistema".
  4. Todas as alterações são aplicadas imediatamente e persistidas localmente (`UC-01.03`).
- **Fluxos alternativos e de erro:**
  - Se o campo de nome ficar vazio, o app usa o nome padrão da espécie (ex.: "Axolote").
  - Se o SO recusar permissão para configurar autostart, o app exibe um aviso curto em pt-BR no painel sem travar e mantém a opção desmarcada.
- **Regras de negócio:** RN-06.
- **Critérios de aceite:**
  - Dado o painel de configurações aberto, quando o usuário escolhe outra variação de cor e salva um nome novo, então o visual do pet e o nome são atualizados imediatamente e preservados ao reiniciar o app.
  - Dado o painel de configurações aberto, quando o usuário ativa "Iniciar com o sistema", então a preferência é salva e registrada no autostart do sistema operacional.
- **Dados e contrato (alto nível):** `PetProfile` (`name`, `colorVariant`, `autostart`) e chamada nativa ao plugin de autostart.
- **Interface:** Janela leve de configurações em pt-BR (card limpo, paleta de cores clicável, campo de nome, seletor de Nível de Caos e switch de autostart).

## 5. Dependências e riscos
- Depende de `EP-01` (persistência e janela) e `EP-02` (motor de movimento e interações).
- **Risco de qualidade visual:** o sucesso do app frente aos concorrentes da Microsoft Store depende do charme das 3 espécies; vale validar protótipo visual rápido com a namorada logo no início da S02.

## 6. Lacunas
Ver `PC-001` em [perguntas-ao-cliente.md](../../docs/perguntas-ao-cliente.md).
