import { useRef, useState } from "react";
import { Screen } from "../components/Screen";
import { Slider, Panel, Toggle, Segmented } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M, Eq } from "../components/Math";
import { COLORS } from "../lib/plot";
import { TAU } from "../lib/dsp";
import "../components/sim.css";

export default function Phasors() {
  const [speed, setSpeed] = useState(0.5); // rotations per second
  const [showCos, setShowCos] = useState(true);
  const [twoPhasors, setTwoPhasors] = useState(false);
  const [amp2, setAmp2] = useState(0.5);
  const [ratio, setRatio] = useState<"2" | "3" | "0.5">("3");
  const trail = useRef<number[]>([]);

  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    ctx.fillStyle = "#0a0e16";
    ctx.fillRect(0, 0, w, h);

    const m = 14;
    const dialSize = Math.min(h - m * 2, w * 0.34);
    const cx = m + dialSize / 2;
    const cy = h / 2;
    const R = dialSize / 2 - 6;

    const plotX = m + dialSize + 24;
    const plotW = w - plotX - m;

    const ang = t * speed * TAU;

    // --- complex-plane dial ---
    ctx.save();
    ctx.strokeStyle = "rgba(150,170,210,0.25)";
    ctx.lineWidth = 1;
    // axes
    ctx.beginPath();
    ctx.moveTo(cx - R - 6, cy); ctx.lineTo(cx + R + 6, cy);
    ctx.moveTo(cx, cy - R - 6); ctx.lineTo(cx, cy + R + 6);
    ctx.stroke();
    // unit circle
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.strokeStyle = "rgba(150,170,210,0.2)";
    ctx.stroke();
    ctx.restore();

    // phasor 1 tip
    const p1x = cx + Math.cos(ang) * R;
    const p1y = cy - Math.sin(ang) * R;
    // phasor 2 (tip-to-tail from phasor 1)
    const r2 = parseFloat(ratio);
    const a2ang = ang * r2;
    const tip2x = p1x + Math.cos(a2ang) * R * amp2;
    const tip2y = p1y - Math.sin(a2ang) * R * amp2;

    const tipX = twoPhasors ? tip2x : p1x;
    const tipY = twoPhasors ? tip2y : p1y;

    // arrow 1
    drawArrow(ctx, cx, cy, p1x, p1y, COLORS.amber, 2.4);
    if (twoPhasors) {
      drawArrow(ctx, p1x, p1y, tip2x, tip2y, COLORS.teal, 2);
    }
    // projection guide to the plot edge
    ctx.save();
    ctx.setLineDash([2, 4]);
    ctx.strokeStyle = "rgba(240,168,48,0.4)";
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(plotX, tipY);
    ctx.stroke();
    if (showCos) {
      ctx.strokeStyle = "rgba(70,198,192,0.4)";
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX, cy + R + 18);
      ctx.stroke();
    }
    ctx.restore();

    // --- the unrolling sine on the right ---
    const yScale = R; // same scale as the dial
    // record the current imaginary value into a scrolling trail
    const imagNow = (cy - tipY) / yScale; // +1 at top
    trail.current.push(imagNow);
    const maxLen = 240;
    if (trail.current.length > maxLen) trail.current.shift();

    // baseline
    ctx.save();
    ctx.strokeStyle = "rgba(150,170,210,0.18)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plotX, cy);
    ctx.lineTo(plotX + plotW, cy);
    ctx.stroke();
    ctx.restore();

    // sin trace (imag projection) — drawn so the newest sample is at the left,
    // flowing to the right, connected to the phasor tip
    ctx.save();
    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 2.4;
    ctx.shadowColor = COLORS.amber;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    const n = trail.current.length;
    for (let i = 0; i < n; i++) {
      const v = trail.current[n - 1 - i];
      const x = plotX + (i / maxLen) * plotW;
      const y = cy - v * yScale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    // moving dot where the trace meets the dial
    ctx.fillStyle = COLORS.amberSoft;
    ctx.beginPath();
    ctx.arc(plotX, cy - imagNow * yScale, 4, 0, TAU);
    ctx.fill();

    // labels
    ctx.font = "11px 'IBM Plex Mono', monospace";
    ctx.fillStyle = COLORS.muted;
    ctx.textAlign = "center";
    ctx.fillText("Re", cx + R + 16, cy + 4);
    ctx.fillText("Im", cx + 12, cy - R - 14);
    ctx.fillStyle = COLORS.amber;
    ctx.textAlign = "left";
    ctx.fillText("sin(ωt)  =  Im{ e^{jωt} }", plotX, m + 8);
  };

  return (
    <>
      <Section title="A sine is the shadow of a spinning arrow">
        <p>
          This idea reshapes how you'll see every signal from now on. Take an
          arrow of length <M>{"A"}</M>, pin its tail to the origin, and spin it
          counter-clockwise at a steady rate. Now watch only its <em>height</em> —
          its shadow on the vertical axis. As the arrow turns, that shadow goes
          up, down, up, down… tracing a perfect sine wave.
        </p>
        <p>
          That spinning arrow is a <strong>phasor</strong>. Its length is the
          amplitude, its spin rate is the frequency, and its starting angle is the
          phase. The wave on your oscilloscope is just the phasor seen edge-on.
        </p>
        <div className="sim sim-stack">
          <Screen draw={draw} height={300} label="phasor → waveform" live />
          <Panel title="Rotation">
            <div className="sim-cols" style={{ alignItems: "start" }}>
              <div className="sim-controls">
                <Slider label="Spin rate  ω" value={speed} min={0.1} max={1.5} step={0.01}
                  unit="rot/s" onChange={setSpeed} />
                <Toggle label="Show cosine projection (Re)" checked={showCos} onChange={setShowCos} />
              </div>
              <div className="sim-controls">
                <Toggle label="Add a second phasor" checked={twoPhasors} onChange={setTwoPhasors} />
                <Slider label="2nd phasor length" value={amp2} min={0} max={1} step={0.01}
                  color="var(--teal)" disabled={!twoPhasors} onChange={setAmp2} />
                <Segmented label="2nd phasor speed ×" value={ratio} onChange={setRatio}
                  options={[
                    { value: "0.5", label: "½×" },
                    { value: "2", label: "2×" },
                    { value: "3", label: "3×" },
                  ]} />
              </div>
            </div>
          </Panel>
        </div>
      </Section>

      <Section title="Euler's formula: the bridge to complex numbers">
        <p>
          To do math with spinning arrows, we describe their tip with a single{" "}
          <strong>complex number</strong>. A point in the plane has a horizontal
          (real) part and a vertical (imaginary) part. Euler's formula packages a
          rotating unit arrow into one breathtakingly compact expression:
        </p>
        <Eq>{"e^{j\\omega t} = \\cos(\\omega t) + j\\,\\sin(\\omega t)"}</Eq>
        <p>
          Read it as a recipe for the arrow's tip at time <M>{"t"}</M>: go{" "}
          <M>{"\\cos(\\omega t)"}</M> to the right and <M>{"\\sin(\\omega t)"}</M>{" "}
          up. As <M>{"t"}</M> grows, the tip races around the unit circle. The{" "}
          <strong>real</strong> part is a cosine; the <strong>imaginary</strong>{" "}
          part is a sine. They're the same motion viewed along two axes.
        </p>
        <Callout kind="key" title="Why engineers write j, not i">
          In electrical engineering <M>{"i"}</M> already means current, so the
          imaginary unit is written <M>{"j"}</M>. Same thing: <M>{"j^2 = -1"}</M>.
        </Callout>
      </Section>

      <Section title="Why bother? Because rotation becomes multiplication">
        <p>
          Here's the payoff that makes all of RF math tractable. Shifting a wave's
          phase, delaying it, mixing it with another frequency — operations that
          are clumsy with sines and cosines — all become simple{" "}
          <strong>multiplication</strong> of complex exponentials:
        </p>
        <Eq>{"e^{j\\theta_1}\\cdot e^{j\\theta_2} = e^{j(\\theta_1+\\theta_2)}"}</Eq>
        <p>
          Multiplying two phasors just adds their angles — i.e. rotates one by the
          other. Hold this thought: in the SDR chapter, "tuning" a radio will turn
          out to be nothing more than multiplying by a spinning phasor to rotate a
          signal down to zero frequency.
        </p>
        <TryThis>
          Turn on <strong>Add a second phasor</strong> and set its speed to 3×.
          The tip now traces a wobblier, non-sinusoidal curve — yet it's still
          just two rotations added tip-to-tail. Stack up enough phasors at the
          right speeds and lengths and you can trace <em>any</em> waveform at all.
          That's the secret the next lesson unlocks.
        </TryThis>
      </Section>
    </>
  );
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x0: number, y0: number, x1: number, y1: number,
  color: string, width: number
) {
  const ang = Math.atan2(y1 - y0, x1 - x0);
  const head = 8;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.shadowColor = color;
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - head * Math.cos(ang - 0.4), y1 - head * Math.sin(ang - 0.4));
  ctx.lineTo(x1 - head * Math.cos(ang + 0.4), y1 - head * Math.sin(ang + 0.4));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
