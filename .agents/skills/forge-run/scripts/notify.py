#!/usr/bin/env python3
"""Avisa o usuário que o forge-run parou esperando por ele (ou terminou).

Uso: python3 notify.py --titulo "consultorio S26" --mensagem "parada: teto de provisórias" [--project-root .]

`forge.toml › [notify]` (opcional):
  desktop = true        notificação na área de trabalho: notify-send; dentro de um distrobox/toolbox, pelo
                        distrobox-host-exec (o notify-send do host)
  command = ""          comando próprio no lugar do notify-send; recebe {titulo} e {mensagem} já escapados
  ntfy_topic = ""       aviso no celular pelo ntfy (https://ntfy.sh/<tópico>): **o texto sai da máquina**; a mensagem leva
                        só o projeto, a sprint e o motivo curto, nunca dado de paciente, segredo ou caminho
  ntfy_server = "https://ntfy.sh"
Sem a seção: aviso na área de trabalho quando houver notify-send; senão, só a linha no terminal. `FORGE_NOTIFY=off` desliga tudo. Nunca falha o run:
erro de aviso vira uma linha no stderr. Só usa a biblioteca padrão.
"""
import argparse, os, shlex, shutil, subprocess, sys, tomllib, urllib.request


def cfg_of(root):
    try:
        with open(os.path.join(root, "forge.toml"), "rb") as f:
            n = tomllib.load(f).get("notify", {})
            return n if isinstance(n, dict) else {}
    except (OSError, tomllib.TOMLDecodeError):
        return {}


def desktop(title, msg):
    if shutil.which("notify-send"):
        return subprocess.run(["notify-send", "-a", "forge", title, msg], capture_output=True, timeout=10).returncode == 0
    if os.path.exists("/run/.containerenv") and shutil.which("distrobox-host-exec"):
        return subprocess.run(["distrobox-host-exec", "notify-send", "-a", "forge", title, msg], capture_output=True, timeout=15).returncode == 0
    return False


def send(root, title, msg):
    """Manda o aviso pelos canais configurados; devolve os canais que funcionaram."""
    if os.environ.get("FORGE_NOTIFY", "").lower() == "off":  # testes e quem não quer aviso nenhum
        return []
    n, done = cfg_of(root), []
    try:
        if n.get("command"):
            cmd = str(n["command"]).replace("{titulo}", shlex.quote(title)).replace("{mensagem}", shlex.quote(msg))
            if subprocess.run(["sh", "-c", cmd], capture_output=True, timeout=20).returncode == 0:
                done.append("comando")
        elif n.get("desktop", True) and desktop(title, msg):
            done.append("área de trabalho")
    except (OSError, subprocess.SubprocessError) as e:
        print(f"[aviso] notificação falhou: {e}", file=sys.stderr)
    topic = str(n.get("ntfy_topic", "") or "").strip()
    if topic:
        try:
            req = urllib.request.Request(f"{str(n.get('ntfy_server', 'https://ntfy.sh')).rstrip('/')}/{topic}", data=msg.encode("utf-8"),
                                         headers={"Title": title.encode("utf-8").decode("latin-1", "replace"), "Tags": "hammer"})
            urllib.request.urlopen(req, timeout=10).read()
            done.append("ntfy")
        except Exception as e:  # noqa: BLE001 - aviso nunca derruba o run
            print(f"[aviso] ntfy falhou: {e}", file=sys.stderr)
    return done


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--titulo", required=True)
    ap.add_argument("--mensagem", required=True)
    ap.add_argument("--project-root", default=".")
    a = ap.parse_args()
    done = send(os.path.abspath(a.project_root), a.titulo, a.mensagem)
    print(f"\a{a.titulo}: {a.mensagem}" + (f" (avisado: {', '.join(done)})" if done else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
