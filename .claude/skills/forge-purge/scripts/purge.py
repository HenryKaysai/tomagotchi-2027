#!/usr/bin/env python3
"""Inventário e aplicação mecânica do /forge-purge: tira de um projeto do modelo antigo o que impede o forge de ser autônomo.

Uso (a partir da raiz do X-docs, ou com --project-root):
  python3 purge.py scan [--json] [--sem-codigo]   inventário só de leitura: lacunas abertas por destino sugerido, sprints
                                                  abertas com `Lacunas aceitas`/`Decisões provisórias`, tasks pendentes da
                                                  trilha testes, forge.toml, CLAUDE.md, ADRs aceitas que impõem bloqueio e
                                                  bloqueios no código dos repositórios irmãos (padrões em PATTERNS)
  python3 purge.py lacunas [--json] [--de N --ate M]   lacunas não fechadas, com tipo e destino sugerido (lotes para subagentes)
  python3 purge.py codigo [--json]               só os bloqueios no código (para a sprint de purge e a conferência final)
  python3 purge.py toml [--aplicar]              forge.toml no modelo autônomo: tira a trilha testes, provisional_max = 0,
                                                  [tests] at = "sprint" sem banco, [review] mode = "sprint", sem [ux], [design] claude-design, [ci] deploy_only
  python3 purge.py aplicar --arquivo decisoes.json   grava as decisões dos subagentes: cada item
        {"lacuna": "LAC-012", "destino": "sensivel|cliente|pre-producao|decidida|descartada|sprint", "funcionalidade": "",
         "decisao": "", "porque": "", "fonte": "", "reverter": ""}
        vira DS-/PC-/PP-nnn (registros.py) ou só a anotação; o mapa LAC → destino vai para docs/arquivo/lacunas-convertidas.md
  python3 purge.py arquivar [--aplicar] [--forcar]   move docs/lacunas.md (e lacunas-arquivo.md, decisoes-das-lacunas.md) para
                                                  docs/arquivo/; recusa (saída 3) se alguma lacuna aberta não foi convertida
Destinos sugeridos pelo tipo da lacuna: Resposta do cliente/Pergunta/Resposta de parceiro → cliente; Jurídico/Custo/Contrato →
pre-producao; Teste → sprint; o resto → decidir (o subagente decide pelo produto; tema sensível vira `sensivel`).
Só usa a biblioteca padrão.
"""
import argparse, glob, json, os, re, subprocess, sys, tomllib, unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))

PATTERNS = [
    # ambiente só conta quando decide recusar (cookie Secure, nível de log e configuração de ambiente não são bloqueio)
    r"fail[\s_-]?closed", r"(?i)(\bIsProduction\(\)|NODE_ENV\s*===?\s*['\"]production['\"]).*\b(throw|raise|forbid|deny|reject|return\s+(false|null|forbid|403))",
    r"(?i)not\s+(allowed|available|supported)\s+in\s+production", r"(?i)blocked?\s+in\s+production",
    r"(?i)bloquead[oa]\s+em\s+produ[cç][aã]o", r"(?i)\b(lgpd|anvisa|cfm|compliance)\b.*\b(throw|raise|forbid|deny|block|reject|return\s+(false|null|403))",
    r"(?i)\b(throw|raise|forbid|deny|block|reject)\b.*\b(lgpd|anvisa|cfm|compliance|consent)",
    r"(?i)consent(imento)?\s*(is\s*)?(required|obrigat[oó]rio)",
    r"ENFORCE_COMPLIANCE",
]
SKIP_DIRS = {".git", "node_modules", "bin", "obj", "dist", "build", ".next", "coverage", "vendor", "__pycache__", ".venv", "_bmad-output"}
CODE_EXT = {".cs", ".ts", ".tsx", ".js", ".jsx", ".py", ".go", ".rs", ".java", ".kt", ".swift", ".vue", ".svelte", ".json", ".yaml", ".yml", ".toml"}
CLOSED = ("fechad", "resolvid", "encerrad", "sem objeto", "descartad", "decidid", "convertid", "aprovad", "risco aceito")


def fold(s):
    return "".join(c for c in unicodedata.normalize("NFKD", (s or "").lower()) if not unicodedata.combining(c)).strip()


def read(p):
    try:
        with open(p, encoding="utf-8") as f:
            return f.read()
    except OSError:
        return ""


def cells(line):
    return [x.strip() for x in re.split(r"(?<!\\)\|", line.strip().strip("|"))]


# ---------- lacunas ----------

def lacunas(root):
    """Todas as linhas LAC-nnn de docs/lacunas.md, como dicionários pelo cabeçalho (formato do template ou do projeto)."""
    text = read(os.path.join(root, "docs", "lacunas.md"))
    head, out = None, []
    for ln in text.splitlines():
        if re.match(r"\|\s*ID\s*\|", ln):
            head = [fold(c) for c in cells(ln)]
            continue
        m = re.match(r"\|\s*(?:<a[^>]*>\s*</a>\s*)?\**\[?(LAC-\d+)", ln)
        if not m or not head:
            continue
        c = cells(ln)
        row = dict(zip(head, c + [""] * (len(head) - len(c))))
        sit = row.get("situacao") or row.get("status") or c[-1]
        out.append({"id": m.group(1), "tipo": re.sub(r"[^\w\s]", "", row.get("tipo", "")).strip() or row.get("quem pode responder", ""),
                    "texto": row.get("o que falta") or row.get("lacuna", ""), "onde": row.get("onde aparece", ""),
                    "como": row.get("como fechar", ""), "bloqueia": row.get("bloqueia") or row.get("impacto", ""), "situacao": sit})
    return out


def is_closed(sit):
    f = fold(sit)
    return any(f.startswith(k) for k in CLOSED) and not f.startswith("decidida em parte")


def suggest(tipo):
    t = fold(tipo)
    if any(k in t for k in ("cliente", "pergunta", "parceiro")):
        return "cliente"
    if any(k in t for k in ("jurid", "custo", "contrato", "advog")):
        return "pre-producao"
    if t.startswith("teste"):
        return "sprint"
    return "decidir"


def open_lacunas(root):
    return [dict(x, destino_sugerido=suggest(x["tipo"])) for x in lacunas(root) if not is_closed(x["situacao"])]


# ---------- sprints, toml, CLAUDE.md, ADRs ----------

def open_sprints(root):
    out = []
    for p in sorted(glob.glob(os.path.join(root, "sprints", "S*", "README.md"))):
        m = re.search(r"\*\*Status:\*\*\s*([^·\n]+)", read(p))
        st = fold(m.group(1)) if m else ""
        if not st.startswith("fechad"):
            out.append((os.path.basename(os.path.dirname(p)), p, st))
    return out


def sprint_findings(root):
    out = []
    for sid, p, st in open_sprints(root):
        t = read(p)
        secs = [s for s in ("Lacunas aceitas", "Decisões provisórias") if re.search(rf"(?m)^##\s+{s}", t)]
        tests = []
        for blk in re.split(r"(?m)^(?=## S\d+-TS-\d+)", read(os.path.join(os.path.dirname(p), "testes.md"))):
            m = re.match(r"## (S\d+-TS-\d+)", blk)
            st_ = re.search(r"(?m)^\|\s*Status\s*\|\s*([^|]*)\|", blk)
            if m and not (st_ and fold(st_.group(1)).startswith(("feito", "externo"))):
                tests.append(m.group(1))
        if secs or tests:
            out.append({"sprint": sid, "status": st, "secoes": secs, "tasks_testes_pendentes": tests})
    return out


def toml_findings(root):
    t = read(os.path.join(root, "forge.toml"))
    try:
        cfg = tomllib.loads(t)
    except tomllib.TOMLDecodeError as e:
        return [f"forge.toml inválido: {e}"]
    out = []
    if "testes" in cfg.get("sprint", {}).get("tracks", []):
        out.append("sprint.tracks tem a trilha testes")
    if any("testes" in r.get("tracks", []) for r in cfg.get("repos", [])):
        out.append("[[repos]] com a trilha testes")
    if int(cfg.get("run", {}).get("provisional_max", 6) or 0) > 0:
        out.append("[run] provisional_max > 0 (teto de decisões)")
    if cfg.get("tests", {}).get("at") != "sprint":
        out.append('[tests] at não é "sprint"')
    if cfg.get("review", {}).get("mode") != "sprint":
        out.append('[review] mode não é "sprint" (uma revisão final só)')
    if any(k in v for v in cfg.get("tests", {}).values() if isinstance(v, dict) for k in ("db", "focused_db", "db_up")):
        out.append("[tests] com suíte de banco (db, focused_db, db_up)")
    if "ux" in cfg:
        out.append("[ux] (etapa de UX com operadores fictícios, foi para legado/)")
    if cfg.get("design", {}).get("tool", "claude-design") != "claude-design":
        out.append('[design] tool não é "claude-design"')
    return out


HEAVY_RX = re.compile(r"(?i)(^|[/_.-])(integration|integracao|e2e|end-to-end|playwright|cypress|stress|load|k6|"
                      r"testcontainers?|db|database|banco)([/_.-]|tests?\b|$)")
TEST_RX = re.compile(r"(?i)(^|/)(tests?|__tests__|spec|specs)(/|$)|[._-](test|spec)s?\.[a-z]+$|^test_")


def heavy_findings(root):
    """O que o modelo de testes só unitários remove: testes pesados, workflows de teste e telas antigas."""
    tests, flows = [], []
    for rid, d in code_repos(root):
        if not os.path.isdir(d):
            continue
        for base, dirs, files in os.walk(d):
            dirs[:] = [x for x in dirs if x not in SKIP_DIRS]
            for fn in files:
                rel = os.path.relpath(os.path.join(base, fn), d).replace(os.sep, "/")
                if rel.startswith(".github/workflows/") and fn.endswith((".yml", ".yaml")):
                    body = read(os.path.join(base, fn))
                    body = re.sub(r"(?m)https?://\S+|^\s*#.*$|\s#\s.*$", " ", body)  # URLs e comentários não decidem
                    deploy = bool(re.search(r"(?i)\bdeploy|\bssh\b|\brsync\b|\bvps\b|\bpublica[rç]|\bpublish|registry|docker\s+push|build-push|cosign|"
                                            r"packages:\s*write|pages:\s*write", body)) and not re.search(
                        r"(?i)\b(dotnet\s+test|npm\s+(run\s+)?test|pnpm\s+test|yarn\s+test|pytest|vitest|jest|playwright|cypress|go\s+test|cargo\s+test|gradle\w*\s+test|mvn\s+test)", body) or not re.search(
                        r"(?i)\b(dotnet\s+test|npm\s+(run\s+)?test|pnpm\s+test|yarn\s+test|pytest|vitest|jest|playwright|cypress|go\s+test|cargo\s+test|gradle\w*\s+test|mvn\s+test)", body)
                    flows.append({"repo": rid, "arquivo": rel, "deploy": deploy})
                elif TEST_RX.search(rel) and HEAVY_RX.search(rel) and fn.endswith(tuple(CODE_EXT)):
                    tests.append({"repo": rid, "arquivo": rel})
    telas = []
    for base, dirs, files in os.walk(root):
        dirs[:] = [x for x in dirs if x not in SKIP_DIRS and x not in ("legado", "arquivo")]
        telas += [os.path.relpath(os.path.join(base, f), root) for f in files if f.endswith((".fig", ".pen"))]
    return {"testes_pesados": tests, "workflows": flows, "telas_antigas": sorted(telas)}


def claude_findings(root):
    out = []
    for name in ("CLAUDE.md", "AGENTS.md"):
        for i, ln in enumerate(read(os.path.join(root, name)).splitlines(), 1):
            f = fold(ln)
            if ("base legal" in f and "requisito" in f) or "vira lacuna" in f or ("lacunas.md" in f and "arquivo/lacunas" not in f):
                out.append(f"{name}:{i}: {ln.strip()[:160]}")
        if name == "CLAUDE.md" and "## Autonomia" not in read(os.path.join(root, name)):
            out.append("CLAUDE.md sem a seção Autonomia")
    return out


ADR_RX = re.compile(r"(?i)fail[\s-]?closed|bloque\w*\s+(em\s+)?produ|recus\w+\s+em\s+produ|n[aã]o\s+(roda|funciona|libera)\w*\s+sem\s+consent"
                    r"|proib\w+\s+(em\s+produ|sem\s+consent|com\s+dado\s+real|em\s+conta\s+real|antes\s+d[aoe])")
LINK_RX = re.compile(r"\[[^\]]*\]\([^)]*\)|\(?[\w./-]*ADR-\d+[\w-]*\.md[^)\s]*\)?")  # links e nomes de arquivo de ADR não contam


def adr_findings(root):
    out = []
    for p in sorted(glob.glob(os.path.join(root, "decisions", "ADR-*.md"))):
        t = read(p)
        st = re.search(r"(?mi)^\>?\s*\**Status:?\**:?\s*([^\n·|]+)", t)
        if st and not fold(st.group(1)).startswith("aceit"):
            continue
        body = "\n".join(l for l in LINK_RX.sub(" ", t).splitlines() if not l.lstrip().startswith("#"))  # título e links fora
        body = re.sub(r"(?i)n[aã]o\s+(uma|mais|há)\s+proib\w+", " ", body)
        hits = [m.group(0) for m in ADR_RX.finditer(body)]
        if hits:
            out.append({"adr": os.path.basename(p)[:-3], "trechos": sorted(set(h.strip().lower() for h in hits))[:4]})
    return out


# ---------- código ----------

def code_repos(root):
    try:
        cfg = tomllib.loads(read(os.path.join(root, "forge.toml")))
    except tomllib.TOMLDecodeError:
        return []
    out = []
    for r in cfg.get("repos", []):
        d = os.path.normpath(os.path.join(root, r["path"])) if r.get("path") else os.path.join(os.path.dirname(root), r.get("name", ""))
        out.append((r.get("id") or r.get("name"), d))
    return out


NOT_A_BLOCK = re.compile(r"(?i)ErrorCodes\.(Validation|NotFound|Conflict)|restrict_violation|^\s*(//|#|\*|/\*|--)")
NOT_A_BLOCK_DIRS = {"Migrations", "migrations"}  # gatilhos de auditoria (registro que não se apaga) não são bloqueio por conformidade


def code_hits(root):
    rx = [re.compile(p) for p in PATTERNS]
    out = []
    for rid, d in code_repos(root):
        if not os.path.isdir(d):
            out.append({"repo": rid, "ausente": True})
            continue
        for base, dirs, files in os.walk(d):
            dirs[:] = [x for x in dirs if x not in SKIP_DIRS and x not in NOT_A_BLOCK_DIRS]
            for fn in files:
                if os.path.splitext(fn)[1].lower() not in CODE_EXT:
                    continue
                p = os.path.join(base, fn)
                try:
                    if os.path.getsize(p) > 400_000:
                        continue
                except OSError:
                    continue
                for i, ln in enumerate(read(p).splitlines(), 1):
                    if any(r.search(ln) for r in rx) and ("ENFORCE_COMPLIANCE" in ln or not NOT_A_BLOCK.search(ln)):
                        out.append({"repo": rid, "arquivo": os.path.relpath(p, d), "linha": i, "trecho": ln.strip()[:160],
                                    "atras_da_flag": "ENFORCE_COMPLIANCE" in ln})
    return out


# ---------- comandos ----------

def cmd_scan(a, root):
    lac = open_lacunas(root)
    by = {}
    for x in lac:
        by[x["destino_sugerido"]] = by.get(x["destino_sugerido"], 0) + 1
    rep = {"versao": read(os.path.join(root, ".claude", "forge-version")).strip(), "lacunas_abertas": len(lac), "lacunas_por_destino": by,
           "sprints": sprint_findings(root), "forge_toml": toml_findings(root), "claude_md": claude_findings(root),
           "adrs": adr_findings(root), "codigo": [] if a.sem_codigo else code_hits(root),
           **({"testes_pesados": [], "workflows": [], "telas_antigas": []} if a.sem_codigo else heavy_findings(root))}
    if a.json:
        print(json.dumps(rep, ensure_ascii=False, indent=2))
        return 0
    print(f"# Inventário do purge\n\nVersão do forge no projeto: {rep['versao'] or '?'}")
    print(f"\n## Lacunas abertas: {len(lac)}\n" + "\n".join(f"- {k}: {v}" for k, v in sorted(by.items())))
    print("\n## Sprints abertas\n" + ("\n".join(f"- {s['sprint']} ({s['status']}): {', '.join(s['secoes']) or '—'}"
                                         + (f"; tasks de testes pendentes: {', '.join(s['tasks_testes_pendentes'])}" if s["tasks_testes_pendentes"] else "")
                                         for s in rep["sprints"]) or "- nada"))
    print("\n## forge.toml\n" + ("\n".join(f"- {x}" for x in rep["forge_toml"]) or "- ok"))
    print("\n## CLAUDE.md / AGENTS.md\n" + ("\n".join(f"- {x}" for x in rep["claude_md"]) or "- ok"))
    print(f"\n## Testes que não são unitários: {len(rep['testes_pesados'])}\n"
          + "\n".join(f"- {x['repo']} {x['arquivo']}" for x in rep["testes_pesados"][:30]))
    print(f"\n## Workflows de CI: {len(rep['workflows'])} (só os de deploy ficam)\n"
          + "\n".join(f"- {x['repo']} {x['arquivo']}" + (" (deploy)" if x["deploy"] else " (teste: remover)") for x in rep["workflows"]))
    print(f"\n## Telas antigas (.fig/.pen) a migrar para o Claude Design: {len(rep['telas_antigas'])}\n"
          + "\n".join(f"- {x}" for x in rep["telas_antigas"][:30]))
    print(f"\n## ADRs aceitas que impõem bloqueio: {len(rep['adrs'])}\n" + "\n".join(f"- {x['adr']}: {'; '.join(x['trechos'])}" for x in rep["adrs"]))
    if not a.sem_codigo:
        hits = [h for h in rep["codigo"] if not h.get("ausente")]
        miss = [h["repo"] for h in rep["codigo"] if h.get("ausente")]
        live = [h for h in hits if not h["atras_da_flag"]]
        print(f"\n## Bloqueios no código: {len(live)} fora da flag, {len(hits) - len(live)} já atrás de ENFORCE_COMPLIANCE"
              + (f"\n- repositórios ausentes: {', '.join(miss)}" if miss else ""))
        for h in live[:40]:
            print(f"- {h['repo']} {h['arquivo']}:{h['linha']}: {h['trecho']}")
        if len(live) > 40:
            print(f"- … e mais {len(live) - 40} (purge.py codigo --json)")
    return 0


def cmd_lacunas(a, root):
    lac = open_lacunas(root)
    if a.de or a.ate:
        lac = lac[(a.de or 1) - 1:a.ate or None]
    if a.json:
        print(json.dumps(lac, ensure_ascii=False, indent=1))
    else:
        for x in lac:
            print(f"{x['id']} [{x['tipo']} → {x['destino_sugerido']}] {x['texto'][:140]}")
    return 0


def cmd_codigo(a, root):
    hits = code_hits(root)
    if a.json:
        print(json.dumps(hits, ensure_ascii=False, indent=1))
    else:
        live = [h for h in hits if not h.get("ausente") and not h["atras_da_flag"]]
        for h in live:
            print(f"{h['repo']} {h['arquivo']}:{h['linha']}: {h['trecho']}")
        print(f"{len(live)} bloqueio(s) fora da flag ENFORCE_COMPLIANCE")
        return 1 if live else 0
    return 0


def new_toml(t):
    t = re.sub(r"(?ms)^\[ux\]\n.*?(?=^\[|\Z)", "", t)  # etapa de UX: legado
    t = re.sub(r"(?m)^(db|focused_db|db_up|db_down|db_compose|db_suite_lock|db_at|fast_with_db|focused_budget)\s*=.*\n", "", t)
    t = re.sub(r"(?ms)^\[design\]\n.*?(?=^\[|\Z)", "", t)  # OpenPencil: legado; a seção nova entra abaixo
    t = re.sub(r'(tracks\s*=\s*\[)([^\]]*)\]', lambda m: m.group(1) + ", ".join(x for x in (s.strip() for s in m.group(2).split(","))
                                                                            if x and x.strip("\"'") != "testes") + "]", t)
    if re.search(r"(?m)^provisional_max\s*=", t):
        t = re.sub(r"(?m)^provisional_max\s*=\s*\d+.*$", "provisional_max = 0           # 0: sem teto de decisões (0.26)", t)
    elif re.search(r"(?m)^\[run\]", t):
        t = re.sub(r"(?m)^\[run\]\n", "[run]\nprovisional_max = 0           # 0: sem teto de decisões (0.26)\n", t, count=1)
    for table, key, line in (("tests", "at", 'at = "sprint"             # testes uma vez, no fim da sprint (0.26)'),
                             ("review", "mode", 'mode = "sprint"          # uma revisão final só, com o modelo mais forte (0.27)'),
                             ("ci", "deploy_only", 'deploy_only = true        # CI só no envio para o servidor (0.27)'),
                             ("design", "tool", 'tool = "claude-design"    # telas no Claude Design, sem validação visual (0.27)')):
        m = re.search(rf"(?m)^\[{table}\]\n", t)
        if m:
            sec_end = re.search(r"(?m)^\[", t[m.end():])
            body = t[m.end(): m.end() + sec_end.start()] if sec_end else t[m.end():]
            if re.search(rf"(?m)^{key}\s*=", body):
                body2 = re.sub(rf"(?m)^{key}\s*=.*$", line, body, count=1)
            else:
                body2 = line + "\n" + body
            t = t[:m.end()] + body2 + t[m.end() + len(body):]
        else:
            t = t.rstrip("\n") + f"\n\n[{table}]\n{line}\n"
    return t


def cmd_toml(a, root):
    p = os.path.join(root, "forge.toml")
    old = read(p)
    new = new_toml(old)
    tomllib.loads(new)
    if not a.aplicar:
        import difflib
        sys.stdout.writelines(difflib.unified_diff(old.splitlines(True), new.splitlines(True), "forge.toml", "forge.toml (purge)"))
        return 0
    with open(p, "w", encoding="utf-8") as f:
        f.write(new)
    print("forge.toml no modelo autônomo")
    return 0


MAP = os.path.join("docs", "arquivo", "lacunas-convertidas.md")


def registros_script(root):
    for p in (os.path.join(root, ".claude", "skills", "forge-discovery", "scripts", "registros.py"),
              os.path.normpath(os.path.join(HERE, "..", "..", "forge-discovery", "scripts", "registros.py"))):
        if os.path.isfile(p):
            return p
    sys.exit("registros.py não encontrado: rode /forge-upgrade para a 0.26 antes do purge")


def converted(root):
    return set(re.findall(r"(?m)^\|\s*(LAC-\d+)\s*\|", read(os.path.join(root, MAP))))


def cmd_aplicar(a, root):
    try:
        items = json.load(open(a.arquivo, encoding="utf-8"))
    except (OSError, ValueError) as e:
        sys.exit(f"decisões ilegíveis: {e}")
    script, done, rows = registros_script(root), converted(root), []
    for it in items if isinstance(items, list) else []:
        lac, dest = str(it.get("lacuna", "")).strip(), str(it.get("destino", "")).strip()
        if not lac or lac in done:
            continue
        new = ""
        if dest in ("sensivel", "cliente", "pre-producao"):
            args = [sys.executable, script, "--project-root", root, "add", "--tipo", dest, "--force", "--origem", lac,
                    "--funcionalidade", str(it.get("funcionalidade") or "?"), "--decisao", str(it.get("decisao") or "?")]
            for k in ("porque", "fonte", "reverter"):
                if it.get(k):
                    args += [f"--{k}", str(it[k])]
            r = subprocess.run(args, capture_output=True, text=True)
            if r.returncode != 0:
                print(f"{lac}: falhou ({r.stderr.strip() or r.stdout.strip()})")
                continue
            new = r.stdout.strip()
        elif dest not in ("decidida", "descartada", "sprint"):
            print(f"{lac}: destino inválido {dest!r}")
            continue
        rows.append(f"| {lac} | {dest} | {new or '—'} | {str(it.get('decisao', '')).replace('|', '/')[:300]} |")
        done.add(lac)
    p = os.path.join(root, MAP)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    head = "" if os.path.exists(p) else ("# Lacunas convertidas pelo /forge-purge\n\nCada lacuna do modelo antigo e para onde foi. "
                                         "O arquivo original está em [lacunas.md](lacunas.md).\n\n| Lacuna | Destino | Novo ID | Decisão |\n|---|---|---|---|\n")
    with open(p, "a", encoding="utf-8") as f:
        f.write(head + "".join(r + "\n" for r in rows))
    left = [x["id"] for x in open_lacunas(root) if x["id"] not in done]
    print(f"{len(rows)} lacuna(s) convertida(s); faltam {len(left)}" + (f" ({', '.join(left[:10])}{'…' if len(left) > 10 else ''})" if left else ""))
    return 0


def cmd_arquivar(a, root):
    left = [x["id"] for x in open_lacunas(root) if x["id"] not in converted(root)]
    if left and not a.forcar:
        print(f"{len(left)} lacuna(s) aberta(s) sem conversão: {', '.join(left[:10])} (converta antes ou use --forcar)")
        return 3
    moves = [n for n in ("lacunas.md", "lacunas-arquivo.md", "decisoes-das-lacunas.md") if os.path.exists(os.path.join(root, "docs", n))]
    for n in moves:
        print(f"docs/{n} → docs/arquivo/{n}")
        if a.aplicar:
            os.makedirs(os.path.join(root, "docs", "arquivo"), exist_ok=True)
            r = subprocess.run(["git", "-C", root, "mv", os.path.join("docs", n), os.path.join("docs", "arquivo", n)], capture_output=True)
            if r.returncode != 0:
                os.replace(os.path.join(root, "docs", n), os.path.join(root, "docs", "arquivo", n))
    if not a.aplicar:
        print("(sem --aplicar: nada movido)")
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--project-root", default=".")
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("scan")
    s.add_argument("--json", action="store_true")
    s.add_argument("--sem-codigo", action="store_true")
    l = sub.add_parser("lacunas")
    l.add_argument("--json", action="store_true")
    l.add_argument("--de", type=int)
    l.add_argument("--ate", type=int)
    c = sub.add_parser("codigo")
    c.add_argument("--json", action="store_true")
    t = sub.add_parser("toml")
    t.add_argument("--aplicar", action="store_true")
    p = sub.add_parser("aplicar")
    p.add_argument("--arquivo", required=True)
    r = sub.add_parser("arquivar")
    r.add_argument("--aplicar", action="store_true")
    r.add_argument("--forcar", action="store_true")
    for x in (s, l, c, t, p, r):
        x.add_argument("--project-root", default=argparse.SUPPRESS)
    a = ap.parse_args()
    root = os.path.abspath(a.project_root)
    return {"scan": cmd_scan, "lacunas": cmd_lacunas, "codigo": cmd_codigo, "toml": cmd_toml, "aplicar": cmd_aplicar,
            "arquivar": cmd_arquivar}[a.cmd](a, root)


if __name__ == "__main__":
    sys.exit(main())
