/* Numerical correctness tests for the real DSP source (src/lib/dsp.ts).
   Run with: npx tsx test/verify.mjs
   We import the actual module so we're testing shipped code, not a copy. */
import {
  fft, magnitudeSpectrum, fourierSeries, harmonicTerms, waveAt, idealWave,
  hann, applyHann, toDb, dbToLin, TAU,
} from "../src/lib/dsp.ts";

let pass = 0, fail = 0;
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
function check(name, cond, detail = "") {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  FAIL ${name}  ${detail}`); }
}

console.log("\n— FFT: delta input → flat spectrum (all bins = 1) —");
{
  const N = 8;
  const re = new Float32Array(N); const im = new Float32Array(N);
  re[0] = 1; // unit impulse
  fft(re, im);
  let allOne = true;
  for (let i = 0; i < N; i++) if (!approx(re[i], 1, 1e-5) || !approx(im[i], 0, 1e-5)) allOne = false;
  check("impulse → all-ones magnitude", allOne);
}

console.log("\n— FFT vs brute-force DFT (random signal) —");
{
  const N = 16;
  const x = Array.from({ length: N }, () => Math.random() * 2 - 1);
  const re = new Float32Array(x); const im = new Float32Array(N);
  fft(re, im);
  // brute DFT
  let maxErr = 0;
  for (let k = 0; k < N; k++) {
    let sr = 0, si = 0;
    for (let n = 0; n < N; n++) {
      const ang = -TAU * k * n / N;
      sr += x[n] * Math.cos(ang);
      si += x[n] * Math.sin(ang);
    }
    maxErr = Math.max(maxErr, Math.abs(sr - re[k]), Math.abs(si - im[k]));
  }
  check("FFT matches DFT within 1e-4", maxErr < 1e-4, `maxErr=${maxErr}`);
}

console.log("\n— FFT rejects non-power-of-2 —");
{
  let threw = false;
  try { fft(new Float32Array(6), new Float32Array(6)); } catch { threw = true; }
  check("throws on length 6", threw);
}

console.log("\n— magnitudeSpectrum: full-scale sine reads ≈1.0 at its bin —");
{
  // Put an exact-integer number of cycles in the window so energy lands in one bin.
  const N = 1024;
  const cycles = 64;
  const sig = new Float32Array(N);
  for (let n = 0; n < N; n++) sig[n] = Math.sin(TAU * cycles * n / N);
  // unwindowed so the single-bin amplitude is exact
  const spec = magnitudeSpectrum(sig, false);
  const peakBin = spec.indexOf(Math.max(...spec));
  check("peak at correct bin", peakBin === cycles, `peakBin=${peakBin}`);
  check("peak magnitude ≈ 1.0", approx(spec[peakBin], 1.0, 0.02), `mag=${spec[peakBin]}`);
}

console.log("\n— magnitudeSpectrum: half-amplitude sine reads ≈0.5 —");
{
  const N = 1024, cycles = 50;
  const sig = new Float32Array(N);
  for (let n = 0; n < N; n++) sig[n] = 0.5 * Math.sin(TAU * cycles * n / N);
  const spec = magnitudeSpectrum(sig, false);
  const peak = Math.max(...spec);
  check("0.5 sine → ≈0.5 magnitude", approx(peak, 0.5, 0.02), `peak=${peak}`);
}

console.log("\n— waveAt: shapes hit expected values —");
{
  check("sine(π/2)=1", approx(waveAt("sine", Math.PI / 2), 1));
  check("square(π/4)=+1", waveAt("square", Math.PI / 4) === 1);
  check("square(5π/4)=−1", waveAt("square", 5 * Math.PI / 4) === -1);
  check("sawtooth(0)=−1", approx(waveAt("sawtooth", 0), -1));
  check("sawtooth(π)=0", approx(waveAt("sawtooth", Math.PI), 0));
  check("triangle(0)=−1", approx(waveAt("triangle", 0), -1));
  check("triangle(π/2)=0", approx(waveAt("triangle", Math.PI / 2), 0));
  check("triangle(π)=+1", approx(waveAt("triangle", Math.PI), 1));
  // bounded in [-1,1]
  let bounded = true;
  for (const k of ["sine", "square", "triangle", "sawtooth"])
    for (let th = -10; th < 10; th += 0.013)
      if (waveAt(k, th) < -1.0001 || waveAt(k, th) > 1.0001) bounded = false;
  check("all waveforms bounded to [-1,1]", bounded);
}

console.log("\n— Fourier series converges to its idealWave() target —");
{
  // The reconstruction must match the SAME idealWave() the lesson overlays,
  // everywhere except tiny neighbourhoods of discontinuities (Gibbs).
  // Discontinuity locations differ per shape: square jumps at 0 & π;
  // sawtooth jumps at π; triangle is continuous everywhere.
  const jumps = { square: [0, Math.PI, TAU], sawtooth: [Math.PI], triangle: [] };
  for (const kind of ["square", "sawtooth", "triangle"]) {
    let worst = 0, worstAt = 0;
    for (let th = 0.0; th < TAU; th += 0.02) {
      const nearJump = jumps[kind].some((j) => Math.abs(th - j) < 0.3);
      if (nearJump) continue;
      const got = fourierSeries(kind, th, 80);
      const err = Math.abs(got - idealWave(kind, th));
      if (err > worst) { worst = err; worstAt = th; }
    }
    check(`${kind} series ≈ idealWave (80 harmonics)`, worst < 0.06,
      `worst=${worst.toFixed(3)} @θ=${worstAt.toFixed(2)}`);
  }
  // Bonus: peak amplitudes are right (≈1 for all three shapes)
  check("triangle peak ≈ +1 at π/2", approx(fourierSeries("triangle", Math.PI / 2, 200), 1, 0.01));
  check("sawtooth ≈ +0.5 at θ=π/2", approx(fourierSeries("sawtooth", Math.PI / 2, 300), 0.5, 0.02));
}

console.log("\n— harmonicTerms: square wave uses odd harmonics ∝ 1/n —");
{
  const terms = harmonicTerms("square", 4);
  check("freqs 1,3,5,7", terms.map(t => t.freq).join(",") === "1,3,5,7");
  check("amp[0]=4/π", approx(terms[0].amp, 4 / Math.PI));
  check("amp ratio a3/a1 = 1/3", approx(terms[1].amp / terms[0].amp, 1 / 3, 1e-6));
  const tri = harmonicTerms("triangle", 3);
  check("triangle falls as 1/n² (|a3/a1|=1/9)", approx(Math.abs(tri[1].amp / tri[0].amp), 1 / 9, 1e-6));
}

console.log("\n— Hann window —");
{
  const N = 64;
  check("hann endpoints ≈0", approx(hann(0, N), 0) && approx(hann(N - 1, N), 0));
  check("hann centre ≈1", approx(hann((N - 1) / 2, N), 1, 1e-6));
  const w = applyHann(new Float32Array(N).fill(1));
  check("applyHann length preserved", w.length === N);
}

console.log("\n— decibels —");
{
  check("toDb(1)=0", approx(toDb(1), 0));
  check("toDb(2)≈6.02", approx(toDb(2), 6.0206, 1e-3));
  check("toDb(10)=20", approx(toDb(10), 20, 1e-9));
  check("dbToLin(20)=10", approx(dbToLin(20), 10, 1e-9));
  check("dbToLin∘toDb identity", approx(dbToLin(toDb(3.3)), 3.3, 1e-9));
  check("toDb clamps zero (no -Inf blowup)", Number.isFinite(toDb(0)));
}

console.log(`\n========  ${pass} passed, ${fail} failed  ========\n`);
process.exit(fail ? 1 : 0);
