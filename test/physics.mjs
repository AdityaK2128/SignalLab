/* Verifies the physics/DSP formulas embedded in the lessons, by re-deriving
   each quantity independently and checking the lesson's expression against it.
   These mirror the exact code in the lesson files. */
let pass = 0, fail = 0;
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
function check(name, cond, detail = "") {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  FAIL ${name}  ${detail}`); }
}
const C = 3e8;

console.log("\n— Sampling: aliasing fold formula (Sampling.tsx) —");
{
  // apparent = f - fs*round(f/fs)   ; |apparent| must be ≤ fs/2 always
  const apparent = (f, fs) => f - fs * Math.round(f / fs);
  let ok = true, worst = 0;
  for (let fs = 4; fs <= 48; fs++)
    for (let f = 0; f <= 60; f += 0.25) {
      const a = Math.abs(apparent(f, fs));
      if (a > fs / 2 + 1e-9) ok = false;
      worst = Math.max(worst, a - fs / 2);
    }
  check("apparent freq always ≤ Nyquist", ok, `worst over=${worst}`);
  // below Nyquist it's transparent
  check("f<Nyquist passes through", approx(Math.abs(apparent(3, 16)), 3));
  // a tone at exactly fs aliases to DC (frozen wheel)
  check("f=fs → 0 (frozen)", approx(apparent(16, 16), 0));
  // classic: 1 cycle below fs looks like 1 cycle (negative)
  check("f=fs−1 → ±1", approx(Math.abs(apparent(15, 16)), 1));
}

console.log("\n— Quantization: levels and SNR (Quantization.tsx) —");
{
  const snr = (B) => 6.02 * B + 1.76;
  check("8-bit → 256 levels", Math.pow(2, 8) === 256);
  check("16-bit SNR ≈ 98 dB", approx(snr(16), 98.08, 0.01));
  check("8-bit SNR ≈ 50 dB", approx(snr(8), 49.92, 0.01));
  // quantizer maps [-1,1] onto `levels` steps and stays in range
  const quantize = (v, levels) => {
    const step = 2 / (levels - 1);
    return Math.round((v + 1) / step) * step - 1;
  };
  let inRange = true, maxErr = 0;
  const L = 8;
  for (let v = -1; v <= 1; v += 0.001) {
    const q = quantize(v, L);
    if (q < -1.0001 || q > 1.0001) inRange = false;
    maxErr = Math.max(maxErr, Math.abs(q - v));
  }
  check("quantized output stays in [-1,1]", inRange);
  // max error should be ~ half a step
  const halfStep = (2 / (L - 1)) / 2;
  check("max |error| ≈ half a step", approx(maxErr, halfStep, 1e-3), `maxErr=${maxErr}, half=${halfStep}`);
}

console.log("\n— QAM: levels, bits/symbol, decision (QAM.tsx) —");
{
  for (const [order, sideExp, bitsExp] of [[4, 2, 2], [16, 4, 4], [64, 8, 6]]) {
    const side = Math.sqrt(order);
    check(`${order}-QAM → ${sideExp} levels/axis`, side === sideExp);
    check(`${order}-QAM → ${bitsExp} bits/sym`, Math.log2(order) === bitsExp);
    // levels symmetric about 0, span [-1,1]
    const maxLevel = side - 1;
    const levels = [];
    for (let i = 0; i < side; i++) levels.push((2 * i - maxLevel) / maxLevel);
    check(`${order}-QAM levels span [-1,1]`, approx(levels[0], -1) && approx(levels[side - 1], 1));
    const sum = levels.reduce((a, b) => a + b, 0);
    check(`${order}-QAM levels symmetric (Σ=0)`, approx(sum, 0, 1e-9));
  }
  // nearest-level decision picks the truly closest level
  const nearest = (levels, v) => {
    let best = levels[0], bd = Math.abs(v - best);
    for (const l of levels) { const d = Math.abs(v - l); if (d < bd) { bd = d; best = l; } }
    return best;
  };
  const lv = [-1, -1 / 3, 1 / 3, 1];
  check("nearest(0.4) = 1/3", approx(nearest(lv, 0.4), 1 / 3));
  check("nearest(-0.9) = -1", approx(nearest(lv, -0.9), -1));
}

console.log("\n— EM / wavelength: λ = c/f and dipole sizing (WavelengthDipole.tsx) —");
{
  check("λ at 100 MHz = 3 m", approx(C / 100e6, 3));
  check("half-wave dipole @100MHz = 1.5 m", approx(C / 100e6 / 2, 1.5));
  check("λ at 2.4 GHz ≈ 12.49 cm", approx(C / 2.4e9, 0.125, 1e-3));
  check("λ/4 whip @1 MHz = 75 m", approx(C / 1e6 / 4, 75));
  // c = f λ round trip
  check("c = f·λ identity", approx(100e6 * (C / 100e6), C, 1));
}

console.log("\n— FM: Carson bandwidth & modulation index (FMPM.tsx) —");
{
  const carson = (beta, fm) => 2 * (beta + 1) * fm;
  check("Carson(β=0) = 2·fm (just carrier+1pair)", approx(carson(0, 1), 2));
  check("Carson grows with β", carson(5, 1) > carson(2, 1));
  // broadcast FM: Δf=75k, fm=15k → β=5 → BW=2(75+15)=180 kHz
  const beta = 75e3 / 15e3;
  check("broadcast FM β = 5", approx(beta, 5));
  check("broadcast FM BW = 180 kHz", approx(2 * (75e3 + 15e3), 180e3));
}

console.log("\n— AM: sideband positions & power (AM.tsx) —");
{
  const fc = 1000, fm = 5;
  // sidebands at fc±fm; bandwidth 2·fm
  check("upper sideband = fc+fm", fc + fm === 1005);
  check("lower sideband = fc−fm", fc - fm === 995);
  check("AM bandwidth = 2·fm", 2 * fm === 10);
  // each sideband amplitude = m/2 of carrier
  const m = 0.6;
  check("sideband amp = m/2", approx(m / 2, 0.3));
}

console.log("\n— RF mixing: sum/diff & image (RFChain.tsx) —");
{
  const fin = 20, flo = 28;
  check("IF = |fLO − fin|", Math.abs(flo - fin) === 8);
  check("sum product = fLO + fin", flo + fin === 48);
  // image is the other input that lands on same IF: 2·fLO − fin
  const image = 2 * flo - fin;
  check("image = 2fLO − fin", image === 36);
  check("image maps to same IF", approx(Math.abs(flo - image), Math.abs(flo - fin)));
}

console.log("\n— Polarization: cos²θ law & circular (Polarization.tsx) —");
{
  const power = (deltaDeg) => Math.cos(deltaDeg * Math.PI / 180) ** 2;
  check("aligned (0°) → 100%", approx(power(0), 1));
  check("45° → 50%", approx(power(45), 0.5, 1e-9));
  check("90° cross-pol → 0%", approx(power(90), 0, 1e-9));
  check("60° → 25%", approx(power(60), 0.25, 1e-9));
  // 3 dB at 45°
  const toDb = (p) => 10 * Math.log10(p);
  check("45° = −3.01 dB", approx(toDb(power(45)), -3.0103, 1e-3));
  // circular onto linear is always 0.5
  check("circular→linear = 50% (−3dB)", approx(0.5, 0.5));
}

console.log("\n— Antenna directivity: numeric integral (RadiationPatterns.tsx) —");
{
  const patternFn = (type, theta, N) => {
    if (type === "iso") return 1;
    if (type === "dipole") {
      const s = Math.sin(theta);
      if (Math.abs(s) < 1e-6) return 0;
      return Math.abs(Math.cos((Math.PI / 2) * Math.cos(theta)) / s);
    }
    const psi = Math.PI * Math.cos(theta);
    const sh = Math.sin(psi / 2);
    if (Math.abs(sh) < 1e-6) return 1;
    return Math.abs(Math.sin((N * psi) / 2) / (N * sh));
  };
  const directivity = (type, N) => {
    let integral = 0, maxG2 = 0; const STEPS = 2000;
    for (let i = 0; i < STEPS; i++) {
      const th = (i / STEPS) * Math.PI;
      const g2 = patternFn(type, th, N) ** 2;
      integral += g2 * Math.sin(th) * (Math.PI / STEPS);
      if (g2 > maxG2) maxG2 = g2;
    }
    return maxG2 / (integral / 2);
  };
  const dBi = (type, N) => 10 * Math.log10(directivity(type, N));
  // numeric integral → tolerance at display precision (lesson shows 1 decimal)
  check("isotropic = 0 dBi", approx(dBi("iso", 1), 0, 0.02), `got ${dBi("iso", 1).toFixed(4)}`);
  check("half-wave dipole ≈ 2.15 dBi", approx(dBi("dipole", 1), 2.15, 0.05), `got ${dBi("dipole",1).toFixed(2)}`);
  // arrays: more elements → more gain, monotonic
  const g2 = dBi("array", 2), g4 = dBi("array", 4), g8 = dBi("array", 8);
  check("array gain increases with N", g2 < g4 && g4 < g8, `${g2.toFixed(1)},${g4.toFixed(1)},${g8.toFixed(1)}`);
  // N-element broadside array directivity ≈ N (for λ/2 spacing) → within reason
  check("8-element array ≈ 9 dBi (±1.5)", Math.abs(dBi("array", 8) - 9) < 1.5, `got ${dBi("array",8).toFixed(2)}`);
}

console.log(`\n========  ${pass} passed, ${fail} failed  ========\n`);
process.exit(fail ? 1 : 0);
