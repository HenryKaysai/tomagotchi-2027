#!/usr/bin/env python3
"""Escopo da sprint em cada repositório de código: o que mudou, o que a revisão final precisa abrir e o estado das suítes.

Uso: python3 escopo.py --sprint S01 [--project-root .]      grava e lista o escopo da revisão final

A base de um repositório é o primeiro commit `base` do diário que existe nele; o fim é o HEAD. O escopo de cada um fica em
`_bmad-output/forge/<sprint>/revisao/<id>.json` (e `.md`, que o revisor lê). `obrigatorios` são os arquivos que a revisão tem de
abrir: todos os das tasks com `Revisão: completa`, depois os de caminho sensível e os que mais mudaram, até `[review]
final_max_files` (padrão 40). Testes, documentos, travas e código gerado ficam fora. Só usa a biblioteca padrão.
"""
import argparse, fnmatch, json, os, re, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ambiente  # noqa: E402
import context_pack  # noqa: E402
import log  # noqa: E402
import next_tasks  # noqa: E402

SKIP = re.compile(r"(?i)(^|/)(tests?|__tests__|e2e|docs?|node_modules|dist|bin|obj)/|\.(spec|test)\.\w+$|_test\.\w+$|(^|/)test_[^/]+$|Tests?\.\w+$"
                  r"|\.(md|lock|png|jpe?g|svg|snap|ico|woff2?)$|(^|/)(package-lock\.json|pnpm-lock\.yaml)$|\.Designer\.cs$|ModelSnapshot\.cs$")
SENSITIVE = re.compile(r"(?i)migrat|auth|session|crypt|cipher|elimin|delet|purge|retention|restor|payment|permission|secur")


def git(path, *args):
    r = subprocess.run(["git", "-C", path, *args], capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else ""


def out_dir(root, sprint):
    return os.path.join(root, "_bmad-output", "forge", sprint)


def load_json(p, default):
    try:
        with open(p, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def save_json(p, d):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)


def bases(root, sprint):
    out = []
    for ln in context_pack.read(log.diary_path(root, sprint)).splitlines():
        c = [x.strip() for x in ln.strip().strip("|").split("|")]
        if len(c) >= 4 and log.fold(c[2]) == "base" and re.fullmatch(r"[0-9a-f]{7,40}", c[3]):
            out.append(c[3])
    return out


def changed(root, cfg, sprint):
    """{id: (pasta, base, HEAD)} dos repositórios de código com commits da sprint."""
    out, bs = {}, bases(root, sprint)
    for r in cfg.get("repos", []):
        path = context_pack.repo_path(cfg, root, r.get("id"))
        if not r.get("id") or not path or not os.path.isdir(path):
            continue
        head = git(path, "rev-parse", "HEAD")
        base = next((b for b in bs if git(path, "cat-file", "-t", b) == "commit"), "")
        spec = ["--", "."] if r.get("path") else []
        if head and base and git(path, "diff", "--name-only", base, head, *spec):
            out[r["id"]] = (path, base, head)
    return out


def build(root, cfg, sprint):
    """Grava o escopo de cada repositório (uma vez por sprint) e devolve a lista."""
    d = os.path.join(out_dir(root, sprint), "revisao")
    sdir = os.path.join(root, "sprints", sprint)
    rv = cfg.get("review") if isinstance(cfg.get("review"), dict) else {}
    try:
        cap = int(rv.get("final_max_files", 40))
    except (TypeError, ValueError):
        cap = 40
    globs, scopes = rv.get("sensitive_globs") or [], []
    for rid, (path, base, head) in changed(root, cfg, sprint).items():
        p = os.path.join(d, f"{rid}.json")
        old = load_json(p, None)
        if old:
            scopes.append(old)
            continue
        churn = {}
        for ln in git(path, "diff", "--numstat", "--no-renames", "--diff-filter=AM", "--relative", base, head).splitlines():
            add, rem, f = (ln.split("\t") + ["", ""])[:3]
            if f and add != "-" and not SKIP.search(f):
                churn[f] = int(add) + int(rem)
        full, files = [], []
        for t in next_tasks.parse(sdir):
            _, blk = context_pack.find_task(sdir, sprint, t["id"])
            if blk and log.fold(context_pack.field(blk, "Revisão")).startswith("completa") and context_pack.resolve_repo(cfg, root, sprint, t["id"], blk)[3] == rid:
                full.append(t["id"])
                files += git(path, "log", "--no-renames", "--name-only", "--relative", "--format=", "--fixed-strings", f"--grep=({t['id']})", f"{base}..{head}").splitlines()
        must = [f for f in dict.fromkeys(files) if f in churn]
        rest = sorted((f for f in churn if f not in must),
                      key=lambda f: (not (SENSITIVE.search(f) or any(fnmatch.fnmatch(f, g) for g in globs)), -churn[f]))
        must += rest[:max(0, cap - len(must))]
        s = {"repo": rid, "pasta": path, "base": base, "head": head, "arquivos": len(churn), "completas": full, "obrigatorios": must}
        save_json(p, s)
        write_md(d, s)
        scopes.append(s)
    return scopes


def notes_of(d, s):
    """Anotações atuais do cérebro para os arquivos obrigatórios (o revisor confere se estão certas)."""
    import cerebro  # aqui, e não no topo: o cerebro importa este módulo
    root = os.path.abspath(os.path.join(d, "..", "..", "..", ".."))
    return cerebro.current(cerebro.load_notes(root, s["repo"]), cerebro.tree(s["pasta"]))


def write_md(d, s, missing=None):
    notes = notes_of(d, s)
    L = [f"# Escopo da revisão final — {s['repo']}", "", f"- Pasta: `{s['pasta']}`", f"- Diff: `git -C {s['pasta']} diff {s['base'][:10]} {s['head'][:10]} -- <arquivo>`",
         f"- Arquivos de código mudados: {s['arquivos']}", f"- Tasks que pedem revisão completa: {', '.join(s['completas']) or 'nenhuma'}", ""]
    if missing:
        L += ["## Faltou conferir na primeira passada", ""] + [f"- {f}" for f in missing] + [""]
    L += ["## Arquivos que a revisão tem de abrir", ""]
    for f in s["obrigatorios"]:
        n = notes.get(f)
        L += [f"- {f}"] + ([f"  - cérebro: {n['serve']}" + (f" Cuidado: {n['cuidado']}" if n.get("cuidado") else "")] if n else [])
    with open(os.path.join(d, f"{s['repo']}.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(L) + "\n")


# ---------- suítes ----------

def suites_path(root, sprint):
    return os.path.join(out_dir(root, sprint), "suites.json")


def record_suite(root, cfg, sprint, repo, tipo, ok, resumo):
    rid = context_pack.repo_id(cfg, repo)
    path = context_pack.repo_path(cfg, root, rid)
    d = load_json(suites_path(root, sprint), {})
    d.setdefault(rid or str(repo), {})[tipo or "fast"] = {"ok": ok, "resumo": resumo, "quando": time.strftime("%d/%m/%Y %H:%M"),
                                                           "head": git(path, "rev-parse", "HEAD") if path else ""}
    save_json(suites_path(root, sprint), d)


def suite_gaps(root, cfg, sprint):
    """{id: motivo} dos repositórios mudados na sprint sem suíte verde no HEAD atual."""
    d, out = load_json(suites_path(root, sprint), {}), {}
    for rid, (_, _, head) in changed(root, cfg, sprint).items():
        s = d.get(rid)
        if not s:
            out[rid] = "a suíte não rodou"
        elif any(not x.get("ok") for x in s.values()):
            out[rid] = "a suíte falhou: " + "; ".join(str(x.get("resumo", "")) for x in s.values() if not x.get("ok"))[:160]
        elif any(x.get("head") and x["head"] != head for x in s.values()):
            out[rid] = "há commit depois da última rodada"
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sprint", required=True)
    ap.add_argument("--project-root", default=".")
    a = ap.parse_args()
    root = os.path.abspath(a.project_root)
    for s in build(root, ambiente.cfg_of(root), a.sprint):
        print(f"{s['repo']}: {s['arquivos']} arquivo(s) de código, {len(s['obrigatorios'])} a abrir · _bmad-output/forge/{a.sprint}/revisao/{s['repo']}.md")


if __name__ == "__main__":
    main()
