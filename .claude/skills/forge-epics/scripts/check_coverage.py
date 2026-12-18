#!/usr/bin/env python3
"""Confere a cobertura dos requisitos do PRD pelos épicos e a consistência básica dos casos de uso.

Uso: python3 check_coverage.py [--project-root .] [--json]
Saída: relatório em Markdown (ou JSON) e código de saída 0 (PASS), 1 (CONCERNS) ou 2 (FAIL).
Só usa a biblioteca padrão.
"""
import argparse, glob, json, os, re, sys

ID = re.compile(r"\b(RF|RNF)-(\d{3})\b|\bRN-(\d{2})\b")
UC_HEAD = re.compile(r"^#{2,4}\s+(UC-\d{2}\.\d{2})\b.*$", re.M)
ADR_REF = re.compile(r"\bADR-(\d{3})\b")


def ids_in(text):
    out = set()
    for m in ID.finditer(text):
        out.add(f"{m.group(1)}-{m.group(2)}" if m.group(1) else f"RN-{m.group(3)}")
    return out


def prd_requirements(text):
    """IDs definidos em linhas de tabela do PRD (primeira coluna)."""
    reqs = set()
    for line in text.splitlines():
        m = re.match(r"\|\s*((?:RF|RNF)-\d{3}|RN-\d{2})\s*\|", line)
        if m:
            reqs.add(m.group(1))
    return reqs


def adr_status(root):
    status = {}
    for p in glob.glob(os.path.join(root, "decisions", "ADR-*.md")):
        num = re.search(r"ADR-(\d{3})", os.path.basename(p)).group(1)
        head = open(p, encoding="utf-8").read(1500)
        m = re.search(r"\*\*Status:\*\*\s*([^\n·]+)", head)
        status[num] = (m.group(1).strip() if m else "?")
    return status


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--project-root", default=".")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    root = a.project_root
    prd_path = os.path.join(root, "docs", "produto", "prd.md")
    findings = []  # (severidade, texto)

    if not os.path.exists(prd_path):
        findings.append(("FAIL", "PRD ausente em docs/produto/prd.md"))
        reqs = set()
    else:
        reqs = prd_requirements(open(prd_path, encoding="utf-8").read())
        if not reqs:
            findings.append(("FAIL", "PRD sem requisitos em tabela (RF/RNF/RN)"))

    epics = sorted(glob.glob(os.path.join(root, "epics", "EP-*", "README.md")))
    if not epics:
        findings.append(("FAIL", "nenhum épico em epics/EP-*/README.md"))

    covered, ucs, adr_refs = {}, [], set()
    for ep in epics:
        t = open(ep, encoding="utf-8").read()
        name = os.path.basename(os.path.dirname(ep))
        for r in ids_in(t):
            covered.setdefault(r, set()).add(name)
        adr_refs |= {f"{m}" for m in ADR_REF.findall(t)}
        heads = list(UC_HEAD.finditer(t))
        for i, h in enumerate(heads):
            body = t[h.end(): heads[i + 1].start() if i + 1 < len(heads) else len(t)]
            ucs.append((name, h.group(1), body))

    missing = sorted(r for r in reqs if r not in covered)
    if missing:
        findings.append(("FAIL" if any(r.startswith(("RF", "RN-")) for r in missing) else "CONCERNS",
                         "requisitos sem épico/UC (ou adiados sem registro): " + ", ".join(missing)))
    unknown = sorted(r for r in covered if reqs and r not in reqs)
    if unknown:
        findings.append(("CONCERNS", "épicos citam requisitos que não existem no PRD: " + ", ".join(unknown)))

    seen = {}
    for name, uc, body in ucs:
        seen.setdefault(uc, []).append(name)
        if not re.search(r"crit[ée]rios? de aceite", body, re.I):
            findings.append(("CONCERNS", f"{uc} ({name}) sem critérios de aceite"))
        elif not re.search(r"\bDado\b.*\b(quando|Quando)\b.*\b(ent[ãa]o|Ent[ãa]o)\b", body, re.S):
            findings.append(("CONCERNS", f"{uc} ({name}) sem critério no formato Dado/quando/então"))
        if not ids_in(body):
            findings.append(("CONCERNS", f"{uc} ({name}) não cita requisito"))
    for uc, where in seen.items():
        if len(where) > 1:
            findings.append(("FAIL", f"{uc} duplicado em {', '.join(where)}"))

    st = adr_status(root)
    for n in sorted(adr_refs):
        if n not in st:
            findings.append(("FAIL", f"ADR-{n} citada e inexistente"))
        elif st[n].lower().startswith("substitu"):
            findings.append(("CONCERNS", f"ADR-{n} citada está {st[n]}"))
        elif not st[n].lower().startswith("aceit"):
            findings.append(("CONCERNS", f"ADR-{n} citada ainda está {st[n]}"))

    level = "PASS"
    if any(s == "CONCERNS" for s, _ in findings): level = "CONCERNS"
    if any(s == "FAIL" for s, _ in findings): level = "FAIL"
    res = {"resultado": level, "requisitos": len(reqs), "cobertos": len(reqs) - len(missing),
           "epicos": len(epics), "casos_de_uso": len(ucs),
           "achados": [{"nivel": s, "texto": t} for s, t in findings]}
    if a.json:
        print(json.dumps(res, ensure_ascii=False, indent=2))
    else:
        print(f"**{level}** — {res['cobertos']}/{res['requisitos']} requisitos cobertos, "
              f"{res['epicos']} épicos, {res['casos_de_uso']} casos de uso")
        for s, t in findings:
            print(f"- {s}: {t}")
    sys.exit({"PASS": 0, "CONCERNS": 1, "FAIL": 2}[level])


if __name__ == "__main__":
    main()
