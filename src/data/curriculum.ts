import { lazy, LazyExoticComponent, ComponentType } from "react";

export type Lesson = {
  slug: string;
  title: string;
  blurb: string;
  minutes: number;
  component: LazyExoticComponent<ComponentType>;
};

export type Part = {
  id: string;
  title: string;
  tagline: string;
  accent: string;
  lessons: Lesson[];
};

/* Each lesson is a lazily-loaded page in src/lessons/. */
export const PARTS: Part[] = [
  {
    id: "foundations",
    title: "Foundations of Signals",
    tagline: "What a signal actually is — in time and in frequency.",
    accent: "var(--amber)",
    lessons: [
      {
        slug: "what-is-a-signal",
        title: "What is a signal?",
        blurb:
          "Amplitude, frequency, phase — the three numbers that describe a pure tone. Build one, see it, hear it.",
        minutes: 9,
        component: lazy(() => import("../lessons/WhatIsASignal")),
      },
      {
        slug: "superposition",
        title: "Superposition & interference",
        blurb:
          "Add waves together. Discover beats, constructive and destructive interference, and why sums of sines matter.",
        minutes: 8,
        component: lazy(() => import("../lessons/Superposition")),
      },
      {
        slug: "phasors",
        title: "Phasors & complex numbers",
        blurb:
          "A sine is the shadow of a spinning arrow. Meet the rotating phasor and Euler's formula — the language of RF.",
        minutes: 10,
        component: lazy(() => import("../lessons/Phasors")),
      },
      {
        slug: "frequency-domain",
        title: "The frequency domain",
        blurb:
          "Any signal is a recipe of sine waves. Build a square wave from harmonics and watch its spectrum appear.",
        minutes: 12,
        component: lazy(() => import("../lessons/FrequencyDomain")),
      },
      {
        slug: "winding-machine",
        title: "What a Fourier transform really is",
        blurb:
          "Wind a signal around a circle and watch its centre of mass lurch when you hit a hidden frequency. The 'aha' picture behind every spectrum.",
        minutes: 11,
        component: lazy(() => import("../lessons/WindingMachine")),
      },
      {
        slug: "spectrum-analyzer",
        title: "Live spectrum analyzer",
        blurb:
          "A real FFT, running on signals you design — or on your microphone. The instrument every SDR user lives in.",
        minutes: 8,
        component: lazy(() => import("../lessons/SpectrumAnalyzer")),
      },
      {
        slug: "fft-explained",
        title: "Why the FFT is fast",
        blurb:
          "N² is hopeless; N·log N runs the world. See divide-and-conquer, the butterfly, and race a real FFT against the naive DFT on your machine.",
        minutes: 10,
        component: lazy(() => import("../lessons/FFTExplained")),
      },
      {
        slug: "voice-lab",
        title: "Voice lab — your mic, live",
        blurb:
          "A live tuner that names your note, a harmonic analyzer that reveals your timbre, and a clap that paints every frequency at once.",
        minutes: 10,
        component: lazy(() => import("../lessons/VoiceLab")),
      },
    ],
  },
  {
    id: "digital",
    title: "Sampling & the Digital World",
    tagline: "How continuous waves become numbers — and back.",
    accent: "var(--teal)",
    lessons: [
      {
        slug: "sampling",
        title: "Sampling & the Nyquist limit",
        blurb:
          "Snapshot a wave fast enough and you keep it; too slow and it lies to you. See aliasing happen in real time.",
        minutes: 11,
        component: lazy(() => import("../lessons/Sampling")),
      },
      {
        slug: "quantization",
        title: "Quantization & bit depth",
        blurb:
          "Rounding amplitude to discrete levels adds noise. Watch the staircase and hear the cost of fewer bits.",
        minutes: 7,
        component: lazy(() => import("../lessons/Quantization")),
      },
      {
        slug: "iq-signals",
        title: "I/Q — complex baseband",
        blurb:
          "Why every SDR gives you two streams, I and Q. The trick that lets one antenna tell left from right in frequency.",
        minutes: 12,
        component: lazy(() => import("../lessons/IQSignals")),
      },
      {
        slug: "filters",
        title: "Filters & convolution",
        blurb:
          "Design FIR low/high/band-pass filters live and watch them carve a spectrum. The moving-average that runs all of DSP.",
        minutes: 12,
        component: lazy(() => import("../lessons/Filters")),
      },
    ],
  },
  {
    id: "modulation",
    title: "Modulation",
    tagline: "Carrying information on a carrier wave.",
    accent: "var(--coral)",
    lessons: [
      {
        slug: "am",
        title: "Amplitude modulation (AM)",
        blurb:
          "Ride your message on the loudness of a carrier. See the envelope, find the sidebands, hear it decode.",
        minutes: 10,
        component: lazy(() => import("../lessons/AM")),
      },
      {
        slug: "fm-pm",
        title: "Frequency & phase modulation",
        blurb:
          "Encode information in how fast the wave wiggles. Modulation index, Carson's rule, and the FM spectrum.",
        minutes: 11,
        component: lazy(() => import("../lessons/FMPM")),
      },
      {
        slug: "digital-modulation",
        title: "Digital modulation: ASK · FSK · PSK",
        blurb:
          "Sending bits, not tones. Keying amplitude, frequency, or phase — the building blocks of every modem.",
        minutes: 11,
        component: lazy(() => import("../lessons/DigitalModulation")),
      },
      {
        slug: "qam",
        title: "QAM & constellations",
        blurb:
          "Pack more bits per symbol by using amplitude and phase together. Read a constellation like an engineer.",
        minutes: 10,
        component: lazy(() => import("../lessons/QAM")),
      },
    ],
  },
  {
    id: "radio",
    title: "Radio & SDR",
    tagline: "From bits to radiated power and back into your laptop.",
    accent: "var(--violet-trace)",
    lessons: [
      {
        slug: "rf-chain",
        title: "The RF chain: mixing & tuning",
        blurb:
          "Multiplication shifts frequency. How a mixer and local oscillator move a signal up to transmit and down to receive.",
        minutes: 12,
        component: lazy(() => import("../lessons/RFChain")),
      },
      {
        slug: "noise-snr-db",
        title: "Noise, dB & SNR",
        blurb:
          "Why everything in radio is measured in decibels, where the noise floor comes from, and what SNR buys you.",
        minutes: 9,
        component: lazy(() => import("../lessons/NoiseSNR")),
      },
      {
        slug: "sdr-pipeline",
        title: "How an SDR works, end to end",
        blurb:
          "Antenna → LNA → mixer → ADC → I/Q → your code. Trace a real RTL-SDR capture through the whole chain.",
        minutes: 11,
        component: lazy(() => import("../lessons/SDRPipeline")),
      },
    ],
  },
  {
    id: "workbench",
    title: "The SDR Workbench",
    tagline: "Hands-on tools for real captured signals — bring your own.",
    accent: "var(--amber-soft)",
    lessons: [
      {
        slug: "waterfall",
        title: "The waterfall / spectrogram",
        blurb:
          "Frequency across, time down, brightness = power. Learn to read chirps, hops and bursts at a glance — the iconic SDR view.",
        minutes: 9,
        component: lazy(() => import("../lessons/Waterfall")),
      },
      {
        slug: "iq-explorer",
        title: "IQ capture explorer",
        blurb:
          "Drag in your own .iq / .cu8 / .cf32 / .wav recording and analyze it: two-sided spectrum, waterfall, constellation, I/Q health.",
        minutes: 10,
        component: lazy(() => import("../lessons/IQExplorer")),
      },
    ],
  },
  {
    id: "antennas",
    title: "Antennas & Propagation",
    tagline: "Turning currents into travelling fields.",
    accent: "var(--lime)",
    lessons: [
      {
        slug: "em-waves",
        title: "EM waves from first principles",
        blurb:
          "A wiggling charge makes a kink in its field that runs away at c. How E and B regenerate each other forever.",
        minutes: 11,
        component: lazy(() => import("../lessons/EMWaves")),
      },
      {
        slug: "wavelength-dipole",
        title: "Wavelength & antenna size",
        blurb:
          "Why a half-wave dipole is half a wavelength long, and how frequency sets the size of everything in RF.",
        minutes: 9,
        component: lazy(() => import("../lessons/WavelengthDipole")),
      },
      {
        slug: "radiation-patterns",
        title: "Radiation patterns & gain",
        blurb:
          "Antennas don't radiate equally in all directions. Read polar patterns, lobes, beamwidth, directivity and gain.",
        minutes: 10,
        component: lazy(() => import("../lessons/RadiationPatterns")),
      },
      {
        slug: "antenna-zoo",
        title: "The antenna zoo",
        blurb:
          "Monopole to dish — tour every major antenna type, see its real pattern, watch it resize with the band, and learn what each is actually for.",
        minutes: 12,
        component: lazy(() => import("../lessons/AntennaZoo")),
      },
      {
        slug: "beamforming",
        title: "Beamforming & phased arrays",
        blurb:
          "Steer a beam with no moving parts. Watch wavefronts interfere into a beam you aim by phase alone — how 5G, radar and Starlink work.",
        minutes: 13,
        component: lazy(() => import("../lessons/Beamforming")),
      },
      {
        slug: "polarization",
        title: "Polarization",
        blurb:
          "The plane the E-field wiggles in. Why a mismatched antenna can throw away almost all of your signal.",
        minutes: 8,
        component: lazy(() => import("../lessons/Polarization")),
      },
    ],
  },
];

/* ---- flat helpers for routing & prev/next ---- */
export type FlatLesson = Lesson & {
  partId: string;
  partTitle: string;
  index: number;
};

export const FLAT_LESSONS: FlatLesson[] = PARTS.flatMap((p) =>
  p.lessons.map((l) => ({
    ...l,
    partId: p.id,
    partTitle: p.title,
    index: 0,
  }))
).map((l, i) => ({ ...l, index: i }));

export function findLesson(slug: string): FlatLesson | undefined {
  return FLAT_LESSONS.find((l) => l.slug === slug);
}

export function neighbors(slug: string) {
  const i = FLAT_LESSONS.findIndex((l) => l.slug === slug);
  return {
    prev: i > 0 ? FLAT_LESSONS[i - 1] : undefined,
    next: i < FLAT_LESSONS.length - 1 ? FLAT_LESSONS[i + 1] : undefined,
  };
}

export const TOTAL_LESSONS = FLAT_LESSONS.length;
