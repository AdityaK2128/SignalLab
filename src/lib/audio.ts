/* =========================================================================
   audio.ts — a tiny Web Audio helper so lessons can actually *play* signals.
   Audible range is ~20 Hz–20 kHz, so we treat the on-screen "frequency" as
   audio frequency directly. One shared AudioContext, created on first use
   (browsers require a user gesture before audio can start).
   ========================================================================= */

let ctx: AudioContext | null = null;

export function getAudioContext(): AudioContext {
  if (!ctx) {
    ctx = new (window.AudioContext ||
      (window as any).webkitAudioContext)();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export type ToneType = "sine" | "square" | "triangle" | "sawtooth";

/**
 * A single steerable tone with a smoothed gain envelope (no clicks).
 * Call start() once, then nudge frequency/gain/type live.
 */
export class Tone {
  private osc: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private playing = false;
  private _freq = 440;
  private _vol = 0.15;
  private _type: ToneType = "sine";

  start() {
    if (this.playing) return;
    const ac = getAudioContext();
    this.osc = ac.createOscillator();
    this.gain = ac.createGain();
    this.osc.type = this._type;
    this.osc.frequency.value = this._freq;
    this.gain.gain.value = 0;
    this.osc.connect(this.gain).connect(ac.destination);
    this.osc.start();
    this.gain.gain.linearRampToValueAtTime(this._vol, ac.currentTime + 0.03);
    this.playing = true;
  }

  stop() {
    if (!this.playing || !this.osc || !this.gain) return;
    const ac = getAudioContext();
    this.gain.gain.cancelScheduledValues(ac.currentTime);
    this.gain.gain.setValueAtTime(this.gain.gain.value, ac.currentTime);
    this.gain.gain.linearRampToValueAtTime(0, ac.currentTime + 0.04);
    const osc = this.osc;
    setTimeout(() => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        /* already stopped */
      }
    }, 80);
    this.osc = null;
    this.gain = null;
    this.playing = false;
  }

  set frequency(f: number) {
    this._freq = f;
    if (this.osc) {
      const ac = getAudioContext();
      this.osc.frequency.setTargetAtTime(f, ac.currentTime, 0.01);
    }
  }
  set volume(v: number) {
    this._vol = v;
    if (this.gain && this.playing) {
      const ac = getAudioContext();
      this.gain.gain.setTargetAtTime(v, ac.currentTime, 0.02);
    }
  }
  set type(t: ToneType) {
    this._type = t;
    if (this.osc) this.osc.type = t;
  }
  get isPlaying() {
    return this.playing;
  }
}

/** Play a finite PCM buffer (Float32, mono) at a given sample rate. */
export function playBuffer(samples: Float32Array<ArrayBuffer>, sampleRate: number) {
  const ac = getAudioContext();
  const buf = ac.createBuffer(1, samples.length, sampleRate);
  buf.copyToChannel(samples, 0);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const g = ac.createGain();
  g.gain.value = 0.5;
  src.connect(g).connect(ac.destination);
  src.start();
  return src;
}
