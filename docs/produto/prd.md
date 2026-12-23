# PRD — tomagotchi-2027

> **Status:** aprovado · **Versão:** 0.2 · **Data:** 2026-12-17
> **Modo:** rápido (gerado a partir do pedido inicial; refinar com o usuário antes de aprovar)
> **Origem:** [briefing](brief.md)

## 1. Objetivo
Entregar um aplicativo desktop leve e expressivo de pet aquático (axolote, arraia ou água-viva) que vive em uma camada transparente sobre a área de trabalho do computador, interagindo com o cursor e a tela de forma divertida e carismática ("incomodando" na medida configurada) sem atrapalhar a usabilidade real do sistema operacional.

## 2. Perfis de usuário
| Perfil | Pode | Não pode |
|---|---|---|
| Usuário do PC | Escolher espécie/cor, nomear o pet, interagir (carinho, arrastar, alimentar), ajustar Nível de Caos, ativar Modo Foco, fechar pela bandeja | — (app local, perfil único) |

## 3. Requisitos funcionais
| ID | Requisito | Critério verificável | Prioridade | Origem |
|---|---|---|---|---|
| RF-001 | Overlay transparente sempre no topo com *click-through* | Dado o app aberto sobre outro programa (ex.: navegador ou editor), quando o usuário clica fora da silhueta do pet, então o clique passa normalmente para a janela de baixo e o app não rouba o foco do teclado | Alta | bloco A |
| RF-002 | Seleção de espécie (Axolote, Arraia, Água-viva, Sapinho) | Dado o menu do pet aberto, quando o usuário escolhe entre Axolote, Arraia, Água-viva ou Sapinho, então o pet ativo na tela muda imediatamente para a espécie selecionada com sua animação e movimento característicos | Alta | bloco A |
| RF-003 | Movimento autônomo orgânico pela área de trabalho | Dado o app rodando sem interação manual, quando passam alguns segundos, então o pet nada de forma fluida respeitando os limites da tela (e barra de tarefas), alternando entre nadar, flutuar/descansar e explorar bordas | Alta | bloco B |
| RF-004 | Travessuras e "incomodar" na tela | Dado o Nível de Caos em `Normal` ou `Travesso`, quando o usuário move o mouse ou fica inativo por um intervalo, então o pet executa comportamentos travessos (ex.: perseguir o cursor, nadar bem na frente do ponteiro, espiar da borda da tela, soltar bolhas que sobem na tela ou exibir balãozinho carente) | Alta | bloco A |
| RF-005 | Interação direta: carinho e arrastar/soltar | Dado o pet visível na tela, quando o usuário clica/passa o mouse fazendo carinho ou arrasta o pet para outro ponto da tela, então o pet exibe reação visual imediata (corações/brilho/expressão ao receber carinho; reação de "segurado" ao arrastar e retorno suave ao nado ao soltar) | Alta | bloco B |
| RF-006 | Alimentar o pet com petiscos na tela | Dado o menu rápido do pet (clique direito ou bandeja), quando o usuário aciona "Dar petisco", então um petisco surge na tela e o pet nada até ele para comê-lo com animação de satisfação | Média | bloco B |
| RF-007 | Controle de Nível de Caos (`Calmo`, `Normal`, `Travesso`) | Dado o menu de configurações ou bandeja do sistema, quando o usuário altera o Nível de Caos, então a frequência e proximidade das travessuras em relação ao cursor mudam imediatamente | Alta | bloco B |
| RF-008 | Bandeja do sistema (*system tray*) e Modo Foco / Pausa | Dado o app em execução, quando o usuário clica no ícone da bandeja e ativa "Modo Foco" (ou usa o atalho), então o pet sai de cena/pausa imediatamente sem encerrar o app, e retorna ao desativar o Modo Foco | Alta | bloco B |
| RF-009 | Personalização básica (nome e variação de cor) | Dado o painel de configurações, quando o usuário altera o nome do pet ou escolhe uma variação de cor da espécie (mínimo 2 por espécie), então o visual e o nome são atualizados imediatamente | Média | bloco B |
| RF-010 | Persistência local de estado e preferências | Dado o usuário ter escolhido espécie, cor, nome e Nível de Caos, quando o app é fechado e reaberto, então todas as escolhas são restauradas automaticamente | Alta | bloco B |
| RF-011 | Personalidade específica por espécie | Dado cada uma das 4 espécies ativas, quando executam travessuras ou recebem carinho, então cada espécie exibe ao menos 1 comportamento visual exclusivo (Axolote: bocejo/grudar na borda; Arraia: planar/pirueta ampla; Água-viva: pulso bioluminescente/brilho ao toque; Sapinho: nada de peito com a pernada de sapo, coaxa inflando o papo e dá uma pernada forte ao ser cutucado) | Média | bloco B |
| RF-012 | Iniciar com o sistema (opcional) | Dado o painel de configurações, quando o usuário marca ou desmarca "Iniciar com o Windows/sistema", então a preferência é salva e aplicada ao início de sessão do SO | Baixa | bloco C |
| RF-013 | Estourar bolhas soltas pelo pet | Dado que o pet soltou bolhas subindo na tela, quando o usuário clica sobre uma bolha, então ela estoura com animação de respingo/partículas e o pet reage com curiosidade ou alegria. As bolhas são discretas por padrão (35% do tamanho original e 20% de opacidade) e o usuário ajusta tamanho e opacidade nas configurações; com opacidade 0% o pet não solta bolhas | Média | revisão usuário |
| RF-014 | Chamar o pet chacoalhando o mouse | Dado o pet nadando distante do ponteiro e fora do Modo Foco, quando o usuário chacoalha rapidamente o mouse de um lado para o outro, então o pet nota o gesto e nada rapidamente até próximo do cursor | Média | revisão usuário |
| RF-015 | Cutucar o pet até ficar "bravinho fofo" | Dado o pet visível na tela, quando o usuário clica nele várias vezes seguidas em curto intervalo (ex.: 4+ cliques em 2 segundos), então o pet entra em reação de "bravinho fofo" específica da espécie (ex.: axolote inflando bochechas, arraia dando um giro rápido, água-viva dando um "choquinho" visual) e depois se acalma | Média | revisão usuário |
| RF-016 | Pousar/espiar no topo da janela ativa | Dado o app rodando no Windows com outra janela em foco (ex.: navegador), quando o pet entra no comportamento de pousar/espiar, então ele se posiciona sobre a borda superior da janela ativa olhando para baixo; se o SO não fornecer a geometria da janela (ex.: Linux Wayland), faz fallback elegante para a borda superior/inferior da tela | Média | revisão usuário |
| RF-017 | Modos de movimentação na tela | Dado o painel de configurações, quando o usuário escolhe um dos 5 modos, ordenados do que mais atrapalha ao que menos atrapalha, então o pet passa a se mover assim na hora e a escolha fica salva: **Explorador** (tela toda e todas as travessuras; padrão), **Tranquilo** (tela toda, mais devagar e parando mais, sem perseguir o mouse nem cruzar a frente soltando bolhas), **Pelas bordas** (só passeia pelas beiradas da tela, sem cruzar o meio), **Cantinho** (fica no canto da tela mais próximo de onde foi deixado; arrastar troca o canto) e **Quietinho** (fica boiando onde o usuário deixar). Chamar com o mouse, dar petisco e arrastar funcionam em todos os modos | Média | revisão usuário |
| RF-018 | Tamanho do pet | Dado o painel de configurações, quando o usuário ajusta o controle "Tamanho do pet" (de 50% a 200%, padrão 100%), então o desenho, a área de clique e a distância que o pet mantém das bordas mudam na hora, sem perder nitidez, e a escolha fica salva | Média | revisão usuário |

## 4. Requisitos não funcionais
| ID | Requisito | Critério verificável | Prioridade |
|---|---|---|---|
| RNF-001 | Baixo consumo de recursos em segundo plano | Dado o app rodando em modo normal por 5 minutos, quando medido no monitor do sistema, então o uso médio de CPU fica abaixo de 5% e RAM abaixo de 150 MB | Alta |
| RNF-002 | Compatibilidade Windows 10/11 (alvo principal) e Linux (dev) | Dado o build gerado para Windows 10/11 (`.exe` / instalador), quando executado sem dependências extras instaladas, então abre o pet com transparência e *click-through* funcionando | Alta |
| RNF-003 | Movimento suave sem engasgos | Dado o pet nadando na tela, quando observado em movimento contínuo, então a animação mantém cadência estável (mínimo 30 FPS, alvo 60 FPS) sem flicker de transparência | Alta |
| RNF-004 | Operação 100% offline e sem telemetria | Dado o computador desconectado da internet, quando o app é iniciado e usado em todas as funções do MVP, então funciona integralmente sem erros de rede nem envio de dados | Alta |
| RNF-005 | Recuperação segura de arquivo de estado | Dado o arquivo local de configuração corrompido ou ausente, quando o app inicia, então cria estado padrão limpo sem travar ou fechar inesperadamente | Média |

## 5. Regras de negócio
| ID | Regra | Fonte |
|---|---|---|
| RN-01 | O pet nunca morre e nunca pune o usuário por ausência; ficar tempo sem interagir apenas gera reações fofas de saudade/carência | briefing |
| RN-02 | Áreas transparentes fora da caixa/silhueta do pet jamais devem interceptar cliques destinados a outros aplicativos | briefing |
| RN-03 | O app nunca pode roubar o foco de teclado de outra janela quando o pet executa comportamentos autônomos | briefing |
| RN-04 | Apenas 1 pet fica ativo na tela por vez no MVP; trocar de espécie substitui o pet atual mantendo o perfil salvo | briefing |
| RN-05 | Em Modo Foco, o pet fica oculto/pausado e não gera animações nem notificações até ser reativado pelo usuário | briefing |
| RN-06 | Todos os textos visíveis ao usuário devem estar em português (pt-BR) | briefing |

## 6. Dados pessoais e sensíveis
Nenhum dado pessoal sensível é coletado, transmitido ou armazenado em nuvem. O app grava apenas um arquivo JSON local no diretório de dados do usuário contendo preferências (espécie, cor, nome do pet, Nível de Caos, iniciar com o sistema).

## 7. Fora de escopo
- Múltiplos pets simultâneos na tela (pós-MVP).
- Loja de chapéus/acessórios, moedas, sistema de XP ou minigames complexos (pós-MVP).
- Integração com Microsoft Store, Steam ou atualizador automático na nuvem (pós-MVP).
- Suporte a macOS, Android ou iOS.
- Efeitos sonoros complexos / música contínua (opcional pós-MVP; ver [perguntas ao cliente](../perguntas-ao-cliente.md)).

## 8. Questões em aberto
Ver [perguntas ao cliente](../perguntas-ao-cliente.md).

## 9. Histórico de versões
| Versão | Data | Mudança |
|---|---|---|
| 0.1 | 2026-12-17 | Rascunho inicial gerado a partir da ideia original (modo rápido) |
| 0.2 | 2026-12-17 | Adicionadas interações extras no MVP: estourar bolhas (RF-013), chamar chacoalhando o mouse (RF-014), cutucar/bravinho fofo (RF-015) e pousar no topo da janela ativa (RF-016) |
| 0.5 | 2026-12-22 | Pós-MVP, a pedido do usuário: axolote com corpo natural (cauda em remo com barbatana e escamas de brinquedo só na cauda) e rastro de água sutil atrás do pet (anéis de onda difusos que se abrem), saindo da ponta do rabo, modelos apontando na direção do nado, e patinhas do axolote coordenadas e presas ao corpo; balãozinho de fala menor com 54 frases curtas em ordem embaralhada (adendo em UC-02.02); 10 cores por espécie (adendo em EP-03), com bolhinhas e anéis só de vez em quando (adendos em EP-03 e UC-02.01); 8 espécies novas (Peixinho, Baiacu, Tartaruga, Polvinho, Cavalo-marinho, Pinguim, Lontra e Baleinha), cada uma com modelo 3D, 10 cores, nome padrão e movimento exclusivo (adendo em EP-03), depois refinadas com mais detalhe e no tamanho do axolote |
| 0.4 | 2026-12-22 | Pós-MVP, a pedido do usuário: modos de movimentação do mais ao menos invasivo (RF-017) e tamanho ajustável do pet (RF-018) |
| 0.3 | 2026-12-22 | Pós-MVP, a pedido do usuário: nova espécie **Sapinho** (nome padrão "Perereco") em RF-002 e RF-011; axolote redesenhado no estilo do axolote articulado de brinquedo; ajustes de tamanho e opacidade das bolhas (RF-013), discretas por padrão |
