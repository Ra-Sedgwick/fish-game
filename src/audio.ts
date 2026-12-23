/**
 * Zero-dependency Web Audio API synthesizer for gentle pond chimes and splashes.
 */
export class PondAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private noteIndex = 0;

  // Cheerful C-major pentatonic scale
  private readonly scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

  public unlock(): void {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        this.ctx = new AudioCtor();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public playCollect(leveledUp = false): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freq = this.scale[this.noteIndex % this.scale.length];
    this.noteIndex++;

    this.triggerTone(freq, now, 0.22, 0.13, 'triangle');
    if (leveledUp) {
      this.triggerTone(freq * 1.25, now + 0.08, 0.28, 0.12, 'sine');
      this.triggerTone(freq * 1.5, now + 0.16, 0.36, 0.14, 'triangle');
    }
  }

  public playDash(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.14);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  private triggerTone(
    freq: number,
    startTime: number,
    duration: number,
    volume: number,
    type: OscillatorType
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}
