/* =========================================================================
   antenna.ts — antenna pattern math, phased-array beamforming, sizing, and
   a reference catalog of antenna types + bands/protocols.

   Conventions
   -----------
   • Angles are radians unless a name ends in `Deg`.
   • Pattern functions return a NORMALISED field magnitude in [0, 1] (peak 1).
     Power pattern is the square; dB is 20·log10(field) = 10·log10(power).
   • For a linear array we put the elements along the x-axis and measure θ from
     that axis: θ=0/π is endfire (along the array), θ=π/2 is broadside
     (perpendicular). The full 3-D pattern is rotationally symmetric about the
     array axis, so a single θ-cut integrates to the true directivity.
   ========================================================================= */
import { TAU } from "./dsp";

export const C = 299_792_458; // speed of light, m/s

/* ---------- wavelength & element sizing ---------- */
export const wavelength = (freqHz: number): number => C / freqHz;

/** Physical length of the common resonant elements, in metres. */
export function elementSize(freqHz: number) {
  const lam = wavelength(freqHz);
  return {
    lambda: lam,
    halfWave: lam / 2, // dipole
    quarterWave: lam / 4, // monopole / whip
    fifthWave: lam / 5, // typical Yagi element spacing ~0.2λ
  };
}

/* =========================================================================
   Dipole — exact thin-wire pattern for a centre-fed dipole of length L (in λ).
   E(θ) ∝ [cos(πL·cosθ) − cos(πL)] / sinθ, normalised to its own peak.
   L=0.5 → half-wave (the classic figure-eight, null along the wire).
   ========================================================================= */
export function dipoleField(theta: number, lengthLambda = 0.5): number {
  const kHalf = Math.PI * lengthLambda; // βL/2
  const s = Math.sin(theta);
  if (Math.abs(s) < 1e-9) return 0; // null along the wire axis
  const raw = (Math.cos(kHalf * Math.cos(theta)) - Math.cos(kHalf)) / s;
  // normalise: for L ≤ 1 the peak is at broadside (θ=π/2)
  const peak = (1 - Math.cos(kHalf)) || 1e-9;
  return Math.min(1, Math.abs(raw / peak));
}

/* =========================================================================
   Array factor for a uniform linear array.
     ψ = 2π·d·cosθ + α     (d in wavelengths, α = inter-element phase, rad)
     AF = |sin(Nψ/2) / (N·sin(ψ/2))|     (→1 as ψ→0)
   Electronic steering: to point the main beam at θ0, set α so ψ(θ0)=0.
   ========================================================================= */
export function steeringPhase(dLambda: number, steerRad: number): number {
  // α = −2π d cos(θ0)
  return -TAU * dLambda * Math.cos(steerRad);
}

export function arrayFactor(
  theta: number,
  N: number,
  dLambda: number,
  alpha: number
): number {
  const psi = TAU * dLambda * Math.cos(theta) + alpha;
  const sh = Math.sin(psi / 2);
  if (Math.abs(sh) < 1e-9) return 1; // main-lobe limit
  return Math.abs(Math.sin((N * psi) / 2) / (N * sh));
}

/**
 * Will grating lobes (spurious full-strength beams) appear for this spacing
 * and steer angle? They show up once a second ψ=0 solution falls in real space.
 * Condition (visible region): d(1+|cosθ0|) ≥ 1  →  grating lobe exists.
 * Broadside (θ0=90°) is safe up to d<1; fully steered (endfire) needs d<0.5.
 */
export function hasGratingLobe(dLambda: number, steerRad: number): boolean {
  return dLambda * (1 + Math.abs(Math.cos(steerRad))) >= 1 - 1e-9;
}

/** Approx broadside half-power beamwidth of an N-element, d-spaced array (deg). */
export function arrayBeamwidthDeg(N: number, dLambda: number): number {
  const L = N * dLambda; // array length in λ
  if (L <= 0) return 180;
  // HPBW ≈ 0.886 λ / (N d) for a uniform broadside array
  const rad = 0.886 / L;
  return Math.min(180, (rad * 180) / Math.PI * 2 * 0.5 + (0.886 / L) * (180 / Math.PI));
}

/* =========================================================================
   Synthesised patterns for aperture / specialised antennas. These aren't
   rigorous field solutions but capture the right SHAPE and gain trend for
   teaching: a main lobe of a given beamwidth, optional back radiation.
   `angle` is measured from boresight (0 = peak direction).
   ========================================================================= */
function lobe(angleFromBore: number, beamwidthRad: number, backLevel = 0): number {
  // cos-power lobe whose −3dB full width ≈ beamwidthRad
  const a = Math.abs(wrapPi(angleFromBore));
  // choose exponent so that field = 0.707 at half-beamwidth
  const half = Math.max(0.05, beamwidthRad / 2);
  const n = Math.log(0.707) / Math.log(Math.cos(Math.min(half, Math.PI / 2 - 0.01)));
  const front = a < Math.PI / 2 ? Math.pow(Math.max(0, Math.cos(a)), n) : 0;
  const back = backLevel * Math.max(0, -Math.cos(a)); // small rear lobe
  return Math.min(1, front + back);
}

function wrapPi(a: number): number {
  let x = a % TAU;
  if (x > Math.PI) x -= TAU;
  if (x < -Math.PI) x += TAU;
  return x;
}

/* =========================================================================
   The antenna catalog. Each entry knows how to produce its elevation-cut
   field pattern (so the same polar widget draws them all), plus metadata for
   the "zoo": typical gain, bandwidth, polarization, size, and uses.
   `boreRad` is the plot-angle its main beam points to (so we can orient each
   sensibly in the polar view: 0 = +x/right, π/2 = up).
   ========================================================================= */
export type AntennaKind =
  | "isotropic"
  | "monopole"
  | "dipole"
  | "yagi"
  | "patch"
  | "dish"
  | "helical"
  | "loop"
  | "horn";

export type AntennaSpec = {
  kind: AntennaKind;
  name: string;
  /** field pattern as a function of plot-angle (0..2π, 0=+x, CCW) */
  pattern: (angle: number, opts?: { elements?: number; diameterLambda?: number }) => number;
  typicalGainDbi: [number, number];
  polarization: string;
  bandwidth: string;
  sizeNote: string;
  uses: string;
  protocols: string[];
  /** rough fractional bandwidth for the resonance sketch (0..1) */
  fracBw: number;
};

/* a vertical monopole: omni in azimuth, donut in elevation (like a half dipole
   above ground). In our elevation cut it looks like the upper half of a dipole
   figure-eight pushed by the ground plane → max near the horizon. */
function monopoleField(angle: number): number {
  // angle measured in plot plane; treat vertical as the wire. Pattern peaks
  // toward the horizon (left/right), null straight up/down.
  const theta = angle; // use sin-from-vertical
  return Math.abs(Math.sin(theta));
}

export const CATALOG: Record<AntennaKind, AntennaSpec> = {
  isotropic: {
    kind: "isotropic",
    name: "Isotropic (ideal)",
    pattern: () => 1,
    typicalGainDbi: [0, 0],
    polarization: "—",
    bandwidth: "∞ (theoretical)",
    sizeNote: "A point. Cannot be built — the 0 dBi reference all gain is quoted against.",
    uses: "The yardstick. 'dBi' means decibels relative to this perfect sphere.",
    protocols: [],
    fracBw: 1,
  },
  monopole: {
    kind: "monopole",
    name: "Monopole / whip (λ/4)",
    pattern: (a) => monopoleField(a),
    typicalGainDbi: [2, 5],
    polarization: "Linear (vertical)",
    bandwidth: "Narrow (~10%)",
    sizeNote: "A quarter-wavelength rod over a ground plane — half the metal of a dipole.",
    uses: "Car radios, handhelds, routers, AM towers. Omnidirectional in azimuth, cheap, compact.",
    protocols: ["FM/AM", "Wi-Fi", "Cellular", "CB / PMR"],
    fracBw: 0.1,
  },
  dipole: {
    kind: "dipole",
    name: "Half-wave dipole (λ/2)",
    pattern: (a) => dipoleField(a, 0.5),
    typicalGainDbi: [2.15, 2.15],
    polarization: "Linear",
    bandwidth: "Moderate (~10–15%)",
    sizeNote: "Two λ/4 arms fed in the middle. The fundamental resonant antenna; ~73 Ω feed.",
    uses: "TV, FM, the building block of nearly every array and Yagi. The reference 'dBd'.",
    protocols: ["FM/TV", "Ham HF/VHF", "Wi-Fi"],
    fracBw: 0.12,
  },
  yagi: {
    kind: "yagi",
    name: "Yagi-Uda (directional)",
    // model as an endfire-ish forward beam; more elements → narrower
    pattern: (a, o) => {
      const n = o?.elements ?? 5;
      const bw = 1.2 / Math.sqrt(n); // beamwidth shrinks with element count
      return lobe(a - 0, bw, 0.12); // beam points +x (right), small back lobe
    },
    typicalGainDbi: [7, 20],
    polarization: "Linear",
    bandwidth: "Narrow (~2–5%)",
    sizeNote: "A driven dipole + a reflector + several directors on a boom. Beam fires off the director end.",
    uses: "Rooftop TV aerials, point-to-point links, DFing/fox-hunting, amateur DX. High gain, cheap, narrowband.",
    protocols: ["TV (DVB/ATSC)", "Ham", "433/868 MHz ISM"],
    fracBw: 0.04,
  },
  patch: {
    kind: "patch",
    name: "Microstrip patch",
    // broadside hemisphere, no back radiation (ground plane)
    pattern: (a) => lobe(a - Math.PI / 2, 1.6, 0), // beam points up (+y)
    typicalGainDbi: [6, 9],
    polarization: "Linear or circular",
    bandwidth: "Narrow (~1–5%)",
    sizeNote: "A ~λ/2 metal patch printed over a ground plane. Flat, flush-mountable, mass-produced.",
    uses: "GPS receivers, phones, satellite terminals, RFID readers, the tiles inside every phased array.",
    protocols: ["GPS/GNSS", "Wi-Fi", "5G", "RFID"],
    fracBw: 0.03,
  },
  dish: {
    kind: "dish",
    name: "Parabolic dish",
    pattern: (a, o) => {
      const d = o?.diameterLambda ?? 20;
      const bw = 1.2 / d; // beamwidth ≈ 70λ/D degrees → very narrow for large D
      return lobe(a - 0, bw, 0); // pencil beam +x
    },
    typicalGainDbi: [20, 45],
    polarization: "Follows the feed (linear or circular)",
    bandwidth: "Wide (limited by the feed)",
    sizeNote: "A reflector many wavelengths across focuses energy into a pencil beam. Gain ∝ (D/λ)².",
    uses: "Satellite TV, deep-space comms, radio astronomy, microwave backhaul, radar. Enormous gain, must be aimed.",
    protocols: ["Satellite (Ku/Ka)", "Microwave links", "Radar"],
    fracBw: 0.4,
  },
  helical: {
    kind: "helical",
    name: "Helical (axial mode)",
    pattern: (a, o) => {
      const n = o?.elements ?? 8;
      const bw = 1.3 / Math.sqrt(n);
      return lobe(a - 0, bw, 0.05); // endfire beam +x
    },
    typicalGainDbi: [8, 15],
    polarization: "Circular",
    bandwidth: "Wide (~30–70%)",
    sizeNote: "A coil ~λ in circumference wound over a ground plane; beam fires along the axis.",
    uses: "Satellites, GPS uplinks, space telemetry — circular polarization survives a tumbling craft.",
    protocols: ["Satellite", "GPS", "Telemetry"],
    fracBw: 0.5,
  },
  loop: {
    kind: "loop",
    name: "Small loop",
    // a small loop's pattern is a figure-eight with max in the plane of the loop
    pattern: (a) => Math.abs(Math.cos(a)), // max along ±x, nulls up/down
    typicalGainDbi: [-2, 2],
    polarization: "Linear (magnetic)",
    bandwidth: "Very narrow (tunable)",
    sizeNote: "A loop much smaller than λ. Responds to the magnetic field; deep nulls make it directional.",
    uses: "Direction finding, AM portable radios (ferrite loopstick), RFID tags, receiving in noisy spots.",
    protocols: ["AM", "RFID/NFC", "DF"],
    fracBw: 0.02,
  },
  horn: {
    kind: "horn",
    name: "Horn",
    pattern: (a) => lobe(a - 0, 0.7, 0), // moderate directional beam +x
    typicalGainDbi: [10, 25],
    polarization: "Linear",
    bandwidth: "Wide (~50%+)",
    sizeNote: "A flared waveguide that launches a clean beam into free space. A flared metal funnel.",
    uses: "Radar feeds, dish feeds, EMC test ranges, satellite ground stations. Clean pattern, broadband.",
    protocols: ["Radar", "Satellite feeds", "Test & measurement"],
    fracBw: 0.6,
  },
};

/* =========================================================================
   Directivity from an elevation cut, assuming rotational symmetry about the
   horizontal (x) axis — exact for dipoles & linear arrays, a good estimate for
   the rest. D = max(g²) / ⟨g²⟩ over the sphere.
   ========================================================================= */
export function directivityFromCut(
  field: (angle: number) => number,
  steps = 1440
): number {
  // integrate g² over the sphere: symmetry about x-axis → weight by sin(ang from x)
  let integral = 0;
  let maxG2 = 0;
  for (let i = 0; i < steps; i++) {
    const ang = (i / steps) * Math.PI; // 0..π relative to +x axis
    const g2a = field(ang) ** 2; // upper side
    const g2b = field(-ang) ** 2; // lower side (mirror)
    const g2 = (g2a + g2b) / 2;
    integral += g2 * Math.sin(ang) * (Math.PI / steps);
    maxG2 = Math.max(maxG2, g2a, g2b);
  }
  const avg = integral / 2; // ∫sinθ dθ = 2
  return maxG2 / Math.max(avg, 1e-12);
}

export const toDbi = (directivity: number): number => 10 * Math.log10(directivity);

/* =========================================================================
   Bands & protocols — the "what frequency is this and what runs there" table.
   freq in Hz. Used to drive the sizing visual: pick a band → antenna resizes.
   ========================================================================= */
export type Band = {
  id: string;
  name: string;
  freqHz: number;
  protocols: string;
  note: string;
};

export const BANDS: Band[] = [
  { id: "am", name: "AM broadcast", freqHz: 1e6, protocols: "AM radio", note: "λ ≈ 300 m — antennas are giant towers; receivers cheat with ferrite loops." },
  { id: "sw", name: "Shortwave", freqHz: 10e6, protocols: "HF broadcast, ham", note: "Bounces off the ionosphere for worldwide reach." },
  { id: "fm", name: "FM / VHF", freqHz: 100e6, protocols: "FM radio, DAB, air band", note: "λ ≈ 3 m — the telescoping whip on a stereo." },
  { id: "uhf", name: "UHF TV", freqHz: 600e6, protocols: "DVB-T / ATSC", note: "Rooftop Yagis live here." },
  { id: "gps", name: "GPS L1", freqHz: 1.575e9, protocols: "GNSS", note: "Circularly polarized patches; signal is below the noise floor." },
  { id: "wifi24", name: "Wi-Fi 2.4 GHz", freqHz: 2.45e9, protocols: "802.11 b/g/n, BT, Zigbee", note: "λ ≈ 12 cm — antennas hide inside the laptop lid." },
  { id: "wifi5", name: "Wi-Fi 5 GHz", freqHz: 5.5e9, protocols: "802.11 a/ac/ax", note: "More bandwidth, shorter reach, easily blocked by walls." },
  { id: "5g", name: "5G mmWave", freqHz: 28e9, protocols: "5G NR FR2", note: "λ ≈ 1 cm — phased arrays of dozens of tiny patches; beams must track you." },
  { id: "radar", name: "Auto radar", freqHz: 77e9, protocols: "FMCW radar", note: "λ ≈ 4 mm — the whole array fits on a chip behind the bumper." },
];

export function bandById(id: string): Band | undefined {
  return BANDS.find((b) => b.id === id);
}
