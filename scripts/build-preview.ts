// `pnpm preview:build` writes one self-contained file: preview/ikole-life-preview.html
// It is the real world page (same code, same styles, same models), so what it shows is what the app shows.
// Open it in a browser: no server, no login, no network.
import { build } from "esbuild";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

async function main() {
  const web = resolve("apps/web");
  const requireFromWeb = createRequire(`${web}/package.json`);
  // The page's own styles, compiled the same way the app compiles them.
  const tailwind = requireFromWeb("@tailwindcss/postcss");
  const postcss = createRequire(requireFromWeb.resolve("@tailwindcss/postcss"))("postcss");
  const source = readFileSync(`${web}/src/app/globals.css`, "utf8");
  const css = (await postcss([tailwind()]).process(source, { from: `${web}/src/app/globals.css` })).css.replace(/<\/style/gi, "<\\/style");

  const kit = readFileSync("apps/web/public/models/starter-kit.glb").toString("base64");
  const out = await build({
    entryPoints: ["scripts/play/main.tsx"], bundle: true, minify: true, write: false, format: "iife", target: "es2022", jsx: "automatic",
    define: { KIT_BASE64: JSON.stringify(kit), "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_USE_EMULATORS": '"false"' },
    alias: { "@": `${web}/src`, "next/link": resolve("scripts/play/next-link.tsx") },
    nodePaths: [`${web}/node_modules`], absWorkingDir: process.cwd(), logLevel: "error",
  });
  const js = out.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Ikole Life: town preview</title><style>${css}</style></head><body><div id="root"></div><script>${js}</script></body></html>`;
  mkdirSync("preview", { recursive: true });
  writeFileSync("preview/ikole-life-preview.html", html);
  console.log(`preview/ikole-life-preview.html ${(html.length / 1024).toFixed(0)} KB`);
}
main().catch((e) => { console.error(e); process.exit(1); });
