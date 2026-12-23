/**
 * Warm, lo-fi ambient Web Audio soundtrack & organic pond SFX engine.
 *
 * Peaceful mode: Slow, detuned Rhodes-like major-9th/7th chords swimming through
 * a warm low-pass tape filter, subtle vinyl/water noise bed, and hazy feedback delay.
 *
 * Combat mode: Smoothly crossfades into a dark, moody lo-fi suspense soundscape—
 * brooding low-passed minor/Phrygian drones, muffled underwater heartbeat pulse,
 * and sparse haunting minor-second echoes.
 */
export class PondAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private delayIn: GainNode | null = null;
  private calmGain: GainNode | null = null;
  private combatGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private noteIndex = 0;
  private musicStarted = false;
  private combatIntensity = 0;

  // Lo-fi chord & sparse texture timers (slow, breathing phrases)
  private calmChordTimer = 3.0; // fire first warm chord quickly after unlock
  private calmChordIndex = 0;
  private calmPluckTimer = 0.8;
  private calmPluckIndex = 0;

  private combatPadTimer = 2.8;
  private combatPadIndex = 0;
  private combatPulseTimer = 0;
  private combatPulseStep = 0;

  // Lush lo-fi jazz/ambient chords (Hz): Fmaj9 -> Em7 -> Dm9 -> Cmaj9
  private readonly calmChords: number[][] = [
    [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
    [164.81, 196.0, 246.94, 293.66, 392.0], // Em7
    [146.83, 174.61, 220.0, 261.63, 329.63], // Dm9
    [130.81, 164.81, 196.0, 246.94, 293.66], // Cmaj9
  ];
  private readonly calmSparses = [523.25, 659.25, 587.33, 440.0, 493.88, 392.0];
  private readonly collectScale = [392.0, 440.0, 493.88, 523.25, 587.33, 659.25];

  // Dark, moody lo-fi suspense chords: Dm(add9) -> Eb(maj7#11) -> Dm7(b9) -> Cm(add9)
  private readonly suspenseChords: number[][] = [
    [73.42, 146.83, 174.61, 220.0, 329.63], // Dm(add9)
    [77.78, 155.56, 196.0, 220.0, 293.66], // Eb lydian tension
    [73.42, 155.56, 174.61, 220.0, 261.63], // Dm7(b9) Phrygian
    [65.41, 146.83, 155.56, 196.0, 261.63], // Cm(add9)
  ];
  private readonly suspenseEchoes = [311.13, 293.66, 220.0, 349.23, 311.13, 261.63];

  public unlock(): void {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        this.ctx = new AudioCtor();

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.9;
        this.masterGain.connect(this.ctx.destination);

        // Warm lo-fi tape bus (gentle low-pass warmth roll-off)
        const tapeFilter = this.ctx.createBiquadFilter();
        tapeFilter.type = 'lowpass';
        tapeFilter.frequency.value = 1150;
        tapeFilter.Q.value = 0.65;
        tapeFilter.connect(this.masterGain);

        this.musicBus = this.ctx.createGain();
        this.musicBus.gain.value = 0.85;
        this.musicBus.connect(tapeFilter);

        // Hazy lo-fi feedback delay loop (warm smeared echoes)
        this.delayIn = this.ctx.createGain();
        this.delayIn.gain.value = 0.36;
        const delayNode = this.ctx.createDelay(1.0);
        delayNode.delayTime.value = 0.42;
        const delayFilter = this.ctx.createBiquadFilter();
        delayFilter.type = 'lowpass';
        delayFilter.frequency.value = 720;
        const delayFeedback = this.ctx.createGain();
        delayFeedback.gain.value = 0.34;

        this.delayIn.connect(delayNode);
        delayNode.connect(delayFilter);
        delayFilter.connect(delayFeedback);
        delayFeedback.connect(delayNode);
        delayFilter.connect(tapeFilter);

        this.calmGain = this.ctx.createGain();
        this.calmGain.gain.value = 0.72;
        this.calmGain.connect(this.musicBus);
        this.calmGain.connect(this.delayIn);

        this.combatGain = this.ctx.createGain();
        this.combatGain.gain.value = 0.0001;
        this.combatGain.connect(this.musicBus);
        this.combatGain.connect(this.delayIn);

        // Build reusable warm noise buffer & start subtle ambient vinyl/water bed
        this.noiseBuffer = this.createNoiseBuffer(this.ctx, 3.0);
        this.startAmbientTapeBed(this.ctx, tapeFilter);

        this.musicStarted = true;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Soft pink-ish smoothed noise
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.02) * 0.55;
    }
    return buffer;
  }

  private startAmbientTapeBed(ctx: AudioContext, destination: AudioNode): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 540;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.value = 0.035;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    src.start();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.08);
    }
    return this.muted;
  }

  /**
   * Smoothly crossfades between warm peaceful lo-fi (0) and moody lo-fi suspense (1).
   */
  public setCombatIntensity(intensity: number): void {
    this.combatIntensity = Math.max(0, Math.min(1, intensity));
    if (!this.ctx || !this.calmGain || !this.combatGain) return;

    const now = this.ctx.currentTime;
    const calmVol = 0.72 * (1 - this.combatIntensity * 0.88);
    const combatVol = 0.0001 + this.combatIntensity * 0.82;
    this.calmGain.gain.setTargetAtTime(calmVol, now, 0.45);
    this.combatGain.gain.setTargetAtTime(combatVol, now, 0.35);
  }

  /**
   * Drives slow, organic lo-fi ambient progressions and moody combat beds.
   */
  public updateMusic(dt: number): void {
    if (!this.musicStarted || !this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;

    // 1. Peaceful Lo-Fi Rhodes Chords (slow 3.4s harmonic swell)
    this.calmChordTimer += dt;
    if (this.calmChordTimer >= 3.4) {
      this.calmChordTimer -= 3.4;
      if (this.calmGain) {
        const chord = this.calmChords[this.calmChordIndex % this.calmChords.length];
        chord.forEach((freq, idx) => {
          // Slight gentle strum stagger & warm detune for authentic Rhodes feel
          const stagger = idx * 0.038;
          this.playWarmPadVoice(freq, now + stagger, 3.8, 0.042, this.calmGain!, 900);
        });
        // Warm sub-bass root underneath
        this.playWarmPadVoice(chord[0] * 0.5, now, 3.9, 0.065, this.calmGain, 320);
      }
      this.calmChordIndex++;
    }

    // Sparse, dreamy lo-fi Rhodes droplets every ~1.7s
    this.calmPluckTimer += dt;
    if (this.calmPluckTimer >= 1.7) {
      this.calmPluckTimer -= 1.7 + Math.random() * 0.45;
      if (this.calmGain && this.combatIntensity < 0.75) {
        const note = this.calmSparses[this.calmPluckIndex % this.calmSparses.length];
        this.playLoFiKey(note, now, 1.45, 0.036, this.calmGain, 1100);
        this.calmPluckIndex++;
      }
    }

    // 2. Moody Lo-Fi Suspense Layer (slow dark drone chords + muffled underwater heartbeat)
    this.combatPadTimer += dt;
    if (this.combatPadTimer >= 3.2) {
      this.combatPadTimer -= 3.2;
      if (this.combatGain && this.combatIntensity > 0.05) {
        const chord = this.suspenseChords[this.combatPadIndex % this.suspenseChords.length];
        chord.forEach((freq, idx) => {
          const vol = idx === 0 ? 0.095 : 0.036;
          this.playDarkDroneVoice(freq, now + idx * 0.04, 3.6, vol, this.combatGain!);
        });
      }
      this.combatPadIndex++;
    }

    // Slow, muffled underwater heartbeat pulse & sparse tense notes
    const pulseStepTime = 0.74 - this.combatIntensity * 0.14; // calm tension ~80-100 BPM
    this.combatPulseTimer += dt;
    if (this.combatPulseTimer >= pulseStepTime) {
      this.combatPulseTimer -= pulseStepTime;
      if (this.combatGain && this.combatIntensity > 0.06) {
        const step = this.combatPulseStep % 8;
        // Double-thump heartbeat on steps 0 and 1, then breath
        if (step === 0 || step === 1) {
          this.playSubHeartbeat(now, step === 0 ? 0.14 : 0.085, this.combatGain);
        }
        // Soft brushed lo-fi snare whisper on beat 4
        if (step === 4) {
          this.playSoftBrush(now, 0.035 * this.combatIntensity, this.combatGain);
        }
        // Haunting sparse minor-second key echo on beat 3 or 6
        if (step === 3 || step === 6) {
          const echoFreq =
            this.suspenseEchoes[Math.floor(this.combatPulseStep / 3) % this.suspenseEchoes.length];
          this.playLoFiKey(echoFreq, now, 1.6, 0.038 * this.combatIntensity, this.combatGain, 820);
        }
      }
      this.combatPulseStep++;
    }
  }

  public playCollect(leveledUp = false): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const freq = this.collectScale[this.noteIndex % this.collectScale.length];
    this.noteIndex++;

    const dest = this.delayIn ?? this.masterGain;
    this.playLoFiKey(freq, now, 0.65, 0.095, dest, 1400);
    if (leveledUp) {
      this.playLoFiKey(freq * 1.25, now + 0.12, 0.8, 0.09, dest, 1400);
      this.playLoFiKey(freq * 1.5, now + 0.24, 1.1, 0.1, dest, 1400);
    }
  }

  public playDash(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.playWaterWhoosh(now, 0.24, 480, 0.08);
  }

  public playAttack(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.playWaterWhoosh(now, 0.19, 680, 0.11);
  }

  public playBoatHit(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Warm hollow wooden hull thud
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(145, now);
    thud.frequency.exponentialRampToValueAtTime(52, now + 0.18);
    thudGain.gain.setValueAtTime(0.22, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.23);

    // Filtered woody splinter crunch (organic noise burst, not arcade beep)
    this.playWaterWhoosh(now, 0.14, 920, 0.12);
  }

  public playBoatSink(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Deep warm splashdown + sub-drop
    this.playWaterWhoosh(now, 0.65, 360, 0.18);
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + 0.7);
    subGain.gain.setValueAtTime(0.2, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.78);

    // Warm resolving lo-fi chord swell
    const dest = this.delayIn ?? this.masterGain;
    this.playLoFiKey(392.0, now + 0.18, 1.3, 0.085, dest, 1100);
    this.playLoFiKey(493.88, now + 0.3, 1.4, 0.085, dest, 1100);
    this.playLoFiKey(587.33, now + 0.42, 1.6, 0.095, dest, 1100);
  }

  public playFishermanCast(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Soft fishing rod whip / reel telegraph
    this.playWaterWhoosh(now, 0.16, 1150, 0.075);
  }

  public playFishermanSplash(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Heavy lure/bobber plunk into the water
    this.playWaterWhoosh(now, 0.24, 520, 0.13);
    const plop = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    plop.type = 'sine';
    plop.frequency.setValueAtTime(190, now);
    plop.frequency.exponentialRampToValueAtTime(78, now + 0.14);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    plop.connect(gain);
    gain.connect(this.masterGain);
    plop.start(now);
    plop.stop(now + 0.18);
  }

  public playPlayerHit(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Muffled underwater impact thump
    const thump = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(150, now);
    thump.frequency.exponentialRampToValueAtTime(48, now + 0.22);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    thump.connect(gain);
    gain.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.27);
  }

  public playPlayerDeath(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Soft descending lo-fi minor cadence
    const dest = this.delayIn ?? this.masterGain;
    this.playLoFiKey(329.63, now, 0.9, 0.1, dest, 900);
    this.playLoFiKey(293.66, now + 0.22, 0.9, 0.095, dest, 820);
    this.playLoFiKey(261.63, now + 0.44, 1.0, 0.09, dest, 760);
    this.playLoFiKey(220.0, now + 0.68, 1.7, 0.1, dest, 680);
  }

  // ---------------------------------------------------------------------------
  // Warm Lo-Fi Instrument Voices
  // ---------------------------------------------------------------------------

  private playWarmPadVoice(
    freq: number,
    startTime: number,
    duration: number,
    volume: number,
    destination: AudioNode,
    cutoffHz: number
  ): void {
    if (!this.ctx) return;
    // Slightly detuned sine + soft triangle pair for warm electric-piano/tape feel
    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    oscA.type = 'sine';
    oscB.type = 'triangle';
    // Tiny pitch drift mimics analog lo-fi tape wow
    const drift = (Math.random() - 0.5) * 3.5;
    oscA.frequency.setValueAtTime(freq, startTime);
    oscB.frequency.setValueAtTime(freq, startTime);
    oscA.detune.setValueAtTime(-4 + drift, startTime);
    oscB.detune.setValueAtTime(4 + drift, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(destination);

    oscA.start(startTime);
    oscB.start(startTime);
    oscA.stop(startTime + duration + 0.05);
    oscB.stop(startTime + duration + 0.05);
  }

  private playDarkDroneVoice(
    freq: number,
    startTime: number,
    duration: number,
    volume: number,
    destination: AudioNode
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    osc.detune.setValueAtTime((Math.random() - 0.5) * 7, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, startTime);
    filter.frequency.linearRampToValueAtTime(420, startTime + duration * 0.45);
    filter.frequency.linearRampToValueAtTime(190, startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.65);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.05);
  }

  private playLoFiKey(
    freq: number,
    startTime: number,
    duration: number,
    volume: number,
    destination: AudioNode,
    cutoffHz: number
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);
    osc.detune.setValueAtTime((Math.random() - 0.5) * 6, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.04);
  }

  private playSubHeartbeat(startTime: number, volume: number, destination: AudioNode): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(66, startTime);
    osc.frequency.exponentialRampToValueAtTime(36, startTime + 0.24);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.3);
    osc.connect(gain);
    gain.connect(destination);
    osc.start(startTime);
    osc.stop(startTime + 0.32);
  }

  private playSoftBrush(startTime: number, volume: number, destination: AudioNode): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1250, startTime);
    filter.Q.value = 1.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.14);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    src.start(startTime);
    src.stop(startTime + 0.16);
  }

  private playWaterWhoosh(
    startTime: number,
    duration: number,
    peakHz: number,
    volume: number
  ): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(peakHz * 0.45, startTime);
    filter.frequency.exponentialRampToValueAtTime(peakHz, startTime + duration * 0.35);
    filter.frequency.exponentialRampToValueAtTime(peakHz * 0.3, startTime + duration);
    filter.Q.value = 1.1;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(startTime);
    src.stop(startTime + duration + 0.04);
  }
}
