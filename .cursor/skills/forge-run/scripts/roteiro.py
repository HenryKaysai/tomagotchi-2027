#!/usr/bin/env python3
"""Junta o que a sprint deixou sem prova automática, para virar um roteiro curto que uma pessoa executa.

Uso: python3 roteiro.py --sprint S01 [--project-root .]

Lê as notas `DONE WHEN não provado:` do diário, tira o que a rodada de testes do fim da sprint já resolve (testes e compilação que
"não rodaram na task") e as repetidas da mesma task (fica a mais completa), e grava `sprints/Snn/nao-provado.md`. A partir dele o
forge-run escreve `sprints/Snn/roteiro-de-teste.md`, que o `task.py fechar` exige. Só usa a biblioteca padrão.
"""
import argparse, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import context_pack  # noqa: E402
import log  # noqa: E402

PREFIX = "DONE WHEN não provado:"
NOT_RUN = r"n[ãa]o (?:foi |foram )?(?:rod\w+|execut\w+|reexecut\w+|conferid\w+|refeit\w+)"
NOISE = re.compile(rf"(?i)^rodam no fim(?: da sprint)?\.?$|^(?:os |todos os )?(?:testes?(?: unit[áa]rios?)?|suíte|suite|compila[çc][ãa]o|build)\b[^.;]*?(?:{NOT_RUN})[^.;]*[.;]?\s*$"
                   r"|^testes unit[áa]rios escritos,? mas n[ãa]o executados\.?$")
STOP = {"para", "pela", "pelo", "como", "sem", "com", "dos", "das", "que", "uma", "nao", "foi", "foram", "rodou", "rodaram", "teste", "testes",
        "banco", "real", "unitario", "unitarios", "seguem", "prova", "ainda", "sobre"}


def words(text):
    return {w for w in re.findall(r"[\w.-]{3,}", log.fold(text)) if w not in STOP}


def same(a, b):
    """Duas notas falam da mesma coisa: quase todas as palavras da menor estão na maior."""
    a, b = words(a), words(b)
    return bool(a and b) and len(a & b) / min(len(a), len(b)) >= 0.7


def clean(text):
    """A nota sem as frases que só dizem que os testes não rodaram."""
    parts = [p for p in re.split(r"(?<=[.;])\s+", text.strip()) if p and not NOISE.match(p.strip())]
    return re.sub(r";$", "", " ".join(parts)).strip()


def items(root, sprint):
    """[(task, texto)] sem ruído nem repetição, na ordem do diário."""
    out = []
    for ln in context_pack.read(log.diary_path(root, sprint)).splitlines():
        c = [x.strip() for x in ln.strip().strip("|").split("|")]
        if len(c) < 4 or log.fold(c[2]) != "nota" or not c[3].startswith(PREFIX):
            continue
        text = clean("|".join(c[3:])[len(PREFIX):])
        if not text:
            continue
        twin = next((i for i, (t, x) in enumerate(out) if t == c[1] and same(x, text)), None)
        if twin is None:
            out.append((c[1], text))
        elif len(text) > len(out[twin][1]):
            out[twin] = (c[1], text)
    return out


def list_path(root, sprint):
    return os.path.join(root, "sprints", sprint, "nao-provado.md")


def guide_path(root, sprint):
    return os.path.join(root, "sprints", sprint, "roteiro-de-teste.md")


def write_list(root, sprint):
    its = items(root, sprint)
    if its:
        with open(list_path(root, sprint), "w", encoding="utf-8") as f:
            f.write(f"# Sem prova automática na {sprint}\n\n> Gerado pelo `roteiro.py` a partir do diário. O que fazer com isto está em "
                    "[roteiro-de-teste.md](roteiro-de-teste.md).\n\n" + "\n".join(f"- {t}: {x}" for t, x in its) + "\n")
    return its


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sprint", required=True)
    ap.add_argument("--project-root", default=".")
    a = ap.parse_args()
    root = os.path.abspath(a.project_root)
    its = write_list(root, a.sprint)
    print(f"{len(its)} item(ns) sem prova automática" + (f" em sprints/{a.sprint}/nao-provado.md" if its else ": roteiro dispensado"))


if __name__ == "__main__":
    main()
