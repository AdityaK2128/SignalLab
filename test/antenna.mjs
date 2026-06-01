/* Tests for the antenna engine (src/lib/antenna.ts). Verifies pattern math,
   beamforming/steering, grating-lobe onset, sizing, and directivity against
   known textbook values. */
import {
  C, wavelength, elementSize,
  dipoleField, arrayFactor, steeringPhase, hasGratingLobe,
  directivityFromCut, toDbi, CATALOG, BANDS, bandById,
} from "../src/lib/antenna.ts";
import { TAU } from "../src/lib/dsp.ts";

let pass = 0, fail = 0;
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
function check(name, cond, detail = "") {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  FAIL ${name}  ${detail}`); }
}

console.log("\n— wavelength & sizing —");
{
  check("λ at 100 MHz = 2.998 m", approx(wavelength(100e6), 2.99792458, 1e-6));
  const s = elementSize(100e6);
  check("half-wave @100MHz ≈ 1.5 m", approx(s.halfWave, 1.499, 1e-3));
  check("quarter-wave = half of half-wave", approx(s.quarterWave, s.halfWave / 2));
  check("Wi-Fi 2.4GHz λ/2 ≈ 6.1 cm", approx(elementSize(2.45e9).halfWave, 0.0612, 1e-3));
}

console.log("\n— half-wave dipole pattern —");
{
  // peak at broadside (θ=90°)=1, null along the wire (θ=0)
  check("dipole peak at broadside = 1", approx(dipoleField(Math.PI / 2, 0.5), 1, 1e-3));
  check("dipole null along axis (θ→0)", dipoleField(0.001, 0.5) < 0.02);
  check("dipole symmetric about broadside",
    approx(dipoleField(Math.PI / 2 - 0.4, 0.5), dipoleField(Math.PI / 2 + 0.4, 0.5), 1e-9));
  // half-power (−3dB → field 0.707) happens around 39° from broadside (HPBW 78°)
  const hp = Math.PI / 2 - (39 * Math.PI / 180);
  check("dipole ≈0.707 at 39° off broadside", approx(dipoleField(hp, 0.5), 0.707, 0.03),
    `got ${dipoleField(hp, 0.5).toFixed(3)}`);
}

console.log("\n— dipole directivity ≈ 2.15 dBi (textbook) —");
{
  const D = directivityFromCut((a) => dipoleField(a, 0.5));
  check("half-wave dipole = 2.15 dBi (±0.1)", approx(toDbi(D), 2.15, 0.1), `got ${toDbi(D).toFixed(2)}`);
}

console.log("\n— array factor: broadside main lobe —");
{
  const N = 8, d = 0.5, alpha = 0; // no steering → beam at broadside θ=90°
  check("AF=1 at broadside (θ=90°)", approx(arrayFactor(Math.PI / 2, N, d, alpha), 1, 1e-6));
  // first null of an 8-element λ/2 array is near θ where Nψ/2=π
  check("AF small at θ=60°", arrayFactor(Math.PI / 3, N, d, alpha) < 0.4);
  // more elements → narrower main lobe (lower AF just off boresight)
  const off = Math.PI / 2 - 0.15;
  check("16 elements narrower than 4", arrayFactor(off, 16, d, 0) < arrayFactor(off, 4, d, 0));
}

console.log("\n— beamforming: electronic steering points the beam —");
{
  const N = 8, d = 0.5;
  for (const steerDeg of [90, 60, 120, 45]) {
    const steer = steerDeg * Math.PI / 180;
    const alpha = steeringPhase(d, steer);
    // the array factor should peak (≈1) at the steer angle
    const atSteer = arrayFactor(steer, N, d, alpha);
    check(`beam peaks at ${steerDeg}° when steered there`, approx(atSteer, 1, 1e-3),
      `AF=${atSteer.toFixed(3)}`);
  }
}

console.log("\n— steering by phase only, element positions fixed —");
{
  // The whole point of a phased array: change alpha, beam moves, no moving parts.
  const N = 6, d = 0.5;
  const a70 = steeringPhase(d, 70 * Math.PI / 180);
  const a110 = steeringPhase(d, 110 * Math.PI / 180);
  check("different steer → different phase", Math.abs(a70 - a110) > 0.1);
  check("broadside needs zero phase", approx(steeringPhase(d, Math.PI / 2), 0, 1e-9));
}

console.log("\n— grating lobes appear when spacing too large —");
{
  // broadside, d=0.5 → safe; d=1.0 → grating lobe
  check("d=0.5 broadside: no grating lobe", !hasGratingLobe(0.5, Math.PI / 2));
  check("d=1.0 broadside: grating lobe", hasGratingLobe(1.0, Math.PI / 2));
  // steering toward endfire makes them appear sooner
  check("d=0.5 steered to 0°(endfire): grating lobe", hasGratingLobe(0.5, 0));
  check("d=0.4 steered 45°: still safe-ish", !hasGratingLobe(0.4, Math.PI / 4));
}

console.log("\n— array gain grows ~N (directivity) —");
{
  const dirN = (N) => toDbi(directivityFromCut((a) => arrayFactor(a, N, 0.5, 0)));
  const g2 = dirN(2), g4 = dirN(4), g8 = dirN(8), g16 = dirN(16);
  check("monotonic in N", g2 < g4 && g4 < g8 && g8 < g16, `${g2.toFixed(1)},${g4.toFixed(1)},${g8.toFixed(1)},${g16.toFixed(1)}`);
  // doubling N adds ~3 dB
  check("doubling N adds ≈3 dB (8→16)", approx(g16 - g8, 3, 1.0), `Δ=${(g16-g8).toFixed(2)}`);
}

console.log("\n— catalog sanity —");
{
  const kinds = Object.keys(CATALOG);
  check("9 antenna types in catalog", kinds.length === 9, `got ${kinds.length}`);
  check("isotropic is 0 dBi", CATALOG.isotropic.typicalGainDbi[0] === 0);
  // every pattern returns values within [0,1]
  let inRange = true;
  for (const k of kinds) {
    for (let i = 0; i < 360; i += 7) {
      const v = CATALOG[k].pattern((i * Math.PI) / 180, { elements: 6, diameterLambda: 20 });
      if (v < -1e-6 || v > 1.0001 || Number.isNaN(v)) { inRange = false; }
    }
  }
  check("all patterns return field in [0,1]", inRange);
  // a dish should out-gain a dipole
  check("dish gain > dipole gain", CATALOG.dish.typicalGainDbi[1] > CATALOG.dipole.typicalGainDbi[1]);
  // directional types peak forward (+x, angle 0) stronger than to the side
  for (const k of ["yagi", "dish", "horn", "helical"]) {
    const fwd = CATALOG[k].pattern(0, { elements: 6, diameterLambda: 20 });
    const side = CATALOG[k].pattern(Math.PI / 2, { elements: 6, diameterLambda: 20 });
    check(`${k} is directional (front > side)`, fwd > side + 0.3, `fwd=${fwd.toFixed(2)} side=${side.toFixed(2)}`);
  }
}

console.log("\n— more elements/bigger dish → narrower (more directional) —");
{
  // yagi: 12 elements should have a narrower beam than 3 → lower field at 30°
  const a = 30 * Math.PI / 180;
  check("yagi 12-el narrower than 3-el",
    CATALOG.yagi.pattern(a, { elements: 12 }) < CATALOG.yagi.pattern(a, { elements: 3 }));
  check("dish D=40 narrower than D=10",
    CATALOG.dish.pattern(a, { diameterLambda: 40 }) < CATALOG.dish.pattern(a, { diameterLambda: 10 }));
}

console.log("\n— bands table —");
{
  check("9 bands", BANDS.length === 9);
  check("bands sorted ascending in frequency",
    BANDS.every((b, i) => i === 0 || b.freqHz >= BANDS[i - 1].freqHz));
  check("lookup by id works", bandById("wifi24")?.freqHz === 2.45e9);
  check("GPS band present", !!bandById("gps"));
  // sanity: Wi-Fi 2.4 half-wave is a few cm
  const wifi = bandById("wifi24");
  check("Wi-Fi 2.4 λ/2 ≈ 6 cm", approx(elementSize(wifi.freqHz).halfWave, 0.061, 2e-3));
}

console.log(`\n========  ${pass} passed, ${fail} failed  ========\n`);
process.exit(fail ? 1 : 0);
