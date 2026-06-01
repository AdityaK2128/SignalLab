/* Tests for the Fourier-intuition + pitch engine (src/lib/fourier.ts). */
import {
  windingTransform, windingSpectrum, naiveDFTMag, dftOps, fftOps,
  parabolicPeak, detectPitch, freqToNote,
} from "../src/lib/fourier.ts";
import { magnitudeSpectrum, TAU } from "../src/lib/dsp.ts";

let pass = 0, fail = 0;
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
function check(name, cond, detail = "") {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  FAIL ${name}  ${detail}`); }
}

const SR = 1000; // 1 kHz sample rate for these synthetic tests

function tone(freq, n, sr = SR, amp = 1, phase = 0) {
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = amp * Math.sin(TAU * freq * i / sr + phase);
  return x;
}

console.log("\n— winding transform: centre of mass spikes at the signal's frequency —");
{
  // a 5 Hz tone, 1 second of data
  const sig = tone(5, SR);
  // wind at the WRONG frequency → centre of mass near origin
  const wrong = windingTransform(sig, 3, SR);
  // wind at the RIGHT frequency → centre of mass swings out
  const right = windingTransform(sig, 5, SR);
  check("off-frequency winding → small magnitude", wrong.magnitude < 0.1, `mag=${wrong.magnitude.toFixed(3)}`);
  check("on-frequency winding → large magnitude", right.magnitude > 0.4, `mag=${right.magnitude.toFixed(3)}`);
  check("on >> off", right.magnitude > 5 * wrong.magnitude);
  check("returns one point per sample", right.points.length === SR);
}

console.log("\n— winding spectrum: peak lands at the true frequency —");
{
  const sig = tone(12, SR);
  const { freqs, mag } = windingSpectrum(sig, SR, 1, 30, 300);
  let peakI = 0;
  for (let i = 1; i < mag.length; i++) if (mag[i] > mag[peakI]) peakI = i;
  check("winding-spectrum peak ≈ 12 Hz", approx(freqs[peakI], 12, 0.3), `peak=${freqs[peakI].toFixed(2)}`);
}

console.log("\n— winding spectrum resolves two tones —");
{
  const a = tone(8, SR), b = tone(20, SR, SR, 0.7);
  const sum = new Float32Array(SR);
  for (let i = 0; i < SR; i++) sum[i] = a[i] + b[i];
  const { freqs, mag } = windingSpectrum(sum, SR, 1, 30, 300);
  // find two local maxima
  const peaks = [];
  for (let i = 2; i < mag.length - 2; i++)
    if (mag[i] > mag[i-1] && mag[i] > mag[i+1] && mag[i] > 0.15) peaks.push(freqs[i]);
  const near = (arr, v) => arr.some(p => Math.abs(p - v) < 0.6);
  check("finds a peak near 8 Hz", near(peaks, 8), `peaks=${peaks.map(p=>p.toFixed(1))}`);
  check("finds a peak near 20 Hz", near(peaks, 20));
}

console.log("\n— naive DFT agrees with the FFT-based magnitudeSpectrum —");
{
  // build a power-of-two signal so both paths see the same thing (no padding)
  const N = 256;
  const x = new Float32Array(N);
  for (let i = 0; i < N; i++) x[i] = Math.sin(TAU * 20 * i / N) + 0.5 * Math.sin(TAU * 50 * i / N);
  const dft = naiveDFTMag(x);
  const fftMag = magnitudeSpectrum(x, false); // unwindowed, normalised (2*|X|/N)
  // peak bins should match
  const peakOf = (arr) => { let k = 0; for (let i = 1; i < arr.length; i++) if (arr[i] > arr[k]) k = i; return k; };
  check("DFT and FFT agree on dominant bin", peakOf(dft) === peakOf(fftMag), `dft=${peakOf(dft)} fft=${peakOf(fftMag)}`);
  // 20-cycle component is the dominant bin (bin 20)
  check("dominant bin is 20", peakOf(dft) === 20, `got ${peakOf(dft)}`);
}

console.log("\n— op-count helpers show the N² vs N·logN gap —");
{
  check("DFT ops at N=1024 = 1,048,576", dftOps(1024) === 1048576);
  check("FFT ops at N=1024 = 10,240", fftOps(1024) === 10240);
  check("FFT is ~100x fewer ops at N=1024", dftOps(1024) / fftOps(1024) > 100);
  check("gap widens with N", (dftOps(4096)/fftOps(4096)) > (dftOps(1024)/fftOps(1024)));
}

console.log("\n— parabolic peak interpolation —");
{
  // a symmetric peak at index 5 → zero offset
  const m = [0, 1, 2, 3, 4, 5, 4, 3, 2, 1];
  const p = parabolicPeak(m, 5);
  check("symmetric peak → ~0 offset", approx(p.offset, 0, 1e-9), `off=${p.offset}`);
  // skewed peak: a=1,b=4,c=3 → vertex pulled toward the taller neighbour c (+side)
  const m2 = [0, 0, 1, 4, 3, 0];
  const p2 = parabolicPeak(m2, 3);
  check("skew toward taller neighbour (c) gives positive offset", p2.offset > 0, `off=${p2.offset}`);
  check("offset magnitude < 0.5 bin", Math.abs(p2.offset) < 0.5);
  check("interpolated value ≥ bin value", p2.value >= m2[3] - 1e-9);
}

console.log("\n— pitch detection on synthetic tones —");
{
  for (const f of [110, 220, 440, 880]) {
    const sig = tone(f, 4096, 44100);
    const est = detectPitch(sig, 44100);
    check(`detects ${f} Hz (±1%)`, Math.abs(est - f) / f < 0.01, `got ${est.toFixed(1)}`);
  }
  // a richer, voice-like tone (fundamental + harmonics) should track the fundamental
  const N = 4096, sr = 44100, f0 = 196; // G3
  const voice = new Float32Array(N);
  for (let i = 0; i < N; i++)
    voice[i] = Math.sin(TAU*f0*i/sr) + 0.5*Math.sin(TAU*2*f0*i/sr) + 0.3*Math.sin(TAU*3*f0*i/sr);
  const est = detectPitch(voice, sr);
  check("tracks fundamental of a harmonic tone (no octave error)", Math.abs(est - f0)/f0 < 0.02, `got ${est.toFixed(1)} vs ${f0}`);
  // silence → no pitch
  check("silence → -1", detectPitch(new Float32Array(2048), sr) === -1);
}

console.log("\n— frequency → musical note —");
{
  const a4 = freqToNote(440);
  check("440 Hz → A4, 0 cents", a4.name === "A" && a4.octave === 4 && Math.abs(a4.cents) <= 0, JSON.stringify(a4));
  const c4 = freqToNote(261.63);
  check("261.63 Hz → C4", c4.name === "C" && c4.octave === 4, JSON.stringify(c4));
  const a5 = freqToNote(880);
  check("880 Hz → A5", a5.name === "A" && a5.octave === 5);
  // slightly sharp A4
  const sharp = freqToNote(443);
  check("443 Hz → A4, ~+12 cents", sharp.name === "A" && sharp.cents > 8 && sharp.cents < 16, JSON.stringify(sharp));
  // flat detection
  const flat = freqToNote(437);
  check("437 Hz → A4, negative cents", flat.name === "A" && flat.cents < 0);
  check("exactHz of A4 = 440", approx(freqToNote(441).exactHz, 440, 1e-9));
  check("invalid freq → null", freqToNote(0) === null && freqToNote(-5) === null);
}

console.log(`\n========  ${pass} passed, ${fail} failed  ========\n`);
process.exit(fail ? 1 : 0);
