#!/usr/bin/env python3
"""Captura de uma página no Firefox real (via geckodriver, WebDriver), só com a biblioteca padrão.

O Chromium do Playwright não reproduz o que o Firefox desenha diferente (já aconteceu: o `zoom` do CSS faz o Firefox
traçar linhas falsas em caminhos SVG). Use este script para conferir o resultado nele. Não instala nada: precisa de
`firefox` e `geckodriver` no PATH. A sessão usa um perfil novo, sem encostar no Firefox que o usuário tenha aberto.

Exemplo:
  python3 firefox-shot.py --url file:///.../artefato.html --width 1100 --height 900 --wait 2.5 \\
      --move 500,250 --move 500,520 --scroll 0 --shot-after 2 --out /tmp/ff.png
"""
from __future__ import annotations

import argparse
import base64
import json
import subprocess
import sys
import time
import urllib.error
import urllib.request


def main() -> int:
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--url", required=True)
    a.add_argument("--out", required=True, help="PNG de saída")
    a.add_argument("--width", type=int, default=1440)
    a.add_argument("--height", type=int, default=900)
    a.add_argument("--wait", type=float, default=2.0, help="segundos depois de carregar")
    a.add_argument("--move", action="append", help="x,y: move o ponteiro até lá antes de capturar (repetível; o --eval roda depois de cada um)")
    a.add_argument("--scroll", type=int, default=0, help="rola até esse scrollY antes de capturar")
    a.add_argument("--shot-after", type=float, default=0.5, help="segundos entre o movimento e a captura")
    a.add_argument("--eval", help="JavaScript a executar antes da captura; o resultado é impresso")
    a.add_argument("--port", type=int, default=4455)
    o = a.parse_args()

    base = f"http://127.0.0.1:{o.port}"

    def req(method, path, body=None):
        r = urllib.request.Request(base + path, method=method, headers={"Content-Type": "application/json"},
                                   data=json.dumps(body).encode() if body is not None else None)
        try:
            with urllib.request.urlopen(r, timeout=90) as f:
                return json.loads(f.read() or b"{}").get("value")
        except urllib.error.HTTPError as e:
            raise SystemExit("WebDriver: " + e.read().decode()[:300])

    try:
        drv = subprocess.Popen(["geckodriver", "--port", str(o.port)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except FileNotFoundError:
        print("ERRO: geckodriver não encontrado no PATH (precisa de firefox e geckodriver).", file=sys.stderr)
        return 4
    sid = None
    try:
        for _ in range(40):
            try:
                urllib.request.urlopen(base + "/status", timeout=1)
                break
            except Exception:
                time.sleep(0.5)
        v = req("POST", "/session", {"capabilities": {"alwaysMatch": {
            "browserName": "firefox", "moz:firefoxOptions": {"args": ["-headless"]}}}})
        sid = v["sessionId"]
        print("Firefox", v["capabilities"].get("browserVersion"))
        req("POST", f"/session/{sid}/window/rect", {"width": o.width, "height": o.height})
        req("POST", f"/session/{sid}/url", {"url": o.url})
        time.sleep(o.wait)
        if o.scroll:
            req("POST", f"/session/{sid}/execute/sync", {"script": "scrollTo(0, arguments[0])", "args": [o.scroll]})
            time.sleep(0.5)
        for mv in (o.move or [None]):
            if mv:
                x, y = (int(float(n)) for n in mv.split(","))
                req("POST", f"/session/{sid}/actions", {"actions": [{"type": "pointer", "id": "m", "parameters": {"pointerType": "mouse"},
                    "actions": [{"type": "pointerMove", "duration": 0, "x": x, "y": y, "origin": "viewport"}]}]})
                time.sleep(o.shot_after)
            if o.eval:
                print((f"depois de {mv}: " if mv else "") + json.dumps(req("POST", f"/session/{sid}/execute/sync", {"script": o.eval, "args": []})))
        time.sleep(0.2)
        open(o.out, "wb").write(base64.b64decode(req("GET", f"/session/{sid}/screenshot")))
        print("capturado:", o.out)
        return 0
    finally:
        try:
            if sid:
                req("DELETE", f"/session/{sid}")
        except BaseException:
            pass
        try:
            drv.terminate()
        except (PermissionError, ProcessLookupError):
            pass  # o geckodriver do snap pode não deixar encerrar; a sessão já foi fechada


if __name__ == "__main__":
    sys.exit(main())
