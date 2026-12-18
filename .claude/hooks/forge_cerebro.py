#!/usr/bin/env python3
"""Não deixa o subagente de task terminar sem atualizar o cérebro do projeto (hook SubagentStop do Claude Code).

Se o subagente gravou `result-<task>-impl.json` ou `-correcao.json`, roda a mesma conferência do `task.py ingest`
(`forge-run/scripts/cerebro.py`): faltando a anotação de um arquivo de código que a task mudou, manda o subagente continuar e diz
quais. Cobra uma vez por parada; se ele ainda assim terminar, o `task.py ingest` não registra a task.
Outros subagentes não são afetados. Erro interno não segura ninguém (o `ingest` confere de novo). Só usa a biblioteca padrão.
"""
import json, os, re, sys

RESULT = re.compile(r"result-(S\d{2,}-[A-Z]{2}-\d+)-(impl|correcao)\.json")


def written(transcript):
    """[(task, tipo)] dos resultados que o subagente gravou, na ordem, sem repetir."""
    out = []
    with open(transcript, encoding="utf-8", errors="replace") as f:
        for line in f:
            if "result-" not in line:
                continue
            try:
                content = (json.loads(line).get("message") or {}).get("content")
            except ValueError:
                continue
            for x in content if isinstance(content, list) else []:
                if not isinstance(x, dict) or x.get("type") != "tool_use":
                    continue
                i = x.get("input") or {}
                text = i.get("file_path") or (i.get("command") if x.get("name") == "Bash" else "") or ""
                out += [m for m in RESULT.findall(text) if m not in out]
    return out


def main():
    data = json.load(sys.stdin)
    path = data.get("agent_transcript_path") or ""
    root = os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or "."
    if data.get("stop_hook_active") or not os.path.isfile(path) or not os.path.isfile(os.path.join(root, "forge.toml")):
        return
    done = written(path)
    if not done:
        return
    sys.path.insert(0, os.path.join(root, ".claude", "skills", "forge-run", "scripts"))
    import ambiente, cerebro, escopo
    cfg, asks = ambiente.cfg_of(root), []
    for tid, tipo in done:
        sprint = tid.split("-")[0]
        p = os.path.join(escopo.out_dir(root, sprint), f"result-{tid}-{tipo}.json")
        if os.path.isfile(p):
            bad = cerebro.check_task(root, cfg, sprint, tid, escopo.load_json(p, {}))[2]
            if bad:
                asks.append(f"{os.path.relpath(p, root)}:\n{cerebro.ask(bad)}")
    if asks:
        print(json.dumps({"decision": "block", "reason": "Antes de terminar, atualize o cérebro do projeto: complete o campo `cerebro` do resultado, com um item "
                          "por arquivo abaixo: {\"arquivo\", \"serve\": para que serve e o que resolve, \"cuidado\": o que não dá para ver no nome (opcional)} ou "
                          "{\"arquivo\", \"manter\": true} se a anotação que existe continua certa. Não mude código. Faltam em " + "\n".join(asks)}, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except Exception:  # falha aberta: o ingest confere de novo
        pass
    sys.exit(0)
