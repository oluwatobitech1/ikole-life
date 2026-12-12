// Original, generated music and footsteps (Web Audio). No audio files and no third-party sounds.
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

  /** Must be called from a click or key press, which browsers require before any sound. */
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.on ? 0.22 : 0;
    this.master.connect(this.ctx.destination);
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 100);
  }

  setOn(on: boolean) {
    this.on = on;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(on ? 0.22 : 0, this.ctx.currentTime, 0.05);
  }

  stop() {
    window.clearInterval(this.timer);
    this.engineOsc = null;
    this.engineGain = null;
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

  private tone(freq: number, t: number, length: number, type: OscillatorType, peak: number, glideTo?: number) {
    const ctx = this.ctx!, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + length);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + length + 0.05);
  }

  private noise(t: number, length: number, peak: number, highpass: number) {
    const ctx = this.ctx!;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buffer;
    f.type = "highpass";
    f.frequency.value = highpass;
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(f).connect(g).connect(this.master!);
    src.start(t);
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

  /** Engine hum for the vehicle being driven. `level` is 0 (idle) to 1 (flat out); null switches it off. */
  engine(level: number | null) {
    if (!this.ctx || !this.master) return;
    if (!this.engineOsc) {
      const o = this.ctx.createOscillator(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      o.type = "sawtooth";
      f.type = "lowpass";
      f.frequency.value = 420;
      g.gain.value = 0;
      o.connect(f).connect(g).connect(this.master);
      o.start();
      this.engineOsc = o;
      this.engineGain = g;
    }
    const t = this.ctx.currentTime;
    if (level === null || !this.on) { this.engineGain!.gain.setTargetAtTime(0, t, 0.1); return; }
    this.engineOsc.frequency.setTargetAtTime(48 + level * 80, t, 0.08);
    this.engineGain!.gain.setTargetAtTime(0.1 + level * 0.12, t, 0.08);
  }

  /** A soft footfall. */
  footstep() {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime;
    this.noise(t, 0.06, 0.1, 500);
    this.tone(95, t, 0.07, "sine", 0.12);
  }
}
