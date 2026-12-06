#!/usr/bin/env node
/**
 * Prunes non-target platform/arch prebuilt binaries from `node_modules/onnxruntime-node/bin/`
 * right before Electron packaging so each desktop installer only ships the native ONNXRuntime
 * binary for its own OS & CPU architecture (shrinking onnxruntime-node from ~560 MB to ~65-85 MB).
 *
 * Usage:
 *   node scripts/prune_ort_binaries.mjs --platform darwin --arch arm64
 *   node scripts/prune_ort_binaries.mjs --platform darwin --arch x64
 *   node scripts/prune_ort_binaries.mjs --platform win32 --arch x64
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const out = { platform: process.platform, arch: process.arch };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--platform' && argv[i + 1]) {
      out.platform = argv[i + 1];
      i += 1;
    } else if (argv[i] === '--arch' && argv[i + 1]) {
      out.arch = argv[i + 1];
      i += 1;
    }
  }
  return out;
}

const { platform, arch } = parseArgs(process.argv.slice(2));
const ortBinRoot = path.join(ROOT, 'node_modules', 'onnxruntime-node', 'bin');

if (!fs.existsSync(ortBinRoot)) {
  console.log('[prune-ort] onnxruntime-node/bin not found; skipping.');
  process.exit(0);
}

let kept = 0;
let removed = 0;

for (const napiDirName of fs.readdirSync(ortBinRoot)) {
  const napiDir = path.join(ortBinRoot, napiDirName);
  if (!fs.statSync(napiDir).isDirectory()) continue;

  for (const platName of fs.readdirSync(napiDir)) {
    const platDir = path.join(napiDir, platName);
    if (!fs.statSync(platDir).isDirectory()) continue;

    if (platName !== platform) {
      fs.rmSync(platDir, { recursive: true, force: true });
      removed += 1;
      console.log(`[prune-ort] Removed ${path.relative(ROOT, platDir)}`);
      continue;
    }

    for (const archName of fs.readdirSync(platDir)) {
      const archDir = path.join(platDir, archName);
      if (!fs.statSync(archDir).isDirectory()) continue;

      if (archName !== arch) {
        fs.rmSync(archDir, { recursive: true, force: true });
        removed += 1;
        console.log(`[prune-ort] Removed ${path.relative(ROOT, archDir)}`);
      } else {
        kept += 1;
        console.log(`[prune-ort] Kept ${path.relative(ROOT, archDir)}`);
      }
    }
  }
}

if (kept === 0) {
  console.error(
    `[prune-ort] ERROR: No onnxruntime-node binary found for ${platform}/${arch} under ${ortBinRoot}!`
  );
  process.exit(1);
}

console.log(`[prune-ort] Done for ${platform}/${arch}: kept=${kept}, removed=${removed}`);
