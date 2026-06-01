import { useState } from "react";
import { Screen } from "../components/Screen";
import { Slider, Panel, Segmented, Readout } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M, Eq } from "../components/Math";
import { COLORS, pad } from "../lib/plot";
import { TAU } from "../lib/dsp";
import "../components/sim.css";

type AntType = "iso" | "dipole" | "array";

function patternFn(type: AntType, theta: number, N: number): number {
  if (type === "iso") return 1;
  if (type === "dipole") {
    const s = Math.sin(theta);
    if (Math.abs(s) < 1e-6) return 0;
    return Math.abs(Math.cos((Math.PI / 2) * Math.cos(theta)) / s);
  }
  // uniform broadside array, isotropic elements, half-wave spacing
  const psi = Math.PI * Math.cos(theta);
  const sh = Math.sin(psi / 2);
  if (Math.abs(sh) < 1e-6) return 1;
  return Math.abs(Math.sin((N * psi) / 2) / (N * sh));
}

export default function RadiationPatterns() {
  const [type, setType] = useState<AntType>("dipole");
  const [n, setN] = useState(4);

  // numeric directivity: D = max(g^2) / <g^2> over sphere (θ-symmetric)
  let integral = 0;
  let maxG2 = 0;
  const STEPS = 720;
  for (let i = 0; i < STEPS; i++) {
    const th = (i / STEPS) * Math.PI;
    const g2 = patternFn(type, th, n) ** 2;
    integral += g2 * Math.sin(th) * (Math.PI / STEPS);
    if (g2 > maxG2) maxG2 = g2;
  }
  const avg = integral / 2; // ∫ sinθ dθ over 0..π = 2
  const D = maxG2 / avg;
  const dBi = 10 * Math.log10(D);

  // half-power beamwidth around the broadside lobe (θ=90°)
  const hpbw = computeHPBW(type, n);

  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = "#0a0e16";
    ctx.fillRect(0, 0, w, h);
    const r = pad({ x: 0, y: 0, w, h }, 16);
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const R = Math.min(r.w, r.h) / 2 - 22;

    // rings
    ctx.strokeStyle = "rgba(150,170,210,0.12)";
    ctx.fillStyle = COLORS.muted;
    ctx.font = "9px 'IBM Plex Mono', monospace";
    ctx.textAlign = "left";
    [0.25, 0.5, 0.75, 1].forEach((rr) => {
      ctx.beginPath(); ctx.arc(cx, cy, R * rr, 0, TAU); ctx.stroke();
    });
    // spokes
    for (let a = 0; a < 360; a += 30) {
      const rad = (a * Math.PI) / 180;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(rad) * R, cy + Math.sin(rad) * R);
      ctx.strokeStyle = "rgba(150,170,210,0.08)";
      ctx.stroke();
    }

    // antenna axis indicator (vertical)
    ctx.strokeStyle = "rgba(232,99,124,0.5)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx, cy - R - 8); ctx.lineTo(cx, cy + R + 8);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(232,99,124,0.8)";
    ctx.textAlign = "center";
    ctx.fillText("antenna axis", cx, cy - R - 12);

    // the pattern
    ctx.strokeStyle = COLORS.amber;
    ctx.fillStyle = "rgba(240,168,48,0.12)";
    ctx.lineWidth = 2.2;
    ctx.shadowColor = COLORS.amber; ctx.shadowBlur = 10;
    ctx.beginPath();
    for (let i = 0; i <= 360; i++) {
      const ang = (i * Math.PI) / 180; // plot angle, = θ from vertical
      const g = patternFn(type, ang, n);
      // θ=90° (broadside) -> point horizontally
      const x = cx + Math.sin(ang) * g * R;
      const y = cy - Math.cos(ang) * g * R;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
  };

  return (
    <>
      <Section title="Antennas don't shout equally in all directions">
        <p>
          A common myth is that an antenna radiates a tidy sphere of energy. Almost
          none do. The way an antenna concentrates its power into some directions
          and starves others is its <strong>radiation pattern</strong> — and
          reading these polar plots is a core SDR skill, because it tells you where
          to point things and where signals will be strongest.
        </p>
        <p>
          The plot below is a slice through the pattern. Distance from the centre =
          relative strength in that direction. The dashed red line is the antenna's
          axis (imagine a vertical dipole rod). Switch antenna types and watch the
          shape transform.
        </p>
        <div className="sim sim-cols">
          <Screen draw={draw} height={320} label="radiation pattern (polar slice)" animate={false} />
          <Panel title="Antenna">
            <Segmented label="Type" value={type} onChange={setType}
              options={[
                { value: "iso", label: "Isotropic" },
                { value: "dipole", label: "Dipole" },
                { value: "array", label: "Array" },
              ]} />
            {type === "array" && (
              <Slider label="Elements  N" value={n} min={2} max={12} step={1}
                format={(v) => v.toFixed(0)} onChange={setN} />
            )}
            <div className="readout-row">
              <Readout label="Directivity" value={dBi.toFixed(1)} unit="dBi" />
              <Readout label="Beamwidth"
                value={hpbw >= 360 ? "—" : hpbw.toFixed(0)} unit="°" color="var(--teal)" />
            </div>
            <p className="hint">
              {type === "iso" && "The theoretical reference: equal in every direction. Impossible to build, but the yardstick for 'gain'."}
              {type === "dipole" && "The classic donut: strong broadside, two deep nulls along the rod's axis. Don't point the tip at your target."}
              {type === "array" && "Stacking elements in phase narrows the beam and raises gain — more elements, sharper focus."}
            </p>
          </Panel>
        </div>
      </Section>

      <Section title="Gain is just focus — measured against isotropic">
        <p>
          An antenna has no power source; it can't create energy. "Gain" simply
          means it <strong>concentrates</strong> the power it's given into a
          narrower cone, making it stronger there at the expense of elsewhere — like
          a lens focusing the same bulb into a brighter spot. We measure that focus
          against the imaginary isotropic radiator, in <strong>dBi</strong>:
        </p>
        <Eq>{"G\\,[\\text{dBi}] = 10\\log_{10}\\!\\frac{\\text{power density in best direction}}{\\text{isotropic average}}"}</Eq>
        <ul>
          <li><strong>Isotropic</strong> → 0 dBi by definition (the round blob).</li>
          <li><strong>Half-wave dipole</strong> → 2.15 dBi (the donut, slightly focused).</li>
          <li><strong>Arrays & dishes</strong> → 10–40+ dBi (tight, pencil beams).</li>
        </ul>
        <Callout kind="key" title="Narrow beam ⇄ high gain">
          Beamwidth and gain are two views of one thing. Crank the array's element
          count and watch the main lobe pinch while the directivity climbs. A
          satellite dish has enormous gain precisely because its beam is a needle —
          which is also why it must be aimed so carefully, and why side-lobes
          (the little bumps) matter: they leak power and let in interference.
        </Callout>
      </Section>

      <Section title="Why this matters when you're capturing signals">
        <p>
          Pattern shape is practical, hands-on knowledge for SDR:
        </p>
        <ul>
          <li>
            A vertical dipole hears <strong>horizon-level</strong> signals well and
            is nearly deaf to anything straight overhead — fine for terrestrial,
            poor for satellites.
          </li>
          <li>
            To chase a weak distant station, a high-gain directional antenna (Yagi,
            an array of dipoles) trades coverage for reach — point it and the signal
            can jump 10+ dB out of the noise.
          </li>
          <li>
            <strong>Reciprocity:</strong> an antenna receives with the <em>exact
            same</em> pattern it transmits. The plot tells you where you'll hear
            best, not just where you'd shout loudest.
          </li>
        </ul>
        <TryThis>
          Set Array and push N from 2 to 12. The beam narrows dramatically and the
          directivity readout climbs past 10 dBi — but notice the little side-lobes
          sprouting beside the main beam. That's the engineer's eternal fight:
          chasing gain without letting the side-lobes get out of hand.
        </TryThis>
      </Section>
    </>
  );
}

function computeHPBW(type: AntType, n: number): number {
  if (type === "iso") return 360;
  // scan outward from broadside (θ=90°) to first half-power point
  const peak = 90;
  for (let d = 0; d <= 90; d += 0.25) {
    const th = ((peak - d) * Math.PI) / 180;
    const g2 = patternFn(type, th, n) ** 2;
    if (g2 <= 0.5) return 2 * d;
  }
  return 180;
}
