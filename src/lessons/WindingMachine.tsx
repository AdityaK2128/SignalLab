import { useMemo, useRef, useState } from "react";
import { Screen } from "../components/Screen";
import { Slider, Panel, Toggle, Readout } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M, Eq } from "../components/Math";
import { COLORS, pad, plotBackground, label } from "../lib/plot";
import { TAU } from "../lib/dsp";
import { windingTransform, windingSpectrum } from "../lib/fourier";
import "../components/sim.css";

const SR = 200; // pseudo sample rate for the little signal
const DUR = 2; // seconds of signal
const N = SR * DUR;

export default function WindingMachine() {
  const [f1, setF1] = useState(3); // first component freq (Hz)
  const [f2, setF2] = useState(0); // optional second component
  const [windFreq, setWindFreq] = useState(1.5); // winding frequency
  const [showCenter, setShowCenter] = useState(true);

  // the raw signal g(t): one or two cosines, lifted positive so the winding
  // picture is the classic "all above zero" version (a DC offset just adds a
  // spike at f=0, which we exclude from the sweep range).
  const signal = useMemo(() => {
    const x = new Float32Array(N);
    for (let n = 0; n < N; n++) {
      const t = n / SR;
      let v = Math.cos(TAU * f1 * t);
      if (f2 > 0) v += Math.cos(TAU * f2 * t);
      x[n] = v;
    }
    return x;
  }, [f1, f2]);

  // sweep of centre-of-mass magnitude across winding frequency
  const sweep = useMemo(
    () => windingSpectrum(signal, SR, 0.25, 12, 360),
    [signal]
  );

  const current = useMemo(
    () => windingTransform(signal, windFreq, SR),
    [signal, windFreq]
  );

  // ---- the wound-up curve + centre of mass ----
  const drawWind = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = "#0a0e16";
    ctx.fillRect(0, 0, w, h);
    const r = pad({ x: 0, y: 0, w, h }, 14);
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const scale = (Math.min(r.w, r.h) / 2) * 0.42;

    // axes
    ctx.strokeStyle = "rgba(150,170,210,0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(r.x, cy); ctx.lineTo(r.x + r.w, cy);
    ctx.moveTo(cx, r.y); ctx.lineTo(cx, r.y + r.h);
    ctx.stroke();

    // the wound curve — colour fades along time so you see the winding order
    const pts = current.points;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const px = cx + pts[i].x * scale;
      const py = cy - pts[i].y * scale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = COLORS.teal;
    ctx.shadowColor = COLORS.teal;
    ctx.shadowBlur = 6;
    ctx.globalAlpha = 0.85;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;

    // centre of mass
    if (showCenter) {
      const mx = cx + current.center.x * scale;
      const my = cy - current.center.y * scale;
      // line from origin to COM
      ctx.strokeStyle = COLORS.amber;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(mx, my); ctx.stroke();
      // COM dot
      ctx.fillStyle = COLORS.amberSoft;
      ctx.shadowColor = COLORS.amber;
      ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(mx, my, 6, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
      // crosshair on origin
      ctx.fillStyle = "rgba(150,170,210,0.6)";
      ctx.beginPath(); ctx.arc(cx, cy, 2.5, 0, TAU); ctx.fill();
    }

    label(ctx, `winding at ${windFreq.toFixed(2)} Hz`, r.x + 4, r.y + 10,
      COLORS.muted, "10px 'IBM Plex Mono', monospace", "left");
    label(ctx, "centre of mass", r.x + r.w - 4, r.y + 10, COLORS.amber,
      "10px 'IBM Plex Mono', monospace", "right");
  };

  // ---- the raw signal strip ----
  const drawSignal = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const r = pad({ x: 0, y: 0, w, h }, 12);
    plotBackground(ctx, r);
    const mid = r.y + r.h / 2;
    ctx.strokeStyle = "rgba(150,170,210,0.15)";
    ctx.beginPath(); ctx.moveTo(r.x, mid); ctx.lineTo(r.x + r.w, mid); ctx.stroke();
    ctx.strokeStyle = COLORS.coral;
    ctx.lineWidth = 1.8;
    ctx.shadowColor = COLORS.coral; ctx.shadowBlur = 5;
    ctx.beginPath();
    const peak = f2 > 0 ? 2 : 1;
    for (let x = 0; x <= r.w; x++) {
      const idx = Math.floor((x / r.w) * (N - 1));
      const v = signal[idx] / (peak * 1.1);
      const py = mid - v * (r.h / 2) * 0.9;
      x === 0 ? ctx.moveTo(r.x + x, py) : ctx.lineTo(r.x + x, py);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
    label(ctx, "g(t)", r.x + 4, r.y + 9, COLORS.coral,
      "10px 'IBM Plex Mono', monospace", "left");
  };

  // ---- the winding-frequency sweep (almost-Fourier-transform) ----
  const drawSweep = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const r = pad({ x: 0, y: 0, w, h }, { t: 14, r: 12, b: 22, l: 12 });
    plotBackground(ctx, r);
    ctx.strokeStyle = "rgba(150,170,210,0.15)";
    ctx.beginPath(); ctx.moveTo(r.x, r.y + r.h); ctx.lineTo(r.x + r.w, r.y + r.h); ctx.stroke();

    const maxMag = Math.max(0.05, ...Array.from(sweep.mag));
    // filled curve
    ctx.beginPath();
    ctx.moveTo(r.x, r.y + r.h);
    for (let i = 0; i < sweep.mag.length; i++) {
      const x = r.x + (i / (sweep.mag.length - 1)) * r.w;
      const y = r.y + r.h - (sweep.mag[i] / maxMag) * (r.h - 8);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(r.x + r.w, r.y + r.h);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
    grad.addColorStop(0, "rgba(240,168,48,0.45)");
    grad.addColorStop(1, "rgba(240,168,48,0.02)");
    ctx.fillStyle = grad; ctx.fill();
    ctx.strokeStyle = COLORS.amber; ctx.lineWidth = 1.8;
    ctx.shadowColor = COLORS.amber; ctx.shadowBlur = 5;
    ctx.beginPath();
    for (let i = 0; i < sweep.mag.length; i++) {
      const x = r.x + (i / (sweep.mag.length - 1)) * r.w;
      const y = r.y + r.h - (sweep.mag[i] / maxMag) * (r.h - 8);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    // marker for the current winding frequency
    const fx = r.x + ((windFreq - sweep.freqs[0]) /
      (sweep.freqs[sweep.freqs.length - 1] - sweep.freqs[0])) * r.w;
    ctx.strokeStyle = COLORS.teal; ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(fx, r.y); ctx.lineTo(fx, r.y + r.h); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = COLORS.teal;
    ctx.beginPath(); ctx.arc(fx, r.y + 6, 3, 0, TAU); ctx.fill();

    // freq ticks
    for (let f = 2; f <= 12; f += 2) {
      const x = r.x + ((f - sweep.freqs[0]) / (12 - sweep.freqs[0])) * r.w;
      label(ctx, `${f}`, x, r.y + r.h + 11, COLORS.muted,
        "9px 'IBM Plex Mono', monospace", "center");
    }
    label(ctx, "winding frequency (Hz) →", r.x + r.w - 4, r.y + r.h + 11,
      COLORS.muted, "9px 'IBM Plex Mono', monospace", "right");
  };

  return (
    <>
      <Section title="What IS a Fourier transform, really?">
        <p>
          You've used spectra for several lessons now — but here's the picture that
          makes the Fourier transform finally <em>click</em>. Forget formulas for a
          minute. We're going to take a signal and literally <strong>wind it around
          a circle</strong>, then watch one number: the <strong>centre of mass</strong>{" "}
          of the wound-up shape.
        </p>
        <p>
          Take your signal <M>{"g(t)"}</M> and, at each instant, plot it as a point
          whose distance from the origin is the signal's value and whose angle spins
          steadily at a <strong>winding frequency</strong> <M>{"f"}</M>. As time
          marches, the point traces a curl. Mathematically each sample becomes:
        </p>
        <Eq>{"g(t)\\cdot e^{-2\\pi i f t}"}</Eq>
        <p>
          Now here's the magic. <strong>When the winding frequency matches a
          frequency hiding in the signal</strong>, all the signal's peaks pile up on
          one side of the circle instead of spreading evenly — and the centre of mass
          lurches away from the origin. At any other winding speed, the peaks scatter
          around and the centre of mass stays near zero. That lurch <em>is</em> the
          Fourier transform detecting a frequency.
        </p>
      </Section>

      <Section title="Turn the crank">
        <p>
          Drive the <strong>winding frequency</strong> slider slowly. Watch the
          teal curl morph, and watch the amber centre-of-mass dot. The bottom plot
          records how far the centre of mass reaches at every winding frequency —
          build it up and you'll see spikes appear <em>exactly</em> at the signal's
          true frequencies.
        </p>
        <div className="sim sim-cols">
          <div className="sim-stack">
            <Screen draw={drawWind} height={300} label="the winding machine" animate={false} />
            <Screen draw={drawSignal} height={90} animate={false} label="raw signal" />
            <Screen draw={drawSweep} height={150} animate={false}
              label="centre-of-mass magnitude vs winding frequency" />
          </div>
          <Panel title="Controls">
            <Slider label="Winding frequency" value={windFreq} min={0.25} max={12} step={0.05}
              unit="Hz" color="var(--teal)" onChange={setWindFreq} />
            <Readout label="Centre-of-mass reach" value={current.magnitude.toFixed(3)}
              color={current.magnitude > 0.3 ? "var(--amber)" : "var(--muted)"} />
            <div style={{ height: 1, background: "var(--line-soft)" }} />
            <Slider label="Signal: frequency 1" value={f1} min={1} max={10} step={1}
              unit="Hz" color="var(--coral)" format={(v)=>v.toFixed(0)} onChange={setF1} />
            <Slider label="Signal: frequency 2" value={f2} min={0} max={10} step={1}
              unit="Hz" color="var(--coral)"
              format={(v)=> v===0 ? "off" : v.toFixed(0)} onChange={setF2} />
            <Toggle label="Show centre of mass" checked={showCenter} onChange={setShowCenter} />
          </Panel>
        </div>
        <TryThis>
          Set frequency 1 to <strong>3 Hz</strong> and slowly sweep the winding
          frequency up from 0.25. Almost nothing happens to the centre of mass…
          until you hit <strong>3 Hz</strong>, where it suddenly flings out — the
          curl has bunched up into a lopsided blob. Keep going and it relaxes again.
          That one spike in the bottom plot is the transform finding your 3 Hz tone.
        </TryThis>
      </Section>

      <Section title="Two frequencies, two spikes">
        <p>
          Turn on <strong>frequency 2</strong> and set it somewhere different. Now the
          signal is a sum of two cosines — and the sweep grows <em>two</em> spikes,
          one at each frequency. This is the property that makes Fourier analysis so
          powerful: <strong>it's linear.</strong> A mixture of frequencies produces a
          sum of separate spikes, so the transform cleanly pulls a jumble of tones
          apart into its ingredients. That's precisely what lets you read individual
          stations out of the crowded radio spectrum.
        </p>
        <Callout kind="key" title="From this picture to the real formula">
          The real Fourier transform is just this winding machine written compactly.
          The integral adds up every wound point; dividing by the duration gives the
          centre of mass:
          <Eq>{"\\hat{g}(f) = \\int g(t)\\,e^{-2\\pi i f t}\\,dt"}</Eq>
          The <M>{"e^{-2\\pi i f t}"}</M> is the winding (a phasor spinning at{" "}
          <M>{"f"}</M>, straight from the phasor lesson), and the integral is the
          "pile it all up and see how lopsided it is" step. Everything you just did
          by hand, that one line does for every frequency at once.
        </Callout>
      </Section>

      <Section title="Why the minus sign, and why complex?">
        <p>
          Two small mysteries, now demystified. The winding uses{" "}
          <M>{"e^{-2\\pi i f t}"}</M> with a <strong>minus</strong> sign simply
          because we wind <em>clockwise</em>; it's a convention that makes positive
          frequencies come out positive. And it's <strong>complex</strong> (has a
          real and imaginary part) because the centre of mass is a 2-D point — it has
          both a horizontal and vertical position. That 2-D position encodes not just{" "}
          <em>how much</em> of a frequency is present (the distance from origin =
          magnitude) but also <em>its phase</em> (the angle). Magnitude and phase,
          exactly the two numbers a spectrum carries.
        </p>
        <Callout kind="intuition">
          Hold this image whenever you look at a spectrum or a waterfall: every bin
          is a tiny winding machine, spun at that bin's frequency, reporting how
          lopsided your signal looks when wound at that speed. A tall spectral peak
          is just a winding frequency where your signal piled up hard on one side.
        </Callout>
      </Section>
    </>
  );
}
