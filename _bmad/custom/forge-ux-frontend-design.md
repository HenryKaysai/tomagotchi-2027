# Regra: DESIGN.md manda, Frontend Design executa

Ao criar ou atualizar DESIGN.md e EXPERIENCE.md, mapeie esta regra nos documentos (não precisa o usuário pedir):

1. **DESIGN.md.** Inclua, depois de "Do's and Don'ts" (ou depois de "Mockups de referência", se existir), a seção `## Uso com a skill Frontend Design` com este conteúdo, adaptado ao projeto:
   - A skill `frontend-design` (Anthropic) pode ser usada ao construir ou revisar telas, mas o DESIGN.md manda.
   - Ela serve para qualidade de execução: hierarquia, espaçamento, estados, acessibilidade e conferir o resultado em screenshot.
   - Ela não decide identidade visual. Cor, fonte, raio, densidade e semântica de cor vêm do DESIGN.md (e do design system-base, se o usuário indicar um).
   - Se a skill sugerir outra paleta, tipografia, sombra ou "ousadia" visual, ignorar a sugestão e seguir o DESIGN.md.
2. **CLAUDE.md do projeto.** Se `{project-root}/CLAUDE.md` não existir, crie-o; se existir, acrescente (sem apagar nada) uma seção `## Interface` com: ler DESIGN.md e EXPERIENCE.md antes de criar ou alterar tela (eles vencem qualquer mock); a regra acima sobre `frontend-design`; as proibições principais do DESIGN.md (Do's and Don'ts); não apagar telas existentes em `design/telas/` sem pedido. Aponte para os caminhos reais dos spines da run.
3. **Registro.** Grave uma linha no memlog (`decision`) dizendo onde a regra foi mapeada.
4. Se o usuário já tiver dado uma direção visual (taste, design system-base), ela tem precedência sobre qualquer sugestão do Frontend Design; não pergunte de novo, só registre.
5. **Telas.** O bloco `Frontend Design (Anthropic)` de `.claude/skills/forge-design/references/oficio-visual.md` aplica a mesma regra ao desenhar cada superfície (`forge-design`): DESIGN.md/EXPERIENCE.md mandam; a skill só melhora a execução.
6. **Aprendizados a carregar para o DESIGN.md:** só o que o usuário decidiu no Discovery (tipografia, cor de estado, tratamento de categorias, proibições). Não presuma nenhuma escolha visual de outro projeto.
