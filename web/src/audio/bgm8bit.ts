// Scene-exclusive 8-bit lo-fi BGM player using 5 distinct generated scene tracks
// Guarantees ZERO overlap between Title, Ch1 DimSum, Ch2 Market, Ch3 Herbal, and Encore!

export type BgmTheme = 'title' | 'ch1' | 'ch2' | 'ch3' | 'encore';

const BGM_TRACK_URLS: Record<BgmTheme, string> = {
  title: '/game-assets/audio/bgm/bgm_title.m4a?v=2',
  ch1: '/game-assets/audio/bgm/bgm_ch1_dimsum.m4a?v=2',
  ch2: '/game-assets/audio/bgm/bgm_ch2_market.m4a?v=2',
  ch3: '/game-assets/audio/bgm/bgm_ch3_herbal.m4a?v=2',
  encore: '/game-assets/audio/bgm/bgm_encore.m4a?v=2',
};

class SceneExclusiveBgmPlayer {
  private audio: HTMLAudioElement | null = null;
  private theme: BgmTheme = 'title';
  private volume = 0.35;
  private enabled = true;
  private actuallyPlaying = false;
  private micMuted = false;

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.audio) {
      this.audio = new Audio();
      this.audio.loop = true;
      this.audio.preload = 'auto';
    }
    return this.audio;
  }

  public getTheme(): BgmTheme {
    return this.theme;
  }

  public getTrackUrl(theme: BgmTheme = this.theme): string {
    return BGM_TRACK_URLS[theme];
  }

  public isEnabled(): boolean {
    return this.enabled && this.volume > 0;
  }

  public isPlaying(): boolean {
    return this.actuallyPlaying && Boolean(this.audio && !this.audio.paused);
  }

  public setMicMuted(muted: boolean) {
    if (this.micMuted === muted) return;
    this.micMuted = muted;
    if (muted) {
      if (this.audio) {
        this.audio.volume = 0;
      }
      this.pauseAudioOnly();
    } else if (this.enabled && this.volume > 0) {
      this.playCurrentTrack(false);
    }
  }

  public isMicMuted(): boolean {
    return this.micMuted;
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.audio) {
      this.audio.volume = this.micMuted ? 0 : this.volume;
    }
    if (this.volume === 0 || this.micMuted) {
      this.pauseAudioOnly();
    } else if (this.enabled) {
      this.playCurrentTrack();
    }
  }

  public setTheme(theme: BgmTheme) {
    const changed = this.theme !== theme;
    this.theme = theme;
    if (!this.enabled || this.volume <= 0 || this.micMuted) return;
    if (changed || !this.isPlaying()) {
      this.playCurrentTrack(changed);
    }
  }

  public start(theme?: BgmTheme) {
    if (theme) this.theme = theme;
    this.enabled = true;
    if (this.volume <= 0 || this.micMuted) return;
    this.playCurrentTrack(false);
  }

  public stop() {
    this.enabled = false;
    this.pauseAudioOnly();
  }

  private pauseAudioOnly() {
    this.actuallyPlaying = false;
    if (this.audio) {
      try {
        this.audio.pause();
      } catch {
        // ignore
      }
    }
  }

  private playCurrentTrack(forceRestart = false) {
    const el = this.ensureAudio();
    if (!el || this.volume <= 0 || this.micMuted) return;
    const targetUrl = BGM_TRACK_URLS[this.theme];
    const currentPath = el.getAttribute('data-theme-url') || '';

    if (currentPath !== targetUrl || forceRestart) {
      try {
        el.pause();
      } catch {
        // ignore
      }
      el.src = targetUrl;
      el.setAttribute('data-theme-url', targetUrl);
      el.currentTime = 0;
    }
    el.volume = this.volume;
    el.play()
      .then(() => {
        this.actuallyPlaying = true;
      })
      .catch(() => {
        // Browser autoplay gate: will resume smoothly on next user gesture
        this.actuallyPlaying = false;
      });
  }
}

export const bgm8bit = new SceneExclusiveBgmPlayer();
