# EP-01 — Overlay transparente, bandeja e base do pet

> **Objetivo:** Colocar o pet vivo sobre a área de trabalho em uma janela transparente *always-on-top* que nunca atrapalha cliques externos, controlada pela bandeja do sistema e com persistência local segura.
> **Requisitos:** RF-001 · RF-008 · RF-010 · RNF-001 · RNF-002 · RNF-003 · RNF-004 · RNF-005 · RN-02 · RN-03 · RN-05 · RN-06
> **Decisões:** [ADR-001](../../decisions/ADR-001-stack-e-motor-desktop.md), [ADR-002](../../decisions/ADR-002-organizacao-do-repositorio.md), [ADR-003](../../decisions/ADR-003-estrategia-de-testes.md), [ADR-004](../../decisions/ADR-004-qualidade-e-ferramentas.md)
> **Prioridade:** 1 · **Status:** pronto para sprint · **Sprint:** S01

## 1. Por que este épico
Sem um overlay transparente confiável, *click-through* perfeito e um botão rápido de pausa na bandeja, qualquer pet de área de trabalho vira um incômodo real. Este épico constrói a fundação do app no Windows e Linux e garante que o produto seja leve e agradável desde o primeiro minuto.

## 2. Escopo
### Dentro
- Janela transparente sem bordas, sempre no topo, sem ícone na barra de tarefas (apenas bandeja) e sem roubar foco de teclado.
- *Click-through* seletivo nas áreas transparentes ao redor do pet.
- Ícone na bandeja do sistema com menu em pt-BR (Modo Foco, Dar petisco, Nível de Caos, Configurações, Sair).
- Salvamento e leitura local em JSON com recuperação segura caso o arquivo esteja ausente ou corrompido.

### Fora
- Múltiplos monitores avançados (no MVP, opera na área útil do monitor principal).
- Sincronização em nuvem ou conta de usuário.

## 3. Casos de uso (visão geral)
| ID | Caso de uso | Ator | Requisitos | Repositórios | Status |
|---|---|---|---|---|---|
| UC-01.01 | Abrir overlay transparente com click-through seletivo | Usuário do PC | RF-001, RNF-001, RNF-002, RNF-003, RNF-004, RN-02, RN-03 | app | pendente |
| UC-01.02 | Controlar o pet pela bandeja e Modo Foco | Usuário do PC | RF-008, RN-05, RN-06 | app | pendente |
| UC-01.03 | Persistir e recuperar preferências locais | Usuário do PC | RF-010, RNF-004, RNF-005 | app | pendente |

## 4. Detalhe dos casos de uso

### UC-01.01 — Abrir overlay transparente com click-through seletivo
- **Ator e pré-condições:** Usuário do PC abre o aplicativo no Windows 10/11 ou Linux (X11/XWayland).
- **Fluxo principal:**
  1. O aplicativo inicializa sem conexão com a internet e cria uma janela transparente sem bordas cobrindo a área útil da tela, configurada como sempre no topo e sem foco automático.
  2. O pet padrão (Axolote) aparece nadando suavemente em 30–60 FPS.
  3. Quando o ponteiro do mouse está sobre áreas transparentes, os cliques passam diretamente para os aplicativos abaixo.
  4. Quando o ponteiro entra na área de colisão do pet, a janela habilita a interação para permitir carinho, clique ou arraste.
- **Fluxos alternativos e de erro:**
  - Se o monitor mudar de resolução, a área útil do overlay é recalculada automaticamente para manter o pet visível.
- **Regras de negócio:** RN-02, RN-03.
- **Critérios de aceite:**
  - Dado o app aberto sobre um navegador ou editor de texto, quando o usuário clica fora da silhueta do pet, então o clique atinge a janela de baixo normalmente e o foco de digitação permanece no outro aplicativo.
  - Dado o app aberto em repouso por 5 minutos sem internet, quando observado no monitor de sistema, então o consumo médio permanece abaixo de 5% de CPU e 150 MB de RAM sem erros de rede.
- **Dados e contrato (alto nível):** Estado da janela overlay (bounds da área útil, hitbox do pet, flag de ignore-cursor).
- **Interface:** Overlay transparente em tela cheia (sem bordas nem barra de título).

### UC-01.02 — Controlar o pet pela bandeja e Modo Foco
- **Ator e pré-condições:** Aplicativo em execução com ícone visível na bandeja do sistema (*system tray*).
- **Fluxo principal:**
  1. O usuário clica no ícone do app na bandeja do sistema.
  2. O menu em pt-BR exibe as ações: "Modo Foco (pausar)", "Dar petisco", "Nível de Caos", "Configurações" e "Sair".
  3. Ao clicar em "Modo Foco", o pet é ocultado imediatamente e o loop de animação/travessuras é pausado.
  4. Ao desmarcar "Modo Foco", o pet retorna suavemente à tela.
- **Fluxos alternativos e de erro:**
  - Clicar em "Sair" salva o estado atual e encerra o processo de forma limpa.
- **Regras de negócio:** RN-05, RN-06.
- **Critérios de aceite:**
  - Dado o pet ativo na tela, quando o usuário ativa "Modo Foco" na bandeja do sistema, então o pet desaparece imediatamente e não executa animações nem interações até o Modo Foco ser desativado.
  - Dado o menu da bandeja aberto, quando o usuário lê todas as opções, então todos os rótulos estão em português (pt-BR).
- **Dados e contrato (alto nível):** Estado booleano `focusMode` no estado da aplicação.
- **Interface:** Menu nativo de bandeja do sistema (*system tray*).

### UC-01.03 — Persistir e recuperar preferências locais
- **Ator e pré-condições:** Aplicativo iniciando ou sofrendo alteração de preferência pelo usuário.
- **Fluxo principal:**
  1. Ao alterar espécie, variação de cor, nome, Nível de Caos ou iniciar com o sistema, o app grava o JSON de preferências no diretório local de dados do usuário.
  2. Ao reabrir o aplicativo, o arquivo é lido e todas as preferências são restauradas antes de renderizar o pet.
- **Fluxos alternativos e de erro:**
  - Se o arquivo não existir (primeira execução) ou estiver corrompido/inválido, o app restaura os valores padrão (Axolote rosa, Nível de Caos `Normal`), recria o arquivo válido e abre normalmente sem travar.
- **Regras de negócio:** RN-04.
- **Critérios de aceite:**
  - Dado que o usuário alterou o nome do pet e o Nível de Caos para `Travesso`, quando fecha e reabre o app, então o pet inicia com o nome salvo e Nível de Caos `Travesso`.
  - Dado que o arquivo de estado local está corrompido ou com JSON inválido, quando o app é iniciado, então o aplicativo abre normalmente com o estado padrão sem fechar inesperadamente.
- **Dados e contrato (alto nível):** `PetProfile` (`species`, `colorVariant`, `name`, `chaosLevel`, `autostart`, `version`).
- **Interface:** Sem interface própria (transparente ao usuário).

## 5. Dependências e riscos
- **Risco técnico:** implementação de *click-through* seletivo entre Windows (Win32/WebView2) e Linux (X11/Wayland). Deve ser validada logo no início da S01.

## 6. Lacunas
Ver `PC-004` em [perguntas-ao-cliente.md](../../docs/perguntas-ao-cliente.md).
