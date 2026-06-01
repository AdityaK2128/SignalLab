import { useState } from "react";
import { Screen } from "../components/Screen";
import { Slider, Panel, Toggle, Segmented } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M, Eq } from "../components/Math";
import { COLORS, drawGrid, drawTrace, pad, plotBackground, label } from "../lib/plot";
import { TAU, Waveform, fourierSeries, harmonicTerms, idealWave } from "../lib/dsp";
import "../components/sim.css";

type Target = Exclude<Waveform, "sine">;

export default function FrequencyDomain() {
  const [kind, setKind] = useState<Target>("square");
  const [n, setN] = useState(4);
  const [showHarm, setShowHarm] = useState(true);

  const terms = harmonicTerms(kind, 20);

  const drawTime = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const r = pad({ x: 0, y: 0, w, h }, 16);
    plotBackground(ctx, r);
    drawGrid(ctx, r, 8, 6, true);

    // ideal target (faint dashed)
    ctx.save();
    ctx.setLineDash([4, 5]);
    drawTrace(ctx, r, (xn) => idealWave(kind, xn * TAU * 2), "rgba(150,170,210,0.35)", {
      glow: false, lineWidth: 1.4,
    });
    ctx.restore();

    // each contributing harmonic, faint
    if (showHarm) {
      for (let i = 0; i < n; i++) {
        const term = terms[i];
        drawTrace(ctx, r, (xn) => term.amp * Math.sin(term.freq * xn * TAU * 2),
          COLORS.teal, { glow: false, lineWidth: 1, alpha: 0.4 });
      }
    }

    // the partial-sum reconstruction (bold)
    drawTrace(ctx, r, (xn) => fourierSeries(kind, xn * TAU * 2, n), COLORS.amber, {
      lineWidth: 2.8,
    });
  };

  const drawSpectrum = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const r = pad({ x: 0, y: 0, w, h }, { t: 16, r: 16, b: 28, l: 16 });
    plotBackground(ctx, r);

    const maxFreq = 22;
    const maxAmp = Math.max(...terms.map((t) => Math.abs(t.amp)));
    // baseline
    ctx.strokeStyle = "rgba(150,170,210,0.18)";
    ctx.beginPath();
    ctx.moveTo(r.x, r.y + r.h);
    ctx.lineTo(r.x + r.w, r.y + r.h);
    ctx.stroke();

    terms.forEach((term, i) => {
      const active = i < n;
      const x = r.x + (term.freq / maxFreq) * r.w;
      const bh = (Math.abs(term.amp) / maxAmp) * (r.h - 6);
      const color = active ? COLORS.amber : "rgba(120,140,180,0.25)";
      ctx.save();
      if (active) { ctx.shadowColor = COLORS.amber; ctx.shadowBlur = 8; }
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, r.y + r.h);
      ctx.lineTo(x, r.y + r.h - bh);
      ctx.stroke();
      // tip dot
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, r.y + r.h - bh, 3, 0, TAU);
      ctx.fill();
      ctx.restore();
      if (active && i < 8) {
        label(ctx, `${term.freq}f`, x, r.y + r.h + 12, COLORS.muted,
          "10px 'IBM Plex Mono', monospace", "center");
      }
    });
    label(ctx, "frequency →", r.x + r.w, r.y + r.h + 12, COLORS.muted,
      "10px 'IBM Plex Mono', monospace", "right");
  };

  const recipe = {
    square: "odd harmonics (1f, 3f, 5f…), amplitude ∝ 1/n",
    sawtooth: "every harmonic (1f, 2f, 3f…), amplitude ∝ 1/n",
    triangle: "odd harmonics, amplitude ∝ 1/n², much faster falloff",
  }[kind];

  return (
    <>
      <Section title="Every signal is a recipe of sine waves">
        <p>
          This is the deepest, most useful idea in the whole field — and it's worth
          slowing down for. Joseph Fourier's claim, in 1807, was outrageous:{" "}
          <strong>any</strong> repeating waveform, no matter how jagged, can be
          built by adding together plain sine waves of the right frequencies and
          amplitudes. A square wave's sharp corners? Just sines. A sawtooth's
          ramp? Sines. Your voice? Sines.
        </p>
        <p>
          So a signal has two equally-valid descriptions. The{" "}
          <strong>time domain</strong> tells you its value at each instant (what an
          oscilloscope shows). The <strong>frequency domain</strong> tells you{" "}
          <em>which sine waves</em> it's made of and how much of each (what a
          spectrum analyzer shows). Same signal, two points of view.
        </p>
      </Section>

      <Section title="Build a waveform, one harmonic at a time">
        <p>
          Below, we add up harmonics — sine waves at integer multiples of a
          fundamental frequency <M>{"f"}</M>. Start with just one and watch the
          shape sharpen as you add more. The bars on the right are the recipe: the
          amount of each harmonic.
        </p>
        <div className="sim sim-cols">
          <div className="sim-stack">
            <Screen draw={drawTime} height={230} label="time domain · reconstruction" animate={false} />
            <Screen draw={drawSpectrum} height={150} label="frequency domain · the recipe" animate={false} />
          </div>
          <Panel title="Fourier builder">
            <Segmented label="Target shape" value={kind} onChange={setKind}
              options={[
                { value: "square", label: "Square" },
                { value: "sawtooth", label: "Saw" },
                { value: "triangle", label: "Tri" },
              ]} />
            <Slider label="Harmonics" value={n} min={1} max={20} step={1}
              format={(v) => v.toFixed(0)} onChange={setN} />
            <Toggle label="Show each harmonic" checked={showHarm} onChange={setShowHarm} />
            <div className="chip" style={{ display: "block", lineHeight: 1.5 }}>
              recipe: {recipe}
            </div>
          </Panel>
        </div>
        <div className="legend">
          <span><i style={{ background: "rgba(150,170,210,0.6)" }} /> ideal target</span>
          <span><i style={{ background: COLORS.teal }} /> individual harmonics</span>
          <span><i style={{ background: COLORS.amber }} /> sum so far</span>
        </div>
      </Section>

      <Section title="Reading the recipe">
        <p>
          Notice the pattern in the bars. A square wave needs only{" "}
          <strong>odd</strong> harmonics, each weaker than the last by{" "}
          <M>{"1/n"}</M>. A triangle uses odd harmonics too, but they fall off as{" "}
          <M>{"1/n^2"}</M> — far faster — which is why a triangle is so much
          smoother than a square. The math, written out, is just a sum of sines:
        </p>
        <Eq>{"\\text{square}(t) = \\frac{4}{\\pi}\\sum_{k=1,3,5,\\dots}^{} \\frac{1}{k}\\sin(k\\,\\omega t)"}</Eq>
        <Callout kind="intuition">
          Sharp features need high frequencies. The instant jump at a square
          wave's edge can only be built from very fast-wiggling, high-frequency
          sines. This is a law of nature with teeth: a signal that changes
          abruptly in time <em>must</em> occupy a wide band of frequencies. You
          cannot have a sharp pulse in a narrow channel — a tradeoff that governs
          how much data fits in a given slice of spectrum.
        </Callout>
      </Section>

      <Section title="From Fourier series to the Fourier transform">
        <p>
          What you just did by hand — finding the recipe of harmonics — is exactly
          what the <strong>Fourier transform</strong> does automatically, for{" "}
          <em>any</em> signal, not just repeating ones. Its fast cousin, the{" "}
          <strong>FFT</strong>, is the single most-run algorithm in all of signal
          processing. It's the engine behind the spectrum display in every SDR
          program. In the next lesson we point a real FFT at signals you design —
          and at your own microphone.
        </p>
        <TryThis>
          Crank harmonics up to 20 on the square wave and look closely at the
          corners — you'll see persistent little overshoots that never quite go
          away. That's the <strong>Gibbs phenomenon</strong>, the unavoidable
          ringing you get when you approximate a sharp edge with a finite number
          of smooth sines. Real filters do this too.
        </TryThis>
      </Section>
    </>
  );
}
