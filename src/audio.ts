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
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private delayIn: GainNode | null = null;
  private calmGain: GainNode | null = null;
  private combatGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private brightNoiseBuffer: AudioBuffer | null = null;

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
        this.masterGain.gain.value = this.muted ? 0 : 0.95;

        // Gentle master limiter so punchy combat SFX stay crisp and never clip
        const limiter = this.ctx.createDynamicsCompressor();
        limiter.threshold.value = -8;
        limiter.knee.value = 12;
        limiter.ratio.value = 4;
        limiter.attack.value = 0.004;
        limiter.release.value = 0.14;
        this.masterGain.connect(limiter);
        limiter.connect(this.ctx.destination);

        // Dedicated dry SFX bus sits cleanly above the warm lo-fi music bed
        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.value = 1.05;
        this.sfxBus.connect(this.masterGain);

        // Warm lo-fi tape bus (gentle low-pass warmth roll-off)
        const tapeFilter = this.ctx.createBiquadFilter();
        tapeFilter.type = 'lowpass';
        tapeFilter.frequency.value = 1150;
        tapeFilter.Q.value = 0.65;
        tapeFilter.connect(this.masterGain);

        this.musicBus = this.ctx.createGain();
        this.musicBus.gain.value = 0.62;
        this.musicBus.connect(tapeFilter);

        // Hazy lo-fi feedback delay loop (warm smeared echoes)
        this.delayIn = this.ctx.createGain();
        this.delayIn.gain.value = 0.34;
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

        // Build reusable warm pink noise (ambient bed) + bright noise (splashes/cracks/whips)
        this.noiseBuffer = this.createNoiseBuffer(this.ctx, 3.0);
        this.brightNoiseBuffer = this.createBrightNoiseBuffer(this.ctx, 1.5);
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

  private createBrightNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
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
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.95, this.ctx.currentTime, 0.08);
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
    if (this.muted || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const freq = this.collectScale[this.noteIndex % this.collectScale.length];
    this.noteIndex++;

    this.playDryAndWetKey(freq, now, 0.55, 0.16, 1800);
    if (leveledUp) {
      this.playDryAndWetKey(freq * 1.25, now + 0.11, 0.7, 0.16, 1900);
      this.playDryAndWetKey(freq * 1.5, now + 0.22, 1.0, 0.18, 2100);
    }
  }

  public playJumpLaunch(finisher = false): void {
    if (this.muted || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    // Crisp water breach whoosh + buoyant upward leap sweep
    this.playWaterWhoosh(now, finisher ? 0.34 : 0.26, finisher ? 1650 : 1250, finisher ? 0.36 : 0.28, true);
    this.playPitchSweep(now, finisher ? 0.28 : 0.2, 190, finisher ? 640 : 480, 'sine', finisher ? 0.24 : 0.18);
    if (finisher) {
      this.playPitchSweep(now + 0.04, 0.24, 330, 880, 'triangle', 0.16);
    }
  }

  public playJumpSplashdown(): void {
    if (this.muted || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    // Juicy plop & bubbly re-entry splash
    this.playWaterWhoosh(now, 0.28, 1150, 0.3, true);
    this.playPitchSweep(now, 0.16, 360, 95, 'sine', 0.24);
  }

  public playBoatWobble(interrupted = false): void {
    if (this.muted || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    // Hollow wooden hull slosh + creak when a jump rocks the boat
    this.playPitchSweep(now, 0.24, 175, 72, 'triangle', 0.32);
    this.playWaterWhoosh(now, 0.26, 980, 0.32, true);
    if (interrupted) {
      // Snappy disrupt chime so the player hears the cancelled attack clearly
      this.playPitchSweep(now + 0.02, 0.14, 720, 440, 'triangle', 0.2);
      this.playDryAndWetKey(587.33, now + 0.04, 0.35, 0.15, 1900);
    }
  }

  public playFinisherSlam(): void {
    if (this.muted || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    // Heavy body-slam crunch onto the wooden deck
    this.playPitchSweep(now, 0.28, 260, 42, 'sine', 0.62);
    this.playPitchSweep(now, 0.15, 780, 180, 'triangle', 0.42);
    this.playWaterWhoosh(now, 0.25, 2500, 0.48, true);
  }

  public playFishermanResurface(): void {
    if (this.muted || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    // Bubbly splash pop as Dale breaches back to the surface
    this.playWaterWhoosh(now, 0.3, 1350, 0.32, true);
    this.playPitchSweep(now, 0.16, 170, 420, 'sine', 0.22);
  }

  public playChopperPulse(proximity: number): void {
    if (this.muted || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const vol = Math.max(0.015, Math.min(1, proximity)) * 0.17;
    // Soft low-poly rotor blade "thup" pulse
    this.playPitchSweep(now, 0.068, 92, 46, 'triangle', vol);
    this.playWaterWhoosh(now, 0.055, 620, vol * 0.72, false);
  }

  public playClawGrab(): void {
    if (this.muted || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    // Snappy metallic 3-prong clamp clack
    this.playPitchSweep(now, 0.07, 1520, 480, 'sawtooth', 0.22, 2400);
    this.playPitchSweep(now + 0.02, 0.09, 860, 260, 'triangle', 0.28);
  }

  public playHoistWhoosh(): void {
    if (this.muted || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    // Winch reel zip + splash as Dale lifts clear of the pond
    this.playWaterWhoosh(now, 0.26, 1250, 0.28, true);
    this.playPitchSweep(now, 0.32, 240, 620, 'sine', 0.18);
  }

  public playAttack(style: 'basic' | 'iron_jaws' | 'tesla_coil' = 'basic'): void {
    if (this.muted || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    if (style === 'tesla_coil') {
      // High-voltage electric arc discharge & crackle
      this.playWaterWhoosh(now, 0.22, 3400, 0.34, true);
      this.playPitchSweep(now, 0.09, 1950, 520, 'sawtooth', 0.24, 3200);
      this.playPitchSweep(now + 0.045, 0.11, 2400, 680, 'square', 0.16, 3000);
      this.playPitchSweep(now + 0.02, 0.16, 320, 140, 'triangle', 0.24);
      return;
    }
    const ironJaws = style === 'iron_jaws';
    // Crisp tail-whip hydro slash + snappy forward lunge pop
    this.playWaterWhoosh(now, 0.2, ironJaws ? 1950 : 1650, ironJaws ? 0.38 : 0.32, true);
    this.playPitchSweep(now, 0.13, 240, 560, 'triangle', 0.22);
    if (ironJaws) {
      // Heavy metallic steel jaw snap right at bite closure
      this.playPitchSweep(now + 0.06, 0.075, 1650, 420, 'sawtooth', 0.24, 2400);
      this.playPitchSweep(now + 0.065, 0.06, 980, 290, 'triangle', 0.28);
    }
  }

  public playBoatHit(style: 'basic' | 'iron_jaws' | 'tesla_coil' = 'basic'): void {
    if (this.muted || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const heavy = style !== 'basic';

    // Punchy hollow wooden hull thud
    this.playPitchSweep(now, 0.22, heavy ? 225 : 195, 56, 'sine', heavy ? 0.56 : 0.46);
    // Mid-frequency woody knock resonance so it cuts right through combat drones
    this.playPitchSweep(now, 0.1, heavy ? 680 : 540, 210, 'triangle', heavy ? 0.38 : 0.3);
    // Crisp splintering wood crunch burst
    this.playWaterWhoosh(now, 0.17, heavy ? 2600 : 2200, heavy ? 0.44 : 0.36, true);
    if (style === 'iron_jaws') {
      // Metallic bite clang overtone
      this.playPitchSweep(now, 0.14, 1480, 620, 'triangle', 0.22);
    } else if (style === 'tesla_coil') {
      // Sizzling high-voltage shock zap across the boat
      this.playPitchSweep(now, 0.12, 2200, 460, 'sawtooth', 0.26, 3600);
      this.playPitchSweep(now + 0.055, 0.11, 1750, 380, 'square', 0.18, 2800);
      this.playWaterWhoosh(now + 0.02, 0.16, 4200, 0.28, true);
    }
  }

  public playWormCollect(): void {
    if (this.muted || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    // Bouncy gummy pop + cheerful candy sparkle
    this.playPitchSweep(now, 0.11, 320, 760, 'sine', 0.26);
    this.playDryAndWetKey(659.25, now + 0.04, 0.42, 0.17, 2200);
    this.playDryAndWetKey(880.0, now + 0.11, 0.5, 0.17, 2400);
  }

  public playShopPurchase(): void {
    if (this.muted || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    // Crisp upbeat sushi-stall pentatonic chime
    this.playDryAndWetKey(523.25, now, 0.5, 0.18, 2200);
    this.playDryAndWetKey(659.25, now + 0.08, 0.55, 0.18, 2300);
    this.playDryAndWetKey(783.99, now + 0.16, 0.65, 0.2, 2400);
    this.playDryAndWetKey(1046.5, now + 0.24, 0.95, 0.22, 2600);
  }

  public playBoatSink(): void {
    if (this.muted || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;

    // Heavy wooden crack + dramatic splashdown + deep sub-drop
    this.playWaterWhoosh(now, 0.22, 2100, 0.38, true);
    this.playWaterWhoosh(now + 0.05, 0.72, 820, 0.44, true);
    this.playPitchSweep(now, 0.72, 130, 38, 'sine', 0.42);

    // Clear triumphant lo-fi chord swell (dry + echo tail)
    this.playDryAndWetKey(392.0, now + 0.16, 1.15, 0.17, 1600);
    this.playDryAndWetKey(493.88, now + 0.28, 1.25, 0.17, 1600);
    this.playDryAndWetKey(587.33, now + 0.4, 1.5, 0.2, 1800);
  }

  public playFishermanCast(): void {
    if (this.muted || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;

    // 1. Crisp fishing-reel ratchet clicks (instant unmistakable wind-up cue)
    for (let i = 0; i < 4; i++) {
      const clickTime = now + i * 0.065;
      this.playPitchSweep(clickTime, 0.032, 1250 + i * 160, 720 + i * 90, 'triangle', 0.22);
    }

    // 2. Rising rod backswing whip swoosh
    this.playWaterWhoosh(now + 0.1, 0.32, 2300, 0.3, true);

    // 3. Subtle rising tension cue tone right before the slam
    this.playPitchSweep(now + 0.2, 0.38, 420, 740, 'sine', 0.16);
  }

  public playFishermanSplash(): void {
    if (this.muted || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;

    // Snappy whip crack into heavy lure water splashdown
    this.playWaterWhoosh(now, 0.32, 1450, 0.42, true);
    this.playPitchSweep(now, 0.18, 340, 82, 'sine', 0.36);
    this.playPitchSweep(now + 0.02, 0.1, 780, 290, 'triangle', 0.22);
  }

  public playPlayerHit(): void {
    if (this.muted || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;

    // Punchy underwater impact thump + crisp hurt sting + splash slap
    this.playPitchSweep(now, 0.24, 210, 52, 'triangle', 0.48);
    this.playPitchSweep(now, 0.18, 460, 215, 'sawtooth', 0.18, 1100);
    this.playWaterWhoosh(now, 0.18, 1300, 0.34, true);
  }

  public playPlayerDeath(): void {
    if (this.muted || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    // Clear descending lo-fi minor cadence (immediate dry + warm echo tail)
    this.playWaterWhoosh(now, 0.45, 700, 0.28, true);
    this.playDryAndWetKey(329.63, now, 0.85, 0.2, 1200);
    this.playDryAndWetKey(293.66, now + 0.22, 0.85, 0.19, 1100);
    this.playDryAndWetKey(261.63, now + 0.44, 0.95, 0.19, 1000);
    this.playDryAndWetKey(220.0, now + 0.68, 1.65, 0.22, 920);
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

  private playDryAndWetKey(
    freq: number,
    startTime: number,
    duration: number,
    volume: number,
    cutoffHz: number
  ): void {
    if (!this.sfxBus) return;
    this.playLoFiKey(freq, startTime, duration, volume, this.sfxBus, cutoffHz);
    if (this.delayIn) {
      this.playLoFiKey(freq, startTime, duration, volume * 0.55, this.delayIn, cutoffHz * 0.8);
    }
  }

  private playPitchSweep(
    startTime: number,
    duration: number,
    startHz: number,
    endHz: number,
    type: OscillatorType,
    volume: number,
    cutoffHz?: number
  ): void {
    if (!this.ctx || !this.sfxBus) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startHz, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endHz), startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + Math.min(0.012, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    if (cutoffHz) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(cutoffHz, startTime);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }

    gain.connect(this.sfxBus);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.03);
  }

  private playWaterWhoosh(
    startTime: number,
    duration: number,
    peakHz: number,
    volume: number,
    bright = false
  ): void {
    const buffer = bright ? this.brightNoiseBuffer : this.noiseBuffer;
    if (!this.ctx || !buffer || !this.sfxBus) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(peakHz * 0.45, startTime);
    filter.frequency.exponentialRampToValueAtTime(peakHz, startTime + duration * 0.35);
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, peakHz * 0.3), startTime + duration);
    filter.Q.value = bright ? 0.9 : 1.1;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    src.start(startTime);
    src.stop(startTime + duration + 0.04);
  }
}
