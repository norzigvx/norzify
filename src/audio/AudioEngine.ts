import Hls from 'hls.js';
import { EQ_FREQUENCIES } from '../utils/format';

export interface EngineCallbacks {
  onTimeUpdate: (currentTime: number, duration: number, buffered: number) => void;
  onEnded: () => void;
  onNearEnd: () => void;
  onPlayStateChange: (isPlaying: boolean) => void;
  onError: (message: string) => void;
}

interface Deck {
  audio: HTMLAudioElement;
  source: MediaElementAudioSourceNode;
  gain: GainNode;
  hls: Hls | null;
}

/**
 * Dual-Deck Web Audio API + Native hls.js MSE Engine:
 * - Instant SoundCloud / HLS playback & ~50ms native seeking via hls.js MediaSource Extensions
 * - Seamless 0..12s Crossfade between Deck A and Deck B
 * - 10-Band BiquadFilterNode Graphic Equalizer (32Hz..16kHz)
 * - ReplayGain + DynamicsCompressor Loudness Equalization
 * - Real-time AnalyserNode for 60fps Canvas Spectrum & Waveform
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private decks: [Deck, Deck] | null = null;
  private activeIdx: 0 | 1 = 0;

  private eqFilters: BiquadFilterNode[] = [];
  private bassBoostFilter: BiquadFilterNode | null = null;
  private reverbDryGain: GainNode | null = null;
  private reverbWetGain: GainNode | null = null;
  private reverbConvolver: ConvolverNode | null = null;
  private panner8D: StereoPannerNode | null = null;
  private lfo8D: OscillatorNode | null = null;
  private lfo8DGain: GainNode | null = null;
  private replayGainNode: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;

  private fxReverb = false;
  private fxReverbAmount = 0.48;
  private fxBassBoost = false;
  private fxBassDb = 8.5;
  private fx8D = false;
  private fx8DSpeed = 0.16;

  private volume = 0.85;
  private muted = false;
  private outputDeviceId = 'default';
  private crossfadeSec = 0;
  private normalizeEnabled = true;
  private playbackRate = 1.0;
  private preservePitch = true;
  private eqBands = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  private nearEndTriggered = false;
  private seekingTarget: { time: number; until: number } | null = null;
  private fallbackDuration = 0;
  private callbacks: EngineCallbacks;

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
  }

  private ensureInit(): void {
    if (this.ctx && this.decks) return;

    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx = new AudioCtx();
    this.ctx = ctx;

    this.eqFilters = EQ_FREQUENCIES.map((freq, idx) => {
      const f = ctx.createBiquadFilter();
      f.type = idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
      f.frequency.value = freq;
      f.Q.value = 1.4;
      f.gain.value = this.eqBands[idx] || 0;
      return f;
    });

    for (let i = 0; i < this.eqFilters.length - 1; i++) {
      this.eqFilters[i].connect(this.eqFilters[i + 1]);
    }

    this.bassBoostFilter = ctx.createBiquadFilter();
    this.bassBoostFilter.type = 'lowshelf';
    this.bassBoostFilter.frequency.value = 70;
    this.bassBoostFilter.gain.value = this.fxBassBoost ? this.fxBassDb : 0;

    // Lush studio stereo impulse response for real-time Reverb & 8D spatial air
    this.reverbConvolver = ctx.createConvolver();
    this.reverbConvolver.buffer = this.createReverbImpulse(ctx, 2.7, 2.5);

    this.reverbDryGain = ctx.createGain();
    this.reverbWetGain = ctx.createGain();

    // 8D Audio Stereo Panner + smooth LFO
    this.panner8D = ctx.createStereoPanner();
    this.panner8D.pan.value = 0;

    this.lfo8D = ctx.createOscillator();
    this.lfo8D.type = 'sine';
    this.lfo8D.frequency.value = this.fx8DSpeed;

    this.lfo8DGain = ctx.createGain();
    this.lfo8DGain.gain.value = this.fx8D ? 0.86 : 0;
    this.lfo8D.connect(this.lfo8DGain);
    this.lfo8DGain.connect(this.panner8D.pan);
    this.lfo8D.start();

    this.replayGainNode = ctx.createGain();
    this.replayGainNode.gain.value = 1;

    this.compressor = ctx.createDynamicsCompressor();
    this.applyNormalizationParams();

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.82;

    // Signal graph: EQ -> BassBoost -> (Dry + Convolver/Wet) -> 8D Panner -> ReplayGain -> Compressor -> Master -> Analyser
    this.eqFilters[this.eqFilters.length - 1].connect(this.bassBoostFilter);
    this.bassBoostFilter.connect(this.reverbDryGain);
    this.bassBoostFilter.connect(this.reverbConvolver);
    this.reverbConvolver.connect(this.reverbWetGain);
    this.reverbDryGain.connect(this.panner8D);
    this.reverbWetGain.connect(this.panner8D);
    this.panner8D.connect(this.replayGainNode);
    this.replayGainNode.connect(this.compressor);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    this.applyAudioFxParams();

    const makeDeck = (deckIndex: 0 | 1): Deck => {
      const audio = document.createElement('audio');
      audio.crossOrigin = 'anonymous';
      audio.preload = 'auto';
      audio.playbackRate = this.playbackRate;
      (audio as any).preservesPitch = this.preservePitch;
      audio.style.display = 'none';
      document.body.appendChild(audio);

      const source = ctx.createMediaElementSource(audio);
      const gain = ctx.createGain();
      gain.gain.value = deckIndex === 0 ? 1 : 0;
      source.connect(gain);
      gain.connect(this.eqFilters[0]);

      audio.addEventListener('timeupdate', () => {
        if (this.activeIdx !== deckIndex) return;
        const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : this.fallbackDuration;
        let buffered = 0;
        if (audio.buffered.length > 0 && dur > 0) {
          buffered = Math.min(1, audio.buffered.end(audio.buffered.length - 1) / dur);
        }
        // Prevent stale timeupdate events during HLS/stream seek from teleporting the progress bar back
        if (this.seekingTarget) {
          if (Date.now() < this.seekingTarget.until) {
            if (audio.seeking || Math.abs(audio.currentTime - this.seekingTarget.time) > 1.5) {
              this.callbacks.onTimeUpdate(this.seekingTarget.time, dur, buffered);
              return;
            }
          }
          this.seekingTarget = null;
        }
        if (audio.seeking) return;
        this.callbacks.onTimeUpdate(audio.currentTime, dur, buffered);

        if (
          this.crossfadeSec > 0 &&
          dur > this.crossfadeSec + 3 &&
          !this.nearEndTriggered &&
          dur - audio.currentTime <= this.crossfadeSec
        ) {
          this.nearEndTriggered = true;
          this.callbacks.onNearEnd();
        }
      });

      audio.addEventListener('seeked', () => {
        if (this.activeIdx !== deckIndex) return;
        this.seekingTarget = null;
        const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : this.fallbackDuration;
        let buffered = 0;
        if (audio.buffered.length > 0 && dur > 0) {
          buffered = Math.min(1, audio.buffered.end(audio.buffered.length - 1) / dur);
        }
        this.callbacks.onTimeUpdate(audio.currentTime, dur, buffered);
      });

      audio.addEventListener('ended', () => {
        if (this.activeIdx !== deckIndex) return;
        if (!this.nearEndTriggered) {
          this.callbacks.onEnded();
        }
      });

      audio.addEventListener('loadedmetadata', () => {
        this.applyRateToAudio(audio);
      });

      audio.addEventListener('play', () => {
        this.applyRateToAudio(audio);
        if (this.activeIdx === deckIndex) this.callbacks.onPlayStateChange(true);
      });

      audio.addEventListener('pause', () => {
        if (this.activeIdx === deckIndex) this.callbacks.onPlayStateChange(false);
      });

      audio.addEventListener('error', () => {
        if (this.activeIdx === deckIndex && audio.getAttribute('src')) {
          this.callbacks.onError('Не удалось воспроизвести аудиопоток');
        }
      });

      return { audio, source, gain, hls: null };
    };

    this.decks = [makeDeck(0), makeDeck(1)];
    if (this.outputDeviceId && this.outputDeviceId !== 'default') {
      this.applyOutputDevice(this.outputDeviceId).catch(() => {});
    }
  }

  private detachHls(deck: Deck): void {
    if (deck.hls) {
      deck.hls.destroy();
      deck.hls = null;
    }
  }

  private loadIntoDeck(deck: Deck, url: string): Promise<void> {
    this.detachHls(deck);

    if (url.includes('.m3u8') && Hls.isSupported()) {
      return new Promise((resolve, reject) => {
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          startFragPrefetch: true,
          maxBufferLength: 14,
          maxMaxBufferLength: 28,
          backBufferLength: 10,
          maxBufferSize: 18 * 1000 * 1000,
          abrEwmaDefaultEstimate: 5000000
        });
        deck.hls = hls;

        let settled = false;
        const rejectAbort = () => {
          if (settled) return;
          settled = true;
          const err = new Error('Playback aborted');
          err.name = 'AbortError';
          reject(err);
        };

        hls.on(Hls.Events.DESTROYING, rejectAbort);

        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (settled) return;
          settled = true;
          this.applyRateToAudio(deck.audio);
          deck.audio.play().then(resolve).catch(reject);
        });

        hls.on(Hls.Events.ERROR, (_, data) => {
          if (data.fatal) {
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
              hls.startLoad();
            } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
              hls.recoverMediaError();
            } else {
              if (!settled) {
                settled = true;
                reject(new Error('Ошибка HLS потока'));
              }
              hls.destroy();
            }
          }
        });

        hls.loadSource(url);
        hls.attachMedia(deck.audio);
      });
    }

    deck.audio.src = url;
    deck.audio.currentTime = 0;
    this.applyRateToAudio(deck.audio);
    return deck.audio.play();
  }

  private getActiveDeck(): Deck {
    this.ensureInit();
    return this.decks![this.activeIdx];
  }

  /**
   * Immediately halts all active audio playback and detaches HLS streams
   * so the previous track never continues playing while a new track resolves.
   */
  stopImmediately(): void {
    if (!this.decks) return;
    for (const deck of this.decks) {
      try {
        deck.audio.pause();
        this.detachHls(deck);
        deck.audio.removeAttribute('src');
        deck.audio.load();
      } catch {
        // ignore
      }
    }
    this.nearEndTriggered = false;
    this.seekingTarget = null;
  }

  async playUrl(url: string, replayGainDb = 0, useCrossfade = false, fallbackDuration = 0): Promise<void> {
    this.ensureInit();
    if (this.ctx!.state === 'suspended') {
      await this.ctx!.resume();
    }

    this.fallbackDuration = fallbackDuration || 0;
    this.applyAudioFxParams();
    const now = this.ctx!.currentTime;
    const prevDeck = this.decks![this.activeIdx];
    const shouldFade = useCrossfade && this.crossfadeSec > 0 && !prevDeck.audio.paused;

    if (shouldFade) {
      const nextIdx: 0 | 1 = this.activeIdx === 0 ? 1 : 0;
      const nextDeck = this.decks![nextIdx];
      this.activeIdx = nextIdx;
      this.nearEndTriggered = false;

      // Fade out previous deck
      prevDeck.gain.gain.cancelScheduledValues(now);
      prevDeck.gain.gain.setValueAtTime(prevDeck.gain.gain.value, now);
      prevDeck.gain.gain.linearRampToValueAtTime(0, now + this.crossfadeSec);
      setTimeout(() => {
        if (this.activeIdx !== (nextIdx === 0 ? 1 : 0)) {
          prevDeck.audio.pause();
          this.detachHls(prevDeck);
          prevDeck.audio.removeAttribute('src');
        }
      }, this.crossfadeSec * 1000 + 150);

      // Fade in next deck
      nextDeck.gain.gain.cancelScheduledValues(now);
      nextDeck.gain.gain.setValueAtTime(0.001, now);
      nextDeck.gain.gain.linearRampToValueAtTime(1, now + this.crossfadeSec);

      this.applyReplayGain(replayGainDb);
      await this.loadIntoDeck(nextDeck, url);
    } else {
      prevDeck.audio.pause();
      const otherDeck = this.decks![this.activeIdx === 0 ? 1 : 0];
      otherDeck.audio.pause();
      this.detachHls(otherDeck);
      if (otherDeck.audio.getAttribute('src')) {
        otherDeck.audio.removeAttribute('src');
        otherDeck.audio.load();
      }
      otherDeck.gain.gain.setValueAtTime(0, now);

      this.nearEndTriggered = false;
      prevDeck.gain.gain.cancelScheduledValues(now);
      prevDeck.gain.gain.setValueAtTime(1, now);

      this.applyReplayGain(replayGainDb);
      await this.loadIntoDeck(prevDeck, url);
    }
  }

  async togglePlay(): Promise<void> {
    const deck = this.getActiveDeck();
    if (!deck.audio.src && !deck.hls) return;
    if (this.ctx!.state === 'suspended') await this.ctx!.resume();
    if (deck.audio.paused) await deck.audio.play();
    else deck.audio.pause();
  }

  async resume(): Promise<void> {
    const deck = this.getActiveDeck();
    if (!deck.audio.src && !deck.hls) return;
    if (this.ctx!.state === 'suspended') await this.ctx!.resume();
    if (deck.audio.paused) await deck.audio.play();
  }

  isPaused(): boolean {
    if (!this.decks) return true;
    return this.decks[this.activeIdx].audio.paused;
  }

  pause(): void {
    if (!this.decks) return;
    this.decks[this.activeIdx].audio.pause();
  }

  seek(seconds: number): void {
    if (!this.decks) return;
    const audio = this.decks[this.activeIdx].audio;
    const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : this.fallbackDuration;
    if (Number.isFinite(seconds) && seconds >= 0) {
      const clamped =
        dur > 0
          ? Math.max(0, Math.min(dur > 2 ? dur - 0.5 : Math.max(0, dur - 0.15), seconds))
          : Math.max(0, seconds);
      this.seekingTarget = { time: clamped, until: Date.now() + 900 };
      try {
        audio.currentTime = clamped;
      } catch {
        this.seekingTarget = null;
      }
    }
  }

  getCurrentTime(): number {
    if (!this.decks) return 0;
    if (this.seekingTarget && Date.now() < this.seekingTarget.until) {
      return this.seekingTarget.time;
    }
    const t = this.decks[this.activeIdx].audio.currentTime;
    return Number.isFinite(t) ? t : 0;
  }

  getDuration(): number {
    if (!this.decks) return this.fallbackDuration || 0;
    const d = this.decks[this.activeIdx].audio.duration;
    return Number.isFinite(d) && d > 0 ? d : this.fallbackDuration || 0;
  }

  getPlaybackRate(): number {
    return Number.isFinite(this.playbackRate) && this.playbackRate > 0 ? this.playbackRate : 1;
  }

  getOutputLatency(): number {
    if (!this.ctx) return 0;
    const base = Number((this.ctx as any).baseLatency) || 0;
    const out = Number((this.ctx as any).outputLatency) || 0;
    return Math.max(0, Math.min(0.35, base + out));
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  setEqBand(index: number, gainDb: number): void {
    const clamped = Math.max(-12, Math.min(12, gainDb));
    this.eqBands[index] = clamped;
    if (this.eqFilters[index] && this.ctx) {
      this.eqFilters[index].gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.03);
    }
  }

  setAllEqBands(bands: number[]): void {
    bands.forEach((g, idx) => this.setEqBand(idx, g));
  }

  setCrossfade(seconds: number): void {
    this.crossfadeSec = Math.max(0, Math.min(12, seconds));
  }

  private applyRateToAudio(audio: HTMLAudioElement): void {
    audio.defaultPlaybackRate = this.playbackRate;
    audio.playbackRate = this.playbackRate;
    (audio as any).preservesPitch = this.preservePitch;
  }

  setPlaybackRate(rate: number, preservePitch = true): void {
    this.playbackRate = Math.max(0.5, Math.min(1.6, rate));
    this.preservePitch = preservePitch;
    if (!this.decks) return;
    for (const d of this.decks) {
      this.applyRateToAudio(d.audio);
    }
  }

  setAudioFx(opts: {
    reverb: boolean;
    reverbAmount: number;
    bassBoost: boolean;
    bassDb: number;
    audio8D: boolean;
    speed8D: number;
  }): void {
    this.fxReverb = opts.reverb;
    this.fxReverbAmount = Math.max(0.1, Math.min(0.95, opts.reverbAmount));
    this.fxBassBoost = opts.bassBoost;
    this.fxBassDb = Math.max(2, Math.min(14, opts.bassDb));
    this.fx8D = opts.audio8D;
    this.fx8DSpeed = Math.max(0.06, Math.min(0.45, opts.speed8D));
    this.applyAudioFxParams();
  }

  private createReverbImpulse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        const white = Math.random() * 2 - 1;
        // Soft low-pass smoothing for warm studio hall tail
        lp = lp * 0.45 + white * 0.55;
        data[i] = lp * env;
      }
    }
    return impulse;
  }

  private applyAudioFxParams(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    if (this.bassBoostFilter) {
      this.bassBoostFilter.gain.setTargetAtTime(this.fxBassBoost ? this.fxBassDb : 0, now, 0.04);
    }

    if (this.reverbDryGain && this.reverbWetGain) {
      // 8D Audio adds subtle room air even if Reverb toggle is off
      const wet = this.fxReverb ? this.fxReverbAmount : this.fx8D ? 0.14 : 0;
      const dry = this.fxReverb ? Math.max(0.55, 1 - wet * 0.35) : 1;
      this.reverbWetGain.gain.setTargetAtTime(wet, now, 0.05);
      this.reverbDryGain.gain.setTargetAtTime(dry, now, 0.05);
    }

    if (this.lfo8D && this.lfo8DGain && this.panner8D) {
      this.lfo8D.frequency.setTargetAtTime(this.fx8DSpeed, now, 0.05);
      this.lfo8DGain.gain.setTargetAtTime(this.fx8D ? 0.86 : 0, now, 0.08);
      if (!this.fx8D) {
        this.panner8D.pan.setTargetAtTime(0, now, 0.06);
      }
    }
  }

  setNormalization(enabled: boolean): void {
    this.normalizeEnabled = enabled;
    this.applyNormalizationParams();
  }

  private applyReplayGain(db: number): void {
    if (!this.replayGainNode || !this.ctx) return;
    const linear = this.normalizeEnabled ? Math.pow(10, Math.max(-12, Math.min(6, db)) / 20) : 1;
    this.replayGainNode.gain.setTargetAtTime(linear, this.ctx.currentTime, 0.05);
  }

  private applyNormalizationParams(): void {
    if (!this.compressor) return;
    if (this.normalizeEnabled) {
      this.compressor.threshold.value = -18;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.005;
      this.compressor.release.value = 0.18;
    } else {
      this.compressor.threshold.value = 0;
      this.compressor.ratio.value = 1;
    }
  }

  getFrequencyData(): Uint8Array {
    if (!this.analyser) return new Uint8Array(64);
    const buf = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(buf);
    return buf;
  }

  getWaveformData(): Uint8Array {
    if (!this.analyser) return new Uint8Array(64);
    const buf = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteTimeDomainData(buf);
    return buf;
  }

  async setOutputDevice(deviceId: string): Promise<void> {
    this.outputDeviceId = deviceId || 'default';
    await this.applyOutputDevice(this.outputDeviceId);
  }

  private async applyOutputDevice(deviceId: string): Promise<void> {
    const sinkValue = !deviceId || deviceId === 'default' ? '' : deviceId;
    if (this.ctx && typeof (this.ctx as any).setSinkId === 'function') {
      await (this.ctx as any).setSinkId(sinkValue);
    }
    if (this.decks) {
      for (const d of this.decks) {
        if (typeof (d.audio as any).setSinkId === 'function') {
          await (d.audio as any).setSinkId(deviceId || 'default').catch(() => {});
        }
      }
    }
  }
}
