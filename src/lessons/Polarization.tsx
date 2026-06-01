import { useRef, useState } from "react";
import { Screen } from "../components/Screen";
import { Slider, Panel, Segmented, Readout } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M, Eq } from "../components/Math";
import { COLORS, pad } from "../lib/plot";
import { TAU, toDb } from "../lib/dsp";
import "../components/sim.css";

type Mode = "linear" | "circular";

export default function Polarization() {
  const [mode, setMode] = useState<Mode>("linear");
  const [txAngle, setTxAngle] = useState(0); // degrees
  const [rxAngle, setRxAngle] = useState(0); // degrees
  const recvTrail = useRef<number[]>([]);

  const delta = ((txAngle - rxAngle) * Math.PI) / 180;
  const powerFactor = mode === "circular" ? 0.5 : Math.cos(delta) ** 2;
  const lossDb = toDb(Math.sqrt(powerFactor)); // 10log10(power) = 20log10(amp)

  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    ctx.fillStyle = "#0a0e16";
    ctx.fillRect(0, 0, w, h);
    const r = pad({ x: 0, y: 0, w, h }, 16);

    const planeR = Math.min(r.w * 0.42, r.h) / 2 - 14;
    const cx = r.x + planeR + 16;
    const cy = r.y + r.h / 2;

    // plane circle (looking down the direction of travel)
    ctx.strokeStyle = "rgba(150,170,210,0.18)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, planeR, 0, TAU); ctx.stroke();
    // axes
    ctx.beginPath();
    ctx.moveTo(cx - planeR, cy); ctx.lineTo(cx + planeR, cy);
    ctx.moveTo(cx, cy - planeR); ctx.lineTo(cx, cy + planeR);
    ctx.stroke();

    // RX antenna rod (teal) along rxAngle
    const ra = (-rxAngle * Math.PI) / 180;
    ctx.strokeStyle = COLORS.teal;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(ra) * planeR, cy - Math.sin(ra) * planeR);
    ctx.lineTo(cx + Math.cos(ra) * planeR, cy + Math.sin(ra) * planeR);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // E field vector
    const ta = (-txAngle * Math.PI) / 180;
    let ex: number, ey: number;
    if (mode === "linear") {
      const osc = Math.sin(t * 3);
      ex = Math.cos(ta) * osc;
      ey = Math.sin(ta) * osc;
    } else {
      // circular: rotating tip
      const a = t * 3;
      ex = Math.cos(a);
      ey = -Math.sin(a);
      // faint circle traced by tip
      ctx.strokeStyle = "rgba(240,168,48,0.25)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, planeR * 0.9, 0, TAU); ctx.stroke();
    }
    const tipX = cx + ex * planeR * 0.9;
    const tipY = cy + ey * planeR * 0.9;
    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 3;
    ctx.shadowColor = COLORS.amber; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(tipX, tipY); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.amberSoft;
    ctx.beginPath(); ctx.arc(tipX, tipY, 4, 0, TAU); ctx.fill();

    // projection of E onto RX axis (what gets received)
    const proj = ex * Math.cos(ra) + ey * Math.sin(ra);
    const pX = cx + Math.cos(ra) * proj * planeR * 0.9;
    const pY = cy + Math.sin(ra) * proj * planeR * 0.9;
    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = "rgba(122,220,214,0.6)";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.lineTo(pX, pY); ctx.stroke();
    ctx.setLineDash([]);

    // labels
    ctx.font = "10px 'IBM Plex Mono', monospace";
    ctx.fillStyle = COLORS.amber; ctx.textAlign = "center";
    ctx.fillText("E field", cx, cy - planeR - 6);
    ctx.fillStyle = COLORS.teal;
    ctx.fillText("RX antenna", cx, cy + planeR + 14);

    // received-signal strip on the right
    const sx = cx + planeR + 30;
    const sw = r.x + r.w - sx - 6;
    if (sw > 30) {
      const cy2 = cy;
      const ampH = planeR * 0.8;
      recvTrail.current.push(proj);
      const maxLen = 160;
      if (recvTrail.current.length > maxLen) recvTrail.current.shift();
      ctx.strokeStyle = "rgba(150,170,210,0.15)";
      ctx.beginPath(); ctx.moveTo(sx, cy2); ctx.lineTo(sx + sw, cy2); ctx.stroke();
      ctx.strokeStyle = COLORS.teal;
      ctx.lineWidth = 2;
      ctx.shadowColor = COLORS.teal; ctx.shadowBlur = 5;
      ctx.beginPath();
      const nn = recvTrail.current.length;
      for (let i = 0; i < nn; i++) {
        const v = recvTrail.current[nn - 1 - i];
        const x = sx + (i / maxLen) * sw;
        const y = cy2 - v * ampH;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = COLORS.muted; ctx.textAlign = "left"; ctx.font = "10px 'IBM Plex Mono', monospace";
      ctx.fillText("received", sx, cy2 - ampH - 6);
    }
  };

  return (
    <>
      <Section title="Which way does the E-field wiggle?">
        <p>
          Back in the EM-wave lesson, the electric field oscillated up and down. But
          "up" was a choice — it could just as well wiggle side to side, or at any
          angle. The orientation of the E-field's oscillation is the wave's{" "}
          <strong>polarization</strong>, and it's set by the orientation of the
          antenna that launched it: a vertical antenna makes vertically-polarized
          waves, a horizontal one makes horizontal.
        </p>
        <p>
          Below you're looking <em>down the barrel</em> of the wave as it flies
          toward you. The amber arrow is the E-field; the teal rod is your receiving
          antenna. A receiving antenna only picks up the part of the E-field that
          lies <strong>along its own length</strong> — the teal projection.
        </p>
        <div className="sim sim-cols">
          <Screen draw={draw} height={300} label="head-on view · E-field vs antenna" live />
          <Panel title="Alignment">
            <Segmented label="Polarization" value={mode} onChange={setMode}
              options={[
                { value: "linear", label: "Linear" },
                { value: "circular", label: "Circular" },
              ]} />
            <Slider label="TX polarization" value={txAngle} min={0} max={180} step={1}
              unit="°" disabled={mode === "circular"} onChange={setTxAngle} />
            <Slider label="RX antenna angle" value={rxAngle} min={0} max={180} step={1}
              unit="°" color="var(--teal)" onChange={setRxAngle} />
            <div className="readout-row">
              <Readout label="Power received" value={`${(powerFactor * 100).toFixed(0)}%`}
                color={powerFactor > 0.5 ? "var(--teal)" : "var(--coral)"} />
              <Readout label="Mismatch loss"
                value={powerFactor < 0.001 ? "−∞" : lossDb.toFixed(1)} unit="dB" />
            </div>
          </Panel>
        </div>
      </Section>

      <Section title="The cosine-squared law (and the dreaded cross-pol null)">
        <p>
          For two linear antennas, the received <em>voltage</em> scales with the
          cosine of the angle between them, so the received <em>power</em> scales
          with the cosine <strong>squared</strong>:
        </p>
        <Eq>{"P_\\text{rx} = P_\\text{max}\\,\\cos^2(\\theta_\\text{tx} - \\theta_\\text{rx})"}</Eq>
        <ul>
          <li><strong>Aligned</strong> (Δ = 0°) → 100% of the power. Perfect.</li>
          <li><strong>45° off</strong> → half the power, a 3 dB hit.</li>
          <li>
            <strong>90° off (cross-polarized)</strong> → in theory{" "}
            <em>zero</em>. The E-field has no component along the antenna at all.
          </li>
        </ul>
        <Callout kind="warning" title="A real and common way to lose your signal">
          Set TX and RX 90° apart and watch the received trace flatline. This is why
          a handheld radio held sideways can suddenly drop out, why TV antennas must
          match the station's polarization, and a classic SDR beginner trap:
          hearing nothing simply because your whip is horizontal while the signal is
          vertically polarized. Rotate the antenna and it roars back.
        </Callout>
      </Section>

      <Section title="Circular polarization: the clever fix">
        <p>
          Switch to <strong>circular</strong> mode and the E-field <em>rotates</em>{" "}
          as it travels, sweeping through every angle. Now your linear antenna always
          catches <em>some</em> component, no matter how it's turned — the readout
          sticks at 50% (a constant 3 dB loss) instead of risking a total null.
        </p>
        <p>
          That robustness is why <strong>GPS and most satellites use circular
          polarization</strong>: a tumbling satellite or a signal bouncing off the
          ground would scramble a fixed linear polarization, but circular keeps the
          link alive regardless of orientation. The trade is that built-in 3 dB
          penalty when received on a linear antenna.
        </p>
        <Callout kind="intuition" title="How you make it spin">
          Feed two crossed dipoles 90° out of phase (remember I/Q?) and their E-fields
          add to a vector that rotates once per cycle — right-hand or left-hand
          circular depending on the sign of the phase. Polarization is yet another
          place the in-phase/quadrature idea quietly runs the show.
        </Callout>
        <TryThis>
          In linear mode, sweep the RX angle from 0° to 90° and watch the received
          wave shrink to nothing, then grow back as you continue to 180°. Switch to
          circular and do the same sweep — the amplitude barely budges. That
          steadiness, traded for 3 dB, is the whole reason circular polarization
          exists.
        </TryThis>
      </Section>
    </>
  );
}
