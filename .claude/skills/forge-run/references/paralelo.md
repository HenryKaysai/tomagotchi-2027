# Modo paralelo (`forge.toml › sprint.parallel = true`; padrão `false`)

Sem essa chave (ou com `false`) **nada muda**: a ordem é sequencial e é o modo recomendado. Com `true`, backend e frontend rodam **ao mesmo tempo**, porque o contrato já está fechado:
- as tasks de frontend foram planejadas pelo `forge-sprint` com `Depende de: contrato` (e uma primeira task de **mock do contrato**), não de tasks de backend; se o arquivo da trilha frontend ainda depende de task de backend, **volte ao modo sequencial** e avise;
- cada trilha roda em um **subagente próprio**, em um **git worktree** próprio do repositório dela, recebendo o pacote de contexto e cumprindo o ciclo por conta própria; só um subagente escreve em cada repositório;
- `docs` continua primeiro (antes de abrir os subagentes). Depois das duas trilhas vêm, como no modo sequencial, a **revisão final** e a **rodada única dos testes unitários**;
- **mudança de contrato não é parada**: quem precisa dela grava o adendo em `contrato.md` e a outra trilha ajusta o lado dela (`references/paradas.md`). Diário e `STATUS.md` são escritos só pelo orquestrador;
- **GRAVE** em uma trilha (perda de dados ou decisão que inviabiliza o resto): aquela trilha para; a outra termina a task em andamento e segue;
- falha típica: o frontend assume o que o contrato não diz, ou o mock diverge do backend real. A revisão final confere os dois lados contra o contrato.

Este modo ainda não foi exercitado de ponta a ponta; trate-o como experimental.
