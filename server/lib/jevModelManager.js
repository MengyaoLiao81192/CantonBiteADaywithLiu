import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { getGameRoot } from './env.js';

export const DEFAULT_JEV_HF_REPO = 'ViolaStuart/canton-bite-jev-finetuned-onnx';
export const DEFAULT_JEV_HF_MIRROR = 'https://hf-mirror.com';
export const FALLBACK_JEV_HF_ENDPOINT = 'https://huggingface.co';

/**
 * Exact file manifest from https://huggingface.co/ViolaStuart/canton-bite-jev-finetuned-onnx
 * Keeping all 13 files ensures compatibility with both the built-in Node ONNXRuntime engine
 * and the optional Python `scripts/jev_onnx_server.py`.
 */
export const JEV_MODEL_FILES = [
  { path: 'config.json', size: 2771 },
  { path: 'export_manifest.json', size: 985 },
  { path: 'mel_filters.npz', size: 4271 },
  { path: 'tokenizer_config.json', size: 15178 },
  { path: 'vocab.json', size: 6722759 },
  { path: 'merges.txt', size: 3353259 },
  { path: 'tokenizer.json', size: 19987627 },
  { path: 'jev_audio_encoder.onnx', size: 270690 },
  { path: 'jev_audio_encoder.onnx.data', size: 697787392 },
  { path: 'jev_text_embed.onnx', size: 988 },
  { path: 'jev_text_embed.onnx.data', size: 1017118720 },
  { path: 'jev_decoder_heads.onnx', size: 4328569 },
  { path: 'jev_decoder_heads.onnx.data', size: 1992749056 },
];

export const TOTAL_EXPECTED_BYTES = JEV_MODEL_FILES.reduce((sum, f) => sum + f.size, 0);

function isTestEnv() {
  return (
    process.env.NODE_ENV === 'test' ||
    Boolean(process.env.NODE_TEST_CONTEXT) ||
    process.execArgv.includes('--test') ||
    process.argv.some((a) => String(a).endsWith('.test.js'))
  );
}

export function getJevHfRepo() {
  return (process.env.JEV_HF_REPO || DEFAULT_JEV_HF_REPO).trim();
}

export function getJevMirrorEndpoints() {
  const primary = (
    process.env.JEV_HF_MIRROR ||
    process.env.HF_ENDPOINT ||
    DEFAULT_JEV_HF_MIRROR
  )
    .trim()
    .replace(/\/+$/, '');
  const fallback = FALLBACK_JEV_HF_ENDPOINT;
  const list = [primary, fallback].filter(Boolean);
  return [...new Set(list)];
}

/**
 * Resolve where the ONNX model bundle lives on disk.
 * Checks pre-existing local exports first if JEV_ONNX_DIR isn't already populated.
 */
export function resolveJevModelDir() {
  const envDir = (process.env.JEV_ONNX_DIR || '').trim();
  const repoExportDir = path.join(getGameRoot(), 'exports', 'jev-finetuned-onnx');

  if (envDir) {
    if (isJevModelComplete(envDir)) return envDir;
    if (isJevModelComplete(repoExportDir)) return repoExportDir;
    return envDir;
  }
  return repoExportDir;
}

export function isJevModelComplete(modelDir = resolveJevModelDir()) {
  if (!modelDir || !fs.existsSync(modelDir)) return false;
  for (const item of JEV_MODEL_FILES) {
    const filePath = path.join(modelDir, item.path);
    try {
      const st = fs.statSync(filePath);
      if (!st.isFile() || st.size <= 0) return false;
      // For large binary weights, guard against truncated files (allow slight variation only for tiny JSONs)
      if (item.size >= 100 * 1024 && st.size < Math.floor(item.size * 0.98)) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

function measureLocalProgress(modelDir) {
  let completedFiles = 0;
  let downloadedBytes = 0;
  for (const item of JEV_MODEL_FILES) {
    const finalPath = path.join(modelDir, item.path);
    const partPath = `${finalPath}.part`;
    try {
      if (fs.existsSync(finalPath)) {
        const st = fs.statSync(finalPath);
        if (st.isFile() && st.size > 0) {
          completedFiles += 1;
          downloadedBytes += Math.min(st.size, item.size);
          continue;
        }
      }
      if (fs.existsSync(partPath)) {
        const st = fs.statSync(partPath);
        if (st.isFile() && st.size > 0) {
          downloadedBytes += Math.min(st.size, item.size);
        }
      }
    } catch {
      // ignore stat errors
    }
  }
  return { completedFiles, downloadedBytes };
}

const statusState = {
  state: 'idle', // 'idle' | 'downloading' | 'loading' | 'ready' | 'cancelled' | 'error'
  engineLoaded: false,
  activeEndpoint: getJevMirrorEndpoints()[0],
  currentFile: '',
  completedFiles: 0,
  totalFiles: JEV_MODEL_FILES.length,
  downloadedBytes: 0,
  totalBytes: TOTAL_EXPECTED_BYTES,
  speedBps: 0,
  avgSpeedBps: 0,
  sessionStartBytes: 0,
  etaSeconds: null,
  error: null,
  startedAt: 0,
  lastTickAt: 0,
  lastTickBytes: 0,
};

let activeDownloadPromise = null;
let activeAbortController = null;
const readyListeners = new Set();

export function onJevModelReady(listener) {
  if (typeof listener === 'function') {
    readyListeners.add(listener);
  }
  return () => readyListeners.delete(listener);
}

export function setJevEngineLoadedState({ loading = false, loaded = false, error = null } = {}) {
  statusState.engineLoaded = Boolean(loaded);
  if (loading) {
    statusState.state = 'loading';
    statusState.error = null;
  } else if (loaded) {
    statusState.state = 'ready';
    statusState.error = null;
  } else if (error) {
    statusState.state = 'error';
    statusState.error = String(error);
  }
}

export function getJevModelStatus() {
  const modelDir = resolveJevModelDir();
  const complete = isJevModelComplete(modelDir);

  if (statusState.state !== 'downloading') {
    const measured = measureLocalProgress(modelDir);
    statusState.completedFiles = complete ? JEV_MODEL_FILES.length : measured.completedFiles;
    statusState.downloadedBytes = complete ? TOTAL_EXPECTED_BYTES : measured.downloadedBytes;
    if (complete && statusState.state === 'idle') {
      statusState.state = statusState.engineLoaded ? 'ready' : 'idle';
    }
  }

  const totalBytes = Math.max(1, statusState.totalBytes || TOTAL_EXPECTED_BYTES);
  const downloadedBytes = complete ? totalBytes : Math.min(totalBytes, statusState.downloadedBytes);
  const percent = complete ? 100 : Math.min(99.9, Number(((downloadedBytes / totalBytes) * 100).toFixed(1)));

  return {
    state: complete && statusState.engineLoaded ? 'ready' : statusState.state,
    files_ready: complete,
    engine_loaded: statusState.engineLoaded,
    repo: getJevHfRepo(),
    mirror_url: getJevMirrorEndpoints()[0],
    active_endpoint: statusState.activeEndpoint,
    model_dir: modelDir,
    current_file: statusState.currentFile,
    completed_files: statusState.completedFiles,
    total_files: statusState.totalFiles,
    downloaded_bytes: downloadedBytes,
    total_bytes: totalBytes,
    downloaded_mb: Number((downloadedBytes / (1024 * 1024)).toFixed(1)),
    total_mb: Number((totalBytes / (1024 * 1024)).toFixed(1)),
    percent,
    speed_bps: statusState.state === 'downloading' ? Math.round(statusState.speedBps) : 0,
    speed_mbps:
      statusState.state === 'downloading'
        ? Number((statusState.speedBps / (1024 * 1024)).toFixed(2))
        : 0,
    avg_speed_bps: statusState.state === 'downloading' ? Math.round(statusState.avgSpeedBps) : 0,
    avg_speed_mbps:
      statusState.state === 'downloading'
        ? Number((statusState.avgSpeedBps / (1024 * 1024)).toFixed(2))
        : 0,
    eta_seconds: statusState.state === 'downloading' ? statusState.etaSeconds : null,
    error: statusState.error,
    auto_download_enabled: String(process.env.JEV_AUTO_DOWNLOAD || '').toLowerCase() === 'true',
  };
}

function updateSpeedMetrics(newDownloadedBytes) {
  const now = Date.now();
  statusState.downloadedBytes = newDownloadedBytes;
  if (statusState.startedAt > 0) {
    const elapsedSec = Math.max(0.25, (now - statusState.startedAt) / 1000);
    const sessionDelta = Math.max(0, newDownloadedBytes - statusState.sessionStartBytes);
    statusState.avgSpeedBps = sessionDelta / elapsedSec;
  }
  if (!statusState.lastTickAt) {
    statusState.lastTickAt = now;
    statusState.lastTickBytes = newDownloadedBytes;
    return;
  }
  const dtMs = now - statusState.lastTickAt;
  if (dtMs >= 500) {
    const deltaBytes = Math.max(0, newDownloadedBytes - statusState.lastTickBytes);
    const instantSpeed = (deltaBytes * 1000) / dtMs;
    statusState.speedBps =
      statusState.speedBps > 0 ? statusState.speedBps * 0.65 + instantSpeed * 0.35 : instantSpeed;
    const remaining = Math.max(0, statusState.totalBytes - newDownloadedBytes);
    const effectiveBps =
      statusState.avgSpeedBps > 0 && statusState.speedBps > 0
        ? statusState.avgSpeedBps * 0.65 + statusState.speedBps * 0.35
        : Math.max(statusState.avgSpeedBps, statusState.speedBps);
    statusState.etaSeconds =
      effectiveBps > 1024 ? Math.ceil(remaining / effectiveBps) : null;
    statusState.lastTickAt = now;
    statusState.lastTickBytes = newDownloadedBytes;
  }
}

async function downloadSingleFileWithResume({
  endpoint,
  repo,
  fileItem,
  modelDir,
  baseCompletedBytes,
  outerSignal,
  logger,
}) {
  const finalPath = path.join(modelDir, fileItem.path);
  const partPath = `${finalPath}.part`;
  const url = `${endpoint}/${repo}/resolve/main/${fileItem.path}`;

  let existingBytes = 0;
  try {
    if (fs.existsSync(partPath)) {
      const st = fs.statSync(partPath);
      if (st.isFile() && st.size > 0) {
        existingBytes = st.size;
      }
    }
  } catch {
    existingBytes = 0;
  }

  const headers = {
    'User-Agent': 'CantonBiteDesktop/1.0 (+https://github.com/MengyaoLiao81192/CantonBiteADaywithLiu)',
  };
  if (existingBytes > 0) {
    headers.Range = `bytes=${existingBytes}-`;
  }

  const controller = new AbortController();
  const onOuterAbort = () => {
    const err = new Error('DOWNLOAD_CANCELLED');
    err.name = 'AbortError';
    controller.abort(err);
  };
  if (outerSignal?.aborted) {
    onOuterAbort();
  } else {
    outerSignal?.addEventListener('abort', onOuterAbort, { once: true });
  }
  let stallTimer = setTimeout(() => controller.abort(new Error('Connection timeout')), 45000);
  const resetStallTimer = () => {
    clearTimeout(stallTimer);
    stallTimer = setTimeout(() => controller.abort(new Error('Download stalled (45s)')), 45000);
  };

  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers,
      redirect: 'follow',
      signal: controller.signal,
    });

    if (resp.status === 416 && existingBytes > 0) {
      // Existing .part is already >= remote size; verify or restart cleanly
      if (existingBytes === fileItem.size) {
        fs.renameSync(partPath, finalPath);
        updateSpeedMetrics(baseCompletedBytes + existingBytes);
        return;
      }
      try {
        fs.unlinkSync(partPath);
      } catch {
        // ignore
      }
      throw new Error(`Range mismatch (HTTP 416) for ${fileItem.path}, retrying from byte 0`);
    }

    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status} ${resp.statusText} for ${url}`);
    }

    const isPartial = resp.status === 206 && existingBytes > 0;
    const startOffset = isPartial ? existingBytes : 0;
    const contentLengthHeader = Number(resp.headers.get('content-length') || 0);
    const expectedTotalForFile =
      contentLengthHeader > 0 ? startOffset + contentLengthHeader : fileItem.size;

    const writeStream = fs.createWriteStream(partPath, {
      flags: isPartial ? 'a' : 'w',
    });

    let writtenForFile = startOffset;
    const nodeStream = Readable.fromWeb(resp.body);

    await new Promise((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(stallTimer);
      };
      nodeStream.on('data', (chunk) => {
        resetStallTimer();
        writtenForFile += chunk.length;
        updateSpeedMetrics(baseCompletedBytes + Math.min(writtenForFile, fileItem.size));
      });
      nodeStream.on('error', (err) => {
        cleanup();
        writeStream.destroy();
        reject(err);
      });
      writeStream.on('error', (err) => {
        cleanup();
        nodeStream.destroy();
        reject(err);
      });
      writeStream.on('finish', () => {
        cleanup();
        resolve();
      });
      nodeStream.pipe(writeStream);
    });

    if (expectedTotalForFile > 0 && writtenForFile < expectedTotalForFile) {
      throw new Error(
        `Truncated download for ${fileItem.path}: got ${writtenForFile} / ${expectedTotalForFile} bytes`
      );
    }

    fs.renameSync(partPath, finalPath);
    if (typeof logger === 'function') {
      logger(
        `[jev-model] Downloaded ${fileItem.path} (${(writtenForFile / (1024 * 1024)).toFixed(2)} MB) via ${endpoint}`
      );
    }
  } finally {
    clearTimeout(stallTimer);
    outerSignal?.removeEventListener('abort', onOuterAbort);
  }
}

/**
 * Cancel any in-progress ONNX model download cleanly while keeping `.part` files for later resume.
 */
export async function cancelJevModelDownload() {
  if (activeAbortController) {
    const err = new Error('DOWNLOAD_CANCELLED');
    err.name = 'AbortError';
    activeAbortController.abort(err);
  }
  if (activeDownloadPromise) {
    try {
      await activeDownloadPromise;
    } catch {
      // ignore
    }
  }
  if (!isJevModelComplete()) {
    statusState.state = 'cancelled';
    statusState.currentFile = '';
    statusState.speedBps = 0;
    statusState.avgSpeedBps = 0;
    statusState.etaSeconds = null;
    statusState.error = null;
  }
  return getJevModelStatus();
}

/**
 * Ensure the full ONNX bundle exists locally, downloading from hf-mirror.com
 * (with automatic fallback to huggingface.co) and resuming partial files.
 */
export async function startJevModelDownload({ logger = console.log, preferredEndpoint = '' } = {}) {
  if (isTestEnv()) {
    return { ok: false, skipped: true, reason: 'test_env' };
  }

  const modelDir = resolveJevModelDir();
  if (isJevModelComplete(modelDir)) {
    statusState.completedFiles = JEV_MODEL_FILES.length;
    statusState.downloadedBytes = TOTAL_EXPECTED_BYTES;
    statusState.error = null;
    if (!statusState.engineLoaded) {
      for (const listener of readyListeners) {
        try {
          listener(modelDir);
        } catch {
          // ignore
        }
      }
    }
    return { ok: true, modelDir, cached: true };
  }

  const cleanPreferred = String(preferredEndpoint || '').trim().replace(/\/+$/, '');
  if (activeDownloadPromise) {
    if (cleanPreferred && cleanPreferred !== statusState.activeEndpoint) {
      await cancelJevModelDownload();
    } else {
      return activeDownloadPromise;
    }
  }

  const outerController = new AbortController();
  activeAbortController = outerController;

  activeDownloadPromise = (async () => {
    fs.mkdirSync(modelDir, { recursive: true });
    const repo = getJevHfRepo();
    const defaultEndpoints = getJevMirrorEndpoints();
    const endpoints = cleanPreferred
      ? [...new Set([cleanPreferred, ...defaultEndpoints])]
      : defaultEndpoints;

    const initialMeasure = measureLocalProgress(modelDir);
    statusState.state = 'downloading';
    statusState.error = null;
    statusState.startedAt = Date.now();
    statusState.sessionStartBytes = initialMeasure.downloadedBytes;
    statusState.downloadedBytes = initialMeasure.downloadedBytes;
    statusState.completedFiles = initialMeasure.completedFiles;
    statusState.lastTickAt = 0;
    statusState.speedBps = 0;
    statusState.avgSpeedBps = 0;
    statusState.etaSeconds = null;

    try {
      let completedBytesSoFar = 0;
      let completedCount = 0;

      for (const item of JEV_MODEL_FILES) {
        if (outerController.signal.aborted) {
          const abortErr = new Error('DOWNLOAD_CANCELLED');
          abortErr.name = 'AbortError';
          throw abortErr;
        }
        const finalPath = path.join(modelDir, item.path);
        if (fs.existsSync(finalPath)) {
          const st = fs.statSync(finalPath);
          if (st.isFile() && st.size > 0 && (item.size < 100 * 1024 || st.size >= Math.floor(item.size * 0.98))) {
            completedBytesSoFar += item.size;
            completedCount += 1;
            continue;
          }
        }

        statusState.currentFile = item.path;
        statusState.completedFiles = completedCount;

        let fileDownloaded = false;
        let lastErr = null;

        for (const endpoint of endpoints) {
          if (outerController.signal.aborted) {
            const abortErr = new Error('DOWNLOAD_CANCELLED');
            abortErr.name = 'AbortError';
            throw abortErr;
          }
          statusState.activeEndpoint = endpoint;
          for (let attempt = 1; attempt <= 3; attempt += 1) {
            if (outerController.signal.aborted) {
              const abortErr = new Error('DOWNLOAD_CANCELLED');
              abortErr.name = 'AbortError';
              throw abortErr;
            }
            try {
              await downloadSingleFileWithResume({
                endpoint,
                repo,
                fileItem: item,
                modelDir,
                baseCompletedBytes: completedBytesSoFar,
                outerSignal: outerController.signal,
                logger,
              });
              fileDownloaded = true;
              break;
            } catch (err) {
              if (outerController.signal.aborted || err?.name === 'AbortError') {
                throw err;
              }
              lastErr = err;
              if (typeof logger === 'function') {
                logger(
                  `[jev-model] Attempt ${attempt}/3 failed for ${item.path} on ${endpoint}: ${err?.message || err}`
                );
              }
              await new Promise((r) => setTimeout(r, attempt * 1500));
            }
          }
          if (fileDownloaded) break;
        }

        if (!fileDownloaded) {
          throw lastErr || new Error(`Failed to download ${item.path}`);
        }

        completedBytesSoFar += item.size;
        completedCount += 1;
        statusState.completedFiles = completedCount;
        statusState.downloadedBytes = completedBytesSoFar;
      }

      statusState.currentFile = '';
      statusState.completedFiles = JEV_MODEL_FILES.length;
      statusState.downloadedBytes = TOTAL_EXPECTED_BYTES;
      statusState.speedBps = 0;
      statusState.avgSpeedBps = 0;
      statusState.etaSeconds = 0;
      statusState.state = statusState.engineLoaded ? 'ready' : 'loading';
      statusState.error = null;

      if (typeof logger === 'function') {
        logger(`[jev-model] All ${JEV_MODEL_FILES.length} ONNX files ready at ${modelDir}`);
      }

      for (const listener of readyListeners) {
        try {
          listener(modelDir);
        } catch {
          // ignore
        }
      }

      return { ok: true, modelDir, cached: false };
    } catch (err) {
      if (outerController.signal.aborted || err?.name === 'AbortError') {
        statusState.state = 'cancelled';
        statusState.error = null;
        statusState.currentFile = '';
        statusState.speedBps = 0;
        statusState.avgSpeedBps = 0;
        statusState.etaSeconds = null;
        return { ok: false, cancelled: true };
      }
      statusState.state = 'error';
      statusState.error = err?.message || String(err);
      statusState.speedBps = 0;
      statusState.avgSpeedBps = 0;
      statusState.etaSeconds = null;
      if (typeof logger === 'function') {
        logger(`[jev-model] Download failed: ${statusState.error}`);
      }
      return { ok: false, error: statusState.error };
    } finally {
      activeDownloadPromise = null;
      if (activeAbortController === outerController) {
        activeAbortController = null;
      }
    }
  })();

  return activeDownloadPromise;
}
