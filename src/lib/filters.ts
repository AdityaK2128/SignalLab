/* =========================================================================
   filters.ts — FIR filter design, convolution, frequency response, and the
   complex (two-sided) spectrum helper used by the SDR workbench lessons.
   All built on the tiny FFT in dsp.ts. Readable first, fast enough second.
   ========================================================================= */
import { fft, hann, TAU } from "./dsp";

export type FilterType = "lowpass" | "highpass" | "bandpass" | "bandstop";

/** Normalised sinc: sinc(0)=1, sinc(x)=sin(πx)/(πx). */
export function sinc(x: number): number {
  if (x === 0) return 1;
  const px = Math.PI * x;
  return Math.sin(px) / px;
}

/**
 * Windowed-sinc low-pass FIR.
 * @param fc   cutoff as a fraction of the sample rate, 0..0.5
 * @param taps number of coefficients (forced odd for a clean linear phase)
 * Returns coefficients normalised to unity DC gain (sum = 1).
 */
export function firLowpass(fc: number, taps: number): Float32Array {
  const N = taps % 2 === 0 ? taps + 1 : taps;
  const M = N - 1;
  const h = new Float32Array(N);
  let sum = 0;
  for (let n = 0; n < N; n++) {
    const x = n - M / 2;
    // ideal LP impulse response = 2*fc * sinc(2*fc*x)
    const ideal = 2 * fc * sinc(2 * fc * x);
    const w = hann(n, N); // taper to tame ripple / leakage
    h[n] = ideal * w;
    sum += h[n];
  }
  // normalise DC gain to 1
  for (let n = 0; n < N; n++) h[n] /= sum;
  return h;
}

/** Spectral inversion: turn a low-pass kernel into its complementary high-pass. */
function invert(h: Float32Array): Float32Array {
  const out = new Float32Array(h.length);
  const center = (h.length - 1) / 2;
  for (let i = 0; i < h.length; i++) out[i] = -h[i];
  out[center] += 1;
  return out;
}

/**
 * Design an FIR filter of a given type.
 * For low/high pass, `fc` is the cutoff. For band pass/stop, the band is
 * centred at `fc` with half-width `width` (so edges at fc±width).
 */
export function designFir(
  type: FilterType,
  fc: number,
  width: number,
  taps: number
): Float32Array {
  const clamp = (v: number) => Math.min(0.499, Math.max(0.001, v));
  if (type === "lowpass") return firLowpass(clamp(fc), taps);
  if (type === "highpass") return invert(firLowpass(clamp(fc), taps));

  const f1 = clamp(fc - width);
  const f2 = clamp(fc + width);
  const lpHi = firLowpass(f2, taps);
  const lpLo = firLowpass(f1, taps);
  const bp = new Float32Array(lpHi.length);
  for (let i = 0; i < bp.length; i++) bp[i] = lpHi[i] - lpLo[i]; // band-pass
  return type === "bandpass" ? bp : invert(bp); // bandstop = inverted band-pass
}

/**
 * Convolve a signal with a (symmetric) FIR kernel, returning a same-length
 * output with the kernel's group delay removed (so the shape doesn't shift).
 */
export function convolveSame(x: Float32Array, h: Float32Array): Float32Array {
  const N = x.length;
  const M = h.length;
  const half = Math.floor(M / 2);
  const y = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let s = 0;
    for (let j = 0; j < M; j++) {
      const k = i + half - j; // centred so a symmetric kernel adds no delay
      if (k >= 0 && k < N) s += x[k] * h[j];
    }
    y[i] = s;
  }
  return y;
}

/**
 * Magnitude frequency response |H(f)| of a kernel, sampled at `points`
 * frequencies from DC (0) to Nyquist (0.5). Direct DTFT — the kernel is short,
 * so this is exact and cheap.
 */
export function freqResponse(h: Float32Array, points: number): Float32Array {
  const mag = new Float32Array(points);
  for (let i = 0; i < points; i++) {
    const f = 0.5 * (i / (points - 1)); // cycles/sample, 0..0.5
    let re = 0;
    let im = 0;
    for (let n = 0; n < h.length; n++) {
      const ang = -TAU * f * n;
      re += h[n] * Math.cos(ang);
      im += h[n] * Math.sin(ang);
    }
    mag[i] = Math.hypot(re, im);
  }
  return mag;
}

/** One-pole leaky-integrator IIR low-pass (for the FIR-vs-IIR contrast). */
export function onePole(x: Float32Array, alpha: number): Float32Array {
  const y = new Float32Array(x.length);
  let prev = 0;
  for (let i = 0; i < x.length; i++) {
    prev = alpha * x[i] + (1 - alpha) * prev;
    y[i] = prev;
  }
  return y;
}

/**
 * Two-sided magnitude spectrum of a complex (I/Q) signal, FFT-shifted so DC
 * sits in the centre: index 0 → −Nyquist, N/2 → DC, N−1 → +Nyquist.
 * This is what an SDR shows for complex baseband. Returns linear magnitudes.
 */
export function complexMagShifted(
  I: Float32Array | number[],
  Q: Float32Array | number[],
  start: number,
  N: number,
  windowed = true
): Float32Array {
  const re = new Float32Array(N);
  const im = new Float32Array(N);
  for (let n = 0; n < N; n++) {
    const w = windowed ? hann(n, N) : 1;
    re[n] = (I[start + n] ?? 0) * w;
    im[n] = (Q[start + n] ?? 0) * w;
  }
  fft(re, im);
  const mag = new Float32Array(N);
  const half = N >> 1;
  for (let i = 0; i < N; i++) {
    const src = (i + half) % N; // fftshift
    mag[i] = Math.hypot(re[src], im[src]) / N;
  }
  return mag;
}
