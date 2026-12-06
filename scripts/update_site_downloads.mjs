#!/usr/bin/env node
/**
 * Automatically updates `site/index.html` and `site/release-manifest.json`
 * so the official website always points directly to the latest GitHub Release
 * desktop installers (macOS Apple Silicon, macOS Intel, Windows x64).
 *
 * Usage:
 *   node scripts/update_site_downloads.mjs \
 *     --tag v1.0.2 \
 *     --version 1.0.2 \
 *     --repo MengyaoLiao81192/CantonBiteADaywithLiu \
 *     --assets-dir release-assets
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = {
    tag: '',
    version: '',
    repo: 'MengyaoLiao81192/CantonBiteADaywithLiu',
    assetsDir: '',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const k = argv[i];
    const v = argv[i + 1];
    if (k === '--tag' && v) {
      args.tag = v;
      i += 1;
    } else if (k === '--version' && v) {
      args.version = v;
      i += 1;
    } else if (k === '--repo' && v) {
      args.repo = v;
      i += 1;
    } else if (k === '--assets-dir' && v) {
      args.assetsDir = v;
      i += 1;
    }
  }
  if (!args.tag) {
    throw new Error('Missing required --tag argument (e.g. --tag v1.0.2)');
  }
  if (!args.version) {
    args.version = args.tag.replace(/^v/, '');
  }
  return args;
}

function pickAsset(files, predicate, fallbackName) {
  const found = files.find(predicate);
  return found || fallbackName;
}

function main() {
  const { tag, version, repo, assetsDir } = parseArgs(process.argv.slice(2));
  const repoUrl = `https://github.com/${repo}`;
  const releasePageUrl = `${repoUrl}/releases/tag/${tag}`;
  const downloadBase = `${repoUrl}/releases/download/${tag}`;

  let assetFiles = [];
  if (assetsDir && fs.existsSync(assetsDir)) {
    assetFiles = fs
      .readdirSync(assetsDir)
      .filter((f) => !f.startsWith('.') && fs.statSync(path.join(assetsDir, f)).isFile())
      .sort();
  }

  const macArm64Dmg = pickAsset(
    assetFiles,
    (f) => /mac-arm64\.dmg$/i.test(f),
    `CantonBite-${version}-mac-arm64.dmg`
  );
  const macArm64Zip = pickAsset(
    assetFiles,
    (f) => /mac-arm64\.zip$/i.test(f),
    `CantonBite-${version}-mac-arm64.zip`
  );
  const macX64Dmg = pickAsset(
    assetFiles,
    (f) => /mac-x64\.dmg$/i.test(f),
    `CantonBite-${version}-mac-x64.dmg`
  );
  const macX64Zip = pickAsset(
    assetFiles,
    (f) => /mac-x64\.zip$/i.test(f),
    `CantonBite-${version}-mac-x64.zip`
  );
  const winX64Setup = pickAsset(
    assetFiles,
    (f) => /win-x64-setup\.exe$/i.test(f),
    `CantonBite-${version}-win-x64-setup.exe`
  );
  const winX64Portable = pickAsset(
    assetFiles,
    (f) => /win-x64-portable\.exe$/i.test(f),
    `CantonBite-${version}-win-x64-portable.exe`
  );

  const manifest = {
    tag,
    version,
    repo,
    releaseUrl: releasePageUrl,
    publishedAt: new Date().toISOString(),
    downloads: {
      macArm64Dmg: `${downloadBase}/${macArm64Dmg}`,
      macArm64Zip: `${downloadBase}/${macArm64Zip}`,
      macX64Dmg: `${downloadBase}/${macX64Dmg}`,
      macX64Zip: `${downloadBase}/${macX64Zip}`,
      winX64Setup: `${downloadBase}/${winX64Setup}`,
      winX64Portable: `${downloadBase}/${winX64Portable}`,
      sourceZip: `${repoUrl}/archive/refs/tags/${tag}.zip`,
    },
  };

  const manifestPath = path.join(ROOT, 'site', 'release-manifest.json');
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  const indexPath = path.join(ROOT, 'site', 'index.html');
  let html = fs.readFileSync(indexPath, 'utf8');

  const startMarker = '/* AUTO-UPDATED-RELEASE-CONFIG:START */';
  const endMarker = '/* AUTO-UPDATED-RELEASE-CONFIG:END */';
  const startIdx = html.indexOf(startMarker);
  const endIdx = html.indexOf(endMarker);

  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    throw new Error(`Could not find ${startMarker} ... ${endMarker} block in site/index.html`);
  }

  const configBlock = `${startMarker}
    const SITE_CONFIG = {
      releaseTag: ${JSON.stringify(tag)},
      releaseVersion: ${JSON.stringify(version)},
      releaseUrl: ${JSON.stringify(releasePageUrl)},
      githubRepo: ${JSON.stringify(repoUrl)},
      githubReleases: ${JSON.stringify(`${repoUrl}/releases`)},
      // 自动同步自最新 GitHub Release (${tag}) 的桌面端安装包直链
      downloads: {
        edition1Url: ${JSON.stringify(manifest.downloads.macArm64Dmg)},
        edition1ZipUrl: ${JSON.stringify(manifest.downloads.macArm64Zip)},
        edition2Url: ${JSON.stringify(manifest.downloads.winX64Setup)},
        edition2PortableUrl: ${JSON.stringify(manifest.downloads.winX64Portable)},
        edition2IntelUrl: ${JSON.stringify(manifest.downloads.macX64Dmg)},
        edition3Url: ${JSON.stringify(manifest.downloads.sourceZip)},
      },
      // 视频介绍外链 / 备用视频下载页
      videoIntroExternalUrl: ${JSON.stringify(releasePageUrl)},
      videoDirectDownloadUrl: 'assets/video/demo.mp4',
    };
    ${endMarker}`;

  html = html.slice(0, startIdx) + configBlock + html.slice(endIdx + endMarker.length);

  // Also update static fallback hrefs & version labels in the HTML body
  html = html
    .replace(
      /(<span[^>]*id="dl-ver-1"[^>]*>)[^<]*(<\/span>)/,
      `$1${tag}$2`
    )
    .replace(
      /(<span[^>]*id="dl-ver-2"[^>]*>)[^<]*(<\/span>)/,
      `$1${tag}$2`
    )
    .replace(
      /(<a[^>]*id="dl-edition-1"[^>]*href=")[^"]*(")/,
      `$1${manifest.downloads.macArm64Dmg}$2`
    )
    .replace(
      /(<a[^>]*id="dl-edition-1-zip"[^>]*href=")[^"]*(")/,
      `$1${manifest.downloads.macArm64Zip}$2`
    )
    .replace(
      /(<a[^>]*id="dl-edition-2"[^>]*href=")[^"]*(")/,
      `$1${manifest.downloads.winX64Setup}$2`
    )
    .replace(
      /(<a[^>]*id="dl-edition-2-portable"[^>]*href=")[^"]*(")/,
      `$1${manifest.downloads.winX64Portable}$2`
    )
    .replace(
      /(<a[^>]*id="dl-edition-2-intel"[^>]*href=")[^"]*(")/,
      `$1${manifest.downloads.macX64Dmg}$2`
    )
    .replace(
      /(<a[^>]*id="dl-edition-3"[^>]*href=")[^"]*(")/,
      `$1${manifest.downloads.sourceZip}$2`
    );

  fs.writeFileSync(indexPath, html, 'utf8');
  console.log(`[update-site] Updated site/index.html and site/release-manifest.json for ${tag}`);
  console.log(JSON.stringify(manifest.downloads, null, 2));
}

main();
