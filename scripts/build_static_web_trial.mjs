#!/usr/bin/env node
/**
 * Build the 100% full game in Static Web Trial Mode (VITE_STATIC_TRIAL=1)
 * directly into `site/play/` as a classic IIFE bundle + inline chapters-data.js
 * so it runs with ZERO backend AND works under BOTH https:// AND local file://!
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const WEB_DIR = path.join(ROOT, 'web');
const OUT_DIR = path.join(ROOT, 'site', 'play');

console.log('[static-trial] Building full React game into site/play/ (IIFE, file:// & https:// compatible)...');
fs.rmSync(OUT_DIR, { recursive: true, force: true });

execSync('npx tsc --noEmit && npx vite build --base=./ --outDir=../site/play --emptyOutDir', {
  cwd: WEB_DIR,
  stdio: 'inherit',
  env: { ...process.env, VITE_STATIC_TRIAL: '1' },
});

// 1. Write chapters.json AND classic script chapters-data.js (works under file:// without fetch CORS!)
const rawChapters = fs.readFileSync(path.join(ROOT, 'data', 'chapters.json'), 'utf8');
const relChapters = rawChapters.replaceAll('"/game-assets/', '"./game-assets/');
fs.writeFileSync(path.join(OUT_DIR, 'chapters.json'), relChapters, 'utf8');
fs.writeFileSync(
  path.join(OUT_DIR, 'chapters-data.js'),
  `window.__CANTON_CHAPTERS__ = ${relChapters};\n`,
  'utf8'
);

// 2. Rewrite /game-assets/ inside built JS (./game-assets/) & CSS (../game-assets/)
const assetsDir = path.join(OUT_DIR, 'assets');
let cssLinkTag = '';
for (const file of fs.readdirSync(assetsDir)) {
  const full = path.join(assetsDir, file);
  if (file.endsWith('.js')) {
    let js = fs.readFileSync(full, 'utf8');
    js = js
      .replaceAll('"/game-assets/', '"./game-assets/')
      .replaceAll("'/game-assets/", "'./game-assets/")
      .replaceAll('`/game-assets/', '`./game-assets/')
      .replaceAll('url(/game-assets/', 'url(./game-assets/');
    fs.writeFileSync(full, js, 'utf8');
  } else if (file.endsWith('.css')) {
    cssLinkTag = `\n    <link rel="stylesheet" href="./assets/${file}" />`;
    let css = fs.readFileSync(full, 'utf8');
    css = css
      .replaceAll("'/game-assets/", "'../game-assets/")
      .replaceAll('"/game-assets/', '"../game-assets/')
      .replaceAll('url(/game-assets/', 'url(../game-assets/');
    fs.writeFileSync(full, css, 'utf8');
  }
}

// 3. Emit clean classic non-module index.html (no type="module", no crossorigin -> works under file:// AND https://!)
const cleanHtml = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" type="image/png" href="./favicon.png" />
    <title>揾食广东：刘看山的一天 · Canton Bite</title>${cssLinkTag}
  </head>
  <body>
    <div id="root"></div>
    <script src="./chapters-data.js"></script>
    <script defer src="./assets/game.js"></script>
  </body>
</html>
`;
fs.writeFileSync(path.join(OUT_DIR, 'index.html'), cleanHtml, 'utf8');

console.log('[static-trial] Done! Classic IIFE bundle ready at site/play/ (file:// & https:// compatible)');
