# EP-03 — As três espécies, personalização e início com o sistema

> **Objetivo:** Entregar as três espécies aquáticas desejadas (Axolote, Arraia e Água-viva) com visual polido, personalidades exclusivas, variações de cor, nomeação e opção de iniciar com o sistema.
> **Requisitos:** RF-002 · RF-009 · RF-010 · RF-011 · RF-012 · RNF-003 · RN-04 · RN-06
> **Decisões:** [ADR-001](../../decisions/ADR-001-stack-e-motor-desktop.md), [ADR-004](../../decisions/ADR-004-qualidade-e-ferramentas.md)
> **Prioridade:** 3 · **Status:** entregue · **Sprint:** S02

## 1. Por que este épico
A usuária pediu especificamente um **axolote, uma arraia ou uma água-viva** com visual muito superior aos apps da Microsoft Store. Este épico completa o MVP trazendo as três espécies com animações procedurais próprias, variações de cor fofas e o painel limpo de configurações.

## 2. Escopo
### Dentro
- **Axolote:** estilo do axolote articulado de brinquedo (cabeça redonda tipo mochi, olhos de pontinho, 3 guelras achatadas em pétala de cada lado, corpo claro; *adendo de 22/12/2026:* o corpo segmentado de brinquedo deu lugar a um corpo natural, com tronco oval liso, cauda achatada dos lados em forma de remo e uma barbatana fina que nasce atrás das guelras e contorna a cauda por cima e por baixo, mantendo o rosto do brinquedo; na mesma data, a pedido do usuário, os anéis coloridos do brinquedo voltaram só na cauda, 5 escamas que afinam com ela, com o tronco liso; também a pedido do usuário, a barbatana voltou a ser uma membrana translúcida separada do corpo, transparente na base e mais opaca na borda, que nasce atrás das guelras, passa da ponta da cauda e ondula junto com o nado; as patinhas acompanham a onda do corpo, sem desgrudar, e remam em diagonal (frente-esquerda com trás-direita) no ritmo da ondulação, recolhendo junto ao corpo quanto mais rápido ele nada), ondulação do corpo ao nadar, variações de cor saturadas (Rosa Clássico, Lavanda, Dourado, Menta), comportamento exclusivo (bocejo fofo e espiar grudado na borda).
- **Arraia:** batida ondulatória suave das "asas", cauda fina acompanhando o rastro, variações de cor (Azul Oceano, Rosa Pastel, Pintada), comportamento exclusivo (planar amplo pela tela e pirueta ao receber carinho).
- **Água-viva:** cúpula pulsante com tentáculos em física de cadeia/molas, efeito bioluminescente, variações de cor (Lavanda Neon, Azul Água, Coral), comportamento exclusivo (pulso bioluminescente intenso ao toque/carinho).
- **Arraia mais detalhada (adendo pós-MVP, 22/12/2026):** mesmo formato e comportamento, com mais detalhes: corpo central elevado e mais escuro que as asas, borda clara ao longo da margem, pintas espelhadas nas duas asas, olhos sobre montinhos com brilho duplo, espiráculos (os furinhos de respirar) atrás dos olhos, fileira de carocinhos na espinha, nadadeiras pélvicas ao lado da base da cauda e cauda em 7 segmentos com anéis escuros na ponta, um pequeno ferrão e uma barbatana na ponta; na barriga, fendas branquiais e boca, visíveis na pirueta. Pintas, olhos e bochechas acompanham a ondulação das asas.
- **Sapinho (adendo pós-MVP, 22/12/2026):** sapo nadador montado por partes com a silhueta de uma rã de verdade: corpo longo e hidrodinâmico que continua numa cabeça achatada e pontuda, faixa escura em cada flanco do olho até o meio do corpo, pintas no dorso, ventre creme, olhos em cúpulas no alto da cabeça olhando para a frente e para o lado, boca de orelha a orelha, bracinhos curtos sob o peito e pernas traseiras bem compridas em quatro segmentos (coxa, canela, tarso e dedos longos com membrana) que ficam esticadas para trás no planeio; ao nadar aparece quase de perfil e, sentado na borda de uma janela, fica inclinado com as pernas dobradas; nome padrão **"Perereco"**, variações de cor (Verde Folha, Azul Dardo, Tangerina), nada de peito (chute rápido das pernas para trás, planeio com as pernas esticadas e recuperação lenta enquanto os braços remam; parado, bate as pernas devagar) e tem comportamento exclusivo (coaxar inflando o papo ao receber carinho ou sozinho; pernada forte ao ser cutucado ou ao grudar na borda).
- **10 cores por espécie (adendo pós-MVP, 22/12/2026, a pedido do usuário):** cada pet tem 10 variações de cor, escolhidas em duas fileiras de 5 bolinhas nas configurações:
  | Espécie | Cores |
  |---|---|
  | Axolote | Rosa Clássico, Lavanda, Dourado, Menta, Leucístico, Selvagem, Melanóide, Cobre, Azul Céu, Pêssego |
  | Arraia | Azul Oceano, Coral Suave, Manta Noturna, Areia, Esmeralda, Pôr do Sol, Lilás, Grafite, Dourada, Água-marinha |
  | Água-viva | Bioluminescente, Ametista, Quartzo Rosa, Lua Perolada, Aurora, Âmbar, Safira, Rubi, Limão Neon, Crepúsculo |
  | Sapinho | Verde Folha, Azul Dardo, Tangerina, Limão, Morango, Dourado, Violeta, Cacau, Turquesa, Chiclete |

  As cores novas seguem a espécie: no axolote, cores reais (leucístico, selvagem, melanóide); no sapinho, sapos-dardo; na água-viva, todas translúcidas. As cores antigas continuam com o mesmo id, então perfis salvos não mudam.
- **8 espécies novas (adendo pós-MVP, 22/12/2026, a pedido do usuário):** além das 4 originais, agora há Peixinho, Baiacu, Tartaruga, Polvinho, Cavalo-marinho, Pinguim, Lontra e Baleinha, cada um com modelo 3D próprio, nado, rastro saindo do rabo, 10 cores, nome padrão e um movimento exclusivo. O movimento exclusivo dos bichos novos é o mesmo para qualquer gatilho (carinho, cutucada ou sozinho) e vai e volta em curva de sino. O cavalo-marinho nada em pé, como a água-viva, e o rastro dele sai do rabo enrolado. As configurações mostram as 12 espécies em duas colunas. Na mesma data, a pedido do usuário, os 8 modelos ganharam acabamento e passaram a ter o tamanho do axolote na tela: escamas e guelra no peixinho, com nadadeiras de raios e borda ondulada e nadadeiras pélvicas compridas; olhos saltados, biquinho e espinhos curtos sempre visíveis no baiacu; placas de verdade no casco da tartaruga, com cabeça pintada e nadadeiras em asa; sardinhas, ventosas e pontas enroladas no polvinho; anéis em relevo, espinhos nas costas, coroinha e nadadeira atrás do olho no cavalo-marinho; pinguim chibi de barriga branca à vista, óculos brancos, bico de duas partes e pezinhos com dedos; almofadinhas no focinho, orelhinhas, pés com membrana e uma conchinha na barriga quando boia, na lontra; e nadadeira dorsal, cauda entalhada, sulcos e pintinhas na baleinha.
  | Espécie | Nome padrão | Visual | Movimento exclusivo | Cores |
  |---|---|---|---|---|
  | Peixinho (`fish`) | Beto | corpo oval, cauda de véu em leque, nadadeiras dorsal e anal longas e nadadeiras peitorais pequenas que tremulam | abre todas as nadadeiras de véu (cauda, dorsal e anal) para se exibir (`fin_flare`) | Azul Real, Vermelho Rubi, Dourado, Koi, Galáxia, Esmeralda, Algodão-doce, Orquídea Negra, Platina, Pôr do Sol |
  | Baiacu (`pufferfish`) | Bolota | corpo redondo com pintas no dorso, barriga clara e nadadeirinhas rápidas | infla e vira uma bola, com espinhos macios saindo pelo corpo e boquinha de "o" (`puff_up`) | Areia, Limão, Céu, Pêssego, Menta, Lilás, Rosinha, Pintado, Coral, Noturno |
  | Tartaruga (`turtle`) | Tuca | casco em domo com placas e borda clara, cabeça redonda no pescoço, nadadeiras da frente compridas que remam juntas | recolhe a cabeça e as nadadeiras para dentro do casco e fecha os olhos (`shell_hide`) | Verde Mar, Pente, Oliva, Couro, Coral, Oceano, Menta, Lavanda, Ensolarada, Chocolate |
  | Polvinho (`octopus`) | Polvilho | cabeça redonda à frente, olhos dos lados e 8 tentáculos que seguem atrás ondulando, mais claros por baixo | solta uma nuvenzinha de tinta atrás de si (`ink_puff`) | Coral, Roxinho, Laranja, Anel Azul, Chiclete, Turquesa, Vermelho, Fantasminha, Mímico, Galáxia |
  | Cavalo-marinho (`seahorse`) | Pipoca | corpo em pé com anéis, focinho comprido, coroinha, nadadeira dorsal que vibra rápido e rabo enrolado | enrola o rabinho mais apertado e dança, girando e quicando (`tail_curl`) | Amarelo, Laranja, Rosa, Lavanda, Turquesa, Vermelho, Pérola, Azul, Lima, Caramelo |
  | Pinguim (`penguin`) | Picolé | corpo em torpedo deitado no nado, frente branca, bico e pezinhos laranja, asinhas que batem | bate as asinhas bem rápido, de olhinhos fechados de alegria (`flipper_flap`) | Clássico, Azulzinho, Imperador, Topetudo, Rosinha, Menta, Lilás, Filhote, Noite Polar, Cacau |
  | Lontra (`otter`) | Tita | corpo comprido, focinho claro, orelhinhas, bigodes, quatro patinhas e rabo grosso que ondula | vira de barriga para cima e boia, com as patinhas da frente juntas no peito (`float_back`) | Lontra-de-rio, Lontra-marinha, Caramelo, Cacau, Prateada, Creme, Ruivinha, Rosada, Noturna, Menta |
  | Baleinha (`whale`) | Jubinha | cabeça grande, barriga clara com sulcos, nadadeiras laterais e cauda larga que bate para cima e para baixo | solta um esguicho de água pelo espiráculo (`spout`) | Azul-baleia, Orquinha, Jubarte, Beluga, Rosinha, Narval, Turquesa, Lilás, Solar, Noturna |
- Painel compacto de configurações em pt-BR: trocar espécie, escolher variação de cor, editar nome do pet, escolher Nível de Caos e ativar/desativar "Iniciar com o sistema".

### Fora
- Múltiplos pets simultâneos (`RN-04`).
- Chapéus/acessórios desbloqueáveis (pós-MVP).

## 3. Casos de uso (visão geral)
| ID | Caso de uso | Ator | Requisitos | Repositórios | Status |
|---|---|---|---|---|---|
| UC-03.01 | Trocar entre Axolote, Arraia e Água-viva com personalidades exclusivas | Usuário do PC | RF-002, RF-011, RN-04, RNF-003 | app | feito |
| UC-03.02 | Personalizar nome, cor e início automático com o sistema | Usuário do PC | RF-009, RF-010, RF-012, RN-06 | app | feito |

## 4. Detalhe dos casos de uso

### UC-03.01 — Trocar entre Axolote, Arraia e Água-viva com personalidades exclusivas
- **Ator e pré-condições:** Aplicativo em execução; painel de configurações ou menu rápido aberto.
- **Fluxo principal:**
  1. O usuário seleciona uma das quatro espécies: **Axolote**, **Arraia**, **Água-viva** ou **Sapinho**.
  2. O pet ativo na tela é substituído imediatamente pela espécie escolhida (sempre 1 pet por vez), mantendo a posição visível na tela.
  3. O renderizador aplica a animação procedural característica da espécie em 30–60 FPS e ativa seu comportamento exclusivo (Axolote: bocejo/grudar na borda; Arraia: planar amplo/pirueta; Água-viva: pulso bioluminescente ao toque; Sapinho: coaxar e pernada forte).
- **Fluxos alternativos e de erro:**
  - Se a variação de cor anteriormente selecionada não existir na nova espécie, aplica automaticamente a variação padrão da espécie escolhida.
- **Regras de negócio:** RN-04.
- **Critérios de aceite:**
  - Dado o Axolote ativo na tela, quando o usuário seleciona Arraia ou Água-viva, então o pet muda imediatamente para a nova espécie mantendo apenas 1 pet ativo na tela.
  - Dado cada uma das três espécies ativas, quando recebem carinho ou executam comportamento autônomo, então cada espécie apresenta sua animação procedural e comportamento exclusivo sem quedas bruscas de fluidez.
- **Dados e contrato (alto nível):** Catálogo `SpeciesDefinition` (`axolotl`, `stingray`, `jellyfish`), paletas de cor e comportamento exclusivo por espécie.
- **Interface:** Seletor visual das 4 espécies (grade 2×2) no painel de configurações e renderização procedural 3D (Three.js) desenhada no Canvas 2D.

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
