import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import cors from 'cors';
import express from 'express';
import { loadEnv, getGameRoot } from './lib/env.js';
import zhihuRouter from './routes/zhihu.js';
import voiceRouter from './routes/voice.js';
import asrLabRouter from './routes/asrLab.js';
import { ensureMishearLogDir } from './lib/mishearLogger.js';
import { isJevModelComplete, startJevModelDownload } from './lib/jevModelManager.js';
import { warmupJevOnnxEngine } from './lib/jevOnnxEngine.js';

loadEnv();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp({ logger = console.log } = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Attach & log X-Player-Id for every API request (stateless visitor telemetry)
  app.use('/api/game', (req, res, next) => {
    const rawId = req.header('X-Player-Id');
    const playerId = rawId && rawId.trim() ? rawId.trim().slice(0, 64) : 'anonymous';
    req.playerId = playerId;
    res.setHeader('X-Player-Id', playerId);

    const start = Date.now();
    res.on('finish', () => {
      if (typeof logger === 'function') {
        const ms = Date.now() - start;
        logger(
          `[canton-bite] player=${playerId} ${req.method} ${req.originalUrl} -> ${res.statusCode} (${ms}ms)`
        );
      }
    });
    next();
  });

  // Health check endpoint
  app.get('/api/game/health', (req, res) => {
    const zhihuLive =
      String(process.env.ZHIHU_LIVE_ENABLED || '').toLowerCase() === 'true' &&
      Boolean((process.env.ZHIHU_ACCESS_SECRET || '').trim());
    const voiceLive = Boolean(
      (process.env.VOICE_LLM_API_KEY || '').trim() &&
      (process.env.VOICE_LLM_BASE_URL || '').trim()
    );
    const dashscopeAsr = Boolean((process.env.DASHSCOPE_API_KEY || '').trim());

    res.json({
      ok: true,
      service: 'canton-bite-game-server',
      player_id: req.playerId,
      stateless: true,
      zhihu_live_enabled: zhihuLive,
      voice_llm_configured: voiceLive,
      dashscope_asr_configured: dashscopeAsr,
      timestamp: new Date().toISOString(),
    });
  });

  // Game API routes
  app.use('/api/game', zhihuRouter);
  app.use('/api/game', voiceRouter);

  // Domestic ASR API comparison lab routes & standalone test pages
  app.use('/api/asr-lab', asrLabRouter);
  const asrLabHtmlPath = path.resolve(__dirname, 'public', 'asr-lab.html');
  app.get(['/asr-lab', '/asr-lab.html'], (_req, res, next) => {
    if (fs.existsSync(asrLabHtmlPath)) {
      return res.sendFile(asrLabHtmlPath);
    }
    return next();
  });
  const svLabHtmlPath = path.resolve(__dirname, 'public', 'sensevoice-lab.html');
  app.get(['/sensevoice-lab', '/sensevoice-lab.html'], (_req, res, next) => {
    if (fs.existsSync(svLabHtmlPath)) {
      return res.sendFile(svLabHtmlPath);
    }
    return next();
  });
  const jevFtHtmlPath = path.resolve(__dirname, 'public', 'jev-ft-lab.html');
  app.get(['/jev-ft-lab', '/jev-ft-lab.html'], (_req, res, next) => {
    if (fs.existsSync(jevFtHtmlPath)) {
      return res.sendFile(jevFtHtmlPath);
    }
    return next();
  });

  // Unknown /api/game/* route -> JSON 404
  app.use('/api/game', (_req, res) => {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Game API endpoint not found.' });
  });

  // Serve built frontend statically if ../web/dist exists (AiWorks single-container deploy)
  const webDistDir = path.resolve(__dirname, '..', 'web', 'dist');
  const indexHtmlPath = path.join(webDistDir, 'index.html');
  if (fs.existsSync(webDistDir)) {
    app.use(express.static(webDistDir));
    app.get(/^(?!\/api\/).*/, (_req, res, next) => {
      if (fs.existsSync(indexHtmlPath)) {
        return res.sendFile(indexHtmlPath);
      }
      return next();
    });
  }

  // Global JSON error handler (handles multer limits & malformed JSON cleanly)
  app.use((err, _req, res, _next) => {
    if (err?.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        error: 'AUDIO_TOO_LARGE',
        message: 'Uploaded audio file exceeds 10 MB limit.',
      });
    }
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({
        error: 'INVALID_JSON',
        message: 'Request body must be valid JSON.',
      });
    }
    const status = Number(err?.status) || 500;
    return res.status(status).json({
      error: 'INTERNAL_ERROR',
      message: err?.message || 'Unexpected server error.',
    });
  });

  // In non-test mode, auto-warm local ONNX engine if cached, or auto-download via hf-mirror.com when enabled
  const isTest =
    process.env.NODE_ENV === 'test' ||
    Boolean(process.env.NODE_TEST_CONTEXT) ||
    process.execArgv.includes('--test') ||
    process.argv.some((a) => String(a).endsWith('.test.js'));
  if (!isTest) {
    if (isJevModelComplete()) {
      warmupJevOnnxEngine({ logger }).catch(() => {});
    } else if (String(process.env.JEV_AUTO_DOWNLOAD || '').toLowerCase() === 'true') {
      startJevModelDownload({ logger }).catch(() => {});
    }
  }

  return app;
}

const isMainModule =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  const port = Number(process.env.PORT || 3001);
  if (process.env.DISABLE_MISHEAR_LOG !== 'true') {
    try {
      ensureMishearLogDir();
    } catch (err) {
      console.warn('[canton-bite] Skipping mishear log dir init:', err?.message || err);
    }
  }
  const app = createApp();
  const webDistDir = path.join(getGameRoot(), 'web', 'dist');

  app.listen(port, () => {
    console.log(`[canton-bite] Stateless game server listening on http://127.0.0.1:${port}`);
    console.log(
      `[canton-bite] Static frontend (../web/dist): ${fs.existsSync(webDistDir) ? 'ENABLED' : 'not built yet (API-only mode)'}`
    );
  });
}
