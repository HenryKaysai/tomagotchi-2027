# Armadilhas conhecidas

> Erros que as revisões acharam mais de uma vez. O `context_pack.py` leva a seção do repositório da task e a
> `## Todos os repositórios` (até 10 itens cada); o subagente confere o diff contra elas antes do commit. Itens curtos e gerais;
> acima de 10 por seção, junte ou remova os que o código já impede.

## app
- Quando bandeja e frontend sincronizam preferências em disco, concentre a gravação em um único comando IPC por alteração e serialize o acesso ao arquivo de perfil no backend.
- No Windows, nunca crie janela (`WebviewWindowBuilder::build`) em comando Tauri síncrono nem direto em evento de menu ou bandeja: trava a thread principal. Use comando `async` ou uma thread separada.
