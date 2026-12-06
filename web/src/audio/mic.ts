import { useCallback, useEffect, useRef, useState } from 'react';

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
}

export interface StartRecordingOptions {
  /** Called automatically when user finishes speaking and pauses in silence (BUG-12 VAD) */
  onAutoStop?: () => void;
  /** Silence duration in ms after speech starts before auto-stopping (default 1400ms) */
  silenceMs?: number;
  /** Max wait if user never starts speaking (default 5500ms) */
  maxNoSpeechMs?: number;
}

export function useMicRecorder() {
  const [recording, setRecording] = useState(false);
  const [rms, setRms] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [liveTranscript, setLiveTranscript] = useState('');

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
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

  const cleanupMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (ctxRef.current) {
      ctxRef.current.close().catch(() => {});
      ctxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setRms(0);
  }, []);

  useEffect(() => cleanupMeter, [cleanupMeter]);

  const startRecording = useCallback(
    async (opts?: StartRecordingOptions) => {
      setMicError(null);
      setLiveTranscript('');
      transcriptRef.current = '';
      rmsSamplesRef.current = [];
      chunksRef.current = [];
      heardSpeechRef.current = false;
      autoStopFiredRef.current = false;
      onAutoStopRef.current = opts?.onAutoStop;
      const silenceMs = opts?.silenceMs ?? 1400;
      const maxNoSpeechMs = opts?.maxNoSpeechMs ?? 5500;
      const now0 = Date.now();
      startedAtRef.current = now0;
      lastVoiceAtRef.current = now0;

      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('当前浏览器环境不支持麦克风（需 HTTPS 或 localhost），请开启备用按钮模式。');
        }
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;

        const Ctor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new Ctor();
        ctxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        analyserRef.current = analyser;
        const data = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          if (!analyserRef.current) return;
          analyserRef.current.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) {
            const norm = (data[i] - 128) / 128;
            sum += norm * norm;
          }
          const level = Math.min(1, Math.sqrt(sum / data.length) * 3.5);
          rmsSamplesRef.current.push(level);
          setRms(level);

          // BUG-12: Auto-detect end of speech on prolonged silence!
          const now = Date.now();
          if (level > 0.055) {
            heardSpeechRef.current = true;
            lastVoiceAtRef.current = now;
          } else if (level > 0.035 && heardSpeechRef.current) {
            lastVoiceAtRef.current = now;
          }

          if (onAutoStopRef.current && !autoStopFiredRef.current) {
            const silentFor = now - lastVoiceAtRef.current;
            const totalElapsed = now - startedAtRef.current;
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

      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          cleanupMeter();
          setRecording(false);
          resolve({
            audioBlob: blob.size > 0 ? blob : undefined,
            spokenText: transcriptRef.current,
            avgRms,
          });
        };
        try {
          recorder.stop();
        } catch {
          cleanupMeter();
          setRecording(false);
          resolve({ spokenText: transcriptRef.current, avgRms });
        }
      } else {
        cleanupMeter();
        setRecording(false);
        resolve({ spokenText: transcriptRef.current, avgRms });
      }
    });
  }, [cleanupMeter]);

  return {
    recording,
    rms,
    micError,
    liveTranscript,
    startRecording,
    stopRecording,
  };
}
