#!/usr/bin/env python3
"""Pré-análise determinística de uma task para decidir o nível da revisão (automática, leve ou completa).

Uso:
  python3 precheck.py --repo <repositório> --base <commit anterior à task> [--head HEAD] [--declared leve|completa]
                      [--auto-max-lines 120] [--big-lines 400] [--sensitive GLOB]... [--full-review task|lote] [--json]

`--base` é o commit que estava em HEAD quando a task começou (o forge-run o guarda no diário). Sem `--base`, usa o
merge-base com main/master, ou HEAD~1. O nível final nunca é menor que o `--declared` da task.

Níveis (do menor ao maior):
  automatica  diff pequeno, sem caminho sensível, sem padrão de risco, com teste (ou só documentação): dispensa o party mode
  leve        o padrão
  (desenho de tela em design/telas/, .fig/.pen e arquivos binários nunca são automáticos: o diff não os mede)
  completa    toca contrato, caminho sensível (auth, segredo, migração, CI…), dependências, padrão de risco ou diff grande
Com `--full-review lote` (padrão do `forge.toml › [review] full_review`), a task nunca passa de `leve`: o que pediria `completa`
devolve `completa_no_lote: true` e entra na revisão completa do lote, no fim da trilha (`forge-review lote`).
Só usa a biblioteca padrão.
"""
import argparse, fnmatch, json, os, re, subprocess, sys

ORDER = ["automatica", "leve", "completa"]
TEST_RX = re.compile(r"(^|/)(tests?|__tests__|spec|specs)(/|$)|(^|/)test_[^/]+$|_test\.[a-z0-9]+$|\.(spec|test)\.[a-z0-9]+$", re.I)
CONTRACT_RX = re.compile(r"openapi|swagger|contrato|contract|\.proto$|schema\.graphql$|asyncapi", re.I)
SENSITIVE_RX = re.compile(
    r"(^|/)(auth\w*|login|logout|session\w*|token\w*|password\w*|crypto\w*|secret\w*|permission\w*|roles?|acl|security|"
    r"migrations?|\.github/workflows|infra|terraform)(/|\.|_|-|$)|dockerfile|docker-compose|\.tf$|\.env", re.I)
DESIGN_RX = re.compile(r"(^|/)design/telas/|\.fig$|\.pen$", re.I)
DEPS = ["package.json", "package-lock.json", "yarn.lock", "pnpm-lock.yaml", "requirements*.txt", "pyproject.toml", "poetry.lock",
        "Pipfile*", "go.mod", "go.sum", "Cargo.toml", "Cargo.lock", "*.csproj", "pom.xml", "build.gradle*", "Gemfile*", "composer.json"]
RISKS = [
    ("eval/exec dinâmico", re.compile(r"\b(eval|exec)\s*\(")),
    ("execução de shell", re.compile(r"os\.system|subprocess\.[a-z_]+\([^)]*shell\s*=\s*True|child_process|Runtime\.getRuntime\(\)\.exec")),
    ("desserialização insegura", re.compile(r"pickle\.loads?|yaml\.load\((?![^)]*Loader=)|ObjectInputStream|BinaryFormatter")),
    ("HTML injetado sem escape", re.compile(r"innerHTML\s*=|dangerouslySetInnerHTML|v-html")),
    ("TLS desligado", re.compile(r"verify\s*=\s*False|rejectUnauthorized\s*:\s*false|InsecureSkipVerify")),
    ("hash fraco", re.compile(r"\b(md5|sha1)\s*\(|hashlib\.(md5|sha1)")),
    ("escuta em todas as interfaces", re.compile(r"0\.0\.0\.0")),
    ("permissão ampla", re.compile(r"chmod\s+(-R\s+)?777|Access-Control-Allow-Origin['\"]?\s*[:,]\s*['\"]\*")),
    ("SQL montado por concatenação", re.compile(r"(?i)(select|insert|update|delete)\b[^\n]*[\"']\s*(\+|%|\.format|f[\"'])|f[\"'](?i:select|insert|update|delete)\b[^\n]*\{")),
]


def declared_level(text):
    """Extrai o nível do campo `Revisão` da task: `completa (toca contrato)` → completa; `auto`/vazio → sem piso."""
    import unicodedata
    word = (text or "").strip().split(" ")[0].strip("`*_.,;:()").lower()
    word = "".join(c for c in unicodedata.normalize("NFKD", word) if not unicodedata.combining(c))
    return word if word in ("leve", "completa") else ""


def git(repo, *args):
    r = subprocess.run(["git", "-C", repo, *args], capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(r.stderr.strip() or "git falhou")
    return r.stdout


def auto_base(repo):
    for ref in ("main", "master", "origin/main", "origin/master"):
        try:
            return git(repo, "merge-base", "HEAD", ref).strip()
        except RuntimeError:
            continue
    return git(repo, "rev-parse", "HEAD~1").strip()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default=".")
    ap.add_argument("--base")
    ap.add_argument("--head", default="HEAD")
    ap.add_argument("--declared", default="", help="campo Revisão da task; só a primeira palavra conta (auto, leve ou completa)")
    ap.add_argument("--auto-max-lines", type=int, default=120)
    ap.add_argument("--auto-max-docs-lines", type=int, default=160, help="limite para diff só de documentação")
    ap.add_argument("--big-lines", type=int, default=400)
    ap.add_argument("--sensitive", action="append", default=[], help="glob extra de caminho sensível (repetível)")
    ap.add_argument("--full-review", choices=["task", "lote"], default="task",
                    help="lote: a revisão completa roda uma vez no fim da trilha; a task fica em no máximo leve")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    a.declared = declared_level(a.declared)
    try:
        base = a.base or auto_base(a.repo)
        stat = git(a.repo, "diff", "--numstat", base, a.head).splitlines()
        patch = git(a.repo, "diff", "--unified=0", "--no-color", base, a.head)
    except RuntimeError as e:
        print("erro:", e, file=sys.stderr)
        sys.exit(2)
    files, add, dele, binaries = [], 0, 0, []
    for line in stat:
        p = line.split("\t")
        if len(p) == 3:
            ad = int(p[0]) if p[0].isdigit() else 0
            de = int(p[1]) if p[1].isdigit() else 0
            files.append((p[2], ad, de))
            if p[0] == "-" and p[1] == "-":
                binaries.append(p[2])
            add += ad
            dele += de
    cat = {"testes": [], "contrato": [], "sensivel": [], "dependencias": [], "documentacao": [], "codigo": [], "desenho": [], "binario": []}
    for f, _, _ in files:
        base_name = os.path.basename(f)
        if DESIGN_RX.search(f):
            cat["desenho"].append(f)
        elif f in binaries:
            cat["binario"].append(f)
        if TEST_RX.search(f):
            cat["testes"].append(f)
        elif f.lower().endswith((".md", ".txt", ".rst")):
            cat["documentacao"].append(f)
        else:
            cat["codigo"].append(f)
        if CONTRACT_RX.search(f) and not TEST_RX.search(f):
            cat["contrato"].append(f)
        if SENSITIVE_RX.search(f) or any(fnmatch.fnmatch(f, g) or fnmatch.fnmatch(base_name, g) for g in a.sensitive):
            cat["sensivel"].append(f)
        if any(fnmatch.fnmatch(base_name, g) for g in DEPS):
            cat["dependencias"].append(f)
    risks, cur, ln = [], None, 0
    for line in patch.splitlines():
        if line.startswith("+++ "):
            cur = line[6:] if line.startswith("+++ b/") else None
        elif line.startswith("@@"):
            m = re.search(r"\+(\d+)", line)
            ln = int(m.group(1)) - 1 if m else 0
        elif line.startswith("+") and not line.startswith("+++"):
            ln += 1
            if cur and not TEST_RX.search(cur):
                for name, rx in RISKS:
                    if rx.search(line):
                        risks.append({"arquivo": cur, "linha": ln, "padrao": name})
    reasons, level = [], "automatica"

    def up(new, why):
        nonlocal level
        reasons.append(why)
        if ORDER.index(new) > ORDER.index(level):
            level = new

    total = add + dele
    if not files:
        up("leve", "diff vazio: confira se --base está certo")
    if cat["contrato"]:
        up("completa", "toca o contrato: " + ", ".join(cat["contrato"][:3]))
    if cat["sensivel"]:
        up("completa", "toca caminho sensível: " + ", ".join(cat["sensivel"][:3]))
    if cat["dependencias"]:
        up("completa", "altera dependências: " + ", ".join(cat["dependencias"][:3]))
    if risks:
        up("completa", f"{len(risks)} padrão(ões) de risco no código novo (ex.: {risks[0]['padrao']} em {risks[0]['arquivo']}:{risks[0]['linha']})")
    if total > a.big_lines:
        up("completa", f"diff grande ({total} linhas)")
    if cat["desenho"]:
        up("leve", "desenho de tela (o diff não mede imagem nem .fig; abra os PNGs e rode snapshot.py check): " + ", ".join(cat["desenho"][:3]))
    if cat["binario"]:
        up("leve", "arquivo binário (sem contagem de linhas): " + ", ".join(cat["binario"][:3]))
    if cat["codigo"] and not cat["testes"]:
        up("leve", "código alterado sem nenhum teste no diff")
    docs_only = bool(files) and not cat["codigo"] and not cat["testes"] and not cat["desenho"] and not cat["binario"]
    limit = a.auto_max_docs_lines if docs_only else a.auto_max_lines
    if total > limit:
        up("leve", f"diff de {total} linhas (acima de {limit} para revisão automática{' de documentação' if docs_only else ''})")
    if level == "automatica":
        reasons.append("diff pequeno, com teste ou só documentação, sem caminho sensível nem padrão de risco")
    final = level
    if a.declared and ORDER.index(a.declared) > ORDER.index(final):
        final = a.declared
        reasons.append(f"nível declarado na task ({a.declared}) prevalece")
    batch = a.full_review == "lote" and final == "completa"
    if batch:
        final = "leve"
        reasons.append("revisão completa vai para o lote da trilha (full_review = lote): nesta task, leve")
    out = {"base": base, "head": a.head, "arquivos": len(files), "linhas_adicionadas": add, "linhas_removidas": dele,
           "categorias": cat, "riscos": risks, "nivel_sugerido": level, "nivel_final": final,
           "completa_no_lote": batch, "motivos": reasons}
    if a.json:
        print(json.dumps(out, ensure_ascii=False, indent=2))
    else:
        print(f"nível final: {final} (sugerido {level}){' + completa no lote' if batch else ''} — {len(files)} arquivo(s), +{add}/-{dele}")
        for r in reasons:
            print("-", r)
        for r in risks:
            print(f"- risco: {r['padrao']} em {r['arquivo']}:{r['linha']}")
    sys.exit(0)


if __name__ == "__main__":
    main()
