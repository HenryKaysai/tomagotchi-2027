# Backlog de melhorias

Itens de severidade baixa vindos das revisões. Entram na próxima sprint se o usuário aprovar.
Triagem: `python3 .claude/skills/forge-sprint/scripts/backlog.py report`.

| ID | Origem | Item | Repositório | Desde |
|---|---|---|---|---|
| B-001 | S02 · revisão final | Em app/src/render/jellyfish.ts (drawChainTentacles), compensar a rotação/escala do contexto Canvas ou desenhar os tentáculos antes do rotate da cúpula para evitar dupla rotação de tilt. | app | 2026-12-18 |
| B-002 | S02 · revisão final | Em app/src-tauri/src/autostart.rs (read_autostart_status), usar mensagem específica de consulta ('Não foi possível verificar o início automático neste sistema.') quando is_enabled() falhar em vez de reutilizar a mensagem de ativar/desativar. | app | 2026-12-18 |
