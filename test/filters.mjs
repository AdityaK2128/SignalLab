/* Correctness tests for the FIR/IIR filter engine (src/lib/filters.ts). */
import {
  sinc, firLowpass, designFir, convolveSame, freqResponse, onePole,
  complexMagShifted,
} from "../src/lib/filters.ts";
import { TAU } from "../src/lib/dsp.ts";

let pass = 0, fail = 0;
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
function check(name, cond, detail = "") {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  FAIL ${name}  ${detail}`); }
}

console.log("\n— sinc —");
check("sinc(0)=1", sinc(0) === 1);
check("sinc(1)=0", approx(sinc(1), 0, 1e-12));
check("sinc(0.5)=2/π", approx(sinc(0.5), 2 / Math.PI, 1e-9));

console.log("\n— FIR low-pass design —");
{
  const h = firLowpass(0.1, 64);
  check("taps forced odd", h.length % 2 === 1);
  const sum = h.reduce((a, b) => a + b, 0);
  check("unity DC gain (Σ=1)", approx(sum, 1, 1e-6), `Σ=${sum}`);
  // symmetric (linear phase)
  let sym = true;
  for (let i = 0; i < h.length; i++) if (!approx(h[i], h[h.length - 1 - i], 1e-7)) sym = false;
  check("kernel symmetric (linear phase)", sym);
}

console.log("\n— Frequency response: low-pass passes DC, kills Nyquist —");
{
  const h = firLowpass(0.1, 101);
  const H = freqResponse(h, 256);
  check("|H(0)| ≈ 1 (DC passes)", approx(H[0], 1, 0.02), `H0=${H[0]}`);
  check("|H(Nyquist)| ≈ 0", H[H.length - 1] < 0.02, `HN=${H[H.length-1]}`);
  // around cutoff fc=0.1 → index ~ 0.1/0.5*255 ≈ 51, should be ~ -6dB (0.5)
  const idxC = Math.round((0.1 / 0.5) * (256 - 1));
  check("|H| near cutoff is between pass & stop", H[idxC] > 0.2 && H[idxC] < 0.85, `Hc=${H[idxC]}`);
  // monotone-ish: passband (low idx) higher than stopband (high idx)
  check("passband > stopband", H[5] > H[200]);
}

console.log("\n— High-pass is the complement —");
{
  const hp = designFir("highpass", 0.2, 0, 101);
  const H = freqResponse(hp, 256);
  check("|H(0)| ≈ 0 (DC blocked)", H[0] < 0.02, `H0=${H[0]}`);
  check("|H(Nyquist)| ≈ 1", approx(H[H.length - 1], 1, 0.05), `HN=${H[H.length-1]}`);
}

console.log("\n— Band-pass passes its centre, blocks DC & Nyquist —");
{
  const bp = designFir("bandpass", 0.25, 0.06, 151);
  const H = freqResponse(bp, 400);
  check("DC blocked", H[0] < 0.1, `H0=${H[0]}`);
  check("Nyquist blocked", H[H.length - 1] < 0.1);
  const idxMid = Math.round((0.25 / 0.5) * (400 - 1));
  check("centre passes (|H|>0.7)", H[idxMid] > 0.7, `Hmid=${H[idxMid]}`);
}

console.log("\n— Band-stop (notch) is its inverse —");
{
  const bs = designFir("bandstop", 0.25, 0.06, 151);
  const H = freqResponse(bs, 400);
  const idxMid = Math.round((0.25 / 0.5) * (400 - 1));
  check("centre notched (|H|<0.3)", H[idxMid] < 0.3, `Hmid=${H[idxMid]}`);
  check("DC passes", H[0] > 0.7, `H0=${H[0]}`);
}

console.log("\n— Convolution actually removes high-frequency noise —");
{
  const N = 2048;
  const x = new Float32Array(N);
  // slow tone (f=0.01) + fast tone (f=0.35, above a 0.1 cutoff)
  for (let n = 0; n < N; n++)
    x[n] = Math.sin(TAU * 0.01 * n) + 0.8 * Math.sin(TAU * 0.35 * n);
  const h = firLowpass(0.1, 101);
  const y = convolveSame(x, h);
  // measure energy of the fast component before/after via correlation w/ fast tone
  const corr = (sig, f) => {
    let re = 0, im = 0;
    for (let n = 0; n < N; n++) { re += sig[n] * Math.cos(TAU * f * n); im += sig[n] * Math.sin(TAU * f * n); }
    return Math.hypot(re, im) / N;
  };
  const fastBefore = corr(x, 0.35), fastAfter = corr(y, 0.35);
  const slowBefore = corr(x, 0.01), slowAfter = corr(y, 0.01);
  check("fast tone strongly attenuated", fastAfter < 0.1 * fastBefore, `${fastBefore.toFixed(3)}→${fastAfter.toFixed(3)}`);
  check("slow tone largely preserved", slowAfter > 0.7 * slowBefore, `${slowBefore.toFixed(3)}→${slowAfter.toFixed(3)}`);
}

console.log("\n— convolveSame preserves length & adds no net delay —");
{
  const x = new Float32Array(64);
  x[32] = 1; // impulse
  const h = firLowpass(0.2, 21);
  const y = convolveSame(x, h);
  check("length preserved", y.length === x.length);
  // peak of response should stay near the impulse location (centred kernel)
  let peak = 0, peakAt = 0;
  for (let i = 0; i < y.length; i++) if (Math.abs(y[i]) > peak) { peak = Math.abs(y[i]); peakAt = i; }
  check("no net group delay (peak stays at impulse)", Math.abs(peakAt - 32) <= 1, `peakAt=${peakAt}`);
}

console.log("\n— One-pole IIR smooths (low-pass) —");
{
  const N = 512;
  const x = new Float32Array(N);
  for (let n = 0; n < N; n++) x[n] = (n % 2 === 0 ? 1 : -1); // Nyquist-rate square
  const y = onePole(x, 0.1);
  // a strong smoother should crush the alternating signal
  let energyX = 0, energyY = 0;
  for (let n = 100; n < N; n++) { energyX += x[n] * x[n]; energyY += y[n] * y[n]; }
  check("IIR attenuates fast alternation", energyY < 0.2 * energyX, `${energyX.toFixed(0)}→${energyY.toFixed(0)}`);
}

console.log("\n— Complex two-sided spectrum: +freq vs −freq land on opposite sides —");
{
  const N = 1024;
  const I = new Float32Array(N), Q = new Float32Array(N);
  // a POSITIVE-frequency complex exponential e^{+jωn}: I=cos, Q=sin
  const f = 0.15;
  for (let n = 0; n < N; n++) { I[n] = Math.cos(TAU * f * n); Q[n] = Math.sin(TAU * f * n); }
  const mag = complexMagShifted(I, Q, 0, N, false);
  // peak index; centre (DC) is N/2. Positive freq should be to the RIGHT of centre.
  let peakAt = 0, pk = 0;
  for (let i = 0; i < N; i++) if (mag[i] > pk) { pk = mag[i]; peakAt = i; }
  check("positive freq peak right of centre", peakAt > N / 2, `peakAt=${peakAt}, centre=${N/2}`);

  // now NEGATIVE frequency: conjugate (Q = -sin) → peak left of centre
  for (let n = 0; n < N; n++) Q[n] = -Math.sin(TAU * f * n);
  const mag2 = complexMagShifted(I, Q, 0, N, false);
  let peakAt2 = 0, pk2 = 0;
  for (let i = 0; i < N; i++) if (mag2[i] > pk2) { pk2 = mag2[i]; peakAt2 = i; }
  check("negative freq peak left of centre", peakAt2 < N / 2, `peakAt=${peakAt2}`);
  check("the two are mirror images about DC", Math.abs((peakAt - N/2) + (peakAt2 - N/2)) <= 2);
}

console.log(`\n========  ${pass} passed, ${fail} failed  ========\n`);
process.exit(fail ? 1 : 0);
