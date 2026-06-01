import { useState } from "react";
import { Screen } from "../components/Screen";
import { Slider, Panel, Toggle, Readout } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M, Eq } from "../components/Math";
import { COLORS, pad } from "../lib/plot";
import { TAU } from "../lib/dsp";
import "../components/sim.css";

export default function EMWaves() {
  const [freq, setFreq] = useState(2);
  const [showB, setShowB] = useState(true);

  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    ctx.fillStyle = "#0a0e16";
    ctx.fillRect(0, 0, w, h);
    const r = pad({ x: 0, y: 0, w, h }, 24);
    const axisY = r.y + r.h * 0.55;
    const x0 = r.x + 10;
    const x1 = r.x + r.w - 10;
    const amp = r.h * 0.28;
    // skew vector for the "depth" (B) axis — up and to the right
    const sx = 0.36, sy = -0.5;

    // propagation axis
    ctx.strokeStyle = "rgba(150,170,210,0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x0, axisY); ctx.lineTo(x1, axisY); ctx.stroke();
    // arrowhead
    ctx.fillStyle = "rgba(150,170,210,0.5)";
    ctx.beginPath();
    ctx.moveTo(x1, axisY); ctx.lineTo(x1 - 9, axisY - 4); ctx.lineTo(x1 - 9, axisY + 4);
    ctx.closePath(); ctx.fill();

    const k = (TAU * freq) / (x1 - x0) * 2;
    const phase = t * 2.0;
    const field = (x: number) => Math.sin(k * (x - x0) - phase);

    // B field (teal), drawn first so E sits on top
    if (showB) {
      ctx.strokeStyle = COLORS.teal;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      for (let x = x0; x <= x1; x += 3) {
        const v = field(x) * amp * 0.8;
        const px = x + sx * v;
        const py = axisY + sy * v;
        x === x0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
      ctx.stroke();
      // a few B vectors
      ctx.globalAlpha = 0.5;
      for (let x = x0; x <= x1; x += (x1 - x0) / 14) {
        const v = field(x) * amp * 0.8;
        ctx.beginPath();
        ctx.moveTo(x, axisY);
        ctx.lineTo(x + sx * v, axisY + sy * v);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // E field (amber), vertical
    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 2.4;
    ctx.shadowColor = COLORS.amber; ctx.shadowBlur = 8;
    ctx.beginPath();
    for (let x = x0; x <= x1; x += 2) {
      const py = axisY - field(x) * amp;
      x === x0 ? ctx.moveTo(x, py) : ctx.lineTo(x, py);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
    // E vectors
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.5;
    for (let x = x0; x <= x1; x += (x1 - x0) / 14) {
      ctx.beginPath();
      ctx.moveTo(x, axisY);
      ctx.lineTo(x, axisY - field(x) * amp);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // labels
    ctx.font = "11px 'IBM Plex Mono', monospace";
    ctx.fillStyle = COLORS.amber; ctx.textAlign = "left";
    ctx.fillText("E (electric)", x0, r.y + 14);
    if (showB) { ctx.fillStyle = COLORS.teal; ctx.fillText("B (magnetic)", x0 + 110, r.y + 14); }
    ctx.fillStyle = COLORS.muted; ctx.textAlign = "right";
    ctx.fillText("→ direction of travel  (speed c)", x1, axisY + 18);
  };

  return (
    <>
      <Section title="What is a radio wave, really?">
        <p>
          We've spent the whole course treating signals as abstract wiggles. Now we
          ask the physical question: when an antenna "transmits," what actually
          leaves it and crosses the room — or the galaxy? The answer is a{" "}
          <strong>self-sustaining ripple in the electromagnetic field</strong>, and
          it follows from two facts Maxwell stitched together in the 1860s:
        </p>
        <ul>
          <li>A <strong>changing electric field</strong> creates a magnetic field.</li>
          <li>A <strong>changing magnetic field</strong> creates an electric field.</li>
        </ul>
        <p>
          Put them together and you get a loop that feeds itself: a wiggling E-field
          spawns a wiggling B-field, which spawns more E-field, leapfrogging through
          empty space forever. Neither needs a medium — that's why light and radio
          cross the vacuum that sound cannot.
        </p>
        <div className="sim sim-cols">
          <Screen draw={draw} height={280} label="a propagating electromagnetic wave" live />
          <Panel title="Field">
            <Slider label="Frequency" value={freq} min={1} max={5} step={0.1}
              unit="rel" onChange={setFreq} />
            <Toggle label="Show magnetic field (B)" checked={showB} onChange={setShowB} />
            <p className="hint">
              E and B are perpendicular to each other <em>and</em> to the direction
              of travel — a "transverse" wave. They peak together, in lockstep.
            </p>
          </Panel>
        </div>
      </Section>

      <Section title="It all starts with an accelerating charge">
        <p>
          Here's the first-principles seed. A charge sitting still has a static
          field. A charge moving steadily still has a tidy field. But{" "}
          <strong>accelerate</strong> a charge — shake it back and forth — and its
          field can't update everywhere instantly. A "kink" forms in the field
          lines and races outward at the speed of light. That detached, travelling
          kink <em>is</em> the radio wave.
        </p>
        <p>
          So an antenna is nothing more exotic than a wire we deliberately push
          charges up and down in. The AC current sloshing in the wire is
          accelerating charge, and it flings off electromagnetic waves at the
          frequency you shake it. Reception is the same story backwards: an arriving
          wave's E-field pushes the electrons in your antenna, creating the tiny
          current the receiver amplifies.
        </p>
        <Callout kind="key" title="The speed limit is c">
          Every electromagnetic wave — radio, microwave, light, X-ray — travels
          through vacuum at exactly <M>{"c \\approx 3\\times10^8"}</M> m/s. They
          differ <em>only</em> in frequency. Your Wi-Fi and a gamma ray are the same
          phenomenon at different wiggle rates.
        </Callout>
      </Section>

      <Section title="Frequency and wavelength: locked together by c">
        <p>
          Because the speed is fixed, a wave's frequency and its{" "}
          <strong>wavelength</strong> (the physical distance between crests) are
          rigidly tied:
        </p>
        <Eq>{"c = f \\,\\lambda \\qquad\\Longrightarrow\\qquad \\lambda = \\frac{c}{f}"}</Eq>
        <p>
          High frequency means short wavelength, and vice versa. FM radio at 100 MHz
          has a 3-metre wavelength; Wi-Fi at 2.4 GHz is 12.5 cm; visible light is
          under a millionth of a metre. This single relationship decides how big an
          antenna must be, how waves bend around obstacles, and how far they reach —
          the subject of the rest of this chapter.
        </p>
        <Callout kind="intuition" title="Why low frequencies travel far">
          Long waves (low frequency) diffract around hills and buildings and hug the
          curve of the Earth, so AM stations reach for hundreds of kilometres. Short
          waves (high frequency) act more like light — line-of-sight, easily
          blocked — which is why 5 GHz Wi-Fi dies through two walls but carries more
          data. Size versus reach is the eternal RF compromise.
        </Callout>
        <TryThis>
          Watch a single crest in the animation and follow it to the right — that's
          the wave moving at c. Raise the frequency and the crests bunch closer
          together (shorter λ) while still racing at the same speed. You're watching{" "}
          <M>{"c = f\\lambda"}</M> hold itself in balance.
        </TryThis>
      </Section>
    </>
  );
}
