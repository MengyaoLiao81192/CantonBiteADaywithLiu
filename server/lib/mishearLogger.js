import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const MISHEAR_LOG_DIR = path.resolve(__dirname, '..', 'mishear_logs');
export const MISHEAR_AUDIO_DIR = path.join(MISHEAR_LOG_DIR, 'audio');
const ALL_JSONL = path.join(MISHEAR_LOG_DIR, 'all_mishears.jsonl');
const UNTRIGGERED_JSONL = path.join(MISHEAR_LOG_DIR, 'untriggered_mishears.jsonl');
const ALL_MD = path.join(MISHEAR_LOG_DIR, 'all_mishears.md');
const UNTRIGGERED_MD = path.join(MISHEAR_LOG_DIR, 'untriggered_mishears.md');
const README_MD = path.join(MISHEAR_LOG_DIR, 'README.md');

const MD_HEADER = [
  '| 时间 | 关卡 | 目标词卡 | 玩家原话 / 识别文本 | 判定 | 是否触发CG | 空耳备注 | 录音文件 |',
  '|---|---|---|---|---|---|---|---|',
].join('\n');

function isLoggingDisabled() {
  return (
    process.env.DISABLE_MISHEAR_LOG === 'true' ||
    process.env.NODE_ENV === 'test' ||
    Boolean(process.env.NODE_TEST_CONTEXT) ||
    process.execArgv.includes('--test') ||
    process.argv.some((a) => String(a).endsWith('.test.js'))
  );
}

function escapeCell(val) {
  return String(val ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .trim();
}

function guessAudioExt(mimeType = '', filename = '') {
  const fnExt = path.extname(String(filename || '')).toLowerCase();
  if (fnExt && /^\.[a-z0-9]{2,5}$/.test(fnExt)) return fnExt;
  const m = String(mimeType || '').toLowerCase();
  if (m.includes('webm')) return '.webm';
  if (m.includes('ogg')) return '.ogg';
  if (m.includes('wav')) return '.wav';
  if (m.includes('mp4') || m.includes('m4a')) return '.m4a';
  if (m.includes('mpeg') || m.includes('mp3')) return '.mp3';
  return '.webm';
}

export function ensureMishearLogDir() {
  fs.mkdirSync(MISHEAR_AUDIO_DIR, { recursive: true });
  if (!fs.existsSync(README_MD)) {
    fs.writeFileSync(
      README_MD,
      [
        '# 试玩空耳记录文件夹（Playtest Mishear Logs）',
        '',
        '本目录自动记录玩家在试玩过程中产生的真实空耳、读偏或未命中预置空耳 CG 的语音/文本：',
        '',
        '- `untriggered_mishears.md` / `untriggered_mishears.jsonl`：**未触发预置空耳 CG 的真实试玩空耳**（最适合筛选新空耳场景与调优匹配规则）',
        '- `all_mishears.md` / `all_mishears.jsonl`：全部试玩空耳与偏音记录（含已触发和未触发）',
        '- `audio/`：玩家开麦录音原始音频片段（如有上传）',
        '',
      ].join('\n'),
      'utf-8'
    );
  }
  if (!fs.existsSync(ALL_MD)) {
    fs.writeFileSync(ALL_MD, `# 全部试玩空耳记录\n\n${MD_HEADER}\n`, 'utf-8');
  }
  if (!fs.existsSync(UNTRIGGERED_MD)) {
    fs.writeFileSync(
      UNTRIGGERED_MD,
      `# 未触发空耳 CG 的试玩空耳记录\n\n${MD_HEADER}\n`,
      'utf-8'
    );
  }
  if (!fs.existsSync(ALL_JSONL)) {
    fs.writeFileSync(ALL_JSONL, '', 'utf-8');
  }
  if (!fs.existsSync(UNTRIGGERED_JSONL)) {
    fs.writeFileSync(UNTRIGGERED_JSONL, '', 'utf-8');
  }
  return MISHEAR_LOG_DIR;
}

export function recordPlaytestMishear(entry, { audioBuffer = null, mimeType = '', filename = '' } = {}) {
  if (isLoggingDisabled()) return null;

  try {
    ensureMishearLogDir();
    const now = new Date();
    const iso = now.toISOString();
    const localTime = now.toLocaleString('zh-CN', { hour12: false });
    const safeStamp = iso.replace(/[:.]/g, '-');

    const chapterId = String(entry.chapter_id || 'unknown');
    const targetCardId = String(entry.target_card_id || 'none');
    const tier = entry.tier ?? '';

    let savedAudioRel = '';
    if (audioBuffer && Buffer.isBuffer(audioBuffer) && audioBuffer.length > 0) {
      const ext = guessAudioExt(mimeType, filename);
      const safeName = `${safeStamp}_${chapterId}_${targetCardId}_T${tier}${ext}`.replace(/[^a-zA-Z0-9._-]/g, '_');
      fs.writeFileSync(path.join(MISHEAR_AUDIO_DIR, safeName), audioBuffer);
      savedAudioRel = `audio/${safeName}`;
    }

    const cgTriggered = Boolean(entry.cg_triggered);
    const record = {
      timestamp: iso,
      local_time: localTime,
      player_id: String(entry.player_id || 'anonymous'),
      source: String(entry.source || 'evaluate_voice'),
      chapter_id: chapterId,
      round_id: String(entry.round_id || ''),
      target_card_id: targetCardId,
      target_word: String(entry.target_word || ''),
      spoken_input: String(entry.spoken_input || ''),
      recognized_text: String(entry.recognized_text || ''),
      recognized_jyutping: String(entry.recognized_jyutping || ''),
      tier,
      score: entry.score ?? null,
      cg_triggered: cgTriggered,
      cg_card_id: String(entry.cg_card_id || ''),
      untriggered_scene: !cgTriggered,
      misheard_joke: String(entry.misheard_joke || ''),
      mode: String(entry.mode || ''),
      audio_file: savedAudioRel,
    };

    const jsonLine = `${JSON.stringify(record)}\n`;
    const spokenCombined =
      record.recognized_text && record.spoken_input && record.recognized_text !== record.spoken_input
        ? `原话「${record.spoken_input}」→ 识别「${record.recognized_text}」`
        : record.recognized_text || record.spoken_input || '(仅录音)';
    const tierText = record.tier ? `T${record.tier}${record.score != null ? ` (${record.score})` : ''}` : '-';
    const cgText = cgTriggered ? `已触发 (${record.cg_card_id || targetCardId})` : '未触发（仅记录）';
    const mdRow =
      `| ${escapeCell(localTime)} | ${escapeCell(chapterId)} | ${escapeCell(`${targetCardId} ${record.target_word}`)} | ${escapeCell(spokenCombined)} | ${escapeCell(tierText)} | ${escapeCell(cgText)} | ${escapeCell(record.misheard_joke || '-')} | ${escapeCell(savedAudioRel || '-')} |\n`;

    fs.appendFileSync(ALL_JSONL, jsonLine, 'utf-8');
    fs.appendFileSync(ALL_MD, mdRow, 'utf-8');

    if (!cgTriggered) {
      fs.appendFileSync(UNTRIGGERED_JSONL, jsonLine, 'utf-8');
      fs.appendFileSync(UNTRIGGERED_MD, mdRow, 'utf-8');
    }

    return record;
  } catch (err) {
    console.warn('[canton-bite] failed to write mishear log:', err?.message || err);
    return null;
  }
}

export function readRecentMishearLogs({ onlyUntriggered = false, limit = 50 } = {}) {
  try {
    ensureMishearLogDir();
    const targetFile = onlyUntriggered ? UNTRIGGERED_JSONL : ALL_JSONL;
    if (!fs.existsSync(targetFile)) return [];
    const lines = fs
      .readFileSync(targetFile, 'utf-8')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    return lines
      .slice(-Math.max(1, Math.min(200, Number(limit) || 50)))
      .map((l) => {
        try {
          return JSON.parse(l);
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .reverse();
  } catch {
    return [];
  }
}
