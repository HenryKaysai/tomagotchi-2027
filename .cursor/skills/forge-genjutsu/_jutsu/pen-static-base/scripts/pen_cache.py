#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# dependencies = []
# ///
"""PEN_STATIC_BASE: estrutura e base estática de uma tela desenhada para o genjutsu.

O pacote (reference.html, reference.png, design-metadata.json) vem do export do OpenPencil (tools/design/handoff.py
ou frames.py); pacotes antigos do Pen (data-pencil-id, reference.css) continuam legíveis. Este script só decide,
registra e resume; não exporta nada.

Subcomandos:
  status       decide reuse | export | reuse-unverified para um pacote (cache)
  record       grava pen-cache.json depois de um ingest completo (fingerprint do frame + hashes)
  outline      resumo compacto do reference.html: árvore de camadas e candidatos a animação
  scaffold     cria uma base estática standalone (index.html + motion.css + motion.js) sem sobrescrever nada
  motion-scan  lista o código de animação que já existe em arquivos do app (file:line)
  merge-paths  junta caminhos SVG feitos de um segmento por subcaminho em curvas contínuas (mesma geometria)

Exit codes: 0 ok · 2 erro de uso/entrada.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import sys
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path

META_FILE = "design-metadata.json"
CACHE_FILE = "pen-cache.json"
OUTLINE_FILE = "static-outline.md"


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def load_json(path: Path) -> dict | None:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def read_fp(value: str | None) -> dict | None:
    """Aceita o JSON da linha PEN_FP, a linha inteira, ou um arquivo com um dos dois."""
    if not value:
        return None
    p = Path(value)
    text = p.read_text(encoding="utf-8") if p.is_file() else value
    text = text.strip()
    if text.startswith("PEN_FP "):
        text = text[len("PEN_FP "):]
    try:
        fp = json.loads(text)
    except json.JSONDecodeError:
        sys.exit("ERRO: fingerprint ilegível; passe o JSON da linha PEN_FP impressa pelo pen-fingerprint.js")
    if not fp.get("frame_id") or not fp.get("fingerprint"):
        sys.exit("ERRO: fingerprint sem frame_id/fingerprint")
    return fp


def image_sources(images: list[str], pen_file: str | None) -> dict[str, str | None]:
    """Hash dos arquivos de imagem referenciados pelo frame (URLs relativas ao .pen)."""
    if not pen_file:
        return {}
    base = Path(pen_file).resolve().parent
    out = {}
    for url in images or []:
        clean = url.split("?")[0].split("#")[0]
        if re.match(r"^(https?:)?//|^data:", clean):
            continue
        src = base / clean
        out[url] = sha256(src) if src.is_file() else None
    return out


# ---------------------------------------------------------------- status / record

def decide(out: Path, fp: dict | None, force: bool, pen_file: str | None) -> dict:
    meta = load_json(out / META_FILE)
    res = {"out": str(out), "decision": "export", "reason": "", "package_status": meta.get("status") if meta else None}
    if force:
        res["reason"] = "nova exportação forçada (--force)"
        return res
    if not meta:
        res["reason"] = "não há pacote neste diretório"
        return res
    status = meta.get("status")
    if status in ("blocked", "partial"):
        res["reason"] = f"pacote anterior está {status}: tente exportar de novo"
        return res
    frame_id = (meta.get("frame") or {}).get("id")
    if fp and frame_id and fp["frame_id"] != frame_id:
        res["reason"] = f"o pacote é do frame {frame_id}, o pedido é {fp['frame_id']}: use outro diretório"
        res["decision"] = "wrong-frame"
        return res
    for r in meta.get("resources") or []:
        p = out / r["file"]
        if not p.is_file():
            res["reason"] = f"arquivo do pacote ausente: {r['file']}"
            return res
        if r.get("sha256") and sha256(p) != r["sha256"]:
            res["reason"] = f"arquivo do pacote alterado depois da exportação: {r['file']}"
            return res
    if status == "manual":
        res.update(decision="reuse", reason="pacote importado manualmente (HTML IMPORT): reutilizado; "
                   "a versão do frame não pode ser verificada pelo MCP")
        return res
    cache = load_json(out / CACHE_FILE)
    if not cache:
        res["reason"] = "pacote sem pen-cache.json: a validade não pode ser confirmada"
        return res
    if not fp:
        res.update(decision="reuse-unverified",
                   reason=f"sem fingerprint atual (MCP indisponível?): pacote de {cache.get('recorded_at')} "
                          "não pode ser confirmado; peça ao usuário para aceitar ou reexportar")
        return res
    if fp["fingerprint"] != cache.get("fingerprint"):
        res["reason"] = f"o frame mudou no Pen (fingerprint {cache.get('fingerprint')} → {fp['fingerprint']})"
        return res
    pf = pen_file or cache.get("pen_file")
    now_imgs = image_sources(fp.get("images") or [], pf)
    for url, h in (cache.get("image_sources") or {}).items():
        if now_imgs.get(url, h) != h:
            res["reason"] = f"imagem do frame mudou em disco: {url}"
            return res
    res.update(decision="reuse", reason="frame inalterado (mesmo fingerprint) e arquivos do pacote íntegros",
               fingerprint=fp["fingerprint"], recorded_at=cache.get("recorded_at"))
    return res


def cmd_status(a) -> int:
    out = Path(a.out).resolve()
    print(json.dumps(decide(out, read_fp(a.fingerprint), a.force, a.pen_file), ensure_ascii=False, indent=2))
    return 0


def cmd_record(a) -> int:
    out = Path(a.out).resolve()
    meta = load_json(out / META_FILE)
    fp = read_fp(a.fingerprint)
    if not meta:
        print(f"ERRO: {out / META_FILE} ausente: rode o ingest antes", file=sys.stderr)
        return 2
    if meta.get("status") != "complete":
        print(f"ERRO: pacote está {meta.get('status')}; só um pacote complete entra no cache", file=sys.stderr)
        return 2
    frame_id = (meta.get("frame") or {}).get("id")
    if frame_id != fp["frame_id"]:
        print(f"ERRO: fingerprint é do frame {fp['frame_id']}, o pacote é do {frame_id}", file=sys.stderr)
        return 2
    pen_file = a.pen_file or (meta.get("source") or {}).get("pen_file")
    payload = {
        "frame_id": frame_id,
        "fingerprint": fp["fingerprint"],
        "nodes": fp.get("nodes"),
        "pen_file": pen_file,
        "image_sources": image_sources(fp.get("images") or [], pen_file),
        "exported_at": meta.get("exported_at"),
        "recorded_at": now(),
        "method": "pen-fingerprint.js: hash de Get(frame,{resolveVariables,resolveInstances}) + hash das imagens em disco",
    }
    (out / CACHE_FILE).write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(payload, ensure_ascii=False, indent=2))
    return 0


# ---------------------------------------------------------------- outline

VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
STYLE_KEEP = ("display", "flex-direction", "position", "width", "height", "overflow")
MOTION = re.compile(r"\b(animation|transition|transform|@keyframes)\b", re.I)


class Node:
    def __init__(self, tag, attrs, parent):
        self.tag, self.attrs, self.parent = tag, attrs, parent
        self.children: list[Node] = []
        self.text = ""

    @property
    def pid(self):
        return self.attrs.get("data-open-pencil-node-id") or self.attrs.get("data-pencil-id")

    def style(self) -> dict[str, str]:
        d = {}
        for decl in (self.attrs.get("style") or "").split(";"):
            k, _, v = decl.partition(":")
            if k.strip():
                d[k.strip().lower()] = v.strip()
        return d

    def signature(self) -> str:
        return self.tag + "(" + ",".join(c.signature() for c in self.children[:6]) + ")"


class Tree(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("#root", {}, None)
        self.cur = self.root
        self.styles: list[str] = []
        self._in_style = False

    def handle_starttag(self, tag, attrs):
        if tag == "style":
            self._in_style = True
        n = Node(tag, dict(attrs), self.cur)
        self.cur.children.append(n)
        if tag not in VOID:
            self.cur = n

    def handle_startendtag(self, tag, attrs):
        self.cur.children.append(Node(tag, dict(attrs), self.cur))

    def handle_endtag(self, tag):
        if tag == "style":
            self._in_style = False
        n = self.cur
        while n is not self.root and n.tag != tag:
            n = n.parent
        if n is not self.root:
            self.cur = n.parent

    def handle_data(self, data):
        if self._in_style:
            self.styles.append(data)
        elif data.strip():
            self.cur.text += " " + " ".join(data.split())


def walk(n: Node, depth=0):
    yield n, depth
    for c in n.children:
        yield from walk(c, depth + 1)


def find_body(root: Node) -> Node:
    for n, _ in walk(root):
        if n.tag == "body":
            return n
    return root


def label(n: Node) -> str:
    name = n.attrs.get("data-name") or n.attrs.get("data-pencil-name") or ""
    return f"{n.pid or '-'} {name!r}" if name else (n.pid or "-")


def candidates(scope: Node) -> list[str]:
    """Pontos de partida factuais para a tese; não são um menu de efeitos."""
    groups, out = [], []
    for n, _ in walk(scope):
        kids = [c for c in n.children if c.pid]
        if len(kids) >= 3:
            sigs = {}
            for c in kids:
                sigs.setdefault(c.signature(), []).append(c)
            for group in sigs.values():
                if len(group) >= 3:
                    more = f" +{len(group) - 8}" if len(group) > 8 else ""
                    groups.append(f"grupo repetido ({len(group)}×) em {label(n)}: "
                                  f"{', '.join(g.pid for g in group[:8])}{more} → sequência/stagger possível")
        if not n.pid:
            continue
        st, tags = n.style(), []
        size = st.get("font-size", "").removesuffix("px")
        if n.tag in ("h1", "h2") or (n.text.strip() and size.replace(".", "", 1).isdigit() and float(size) >= 40):
            tags.append(f"título “{n.text.strip()[:40]}”")
        if n.tag in ("img", "svg") or "url(" in st.get("background-image", ""):
            tags.append("imagem/vetor")
        if n.tag in ("button", "a", "input", "select", "textarea") or n.attrs.get("role") == "button":
            tags.append(f"interativo <{n.tag}>")
        if st.get("position") == "absolute":
            tags.append("sobreposta")
        if MOTION.search(n.attrs.get("style") or ""):
            tags.append("movimento já presente")
        if tags:
            out.append(f"{label(n)}: {', '.join(tags)}")
    return groups + out


def cmd_outline(a) -> int:
    out = Path(a.out).resolve()
    html = out / a.html
    if not html.is_file():
        print(f"ERRO: {html} ausente", file=sys.stderr)
        return 2
    t = Tree()
    t.feed(html.read_text(encoding="utf-8", errors="replace"))
    scope = find_body(t.root)
    if a.section:
        scope = next((n for n, _ in walk(t.root) if n.pid == a.section), None)
        if scope is None:
            print(f"ERRO: data-pencil-id {a.section} não encontrado", file=sys.stderr)
            return 2
    lines = [f"# Estrutura de {html.name}" + (f" · seção {a.section}" if a.section else ""),
             "", f"Valores exatos de uma camada: `grep -A12 'data-pencil-id=\"<id>\"' {out / 'reference.css'}`", ""]
    base_depth = None
    count = elided = 0
    for n, d in walk(scope):
        if not n.pid and n is not scope:
            continue
        if base_depth is None:
            base_depth = d
        rel = d - base_depth
        if rel > a.max_depth:
            elided += 1
            continue
        count += 1
        st = n.style()
        hint = " ".join(f"{k}:{st[k]}" for k in STYLE_KEEP if k in st)
        text = n.text.strip()
        lines.append(f"{'  ' * rel}- {label(n)} <{n.tag}>" + (f" [{hint}]" if hint else "")
                     + (f" “{text[:40]}”" if text else ""))
    if elided:
        lines.append(f"\n({elided} camadas abaixo da profundidade {a.max_depth} omitidas: use --section <id> para abrir uma)")
    cands = candidates(scope)
    css_motion = [s for s in t.styles if MOTION.search(s)]
    lines += ["", "## Candidatos a animação (fatos da estrutura; a tese decide)", ""]
    lines += [f"- {c}" for c in cands[: a.max_candidates]] or ["- nenhum detectado"]
    if len(cands) > a.max_candidates:
        lines.append(f"- … +{len(cands) - a.max_candidates}")
    if css_motion:
        lines.append(f"- <style> do export já declara animation/transition/transform ({len(css_motion)} bloco(s))")
    text = "\n".join(lines) + "\n"
    if not a.section:
        (out / OUTLINE_FILE).write_text(text, encoding="utf-8")
    sys.stdout.write(text)
    return 0


# ---------------------------------------------------------------- scaffold

TOGGLE = """<script>/* genjutsu: define html[data-motion] ("on", ou "off" só com ?motion=off, para ver o design estático) e
   html[data-reduce] (movimento reduzido do sistema). Sem JavaScript nenhum dos dois existe e o CSS de movimento não se aplica.
   Com data-reduce o movimento ambiente para; o que reage direto ao ponteiro continua, sem suavização. */
(function(){var d=document.documentElement,q=new URLSearchParams(location.search).get("motion");
d.setAttribute("data-motion",q==="off"?"off":"on");
try{if(matchMedia("(prefers-reduced-motion: reduce)").matches)d.setAttribute("data-reduce","1");}catch(e){}
/* reserva: se motion.js não declarar html[data-m-ready] em 4 s, o CSS que esconde peças deixa de valer */
if(q!=="off")setTimeout(function(){if(!d.hasAttribute("data-m-ready"))d.setAttribute("data-motion","off");},4000);})();</script>"""
MOTION_CSS = """/* genjutsu · camada de animação.
   Base visual: index.html (export do Pen). Aqui só movimento: transform, opacity, filter, clip-path,
   transform-origin, perspective. O estado final de toda animação é o estado da base.
   Tudo fica sob html[data-motion="on"]: com ?motion=off ou reduced motion nada daqui se aplica. */
"""
MOTION_JS = """// genjutsu · camada de animação (timelines, interações, scroll).
// Só roda com html[data-motion="on"]. Nunca escreve width/height/top/left/margin/padding.
// Se o CSS esconde peças até o gatilho, declare html[data-m-ready] assim que o JS assumir o controle;
// sem isso o script do <head> volta a página ao estado estático em 4 s.
if (document.documentElement.dataset.motion === "on") {
  // implementação da tese validada
  document.documentElement.setAttribute("data-m-ready", "");
}
"""


def find_id(html: str, pid: str) -> int:
    """Posição do atributo de id da camada: OpenPencil (data-open-pencil-node-id) ou export antigo (data-pencil-id)."""
    for attr in ("data-open-pencil-node-id", "data-pencil-id"):
        at = html.find(f'{attr}="{pid}"')
        if at >= 0:
            return at
    return -1


def section_markup(html: str, pid: str) -> str | None:
    """O markup da seção data-pencil-id=pid (um <div> com todos os filhos), sem o resto do frame."""
    at = find_id(html, pid)
    if at < 0:
        return None
    start = html.rfind("<div", 0, at)
    depth = 0
    for m in re.finditer(r"<(/?)div\b", html[start:]):
        depth += -1 if m.group(1) else 1
        if depth == 0:
            return html[start: html.find(">", start + m.start()) + 1]
    return None


def only_sections(html: str, ids: list[str]) -> str | None:
    """O mesmo <head> e <body> do export, com só as seções pedidas, na ordem pedida."""
    parts = [section_markup(html, i) for i in ids]
    if any(p is None for p in parts):
        return None
    body = re.search(r"<body\b[^>]*>", html, re.I)
    head = html[: body.end()] if body else "<!doctype html><html><body>"
    return head + "\n" + "\n".join(parts) + "\n  </body>\n</html>\n"


def cmd_scaffold(a) -> int:
    out = Path(a.out).resolve()
    dest = Path(a.dest).resolve()
    src = out / "reference.html"
    meta = load_json(out / META_FILE) or {}
    if not src.is_file():
        print(f"ERRO: {src} ausente", file=sys.stderr)
        return 2
    scripts = ((meta.get("html_inspection") or {}).get("scripts") or {}).get("reference.html") or []
    html = src.read_text(encoding="utf-8")
    if a.section:
        html = only_sections(html, a.section)
        if html is None:
            print(f"ERRO: seção(ões) {', '.join(a.section)} não encontrada(s) ou sem fechamento", file=sys.stderr)
            return 2
    if (scripts or re.search(r"<script\b", html, re.I)) and not a.allow_scripts:
        print("ERRO: reference.html contém <script>. Inspecione-o; se for seguro, rode de novo com --allow-scripts.",
              file=sys.stderr)
        return 2
    dest.mkdir(parents=True, exist_ok=True)
    index = dest / "index.html"
    written, kept = [], []
    if index.exists():
        kept.append("index.html")
    else:
        head = TOGGLE + '\n<link rel="stylesheet" href="motion.css">\n'
        html = re.sub(r"</head>", head + "</head>", html, count=1, flags=re.I) if re.search(r"</head>", html, re.I) \
            else head + html
        html = re.sub(r"</body>", '<script src="motion.js" defer></script>\n</body>', html, count=1, flags=re.I) \
            if re.search(r"</body>", html, re.I) else html + '\n<script src="motion.js" defer></script>\n'
        index.write_text(html, encoding="utf-8")
        written.append("index.html")
    for name, body in (("motion.css", MOTION_CSS), ("motion.js", MOTION_JS)):
        p = dest / name
        if p.exists():
            kept.append(name)
        else:
            p.write_text(body, encoding="utf-8")
            written.append(name)
    if (out / "assets").is_dir() and not (dest / "assets").exists():
        shutil.copytree(out / "assets", dest / "assets")
        written.append("assets/")
    print(json.dumps({"dest": str(dest), "written": written, "kept_existing": kept,
                      "static_url": f"file://{index}?motion=off", "motion_url": f"file://{index}?motion=on"},
                     ensure_ascii=False, indent=2))
    return 0


# ---------------------------------------------------------------- motion-scan

SCAN_PATTERNS = [
    ("css-keyframes", re.compile(r"@keyframes\s+[\w-]+")),
    ("css-animation", re.compile(r"\banimation(-name)?\s*:")),
    ("css-transition", re.compile(r"\btransition(-property)?\s*:")),
    ("tailwind-motion", re.compile(r"\b(animate-[\w-]+|transition(-\w+)?|duration-\d+)\b")),
    ("gsap", re.compile(r"\bgsap\.(to|from|fromTo|timeline|set)\b|ScrollTrigger")),
    ("motion", re.compile(r"from ['\"](framer-motion|motion(/react)?)['\"]|<motion\.|AnimatePresence")),
    ("waapi", re.compile(r"\.animate\(\s*[\[{]")),
    ("view-transition", re.compile(r"startViewTransition|view-transition-name")),
]
SCAN_EXT = {".css", ".scss", ".sass", ".less", ".js", ".jsx", ".ts", ".tsx", ".vue", ".svelte", ".astro", ".html"}
SKIP_DIRS = {"node_modules", ".git", "dist", "build", ".next", ".nuxt", ".svelte-kit", "coverage"}


def cmd_motion_scan(a) -> int:
    hits = []
    for root in a.paths:
        base = Path(root)
        files = [base] if base.is_file() else [p for p in base.rglob("*")
                                               if p.is_file() and p.suffix in SCAN_EXT
                                               and not SKIP_DIRS & set(p.relative_to(base).parts)]
        for f in files:
            try:
                for i, line in enumerate(f.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
                    for kind, rx in SCAN_PATTERNS:
                        if rx.search(line):
                            hits.append({"file": str(f), "line": i, "kind": kind, "text": line.strip()[:120]})
                            break
            except OSError:
                continue
    kinds = {}
    for h in hits:
        kinds[h["kind"]] = kinds.get(h["kind"], 0) + 1
    print(json.dumps({"total": len(hits), "by_kind": kinds, "hits": hits[: a.limit]}, ensure_ascii=False, indent=2))
    return 0


# ---------------------------------------------------------------- merge-paths

PATH_TOK = re.compile(r"[MmLlZz]|-?(?:\d+\.?\d*|\.\d+)")


def path_segments(d: str) -> list[tuple[float, float, float, float]] | None:
    """Segmentos absolutos de um caminho feito só de M/m/L/l (None se houver outro comando)."""
    tokens = PATH_TOK.findall(d)
    if re.search(r"[A-DF-KN-Za-df-kn-z]", re.sub(r"[eE][-+]?\d+", "", d)):
        return None
    i, x, y, cmd, segs = 0, 0.0, 0.0, None, []
    while i < len(tokens):
        if tokens[i] in "MmLlZz":
            cmd = tokens[i]
            i += 1
            if cmd in "Zz":
                return None
            continue
        if cmd is None or i + 1 >= len(tokens):
            return None
        a, b = float(tokens[i]), float(tokens[i + 1])
        i += 2
        if cmd == "M":
            x, y, cmd = a, b, "L"
        elif cmd == "m":
            x, y, cmd = x + a, y + b, "l"
        elif cmd == "L":
            segs.append((x, y, a, b))
            x, y = a, b
        else:
            segs.append((x, y, x + a, y + b))
            x, y = x + a, y + b
    return segs


def merge_segments(segs: list[tuple[float, float, float, float]], digits: int = 1) -> list[list[tuple[float, float]]]:
    """Liga segmentos que se tocam (pontas iguais, arredondadas) em polilinhas; divide onde 3+ se encontram."""
    key = lambda x, y: (round(x, digits), round(y, digits))
    at: dict[tuple[float, float], list[int]] = {}
    for i, (x0, y0, x1, y1) in enumerate(segs):
        at.setdefault(key(x0, y0), []).append(i)
        at.setdefault(key(x1, y1), []).append(i)
    used = [False] * len(segs)

    def walk(first: int, start: tuple[float, float]) -> list[tuple[float, float]]:
        pts, cur, i = [start], start, first
        while True:
            used[i] = True
            x0, y0, x1, y1 = segs[i]
            a, b = key(x0, y0), key(x1, y1)
            nxt = b if a == cur else a
            pts.append(nxt)
            cur = nxt
            more = [j for j in at[cur] if not used[j]]
            if len(at[cur]) != 2 or not more:
                return pts
            i = more[0]

    out = []
    ends = [k for k, v in at.items() if len(v) == 1 or len(v) > 2]
    for k in ends:  # começa nas pontas livres e nos nós de 3+ segmentos
        for j in at[k]:
            if not used[j]:
                out.append(walk(j, k))
    for i in range(len(segs)):  # o que sobrou são laços fechados
        if not used[i]:
            s = key(segs[i][0], segs[i][1])
            out.append(walk(i, s))
    return out


def polylines_to_d(polys: list[list[tuple[float, float]]]) -> str:
    fmt = lambda v: f"{v:.1f}".rstrip("0").rstrip(".")
    return "".join("M" + "L".join(f"{fmt(x)} {fmt(y)}" for x, y in p) for p in polys)


def cmd_merge_paths(a) -> int:
    html_path = Path(a.file).resolve()
    html = html_path.read_text(encoding="utf-8")
    report = []
    for pid in a.id:
        at = find_id(html, pid)
        if at < 0:
            print(f"ERRO: camada {pid} não encontrada", file=sys.stderr)
            return 2
        start = html.rfind("<", 0, at)
        end = html.find("</svg>", at)
        block = html[start:end]
        new_block = block
        for m in list(re.finditer(r'<path\b[^>]*>', block, re.S)):
            tag = m.group(0)
            dm = re.search(r'\bd="([^"]*)"', tag)
            segs = path_segments(dm.group(1)) if dm else None
            if segs is None:
                continue
            polys = merge_segments(segs)
            before = {tuple(sorted(((round(s[0], 1), round(s[1], 1)), (round(s[2], 1), round(s[3], 1))))) for s in segs}
            after = {tuple(sorted((p[i], p[i + 1]))) for p in polys for i in range(len(p) - 1)}
            if before != after:
                print(f"ERRO: a fusão de {pid} mudaria a geometria; nada foi gravado", file=sys.stderr)
                return 2
            new_tag = tag.replace(dm.group(0), f'd="{polylines_to_d(polys)}"')
            if a.round and "stroke-linecap" not in new_tag:
                new_tag = new_tag.rstrip(">").rstrip("/").rstrip() + ' stroke-linecap="round" stroke-linejoin="round">'
            new_block = new_block.replace(tag, new_tag)
            report.append({"id": pid, "segmentos": len(segs), "subcaminhos_antes": len(segs), "polilinhas_depois": len(polys),
                           "bytes_antes": len(dm.group(1)), "bytes_depois": len(polylines_to_d(polys))})
        html = html.replace(block, new_block)
    if not report:
        print("nada a fazer: nenhum caminho M/L (ou m/l) encontrado nos ids", file=sys.stderr)
        return 2
    html_path.write_text(html, encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)

    sp = sub.add_parser("status", help="decide reutilizar ou exportar")
    sp.add_argument("--out", required=True, help="diretório do pacote do frame")
    sp.add_argument("--fingerprint", help="JSON/linha PEN_FP ou arquivo com ela; omita se o MCP estiver indisponível")
    sp.add_argument("--pen-file", help="caminho do .pen (para conferir as imagens em disco)")
    sp.add_argument("--force", action="store_true", help="força nova exportação")
    sp.set_defaults(func=cmd_status)

    sp = sub.add_parser("record", help="registra o fingerprint de um pacote complete")
    sp.add_argument("--out", required=True)
    sp.add_argument("--fingerprint", required=True)
    sp.add_argument("--pen-file")
    sp.set_defaults(func=cmd_record)

    sp = sub.add_parser("outline", help="estrutura compacta + candidatos a animação")
    sp.add_argument("--out", required=True)
    sp.add_argument("--html", default="reference.html")
    sp.add_argument("--section", help="data-pencil-id de uma seção para abrir só ela")
    sp.add_argument("--max-depth", type=int, default=4)
    sp.add_argument("--max-candidates", type=int, default=40)
    sp.set_defaults(func=cmd_outline)

    sp = sub.add_parser("scaffold", help="base estática standalone com camada de animação separada")
    sp.add_argument("--out", required=True)
    sp.add_argument("--dest", required=True)
    sp.add_argument("--section", action="append", help="data-pencil-id de uma seção (repetível, na ordem da página): a base leva só elas, não o frame inteiro")
    sp.add_argument("--allow-scripts", action="store_true")
    sp.set_defaults(func=cmd_scaffold)

    sp = sub.add_parser("motion-scan", help="animações já existentes no código do app")
    sp.add_argument("paths", nargs="+")
    sp.add_argument("--limit", type=int, default=60)
    sp.set_defaults(func=cmd_motion_scan)

    sp = sub.add_parser("merge-paths", help="junta subcaminhos de um segmento em curvas contínuas (mesma geometria)")
    sp.add_argument("--file", required=True, help="a base (index.html) a corrigir, no lugar")
    sp.add_argument("--id", action="append", required=True, help="data-pencil-id da camada SVG (repetível)")
    sp.add_argument("--no-round", dest="round", action="store_false", help="não acrescentar stroke-linecap/linejoin round")
    sp.set_defaults(func=cmd_merge_paths)

    a = p.parse_args()
    return a.func(a)


if __name__ == "__main__":
    sys.exit(main())
