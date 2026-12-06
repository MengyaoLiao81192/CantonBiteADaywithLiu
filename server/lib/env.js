import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const GAME_ROOT = path.resolve(__dirname, '..', '..');

/**
 * Lightweight zero-dependency .env loader.
 * Loads KEY=VALUE pairs into process.env only if not already defined.
 * Never hardcodes or logs secret values.
 */
export function loadEnv(customPath) {
  const candidates = customPath
    ? [customPath]
    : [path.join(GAME_ROOT, '.env'), path.join(GAME_ROOT, 'server', '.env')];

  const loadedFiles = [];
  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (key && process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
    loadedFiles.push(envPath);
  }
  return loadedFiles;
}

export function getGameRoot() {
  return GAME_ROOT;
}
