import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import {
  isJevModelComplete,
  onJevModelReady,
  resolveJevModelDir,
  setJevEngineLoadedState,
} from './jevModelManager.js';

const SYSTEM_PROMPT = 'You are an audio decision model. Base each answer on the supplied audio.';
const DECISION_TOKEN = '<decide>';
const N_FFT = 400;
const HOP_LENGTH = 160;
const N_BINS = N_FFT / 2 + 1; // 201
const N_MELS = 128;

// Exact 27-entry game vocab mirrored from scripts/jev_onnx_server.py & scripts/jev_ft_server.py
const VOCAB = {
  C1_01: ['虾饺', 'haa1 gaau2', ['下饺子', '水饺', '煮饺子'], ['吓跑', '傻狗']],
  C1_02: ['烧卖', 'siu1 maai2', ['收麦', '割麦', '收麦子'], ['小卖', '烧麦子']],
  C1_03: ['叉烧包', 'caa1 siu1 baau1', ['擦扫把', '叉扫把', '扫把'], ['可数簿', '差少包']],
  C1_04: ['饮茶', 'jam2 caa4', ['阴查', '暗查', '查案'], ['引查', '音差']],
  C1_05: ['唔该', 'm4 goi1', ['锅盖', '五盖', '大锅盖'], ['唔改', '唔够']],
  C1_06: ['艇仔粥', 'teng5 zai2 zuk1', ['停在竹', '停仔竹', '听载猪'], ['挺在竹', '亭仔粥']],
  C1_07: ['肠粉', 'coeng4 fan2', ['唱粉', '长粉', '墙粉'], ['成分', '常粉']],
  C1_08: ['马蹄糕', 'maa5 tai4 gou1', ['马踢高', '马跳高', '麻踢高'], ['马蹄锅', '麻提锅']],
  C2_01: ['老细', 'lou5 sai3', ['两蚊', '两块', '二蚊'], ['凉粉', '亮蚊']],
  C2_01B: ['靓仔', 'leng3 zai2', ['两蚊', '冷仔'], ['凉粉', '亮仔']],
  C2_01G: ['靓女', 'leng3 neoi2', ['凉粉', '冷女'], ['两蚊', '令女']],
  C2_02: ['几多钱', 'gei2 do1 cin2', ['鸡多前', '鸡多钱', '好多鸡'], ['几多鸡', '记多钱']],
  C2_03: ['平啲啦', 'peng4 di1 laa1', ['拼低啦', '平底啦', '瓶底啦'], ['游客价', '平地啦']],
  C2_04: ['叉烧饭', 'caa1 siu1 faan6', ['插手翻', '叉手翻', '掀案板'], ['差少饭', '茶烧饭']],
  C2_05: ['搭条葱', 'daap3 tiu4 cung1', ['打条虫', '大条虫', '打虫'], ['抓虫', '答条葱']],
  C3_01: ['鸡骨草', 'gai1 gwat1 cou2', ['鸡屁股草', '鸡屁股', '鸡股草'], ['鸡骨头', '街骨草']],
  C3_02: ['罗汉果', 'lo4 hon3 gwo2', ['罗汉锅', '大铁锅', '铁锅'], ['落汉锅', '老汗果']],
  C3_03: ['菊花茶', 'guk1 faa1 caa4', ['焗花蟹', '菊花蟹', '花蟹'], ['局花蟹', '谷花茶']],
  C3_04: ['大火', 'daai6 fo2', ['带货', '直播带货', '卖货'], ['代货', '大伙']],
  C3_05: ['细火', 'sai3 fo2', ['喷火火山', '火山', '爆火'], ['晒火', '洗火']],
  C3_06: ['夏枯草', 'haa6 fu1 cou2', ['吓哭草', '下苦草', '虾哭草'], ['吓哭', '夏苦草']],
  C3_07: ['桑叶', 'song1 jip6', ['双页', '伤叶'], ['桑树', '松叶']],
  C3_08: ['木棉花', 'muk6 min4 faa1', ['没棉花', '塞棉花', '目瞪花'], ['没棉', '木棉草']],
  C3_09: ['鸡蛋花', 'gai1 daan2 faa1', ['鸡蛋炒', '街蛋花'], ['鸡旦花', '鸡蛋茶']],
  C3_10: ['金银花', 'gam1 ngan4 faa1', ['金银财', '甘银花'], ['金鱼花', '金银草']],
  C3_11: ['湿气重', 'sap1 hei3 cung5', ['生气重', '十气重'], ['湿气虫', '实气重']],
  C3_12: ['上火', 'soeng5 fo2', ['上网', '下火'], ['商货', '上货']],
};

const C2_01_ALIASES = {
  靓仔: ['靓仔', 'leng3 zai2'],
  靚仔: ['靓仔', 'leng3 zai2'],
  靓女: ['靓女', 'leng3 neoi2'],
  靚女: ['靓女', 'leng3 neoi2'],
  恭喜发财: ['恭喜发财', 'gung1 hei2 faat3 coi4'],
  老细: ['老细', 'lou5 sai3'],
  老細: ['老细', 'lou5 sai3'],
  老板: ['老细', 'lou5 sai3'],
};

let cachedDftTables = null;

function getDftTables() {
  if (cachedDftTables) return cachedDftTables;
  const hann = new Float32Array(N_FFT);
  for (let n = 0; n < N_FFT; n += 1) {
    // Periodic Hann window matching torch.hann_window(400)
    hann[n] = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / N_FFT);
  }
  const cosTable = new Float32Array(N_BINS * N_FFT);
  const sinTable = new Float32Array(N_BINS * N_FFT);
  for (let k = 0; k < N_BINS; k += 1) {
    const base = k * N_FFT;
    const factor = (2 * Math.PI * k) / N_FFT;
    for (let n = 0; n < N_FFT; n += 1) {
      const angle = factor * n;
      cosTable[base + n] = Math.cos(angle);
      sinTable[base + n] = Math.sin(angle);
    }
  }
  cachedDftTables = { hann, cosTable, sinTable };
  return cachedDftTables;
}

/**
 * Zero-dependency reader for NumPy .npz archive -> Float32Array (e.g. mel_128.npy).
 */
export function loadMelFiltersFromNpz(npzPath, arrayName = 'mel_128.npy') {
  const buf = fs.readFileSync(npzPath);
  // Locate End of Central Directory (EOCD) signature 0x06054b50
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error(`Invalid .npz (ZIP) archive: ${npzPath}`);
  }
  const cdEntries = buf.readUInt16LE(eocdOffset + 10);
  let cdOffset = buf.readUInt32LE(eocdOffset + 16);

  let npyBuffer = null;
  for (let idx = 0; idx < cdEntries; idx += 1) {
    if (buf.readUInt32LE(cdOffset) !== 0x02014b50) {
      throw new Error('Corrupt ZIP central directory in mel_filters.npz');
    }
    const compressionMethod = buf.readUInt16LE(cdOffset + 10);
    const compressedSize = buf.readUInt32LE(cdOffset + 20);
    const nameLen = buf.readUInt16LE(cdOffset + 28);
    const extraLen = buf.readUInt16LE(cdOffset + 30);
    const commentLen = buf.readUInt16LE(cdOffset + 32);
    const localHeaderOffset = buf.readUInt32LE(cdOffset + 42);
    const entryName = buf.toString('utf8', cdOffset + 46, cdOffset + 46 + nameLen);

    if (entryName === arrayName) {
      if (buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
        throw new Error(`Corrupt ZIP local header for ${arrayName}`);
      }
      const localNameLen = buf.readUInt16LE(localHeaderOffset + 26);
      const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const rawSlice = buf.subarray(dataStart, dataStart + compressedSize);
      if (compressionMethod === 0) {
        npyBuffer = Buffer.from(rawSlice);
      } else if (compressionMethod === 8) {
        npyBuffer = zlib.inflateRawSync(rawSlice);
      } else {
        throw new Error(`Unsupported ZIP compression method ${compressionMethod}`);
      }
      break;
    }
    cdOffset += 46 + nameLen + extraLen + commentLen;
  }

  if (!npyBuffer) {
    throw new Error(`Entry ${arrayName} not found in ${npzPath}`);
  }

  // Parse NumPy .npy format (\x93NUMPY)
  if (
    npyBuffer[0] !== 0x93 ||
    npyBuffer.toString('ascii', 1, 6) !== 'NUMPY'
  ) {
    throw new Error(`Invalid .npy header for ${arrayName}`);
  }
  const major = npyBuffer[6];
  const headerLen = major === 1 ? npyBuffer.readUInt16LE(8) : npyBuffer.readUInt32LE(8);
  const headerStart = major === 1 ? 10 : 12;
  const headerText = npyBuffer.toString('ascii', headerStart, headerStart + headerLen);
  const dataOffset = headerStart + headerLen;

  const descrMatch = headerText.match(/'descr'\s*:\s*'([^']+)'/);
  const shapeMatch = headerText.match(/'shape'\s*:\s*\(([^)]+)\)/);
  if (!descrMatch || !shapeMatch) {
    throw new Error(`Unparseable .npy header: ${headerText}`);
  }
  const descr = descrMatch[1];
  const dims = shapeMatch[1]
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => Number(s));
  const totalCount = dims.reduce((a, b) => a * b, 1);

  const out = new Float32Array(totalCount);
  if (descr === '<f4') {
    for (let i = 0; i < totalCount; i += 1) {
      out[i] = npyBuffer.readFloatLE(dataOffset + i * 4);
    }
  } else if (descr === '<f8') {
    for (let i = 0; i < totalCount; i += 1) {
      out[i] = npyBuffer.readDoubleLE(dataOffset + i * 8);
    }
  } else {
    throw new Error(`Unsupported .npy dtype ${descr}`);
  }

  return { data: out, shape: dims };
}

/**
 * Decode RIFF WAVE buffer (16/24/32-bit PCM or 32-bit float) to 16kHz mono Float32Array.
 * Falls back to ffmpeg CLI only if the input is compressed (webm/mp3/m4a).
 */
export function decodeAudioTo16kMono(rawBytes) {
  let wavBuf = rawBytes;
  const isWav =
    Buffer.isBuffer(rawBytes) &&
    rawBytes.length >= 44 &&
    rawBytes.toString('ascii', 0, 4) === 'RIFF' &&
    rawBytes.toString('ascii', 8, 12) === 'WAVE';

  if (!isWav) {
    const ff = spawnSync(
      'ffmpeg',
      ['-y', '-loglevel', 'error', '-i', 'pipe:0', '-ar', '16000', '-ac', '1', '-f', 'wav', 'pipe:1'],
      { input: rawBytes, maxBuffer: 32 * 1024 * 1024 }
    );
    if (ff.status !== 0 || !ff.stdout || ff.stdout.length < 44) {
      throw new Error('Audio is not PCM WAV and ffmpeg is unavailable to transcode');
    }
    wavBuf = ff.stdout;
  }

  let offset = 12;
  let audioFormat = 1;
  let numChannels = 1;
  let sampleRate = 16000;
  let bitsPerSample = 16;
  let dataStart = -1;
  let dataSize = 0;

  while (offset + 8 <= wavBuf.length) {
    const chunkId = wavBuf.toString('ascii', offset, offset + 4);
    const chunkSize = wavBuf.readUInt32LE(offset + 4);
    const bodyOffset = offset + 8;
    if (chunkId === 'fmt ') {
      audioFormat = wavBuf.readUInt16LE(bodyOffset);
      numChannels = wavBuf.readUInt16LE(bodyOffset + 2);
      sampleRate = wavBuf.readUInt32LE(bodyOffset + 4);
      bitsPerSample = wavBuf.readUInt16LE(bodyOffset + 14);
    } else if (chunkId === 'data') {
      dataStart = bodyOffset;
      dataSize = Math.min(chunkSize, wavBuf.length - bodyOffset);
      break;
    }
    offset = bodyOffset + chunkSize + (chunkSize % 2);
  }

  if (dataStart < 0 || dataSize <= 0) {
    throw new Error('WAV missing data chunk');
  }

  const bytesPerSample = bitsPerSample / 8;
  const frameStride = bytesPerSample * numChannels;
  const numFrames = Math.floor(dataSize / frameStride);
  const mono = new Float32Array(numFrames);

  for (let i = 0; i < numFrames; i += 1) {
    let sum = 0;
    const framePos = dataStart + i * frameStride;
    for (let ch = 0; ch < numChannels; ch += 1) {
      const p = framePos + ch * bytesPerSample;
      let val = 0;
      if (audioFormat === 3 && bitsPerSample === 32) {
        val = wavBuf.readFloatLE(p);
      } else if (bitsPerSample === 16) {
        val = wavBuf.readInt16LE(p) / 32768.0;
      } else if (bitsPerSample === 24) {
        let s = wavBuf[p] | (wavBuf[p + 1] << 8) | (wavBuf[p + 2] << 16);
        if (s & 0x800000) s |= ~0xffffff;
        val = s / 8388608.0;
      } else if (bitsPerSample === 32) {
        val = wavBuf.readInt32LE(p) / 2147483648.0;
      } else {
        val = (wavBuf[p] - 128) / 128.0;
      }
      sum += val;
    }
    mono[i] = sum / numChannels;
  }

  let samples = mono;
  if (sampleRate !== 16000 && mono.length > 1) {
    const ratio = sampleRate / 16000;
    const outLen = Math.max(1, Math.round(mono.length / ratio));
    const resampled = new Float32Array(outLen);
    for (let i = 0; i < outLen; i += 1) {
      const srcIdx = i * ratio;
      const i0 = Math.min(mono.length - 1, Math.floor(srcIdx));
      const i1 = Math.min(mono.length - 1, i0 + 1);
      const frac = srcIdx - i0;
      resampled[i] = mono[i0] * (1 - frac) + mono[i1] * frac;
    }
    samples = resampled;
  }

  let sqSum = 0;
  for (let i = 0; i < samples.length; i += 1) {
    sqSum += samples[i] * samples[i];
  }
  const rms = samples.length > 0 ? Math.sqrt(sqSum / samples.length) : 0;
  const duration = samples.length / 16000;
  return { samples, rms, duration };
}

/**
 * Exact Whisper log-mel spectrogram matching FunASR WhisperFrontend:
 *   torch.stft(audio, n_fft=400, hop_length=160, window=hann_window(400), center=True, pad_mode='reflect')
 *   magnitudes = stft[..., :-1].abs() ** 2
 *   mel_spec = filters @ magnitudes
 *   log_spec = clamp(mel_spec, 1e-10).log10()
 *   log_spec = maximum(log_spec, max(log_spec) - 8.0)
 *   log_spec = (log_spec + 4.0) / 4.0
 * Returns transposed Float32Array of shape [numFrames, 128].
 */
export function computeWhisperLogMel(samples, melFilters128) {
  const { hann, cosTable, sinTable } = getDftTables();
  const L = samples.length;
  const numFrames = Math.floor(L / HOP_LENGTH);
  if (numFrames <= 0) {
    return { features: new Float32Array(0), numFrames: 0 };
  }

  const pad = N_FFT / 2; // 200
  const padded = new Float32Array(L + 2 * pad);
  // Reflect pad left
  for (let i = 0; i < pad; i += 1) {
    const src = L > 1 ? Math.min(L - 1, Math.abs(pad - i)) : 0;
    padded[i] = samples[src];
  }
  padded.set(samples, pad);
  // Reflect pad right
  for (let i = 0; i < pad; i += 1) {
    const src = L > 1 ? Math.max(0, L - 2 - i) : 0;
    padded[pad + L + i] = samples[src];
  }

  const out = new Float32Array(numFrames * N_MELS);
  const windowed = new Float32Array(N_FFT);
  const power = new Float32Array(N_BINS);
  let maxLog = -Infinity;

  for (let t = 0; t < numFrames; t += 1) {
    const frameStart = t * HOP_LENGTH;
    for (let n = 0; n < N_FFT; n += 1) {
      windowed[n] = padded[frameStart + n] * hann[n];
    }

    // Real DFT for bins k = 0..200
    for (let k = 0; k < N_BINS; k += 1) {
      const base = k * N_FFT;
      let re = 0;
      let im = 0;
      for (let n = 0; n < N_FFT; n += 1) {
        const x = windowed[n];
        re += x * cosTable[base + n];
        im -= x * sinTable[base + n];
      }
      power[k] = re * re + im * im;
    }

    // Project onto 128 mel bins -> log10
    const rowOffset = t * N_MELS;
    for (let m = 0; m < N_MELS; m += 1) {
      const fBase = m * N_BINS;
      let sum = 0;
      for (let k = 0; k < N_BINS; k += 1) {
        sum += melFilters128[fBase + k] * power[k];
      }
      const logVal = Math.log10(sum > 1e-10 ? sum : 1e-10);
      out[rowOffset + m] = logVal;
      if (logVal > maxLog) maxLog = logVal;
    }
  }

  const minFloor = maxLog - 8.0;
  for (let i = 0; i < out.length; i += 1) {
    const clamped = out[i] < minFloor ? minFloor : out[i];
    out[i] = (clamped + 4.0) / 4.0;
  }

  return { features: out, numFrames };
}

function sigmoid(x) {
  return 1 / (1 + Math.exp(-x));
}

function softmax(vals) {
  let maxV = -Infinity;
  for (const v of vals) {
    if (v > maxV) maxV = v;
  }
  const exps = vals.map((v) => Math.exp(v - maxV));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
}

function resolveTarget(targetCardId, targetWord = '', jyutping = '') {
  const entry = VOCAB[targetCardId];
  const trimmedWord = String(targetWord || '').trim();
  if (targetCardId === 'C2_01' && C2_01_ALIASES[trimmedWord]) {
    const [w, jp] = C2_01_ALIASES[trimmedWord];
    const m1 = entry ? entry[2] : ['两蚊'];
    const m2 = entry ? entry[3] : ['凉粉'];
    return { word: w, jp, m1, m2 };
  }
  if (entry) {
    return { word: entry[0], jp: entry[1], m1: entry[2], m2: entry[3] };
  }
  const cleanWord = trimmedWord || targetCardId;
  const cleanJp = String(jyutping || '').trim() || cleanWord;
  return { word: cleanWord, jp: cleanJp, m1: [], m2: [] };
}

class JevNodeOnnxEngine {
  constructor() {
    this.ort = null;
    this.tokenizer = null;
    this.melFilters = null;
    this.manifest = {};
    this.config = {};
    this.windowSize = 6000;
    this.audioDownsample = 16;
    this.hiddenSize = 1024;
    this.decisionTokenId = 248066;
    this.sessAudio = null;
    this.sessEmbed = null;
    this.sessDec = null;
    this.modelDir = null;
    this.loadSeconds = 0;
    this.loadingPromise = null;
    this.queue = Promise.resolve();
  }

  isLoaded() {
    return Boolean(this.sessAudio && this.sessEmbed && this.sessDec && this.tokenizer);
  }

  async ensureLoaded({ logger = console.log } = {}) {
    if (this.isLoaded()) return true;
    if (this.loadingPromise) return this.loadingPromise;

    const modelDir = resolveJevModelDir();
    if (!isJevModelComplete(modelDir)) {
      return false;
    }

    this.loadingPromise = (async () => {
      const t0 = Date.now();
      setJevEngineLoadedState({ loading: true, loaded: false });
      try {
        const ortMod = await import('onnxruntime-node');
        const ort = ortMod.default || ortMod;
        const { Tokenizer } = await import('@huggingface/tokenizers');

        const manifestPath = path.join(modelDir, 'export_manifest.json');
        const configPath = path.join(modelDir, 'config.json');
        this.manifest = fs.existsSync(manifestPath)
          ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
          : {};
        this.config = fs.existsSync(configPath)
          ? JSON.parse(fs.readFileSync(configPath, 'utf8'))
          : {};

        const audioCfg = this.config.audio_config || this.manifest.audio_config || {};
        this.windowSize = Number(audioCfg.window_size || 6000);
        this.audioDownsample = 4 * Number(audioCfg.adaptor_downsample_rate || 4);
        this.hiddenSize = Number(this.config.hidden_size || this.manifest.hidden_size || 1024);

        const tokenizerJson = JSON.parse(
          fs.readFileSync(path.join(modelDir, 'tokenizer.json'), 'utf8')
        );
        const tokenizerConfig = JSON.parse(
          fs.readFileSync(path.join(modelDir, 'tokenizer_config.json'), 'utf8')
        );
        // Merge any extra added tokens from tokenizer_config.json (e.g. <|audio_start|> = 248070,
        // <|audio_end|> = 248071) that transformers AutoTokenizer loads from added_tokens_decoder
        if (tokenizerConfig?.added_tokens_decoder && typeof tokenizerConfig.added_tokens_decoder === 'object') {
          if (!Array.isArray(tokenizerJson.added_tokens)) {
            tokenizerJson.added_tokens = [];
          }
          const existingIds = new Set(tokenizerJson.added_tokens.map((t) => t.id));
          for (const [idStr, meta] of Object.entries(tokenizerConfig.added_tokens_decoder)) {
            const id = Number(idStr);
            if (!Number.isInteger(id) || existingIds.has(id) || !meta?.content) continue;
            tokenizerJson.added_tokens.push({
              id,
              content: meta.content,
              single_word: Boolean(meta.single_word),
              lstrip: Boolean(meta.lstrip),
              rstrip: Boolean(meta.rstrip),
              normalized: Boolean(meta.normalized),
              special: Boolean(meta.special),
            });
            existingIds.add(id);
          }
          tokenizerJson.added_tokens.sort((a, b) => a.id - b.id);
        }
        this.tokenizer = new Tokenizer(tokenizerJson, tokenizerConfig);

        const decideIds = this.tokenizer.encode(DECISION_TOKEN, { add_special_tokens: false }).ids;
        if (!Array.isArray(decideIds) || decideIds.length !== 1) {
          throw new Error(`Expected ${DECISION_TOKEN} to encode to 1 token, got ${JSON.stringify(decideIds)}`);
        }
        this.decisionTokenId = decideIds[0];

        const mel = loadMelFiltersFromNpz(path.join(modelDir, 'mel_filters.npz'), 'mel_128.npy');
        this.melFilters = mel.data;

        const sessionOptions = {
          executionProviders: ['cpu'],
          graphOptimizationLevel: 'all',
        };

        this.ort = ort;
        this.sessAudio = await ort.InferenceSession.create(
          path.join(modelDir, 'jev_audio_encoder.onnx'),
          sessionOptions
        );
        this.sessEmbed = await ort.InferenceSession.create(
          path.join(modelDir, 'jev_text_embed.onnx'),
          sessionOptions
        );
        this.sessDec = await ort.InferenceSession.create(
          path.join(modelDir, 'jev_decoder_heads.onnx'),
          sessionOptions
        );

        this.modelDir = modelDir;
        this.loadSeconds = Number(((Date.now() - t0) / 1000).toFixed(2));
        setJevEngineLoadedState({ loading: false, loaded: true });

        if (typeof logger === 'function') {
          logger(
            `[jev-onnx-node] Loaded ONNX bundle from ${modelDir} in ${this.loadSeconds}s (providers=['cpu'])`
          );
        }
        return true;
      } catch (err) {
        setJevEngineLoadedState({ loading: false, loaded: false, error: err?.message || String(err) });
        if (typeof logger === 'function') {
          logger(`[jev-onnx-node] Failed to load ONNX engine: ${err?.message || err}`);
        }
        return false;
      } finally {
        this.loadingPromise = null;
      }
    })();

    return this.loadingPromise;
  }

  _audioTokenCount(frames) {
    const rate = this.audioDownsample;
    const windows = Math.floor(frames / this.windowSize);
    const tail = frames % this.windowSize;
    return (
      windows * Math.floor((this.windowSize + rate - 1) / rate) +
      Math.floor((tail + rate - 1) / rate)
    );
  }

  _buildPromptTokenIds({ task, question, criteria, audioTokenCount }) {
    const requestObj = {
      state: { audio: [{ id: 'audio_0', role: 'input' }] },
      model: 'qwen-audio-jev',
      questions: {
        q1: {
          type: task,
          instructions: question,
          criteria,
        },
      },
    };
    const systemContent = `${SYSTEM_PROMPT}\n\n${JSON.stringify(requestObj)}`;
    const encode = (text) => this.tokenizer.encode(text, { add_special_tokens: false }).ids;

    const inputIds = [
      ...encode(`<|im_start|>system\n${systemContent}<|im_end|>\n`),
      ...encode('<|im_start|>user\n'),
      ...encode('<|audio_start|>'),
    ];
    const featureBeg = inputIds.length;
    for (let i = 0; i < audioTokenCount; i += 1) {
      inputIds.push(0);
    }
    inputIds.push(...encode(`<|audio_end|>${DECISION_TOKEN}`));

    if (inputIds[inputIds.length - 1] !== this.decisionTokenId) {
      throw new Error(
        `Decision token mismatch: last token ${inputIds[inputIds.length - 1]} !== ${this.decisionTokenId}`
      );
    }
    return { inputIds, featureBeg };
  }

  async _encodeAudioFeatures(features, numFrames) {
    const ort = this.ort;
    const chunks = [];
    let totalTokens = 0;

    for (let start = 0; start < numFrames; start += this.windowSize) {
      const segFrames = Math.min(this.windowSize, numFrames - start);
      const segData = features.subarray(start * N_MELS, (start + segFrames) * N_MELS);
      const speechTensor = new ort.Tensor('float32', segData, [1, segFrames, N_MELS]);
      const lenTensor = new ort.Tensor('int64', BigInt64Array.from([BigInt(segFrames)]), [1]);

      const audioOut = await this.sessAudio.run({
        speech: speechTensor,
        speech_lengths: lenTensor,
      });
      const outNames = this.sessAudio.outputNames;
      const embTensor = audioOut[outNames[0]];
      const outLenTensor = audioOut[outNames[1]];
      const outTokens = Number(outLenTensor.data[0]);
      const slice = embTensor.data.subarray(0, outTokens * this.hiddenSize);
      chunks.push(new Float32Array(slice));
      totalTokens += outTokens;
    }

    const merged = new Float32Array(totalTokens * this.hiddenSize);
    let writeOffset = 0;
    for (const c of chunks) {
      merged.set(c, writeOffset);
      writeOffset += c.length;
    }
    return { audioEmbeds: merged, audioTokens: totalTokens };
  }

  async _runDecoder({ audioEmbeds, audioTokens, task, question, criteria }) {
    const ort = this.ort;
    const { inputIds, featureBeg } = this._buildPromptTokenIds({
      task,
      question,
      criteria,
      audioTokenCount: audioTokens,
    });

    const seqLen = inputIds.length;
    const idsBigInt = new BigInt64Array(seqLen);
    for (let i = 0; i < seqLen; i += 1) {
      idsBigInt[i] = BigInt(inputIds[i]);
    }

    const embedOut = await this.sessEmbed.run({
      input_ids: new ort.Tensor('int64', idsBigInt, [1, seqLen]),
    });
    const textEmbedTensor = embedOut[this.sessEmbed.outputNames[0]];
    const inputsEmbeds = new Float32Array(textEmbedTensor.data);

    // Splice audio embeddings into placeholder span
    inputsEmbeds.set(audioEmbeds, featureBeg * this.hiddenSize);

    const attnMask = new BigInt64Array(seqLen);
    const posIds = new BigInt64Array(seqLen);
    for (let i = 0; i < seqLen; i += 1) {
      attnMask[i] = 1n;
      posIds[i] = BigInt(i);
    }

    const decOut = await this.sessDec.run({
      inputs_embeds: new ort.Tensor('float32', inputsEmbeds, [1, seqLen, this.hiddenSize]),
      attention_mask: new ort.Tensor('int64', attnMask, [1, seqLen]),
      position_ids: new ort.Tensor('int64', posIds, [1, seqLen]),
      decision_position: new ort.Tensor('int64', BigInt64Array.from([BigInt(seqLen - 1)]), [1]),
    });

    const outNames = this.sessDec.outputNames;
    return {
      noulLogits: decOut[outNames[0]].data,
      choiceLogits: decOut[outNames[1]].data,
      scoreLogits: decOut[outNames[2]].data,
    };
  }

  evaluate({ audioBuffer, targetCardId, targetWord = '', jyutping = '', threshold = 0.5 }) {
    const task = async () => {
      const ok = await this.ensureLoaded();
      if (!ok) return null;

      const t0 = Date.now();
      const { word, jp, m1, m2 } = resolveTarget(targetCardId, targetWord, jyutping);
      const { samples, rms, duration } = decodeAudioTo16kMono(audioBuffer);

      if (audioBuffer.length < 400 || duration < 0.12 || rms < 0.006) {
        return {
          ok: true,
          engine: 'qwen-audio-jev-tiny-onnx-node',
          finetuned: true,
          providers: ['CPUExecutionProvider'],
          meta: this.manifest.finetune_meta || {},
          target_card_id: targetCardId,
          target_word: word,
          jyutping: jp,
          silence: true,
          audio_stats: { rms: Number(rms.toFixed(4)), duration_s: Number(duration.toFixed(2)) },
          stage1: { passed: false, prob_true: 0, threshold },
          stage2: null,
          latency_ms: Date.now() - t0,
        };
      }

      const { features, numFrames } = computeWhisperLogMel(samples, this.melFilters);
      const expectedTokens = this._audioTokenCount(numFrames);
      const { audioEmbeds, audioTokens } = await this._encodeAudioFeatures(features, numFrames);
      const tokenCount = Math.min(expectedTokens, audioTokens);
      const trimmedAudioEmbeds =
        audioTokens === tokenCount
          ? audioEmbeds
          : audioEmbeds.subarray(0, tokenCount * this.hiddenSize);

      // Stage 1: Pure-binary Cantonese verification (`noul`)
      const stage1Out = await this._runDecoder({
        audioEmbeds: trimmedAudioEmbeds,
        audioTokens: tokenCount,
        task: 'noul',
        question: `说话人是否使用地道粤语准确说出了目标词「${word} (${jp})」？如果是普通话、英语、读偏空耳、无关词或噪音请判 false。`,
        criteria: {
          true: `标准或清晰可辨的地道粤语「${word}」发音`,
          false: '非粤语目标词（普通话、英语、空耳读偏、其他词或噪音）',
        },
      });
      const pTrue = sigmoid(Number(stage1Out.noulLogits[0]));
      const passedStage1 = pTrue >= threshold;

      // Stage 2: Mishear classification when Stage 1 failed (reuses already-encoded audio!)
      let stage2 = null;
      if (!passedStage1 && m1.length > 0 && m2.length > 0) {
        const criteria2 = {
          mishear_1: `空耳读成了「${m1.join(' / ')}」`,
          mishear_2: `空耳读成了「${m2.join(' / ')}」`,
          other: '普通话直念、英文、其他无关词语或静音噪音',
        };
        const keys2 = Object.keys(criteria2);
        const stage2Out = await this._runDecoder({
          audioEmbeds: trimmedAudioEmbeds,
          audioTokens: tokenCount,
          task: 'choice',
          question: `玩家尝试念粤语「${word} (${jp})」但未通过，请判断它属于哪类空耳还是其他语音？`,
          criteria: criteria2,
        });
        const logits2 = Array.from(stage2Out.choiceLogits.subarray(0, keys2.length));
        const probs2 = softmax(logits2);
        const probsMap = {};
        let topChoice = keys2[0];
        let topVal = -1;
        keys2.forEach((k, idx) => {
          probsMap[k] = Number(probs2[idx].toFixed(4));
          if (probs2[idx] > topVal) {
            topVal = probs2[idx];
            topChoice = k;
          }
        });
        const topMishearProb = Math.max(probsMap.mishear_1 || 0, probsMap.mishear_2 || 0);
        const mishearTriggered =
          (topChoice === 'mishear_1' || topChoice === 'mishear_2') && topMishearProb >= 0.45;
        stage2 = {
          choice: topChoice,
          probabilities: probsMap,
          mishear_triggered: mishearTriggered,
          mishear_label: mishearTriggered
            ? (topChoice === 'mishear_1' ? m1 : m2).join(' / ')
            : '',
        };
      }

      return {
        ok: true,
        engine: 'qwen-audio-jev-tiny-onnx-node',
        finetuned: true,
        providers: ['CPUExecutionProvider'],
        meta: this.manifest.finetune_meta || {},
        target_card_id: targetCardId,
        target_word: word,
        jyutping: jp,
        silence: false,
        audio_stats: { rms: Number(rms.toFixed(4)), duration_s: Number(duration.toFixed(2)) },
        stage1: { passed: passedStage1, prob_true: Number(pTrue.toFixed(4)), threshold },
        stage2,
        latency_ms: Date.now() - t0,
      };
    };

    const next = this.queue.then(task, task);
    this.queue = next.catch(() => {});
    return next;
  }

  getHealth() {
    if (!this.isLoaded()) {
      return { ok: false, engine: 'qwen-audio-jev-tiny-onnx-node', loaded: false };
    }
    return {
      ok: true,
      engine: 'qwen-audio-jev-tiny-onnx-node',
      finetuned: true,
      providers: ['CPUExecutionProvider'],
      meta: this.manifest.finetune_meta || {},
      load_seconds: this.loadSeconds,
      vocab_count: Object.keys(VOCAB).length,
      model_dir: this.modelDir,
    };
  }
}

export const jevNodeOnnxEngine = new JevNodeOnnxEngine();

// Auto-warmup the ONNX engine whenever the model manager finishes downloading
onJevModelReady(() => {
  jevNodeOnnxEngine.ensureLoaded().catch(() => {});
});

export async function warmupJevOnnxEngine({ logger = console.log } = {}) {
  return jevNodeOnnxEngine.ensureLoaded({ logger });
}
