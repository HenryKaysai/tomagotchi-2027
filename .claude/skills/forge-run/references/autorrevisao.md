Antes do commit, releia o seu diff com os critérios que a revisão usa. Cada item que falhar aqui vira achado MÉDIA, revisão a mais e task de correção depois.

1. **Cada linha do DONE WHEN tem um teste escrito que a prova**: com `[tests] at = "sprint"` (padrão) você não roda os testes, a rodada única do fim da sprint roda; escreva-os de modo que provem o critério. O que nem essa rodada pode provar (máquina do usuário, serviço externo) vai em `nao_provado`.
2. **O fluxo principal funciona de ponta a ponta** e os erros que o usuário vê têm mensagem clara; não cace caso de borda.
3. **Regra de ADR e de UC aplicada por inteiro**: de onde o prazo conta, quem pode, o que se audita, o que acontece no limite. Releia a seção Decisão das ADRs do pacote contra o código.
4. **Segurança e dados pessoais, do jeito correto**: acesso conferido por perfil no servidor, auditoria do que o UC pede, nada sensível em log, erro ou resposta, entrada de fora validada. Sem bloqueio por tema jurídico: o que só valeria em produção fica atrás de `ENFORCE_COMPLIANCE` e vai em `sensiveis`.
5. **Contrato**: rota, campos, códigos de status e erros exatamente como no contrato; o que ele não lista é desvio, e vai em `desvios`.
6. **Teste confere o critério, não a simulação**: a asserção olha o atributo que o critério exige; um dublê que devolve sempre o mesmo não prova nada.
7. **O que a mudança deixa velho é atualizado na mesma task**: README, tabelas, contagens ("os 34 itens"), exemplos, comentários que citam o comportamento antigo.
