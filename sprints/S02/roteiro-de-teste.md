# Roteiro de testes manuais — Sprint S02

Roteiro enxuto para validar em execução real no desktop o que os testes automatizados não provam (persistência real no sistema, integração com bandeja/janelas/autostart, *click-through* seletivo e renderização das 3 espécies em 30–60 FPS).

## Na tela

1. **Personalização, sincronização e persistência ao reiniciar (mais arriscado — perda de dados)**
   - **Onde entrar:** ícone `tomagotchi-2027` na bandeja do sistema → clique em `Configurações` (e depois teste também clicando com o botão direito sobre o pet → `Configurações...`).
   - **O que fazer:** na janela `Configurações — tomagotchi-2027` (`Configurações do Pet`), altere a `Espécie` (ex.: de `Axolote` para `Arraia`), escolha outra `Variação de cor` (ex.: `Coral Suave`), troque o `Nome do pet` (depois teste limpar o campo e pressionar Enter ou sair do campo) e mude o `Nível de Caos` (`Calmo`, `Normal`, `Travesso`). Em seguida, abra o menu da bandeja, clique em `Sair` e inicie o aplicativo novamente.
   - **O que deve acontecer:** sempre existe apenas 1 pet ativo na tela, na mesma posição; ao trocar para espécie sem a cor anterior, é aplicada a cor padrão da nova espécie; ao esvaziar o nome, aplica o nome padrão da espécie (conforme o aviso `Se ficar vazio, aplica o nome padrão da espécie.`); o tooltip da bandeja atualiza imediatamente para `tomagotchi-2027 — <nome>`; balões ocasionais exibem o novo nome (ex.: `<nome>: Olha eu aqui! ✨`); e após fechar por `Sair` e reabrir, espécie, cor, nome e `Nível de Caos` permanecem salvos. `(S02-AP-05, S02-AP-04)`

2. **Registro de início automático com o sistema operacional**
   - **Onde entrar:** janela `Configurações — tomagotchi-2027` → seção `Sistema` → switch `Iniciar com o sistema`.
   - **O que fazer:** ative o switch `Iniciar com o sistema`, verifique no sistema operacional (ex.: Gerenciador de Tarefas → *Inicializar* no Windows) se o aplicativo foi registrado para iniciar com a sessão, e depois desative o switch.
   - **O que deve acontecer:** ao ativar e desativar, o registro no sistema operacional acompanha o estado do switch e a preferência persiste ao reiniciar o app; caso o sistema operacional recuse permissão, o switch permanece desmarcado e aparece um aviso curto em português (ex.: `Não foi possível ativar o início automático: permissão negada pelo sistema.`) sem travar nem fechar o aplicativo. `(S02-AP-05)`

3. **Pouso e espiada no topo da janela ativa (Windows 10/11) sem roubar foco**
   - **Onde entrar:** no Windows 10/11, abra outro aplicativo em janela não maximizada (ex.: navegador ou editor de texto) e deixe o cursor de digitação ativo nele; ajuste `Nível de Caos` para `Normal` ou `Travesso` pela bandeja ou clique direito no pet.
   - **O que fazer:** continue digitando na janela aberta enquanto aguarda o pet acionar o pouso na janela; depois que ele pousar, mova a janela, minimize-a, maximize-a e troque para outra janela.
   - **O que deve acontecer:** quando o pet pousa e espia sobre a borda superior da janela em foco, a digitação continua normalmente sem perda de foco de teclado; ao mover, minimizar, maximizar ou trocar a janela ativa, o pet se solta e volta a nadar livremente (e se a janela já estiver maximizada, ele faz *fallback* pousando/espiando na borda superior ou inferior da tela). `(S02-AP-03)`

4. **Bolhas estouráveis e *click-through* seletivo sobre outros aplicativos**
   - **Onde entrar:** sobreponha o pet a uma janela interativa de outro aplicativo (ex.: navegador ou editor); aguarde o pet cruzar soltando bolhas ou chacoalhe o mouse rapidamente de um lado para o outro para chamá-lo.
   - **O que fazer:** com as bolhas subindo na tela, clique diretamente sobre uma bolha; depois clique em áreas vazias fora das bolhas e fora do pet; deixe pelo menos uma bolha subir até o topo sem clicar.
   - **O que deve acontecer:** o clique na bolha a estoura imediatamente com partículas de gotículas/respingo e o pet reage brevemente com curiosidade ou alegria; cliques fora das bolhas e fora do pet atravessam normalmente para a janela de trás sem bloquear o trabalho; e as bolhas não clicadas desaparecem suavemente ao alcançar o topo da tela. `(S02-AP-02)`

5. **Alimentação com petiscos e bloqueio no Modo Foco**
   - **Onde entrar:** clique com o botão direito sobre o pet (menu rápido) ou abra o menu do ícone `tomagotchi-2027` na bandeja do sistema.
   - **O que fazer:** acione `Dar petisco` até 3 vezes seguidas e observe o comportamento do pet; em seguida, clique em `Modo Foco (pausar)` no menu da bandeja (ou no menu de clique direito do pet), abra o menu da bandeja novamente para inspecionar o item `Dar petisco`, clique sobre a área da tela onde o pet estava e, por fim, desmarque `Modo Foco (pausar)`.
   - **O que deve acontecer:** até 3 petiscos descem/flutuam na tela, o pet nada até o mais próximo com expressão curiosa, mastiga feliz com partículas festivas ao alcançá-lo e come os demais em sequência; ao ativar `Modo Foco (pausar)`, o pet desaparece, todos os cliques atravessam a tela e o item `Dar petisco` na bandeja fica desabilitado; ao desmarcar `Modo Foco (pausar)`, o pet retorna ao nado e `Dar petisco` volta a ficar habilitado. `(S02-AP-01)`

6. **Renderização em 30–60 FPS e personalidade exclusiva: Arraia**
   - **Onde entrar:** `Configurações — tomagotchi-2027` → `Espécie` → selecione `Arraia` (`Planar e pirueta`).
   - **O que fazer:** alterne entre as cores `Azul Oceano`, `Coral Suave` e `Manta Noturna`; observe o nado e o planar amplo; faça carinho clicando suavemente ou passando o mouse sobre a Arraia; depois cutuque clicando 4 ou mais vezes seguidas em menos de 2 segundos.
   - **O que deve acontecer:** a Arraia aparece imediatamente com ondulação fluida das asas e cauda em 30–60 FPS, executa planar amplo autonomamente, faz uma pirueta ao receber carinho e dá um giro rápido ("bravinha fofa") ao ser cutucada. `(S02-AP-04)`

7. **Renderização em 30–60 FPS e personalidade exclusiva: Água-viva**
   - **Onde entrar:** `Configurações — tomagotchi-2027` → `Espécie` → selecione `Água-viva` (`Brilho e pulso`).
   - **O que fazer:** alterne entre `Bioluminescente`, `Ametista` e `Quartzo Rosa`; observe a cúpula e os tentáculos durante o nado e ao arrastar/soltar; faça carinho sobre ela; depois cutuque clicando 4 ou mais vezes seguidas em menos de 2 segundos.
   - **O que deve acontecer:** a Água-viva pulsa a cúpula com tentáculos fluidos em 30–60 FPS, emite pulso de bioluminescência intensa ao toque/carinho e exibe efeito visual de "choquinho" ao ser cutucada. `(S02-AP-04)`

8. **Renderização em 30–60 FPS e personalidade exclusiva: Axolote**
   - **Onde entrar:** `Configurações — tomagotchi-2027` → `Espécie` → selecione `Axolote` (`Bocejo e borda`).
   - **O que fazer:** alterne entre `Rosa Clássico`, `Lavanda`, `Dourado` e `Menta`; observe o comportamento autônomo próximo às bordas da tela; faça carinho e depois cutuque 4 ou mais vezes em menos de 2 segundos.
   - **O que deve acontecer:** o Axolote nada fluidamente em 30–60 FPS com cauda sinuosa e brânquias balançando, boceja e gruda/espia pelas bordas da tela, exibe corações/brilho no carinho e infla as bochechas ao ser cutucado. `(S02-AP-04)`

## No terminal

1. **Iniciar o aplicativo desktop para executar os passos na tela**
   - Comando:
     ```bash
     npm --prefix app run tauri dev
     ```
   - **Resultado esperado:** o aplicativo desktop inicia sem erros de compilação ou travamentos no terminal, abre o overlay transparente sobre a área de trabalho e exibe o ícone `tomagotchi-2027` na bandeja do sistema.

2. **Validar *fallback* de pouso em janela ativa sob sessão Linux Wayland**
   - Comando:
     ```bash
     echo "$XDG_SESSION_TYPE" && npm --prefix app run tauri dev
     ```
   - **Resultado esperado:** imprime `wayland` e inicia o aplicativo sem erros ou *panics* no terminal; quando o pet acionar o comportamento de pouso em janela ativa (com `Nível de Caos` em `Normal` ou `Travesso`), não ocorre erro de consulta no terminal e, na tela, o pet faz *fallback* pousando/espiando na borda superior ou inferior da tela. `(S02-AP-03)`

## Ficou de fora

Nenhuma nota ficou de fora; todas as 7 notas de nao-provado.md foram cobertas acima.
