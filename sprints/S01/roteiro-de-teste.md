# Roteiro de teste — Sprint S01

> **Pré-condição já verificada:** as bibliotecas GTK/GLib/WebKitGTK foram instaladas no host e as suítes automáticas `fast` (Vitest `50/50` e `cargo test` `14/14`) e `build` (`npm run build && cargo check`) passaram.
> **Pré-requisito de execução desktop:** no Linux, execute em sessão gráfica X11 ou XWayland; no Windows 10/11, execute diretamente no desktop.

## Na tela

1. **Persistência e sincronização do Nível de Caos entre bandeja, menu rápido e saída limpa**
   - **Onde:** aplicativo desktop iniciado via `npm --prefix app run tauri dev` (ícone na bandeja do sistema com tooltip `"tomagotchi-2027"` e menu de clique direito sobre o Axolote).
   - **O que fazer:** clique no ícone da bandeja e confira todos os rótulos: `"Modo Foco (pausar)"`, `"Nível de Caos"` (`"Calmo"`, `"Normal"`, `"Travesso"`), `"Configurações"` (visível e desabilitado nesta sprint) e `"Sair"`. Selecione `"Nível de Caos"` → `"Travesso"`. Em seguida, clique com o botão direito sobre o Axolote para abrir o menu rápido (`"Nível de Caos"` com `"Calmo"`, `"Normal"`, `"Travesso"` e `"Modo Foco (pausar)"`), alterne várias vezes seguidas entre `"Calmo"`, `"Normal"` e `"Travesso"`, terminando em `"Calmo"`. Por fim, abra a bandeja, confira a marcação e clique em `"Sair"`; reabra com `npm --prefix app run tauri dev` e confira novamente a bandeja e o menu rápido.
   - **O que deve acontecer:** todos os itens da bandeja e do menu rápido estão em pt-BR; a opção selecionada no menu rápido (`"● Calmo"`) reflete imediatamente a marcação na bandeja; clicar em `"Sair"` encerra o processo de forma limpa sem erro; e ao reabrir o app, o nível `"Calmo"` permanece selecionado. `(S01-AP-02, S01-AP-04, S01-AP-06)`

2. **Persistência no navegador durante desenvolvimento frontend**
   - **Onde:** navegador aberto no endereço exibido por `npm --prefix app run dev` (ex.: `http://localhost:1420`).
   - **O que fazer:** clique com o botão direito sobre o Axolote, escolha `"Travesso"` no menu rápido e recarregue a página (`F5`). Se quiser confirmar o registro local, abra as ferramentas de desenvolvedor em Local Storage (`tomagotchi-2027.pet-profile`).
   - **O que deve acontecer:** após recarregar a página, o Axolote volta mantendo `"● Travesso"` ativo no menu rápido e salvo em `tomagotchi-2027.pet-profile`. `(S01-AP-06)`

3. **Janela overlay transparente, sem foco e click-through seletivo sobre outros aplicativos**
   - **Onde:** `npm --prefix app run tauri dev` rodando sobre um editor de texto (ex.: bloco de notas com texto sendo digitado) ou navegador aberto.
   - **O que fazer:** posicione o cursor dentro do editor de texto abaixo da janela, digite algumas palavras (ex.: `"teste de foco"`), clique em diferentes pontos transparentes longe do Axolote e depois passe o cursor diretamente sobre o corpo do Axolote.
   - **O que deve acontecer:** a janela overlay cobre a área útil do monitor principal sem bordas nem barra de título, permanece sempre no topo (*always-on-top*), não aparece na barra de tarefas e não rouba o foco do editor; cliques fora da silhueta do Axolote atingem o editor normalmente mantendo o cursor de texto ativo, e o cursor só passa a interagir quando entra na área do pet. `(S01-AP-01, S01-AP-03)`

4. **Modo Foco na bandeja e no menu rápido**
   - **Onde:** `npm --prefix app run tauri dev` sobre um navegador ou editor aberto, com o Axolote visível na tela.
   - **O que fazer:** anote onde o Axolote está nadando, abra a bandeja (ou o menu rápido de clique direito no pet) e clique em `"Modo Foco (pausar)"`. Clique exatamente sobre a posição onde o Axolote estava há pouco. Depois, desmarque `"Modo Foco (pausar)"` na bandeja.
   - **O que deve acontecer:** ao ativar `"Modo Foco (pausar)"`, o Axolote desaparece imediatamente e os cliques sobre a área antes ocupada por ele atravessam direto para a janela abaixo; ao desmarcar, o Axolote reaparece em transição suave e retoma o nado. `(S01-AP-02)`

5. **Ajuste de resolução ou redimensionamento mantendo limites e click-through**
   - **Onde:** `npm --prefix app run tauri dev` (alterando a resolução ou escala do monitor nas configurações do sistema) e, complementarmente, `npm --prefix app run dev` (redimensionando a janela do navegador até ficar bem estreita e depois ampla).
   - **O que fazer:** com o Axolote nadando próximo a uma borda, reduza e depois aumente o tamanho da área útil/janela e tente clicar fora e em cima do Axolote após a mudança.
   - **O que deve acontecer:** o Axolote permanece sempre visível dentro da nova área útil sem sumir fora da tela e a área clicável continua alinhada ao corpo em movimento sem bloquear o restante da tela. `(S01-AP-03)`

6. **Arraste rápido sobre outras janelas, captura do cursor e soltura nas bordas**
   - **Onde:** `npm --prefix app run tauri dev` sobre outra janela aberta (ex.: editor ou navegador).
   - **O que fazer:** pressione e segure o botão esquerdo do mouse sobre o Axolote, arraste-o rapidamente cruzando a tela até bem próximo de uma das bordas (ou barra de tarefas) e solte o botão; em seguida, clique em uma área vazia da janela abaixo.
   - **O que deve acontecer:** durante o arraste o Axolote exibe a pose de segurado/balançando e não perde a captura do mouse mesmo em movimento rápido sobre outras janelas; ao soltar perto da borda, ele fica dentro da área visível, retoma o nado suavemente e o click-through volta a funcionar imediatamente fora do corpo do pet. `(S01-AP-05)`

7. **Travessuras por Nível de Caos, chamado por chacoalhar o mouse e balão carente**
   - **Onde:** `npm --prefix app run tauri dev` sobre um editor de texto em uso.
   - **O que fazer:**
     1. Coloque o Nível de Caos em `"Travesso"` e mexa o mouse normalmente enquanto digita no editor por ~15–20 s; observe se solta bolhas e se aproxima do cursor.
     2. Deixe o pet sem interação por ~15–25 s sem clicar nele até aparecer o balãozinho carente.
     3. Troque para `"Calmo"`, deixe o cursor longe do Axolote e chacoalhe o mouse rapidamente de um lado para o outro (3+ reversões rápidas).
   - **O que deve acontecer:** em `"Travesso"`, as travessuras e bolhas acontecem com mais frequência e mais perto do cursor, sem roubar o foco de digitação; após inatividade sem punição, surge um balão em pt-BR (como `"Ei, faz um carinho? 💙"`, `"Tô com saudade..."`, `"Olha eu aqui! ✨"` ou `"Brinca comigo?"`); em `"Calmo"`, ele prefere as bordas, mas ao chacoalhar o mouse longe dele ele detecta o chamado e nada rapidamente até próximo ao ponteiro. `(S01-AP-04, S01-AP-07)`

8. **Carinho e cutucadas repetidas ("bravinho fofo")**
   - **Onde:** `npm --prefix app run tauri dev` (ou `npm --prefix app run dev`).
   - **O que fazer:** faça um clique suave ou passe o cursor repetidamente sobre o Axolote para fazer carinho; depois que acalmar, clique sobre ele 4 ou mais vezes em menos de 2 segundos.
   - **O que deve acontecer:** no carinho, o Axolote mostra expressão feliz com partículas de coração e brilhos subindo; após 4+ cliques rápidos, ele infla as bochechas em expressão de "bravinho fofo" e depois retorna suavemente ao nado normal. `(S01-AP-05)`

9. **Nado autônomo e animação procedural em Canvas 2D por 30 segundos**
   - **Onde:** `npm --prefix app run tauri dev` (ou `npm --prefix app run dev`), sem tocar no mouse sobre o pet.
   - **O que fazer:** observe o Axolote livremente na tela por 30 segundos contínuos.
   - **O que deve acontecer:** a cauda sinuosa, as brânquias externas e as piscadas animam em cadência fluida (30–60 FPS) sem piscar/flicker de transparência, alternando naturalmente entre nado suave, flutuação em repouso e espiadas próximas às bordas da área útil. `(S01-AP-03)`

## No terminal

1. **Lint estrito do backend Rust (overlay, bandeja e persistência):**
   - **Comando:**
     ```bash
     cargo clippy --manifest-path app/src-tauri/Cargo.toml -- -D warnings
     ```
   - **Resultado esperado:** compilação e análise estática concluem com código de saída `0` e zero avisos (*warnings*). `(S01-AP-04)`

2. **Integridade de `pet-profile.json` e ausência de arquivos temporários residuais:**
   - **Comando (Linux, após executar o passo 1 de `## Na tela`):**
     ```bash
     ls -la "${XDG_DATA_HOME:-$HOME/.local/share}/com.henrykaysai.tomagotchi2027/" && cat "${XDG_DATA_HOME:-$HOME/.local/share}/com.henrykaysai.tomagotchi2027/pet-profile.json"
     ```
     *(No Windows PowerShell: `Get-ChildItem "$env:APPDATA\com.henrykaysai.tomagotchi2027"; Get-Content "$env:APPDATA\com.henrykaysai.tomagotchi2027\pet-profile.json"`)*
   - **Resultado esperado:** apenas `pet-profile.json` existe no diretório (nenhum arquivo `*.tmp` residual), contendo JSON válido com `"chaosLevel"` igual ao último nível selecionado (`"calm"`, `"normal"` ou `"mischievous"`). `(S01-AP-02, S01-AP-06)`

3. **Consumo médio de CPU/RAM por 5 minutos e operação 100% offline:**
   - **Comando (com a internet desconectada e `npm --prefix app run tauri dev` rodando por 5 minutos sobre outras janelas, alternando entre repouso e modo normal):**
     ```bash
     pid=$(pgrep -x tomagotchi-2027 | head -n1); for i in 1 2 3 4 5; do ps -p "$pid" -o pid,%cpu,rss,comm; sleep 60; done
     ```
   - **Resultado esperado:** média de `%CPU` abaixo de `5.0`, `RSS` abaixo de `153600` KB (150 MB) nas 5 medições, e zero mensagens de erro de rede no terminal do `tauri dev`. `(S01-AP-01, S01-AP-03)`

## Ficou de fora

- `S01-AP-01` (instalação de `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`, execução de `cargo check` e abertura do overlay): instalação e `cargo check` **descartados** porque já passaram na suíte `build` no host após a instalação das bibliotecas; a verificação visual da janela overlay foi **agrupada** no passo 3 de `## Na tela`.
- `S01-AP-01` (execução em repouso por 5 minutos desconectado da internet com < 5% CPU e < 150 MB RAM): **agrupada** com a medição de 5 minutos em modo normal de `S01-AP-03` no passo 3 de `## No terminal`.
- `S01-AP-02` (clique na bandeja em pt-BR e persistência em `pet-profile.json`): **agrupada** no passo 1 de `## Na tela` (rótulos e seleção) e no passo 2 de `## No terminal` (conteúdo de `pet-profile.json`).
- `S01-AP-02` (alterar Nível de Caos, clicar em `"Sair"` e preservar escolha ao reabrir): **agrupada** no passo 1 de `## Na tela`.
- `S01-AP-03` (5 minutos em modo normal sobre outras janelas com < 5% CPU, < 150 MB RAM e sem roubo de foco): medição de CPU/RAM **agrupada** no passo 3 de `## No terminal`; verificação de não roubar foco **agrupada** nos passos 3 e 7 de `## Na tela`.
- `S01-AP-04` (chamado por mouse, bolhas, balão carente pt-BR, menu rápido e `overlay://cursor-moved` sem roubo de foco): troca de Nível de Caos pelo menu rápido **agrupada** no passo 1 de `## Na tela`; chamado por mouse, bolhas, balão carente e ausência de roubo de foco cobertos no passo 7 de `## Na tela`.
- `S01-AP-04` (`cargo check` e `cargo clippy -- -D warnings` no backend Rust): `cargo check` **descartado** por já ter passado na suíte `build`; `cargo clippy` mantido no passo 1 de `## No terminal`.
- `S01-AP-05` (renderização visual de carinho, cutucadas 4+ em < 2 s e pose de segurado/balançando ao arrastar): carinho e cutucadas cobertos no passo 8 de `## Na tela`; pose de segurado e retomada suave ao soltar **agrupadas** no passo 6 de `## Na tela`.
- `S01-AP-06` (alternâncias no menu rápido sincronizando bandeja e `pet-profile.json` sem `.tmp` residuais): fluxo de alternância e sincronia na interface **agrupado** no passo 1 de `## Na tela`; checagem do arquivo e ausência de `.tmp` em disco no passo 2 de `## No terminal`.
