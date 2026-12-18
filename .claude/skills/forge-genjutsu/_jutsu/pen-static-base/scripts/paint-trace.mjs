#!/usr/bin/env node
// Custo de um movimento guiado pelo ponteiro: varre o mouse e conta, num trace do Chromium, quantas pinturas,
// rasterizações e recálculos de estilo isso causou, e mede o intervalo entre quadros (p95 e quadros acima de 25 ms).
// Quadros lentos com o movimento ambiente ligado e rápidos sem ele apontam a animação ambiente que sobrecarrega. Movimento bem feito (uma camada que só se transforma)
// dá 0 pinturas; peças soltas que precisam ser repintadas a cada movimento dão centenas, e é isso que, num
// computador real, vira lag e peças que se desencontram. Headless não mostra o lag, mas mostra o custo.
// O Playwright é resolvido a partir de --app-dir, --pw-from ou do cwd; nada é instalado por este script.
import { createRequire } from "node:module";
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

const { values: o } = parseArgs({ options: {
  url: { type: "string" }, width: { type: "string", default: "1440" }, height: { type: "string", default: "1000" },
  x: { type: "string", default: "300" }, y: { type: "string", default: "250" }, span: { type: "string", default: "800" },
  rounds: { type: "string", default: "4" }, "app-dir": { type: "string" }, "pw-from": { type: "string", multiple: true } } });
if (!o.url) { console.error("uso: paint-trace.mjs --url <url> [--x 300 --y 250 --span 800 --rounds 4] [--width 1440 --height 1000] [--app-dir dir]"); process.exit(2); }

function loadPlaywright() {
  for (const base of [...(o["pw-from"] || []), o["app-dir"], process.cwd()].filter(Boolean)) {
    const req = createRequire(join(resolve(base), "package.json"));
    for (const m of ["playwright", "@playwright/test", "playwright-core"]) { try { return req(m); } catch {} }
  }
  console.error("PLAYWRIGHT_NOT_FOUND: use --app-dir, --pw-from ou o MCP do Playwright"); process.exit(4);
}
const { chromium } = loadPlaywright();
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: +o.width, height: +o.height } })).newPage();
await p.goto(o.url, { waitUntil: "load" }); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
const x0 = +o.x, y0 = +o.y, span = +o.span, steps = 40;
await p.mouse.move(x0, y0); await p.waitForTimeout(500);
const tp = join(mkdtempSync(join(tmpdir(), "paint-trace-")), "trace.json");
await b.startTracing(p, { path: tp, categories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "cc", "benchmark"] });
await p.evaluate(() => { window.__t = []; window.__go = true; requestAnimationFrame(function f(t) { if (window.__go) { window.__t.push(t); requestAnimationFrame(f); } }); });
for (let r = 0; r < +o.rounds; r++) for (let i = 0; i <= steps; i++) {
  await p.mouse.move(x0 + ((r % 2 ? steps - i : i) / steps) * span, y0 + Math.sin(i / 5) * 60); await p.waitForTimeout(8);
}
await p.waitForTimeout(300);
const ts = await p.evaluate(() => { window.__go = false; return window.__t; });
await b.stopTracing(); await b.close();
const dt = ts.slice(1).map((x, i) => x - ts[i]).sort((a, b) => a - b);
const frames = { quadros: dt.length, p95_ms: +dt[Math.floor(dt.length * 0.95)].toFixed(1), acima_de_25ms: dt.filter((x) => x > 25).length };
const ev = JSON.parse(readFileSync(tp, "utf8")).traceEvents || [];
const sum = (name) => { const e = ev.filter((x) => x.name === name && x.ph === "X"); return { eventos: e.length, ms: +(e.reduce((a, x) => a + (x.dur || 0), 0) / 1000).toFixed(1) }; };
console.log(JSON.stringify({ moves: (steps + 1) * +o.rounds, frames, Paint: sum("Paint"), RasterTask: sum("RasterTask"), UpdateLayoutTree: sum("UpdateLayoutTree") }));
