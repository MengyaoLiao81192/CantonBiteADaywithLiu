import { useCallback, useEffect, useRef, useState } from 'react';
import { setMicAudioMute } from './sfx';

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  start: () => void;
  stop: () => void;
}

export interface RecordedUtterance {
  audioBlob?: Blob;
  spokenText: string;
  avgRms: number;
  noiseFloor?: number;
  ambientNoiseHigh?: boolean;
  noiseRejected?: boolean;
}

export interface StartRecordingOptions {
  /** Called automatically when user finishes speaking and pauses in silence (BUG-12 VAD) */
  onAutoStop?: () => void;
  /** Silence duration in ms after speech starts before auto-stopping (default 1400ms) */
  silenceMs?: number;
  /** Max wait if user never starts speaking (default 5500ms) */
  maxNoSpeechMs?: number;
}

function downsampleTo16k(float32: Float32Array, srcRate: number): Float32Array {
  if (srcRate === 16000) return float32;
  const ratio = srcRate / 16000;
  const outLen = Math.max(1, Math.round(float32.length / ratio));
  const out = new Float32Array(outLen);
  let o = 0;
  let i = 0;
  while (o < outLen) {
    const next = Math.round((o + 1) * ratio);
    let sum = 0;
    let cnt = 0;
    for (let k = i; k < next && k < float32.length; k++) {
      sum += float32[k];
      cnt++;
    }
    out[o++] = cnt > 0 ? sum / cnt : 0;
    i = next;
  }
  return out;
}

interface CleanedPcmResult {
  samples: Float32Array;
  noiseFloor: number;
  peakRms: number;
  ambientNoiseHigh: boolean;
  noiseRejected: boolean;
}

/**
 * Zero-Noise 16kHz PCM post-processor:
 *  1. Strips leading 100ms hardware mic-open pop transient.
 *  2. Removes DC offset.
 *  3. Estimates background noise floor (15th percentile 20ms frame RMS).
 *  4. Applies a soft noise gate (-24dB attenuation on non-speech frames with 80ms hangover
 *     so Cantonese -p/-t/-k stop endings are never clipped).
 *  5. Trims excess leading/trailing silence (keeping 140ms natural speech padding) and normalizes cleanly.
 */
function cleanAndTrimPcm16k(raw16k: Float32Array): CleanedPcmResult {
  // Trim initial 100ms mic-open click/pop transient (only if clip is longer than 450ms)
  const trimHead = raw16k.length > 7200 ? 1600 : 0;
  const src = trimHead > 0 ? raw16k.subarray(trimHead) : raw16k;
  const n = src.length;
  if (n < 320) {
    return {
      samples: src,
      noiseFloor: 0,
      peakRms: 0,
      ambientNoiseHigh: false,
      noiseRejected: false,
    };
  }

  // 1. Remove DC offset
  let mean = 0;
  for (let i = 0; i < n; i++) mean += src[i];
  mean /= n;
  const cleaned = new Float32Array(n);
  for (let i = 0; i < n; i++) cleaned[i] = src[i] - mean;

  // 2. Frame-wise RMS (20ms frames = 320 samples @ 16kHz)
  const frameLen = 320;
  const numFrames = Math.max(1, Math.floor(n / frameLen));
  const frameRms = new Float32Array(numFrames);
  let peakRms = 0;
  for (let f = 0; f < numFrames; f++) {
    let sumSq = 0;
    const base = f * frameLen;
    for (let k = 0; k < frameLen; k++) {
      const v = cleaned[base + k];
      sumSq += v * v;
    }
    const r = Math.sqrt(sumSq / frameLen);
    frameRms[f] = r;
    if (r > peakRms) peakRms = r;
  }

  const sorted = Array.from(frameRms).sort((a, b) => a - b);
  const noiseFloor = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.15))] || 0;
  const ambientNoiseHigh = noiseFloor > 0.045;
  const snrRatio = noiseFloor > 1e-4 ? peakRms / noiseFloor : peakRms > 0.01 ? 20 : 1;
  // Pure steady loud background noise with no distinct foreground voice
  const noiseRejected = ambientNoiseHigh && snrRatio < 1.85;

  // 3. Soft noise gate with 4-frame (80ms) hangover before/after speech
  const speechThr = Math.max(0.011, noiseFloor * 1.65);
  const active = new Uint8Array(numFrames);
  for (let f = 0; f < numFrames; f++) {
    if (frameRms[f] >= speechThr) {
      const s = Math.max(0, f - 4);
      const e = Math.min(numFrames - 1, f + 4);
      for (let j = s; j <= e; j++) active[j] = 1;
    }
  }

  let firstActive = -1;
  let lastActive = -1;
  for (let f = 0; f < numFrames; f++) {
    if (active[f]) {
      if (firstActive < 0) firstActive = f;
      lastActive = f;
    }
  }

  // Apply gentle -24dB attenuation to gated noise frames
  for (let f = 0; f < numFrames; f++) {
    if (!active[f]) {
      const base = f * frameLen;
      const end = Math.min(n, base + frameLen);
      for (let k = base; k < end; k++) {
        cleaned[k] *= 0.06;
      }
    }
  }

  // 4. Trim excess leading/trailing silence (keep 7 frames = 140ms padding)
  let out = cleaned;
  if (firstActive >= 0 && lastActive >= firstActive) {
    const startSample = Math.max(0, (firstActive - 7) * frameLen);
    const endSample = Math.min(n, (lastActive + 8) * frameLen);
    if (endSample - startSample >= 3200) {
      out = cleaned.subarray(startSample, endSample);
    }
  }

  // 5. Gentle peak normalization (only if actual speech is present)
  let peakAbs = 0;
  for (let i = 0; i < out.length; i++) {
    const a = Math.abs(out[i]);
    if (a > peakAbs) peakAbs = a;
  }
  if (peakAbs > 0.03 && peakAbs < 0.85) {
    const gain = Math.min(4.0, 0.85 / peakAbs);
    const norm = new Float32Array(out.length);
    for (let i = 0; i < out.length; i++) {
      norm[i] = Math.max(-1, Math.min(1, out[i] * gain));
    }
    out = norm;
  }

  return {
    samples: out,
    noiseFloor,
    peakRms,
    ambientNoiseHigh,
    noiseRejected,
  };
}

function encodeWav16k(samples: Float32Array): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const ws = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i));
  };
  ws(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  ws(8, 'WAVE');
  ws(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 16000, true);
  v.setUint32(28, 32000, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  ws(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  let off = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    off += 2;
  }
  return new Blob([buf], { type: 'audio/wav' });
}

export function useMicRecorder() {
  const [recording, setRecording] = useState(false);
  const [rms, setRms] = useState(0);
  const [ambientNoiseHigh, setAmbientNoiseHigh] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [liveTranscript, setLiveTranscript] = useState('');

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const pcmChunksRef = useRef<Float32Array[]>([]);
  const inputSampleRateRef = useRef<number>(48000);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rmsSamplesRef = useRef<number[]>([]);
  const speechRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = useRef<string>('');

  // BUG-12: Silence Auto-End (VAD) refs
  const heardSpeechRef = useRef<boolean>(false);
  const startedAtRef = useRef<number>(0);
  const lastVoiceAtRef = useRef<number>(0);
  const autoStopFiredRef = useRef<boolean>(false);
  const onAutoStopRef = useRef<(() => void) | undefined>(undefined);
  const baselineSamplesRef = useRef<number[]>([]);
  const noiseFloorLiveRef = useRef<number>(0.015);

  const cleanupMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (ctxRef.current) {
      ctxRef.current.close().catch(() => {});
      ctxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setMicAudioMute(false);
    setRms(0);
    setAmbientNoiseHigh(false);
  }, []);

  useEffect(() => cleanupMeter, [cleanupMeter]);

  const startRecording = useCallback(
    async (opts?: StartRecordingOptions) => {
      setMicError(null);
      setLiveTranscript('');
      setAmbientNoiseHigh(false);
      transcriptRef.current = '';
      rmsSamplesRef.current = [];
      baselineSamplesRef.current = [];
      noiseFloorLiveRef.current = 0.015;
      chunksRef.current = [];
      pcmChunksRef.current = [];
      heardSpeechRef.current = false;
      autoStopFiredRef.current = false;
      onAutoStopRef.current = opts?.onAutoStop;
      const silenceMs = opts?.silenceMs ?? 1400;
      const maxNoSpeechMs = opts?.maxNoSpeechMs ?? 5500;

      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('当前浏览器环境不支持麦克风（需 HTTPS 或 localhost），请开启备用按钮模式。');
        }
        // Zero-Noise Isolation Step 1: Strictly silence ALL BGM, NPC voices, SFX & other <audio> tags
        // BEFORE opening the mic, and wait 140ms so speaker acoustic reverb settles to pure silence!
        setMicAudioMute(true);
        await new Promise((r) => window.setTimeout(r, 140));

        // Zero-Noise Isolation Step 2: Explicitly enable hardware/browser DSP noise suppression & AEC
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
        });
        streamRef.current = stream;

        const now0 = Date.now();
        startedAtRef.current = now0;
        lastVoiceAtRef.current = now0;

        const Ctor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new Ctor();
        ctxRef.current = ctx;
        inputSampleRateRef.current = ctx.sampleRate || 48000;
        const source = ctx.createMediaStreamSource(stream);

        // Zero-Noise Isolation Step 3: Bandpass voice filter (85Hz HPF + 7200Hz LPF) strips hum & hiss
        const highpass = ctx.createBiquadFilter();
        highpass.type = 'highpass';
        highpass.frequency.value = 85;
        highpass.Q.value = 0.707;

        const lowpass = ctx.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.value = 7200;
        lowpass.Q.value = 0.707;

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;

        source.connect(highpass);
        highpass.connect(lowpass);
        lowpass.connect(analyser);
        analyserRef.current = analyser;

        try {
          const proc = ctx.createScriptProcessor(4096, 1, 1);
          const zeroSink = ctx.createGain();
          zeroSink.gain.value = 0; // Strict 0-feedback silent sink (never leaks to speakers!)
          proc.onaudioprocess = (ev) => {
            const ch = ev.inputBuffer.getChannelData(0);
            pcmChunksRef.current.push(new Float32Array(ch));
          };
          lowpass.connect(proc);
          proc.connect(zeroSink);
          zeroSink.connect(ctx.destination);
          processorRef.current = proc;
        } catch {
          // Fallback to MediaRecorder blob below
        }
        const data = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          if (!analyserRef.current) return;
          analyserRef.current.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) {
            const norm = (data[i] - 128) / 128;
            sum += norm * norm;
          }
          const rawRms = Math.sqrt(sum / data.length);
          const level = Math.min(1, rawRms * 3.5);
          rmsSamplesRef.current.push(level);
          setRms(level);

          // Adaptive ambient noise floor monitoring (first 350ms + running low-percentile check)
          const now = Date.now();
          const totalElapsed = now - startedAtRef.current;
          if (totalElapsed <= 380) {
            baselineSamplesRef.current.push(rawRms);
            if (baselineSamplesRef.current.length >= 6) {
              const sortedBase = [...baselineSamplesRef.current].sort((a, b) => a - b);
              const floorEst = sortedBase[Math.floor(sortedBase.length * 0.25)] || 0.015;
              noiseFloorLiveRef.current = floorEst;
              setAmbientNoiseHigh(floorEst > 0.045);
            }
          }

          // Adaptive VAD threshold above current ambient floor
          const startSpeechLevel = Math.max(0.055, noiseFloorLiveRef.current * 3.5 * 1.9);
          const keepSpeechLevel = Math.max(0.035, noiseFloorLiveRef.current * 3.5 * 1.45);
          if (level > startSpeechLevel) {
            heardSpeechRef.current = true;
            lastVoiceAtRef.current = now;
          } else if (level > keepSpeechLevel && heardSpeechRef.current) {
            lastVoiceAtRef.current = now;
          }

          if (onAutoStopRef.current && !autoStopFiredRef.current) {
            const silentFor = now - lastVoiceAtRef.current;
            if (
              (heardSpeechRef.current && silentFor >= silenceMs) ||
              (!heardSpeechRef.current && totalElapsed >= maxNoSpeechMs)
            ) {
              autoStopFiredRef.current = true;
              const cb = onAutoStopRef.current;
              onAutoStopRef.current = undefined;
              window.setTimeout(() => cb(), 0);
              return;
            }
          }

          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);

        const recorder = new MediaRecorder(stream);
        recorderRef.current = recorder;
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunksRef.current.push(e.data);
        };
        recorder.start();

        const SR =
          (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike })
            .SpeechRecognition ||
          (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike })
            .webkitSpeechRecognition;
        if (SR) {
          try {
            const rec = new SR();
            rec.lang = 'zh-HK';
            rec.continuous = true;
            rec.interimResults = true;
            rec.onresult = (ev) => {
              let text = '';
              for (let i = 0; i < ev.results.length; i++) {
                text += ev.results[i][0]?.transcript || '';
              }
              transcriptRef.current = text.trim();
              setLiveTranscript(text.trim());
              if (text.trim()) {
                heardSpeechRef.current = true;
                lastVoiceAtRef.current = Date.now();
              }
            };
            rec.onerror = () => {};
            rec.start();
            speechRef.current = rec;
          } catch {
            // ignore
          }
        }

        setRecording(true);
      } catch (err) {
        cleanupMeter();
        setRecording(false);
        setMicError(err instanceof Error ? err.message : '无法打开麦克风，请在设置中开启备用模式。');
      }
    },
    [cleanupMeter]
  );

  const stopRecording = useCallback((): Promise<RecordedUtterance> => {
    onAutoStopRef.current = undefined;
    autoStopFiredRef.current = true;
    return new Promise((resolve) => {
      if (speechRef.current) {
        try {
          speechRef.current.stop();
        } catch {
          // ignore
        }
        speechRef.current = null;
      }

      const samples = rmsSamplesRef.current;
      const avgRms = samples.length
        ? samples.reduce((a, b) => a + b, 0) / samples.length
        : 0;

      const buildCleanedCapture = (
        fallbackBlob?: Blob
      ): { audioBlob?: Blob; noiseFloor: number; ambientNoiseHigh: boolean; noiseRejected: boolean } => {
        const pcmList = pcmChunksRef.current;
        if (pcmList.length > 0) {
          const total = pcmList.reduce((acc, arr) => acc + arr.length, 0);
          if (total > 800) {
            const merged = new Float32Array(total);
            let offset = 0;
            for (const arr of pcmList) {
              merged.set(arr, offset);
              offset += arr.length;
            }
            const pcm16k = downsampleTo16k(merged, inputSampleRateRef.current);
            const cleaned = cleanAndTrimPcm16k(pcm16k);
            return {
              audioBlob: encodeWav16k(cleaned.samples),
              noiseFloor: cleaned.noiseFloor,
              ambientNoiseHigh: cleaned.ambientNoiseHigh,
              noiseRejected: cleaned.noiseRejected,
            };
          }
        }
        return {
          audioBlob: fallbackBlob && fallbackBlob.size > 0 ? fallbackBlob : undefined,
          noiseFloor: noiseFloorLiveRef.current,
          ambientNoiseHigh: noiseFloorLiveRef.current > 0.045,
          noiseRejected: false,
        };
      };

      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.onstop = () => {
          const fallback = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          const cap = buildCleanedCapture(fallback);
          cleanupMeter();
          setRecording(false);
          resolve({
            audioBlob: cap.audioBlob,
            spokenText: transcriptRef.current,
            avgRms,
            noiseFloor: cap.noiseFloor,
            ambientNoiseHigh: cap.ambientNoiseHigh,
            noiseRejected: cap.noiseRejected,
          });
        };
        try {
          recorder.stop();
        } catch {
          const cap = buildCleanedCapture();
          cleanupMeter();
          setRecording(false);
          resolve({
            audioBlob: cap.audioBlob,
            spokenText: transcriptRef.current,
            avgRms,
            noiseFloor: cap.noiseFloor,
            ambientNoiseHigh: cap.ambientNoiseHigh,
            noiseRejected: cap.noiseRejected,
          });
        }
      } else {
        const cap = buildCleanedCapture();
        cleanupMeter();
        setRecording(false);
        resolve({
          audioBlob: cap.audioBlob,
          spokenText: transcriptRef.current,
          avgRms,
          noiseFloor: cap.noiseFloor,
          ambientNoiseHigh: cap.ambientNoiseHigh,
          noiseRejected: cap.noiseRejected,
        });
      }
    });
  }, [cleanupMeter]);

  return {
    recording,
    rms,
    ambientNoiseHigh,
    micError,
    liveTranscript,
    startRecording,
    stopRecording,
  };
}
