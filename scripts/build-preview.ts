// `pnpm preview:build` writes one self-contained file: preview/ikole-life-preview.html
import { build } from "esbuild";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";

async function main() {
const kit = readFileSync("apps/web/public/models/starter-kit.glb").toString("base64");
const out = await build({
  entryPoints: ["scripts/preview/main.ts"], bundle: true, minify: true, write: false, format: "iife", target: "es2022",
  define: { KIT_BASE64: JSON.stringify(kit) },
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Ikole Life: town preview</title>
<style>html,body{margin:0;height:100%;overflow:hidden;background:#bcd8ee;font-family:system-ui,sans-serif;color:#1a2140}
#stage{position:fixed;inset:0;touch-action:none}canvas{display:block}
#bar{position:fixed;top:8px;left:50%;transform:translateX(-50%);background:#fffc;padding:6px 12px;border-radius:8px;font-size:13px;text-align:center;pointer-events:none}
#hud{position:fixed;inset:0;display:grid;place-items:center;font-size:20px;pointer-events:none}
#pad{position:fixed;left:24px;bottom:24px;width:128px;height:128px;border-radius:50%;border:2px solid #fffb;background:#0003;touch-action:none}
#knob{position:absolute;left:36px;top:36px;width:56px;height:56px;border-radius:50%;background:#fffd;pointer-events:none}</style></head>
<body><div id="stage"></div><div id="bar">Prototype with placeholder art. Single player. WASD / arrows, Shift to run, drag to look, scroll to zoom.</div>
<div id="hud">Loading…</div><div id="pad"><div id="knob"></div></div><script>${js}</script></body></html>`;
mkdirSync("preview", { recursive: true });
writeFileSync("preview/ikole-life-preview.html", html);
console.log(`preview/ikole-life-preview.html ${(html.length / 1024).toFixed(0)} KB`);
}
main().catch((e) => { console.error(e); process.exit(1); });
