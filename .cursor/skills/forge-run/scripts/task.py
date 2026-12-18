#!/usr/bin/env python3
"""Ciclo de uma task do forge-run em poucas chamadas: começar e registrar o que o subagente devolveu.

Uso (a partir da raiz do X-docs, ou com --project-root):
  python3 task.py start  --sprint S01 --task S01-BE-02 [--task S01-BE-07 ...]
  python3 task.py ingest --sprint S01 --task S01-BE-02 --tipo impl|revisao|correcao [--arquivo result.json]
  python3 task.py fim    --sprint S01 --trilha backend [--arquivo result-fim-backend.json]
  python3 task.py fechar --sprint S01 [--aceitar "<repo>=<texto do usuário>"]

`start` faz numa chamada o que antes eram três: evento `início` com `Status: em andamento`, evento `base` com o HEAD do
repositório da task e o pacote de contexto (`context_pack.py`). Imprime o que o prompt do subagente precisa: pacote, repositório,
branch, teste focado, onde gravar o resultado e o modelo configurado (`forge.toml › [run] model_*`). Várias `--task` = lote de
correções da trilha (um subagente para todas).

`ingest` lê o JSON que o subagente gravou (padrão `_bmad-output/forge/<sprint>/result-<task>-<tipo>.json`) e registra tudo de
uma vez no diário (pelo `log.py`), sem o orquestrador trazer o relatório para o contexto. Formatos:
  impl:     {"commits": ["abc123 feat(...): ..."], "testes": "...", "precommit": "...", "desvios": [], "provisorias":
             [{"lacuna": "", "opcao": "", "alternativa": ""}], "duvidas": [], "negado": "", "ferramentas_faltando": [],
             "parcial": false, "restante": "", "notas": "", "nao_provado": [],
             "cerebro": [{"arquivo": "", "serve": "", "cuidado": ""}]}
            `nao_provado` = itens do DONE WHEN sem prova executada (autorrevisão do pacote): vão ao diário como nota e à revisão.
            `parcial: true` = o subagente bateu o teto de chamadas (`[run] subagent_max_calls`): o que fez está commitado e
            `restante`/`notas` vão para `handoff-<task>.md`, que o pacote (refeito aqui) leva ao subagente de continuação. Acima
            de `[run] subagent_max_continuations` passagens (padrão 3), é parada: a task é grande demais.
  revisao:  {"veredito": "OK|AJUSTES|GRAVE", "nivel": "automática|leve|completa", "completa_no_lote": false, "grave_tipo": "",
             "achados": [{"severidade": "MÉDIA", "destino": "na task|Snn-XX-nn|backlog|ADR", "texto": ""}], "licao": "",
             "pergunta": ""}
  correcao: {"commits": ["..."], "testes": "..."}
            impl e correcao trazem `cerebro`: um item por arquivo de código mudado (formato em `cerebro.py`). Faltando algum, o ingest
            não registra nada e manda completar.
Com várias `--task` e `--tipo revisao`, o mesmo veredito vale para todas (lote de correções ou grupo), salvo quando os achados
trazem `"task": "<ID>"` (só essas vão à correção) ou o GRAVE traz `"grave_tasks": [...]` (só essas param; as outras ficam feitas).

Revisão em grupo (`[review] group_light`, padrão 3; 1 desliga): depois do `ingest --tipo impl`, a task cujo precheck dá revisão
automática ou leve (sem `Origem`, `Telas`, `Revisão: completa` nem `completa no lote`) entra em `grupo-revisao-<trilha>.json`
em vez de ir à revisão; o `PRÓXIMO` manda seguir com a próxima task da trilha até o grupo encher ou a trilha não ter mais
executáveis, e então pede **um** subagente de revisão para o grupo (`forge-review grupo`).

Sessão do orquestrador (`[run] orchestrator_max_tasks`, padrão 8; 0 desliga): depois de N tasks feitas desde a última
`retomada` (ou o último corte), com mais tasks na trilha e sem grupo de revisão pendente, grava a passagem e o `PRÓXIMO` manda
encerrar a sessão e retomar numa conversa nova: o contexto do orquestrador nunca acumula a trilha inteira.
`fim` registra o subagente de fim da trilha (`result-fim-<trilha>.json`): {"suites": [{"repo": "backend", "tipo": "fast|db",
"resultado": "OK|FALHOU", "resumo": "2158 aprovados"}], "ambiente": ["contêiner postgres-testes iniciado"], "push": "",
"correcoes": [{"titulo": "", "objetivo": "", "done_when": [""], "teste_focado": "", "repositorio": "", "origem": ""}],
"pendente_usuario": ["ensaio que precisa de Docker no host"], "instaveis": [{"teste": "", "repo": "", "sintoma": ""}], "notas": ""}.
Teste que falha na suíte e passa isolado é `instaveis` (resultado da suíte `INSTÁVEL`): vai ao backlog, sem task de correção.
Depois de correções, o fim da trilha seguinte roda de novo só as suítes que falharam (`fim-<trilha>.json`). Cria as tasks de correção no fim do arquivo da trilha
(pendentes, `Origem` = a suíte), registra as suítes e, sem correção nem pendência, grava a passagem e manda encerrar.
O resultado lido é arquivado (`lidos/`): registrar de novo sem uma rodada nova dá erro, em vez de recriar as correções. A correção
vai para a trilha do repositório dela.
`negado` (impl) = o comando negado que impediu parte da task; o que o subagente resolveu por outro caminho vai em
`negado_contornado`, só nota. Negação com a task commitada por inteiro não para nada; a mesma task negada duas vezes é parada geral.
`ingest --tipo final` lê um `result-final-<repo>.json` por repositório do `escopo.py`: {"veredito", "achados": [{"severidade",
"onde", "texto", "task"}], "correcoes": ["Snn-XX-nn"], "conferidos": ["caminho"], "licao"}; arquivo obrigatório não conferido volta
ao revisor uma vez. O relatório `revisoes/<sprint>-final.md` sai daqui.
`fechar` marca a sprint `fechada` só com todas as tasks feitas, a revisão final e a suíte verde no HEAD de cada repositório mudado (ou
o aceite do usuário, que a conversa do loop não pode dar).
A saída termina com uma linha `PRÓXIMO:` que diz ao orquestrador o passo seguinte. Só usa a biblioteca padrão.
"""
import argparse, glob, json, os, re, shutil, subprocess, sys, tomllib
from types import SimpleNamespace

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import cerebro  # noqa: E402
import context_pack  # noqa: E402
import escopo  # noqa: E402
import leitura  # noqa: E402
import log  # noqa: E402
import next_tasks  # noqa: E402
import roteiro  # noqa: E402
import usage  # noqa: E402
import notify  # noqa: E402

MODEL_KEYS = {"implementação": "model_impl", "correção": "model_fix", "revisão leve": "model_review_light", "revisão completa": "model_review_full"}


def cfg_of(root):
    try:
        return tomllib.loads(context_pack.read(os.path.join(root, "forge.toml")) or "")
    except tomllib.TOMLDecodeError:
        return {}


def event(root, cfg, sprint, task, ev, detalhe="", status=None, motivo=""):
    a = SimpleNamespace(sprint=sprint, task=task, evento=ev, detalhe=detalhe, status=status, motivo=motivo, agente="claude")
    with open(os.devnull, "w") as null:
        old = sys.stdout
        sys.stdout = null
        try:
            return log.cmd_evento(a, root, cfg)
        finally:
            sys.stdout = old


def git(path, *args):
    r = subprocess.run(["git", "-C", path, *args], capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else ""


PROMPTS = {"impl": "Implementação da task", "cerebro": "Anotar o cérebro", "continuacao": "Continuação", "final": "Revisão final da sprint",
           "revisao": "Revisão da task", "grupo": "Revisão do lote", "fim": "Fim da trilha", "correcao": "Correção na task",
           "lote": "Lote de correções"}


def write_prompt(root, cfg, sprint, kind, name, fields=None, extra=""):
    """Grava o prompt `kind` de references/subagentes.md já preenchido em _bmad-output/forge/<sprint>/prompt-<name>.md e devolve a
    instrução curta para o Agent: o orquestrador não precisa ler o subagentes.md, e o subagente lê o próprio prompt."""
    text = open(os.path.join(HERE, "..", "references", "subagentes.md"), encoding="utf-8").read()
    m = re.search(r"(?ms)^## " + re.escape(PROMPTS[kind]) + r"[^\n]*\n.*?^```\n(.*?)^```", text)
    body = m.group(1) if m else ""
    if kind == "continuacao":  # o prompt de implementação com a primeira linha trocada
        impl = re.search(r"(?ms)^## " + re.escape(PROMPTS["impl"]) + r"[^\n]*\n.*?^```\n(.*?)^```", text).group(1)
        body = body + impl.split("\n", 1)[1]
    fields = dict(fields or {})
    tag = "[task] " if fields.get("ID") else "[repo] "
    body = "".join(l[len(tag):] if l.startswith(tag) else l for l in body.splitlines(True) if not l.startswith(("[task] ", "[repo] ")) or l.startswith(tag))
    fields.setdefault("tipo", "impl")
    run = cfg.get("run", {}) if isinstance(cfg.get("run"), dict) else {}
    rev = cfg.get("review", {}) if isinstance(cfg.get("review"), dict) else {}
    body = "".join(l.replace("<com [run] auto_push = true:> ", "") for l in body.splitlines(True) if run.get("auto_push") or "<com [run] auto_push = true:>" not in l)
    body = body.replace("<lista com arquivo:linha e alternativa>", "os achados listados no fim deste prompt")
    body = body.replace("<commit do diário>", "o commit do evento base da task no diário")
    body = body.replace("<[review].full_review>", str(rev.get("full_review", "lote")))
    if not fields.get("branch"):
        body = body.replace("na branch <branch>", "na branch em que o repositório já está")
    vals = {"<Snn>": sprint, "<caminho do docs>": root, "<[run] subagent_max_calls>": str(run_cfg(cfg, "subagent_max_calls", 40))}
    vals.update({f"<{k}>": v for k, v in fields.items() if v})
    for k, v in vals.items():
        body = body.replace(k, v)
    if extra:
        body += "\n" + extra.strip() + "\n"
    rel = os.path.join("_bmad-output", "forge", sprint, f"prompt-{name}.md")
    os.makedirs(os.path.join(root, os.path.dirname(rel)), exist_ok=True)
    with open(os.path.join(root, rel), "w", encoding="utf-8") as f:
        f.write(body)
    left = sorted(set(re.findall(r"<[^<>\n]{1,40}>", body)) - {"<id>", "<nomes ou assunto>", "<tipo>", "<repo>", "<trilha>", "<IDs que precisam parar>"})
    return (f'prompt do Agent: "Leia {rel} e siga as instruções dele."' + (f" (complete no arquivo: {', '.join(left)})" if left else ""))


def cmd_prompt(a, root, cfg):
    fields = {"ID": (a.task or [""])[0], "repo": a.repo or "", "trilha": a.trilha or "", "branch": a.branch or "",
              "base_branch": cfg.get("ci", {}).get("base_branch", "staging") if isinstance(cfg.get("ci"), dict) else "staging"}
    if a.task and len(a.task) > 1:
        fields.update({"ID1": a.task[0], "ID2": a.task[1]})
    name = "-".join(x for x in (a.tipo, (a.task or [""])[0], a.repo, a.trilha) if x)
    print(write_prompt(root, cfg, a.sprint, a.tipo, name, fields, a.extra or ""))
    return 0


def models(cfg):
    run = cfg.get("run", {}) if isinstance(cfg.get("run"), dict) else {}
    return {k: str(run.get(v, "") or "").strip() for k, v in MODEL_KEYS.items()}


def signal(root, cfg, sprint, acao, motivo):
    """Grava `_bmad-output/forge/<sprint>/proximo.json` para o loop.py: "retomar" (corte de sessão: uma conversa nova continua
    sozinha) ou "parar" (precisa do usuário: avisa pelo notify.py)."""
    p = os.path.join(root, "_bmad-output", "forge", sprint, "proximo.json")
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8") as f:
        json.dump({"acao": acao, "motivo": motivo[:300], "quando": __import__("time").strftime("%Y-%m-%d %H:%M")}, f, ensure_ascii=False)
    if acao == "parar":
        name = (cfg.get("project", {}) or {}).get("name") or os.path.basename(root)
        notify.send(root, f"forge · {name} {sprint}", "parou esperando você: " + motivo[:160])


TESTS_MARK = "testes fora do suite.py"


def tests_gap(root, cfg, sprint, tid, track, rid):
    """Aviso (uma vez por sprint e repositório) quando o repositório de código da task não tem `[tests.<id>]`."""
    if track == "docs" or not rid:
        return ""
    t = cfg.get("tests") if isinstance(cfg.get("tests"), dict) else {}
    sub = t.get(rid) if isinstance(t.get(rid), dict) else {}
    if any(sub.get(k) for k in ("fast", "db", "focused")):
        return ""
    if any(e == "nota" and d.startswith(f"{TESTS_MARK}: {rid}") for _, e, d in diary_rows(root, sprint)):
        return ""
    event(root, cfg, sprint, tid, "nota", f"{TESTS_MARK}: {rid} sem [tests.{rid}] no forge.toml")
    return (f"AVISO: {rid} sem [tests.{rid}] no forge.toml: os testes rodam fora do suite.py (sem prioridade baixa, sem resumo das "
            "falhas, sem o bloqueio do hook, e cada comando pode pedir permissão). Diga ao usuário uma vez e siga; /forge-doctor mostra o que falta")


def cmd_start(a, root, cfg):
    sdir = os.path.join(root, "sprints", a.sprint)
    out, tasks = [], a.task
    big = None if a.forcar else context_over(root, cfg)
    if big:
        signal(root, cfg, a.sprint, "retomar", f"conversa com {big[0] // 1000} mil de contexto")
        print(f"conversa com {big[0] // 1000} mil de contexto, acima de [run] orchestrator_max_context = {big[1] // 1000} mil "
              "(planejamento, outra sprint ou retomadas na mesma conversa): nada foi iniciado.\n"
              f"PRÓXIMO: grave a passagem (log.py passagem --sprint {a.sprint}) e encerre; diga ao usuário que o próximo passo é "
              f"/forge-run {a.sprint} --retomar numa conversa nova. (--forcar ignora o teto)")
        return 0
    for tid in tasks:
        fname, blk = context_pack.find_task(sdir, a.sprint, tid)
        if not blk:
            sys.exit(f"task {tid} não encontrada em sprints/{a.sprint}/")
        track, repo, rdir, rid = context_pack.resolve_repo(cfg, root, a.sprint, tid, blk)
        head = git(rdir, "rev-parse", "HEAD")
        warn = tests_gap(root, cfg, a.sprint, tid, track, rid)
        if warn:
            out.append(warn)
        event(root, cfg, a.sprint, tid, "início", "lote de correções" if len(tasks) > 1 else "", status="em andamento")
        event(root, cfg, a.sprint, tid, "base", head or "sem git")
        r = subprocess.run([sys.executable, os.path.join(HERE, "context_pack.py"), "--project-root", root, "--sprint", a.sprint, "--task", tid],
                           capture_output=True, text=True)
        if r.returncode != 0:
            sys.exit(f"pacote de {tid} falhou: {r.stderr.strip()}")
        pattern = cfg.get("sprint", {}).get("branch_pattern", "feat/{sprint}-{track}")
        single = any(rr.get("path") for rr in cfg.get("repos", []))
        cur = git(rdir, "branch", "--show-current")
        own = next((rr.get("tracks") or [rr["id"]] for rr in cfg.get("repos", []) if rid and rr.get("id") == rid), [])
        btrack = track if not own or track in own else own[0]  # correção em outro repositório: a branch da trilha dele
        branch = f"feat/{a.sprint}" if single else pattern.replace("{sprint}", a.sprint).replace("{track}", btrack)
        if not single and cur == pattern.replace("{sprint}", a.sprint).replace("{track}", next_tasks.code_for(btrack).lower()):
            branch = cur  # sprint começada antes da 0.28, com o código da trilha no nome
        save_dirty(root, a.sprint, tid, rdir)
        out.append(f"{tid} — {context_pack.title_of(blk)}")
        out.append(f"  pacote: {r.stdout.strip()}")
        out.append(f"  repositório: {repo or 'docs'} ({os.path.relpath(rdir, root)}) · branch: {branch} (atual: {cur or '?'}) · base: {head[:10] or 'sem git'}")
        out.append(f"  teste focado: {context_pack.field(blk, 'Teste focado') or '(não definido)'} · revisão: {context_pack.field(blk, 'Revisão') or 'auto'}")
        out.append(f"  resultado: _bmad-output/forge/{a.sprint}/result-{tid}-<impl|revisao|correcao>.json")
    m = {k: v for k, v in models(cfg).items() if v}
    out.append(f"teto por subagente: {run_cfg(cfg, 'subagent_max_calls', 40)} chamadas (passa o resto para outro subagente com parcial: true)")
    out.append("modelos: " + (", ".join(f"{k} = {v}" for k, v in m.items()) if m else "padrão da sessão para todos os subagentes"))
    kind = "lote" if len(tasks) > 1 else "impl"
    pf = {"ID": tasks[0], "branch": branch if tasks else "", "repo": repo or "docs"}
    if len(tasks) > 1:
        pf.update({"ID1": tasks[0], "ID2": tasks[1]})
    out.append("PRÓXIMO: subagente de " + ("correção em lote" if len(tasks) > 1 else "implementação") + "; "
               + write_prompt(root, cfg, a.sprint, kind, f"{kind}-{tasks[0]}", pf))
    print("\n".join(out))
    return 0


def save_dirty(root, sprint, tid, rdir):
    """Arquivos já mudados antes da task (do usuário ou de outra task): o precommit_check não deixa a task commitá-los. Numa
    retomada vale o primeiro registro: o trabalho parcial da própria task continua dela."""
    p = os.path.join(root, "_bmad-output", "forge", sprint, f"antes-{tid}.json")
    if os.path.exists(p):
        return
    r = subprocess.run(["git", "-C", rdir, "status", "--porcelain", "-z", "--untracked-files=all", "--no-renames"], capture_output=True, text=True)
    if r.returncode == 0:
        escopo.save_json(p, {"repo": os.path.abspath(rdir), "arquivos": [x[3:] for x in r.stdout.split("\0") if len(x) > 3]})


def archive(path):
    """Tira o resultado lido do caminho que o próximo `fim` lê."""
    d = os.path.join(os.path.dirname(path), "lidos")
    os.makedirs(d, exist_ok=True)
    stem, n = os.path.splitext(os.path.basename(path))[0], 1
    while os.path.exists(os.path.join(d, f"{stem}-{n}.json")):
        n += 1
    os.replace(path, os.path.join(d, f"{stem}-{n}.json"))


def load(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except OSError:
        sys.exit(f"resultado não encontrado: {path} (o subagente precisa gravá-lo)")
    except ValueError as e:
        sys.exit(f"resultado com JSON inválido: {path}: {e}")


def as_list(v):
    if not v:
        return []
    return v if isinstance(v, list) else [v]


def run_cfg(cfg, key, default):
    run = cfg.get("run", {}) if isinstance(cfg.get("run"), dict) else {}
    try:
        return int(run.get(key, default))
    except (TypeError, ValueError):
        return default


def handoff(root, cfg, sprint, tid, d):
    """Grava a passagem do subagente parcial e refaz o pacote; devolve (número da passagem, teto)."""
    p = os.path.join(root, "_bmad-output", "forge", sprint, f"handoff-{tid}.md")
    t = context_pack.read(p) or f"# Passagem entre subagentes — {tid}\n"
    n = len(re.findall(r"(?m)^## Passagem \d+", t)) + 1
    import time
    t += (f"\n## Passagem {n} ({time.strftime('%Y-%m-%d %H:%M')})\n- Commits: " + (", ".join(map(str, as_list(d.get("commits")))) or "nenhum")
          + f"\n- Testes: {d.get('testes') or '?'}\n- Falta: {d.get('restante') or '?'}\n" + (f"- Notas: {d['notas']}\n" if d.get("notas") else ""))
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8") as f:
        f.write(t)
    subprocess.run([sys.executable, os.path.join(HERE, "context_pack.py"), "--project-root", root, "--sprint", sprint, "--task", tid],
                   capture_output=True, text=True)
    return n, run_cfg(cfg, "subagent_max_continuations", 3)


# ---------- revisão em grupo ([review] group_light) ----------

def review_cfg(cfg, key, default):
    rv = cfg.get("review", {}) if isinstance(cfg.get("review"), dict) else {}
    return rv.get(key, default)


def diary_rows(root, sprint):
    """[(task, evento, detalhe)] do diário, na ordem."""
    rows = []
    for ln in context_pack.read(log.diary_path(root, sprint)).splitlines():
        c = [x.strip() for x in re.split(r"(?<!\\)\|", ln.strip().strip("|"))]
        if len(c) >= 4 and re.match(r"\d{4}-\d{2}-\d{2}", c[0]):
            rows.append((c[1], log.fold(c[2]), c[3]))
    return rows


def base_of(root, sprint, tid):
    return next((d for t, e, d in reversed(diary_rows(root, sprint)) if t == tid and e == "base" and re.fullmatch(r"[0-9a-f]{7,40}", d)), "")


def queue_path(root, sprint, track):
    return os.path.join(root, "_bmad-output", "forge", sprint, f"grupo-revisao-{track}.json")


def queue_load(root, sprint, track):
    try:
        with open(queue_path(root, sprint, track), encoding="utf-8") as f:
            q = json.load(f)
        return [x for x in q if isinstance(x, dict) and x.get("task")]
    except (OSError, ValueError):
        return []


def queue_save(root, sprint, track, q):
    p = queue_path(root, sprint, track)
    if not q:
        if os.path.exists(p):
            os.remove(p)
        return
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8") as f:
        json.dump(q, f, ensure_ascii=False, indent=1)


def track_of(root, cfg, sprint, tid):
    _, blk = context_pack.find_task(os.path.join(root, "sprints", sprint), sprint, tid)
    if not blk:
        return None, None, None
    track, _, rdir, _ = context_pack.resolve_repo(cfg, root, sprint, tid, blk)
    return track, rdir, blk


def runnable_in_track(root, sprint, track, exclude=()):
    code = next_tasks.code_for(track)
    return [t for t in next_tasks.plan(root, sprint)["executaveis"] if f"-{code}-" in t and t not in exclude]


def precheck_level(root, cfg, rdir, base, declared):
    """(nível final, completa_no_lote) pelo precheck do forge-review; (None, None) se não deu para medir."""
    script = os.path.join(root, ".claude", "skills", "forge-review", "scripts", "precheck.py")
    if not (base and os.path.isfile(script) and os.path.isdir(os.path.join(rdir, ".git"))):
        return None, None
    args = [sys.executable, script, "--repo", rdir, "--base", base, "--declared", declared or "", "--json",
            "--full-review", str(review_cfg(cfg, "full_review", "lote"))]
    for k, flag in (("auto_max_lines", "--auto-max-lines"), ("auto_max_docs_lines", "--auto-max-docs-lines"), ("big_lines", "--big-lines")):
        if k in cfg.get("review", {}):
            args += [flag, str(review_cfg(cfg, k, 0))]
    for g in review_cfg(cfg, "sensitive_globs", []) or []:
        args += ["--sensitive", str(g)]
    r = subprocess.run(args, capture_output=True, text=True)
    try:
        d = json.loads(r.stdout)
        return d.get("nivel_final"), bool(d.get("completa_no_lote"))
    except ValueError:
        return None, None


def review_mode(cfg):
    """`[review] mode`: "sprint" (padrão: a task fica feita e há UMA revisão, no fim da última trilha de código, com o modelo
    mais forte), "trilha" (uma revisão por trilha) ou "task" (antigo)."""
    return str(review_cfg(cfg, "mode", "sprint") or "sprint").strip().lower()


FINAL_REVIEW = "revisão final"


def final_review_done(root, sprint):
    return os.path.isfile(os.path.join(root, "sprints", sprint, "revisoes", f"{sprint}-final.md"))


def track_review(root, cfg, sprint, tid, lines):
    """Modo trilha: marca a task feita e a põe na fila da revisão do lote da trilha; devolve o PRÓXIMO."""
    track, _, blk = track_of(root, cfg, sprint, tid)
    if not blk:
        return None
    base = base_of(root, sprint, tid)
    q = [x for x in queue_load(root, sprint, track) if x["task"] != tid] + [{"task": tid, "base": base, "nivel": "trilha"}]
    queue_save(root, sprint, track, q)
    event(root, cfg, sprint, tid, "feito", f"implementada; revisão no lote da trilha {track} ({len(q)} na fila)", status="feito")
    lines.append(f"  feita; revisão no lote da trilha {track}: {len(q)} task(s) na fila")
    return "task feita; próxima pelo next_tasks.py"


def group_review(root, cfg, sprint, tid, lines):
    """Depois da implementação: põe a task na fila da revisão em grupo se for leve; devolve o PRÓXIMO ou None (revisão normal)."""
    try:
        cap = int(review_cfg(cfg, "group_light", 3))
    except (TypeError, ValueError):
        cap = 3
    if cap <= 1:
        return None
    track, rdir, blk = track_of(root, cfg, sprint, tid)
    if not blk or any(context_pack.field(blk, f) for f in ("Telas", "Pen frames")):
        return None
    declared = context_pack.field(blk, "Revisão") or ""
    if log.fold(declared).startswith("completa"):
        return None
    base = base_of(root, sprint, tid)
    level, batch = precheck_level(root, cfg, rdir, base, declared)
    if level not in ("automatica", "leve") or batch:
        return None
    q = [x for x in queue_load(root, sprint, track) if x["task"] != tid] + [{"task": tid, "base": base, "nivel": level}]
    queue_save(root, sprint, track, q)
    ids = [x["task"] for x in q]
    event(root, cfg, sprint, tid, "nota", f"revisão {level} adiada para o grupo da trilha {track} ({len(q)} de {cap})")
    lines.append(f"  revisão {level} no grupo da trilha {track}: {', '.join(ids)} ({len(q)} de {cap})")
    nxt = runnable_in_track(root, sprint, track, exclude=ids)
    if len(q) < cap and nxt:
        return f"revisão no grupo ({len(q)} de {cap}); próxima task da trilha: {nxt[0]} (task.py start)"
    return group_next(sprint, track, ids)


def group_next(sprint, track, ids):
    tasks = " ".join(f"--task {t}" for t in ids)
    return (f"subagente de revisão do grupo (forge-review grupo {sprint} {track} {','.join(ids)}; prompt: task.py prompt --tipo grupo --sprint {sprint} --task <ID>), "
            f"depois task.py ingest --tipo revisao {tasks}")


# ---------- sessão do orquestrador ([run] orchestrator_max_tasks) ----------

CUT_MARK = "fim do lote da sessão"


def session_context(root, fresh=900):
    """Contexto (tokens) da última chamada da sessão do orquestrador: a conversa mais recente do projeto no Claude Code,
    se foi tocada nos últimos `fresh` segundos. None quando não dá para saber (outra ferramenta, sem registro)."""
    tdir = os.environ.get("FORGE_TRANSCRIPTS") or os.path.join(os.path.expanduser("~"), ".claude", "projects",
                                                               re.sub(r"[^A-Za-z0-9]", "-", os.path.abspath(root)))
    try:
        files = [os.path.join(tdir, f) for f in os.listdir(tdir) if f.endswith(".jsonl")]
    except OSError:
        return None
    if not files:
        return None
    own = os.path.join(tdir, os.environ.get("CLAUDE_CODE_SESSION_ID", "") + ".jsonl")
    f = own if os.path.isfile(own) else max(files, key=os.path.getmtime)  # a conversa atual, quando o Claude Code diz qual é
    if __import__("time").time() - os.path.getmtime(f) > fresh:
        return None
    try:
        with open(f, "rb") as fh:
            fh.seek(max(0, os.path.getsize(f) - 400_000))
            lines = fh.read().decode("utf-8", "replace").splitlines()
    except OSError:
        return None
    for ln in reversed(lines):
        if '"usage"' not in ln or '"assistant"' not in ln:
            continue
        try:
            o = json.loads(ln)
        except ValueError:
            continue
        if o.get("type") != "assistant" or o.get("isSidechain"):
            continue
        u = (o.get("message") or {}).get("usage") or {}
        n = sum(int(u.get(k, 0) or 0) for k in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens"))
        if n:
            return n
    return None


def context_over(root, cfg):
    """(contexto, teto) quando a sessão do orquestrador passou de [run] orchestrator_max_context; None se não."""
    cap = run_cfg(cfg, "orchestrator_max_context", 160_000)
    if cap <= 0:
        return None
    n = session_context(root)
    return (n, cap) if n and n > cap else None


def session_cut(root, cfg, sprint, tids):
    """Depois de task feita: com N tasks feitas desde a última retomada, ou com o contexto da sessão acima do teto, grava a
    passagem e manda encerrar. None se segue."""
    track, _, _ = track_of(root, cfg, sprint, tids[0])
    if not track:
        return None
    if queue_load(root, sprint, track) and review_mode(cfg) != "trilha":
        return None
    if not next_tasks.plan(root, sprint)["executaveis"]:
        return None
    cap = run_cfg(cfg, "orchestrator_max_tasks", 8)
    rows = diary_rows(root, sprint)
    start = max((i for i, (_, e, d) in enumerate(rows) if e == "retomada" or (e == "nota" and d.startswith(CUT_MARK))), default=-1)
    done = {t for t, e, _ in rows[start + 1:] if e == "feito"}
    big = context_over(root, cfg)
    if big:
        why = f"contexto do orquestrador em {big[0] // 1000} mil, acima de [run] orchestrator_max_context = {big[1] // 1000} mil"
    elif cap > 0 and len(done) >= cap and runnable_in_track(root, sprint, track):
        why = f"{len(done)} tasks feitas desde a última retomada ([run] orchestrator_max_tasks = {cap})"
    else:
        return None
    with open(os.devnull, "w") as null:
        old, sys.stdout = sys.stdout, null
        try:
            log.cmd_passagem(SimpleNamespace(sprint=sprint, trilha=track), root, cfg)
        finally:
            sys.stdout = old
    event(root, cfg, sprint, tids[-1], "nota", f"{CUT_MARK}: {why}")
    signal(root, cfg, sprint, "retomar", f"fim do lote da sessão ({why})")
    return (f"fim do lote da sessão ({why}): passagem gravada; encerre e diga ao usuário em 3 linhas o que foi feito e que o "
            f"próximo passo é /forge-run {sprint} --retomar numa conversa nova (ou depois de /clear)")


PROV_MARK = "teto de provisórias"


def provisional_over(root, cfg, sprint):
    """(n, teto) quando as provisórias desde a última parada do teto passam de [run] provisional_max; None se não."""
    run = cfg.get("run", {}) if isinstance(cfg.get("run"), dict) else {}
    if run.get("provisional_decisions", True) is False:
        return None
    cap = run_cfg(cfg, "provisional_max", 0)  # 0 (padrão): sem teto; o forge decide e segue
    if cap <= 0:
        return None
    rows = diary_rows(root, sprint)
    start = max((i for i, (_, e, d) in enumerate(rows) if e == "parada" and d.startswith(PROV_MARK)), default=-1)
    n = sum(1 for _, e, d in rows[start + 1:] if e.startswith("decis") and log.fold(d).startswith("provisoria:"))
    return (n, cap) if n > cap else None


# ---------- fim da trilha ----------

def tests_at(cfg):
    """`[tests] at`: "sprint" (padrão: nenhum teste roda na task nem no fim das trilhas; todas as suítes uma vez, no fim da
    última trilha de código) ou "trilha" (antigo: suíte rápida a cada trilha)."""
    t = cfg.get("tests") if isinstance(cfg.get("tests"), dict) else {}
    return str(t.get("at", "sprint") or "sprint").strip().lower()


def track_end(root, cfg, sprint, track):
    """PRÓXIMO do fim de uma trilha de código, ou None se a trilha ainda tem o que rodar (ou é a docs)."""
    if not track or track == "docs":
        return None
    plan = next_tasks.plan(root, sprint)
    code = next_tasks.code_for(track)
    mine = lambda ids: [t for t in ids if f"-{code}-" in t]
    if mine(plan["executaveis"]) or mine(plan["aguardam_dependencia"]) or mine(plan.get("revisao_em_grupo", [])):
        return None
    waiting = mine(list(plan["esperando"]))
    lote = os.path.isfile(os.path.join(root, "sprints", sprint, "revisoes", f"{sprint}-{code}-lote.md"))
    pend_lote = any(e == "revisao" and "completa no lote" in d for t, e, d in diary_rows(root, sprint) if f"-{code}-" in t)
    run = cfg.get("run", {}) if isinstance(cfg.get("run"), dict) else {}
    steps = []
    if pend_lote and not lote:
        steps.append(f"revisão completa do lote (forge-review lote {sprint} {track}, modelo model_review_full) e as correções que ela criar")
    t = cfg.get("tests") if isinstance(cfg.get("tests"), dict) else {}
    at_sprint = tests_at(cfg) == "sprint"
    # padrão (at = "sprint"): só testes unitários (o comando `fast`); suíte com banco não existe mais
    db_repos = [] if at_sprint else [k for k, v in t.items() if isinstance(v, dict) and v.get("db")]
    per_track = str(t.get("db_at", "sprint") or "sprint").strip().lower() == "trilha"
    others = [x for x in plan["executaveis"] + plan["aguardam_dependencia"] + plan.get("revisao_em_grupo", [])
              if f"-{code}-" not in x and "-DC-" not in x]
    last = not others
    if last and review_mode(cfg) == "sprint" and not final_review_done(root, sprint):
        scopes = escopo.build(root, cfg, sprint)
        if scopes:
            return (f"fim das trilhas de código: {FINAL_REVIEW} da sprint, um subagente por repositório ("
                    + "; ".join(f"forge-review final {sprint} {s['repo']}, escopo em _bmad-output/forge/{sprint}/revisao/{s['repo']}.md, "
                                f"{len(s['obrigatorios'])} arquivo(s) a abrir" for s in scopes)
                    + f"; modelo [run] model_review_full = {models(cfg)['revisão completa'] or 'o mais forte disponível (opus)'}; prompt: "
                    f"task.py prompt --tipo final --sprint {sprint} --repo <repo>). Cada um grava result-final-<repo>.json e as tasks de correção; depois UMA chamada: "
                    f"task.py ingest --tipo final --sprint {sprint} --task <última task de código>")
        return (f"fim das trilhas de código: {FINAL_REVIEW} da sprint num subagente (forge-review final {sprint}; modelo "
                f"[run] model_review_full = {models(cfg)['revisão completa'] or 'o mais forte disponível (opus)'}; prompt: "
                f"task.py prompt --tipo final --sprint {sprint}). Ela grava sprints/" + sprint + "/revisoes/" + sprint + "-final.md e as tasks de correção; "
                f"registre com task.py ingest --tipo final --sprint " + sprint + " --task <última task de código>, que diz as correções a rodar ou os testes unitários")
    with_db = bool(db_repos) and (per_track or last) and (last or not at_sprint)
    subs = {k: v for k, v in t.items() if isinstance(v, dict)}
    mine_repos = [r.get("id") for r in cfg.get("repos", []) if track in r.get("tracks", [r.get("id")]) and r.get("id") in subs]
    if at_sprint:
        mine_repos = list(subs) if last else []  # testes uma vez: no fim da última trilha de código, todos os repositórios
    fast_with_db = bool(t.get("fast_with_db", False))
    loose = [r for r in escopo.changed(root, cfg, sprint) if not (subs.get(r) or {}).get("fast")] if subs and at_sprint and last else []
    fast_repos = [r for r in mine_repos if subs[r].get("fast") and (fast_with_db or r not in db_repos)]
    parts = []
    if not subs and (last or not at_sprint):
        parts.append("todas as suítes dos repositórios de código (comandos do CLAUDE.md)" if at_sprint else
                     "suíte rápida dos repositórios da trilha (comandos do CLAUDE.md)")
    elif fast_repos:
        parts.append("suíte rápida: " + ", ".join(f"suite.py --repo {r} fast" for r in fast_repos))
    if loose:
        parts.append("testes unitários pelo comando do CLAUDE.md (sem [tests.<id>] fast): " + ", ".join(loose))
    if with_db:
        parts.append("suíte com banco" + ("" if per_track else " da sprint, uma vez") + ": "
                     + ", ".join(f"suite.py --repo {r} db --final" for r in db_repos))
    suites = "; ".join(parts)
    again = [x for x in escopo.load_json(fim_state(root, cfg, sprint, track), {}).get("falharam", []) if isinstance(x, dict)]
    if again and at_sprint:  # a correção também muda repositório cuja suíte já tinha passado
        seen = {context_pack.repo_id(cfg, x.get("repo")) for x in again}
        again += [{"repo": k, "tipo": "fast"} for k in escopo.suite_gaps(root, cfg, sprint) if k not in seen]
    if again:
        parts = ["again"]
        suites = ("de novo SÓ o que falhou na rodada anterior (o resto já passou): "
                  + ", ".join(f"suite.py --repo {x.get('repo')} {x.get('tipo')}" + (" --final" if x.get("tipo") == "db" else "") for x in again))
    if not parts and not run.get("auto_push"):
        steps.append(("nada a rodar (os testes rodam uma vez, no fim da última trilha de código: [tests] at = \"sprint\")" if at_sprint else
                      "nada a rodar (os repositórios da trilha têm suíte com banco, que roda uma vez no fim da sprint e cobre a rápida; "
                      "[tests] fast_with_db = true roda a rápida também)") + f": task.py fim --sprint {sprint} --trilha {track} --vazio")
    else:
        steps.append(f"subagente de fim da trilha (prompt: task.py prompt --tipo fim --sprint {sprint} --trilha {track}; {suites or 'sem suíte'}"
                     + (", push e PR" if run.get("auto_push") else "") + f") e task.py fim --sprint {sprint} --trilha {track}")
    return (f"fim da trilha {track}" + (f" (bloqueadas: {', '.join(waiting)})" if waiting else "") + ": " + "; ".join(steps)
            + ". O task.py fim cria as correções que a suíte pedir, ou grava a passagem e manda encerrar"
            + ("" if with_db or not db_repos else "; a suíte com banco fica para o fim da última trilha de código ([tests] db_at = \"sprint\")"))


def fim_state(root, cfg, sprint, track):
    """Suítes que falharam no último fim. Com os testes no fim da sprint a rodada é uma só, qualquer que seja a trilha."""
    return os.path.join(root, "_bmad-output", "forge", sprint, f"fim-{'sprint' if tests_at(cfg) == 'sprint' else track}.json")


def fix_track(root, cfg, sprint, track, c):
    """Trilha do repositório da correção, se tem arquivo na sprint; senão, a que está fechando."""
    rid = context_pack.repo_id(cfg, c.get("repositorio"))
    own = next((r.get("tracks") or [rid] for r in cfg.get("repos", []) if rid and r.get("id") == rid), [])
    return track if track in own else next((t for t in own if os.path.isfile(track_file(root, sprint, t))), track)


def track_file(root, sprint, track):
    return os.path.join(root, "sprints", sprint, f"{track}.md")


def next_id(text, sprint, code):
    nums = [int(n) for n in re.findall(rf"(?m)^## {re.escape(sprint)}-{code}-(\d+)", text)]
    return f"{sprint}-{code}-{(max(nums) + 1 if nums else 1):02d}", (f"{sprint}-{code}-{max(nums):02d}" if nums else "")


def add_fix_task(root, sprint, track, c, origin):
    """Acrescenta uma task de correção (pendente) no fim do arquivo da trilha; devolve o ID."""
    p = track_file(root, sprint, track)
    text = context_pack.read(p)
    tid, last = next_id(text, sprint, next_tasks.code_for(track))
    rows = [("Repositório", c.get("repositorio", "")), ("Depende de", last or "nenhuma"), ("Revisão", "auto"),
            ("Teste focado", c.get("teste_focado", "")), ("Origem", c.get("origem") or origin), ("Status", "pendente")]
    done = as_list(c.get("done_when")) or ["a suíte completa volta a passar nos testes citados"]
    blk = (f"\n## {tid} — {c.get('titulo', 'Correção da suíte completa')} (correção da suíte completa)\n\n| Campo | Valor |\n|---|---|\n"
           + "".join(f"| {k} | {v} |\n" for k, v in rows if v)
           + f"\n**Objetivo.** {c.get('objetivo', '')}\n\n**DONE WHEN**\n" + "".join(f"- {x}\n" for x in done))
    with open(p, "w", encoding="utf-8") as f:
        f.write(text.rstrip("\n") + "\n" + blk)
    return tid


def cmd_fim(a, root, cfg):
    """Registra o resultado do subagente de fim da trilha (`result-fim-<trilha>.json`)."""
    path = a.arquivo or os.path.join(root, "_bmad-output", "forge", a.sprint, f"result-fim-{a.trilha}.json")
    if not a.vazio and not os.path.exists(path):
        sys.exit(f"resultado não encontrado: {path}. Se já foi registrado (lidos/), rode o subagente de fim da trilha de novo antes de chamar o fim")
    d = {} if a.vazio else load(path)
    if not a.vazio:
        archive(path)
    code = next_tasks.code_for(a.trilha)
    _, last = next_id(context_pack.read(track_file(root, a.sprint, a.trilha)), a.sprint, code)
    anchor = last or f"{a.sprint}-{code}-00"
    lines, failed, failed_suites = [], False, []
    for su in as_list(d.get("suites")):
        su = su if isinstance(su, dict) else {"resumo": str(su)}
        res = log.fold(str(su.get("resultado", "")))
        ok = res.startswith("ok") or res.startswith("instavel")
        failed |= not ok
        if not ok:
            failed_suites.append({"repo": su.get("repo", "?"), "tipo": su.get("tipo", "?")})
        escopo.record_suite(root, cfg, a.sprint, su.get("repo", ""), su.get("tipo", ""), ok, f"{su.get('resultado', '?')} {su.get('resumo', '')}".strip())
        txt = f"suíte {su.get('tipo', '?')} de {su.get('repo', '?')} no fim da trilha {a.trilha}: {su.get('resultado', '?')} — {su.get('resumo', '')}".rstrip(" —")
        event(root, cfg, a.sprint, anchor, "teste", txt)
        lines.append("  " + txt)
    for x in as_list(d.get("instaveis")):
        x = x if isinstance(x, dict) else {"teste": str(x)}
        item = f"teste instável: {x.get('teste', '?')} — {x.get('sintoma', 'falha na suíte e passa isolado')}"
        event(root, cfg, a.sprint, anchor, "nota", item)
        subprocess.run([sys.executable, os.path.join(root, ".claude", "skills", "forge-sprint", "scripts", "backlog.py"), "add",
                        "--project-root", root, "--origem", f"{a.sprint} · fim da trilha {a.trilha}", "--item", item]
                       + (["--repo", str(x["repo"])] if x.get("repo") else []), capture_output=True, text=True)
        lines.append(f"  {item} (backlog, sem correção)")
    for x in as_list(d.get("ambiente")):
        event(root, cfg, a.sprint, anchor, "nota", f"ambiente de teste: {x}")
    if d.get("push"):
        event(root, cfg, a.sprint, anchor, "nota", f"push: {d['push']}")
        lines.append(f"  push: {d['push']}")
    origin = f"suíte completa do fim da trilha {a.trilha} ({__import__('time').strftime('%d/%m/%Y')})"
    fixes = [c if isinstance(c, dict) else {"titulo": str(c)} for c in as_list(d.get("correcoes"))]
    new = [add_fix_task(root, a.sprint, fix_track(root, cfg, a.sprint, a.trilha, c), c, origin) for c in fixes]
    for tid in new:
        event(root, cfg, a.sprint, tid, "nota", f"task de correção criada pela suíte do fim da trilha {a.trilha}")
    user = as_list(d.get("pendente_usuario"))
    if not a.vazio and tests_at(cfg) == "sprint":  # suíte que o subagente não citou não passa em silêncio
        known = escopo.load_json(escopo.suites_path(root, a.sprint), {})
        user += [f"a suíte de {rid} não rodou" for rid in escopo.changed(root, cfg, a.sprint) if rid not in known]
    for x in user:
        event(root, cfg, a.sprint, anchor, "nota", f"precisa do usuário: {x}")
    state = fim_state(root, cfg, a.sprint, a.trilha)
    if new and failed_suites:
        with open(state, "w", encoding="utf-8") as fh:
            json.dump({"falharam": failed_suites}, fh, ensure_ascii=False)
    elif not failed and os.path.exists(state):
        os.remove(state)
    if new:
        lines.append("  correções criadas: " + ", ".join(new))
        nxt = (f"rode as correções {', '.join(new)} pelo ciclo normal (com batch_fixes, num lote: task.py start "
               + " ".join(f"--task {t}" for t in new) + "); o fim da trilha volta quando acabarem")
    elif failed and not user:
        nxt = "suíte falhou sem task de correção no resultado: confira com o subagente (cada falha vira correção ou pendência do usuário)"
    elif user:
        lines += [f"  precisa do usuário: {x}" for x in user]
        signal(root, cfg, a.sprint, "parar", f"trilha {a.trilha} precisa de você: " + "; ".join(map(str, user))[:200])
        nxt = (f"parada da trilha {a.trilha}: grave a passagem (log.py passagem --sprint {a.sprint} --trilha {a.trilha}), apresente ao usuário "
               "o que só ele pode rodar e encerre; a trilha fecha na retomada")
    else:
        run = cfg.get("run", {}) if isinstance(cfg.get("run"), dict) else {}
        with open(os.devnull, "w") as null:
            old, sys.stdout = sys.stdout, null
            try:
                log.cmd_passagem(SimpleNamespace(sprint=a.sprint, trilha=a.trilha), root, cfg)
            finally:
                sys.stdout = old
        if str(run.get("slice", "trilha")) != "sprint":
            signal(root, cfg, a.sprint, "retomar", f"trilha {a.trilha} fechada")
        nxt = (f"trilha {a.trilha} fechada, passagem gravada: ENCERRE a sessão e diga ao usuário em 3 linhas o que a trilha entregou e que "
               f"o próximo passo é /forge-run {a.sprint} --retomar numa conversa nova (ou depois de /clear)"
               if str(run.get("slice", "trilha")) != "sprint" else f"trilha {a.trilha} fechada, passagem gravada: siga para a próxima trilha")
    print("\n".join(lines + [f"PRÓXIMO: {nxt}"]))
    return 0


SUITE_NOISE = re.compile(r"(?i)\bsu[ií]tes?\s+(complet|com banco|inteir)|suite\.py\s+db\b|\bsuite complet")


def registro(root, kind, sprint, tid, x):
    """Grava uma decisão em docs/ pelo registros.py; devolve o ID (DS-/PC-/PP-nnn) ou ""."""
    script = os.path.join(root, ".claude", "skills", "forge-discovery", "scripts", "registros.py")
    if not os.path.isfile(script):
        script = os.path.join(HERE, "..", "..", "forge-discovery", "scripts", "registros.py")
    args = [sys.executable, script, "--project-root", root, "add", "--tipo", kind, "--force",
            "--funcionalidade", str(x.get("funcionalidade") or "?"), "--decisao", str(x.get("decisao") or x.get("opcao") or "?"),
            "--sprint", sprint, "--origem", tid]
    for k in ("porque", "fonte", "reverter"):
        if x.get(k):
            args += [f"--{k}", str(x[k])]
    r = subprocess.run(args, capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else ""


DENIED = "comando negado que impediu a task"


def ingest_impl(root, cfg, sprint, tid, d, fix=False):
    lines, nxt = [], "subagente de revisão"
    event(root, cfg, sprint, tid, "contexto", "subagente" + (" (correção na task)" if fix else ""))
    for c in as_list(d.get("commits")):
        event(root, cfg, sprint, tid, "commit", ("correção na task: " if fix else "") + str(c))
    if d.get("testes"):
        event(root, cfg, sprint, tid, "teste", str(d["testes"]))
    if d.get("precommit"):
        event(root, cfg, sprint, tid, "precommit", str(d["precommit"]))
    for x in as_list(d.get("desvios")):
        event(root, cfg, sprint, tid, "desvio", str(x))
    for p in as_list(d.get("provisorias")):
        p = p if isinstance(p, dict) else {"opcao": str(p)}
        chosen = p.get("opcao") or p.get("decisao") or p.get("adotado") or p.get("adotada") or p.get("escolha") or ""
        event(root, cfg, sprint, tid, "decisão", f"provisória: {p.get('lacuna', '')} — adotado: {chosen}; alternativa: {p.get('alternativa', '')}")
    for kind, key in (("sensivel", "sensiveis"), ("cliente", "cliente"), ("pre-producao", "pre_producao")):
        for x in as_list(d.get(key)):
            x = x if isinstance(x, dict) else {"decisao": str(x)}
            rid = registro(root, kind, sprint, tid, x)
            event(root, cfg, sprint, tid, "decisão", f"{kind}: {rid or '?'} — {x.get('decisao', '')}"[:300])
            lines.append(f"  registro {kind}: {rid or 'falhou'} — {str(x.get('decisao', ''))[:80]}")
    unproven = [x for x in as_list(d.get("nao_provado")) if not SUITE_NOISE.search(str(x))]
    for x in unproven:
        event(root, cfg, sprint, tid, "nota", f"DONE WHEN não provado: {x}")
    d["nao_provado"] = unproven
    for f in as_list(d.get("ferramentas_faltando")):
        event(root, cfg, sprint, tid, "nota", f"ferramenta de qualidade faltando: {f}")
    lines.append(f"{tid}: {len(as_list(d.get('commits')))} commit(s); testes: {d.get('testes') or '?'}"
                 + (f"; {len(as_list(d.get('provisorias')))} provisória(s)" if d.get("provisorias") else "")
                 + (f"; {len(as_list(d.get('desvios')))} desvio(s)" if d.get("desvios") else "")
                 + (f"; NÃO PROVADO: {'; '.join(map(str, as_list(d.get('nao_provado'))))}" if d.get("nao_provado") else ""))
    over = provisional_over(root, cfg, sprint) if d.get("provisorias") else None
    if over:
        n, cap = over
        event(root, cfg, sprint, tid, "parada", f"{PROV_MARK}: {n} provisórias desde a última revisão, acima de [run] provisional_max = {cap}",
              motivo="teto de provisórias")
        lines.append(f"  {n} provisórias na sprint (teto {cap})")
        signal(root, cfg, sprint, "parar", f"{PROV_MARK}: {n} provisórias (teto {cap}) para confirmar ou reverter")
        return lines, (f"parada GERAL ({PROV_MARK}: {n}, acima de [run] provisional_max = {cap}): a task fica em andamento com o commit feito; "
                       "grave a passagem, apresente ao usuário todas as provisórias pendentes de `## Decisões provisórias` de uma vez "
                       "(confirmar ou reverter) e encerre; na retomada, a task vai direto à revisão")
    for x in as_list(d.get("negado_contornado")):
        event(root, cfg, sprint, tid, "nota", f"comando negado, resolvido por outro caminho: {x}")
    if d.get("negado") and as_list(d.get("commits")) and not d.get("parcial"):
        event(root, cfg, sprint, tid, "nota", f"comando negado sem efeito na entrega: {d['negado']}")
        lines.append(f"  comando negado sem efeito na entrega (nota no diário): {d['negado']}")
        d["negado"] = ""
    if d.get("parcial") and not d.get("negado") and not as_list(d.get("duvidas")):
        n, cap = handoff(root, cfg, sprint, tid, d)
        event(root, cfg, sprint, tid, "nota", f"subagente parcial (passagem {n}): falta {d.get('restante') or '?'}")
        lines.append(f"  parcial (passagem {n} de no máximo {cap}): falta {d.get('restante') or '?'}")
        if n > cap:
            return lines, f"parada da task: {n} passagens, acima de [run] subagent_max_continuations = {cap}; a task é grande demais (dividir ou replanejar)"
        return lines, f"subagente de continuação ({write_prompt(root, cfg, sprint, 'continuacao', 'continuacao-' + tid, {'ID': tid})}); o pacote já leva a passagem"
    if d.get("negado"):
        lines.append(f"  comando negado: {d['negado']}")
        before = sum(1 for t, e, x in diary_rows(root, sprint) if t == tid and e == "nota" and x.startswith(DENIED))
        event(root, cfg, sprint, tid, "nota", f"{DENIED}: {d['negado']}", status="pendente")
        if as_list(d.get("commits")) or d.get("restante"):
            handoff(root, cfg, sprint, tid, d)
        if before:
            event(root, cfg, sprint, tid, "parada", f"negada duas vezes: {d['negado']}", status="bloqueado", motivo="comando negado")
            signal(root, cfg, sprint, "parar", f"comando negado duas vezes na {tid}: {d['negado']}")
            nxt = "parada GERAL: o mesmo trabalho foi negado duas vezes; grave a passagem, diga ao usuário qual permissão falta e encerre"
        else:
            nxt = "comando negado (references/paradas.md): primeira vez, a task voltou a pendente; siga com as independentes e tente de novo uma vez, por outro caminho"
    elif as_list(d.get("duvidas")):
        lines += [f"  dúvida: {q}" for q in as_list(d["duvidas"])]
        nxt = "parada da task com a dúvida (references/paradas.md)"
    elif not as_list(d.get("commits")):
        nxt = "sem commit: confira com o subagente antes de revisar"
    elif fix:
        event(root, cfg, sprint, tid, "feito", "correção na task aplicada", status="feito")
        nxt = "task feita; próxima pelo next_tasks.py"
    return lines, nxt


def ingest_review(root, cfg, sprint, tids, d):
    v = str(d.get("veredito", "")).upper().strip()
    if v not in ("OK", "AJUSTES", "GRAVE"):
        sys.exit(f"veredito inválido no resultado: {d.get('veredito')!r} (use OK, AJUSTES ou GRAVE)")
    achados = [x if isinstance(x, dict) else {"texto": str(x)} for x in as_list(d.get("achados"))]
    inline = [x for x in achados if "na task" in log.fold(str(x.get("destino", "")))]
    track, _, _ = track_of(root, cfg, sprint, tids[0])
    q = queue_load(root, sprint, track) if track else []
    group = bool(q) and set(tids) <= {x["task"] for x in q}
    det = f"{v} · {d.get('nivel', '?')}" + (" · completa no lote" if d.get("completa_no_lote") else "") + f" · {len(achados)} achado(s) MÉDIA/GRAVE"
    if len(tids) > 1 or group:
        det += (" · revisão do grupo " if group else " · revisão do lote de correções ") + ", ".join(tids)
    lic = str(d.get("licao", "") or "").strip()
    lines = [f"{', '.join(tids)}: {det}"] + [f"  - {x.get('severidade', '')} [{x.get('destino', '')}]"
                                             + (f" {x['task']}:" if x.get("task") else "") + f" {x.get('texto', '')}" for x in achados[:8]]
    for tid in tids:
        event(root, cfg, sprint, tid, "revisão", det)
    if group:
        queue_save(root, sprint, track, [x for x in q if x["task"] not in tids])
    if lic and log.fold(lic) not in ("nenhuma", "-", "n/a"):
        with open(os.devnull, "w") as null:
            old, sys.stdout = sys.stdout, null
            try:
                log.cmd_licao(SimpleNamespace(sprint=sprint, task=tids[0], texto=lic), root, cfg)
            finally:
                sys.stdout = old
        lines.append(f"  lição gravada: {lic}")

    def targets(key, items):
        """Tasks citadas (campo `task` dos achados ou lista `key`); sem citação, todas."""
        named = [t for t in as_list(d.get(key)) if t in tids] + [x["task"] for x in items if x.get("task") in tids]
        return list(dict.fromkeys(named)) or list(tids)

    if v == "GRAVE":
        tipo = str(d.get("grave_tipo", "") or "?").strip()
        q_ = str(d.get("pergunta", "") or "ver relatório").strip()
        hit = targets("grave_tasks", [x for x in achados if "GRAVE" in str(x.get("severidade", "")).upper()])
        for tid in hit:
            event(root, cfg, sprint, tid, "parada", f"GRAVE ({tipo}): {q_}", status="bloqueado", motivo=q_[:200])
        for tid in tids:
            if tid not in hit:
                event(root, cfg, sprint, tid, "feito", "revisão do grupo: GRAVE em outra task", status="feito")
        lines.append(f"  pergunta: {q_}" + (f" (bloqueia {', '.join(hit)})" if len(tids) > 1 else ""))
        if re.sub(r"\W", "", tipo).lower().startswith("d"):
            signal(root, cfg, sprint, "parar", f"GRAVE (d) em {', '.join(hit)}: {q_[:120]}")
            return lines, "parada GERAL: encerre e pergunte"
        return lines, "parada da task: siga com as independentes (next_tasks.py)"
    if v == "AJUSTES" and inline:
        fix = targets("", inline)
        for tid in tids:
            if tid not in fix:
                event(root, cfg, sprint, tid, "feito", "revisão " + v + " sem achado na task", status="feito")
        if len(fix) == 1:
            return lines, f"subagente de correção na task {fix[0]} com os achados `na task` acima; depois task.py ingest --tipo correcao --task {fix[0]}"
        return lines, ("subagente de correção na task com os achados `na task` acima (um commit fix(<ID>) por task); depois task.py ingest "
                       "--tipo correcao " + " ".join(f"--task {t}" for t in fix) + " [--arquivo <resultado único>]")
    for tid in tids:
        event(root, cfg, sprint, tid, "feito", "revisão " + v, status="feito")
    return lines, "task feita; próxima pelo next_tasks.py"


def result_path(a, root, tid):
    p = os.path.join(root, "_bmad-output", "forge", a.sprint, f"result-{tid}-{a.tipo}.json")
    if a.arquivo and (len(a.task) == 1 or not os.path.exists(p)):
        return a.arquivo
    return p


def after_done(root, cfg, sprint, tids, nxt):
    """Task feita: grupo de revisão pendente sem mais nada na trilha, ou corte de sessão do orquestrador."""
    if nxt.startswith("parada da task"):
        plan = next_tasks.plan(root, sprint)
        if not plan["executaveis"] and not plan.get("revisao_em_grupo"):
            signal(root, cfg, sprint, "parar", "nada mais roda sem decisão: " + ", ".join(plan["bloqueadas"][:6]) + " bloqueada(s)")
            return nxt + "; nada mais roda sem decisão: grave a passagem e apresente todas as paradas juntas"
        return nxt
    if not nxt.startswith("task feita"):
        return nxt
    track, _, _ = track_of(root, cfg, sprint, tids[0])
    q = queue_load(root, sprint, track) if track else []
    if q:
        ids = [x["task"] for x in q]
        if not runnable_in_track(root, sprint, track, exclude=ids):
            return group_next(sprint, track, ids)
        return session_cut(root, cfg, sprint, tids) or nxt if review_mode(cfg) == "trilha" else nxt
    return session_cut(root, cfg, sprint, tids) or track_end(root, cfg, sprint, track) or nxt


def join_final(root, cfg, sprint, anchor, scopes):
    """Junta o resultado de cada repositório e escreve `revisoes/<sprint>-final.md`. Devolve (resultado, "") ou ({}, PRÓXIMO) se a
    revisão de algum ainda não serve."""
    base = escopo.out_dir(root, sprint)
    out = {"achados": [], "correcoes": [], "licoes": []}
    todo, worst, rows = [], "OK", []
    for s in scopes:
        rid, p = s["repo"], os.path.join(base, f"result-final-{s['repo']}.json")
        if not os.path.exists(p):
            todo.append(f"rode a revisão final de {rid} (falta {os.path.basename(p)})")
            continue
        d = load(p)
        v = str(d.get("veredito", "")).upper().strip()
        if v not in ("OK", "AJUSTES", "GRAVE"):
            sys.exit(f"veredito inválido em {p}: {d.get('veredito')!r} (use OK, AJUSTES ou GRAVE)")
        seen = {re.sub(r":\d[\d-]*$", "", str(x).strip("` ")).removeprefix(s["pasta"] + "/").removeprefix("./") for x in as_list(d.get("conferidos"))}
        proof = leitura.opened(root, sprint, rid, s["pasta"], s["obrigatorios"])  # None: sem registro da conversa, vale o declarado
        claimed = [f for f in s["obrigatorios"] if f in seen and proof is not None and f not in proof]
        missing = [f for f in s["obrigatorios"] if f not in seen or f in claimed]
        if missing and not s.get("devolvida"):
            s["devolvida"] = True
            escopo.save_json(os.path.join(base, "revisao", f"{rid}.json"), s)
            escopo.write_md(os.path.join(base, "revisao"), s, missing)
            todo.append(f"a revisão de {rid} não abriu {len(missing)} de {len(s['obrigatorios'])} arquivo(s) obrigatórios"
                        + (f" ({len(claimed)} declarado(s) em conferidos, mas o registro da conversa não mostra a leitura)" if claimed else "") + ": devolva ao mesmo subagente "
                        f"(a lista está no começo de _bmad-output/forge/{sprint}/revisao/{rid}.md) e ele completa o result-final-{rid}.json")
            continue
        fixed = cerebro.entries(d, s["pasta"])
        if fixed and cerebro.enabled(cfg):  # anotação que a revisão achou errada
            cerebro.store(root, rid, s["pasta"], {f: x for f, x in fixed.items() if x.get("serve")}, f"{sprint}-final")
        rows.append((s, v, missing, "registro da conversa" if proof is not None else "só declarado"))
        worst = max(worst, v, key=["OK", "AJUSTES", "GRAVE"].index)
        out["achados"] += [dict(x, repo=rid) if isinstance(x, dict) else {"texto": str(x), "repo": rid} for x in as_list(d.get("achados"))]
        out["correcoes"] += [str(x) for x in as_list(d.get("correcoes")) if str(x) not in out["correcoes"]]
        if str(d.get("licao") or "").strip() and log.fold(str(d["licao"])) not in ("nenhuma", "-", "n/a"):
            out["licoes"].append(str(d["licao"]).strip())
    if todo:
        return {}, "; ".join(todo) + f". Depois, task.py ingest --tipo final --sprint {sprint} --task {anchor}"
    cell = lambda x: " ".join(str(x or "—").split()).replace("|", "/")
    sev = lambda x: {"MEDIA": "MÉDIA"}.get(log.fold(str(x.get("severidade", ""))).upper(), log.fold(str(x.get("severidade", ""))).upper() or "?")
    L = [f"# Revisão final da {sprint}", "", f"> **Nível:** final · **Veredito:** **{worst}** · **Data:** {__import__('time').strftime('%d/%m/%Y')}",
         "> Gerado pelo `task.py ingest --tipo final` a partir do resultado de cada repositório.", "", "## Cobertura",
         "| Repositório | Veredito | Diff | Arquivos de código | Obrigatórios abertos | Conferido por | Tasks com revisão completa |", "|---|---|---|---|---|---|---|"]
    L += [f"| {s['repo']} | {v} | `{s['base'][:10]}..{s['head'][:10]}` | {s['arquivos']} | {len(s['obrigatorios']) - len(m)} de {len(s['obrigatorios'])} "
          f"| {how} | {', '.join(s['completas']) or '—'} |" for s, v, m, how in rows]
    for s, _, m, _ in rows:
        if m:
            L += ["", f"**Não conferidos em {s['repo']}:** " + ", ".join(f"`{f}`" for f in m)]
            event(root, cfg, sprint, anchor, "nota", f"revisão final de {s['repo']}: {len(m)} arquivo(s) obrigatório(s) não conferido(s)")
    L += ["", "## Achados", "| # | Severidade | Onde | Problema | Destino |", "|---|---|---|---|---|"]
    L += [f"| {i} | {sev(x)} | {x['repo']}: {cell(x.get('onde') or 'veja o problema')} | {cell(x.get('texto'))} | {cell(x.get('task') or x.get('destino') or 'backlog')} |"
          for i, x in enumerate(out["achados"], 1)] or ["", "Nenhum."]
    L += ["", "## Lição para as próximas tasks"] + ([f"- {x}" for x in out["licoes"]] or ["nenhuma"])
    p = os.path.join(root, "sprints", sprint, "revisoes", f"{sprint}-final.md")
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8") as f:
        f.write("\n".join(L) + "\n")
    for x in out["licoes"]:
        with open(os.devnull, "w") as null:
            old, sys.stdout = sys.stdout, null
            try:
                log.cmd_licao(SimpleNamespace(sprint=sprint, task=anchor, texto=x), root, cfg)
            finally:
                sys.stdout = old
    out["veredito"] = worst
    return out, ""


def ingest_final(a, root, cfg):
    """Resultado da revisão final da sprint (`result-final-revisao.json`): {"veredito", "achados": [...], "correcoes": ["Snn-XX-nn"]}.
    Grava no diário e devolve o PRÓXIMO: as correções que ela criou, ou o fim da última trilha de código (testes unitários)."""
    anchor = a.task[0]
    scopes = [] if a.arquivo else escopo.build(root, cfg, a.sprint)
    if scopes:
        d, back = join_final(root, cfg, a.sprint, anchor, scopes)
        if back:
            print("PRÓXIMO: " + back)
            return 0
    else:
        d = load(a.arquivo or os.path.join(root, "_bmad-output", "forge", a.sprint, "result-final-revisao.json"))
    fixes = [str(x) for x in as_list(d.get("correcoes"))]
    event(root, cfg, a.sprint, anchor, "revisão", f"{FINAL_REVIEW}: {d.get('veredito', '?')} · {len(as_list(d.get('achados')))} achado(s) · "
          f"{len(fixes)} correção(ões)" + (f": {', '.join(fixes)}" if fixes else ""))
    lines = [f"{FINAL_REVIEW} da {a.sprint}: {d.get('veredito', '?')}; correções: {', '.join(fixes) or 'nenhuma'}"]
    runnable = next_tasks.plan(root, a.sprint)["executaveis"]
    pend = [x for x in runnable if "-DC-" not in x or x in fixes]
    if pend:
        nxt = ("rode as correções num lote só (task.py start " + " ".join(f"--task {x}" for x in pend[:12])
               + "; prompt de lote de correções); elas ficam feitas sem nova revisão")
    else:
        track, _, _ = track_of(root, cfg, a.sprint, anchor)
        nxt = track_end(root, cfg, a.sprint, track) or "task feita; próxima pelo next_tasks.py"
    print("\n".join(lines + [f"PRÓXIMO: {nxt}"]))
    return 0


def brain(a, root, cfg, tids):
    """Grava as anotações do cérebro; se alguma task deixou arquivo mudado sem anotação, não registra nada e devolve o PRÓXIMO."""
    todo, good = [], []
    for tid in tids:
        d = load(result_path(a, root, tid))
        rid, rdir, bad, given = cerebro.check_task(root, cfg, a.sprint, tid, d)
        if bad:
            todo.append(f"{tid} (result-{tid}-{a.tipo}.json):\n{cerebro.ask(bad)}")
        elif given and rid:
            good.append((rid, rdir, given, tid))
    if todo:
        return ["cérebro do projeto desatualizado: nada foi registrado."] + todo + [
            "PRÓXIMO: devolva ao mesmo subagente (ou a um novo, com task.py prompt --tipo cerebro --sprint <Snn> --task <ID> --extra \"<o que faltou>\"): ele completa o campo "
            "`cerebro` do resultado, sem mudar código; depois, o mesmo task.py ingest"]
    for rid, rdir, given, tid in good:
        cerebro.store(root, rid, rdir, given, tid)
    return []


def cmd_ingest(a, root, cfg):
    if a.tipo == "final":
        return ingest_final(a, root, cfg)
    tids = a.task
    if a.tipo == "revisao":
        path = a.arquivo or os.path.join(root, "_bmad-output", "forge", a.sprint, f"result-{tids[0]}-revisao.json")
        lines, nxt = ingest_review(root, cfg, a.sprint, tids, load(path))
    else:
        back = brain(a, root, cfg, tids)
        if back:
            print("\n".join(back))
            return 0
        lines, nxt = [], ""
        for tid in tids:
            ls, n = ingest_impl(root, cfg, a.sprint, tid, load(result_path(a, root, tid)), fix=a.tipo == "correcao")
            lines += ls
            if not nxt or "parada" in n or "negado" in n:
                nxt = n
        if a.tipo == "impl" and "revisão" in nxt and review_mode(cfg) == "sprint":
            for tid in tids:  # modo sprint: correções da revisão final não passam por nova revisão
                event(root, cfg, a.sprint, tid, "feito", "implementada; revisão final no fim da sprint", status="feito")
            lines.append("  feita(s); revisão final no fim da sprint")
            nxt = "task feita; próxima pelo next_tasks.py"
        elif a.tipo == "impl" and len(tids) > 1 and "revisão" in nxt:
            nxt = "subagente de revisão do lote de correções (forge-review correcoes) e task.py ingest --tipo revisao com todas as --task"
        elif a.tipo == "impl" and nxt == "subagente de revisão":
            if review_mode(cfg) == "trilha":
                nxt = track_review(root, cfg, a.sprint, tids[0], lines) or nxt
            else:
                nxt = group_review(root, cfg, a.sprint, tids[0], lines) or nxt
    nxt = after_done(root, cfg, a.sprint, tids, nxt)
    print("\n".join(lines + [f"PRÓXIMO: {nxt}"]))
    return 0


KEEP_STATE = {"execucao.md", "passagem.md", "fechamento.json"}


def clean_closed(root, current):
    """Apaga o trabalho temporário das sprints já fechadas (pacotes, prompts, resultados, logs), menos a atual. Ficam o diário, a
    passagem e o fechamento, que vão para o git. Em tmp/, apaga o que cita uma sprint fechada e os logs de teste de antes do início
    da sprint atual. Devolve (arquivos apagados, bytes liberados)."""
    base = os.path.join(root, "_bmad-output", "forge")
    closed = []
    for d in glob.glob(os.path.join(base, "S[0-9]*")):
        sid = os.path.basename(d)
        st = re.search(r"\*\*Status:\*\*\s*([^\n]*)", context_pack.read(os.path.join(root, "sprints", sid, "README.md")))
        if os.path.isdir(d) and sid != current and st and st.group(1).strip().lower().startswith("fechada"):
            closed.append(sid)
    n = size = 0

    def drop(path):
        nonlocal n, size
        try:
            size += os.path.getsize(path) if os.path.isfile(path) else sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(path) for f in fs)
            shutil.rmtree(path) if os.path.isdir(path) else os.remove(path)
            n += 1
        except OSError:
            pass
    for sid in closed:
        for f in os.listdir(os.path.join(base, sid)):
            if f not in KEEP_STATE:
                drop(os.path.join(base, sid, f))
    tmp = os.path.join(base, "tmp")
    rx = re.compile(r"(?i)^(" + "|".join(re.escape(s) for s in closed) + r")\b") if closed else None
    starts = [w for w, _ in usage.task_starts(root, current)] if current else []
    since = min(starts).timestamp() if starts else None
    for dp, _, fs in os.walk(tmp):
        for f in fs:
            p = os.path.join(dp, f)
            if (rx and rx.match(f)) or (since and os.path.basename(dp) == "tests" and os.path.getmtime(p) < since):
                drop(p)
    return n, size


def cmd_fechar(a, root, cfg):
    """Marca a sprint `fechada` quando ela cumpriu o que prometeu; senão diz o que falta e sai com 1."""
    readme = os.path.join(root, "sprints", a.sprint, "README.md")
    text = context_pack.read(readme)
    if not text:
        sys.exit(f"sprints/{a.sprint}/README.md não existe")
    ts = next_tasks.parse(os.path.join(root, "sprints", a.sprint))
    anchor = ts[-1]["id"] if ts else a.sprint
    child = bool(os.environ.get("FORGE_LOOP_CHILD"))
    path = os.path.join(escopo.out_dir(root, a.sprint), "aceites.json")
    ok_by_user = escopo.load_json(path, {})
    for x in a.aceitar:
        rid, _, why = x.partition("=")
        if child:
            sys.exit("o aceite é do usuário: a conversa do loop não pode dar")
        if not context_pack.repo_id(cfg, rid) or not why.strip():
            sys.exit('use --aceitar "<id do repositório>=<texto do usuário>"')
        ok_by_user[context_pack.repo_id(cfg, rid)] = why.strip()
        event(root, cfg, a.sprint, anchor, "decisão", f"fechar com a suíte de {rid.strip()} sem verde: {why.strip()}")
        escopo.save_json(path, ok_by_user)
    bad = [f"{t['id']} está {t['status']}" for t in ts if t["status"] not in next_tasks.DONE]
    if review_mode(cfg) == "sprint" and escopo.changed(root, cfg, a.sprint) and not final_review_done(root, a.sprint):
        bad.append("a revisão final não foi feita")
    gaps = escopo.suite_gaps(root, cfg, a.sprint)
    bad += [f"{rid}: {why}" for rid, why in gaps.items() if rid not in ok_by_user]
    if bad:
        print(f"a {a.sprint} não pode fechar:\n" + "\n".join("  - " + x for x in bad))
        signal(root, cfg, a.sprint, "parar", f"a {a.sprint} não pode fechar: " + "; ".join(bad))
        print("PRÓXIMO: rode a suíte que falta (subagente de fim da trilha e task.py fim) ou, se o usuário aceitar fechar assim, "
              f'task.py fechar --sprint {a.sprint} --aceitar "<repo>=<texto dele>"')
        return 1
    gaps_brain = cerebro.sprint_gaps(root, cfg, a.sprint)
    if gaps_brain:
        print("cérebro do projeto desatualizado: arquivos mudados na sprint sem anotação atual\n"
              + "\n".join(f"{rid}:\n" + cerebro.ask({f: "sem anotação atual" for f in fs}) for rid, fs in gaps_brain.items())
              + f"\nPRÓXIMO: um subagente por repositório ({', '.join(gaps_brain)}) com task.py prompt --tipo cerebro --sprint {a.sprint} --repo <repo> --extra \"<arquivos>\" e task.py fechar de novo")
        return 1
    notes = roteiro.write_list(root, a.sprint)
    if notes and not context_pack.read(roteiro.guide_path(root, a.sprint)).strip():
        print(f"falta o roteiro de teste: {len(notes)} item(ns) sem prova em sprints/{a.sprint}/nao-provado.md\nPRÓXIMO: escreva "
              f"sprints/{a.sprint}/roteiro-de-teste.md (references/retomada-e-fechamento.md › Roteiro de teste) e rode task.py fechar de novo")
        return 1
    today = __import__("time").strftime("%d/%m/%Y")
    suites = escopo.load_json(escopo.suites_path(root, a.sprint), {})
    sec = ["## Testes da sprint", "| Repositório | Suíte | Resultado |", "|---|---|---|"]
    sec += [f"| {rid} | {k} | {str(s.get('resumo', '')).replace('|', '/')} |" for rid, v in suites.items() for k, s in v.items()]
    sec += [f"| {rid} | — | **sem verde** ({why}); aceito pelo usuário: {ok_by_user[rid]} |" for rid, why in gaps.items()]
    if notes:
        sec += ["", f"Sem prova automática: {len(notes)} item(ns) ([lista](nao-provado.md)). O que conferir à mão: [roteiro de teste](roteiro-de-teste.md)."]
    old = log.section_bounds(text, r"^## Testes da sprint\s*$")
    text = text[:old[0]] + text[old[2]:] if old else text
    text = re.sub(r"(\*\*Status:\*\*\s*)[^·|\n]*?(?=\s*(?:·|\||\n|$))", lambda m: f"{m.group(1)}fechada ({today})", text, count=1)
    with open(readme, "w", encoding="utf-8") as f:
        f.write(text.rstrip("\n") + "\n\n" + "\n".join(sec) + "\n")
    idx = os.path.join(root, "sprints", "README.md")
    it = context_pack.read(idx)
    if it:
        new = "\n".join(re.sub(r"(?i)(?<=\| )(em execução|aprovada)(?=[ (|])", "fechada", l) if l.startswith("|") and re.search(rf"\b{a.sprint}\b", l) else l
                        for l in it.split("\n"))
        if new != it:
            with open(idx, "w", encoding="utf-8") as f:
                f.write(new)
    escopo.save_json(os.path.join(escopo.out_dir(root, a.sprint), "fechamento.json"), {"quando": today, "aceites": ok_by_user})
    gone, freed = clean_closed(root, a.sprint)
    if gone:
        print(f"temporário das sprints já fechadas apagado: {gone} item(ns), {freed / 1_048_576:.1f} MB (ficam diário, passagem e fechamento)")
    print(f"{a.sprint} fechada: {len(ts)} task(s), suítes " + (", ".join(suites) or "nenhuma") + (f"; {len(notes)} item(ns) sem prova automática" if notes else "")
          + "\nPRÓXIMO: métricas, uso e push/PR da trilha docs (references/retomada-e-fechamento.md)")
    return 0


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("start")
    s.add_argument("--forcar", action="store_true", help="começa mesmo com a conversa acima de [run] orchestrator_max_context")
    i = sub.add_parser("ingest")
    i.add_argument("--tipo", required=True, choices=["impl", "revisao", "correcao", "final"])
    i.add_argument("--arquivo")
    for p in (s, i):
        p.add_argument("--sprint", required=True)
        p.add_argument("--task", required=True, action="append")
        p.add_argument("--project-root", default=".")
    f = sub.add_parser("fim")
    f.add_argument("--sprint", required=True)
    f.add_argument("--trilha", required=True)
    f.add_argument("--arquivo")
    f.add_argument("--vazio", action="store_true", help="fim de trilha sem suíte a rodar: grava a passagem e manda encerrar")
    f.add_argument("--project-root", default=".")
    pr = sub.add_parser("prompt", help="grava o prompt pronto de um subagente e diz o que passar ao Agent")
    pr.add_argument("--tipo", required=True, choices=sorted(PROMPTS))
    pr.add_argument("--sprint", required=True)
    pr.add_argument("--task", action="append")
    pr.add_argument("--repo")
    pr.add_argument("--trilha")
    pr.add_argument("--branch")
    pr.add_argument("--extra", help="texto acrescentado ao fim (ex.: os arquivos que faltam anotar)")
    pr.add_argument("--project-root", default=".")
    c = sub.add_parser("fechar")
    c.add_argument("--sprint", required=True)
    c.add_argument("--aceitar", action="append", default=[], help='"<repo>=<texto do usuário>": fecha sem a suíte verde desse repositório')
    c.add_argument("--project-root", default=".")
    a = ap.parse_args()
    root = os.path.abspath(a.project_root)
    cfg = cfg_of(root)
    return {"start": cmd_start, "ingest": cmd_ingest, "fim": cmd_fim, "fechar": cmd_fechar, "prompt": cmd_prompt}[a.cmd](a, root, cfg)


if __name__ == "__main__":
    sys.exit(main())
