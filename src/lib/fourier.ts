/* =========================================================================
   fourier.ts — the "intuition" engine behind the DFT/FFT lessons.

   The star is windingTransform(): the 3Blue1Brown-style picture of what a
   Fourier transform *is* — wrap a signal around a circle at winding frequency
   f, and track the centre of mass of the resulting curve. When f matches a
   frequency present in the signal, the wound curve becomes lopsided and the
   centre of mass swings far from the origin. That magnitude vs f IS the
   transform.

   Also: naive O(N^2) DFT (for the "why FFT is fast" timing demo), parabolic
   peak interpolation, and a robust autocorrelation pitch detector for the mic
   voice lab.
   ========================================================================= */
import { TAU } from "./dsp";

export type Vec2 = { x: number; y: number };

/**
 * Wrap a sampled signal around the origin at winding frequency `f` (cycles per
 * the signal's whole duration is NOT assumed — `f` is in cycles per second and
 * `sampleRate` ties samples to seconds). Returns the wound points and their
 * centre of mass (the "magnitude" the DFT reports at f).
 *
 * point_n = g(t_n) * e^{-i 2π f t_n}, t_n = n / sampleRate
 */
export function windingTransform(
  signal: ArrayLike<number>,
  f: number,
  sampleRate: number
): { points: Vec2[]; center: Vec2; magnitude: number } {
  const N = signal.length;
  const points: Vec2[] = new Array(N);
  let sx = 0;
  let sy = 0;
  for (let n = 0; n < N; n++) {
    const t = n / sampleRate;
    const ang = -TAU * f * t;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const g = signal[n];
    const x = g * c;
    const y = g * s;
    points[n] = { x, y };
    sx += x;
    sy += y;
  }
  const center = { x: sx / N, y: sy / N };
  return { points, center, magnitude: Math.hypot(center.x, center.y) };
}

/**
 * Sweep the winding frequency across [fMin, fMax] and return the centre-of-mass
 * magnitude at each step — i.e. the "almost-Fourier transform" plot. The x-coord
 * of the centre (the real part) is also returned, since that's what 3B1B plots
 * and it shows the characteristic spikes most cleanly.
 */
export function windingSpectrum(
  signal: ArrayLike<number>,
  sampleRate: number,
  fMin: number,
  fMax: number,
  steps: number
): { freqs: Float32Array; mag: Float32Array; realPart: Float32Array } {
  const freqs = new Float32Array(steps);
  const mag = new Float32Array(steps);
  const realPart = new Float32Array(steps);
  const N = signal.length;
  for (let i = 0; i < steps; i++) {
    const f = fMin + ((fMax - fMin) * i) / (steps - 1);
    freqs[i] = f;
    let sx = 0;
    let sy = 0;
    for (let n = 0; n < N; n++) {
      const t = n / sampleRate;
      const ang = -TAU * f * t;
      const g = signal[n];
      sx += g * Math.cos(ang);
      sy += g * Math.sin(ang);
    }
    mag[i] = Math.hypot(sx, sy) / N;
    realPart[i] = sx / N;
  }
  return { freqs, mag, realPart };
}

/**
 * Naive direct DFT, O(N^2). Returns magnitude of the first half (real input).
 * Used only for the "FFT is fast" timing comparison — never in a hot path.
 */
export function naiveDFTMag(signal: ArrayLike<number>): Float32Array {
  const N = signal.length;
  const half = N >> 1;
  const out = new Float32Array(half);
  for (let k = 0; k < half; k++) {
    let re = 0;
    let im = 0;
    for (let n = 0; n < N; n++) {
      const ang = (-TAU * k * n) / N;
      re += signal[n] * Math.cos(ang);
      im += signal[n] * Math.sin(ang);
    }
    out[k] = Math.hypot(re, im);
  }
  return out;
}

/** Operation counts that make the N² vs N·log₂N gap concrete. */
export function dftOps(N: number): number {
  return N * N;
}
export function fftOps(N: number): number {
  return N * Math.log2(N);
}

/**
 * Parabolic interpolation around a spectral peak bin → sub-bin frequency.
 * Given magnitudes and the index of a local max, returns the fractional offset
 * (in bins) of the true peak. Classic 3-point parabola vertex.
 */
export function parabolicPeak(
  mag: ArrayLike<number>,
  k: number
): { offset: number; value: number } {
  if (k <= 0 || k >= mag.length - 1) return { offset: 0, value: mag[k] };
  const a = mag[k - 1];
  const b = mag[k];
  const c = mag[k + 1];
  const denom = a - 2 * b + c;
  if (denom === 0) return { offset: 0, value: b };
  const offset = (0.5 * (a - c)) / denom;
  const value = b - 0.25 * (a - c) * offset;
  return { offset, value };
}

/* =========================================================================
   Pitch detection (for the mic voice lab).
   Autocorrelation + parabolic refinement. Returns frequency in Hz, or -1 if
   the input is too quiet / unvoiced to call.
   ========================================================================= */
export function detectPitch(
  buf: Float32Array,
  sampleRate: number,
  opts: { fMin?: number; fMax?: number; threshold?: number } = {}
): number {
  const { fMin = 60, fMax = 1500, threshold = 0.01 } = opts;
  const N = buf.length;

  // RMS gate — don't try to find pitch in silence
  let rms = 0;
  for (let i = 0; i < N; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / N);
  if (rms < threshold) return -1;

  const maxLag = Math.min(N - 1, Math.floor(sampleRate / fMin));
  const minLag = Math.max(1, Math.floor(sampleRate / fMax));

  // Compute the full normalised autocorrelation over the candidate lag range.
  const ac = new Float32Array(maxLag + 1);
  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    for (let i = 0; i < N - lag; i++) corr += buf[i] * buf[i + lag];
    ac[lag] = corr / (N - lag);
  }

  // The fundamental period is the FIRST strong autocorrelation peak after the
  // correlation first dips below zero (that skips the lag-0 main lobe). Taking
  // the first qualifying peak — not the global max — avoids sub-harmonic
  // (too-low-octave) errors, where later lags can correlate just as strongly.
  let foundDip = false;
  let peak0 = 0; // running max correlation, to set a relative threshold
  for (let lag = minLag; lag <= maxLag; lag++) {
    if (ac[lag] > peak0) peak0 = ac[lag];
  }
  const accept = 0.5 * peak0; // a peak must reach at least half the best

  let bestLag = -1;
  for (let lag = minLag + 1; lag < maxLag; lag++) {
    if (!foundDip) {
      if (ac[lag] < 0) foundDip = true;
      continue;
    }
    // local maximum that clears the acceptance threshold → take it, done.
    if (
      ac[lag] > accept &&
      ac[lag] >= ac[lag - 1] &&
      ac[lag] >= ac[lag + 1]
    ) {
      bestLag = lag;
      break;
    }
  }
  if (bestLag <= 0) return -1;

  // parabolic interpolation around the autocorrelation peak for sub-sample lag
  const y0 = ac[bestLag - 1] ?? 0;
  const y1 = ac[bestLag];
  const y2 = ac[bestLag + 1] ?? 0;
  const denom = y0 - 2 * y1 + y2;
  const shift = denom !== 0 ? (0.5 * (y0 - y2)) / denom : 0;
  const refinedLag = bestLag + shift;

  return sampleRate / refinedLag;
}

/* =========================================================================
   Musical-note helpers for the tuner.
   ========================================================================= */
const NOTE_NAMES = [
  "C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B",
];

export type NoteInfo = {
  name: string; // e.g. "A"
  octave: number; // e.g. 4
  cents: number; // -50..+50, how far from the note's exact pitch
  exactHz: number; // the in-tune frequency of the nearest note
};

/** Map a frequency to the nearest musical note + cents offset (A4 = 440 Hz). */
export function freqToNote(freq: number, a4 = 440): NoteInfo | null {
  if (!(freq > 0)) return null;
  // MIDI note number, 69 = A4
  const midiFloat = 69 + 12 * Math.log2(freq / a4);
  const midi = Math.round(midiFloat);
  const cents = Math.round((midiFloat - midi) * 100);
  const name = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  const exactHz = a4 * Math.pow(2, (midi - 69) / 12);
  return { name, octave, cents, exactHz };
}
