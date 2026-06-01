/* =========================================================================
   dsp.ts — small, dependency-free DSP toolkit
   Everything here is written to be readable first, fast second. The goal is
   intuition: each function maps to one idea you can point at in a lesson.
   ========================================================================= */

export const TAU = Math.PI * 2;

export type Complex = { re: number; im: number };

export const cAdd = (a: Complex, b: Complex): Complex => ({
  re: a.re + b.re,
  im: a.im + b.im,
});
export const cMul = (a: Complex, b: Complex): Complex => ({
  re: a.re * b.re - a.im * b.im,
  im: a.re * b.im + a.im * b.re,
});
export const cMag = (a: Complex): number => Math.hypot(a.re, a.im);
export const cPhase = (a: Complex): number => Math.atan2(a.im, a.re);

/* ---------- basic waveforms (single-sample evaluators) ---------- */
export type Waveform = "sine" | "square" | "triangle" | "sawtooth";

/** Evaluate a unit-amplitude waveform at phase theta (radians). */
export function waveAt(kind: Waveform, theta: number): number {
  const t = ((theta % TAU) + TAU) % TAU; // wrap to [0, TAU)
  switch (kind) {
    case "sine":
      return Math.sin(theta);
    case "square":
      return t < Math.PI ? 1 : -1;
    case "triangle":
      return t < Math.PI ? -1 + (2 * t) / Math.PI : 3 - (2 * t) / Math.PI;
    case "sawtooth":
      return t / Math.PI - 1;
    default:
      return 0;
  }
}

/* ---------- window functions (reduce spectral leakage) ---------- */
export function hann(n: number, N: number): number {
  return 0.5 * (1 - Math.cos((TAU * n) / (N - 1)));
}
export function applyHann(x: Float32Array): Float32Array {
  const N = x.length;
  const out = new Float32Array(N);
  for (let n = 0; n < N; n++) out[n] = x[n] * hann(n, N);
  return out;
}

/* ---------- decibels ---------- */
export const toDb = (amp: number, ref = 1): number =>
  20 * Math.log10(Math.max(amp, 1e-12) / ref);
export const dbToLin = (db: number): number => Math.pow(10, db / 20);

/* =========================================================================
   FFT — iterative radix-2 Cooley–Tukey. Input length must be a power of 2.
   Operates in place on parallel real/imag arrays.
   ========================================================================= */
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  if (n <= 1) return;
  if ((n & (n - 1)) !== 0) throw new Error("fft: length must be a power of 2");

  // bit-reversal permutation
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const ang = -TAU / len;
    const wRe = Math.cos(ang);
    const wIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let curRe = 1;
      let curIm = 0;
      for (let k = 0; k < len / 2; k++) {
        const aRe = re[i + k];
        const aIm = im[i + k];
        const bRe = re[i + k + len / 2] * curRe - im[i + k + len / 2] * curIm;
        const bIm = re[i + k + len / 2] * curIm + im[i + k + len / 2] * curRe;
        re[i + k] = aRe + bRe;
        im[i + k] = aIm + bIm;
        re[i + k + len / 2] = aRe - bRe;
        im[i + k + len / 2] = aIm - bIm;
        const nextRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = nextRe;
      }
    }
  }
}

/**
 * Magnitude spectrum of a real signal.
 * Returns the first N/2 bins (the useful half for a real input) as linear
 * magnitudes normalised so a full-scale sine reads ~1.0.
 */
export function magnitudeSpectrum(
  signal: Float32Array,
  windowed = true
): Float32Array {
  // pad up to next power of two
  let N = 1;
  while (N < signal.length) N <<= 1;
  const re = new Float32Array(N);
  const im = new Float32Array(N);
  const src = windowed ? applyHann(signal) : signal;
  re.set(src);
  fft(re, im);
  const half = N >> 1;
  const out = new Float32Array(half);
  for (let i = 0; i < half; i++) {
    out[i] = (2 * Math.hypot(re[i], im[i])) / signal.length;
  }
  return out;
}

/* =========================================================================
   Fourier series — reconstruct classic waveforms from N harmonics.
   These are the closed forms; great for "build a square wave" demos.
   ========================================================================= */
export function fourierSeries(
  kind: Exclude<Waveform, "sine">,
  theta: number,
  harmonics: number
): number {
  let y = 0;
  switch (kind) {
    case "square":
      // odd harmonics, 1/k
      for (let k = 1; k <= harmonics; k++) {
        const h = 2 * k - 1;
        y += Math.sin(h * theta) / h;
      }
      return (4 / Math.PI) * y;
    case "sawtooth":
      // all harmonics, alternating sign
      for (let k = 1; k <= harmonics; k++) {
        y += (Math.pow(-1, k + 1) * Math.sin(k * theta)) / k;
      }
      return (2 / Math.PI) * y;
    case "triangle":
      // odd harmonics, 1/k^2, alternating sign
      for (let k = 0; k < harmonics; k++) {
        const h = 2 * k + 1;
        y += (Math.pow(-1, k) * Math.sin(h * theta)) / (h * h);
      }
      return (8 / (Math.PI * Math.PI)) * y;
    default:
      return 0;
  }
}

/**
 * The closed-form waveform each Fourier series above converges to, written in
 * the *same phase convention* as fourierSeries(). Use this for the dashed
 * "ideal target" overlay so it lines up exactly with the reconstruction.
 *
 *  - square:   +1 on (0,π), −1 on (π,2π)          [jump at 0 and π]
 *  - sawtooth: θ/π on (−π,π), period 2π            [jump at π]
 *  - triangle: peaks +1 at π/2, −1 at 3π/2, 0 at 0 & π
 */
export function idealWave(
  kind: Exclude<Waveform, "sine">,
  theta: number
): number {
  const t = ((theta % TAU) + TAU) % TAU; // wrap to [0, 2π)
  switch (kind) {
    case "square":
      return t < Math.PI ? 1 : -1;
    case "sawtooth": {
      const x = t < Math.PI ? t : t - TAU; // wrap to (−π, π)
      return x / Math.PI;
    }
    case "triangle":
      if (t < Math.PI / 2) return (2 * t) / Math.PI;
      if (t < (3 * Math.PI) / 2) return 2 - (2 * t) / Math.PI;
      return (2 * t) / Math.PI - 4;
    default:
      return 0;
  }
}

/** The individual harmonic terms (for drawing each contributing sine). */
export function harmonicTerms(
  kind: Exclude<Waveform, "sine">,
  count: number
): { freq: number; amp: number }[] {
  const terms: { freq: number; amp: number }[] = [];
  for (let k = 1; k <= count; k++) {
    if (kind === "square") {
      const h = 2 * k - 1;
      terms.push({ freq: h, amp: (4 / Math.PI) / h });
    } else if (kind === "sawtooth") {
      terms.push({ freq: k, amp: (2 / Math.PI) * (Math.pow(-1, k + 1) / k) });
    } else {
      const h = 2 * k - 1;
      terms.push({
        freq: h,
        amp: (8 / (Math.PI * Math.PI)) * (Math.pow(-1, k - 1) / (h * h)),
      });
    }
  }
  return terms;
}

/* ---------- misc ---------- */
export const clamp = (v: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, v));

export const lerp = (a: number, b: number, t: number): number =>
  a + (b - a) * t;

/** Box-Muller gaussian noise sample, mean 0, std 1. */
export function gaussian(): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
}
