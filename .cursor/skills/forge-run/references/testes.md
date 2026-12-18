# Testes (só unitários)

O forge testa pouco e no fim: **testes unitários**, escritos junto com o código de cada task, e uma **revisão final** com o
modelo mais forte. Não há suíte com banco, integração, e2e, estresse nem teste visual, e nenhum workflow de teste no CI
(o CI existe só no envio para o servidor/VPS, `[ci] deploy_only`).

| Quando | O que roda |
|---|---|
| cada task | nada: o subagente escreve os testes unitários e não os roda (só `build`, quando o repositório tem) |
| fim de cada trilha de código | nada (`task.py fim --vazio`) |
| fim da última trilha de código | 1) **revisão final** da sprint (`forge-review final Snn <repo>`, um subagente por repositório, `[run] model_review_full`, padrão `opus`), que cria as tasks de correção; 2) as correções num lote só, sem nova revisão; 3) os testes unitários de todos os repositórios, uma vez (`suite.py --repo <id> fast`, ou o comando do `CLAUDE.md`); falha vira correção e roda de novo só o que falhou |

- Com `[tests]`, todo teste roda por `python3 .claude/skills/forge-run/scripts/suite.py --repo <id> fast|focused|build`
  (prioridade baixa, saída resumida com uma linha por falha: `✗ nome — mensagem (arquivo:linha)`). Vá direto ao
  `arquivo:linha`; nunca leia o log inteiro.
- O `suite.py` e o loop acham a ferramenta instalada fora do PATH (`~/.cargo/bin`, `~/.dotnet`…). Suíte que não rodou não passa em
  silêncio: vira parada no `task.py fim`, e o `task.py fechar` não fecha a sprint sem ela verde ou sem o aceite do usuário.
- Teste que falha na rodada e passa isolado é **instável**: vai ao backlog, sem correção.
- Teste unitário testa regra e comportamento com dublês; nada que precise de banco, rede ou contêiner. Teste que exige
  isso não se escreve: o caminho é coberto pela revisão final e pelo uso das pessoas.
- `[tests] at = "trilha"` e as chaves `db`/`focused_db`/`db_up` são do modelo antigo; o `/forge-purge` as remove.
