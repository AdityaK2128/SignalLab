import { useState } from "react";
import { Screen } from "../components/Screen";
import { Slider, Panel, Readout, Segmented } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M, Eq } from "../components/Math";
import { COLORS, drawGrid, drawTrace, pad, plotBackground, label } from "../lib/plot";
import { TAU, magnitudeSpectrum, toDb } from "../lib/dsp";
import "../components/sim.css";

export default function FMPM() {
  const [fm, setFm] = useState(1); // message cycles across window
  const [beta, setBeta] = useState(3); // modulation index
  const [mode, setMode] = useState<"fm" | "pm">("fm");
  const fc = 12;

  // Carson bandwidth in units of fm-multiples: 2(β+1)·fm
  const carson = 2 * (beta + 1) * fm;

  const drawTime = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    const r = pad({ x: 0, y: 0, w, h }, 16);
    plotBackground(ctx, r);
    drawGrid(ctx, r, 8, 6, true);
    const scroll = t * 0.2;
    const msg = (xn: number) => Math.sin((xn + scroll) * TAU * fm);

    // the message (faint, for reference)
    drawTrace(ctx, r, (xn) => 0.9 * msg(xn), COLORS.coral,
      { glow: false, lineWidth: 1.4, alpha: 0.55 });

    // FM: phase = ωc t + β·∫msg ; for sin message the integral is -cos
    // PM: phase = ωc t + β·msg
    drawTrace(ctx, r, (xn) => {
      const carrierPhase = (xn + scroll) * TAU * fc;
      const extra = mode === "fm"
        ? -beta * Math.cos((xn + scroll) * TAU * fm)
        : beta * msg(xn);
      return 0.85 * Math.sin(carrierPhase + extra);
    }, COLORS.amber, { lineWidth: 1.8 });
  };

  const drawSpec = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const r = pad({ x: 0, y: 0, w, h }, { t: 14, r: 14, b: 24, l: 14 });
    plotBackground(ctx, r);

    // synthesize an FM/PM tone and FFT it
    const SR = 8000, Ns = 2048, FC = 2000, FMHZ = 120;
    const buf = new Float32Array(Ns);
    for (let i = 0; i < Ns; i++) {
      const tt = i / SR;
      const extra = mode === "fm"
        ? beta * Math.sin(TAU * FMHZ * tt)
        : beta * Math.sin(TAU * FMHZ * tt);
      buf[i] = Math.cos(TAU * FC * tt + extra);
    }
    const spec = magnitudeSpectrum(buf, true);
    const binHz = SR / 2048;
    // show a window around the carrier
    const loHz = FC - (beta + 4) * FMHZ;
    const hiHz = FC + (beta + 4) * FMHZ;
    const loBin = Math.max(1, Math.floor(loHz / binHz));
    const hiBin = Math.min(spec.length - 1, Math.ceil(hiHz / binHz));

    ctx.strokeStyle = "rgba(150,170,210,0.18)";
    ctx.beginPath(); ctx.moveTo(r.x, r.y + r.h); ctx.lineTo(r.x + r.w, r.y + r.h); ctx.stroke();

    for (let i = loBin; i <= hiBin; i++) {
      const xn = (i - loBin) / (hiBin - loBin);
      const db = toDb(spec[i]);
      const norm = Math.max(0, (db + 70) / 70);
      const x = r.x + xn * r.w;
      const y = r.y + r.h - norm * (r.h - 6);
      ctx.strokeStyle = "rgba(240,168,48,0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, r.y + r.h); ctx.lineTo(x, y); ctx.stroke();
    }
    // carrier marker
    const cxn = (FC / binHz - loBin) / (hiBin - loBin);
    label(ctx, "fc", r.x + cxn * r.w, r.y + r.h + 12, COLORS.teal,
      "10px 'IBM Plex Mono', monospace", "center");
    label(ctx, `β = ${beta.toFixed(1)} → ${Math.round(beta + 1)} significant sideband pairs`,
      r.x + r.w / 2, r.y + 12, COLORS.muted, "10px 'IBM Plex Mono', monospace", "center");
  };

  return (
    <>
      <Section title="Encoding in the wiggle rate, not the height">
        <p>
          AM left the carrier's frequency fixed and varied its height. <strong>Angle
          modulation</strong> does the opposite: hold the amplitude rock-steady and
          vary the <em>angle</em> of the wave — how fast it oscillates, or where its
          phase sits. Two flavours:
        </p>
        <ul>
          <li>
            <strong>FM (frequency modulation):</strong> the instantaneous frequency
            rises and falls with the message. Louder message → bigger frequency
            swing.
          </li>
          <li>
            <strong>PM (phase modulation):</strong> the phase is nudged directly by
            the message. They're close cousins — PM of a message equals FM of its
            derivative.
          </li>
        </ul>
        <Eq>{"s_\\text{FM}(t) = A\\cos\\!\\Big(2\\pi f_c t + \\beta \\sin(2\\pi f_m t)\\Big)"}</Eq>
      </Section>

      <Section title="Watch the wave breathe">
        <p>
          In the trace below the carrier stays the same height but visibly
          <strong> compresses</strong> where the message is high and{" "}
          <strong>stretches</strong> where it's low. That breathing is the
          information. Because the amplitude never changes, FM shrugs off the
          amplitude noise (static, lightning, fading) that plagues AM — which is
          exactly why FM radio sounds so much cleaner.
        </p>
        <div className="sim sim-cols">
          <div className="sim-stack">
            <Screen draw={drawTime} height={220} label="time domain · the carrier breathes" />
            <Screen draw={drawSpec} height={160} label="spectrum · Bessel sidebands" animate={false} />
          </div>
          <Panel title="Angle modulator">
            <Segmented label="Mode" value={mode} onChange={setMode}
              options={[{ value: "fm", label: "FM" }, { value: "pm", label: "PM" }]} />
            <Slider label="Message freq  fm" value={fm} min={0.5} max={3} step={0.1}
              unit="cyc" color="var(--coral)" onChange={setFm} />
            <Slider label="Mod. index  β" value={beta} min={0} max={8} step={0.1}
              onChange={setBeta} />
            <div className="readout-row">
              <Readout label="β = Δf / fm" value={beta.toFixed(1)} />
              <Readout label="Carson BW" value={carson.toFixed(1)} unit="fm" color="var(--teal)" />
            </div>
          </Panel>
        </div>
      </Section>

      <Section title="The price of FM: bandwidth that grows with β">
        <p>
          FM's robustness isn't free — it's paid for in spectrum. Unlike AM's tidy
          two sidebands, FM sprays out <em>many</em> sidebands spaced{" "}
          <M>{"f_m"}</M> apart, with heights given by Bessel functions. The{" "}
          <strong>modulation index</strong> <M>{"\\beta = \\Delta f / f_m"}</M>{" "}
          sets how many matter. <strong>Carson's rule</strong> estimates the
          practical bandwidth:
        </p>
        <Eq>{"B \\approx 2\\,(\\beta + 1)\\,f_m = 2\\,(\\Delta f + f_m)"}</Eq>
        <p>
          Crank <M>{"\\beta"}</M> up and watch the spectrum fan out into more and
          more sidebands. A broadcast FM station uses Δf = 75 kHz for ~15 kHz audio
          — roughly 180 kHz wide, vastly more than an AM station, traded for that
          superior noise immunity. Narrowband FM (the kind in walkie-talkies and
          ham radios) uses a small Δf to stay frugal.
        </p>
        <Callout kind="intuition" title="A counterintuitive gift">
          At certain values of <M>{"\\beta"}</M> (2.40, 5.52, …) the{" "}
          <em>carrier itself vanishes</em> — all the power has moved into the
          sidebands. Engineers actually use these "Bessel nulls" to calibrate the
          deviation of an FM transmitter: tune β until the carrier spike disappears
          and you know Δf exactly.
        </Callout>
        <TryThis>
          Set β = 0: pure carrier, single spike. Raise it slowly and count the
          sideband pairs appearing — roughly <M>{"\\beta + 1"}</M> of them carry
          real power, just as Carson's rule predicts. Around β ≈ 2.4 watch the
          centre carrier briefly drop into the noise.
        </TryThis>
      </Section>
    </>
  );
}
