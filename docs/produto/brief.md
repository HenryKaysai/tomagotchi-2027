# Briefing — tomagotchi-2027

> **Status:** aprovado · **Data:** 2026-12-17 · **Versão:** 0.2

## Visão
Um aplicativo desktop leve e carismático de animal digital aquático (axolote, arraia ou água-viva) que vive sobre a tela do computador e "incomoda" quem está usando o PC com personalidade, movimento fluido e zero frustração técnica.

## Problema
Os aplicativos de *desktop pet* disponíveis na Microsoft Store têm visual datado, animações travadas, pouca personalidade, anúncios ou atrapalham de verdade (roubam foco do teclado ou bloqueiam cliques na tela). Falta um pet digital bonito, expressivo e feito sob medida que faça companhia — e dê umas incomodadas divertidas — enquanto a pessoa trabalha, estuda ou navega.

## Público e contexto
| Perfil | Situação de uso | Dor principal |
|---|---|---|
| Usuária principal (namorada) | Usa Windows no dia a dia (trabalho, estudo, lazer) e quer um bichinho aquático (axolote, arraia ou água-viva) vivendo na tela | Pets da Microsoft Store são feios/sem graça; quer um bichinho fofo que realmente interaja e a incomode na tela |
| Usuários casuais de desktop pets (futuro) | Pessoas que gostam de *cozy apps*, personalização de área de trabalho e companhia passiva no PC | Apps atuais consomem muita bateria/RAM ou exigem cuidado punitivo (bichinho morre se esquecer) |

## Escopo inicial
**Dentro (primeiro corte — MVP em até 2 sprints):**
- Janela overlay transparente, sempre no topo (*always-on-top*), com *click-through* nas áreas transparentes e sem roubar foco do teclado.
- Três espécies aquáticas jogáveis/selecionáveis com movimento e animações próprias: **Axolote**, **Arraia** e **Água-viva** (com ao menos 2 variações de cor por espécie).
- Comportamentos autônomos e "travessuras" na tela: nadar livremente, perseguir o cursor do mouse, espiar/grudar nas bordas da tela, pousar no topo da janela ativa, aparecer perto de onde o usuário está mexendo, soltar bolhas estouráveis e pedir atenção com balões expressivos.
- Interações diretas: fazer carinho, cutucar até ficar "bravinho fofo", chacoalhar o mouse para chamar, arrastar e soltar pela tela, estourar as bolhas que ele solta e dar petisco/comida para o pet nadar até comer.
- Controle de intensidade ("Nível de Caos": Calmo, Normal, Travesso) e **Modo Foco / Pausa** rápido pelo ícone da bandeja do sistema (*system tray*).
- Nomear o pet e persistir estado/preferências localmente (100% offline, sem conta, sem morte punitiva).
- Empacotamento executável para **Windows** (prioridade da usuária principal) e suporte de desenvolvimento/execução em **Linux**.

**Fora (explicitamente no MVP):**
- Publicação paga na Microsoft Store ou Steam (fica para pós-MVP).
- Múltiplos pets simultâneos na tela (MVP começa com 1 pet ativo por vez, podendo trocar de espécie).
- Loja de acessórios, economia de moedas, minigames complexos ou progressão RPG.
- Multiplayer, nuvem, login, telemetria ou anúncios.
- Suporte a macOS e mobile.

## Como medimos sucesso
- A usuária principal instala no Windows, escolhe seu bichinho (axolote, arraia ou água-viva) e mantém o app rodando no dia a dia por mais de 1 semana sem desinstalar por irritação ou bug.
- O app não bloqueia cliques fora do pet, não rouba foco de digitação e mantém uso baixo de CPU/RAM em repouso.
- As travessuras arrancam risada/reação positiva ("ele realmente me incomoda do jeito certo").

## Restrições
- **Prazo:** sem prazo rígido; projeto pessoal/presente pensado para MVP enxuto em até 2 sprints.
- **Orçamento:** zero (ferramentas, engine/framework e assets gratuitos ou produzidos sob medida).
- **Dados e privacidade:** 100% offline, apenas arquivo de configuração/estado local; nenhum dado pessoal coletado ou enviado.
- **Plataforma:** Windows 10/11 como alvo principal de uso; Linux como ambiente de desenvolvimento do autor.
- **Repositório:** único (`tomagotchi-2027`), com código em `app/`.

## Riscos
- **Click-through e transparência entre Windows e Linux:** comportamento de janelas transparentes *per-pixel* e captura seletiva de mouse varia bastante entre stacks e sistemas operacionais (endereçado na ADR de stack).
- **Linha tênue entre "incomodar fofo" e "atrapalhar de verdade":** mitigado pelo seletor de Nível de Caos e atalho imediato de Modo Foco na bandeja.
- **Arte e fluidez de movimento:** o diferencial contra os apps da Microsoft Store é o visual bonito e movimento orgânico; animação procedural (cauda/asas/tentáculos) pode dar muito mais vida do que sprites rígidos.
- Perguntas em aberto registradas em [perguntas-ao-cliente](../perguntas-ao-cliente.md).
