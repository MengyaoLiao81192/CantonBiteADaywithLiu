const { app, BrowserWindow, session, systemPreferences, shell, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const { pathToFileURL } = require('node:url');

// Allow BGM & Cantonese voicebank playback without extra autoplay friction
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

let mainWindow = null;
let serverHandle = null;
let cancelJevDownloadOnQuit = null;

function resolveGameRoot() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'game');
  }
  return path.resolve(__dirname, '..');
}

function loadOptionalEnvFiles(gameRoot) {
  const candidates = [
    path.join(app.getPath('userData'), '.env'),
    path.join(gameRoot, '.env'),
    path.resolve(gameRoot, '..', '.env'),
  ];
  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    try {
      const raw = fs.readFileSync(envPath, 'utf8');
      for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const idx = trimmed.indexOf('=');
        if (idx <= 0) continue;
        const k = trimmed.slice(0, idx).trim();
        let v = trimmed.slice(idx + 1).trim();
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
          v = v.slice(1, -1);
        }
        if (k && process.env[k] === undefined) {
          process.env[k] = v;
        }
      }
    } catch {
      // ignore malformed optional env
    }
  }
}

async function startEmbeddedServer(gameRoot) {
  if (app.isPackaged) {
    process.env.DISABLE_MISHEAR_LOG = 'true';
  }
  loadOptionalEnvFiles(gameRoot);

  // Configure built-in ONNXRuntime Jev engine cache & automatic hf-mirror.com download
  const defaultModelDir = path.join(app.getPath('userData'), 'models', 'jev-finetuned-onnx');
  if (!process.env.JEV_ONNX_DIR) {
    process.env.JEV_ONNX_DIR = defaultModelDir;
  }
  if (!process.env.JEV_HF_MIRROR && !process.env.HF_ENDPOINT) {
    process.env.JEV_HF_MIRROR = 'https://hf-mirror.com';
  }
  if (!process.env.JEV_HF_REPO) {
    process.env.JEV_HF_REPO = 'ViolaStuart/canton-bite-jev-finetuned-onnx';
  }
  if (process.env.JEV_AUTO_DOWNLOAD === undefined) {
    process.env.JEV_AUTO_DOWNLOAD = 'true';
  }

  const serverEntry = path.join(gameRoot, 'server', 'index.js');
  const mod = await import(pathToFileURL(serverEntry).href);
  try {
    const modelMgrEntry = path.join(gameRoot, 'server', 'lib', 'jevModelManager.js');
    const modelMgrMod = await import(pathToFileURL(modelMgrEntry).href);
    cancelJevDownloadOnQuit = () => modelMgrMod.cancelJevModelDownload();
  } catch {
    cancelJevDownloadOnQuit = null;
  }
  const expressApp = mod.createApp({
    logger: (msg) => console.log('[electron-server]', msg),
  });

  // Bind to 127.0.0.1 (Secure Context in Chromium so getUserMedia microphone works!)
  const tryListen = (port) =>
    new Promise((resolve, reject) => {
      const srv = http.createServer(expressApp);
      srv.once('error', (err) => reject(err));
      srv.listen(port, '127.0.0.1', () => {
        const addr = srv.address();
        resolve({ server: srv, port: typeof addr === 'object' && addr ? addr.port : port });
      });
    });

  try {
    return await tryListen(3001);
  } catch {
    return await tryListen(0);
  }
}

async function createMainWindow(url) {
  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    title: '揾食广东：刘看山的一天 · Canton Bite',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: '#2a1c13',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (process.platform === 'darwin' && app.dock && fs.existsSync(iconPath)) {
    try {
      app.dock.setIcon(iconPath);
    } catch {
      // ignore
    }
  }

  mainWindow.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
    if (targetUrl.startsWith('http://') || targetUrl.startsWith('https://')) {
      shell.openExternal(targetUrl);
    }
    return { action: 'deny' };
  });

  await mainWindow.loadURL(url);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  // Grant microphone & audio capture permissions automatically inside the desktop app
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    if (permission === 'media' || permission === 'audioCapture' || permission === 'microphone') {
      return callback(true);
    }
    return callback(false);
  });

  session.defaultSession.setPermissionCheckHandler((_wc, permission) => {
    if (permission === 'media' || permission === 'audioCapture' || permission === 'microphone') {
      return true;
    }
    return false;
  });

  if (process.platform === 'darwin' && systemPreferences.askForMediaAccess) {
    try {
      await systemPreferences.askForMediaAccess('microphone');
    } catch {
      // ignore if headless / denied
    }
  }

  try {
    const gameRoot = resolveGameRoot();
    const started = await startEmbeddedServer(gameRoot);
    serverHandle = started.server;
    const appUrl = `http://127.0.0.1:${started.port}/`;
    console.log(`[canton-bite-electron] Game ready at ${appUrl} (root=${gameRoot})`);
    await createMainWindow(appUrl);
  } catch (err) {
    console.error('[canton-bite-electron] Startup failed:', err);
    dialog.showErrorBox('启动失败', `游戏内置服务启动失败：${err && err.message ? err.message : String(err)}`);
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (typeof cancelJevDownloadOnQuit === 'function') {
    try {
      void cancelJevDownloadOnQuit();
    } catch {
      // ignore
    }
  }
  if (serverHandle) {
    try {
      serverHandle.close();
    } catch {
      // ignore
    }
    serverHandle = null;
  }
  app.quit();
});
