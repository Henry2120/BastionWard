class SoundSynth {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public playTone(
    freq: number,
    duration = 0.08,
    type: OscillatorType = 'triangle',
    gainPeak = 0.06,
    pitchJitter = 0.08,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const jitter = 1 + (Math.random() * 2 - 1) * pitchJitter;

    osc.type = type;
    osc.frequency.setValueAtTime(freq * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * jitter * 0.72), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playSelect(): void {
    this.playTone(520, 0.05, 'sine', 0.04, 0.04);
  }

  public playBuild(): void {
    this.playTone(170, 0.14, 'triangle', 0.08, 0.05);
    setTimeout(() => this.playTone(260, 0.11, 'sine', 0.05, 0.04), 50);
  }

  public playGather(): void {
    this.playTone(640, 0.07, 'sine', 0.035, 0.08);
  }

  public playAttack(): void {
    this.playTone(220, 0.07, 'sawtooth', 0.035, 0.12);
  }

  public playTowerShot(): void {
    this.playTone(440, 0.06, 'triangle', 0.03, 0.09);
  }

  public playRaidHorn(): void {
    this.playTone(146.8, 0.35, 'sawtooth', 0.06, 0.02);
    setTimeout(() => this.playTone(185.0, 0.4, 'sawtooth', 0.05, 0.02), 140);
  }

  public playUpgrade(): void {
    this.playTone(330, 0.12, 'triangle', 0.06, 0.02);
    setTimeout(() => this.playTone(440, 0.14, 'triangle', 0.06, 0.02), 80);
    setTimeout(() => this.playTone(660, 0.2, 'sine', 0.06, 0.02), 170);
  }

  public playDefeat(): void {
    this.playTone(196, 0.25, 'sawtooth', 0.07, 0.01);
    setTimeout(() => this.playTone(146.8, 0.35, 'sawtooth', 0.07, 0.01), 220);
  }
}

export const soundSynth = new SoundSynth();
