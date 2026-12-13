// Original, generated music and sound effects (Web Audio). No audio files and no third-party sounds.
// Looping sounds (engine, rain, wind, traffic, skid) are each made once and only their volume changes, so nothing repeats
// or piles up. One-off sounds (footsteps, horn, doors, bumps) are short and scheduled on the audio clock.
import type { VehicleType } from "@ikole/shared";
const SOUND_KEY = "ikole:sound";
export const soundWanted = () => { try { return localStorage.getItem(SOUND_KEY) !== "off"; } catch { return true; } };
export const saveSound = (on: boolean) => { try { localStorage.setItem(SOUND_KEY, on ? "on" : "off"); } catch { /* not remembered */ } };

const BPM = 102;
const STEP = 60 / BPM / 4; // sixteenth note
const hz = (semitonesFromA: number) => 220 * Math.pow(2, semitonesFromA / 12);
// A minor pentatonic, low to high: the bass ("dun dun") and a light plucked tune over it.
const BASS = [-24, -24, -24, -24, -19, -19, -17, -19]; // one per half bar
const TUNE = [0, 3, 5, 7, 10, 12, 10, 7, 5, 3, 7, 5, 3, 0, 3, 5];

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private timer = 0;
  private nextTime = 0;
  private step = 0;
  private on = true;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicLevel = 0.5;
  private sfxLevel = 0.9;
  private noiseBuffer: AudioBuffer | null = null;
  private loops: Partial<Record<"rain" | "wind" | "traffic" | "skid" | "crowd", { gain: GainNode; filter: BiquadFilterNode }>> = {};
  private sirenNodes: { gain: GainNode } | null = null;
  private hornNodes: { gain: GainNode; oscs: OscillatorNode[] } | null = null;
  private engineType: VehicleType | null = null;
  private lastImpact = 0;
  private nextCritter = 0;

  /** Must be called from a click or key press, which browsers require before any sound. */
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.on ? 0.5 : 0;
    this.master.connect(this.ctx.destination);
    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = this.musicLevel * 0.45;
    this.musicBus.connect(this.master);
    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = this.sfxLevel;
    this.sfxBus.connect(this.master);
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 100);
  }

  setOn(on: boolean) {
    this.on = on;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.05);
  }

  /** Volumes from 0 to 1, for the music and for everything else. */
  setLevels(music: number, sfx: number) {
    this.musicLevel = music; this.sfxLevel = sfx;
    if (!this.ctx) return;
    this.musicBus?.gain.setTargetAtTime(music * 0.45, this.ctx.currentTime, 0.05);
    this.sfxBus?.gain.setTargetAtTime(sfx, this.ctx.currentTime, 0.05);
  }

  stop() {
    window.clearInterval(this.timer);
    this.engineOsc = null;
    this.engineGain = null;
    this.loops = {};
    this.hornNodes = null;
    this.sirenNodes = null;
    void this.ctx?.close();
    this.ctx = null;
    this.master = null;
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx) return;
    while (this.nextTime < ctx.currentTime + 0.3) {
      this.play(this.step, this.nextTime);
      this.nextTime += STEP;
      this.step = (this.step + 1) % 64;
    }
  }

  private tone(freq: number, t: number, length: number, type: OscillatorType, peak: number, glideTo?: number, bus: GainNode | null = this.musicBus) {
    const ctx = this.ctx!, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + length);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(bus ?? this.master!);
    o.start(t);
    o.stop(t + length + 0.05);
  }

  /** Two seconds of white noise, made once and shared by every noisy sound. */
  private noiseSource(loop: boolean) {
    const ctx = this.ctx!;
    if (!this.noiseBuffer) {
      this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = loop;
    return src;
  }

  private noise(t: number, length: number, peak: number, highpass: number, bus: GainNode | null = this.musicBus, type: BiquadFilterType = "highpass") {
    const ctx = this.ctx!;
    const src = this.noiseSource(false), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = type;
    f.frequency.value = highpass;
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(f).connect(g).connect(bus ?? this.master!);
    src.start(t, Math.random() * 1.5);
    src.stop(t + length + 0.05);
  }

  private loop(name: "rain" | "wind" | "traffic" | "skid" | "crowd", type: BiquadFilterType, freq: number, q = 0.7) {
    let l = this.loops[name];
    if (!l && this.ctx && this.sfxBus) {
      const src = this.noiseSource(true), filter = this.ctx.createBiquadFilter(), gain = this.ctx.createGain();
      filter.type = type; filter.frequency.value = freq; filter.Q.value = q;
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.sfxBus);
      src.start();
      l = this.loops[name] = { gain, filter };
    }
    return l;
  }

  /**
   * The sound of the town around the player, called a few times a second: rain, wind, distant traffic, and birds by day or
   * crickets at night. `traffic` is 0 to 1 for how much traffic is close by.
   */
  ambient({ rain, night, traffic, wind, crowd = 0, siren = 0 }: { rain: number; night: number; traffic: number; wind: number; crowd?: number; siren?: number }) {
    const ctx = this.ctx;
    if (!ctx || !this.on) return;
    const t = ctx.currentTime;
    // People talking nearby: a murmur that swells and fades, like voices rather than a steady hiss.
    const c = this.loop("crowd", "bandpass", 650, 1.4);
    c?.gain.gain.setTargetAtTime(crowd * (0.025 + Math.random() * 0.03), t, 0.15);
    c?.filter.frequency.setTargetAtTime(500 + Math.random() * 400, t, 0.1);
    this.siren(siren);
    this.loop("rain", "highpass", 900)?.gain.gain.setTargetAtTime(rain * 0.22, t, 0.4);
    const w = this.loop("wind", "lowpass", 380);
    w?.gain.gain.setTargetAtTime(0.025 + wind * 0.07, t, 0.8);
    w?.filter.frequency.setTargetAtTime(280 + Math.sin(t * 0.3) * 120 + wind * 200, t, 1);
    this.loop("traffic", "lowpass", 160)?.gain.gain.setTargetAtTime(traffic * 0.09, t, 0.6);
    // Now and then: a bird call by day, a cricket chirp at night. Not in heavy rain.
    if (t > this.nextCritter && rain < 0.5) {
      this.nextCritter = t + 1.5 + Math.random() * 4;
      const bus = this.sfxBus;
      if (night > 0.6) for (let k = 0; k < 3; k++) this.tone(4300 + Math.random() * 300, t + k * 0.07, 0.04, "sine", 0.025, undefined, bus);
      else if (night < 0.3) { const f0 = 1800 + Math.random() * 1600; this.tone(f0, t, 0.12, "sine", 0.03, f0 * 1.4, bus); this.tone(f0 * 1.2, t + 0.16, 0.1, "sine", 0.025, f0 * 0.9, bus); }
    }
  }

  /** Tyres squealing while braking hard or cornering fast. 0 is silent. */
  skid(level: number) {
    if (!this.ctx) return;
    this.loop("skid", "bandpass", 2400, 4)?.gain.gain.setTargetAtTime(level * 0.12, this.ctx.currentTime, 0.06);
  }

  /** Held horn: a two-tone car horn, or a higher single beep on a motorcycle. */
  horn(on: boolean) {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus) return;
    const t = ctx.currentTime;
    if (on && !this.hornNodes) {
      const gain = ctx.createGain(), f = ctx.createBiquadFilter();
      f.type = "lowpass"; f.frequency.value = 2200;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      const pitches = this.engineType === "bike" ? [610] : this.engineType === "bus" || this.engineType === "truck" ? [262, 330] : [405, 508];
      const oscs = pitches.map((hzv) => { const o = ctx.createOscillator(); o.type = "square"; o.frequency.value = hzv; o.connect(f); o.start(); return o; });
      f.connect(gain).connect(this.sfxBus);
      this.hornNodes = { gain, oscs };
    } else if (!on && this.hornNodes) {
      const { gain, oscs } = this.hornNodes;
      gain.gain.setTargetAtTime(0.0001, t, 0.03);
      oscs.forEach((o) => o.stop(t + 0.2));
      this.hornNodes = null;
    }
  }

  /** A bump: a thud and a rattle, louder for a harder hit. Never more than a few a second. */
  impact(strength: number) {
    const ctx = this.ctx;
    if (!ctx || !this.on || ctx.currentTime - this.lastImpact < 0.25) return;
    this.lastImpact = ctx.currentTime;
    const t = ctx.currentTime;
    this.tone(70, t, 0.3, "sine", 0.4 * strength + 0.1, 35, this.sfxBus);
    this.noise(t, 0.25, 0.25 * strength + 0.05, 300, this.sfxBus, "lowpass");
    this.noise(t + 0.02, 0.15, 0.12 * strength, 2500, this.sfxBus);
  }

  /**
   * A two-tone siren that rises and falls, at `level` 0 (off) to 1 (close by). Made once; only its volume changes.
   */
  siren(level: number) {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus) return;
    if (!this.sirenNodes) {
      if (level <= 0) return;
      const o = ctx.createOscillator(), lfo = ctx.createOscillator(), depth = ctx.createGain(), f = ctx.createBiquadFilter(), gain = ctx.createGain();
      o.type = "triangle"; o.frequency.value = 760;
      lfo.type = "sine"; lfo.frequency.value = 0.55; depth.gain.value = 260;
      lfo.connect(depth).connect(o.frequency);
      f.type = "lowpass"; f.frequency.value = 2400;
      gain.gain.value = 0;
      o.connect(f).connect(gain).connect(this.sfxBus);
      o.start(); lfo.start();
      this.sirenNodes = { gain };
    }
    this.sirenNodes.gain.gain.setTargetAtTime(Math.max(0, Math.min(1, level)) * 0.07, ctx.currentTime, 0.2);
  }

  /** A soft click for buttons and menus. */
  ui() {
    if (!this.ctx || !this.on) return;
    this.tone(1250, this.ctx.currentTime, 0.04, "sine", 0.05, 900, this.sfxBus);
  }

  /** A chime for a discovery or reward. */
  chime() {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime;
    [0, 4, 7, 12].forEach((n, i) => this.tone(hz(n + 12), t + i * 0.07, 0.35, "sine", 0.08, undefined, this.sfxBus));
  }

  /** A car door shutting. */
  door() {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime;
    this.tone(110, t, 0.12, "sine", 0.25, 60, this.sfxBus);
    this.noise(t, 0.08, 0.12, 900, this.sfxBus, "lowpass");
  }

  /** A short push-off for a jump. */
  jump() {
    if (!this.ctx || !this.on) return;
    this.noise(this.ctx.currentTime, 0.12, 0.06, 1200, this.sfxBus, "bandpass");
  }

  private play(step: number, t: number) {
    const inBar = step % 16;
    // Kick on the beat: the steady "dun dun dun dun".
    if (inBar % 4 === 0) this.tone(120, t, 0.18, "sine", 0.9, 45);
    // Bass walks on the off-beats of each half bar.
    if (inBar % 8 === 0 || inBar % 8 === 6) this.tone(hz(BASS[Math.floor(step / 8) % BASS.length]), t, 0.28, "triangle", 0.55);
    // Shaker on every eighth, with a rim click on the back beat.
    if (inBar % 2 === 0) this.noise(t, 0.05, 0.12, 6000);
    if (inBar === 4 || inBar === 12) this.tone(1800, t, 0.04, "square", 0.08);
    // The tune comes in after the first two bars, so the loop builds.
    if (step >= 32 && inBar % 2 === 0) {
      const note = TUNE[(step / 2) % TUNE.length];
      if (step % 8 !== 6) this.tone(hz(note + 12), t, 0.22, "sine", 0.25);
    }
  }

  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;

  /**
   * Engine note for the vehicle being driven. `level` is 0 (idle) to 1 (flat out); null switches it off.
   * Each kind of vehicle has its own pitch: a motorcycle buzzes, a lorry rumbles. The pitch rises through each "gear".
   */
  engine(level: number | null, type?: VehicleType) {
    if (!this.ctx || !this.sfxBus) return;
    if (type) this.engineType = type;
    if (!this.engineOsc) {
      if (level === null) return;
      const o = this.ctx.createOscillator(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      o.type = "sawtooth";
      f.type = "lowpass";
      f.frequency.value = 420;
      g.gain.value = 0;
      o.connect(f).connect(g).connect(this.sfxBus);
      o.start();
      this.engineOsc = o;
      this.engineGain = g;
    }
    const t = this.ctx.currentTime;
    if (level === null || !this.on) { this.engineGain!.gain.setTargetAtTime(0, t, 0.1); return; }
    const base = ({ bike: 70, saloon: 46, taxi: 45, police: 50, suv: 40, van: 40, ambulance: 41, bus: 34, truck: 30 } as Record<VehicleType, number>)[this.engineType ?? "saloon"];
    const gears = this.engineType === "bike" ? 5 : 4;
    const inGear = (level * gears) % 1;
    const rpm = level < 0.02 ? 0 : 0.35 + inGear * 0.65;
    this.engineOsc.frequency.setTargetAtTime(base + rpm * base * 1.6 + level * base * 0.5, t, 0.06);
    this.engineGain!.gain.setTargetAtTime(0.07 + level * 0.1, t, 0.08);
  }

  /** A soft footfall. */
  footstep() {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime;
    this.noise(t, 0.06, 0.1, 500, this.sfxBus);
    this.tone(95, t, 0.07, "sine", 0.12, undefined, this.sfxBus);
  }
}
