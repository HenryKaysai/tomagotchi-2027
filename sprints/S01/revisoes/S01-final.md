# Revisão final da S01

> **Nível:** final · **Veredito:** **AJUSTES** · **Data:** 18/12/2026
> Gerado pelo `task.py ingest --tipo final` a partir do resultado de cada repositório.

## Cobertura
| Repositório | Veredito | Diff | Arquivos de código | Obrigatórios abertos | Conferido por | Tasks com revisão completa |
|---|---|---|---|---|---|---|
| app | AJUSTES | `3b1ad0c5e9..c1436f6363` | 43 | 40 de 40 | só declarado | S01-AP-01 |

## Achados
| # | Severidade | Onde | Problema | Destino |
|---|---|---|---|---|
| 1 | MÉDIA | app: src/main.ts:306-310, src-tauri/src/tray.rs:217-226, src-tauri/src/storage.rs:222-246 | Ao alterar o Nível de Caos pelo ChaosQuickMenu, o subscriber em src/main.ts dispara em paralelo sem await tanto trayBridge.setChaosLevel (que grava em disco via persist_chaos_level) quanto repository.save (que grava via save_pet_profile e também sincroniza a bandeja em lib.rs:37-39). Ambos chamam save_profile_at usando o mesmo arquivo temporário fixo pet-profile.json.tmp sem mutex, criando corrida de escrita/rename (especialmente em Windows) e risco de leitura parcial no fallback. | S01-AP-06 |

## Lição para as próximas tasks
- Quando bandeja e frontend sincronizam preferências em disco, concentre a gravação em um único comando IPC por alteração e serialize o acesso ao arquivo de perfil no backend.
