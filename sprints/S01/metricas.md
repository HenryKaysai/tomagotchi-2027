# Métricas — sprint S01

> Gerado por `forge-run/scripts/metrics.py` a partir dos arquivos da sprint. Não edite à mão.

## Resumo
- Tasks: 9 (7 planejadas; 2 de correção: 1 da revisão, 1 dos testes)
- Revisões: 1 (níveis: {'final': 1}; vereditos: {'AJUSTES': 1})
- Revisões completas por lote: 0; achados corrigidos na própria task: 0; decisões provisórias: 0
- Achados: {'MEDIA': 1}
- Diário: {'inicio': 9, 'eventos': 100, 'base': 9, 'contexto': 9, 'contexto-subagente': 9, 'commit': 9, 'teste': 13, 'precommit': 9, 'feito': 9, 'nota': 30, 'revisao': 1, 'decisao': 1, 'retomada': 1}

## Tasks por trilha
| Trilha | Total | Feito | Bloqueado | Pendente | De correção |
|---|---|---|---|---|---|
| app | 7 | 7 | 0 | 0 | 2 |
| docs | 2 | 2 | 0 | 0 | 0 |

## Achados por severidade e trilha
| Trilha | GRAVE | MÉDIA | BAIXA |
|---|---|---|---|
| app | 0 | 1 | 0 |

## Commits por task
| Task | Commits |
|---|---|
| S01-AP-01 | 1 |
| S01-AP-02 | 1 |
| S01-AP-03 | 1 |
| S01-AP-04 | 1 |
| S01-AP-05 | 1 |
| S01-AP-06 | 1 |
| S01-AP-07 | 1 |
| S01-DC-01 | 1 |
| S01-DC-02 | 1 |

## Tempo por task (do primeiro ao último evento do diário, em minutos)
| Task | Minutos |
|---|---|
| S01-AP-01 | 7 |
| S01-AP-02 | 4 |
| S01-AP-03 | 4 |
| S01-AP-04 | 4 |
| S01-AP-05 | 8 |
| S01-AP-06 | 5 |
| S01-AP-07 | 54 |
| S01-DC-01 | 2 |
| S01-DC-02 | 2 |

## Candidatos a armadilha (para o `CLAUDE.md` dos repositórios de código)
Achados MÉDIA/GRAVE desta sprint. O `forge-run` propõe, com OK do usuário, no máximo 3 regras curtas e gerais (não uma por achado).
- `S01-final` · MEDIA · app: src/main.ts:306-310, src-tauri/src/tray.rs:217-226, src-tauri/src/storage.rs:222-246: Ao alterar o Nível de Caos pelo ChaosQuickMenu, o subscriber em src/main.ts dispara em paralelo sem await tanto trayBridge.setChaosLevel (que grava em disco via persist_chaos_level) quanto repository.
