import { useMemo, useState } from "react";
import { Screen } from "../components/Screen";
import { Slider, Panel, Segmented, Toggle, Readout } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M, Eq } from "../components/Math";
import { COLORS, drawGrid, drawTrace, pad, plotBackground, label } from "../lib/plot";
import { TAU, gaussian, toDb } from "../lib/dsp";
import {
  FilterType, designFir, convolveSame, freqResponse,
} from "../lib/filters";
import "../components/sim.css";

export default function Filters() {
  const [type, setType] = useState<FilterType>("lowpass");
  const [fc, setFc] = useState(0.12);
  const [width, setWidth] = useState(0.06);
  const [taps, setTaps] = useState(63);
  const [showNoisy, setShowNoisy] = useState(true);
  const [logResp, setLogResp] = useState(false);

  // a fixed test signal: a slow tone + a fast tone + noise (deterministic-ish)
  const N = 1024;
  const signal = useMemo(() => {
    const x = new Float32Array(N);
    for (let n = 0; n < N; n++) {
      x[n] =
        0.8 * Math.sin(TAU * 0.02 * n) + // wanted low tone
        0.5 * Math.sin(TAU * 0.33 * n) + // unwanted high tone
        0.18 * gaussian();
    }
    return x;
  }, []);

  const kernel = useMemo(
    () => designFir(type, fc, width, taps),
    [type, fc, width, taps]
  );
  const filtered = useMemo(() => convolveSame(signal, kernel), [signal, kernel]);
  const response = useMemo(() => freqResponse(kernel, 300), [kernel]);

  const isBand = type === "bandpass" || type === "bandstop";

  // ---- impulse-response (kernel) screen ----
  const drawKernel = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const r = pad({ x: 0, y: 0, w, h }, { t: 16, r: 14, b: 18, l: 14 });
    plotBackground(ctx, r);
    const mid = r.y + r.h / 2;
    ctx.strokeStyle = "rgba(150,170,210,0.18)";
    ctx.beginPath(); ctx.moveTo(r.x, mid); ctx.lineTo(r.x + r.w, mid); ctx.stroke();
    const maxAbs = Math.max(...Array.from(kernel, Math.abs)) || 1;
    const n = kernel.length;
    for (let i = 0; i < n; i++) {
      const x = r.x + (i / (n - 1)) * r.w;
      const y = mid - (kernel[i] / maxAbs) * (r.h / 2) * 0.86;
      ctx.strokeStyle = "rgba(122,220,214,0.85)";
      ctx.lineWidth = Math.max(1, r.w / n - 1);
      ctx.beginPath(); ctx.moveTo(x, mid); ctx.lineTo(x, y); ctx.stroke();
    }
    label(ctx, `impulse response · ${kernel.length} taps`, r.x + 2, r.y + 8,
      COLORS.muted, "10px 'IBM Plex Mono', monospace", "left");
  };

  // ---- frequency response screen ----
  const drawResp = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const r = pad({ x: 0, y: 0, w, h }, { t: 16, r: 14, b: 22, l: 32 });
    plotBackground(ctx, r);
    drawGrid(ctx, r, 8, 4, false);

    const yFor = (mag: number) => {
      if (logResp) {
        const db = Math.max(-60, toDb(mag));
        return r.y + (-db / 60) * r.h;
      }
      return r.y + r.h - mag * r.h * 0.96;
    };

    // shade the passband region under the curve
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(r.x, r.y + r.h);
    for (let i = 0; i < response.length; i++) {
      const x = r.x + (i / (response.length - 1)) * r.w;
      ctx.lineTo(x, yFor(response[i]));
    }
    ctx.lineTo(r.x + r.w, r.y + r.h);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
    grad.addColorStop(0, "rgba(240,168,48,0.4)");
    grad.addColorStop(1, "rgba(240,168,48,0.02)");
    ctx.fillStyle = grad; ctx.fill();
    ctx.restore();

    // the response curve
    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 2.2;
    ctx.shadowColor = COLORS.amber; ctx.shadowBlur = 8;
    ctx.beginPath();
    for (let i = 0; i < response.length; i++) {
      const x = r.x + (i / (response.length - 1)) * r.w;
      const y = yFor(response[i]);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    // -3dB line
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "rgba(232,99,124,0.5)";
    const y3 = yFor(Math.SQRT1_2);
    ctx.beginPath(); ctx.moveTo(r.x, y3); ctx.lineTo(r.x + r.w, y3); ctx.stroke();
    ctx.setLineDash([]);
    label(ctx, "−3 dB", r.x + r.w - 4, y3 - 8, "rgba(232,99,124,0.8)",
      "9px 'IBM Plex Mono', monospace", "right");

    // axis labels
    label(ctx, "0", r.x - 6, r.y + r.h, COLORS.muted, "9px 'IBM Plex Mono', monospace", "right");
    label(ctx, logResp ? "dB" : "|H|", r.x - 6, r.y + 6, COLORS.muted, "9px 'IBM Plex Mono', monospace", "right");
    label(ctx, "DC", r.x, r.y + r.h + 12, COLORS.muted, "9px 'IBM Plex Mono', monospace", "left");
    label(ctx, "Nyquist (fs/2)", r.x + r.w, r.y + r.h + 12, COLORS.muted,
      "9px 'IBM Plex Mono', monospace", "right");
    label(ctx, "frequency →", r.x + r.w / 2, r.y + r.h + 12, COLORS.muted,
      "9px 'IBM Plex Mono', monospace", "center");
  };

  // ---- before/after time-domain screen ----
  const drawSignal = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const r = pad({ x: 0, y: 0, w, h }, 14);
    plotBackground(ctx, r);
    drawGrid(ctx, r, 8, 4, true);
    const show = 360;
    const tr = (sig: Float32Array, color: string, lw: number, alpha = 1) => {
      ctx.save();
      ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.globalAlpha = alpha;
      if (lw > 1.5) { ctx.shadowColor = color; ctx.shadowBlur = 6; }
      ctx.beginPath();
      for (let x = 0; x <= r.w; x++) {
        const idx = Math.floor((x / r.w) * show);
        const v = sig[idx] / 2.2;
        const py = r.y + r.h / 2 - v * (r.h / 2);
        x === 0 ? ctx.moveTo(r.x + x, py) : ctx.lineTo(r.x + x, py);
      }
      ctx.stroke();
      ctx.restore();
    };
    if (showNoisy) tr(signal, "rgba(150,170,210,0.5)", 1.2, 0.7);
    tr(filtered, COLORS.amber, 2.4);
  };

  return (
    <>
      <Section title="Filtering: keep the frequencies you want, reject the rest">
        <p>
          A <strong>filter</strong> is the workhorse of all signal processing. Its
          job is simple to state — let some frequencies through and attenuate others
          — and it's everywhere in radio: the anti-alias filter before an ADC, the
          channel filter that isolates one station, the de-emphasis on FM audio.
          Once you can shape a spectrum at will, you can pull a signal out of a mess.
        </p>
        <p>
          The remarkable part is <em>how</em> a digital filter does it: just a{" "}
          <strong>weighted moving average</strong>. Slide a short list of numbers
          (the filter's <strong>kernel</strong>, or impulse response) along your
          signal, multiplying and summing as you go. That operation is{" "}
          <strong>convolution</strong>, and choosing the kernel cleverly is the
          whole art.
        </p>
        <Eq>{"y[n] = \\sum_{k} h[k]\\,x[n-k] \\qquad (\\text{convolution})"}</Eq>
      </Section>

      <Section title="Design a filter, watch it work">
        <p>
          Below you're designing a real <strong>windowed-sinc FIR</strong> filter
          live. The left screen is its impulse response (the kernel); the right is
          its frequency response — which frequencies survive. Underneath, that
          filter is convolved with a test signal of a slow tone + a fast tone +
          noise. Watch the amber output clean up.
        </p>
        <div className="sim sim-cols">
          <div className="sim-stack">
            <div className="sim-cols" style={{ gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <Screen draw={drawKernel} height={150} animate={false} label="kernel h[n]" />
              <Screen draw={drawResp} height={150} animate={false} label="frequency response |H(f)|" />
            </div>
            <Screen draw={drawSignal} height={180} animate={false}
              label="test signal · before (faint) → after (amber)" />
          </div>
          <Panel title="Filter designer">
            <Segmented label="Type" value={type} onChange={setType}
              options={[
                { value: "lowpass", label: "LP" },
                { value: "highpass", label: "HP" },
                { value: "bandpass", label: "BP" },
                { value: "bandstop", label: "Notch" },
              ]} />
            <Slider label={isBand ? "Centre freq" : "Cutoff  fc"} value={fc}
              min={0.02} max={0.45} step={0.005} unit="·fs"
              format={(v) => `${v.toFixed(3)}·fs`} onChange={setFc} />
            <Slider label="Band half-width" value={width} min={0.02} max={0.15} step={0.005}
              unit="·fs" color="var(--teal)" disabled={!isBand}
              format={(v) => `${v.toFixed(3)}·fs`} onChange={setWidth} />
            <Slider label="Taps (kernel length)" value={taps} min={9} max={161} step={2}
              format={(v) => v.toFixed(0)} color="var(--coral)" onChange={setTaps} />
            <div className="readout-row">
              <Readout label="Order" value={(taps - 1).toString()} />
              <Readout label="Latency" value={`${(taps - 1) / 2}`} unit="smp" color="var(--teal)" />
            </div>
            <Toggle label="Show noisy input" checked={showNoisy} onChange={setShowNoisy} />
            <Toggle label="Log (dB) response" checked={logResp} onChange={setLogResp} />
          </Panel>
        </div>
      </Section>

      <Section title="The two great trade-offs">
        <p>
          Play with the <strong>taps</strong> slider and two truths emerge — these
          govern every filter you'll ever use:
        </p>
        <ul>
          <li>
            <strong>More taps → sharper cutoff.</strong> A longer kernel can carve a
            steeper edge between passband and stopband. A short kernel can only
            transition gently. Sharpness costs length.
          </li>
          <li>
            <strong>More taps → more latency.</strong> A symmetric FIR delays the
            signal by half its length (the "Latency" readout). Crisp filtering and
            low delay pull against each other — a real problem in two-way radio.
          </li>
        </ul>
        <Callout kind="key" title="Convolution in time = multiplication in frequency">
          Here's the deep reason filtering works, and it's the most important
          theorem in DSP. Convolving two signals in the time domain is identical to{" "}
          <em>multiplying</em> their spectra in the frequency domain. So a filter's
          frequency response is literally a mask you multiply your signal's spectrum
          by — wherever <M>{"|H(f)|"}</M> is near zero, that frequency is erased.
          Design the mask, and convolution applies it.
        </Callout>
        <Eq>{"(x * h)(t) \\;\\;\\xleftrightarrow{\\;\\mathcal{F}\\;}\\;\\; X(f)\\cdot H(f)"}</Eq>
      </Section>

      <Section title="FIR vs IIR — two families">
        <p>
          The filter above is <strong>FIR</strong> (Finite Impulse Response): its
          kernel has a fixed length, it's always stable, and it can have perfectly
          linear phase (no frequency-dependent delay to smear a signal). The price
          is that sharp filters need many taps.
        </p>
        <p>
          The other family is <strong>IIR</strong> (Infinite Impulse Response),
          which <em>feeds its own output back</em> into the next sample. IIR filters
          get very sharp responses from just a handful of coefficients — far cheaper
          — but they can ring, distort phase, and even go unstable if designed
          carelessly. Analog filters (RC circuits, the cavity filters in a radio)
          are all IIR in spirit. Choosing between them is a classic engineering call:
          FIR for fidelity, IIR for efficiency.
        </p>
        <Callout kind="intuition" title="You already met a filter">
          The anti-alias filter from the sampling lesson, the channel filter in the
          RF-chain lesson, the de-emphasis in FM — all filters. Now you know what's
          inside the box: a kernel and a convolution. Every "filter" in the rest of
          radio is this same idea with a different mask.
        </Callout>
        <TryThis>
          Set the type to <strong>Notch</strong> and park the centre frequency on
          the fast tone (around 0.33·fs). Watch that tone vanish from the output
          while the slow tone sails through — you've just removed an interferer by
          frequency, exactly how you'd kill a carrier or a noise spur sitting on top
          of a signal you care about. Then switch to <strong>BP</strong> and isolate{" "}
          <em>only</em> the fast tone instead.
        </TryThis>
      </Section>
    </>
  );
}
