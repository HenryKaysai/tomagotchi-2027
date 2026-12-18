# Telas (Claude Design)

Sem validação visual: o agente **implementa** as telas; quem revisa o visual são o cliente, o dev e as outras pessoas. Não há
etapa de UX, operador fictício, comparação de PNG nem lint de tela.

- **Task de desenho** (campo `Telas`, trilha docs ou frontend): rode `forge-design` na sprint. Ele cria ou atualiza, no
  Claude Design (artifact do tipo **Design** no Claude, pelo servidor de artifacts), uma tela por superfície com os estados
  que o UC pede, e grava em `design/telas.md` o link de cada uma e o resumo do que ela mostra. Não exporta PNG nem `.fig`.
- **Quando:** na conversa com o usuário, **antes do loop**. As conversas do loop (`claude -p`) não têm o servidor de artifacts; o
  `loop.py` não começa com superfície sem link em `design/telas.md`.
- **Task de implementação com `Telas`**: abra o artifact da superfície (`read_artifact` com o link de `design/telas.md`), use
  o HTML dele como referência de estrutura, texto e estados e implemente na arquitetura do app, com os componentes e
  tokens do projeto. Diferença de pixel não é defeito; o que vale é o fluxo funcionar como o UC diz.
- **Movimento, microinteração ou polimento** pedidos pela task: depois de implementar, `forge-genjutsu` (pipeline `cast`).
- Sem acesso ao servidor de artifacts (ferramenta ausente): implemente direto pelo UC e pelo `design/ux/DESIGN.md` e anote
  no resumo; não é parada.
