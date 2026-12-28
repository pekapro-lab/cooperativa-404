// Procedural Web Audio engine: chill kizomba-synth groove + arcade SFX + engine hum
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private muted = false;
  private started = false;
  private stepTimer: number | null = null;
  private stepIndex = 0;
  private lastBeatTime = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public init(): void {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.34;
      this.master.connect(this.ctx.destination);

      // Subtle engine hum
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 180;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;
      this.engineOsc.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.master);
      this.engineOsc.start();

      this.started = true;
      this.startKizombaGroove();
    } catch {
      // Audio unavailable in headless or restricted context
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.34, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  public updateEngine(speedRatio: number, drifting: boolean, beastMode: boolean, active: boolean): void {
    if (!this.ctx || !this.engineOsc || !this.engineGain) return;
    const now = this.ctx.currentTime;
    if (!active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const baseFreq = beastMode ? 72 : 56;
    const targetFreq = baseFreq + Math.min(1.4, Math.abs(speedRatio)) * (beastMode ? 125 : 95) + (drifting ? 18 : 0);
    this.engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.06);
    const vol = 0.03 + Math.min(1, Math.abs(speedRatio)) * 0.055;
    this.engineGain.gain.setTargetAtTime(vol, now, 0.08);
  }

  public getBeatPulse(): number {
    const dt = (performance.now() - this.lastBeatTime) / 1000;
    if (dt < 0 || dt > 0.65) return 0;
    return Math.exp(-dt * 6.5);
  }

  private startKizombaGroove(): void {
    // 100 BPM sixteenth-note step = 150ms
    const chordProgression = [
      [220.0, 261.63, 329.63], // Am
      [174.61, 220.0, 261.63], // F
      [196.0, 246.94, 293.66], // G
      [164.81, 196.0, 246.94]  // Em
    ];

    const runStep = () => {
      if (!this.ctx || !this.master || this.muted || this.ctx.state !== 'running') {
        this.stepIndex = (this.stepIndex + 1) % 64;
        return;
      }

      const now = this.ctx.currentTime;
      const barStep = this.stepIndex % 16;
      const chordIdx = Math.floor(this.stepIndex / 16) % chordProgression.length;
      const chord = chordProgression[chordIdx];

      // Kizomba characteristic pulse: strong on 0, 6, 8, 12
      if (barStep === 0 || barStep === 6 || barStep === 8 || barStep === 12) {
        this.playKick(now, barStep === 0 ? 0.28 : 0.19);
        this.lastBeatTime = performance.now();
      }

      // Soft rim/clave on 3, 10, 14
      if (barStep === 3 || barStep === 10 || barStep === 14) {
        this.playRim(now, 0.08);
      }

      // Warm synth bass on 0 and 8
      if (barStep === 0 || barStep === 8) {
        this.playWarmNote(chord[0] * 0.5, now, 0.42, 'triangle', 0.14);
      }

      // Dreamy night pad on start of each bar
      if (barStep === 0) {
        chord.forEach((freq, idx) => {
          this.playWarmNote(freq, now + idx * 0.03, 1.8, 'sine', 0.045);
        });
      }

      // Delicate melody shimmer on step 4 and 12
      if (barStep === 4 || barStep === 12) {
        const note = chord[barStep === 4 ? 2 : 1] * 2;
        this.playWarmNote(note, now, 0.28, 'sine', 0.032);
      }

      this.stepIndex = (this.stepIndex + 1) % 64;
    };

    this.stepTimer = window.setInterval(runStep, 150);
  }

  private playKick(time: number, gainAmt: number): void {
    if (!this.ctx || !this.master) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);
    g.gain.setValueAtTime(gainAmt, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.19);
    osc.connect(g);
    g.connect(this.master);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  private playRim(time: number, gainAmt: number): void {
    if (!this.ctx || !this.master) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, time);
    osc.frequency.exponentialRampToValueAtTime(420, time + 0.035);
    g.gain.setValueAtTime(gainAmt, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    osc.connect(g);
    g.connect(this.master);
    osc.start(time);
    osc.stop(time + 0.05);
  }

  private playWarmNote(
    freq: number,
    time: number,
    dur: number,
    type: OscillatorType,
    gainAmt: number
  ): void {
    if (!this.ctx || !this.master) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(gainAmt, time + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  public playLetterCollect(count: number): void {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const base = 440 + count * 38;
    [base, base * 1.25, base * 1.5].forEach((f, i) => {
      this.playWarmNote(f, now + i * 0.06, 0.28, 'triangle', 0.16);
    });
  }

  public playPawCollect(total: number): void {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    if (total >= 3) {
      // Modo Bestia fanfare!
      [330, 440, 554.37, 659.25, 880].forEach((f, i) => {
        this.playWarmNote(f, now + i * 0.07, 0.45, 'sawtooth', 0.12);
      });
    } else {
      [523.25, 659.25, 783.99].forEach((f, i) => {
        this.playWarmNote(f, now + i * 0.07, 0.3, 'sine', 0.16);
      });
    }
  }

  public playBonk(): void {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.22);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playWrenchTap(step: number): void {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const freq = 520 + step * 160;
    this.playWarmNote(freq, now, 0.11, 'square', 0.11);
    this.playWarmNote(freq * 1.4, now + 0.04, 0.12, 'triangle', 0.12);
  }

  public playVictory(): void {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this.playWarmNote(f, now + i * 0.09, 0.55, 'triangle', 0.18);
    });
  }

  public dispose(): void {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
