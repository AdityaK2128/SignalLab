# SignalLab

An interactive, first-principles playground for **signals, DSP, SDR, and antennas** — built for getting the *intuition* before the math. Every concept is something you grab with a slider, watch on an oscilloscope-style screen, and (where it makes sense) actually hear.

Made for people getting into SDR and signal capture who want to understand what's really happening, from a single sine wave all the way to a full software-defined radio receive chain.

---

## Running it

```bash
npm install      # already done once
npm run dev      # start the dev server (opens http://localhost:5180)
```

Build a static production version:

```bash
npm run build    # type-checks + bundles into dist/
npm run preview  # serve the built dist/ locally
```

Requirements: Node 18+. Everything runs **entirely in your browser** — no backend, no data leaves your machine. Use **headphones** for the audio demos, and a **mouse** (lots of dragging).

---

## The curriculum

Five parts, one continuous thread. Each part assumes only the one before it.

### I · Foundations of Signals
1. **What is a signal?** — amplitude, frequency, phase; build & hear a tone
2. **Superposition & interference** — adding waves, beats, cancellation
3. **Phasors & complex numbers** — the spinning-arrow view, Euler's formula
4. **The frequency domain** — build a square wave from harmonics; the recipe
5. **★ What a Fourier transform really is** — the "winding machine": wrap a signal around a circle, watch the centre of mass lurch at a hidden frequency
6. **Live spectrum analyzer** — a real FFT on your signals *or your microphone*
7. **Why the FFT is fast** — N² → N·log N, the butterfly, and a live DFT-vs-FFT race on your machine
8. **★ Voice lab — your mic, live** — a real-time tuner (names your note + cents), a harmonic/timbre analyzer, and clap = impulse = every frequency at once

### II · Sampling & the Digital World
9. **Sampling & the Nyquist limit** — aliasing, the wagon-wheel effect
10. **Quantization & bit depth** — the staircase, 6 dB per bit, hear the cost
11. **I/Q — complex baseband** — why SDRs give you two streams; sign of frequency
9. **Filters & convolution** — design FIR LP/HP/BP/notch live; impulse & frequency response; FIR vs IIR

### III · Modulation
9. **Amplitude modulation (AM)** — envelope, sidebands, over-modulation
10. **Frequency & phase modulation** — the carrier breathes; Carson's rule
11. **Digital modulation: ASK · FSK · PSK** — keying bits onto a carrier
12. **QAM & constellations** — bits per symbol vs. noise, live constellation

### IV · Radio & SDR
14. **The RF chain: mixing & tuning** — multiplication shifts frequency; the image
15. **Noise, dB & SNR** — why radio lives in decibels; Shannon capacity
16. **How an SDR works, end to end** — antenna → LNA → mixer → ADC → I/Q → code

### V · The SDR Workbench  *(hands-on tools)*
17. **The waterfall / spectrogram** — read chirps, hops and bursts; synthetic scenes + your mic
18. **★ IQ capture explorer** — **drag in your own `.iq` / `.cu8` / `.cs8` / `.cs16` / `.cf32` / `.wav` recording** and analyze it: two-sided spectrum, live waterfall, constellation, time view, and DC-offset / clipping health checks

### VI · Antennas & Propagation
19. **EM waves from first principles** — E and B regenerating each other at *c*
20. **Wavelength & antenna size** — λ = c/f, the half-wave dipole, band presets
21. **Radiation patterns & gain** — polar plots, beamwidth, directivity, arrays
22. **★ The antenna zoo** — tour all 9 major antenna types (monopole · dipole · loop · Yagi · patch · helical · horn · dish · isotropic), each with its real radiation pattern, a spec sheet (gain / polarization / bandwidth / protocols / uses), and a live sizing readout that resizes the antenna as you pick a band from AM to 77 GHz radar
23. **★ Beamforming & phased arrays** — steer a beam by *phase alone* with no moving parts: watch wavefronts from N point sources interfere into a steered beam, with element-count / spacing / steer-angle controls, live gain, and a grating-lobe warning. How 5G, AESA radar and Starlink work
24. **Polarization** — the cosine-squared law, cross-pol nulls, circular polarization

---

## How it's built

- **Vite + React + TypeScript**, no UI framework — custom components.
- **Canvas 2D** for every simulation (oscilloscope, spectrum, polar, constellation, phasor). The rendering helpers live in `src/lib/plot.ts`; a self-sizing HiDPI canvas hook is `src/hooks/useCanvas.ts`.
- **A small dependency-free DSP toolkit** in `src/lib/dsp.ts` — including a real iterative radix-2 **FFT** (Cooley–Tukey), Fourier-series reconstructions, windowing, and dB helpers. The spectrum lessons run this FFT live, every frame.
- **An FIR/IIR filter engine** (`src/lib/filters.ts`) — windowed-sinc design for all four filter types, convolution, exact frequency response, and the two-sided (fft-shifted) complex spectrum used by the workbench.
- **A Fourier-intuition + pitch engine** (`src/lib/fourier.ts`) — the "winding transform" (centre-of-mass picture of the DFT), a naive O(N²) DFT for the speed race, parabolic peak interpolation, an autocorrelation **pitch detector** (accurate to ~1%, no octave errors), and frequency→musical-note mapping for the live tuner.
- **An antenna engine** (`src/lib/antenna.ts`) — exact thin-wire dipole patterns, the uniform-array factor with electronic **beam steering** and grating-lobe detection, directivity-by-integration (verified to the textbook 2.15 dBi for a half-wave dipole), element sizing, and a catalog of 9 antenna types + a bands/protocols table (AM → 77 GHz radar).
- **IQ file parsers** (`src/lib/iqfile.ts`) — decode the formats real SDR tools emit: `cu8`, `cs8`, `cs16`, `cf32`, and RIFF/WAVE (stereo→I/Q, mono→real, 8/16/24/32-bit & float).
- **Web Audio API** (`src/lib/audio.ts`) so tones, beats, and quantization are audible.
- **KaTeX** for the math typesetting.

### Tests

The DSP and physics are covered by numerical tests that import the **real** shipped modules and check them against independent derivations (FFT vs brute-force DFT, filter responses, Fourier convergence, antenna directivity, IQ round-trips, and more):

```bash
npm test   # 216 assertions across dsp, physics, filters, iqfile, fourier, antenna
```

### Project layout

```
src/
  lib/         dsp.ts, plot.ts, audio.ts        ← the engine room
  hooks/       useCanvas.ts, useRaf.ts
  components/  Screen, Math, Content, Layout, ui/Controls
  data/        curriculum.ts                     ← the lesson registry
  pages/       Home, LessonPage
  lessons/     one file per lesson (18 of them)
```

### Adding a lesson

1. Create `src/lessons/MyLesson.tsx` (copy any existing one as a template).
2. Register it in `src/data/curriculum.ts` under the right part — give it a `slug`, `title`, `blurb`, `minutes`, and a `lazy(() => import(...))`.

That's it — navigation, routing, and prev/next wiring are automatic.

---

## Design notes

The look is deliberately **lab / test-equipment**: deep-ink background, phosphor **amber** primary traces with **teal** and **coral** secondaries, monospaced numerics (IBM Plex Mono), and a characterful display face (Bricolage Grotesque). The aim is that it feels like an instrument you're operating, not a slideshow you're reading.
