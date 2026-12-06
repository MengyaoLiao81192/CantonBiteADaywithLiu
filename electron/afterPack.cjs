const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

function run(cmd, args) {
  console.log(`[afterPack] $ ${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, { stdio: 'inherit' });
}

function collectNativeBinaries(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectNativeBinaries(full, out);
    } else if (entry.isFile() && /\.(node|dylib|so)$/i.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

/**
 * Electron-builder afterPack hook:
 * On macOS (especially Apple Silicon arm64 & macOS Sequoia/Tahoe), setting
 * `mac.identity = null` leaves modified Electron binaries with an invalidated
 * pre-existing signature, which causes Gatekeeper to report "App is damaged
 * and can't be opened".
 *
 * This hook cleanly strips extended attributes, signs every bundled native
 * binary (onnxruntime_binding.node / libonnxruntime.dylib), applies a fresh
 * recursive ad-hoc signature (`-`), and strictly verifies the final bundle
 * with `codesign --verify --deep --strict` before DMG/ZIP packaging.
 */
exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') {
    return;
  }

  const productFilename = context.packager.appInfo.productFilename;
  const appPath = path.join(context.appOutDir, `${productFilename}.app`);
  if (!fs.existsSync(appPath)) {
    throw new Error(`[afterPack] Expected macOS app bundle not found at ${appPath}`);
  }

  // 1. Remove any stray extended attributes that invalidate codesign seals
  run('xattr', ['-cr', appPath]);

  // 2. Explicitly ad-hoc sign every native addon & shared library inside extraResources
  const gameNodeModules = path.join(appPath, 'Contents', 'Resources', 'game', 'node_modules');
  const nativeBins = collectNativeBinaries(gameNodeModules);
  for (const bin of nativeBins) {
    run('codesign', ['--force', '--sign', '-', '--timestamp=none', bin]);
  }

  // 3. Apply a clean recursive ad-hoc signature to the entire .app bundle
  run('codesign', ['--force', '--deep', '--sign', '-', '--timestamp=none', appPath]);

  // 4. Strictly verify signature integrity before DMG/ZIP creation
  run('codesign', ['--verify', '--deep', '--strict', '--verbose=2', appPath]);
  console.log(`[afterPack] Verified clean ad-hoc signature for ${appPath}`);
};
