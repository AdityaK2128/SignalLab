import { useMemo, useState } from "react";
import { Screen } from "../components/Screen";
import { Slider, Panel, Toggle, Readout } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M, Eq } from "../components/Math";
import { COLORS, pad, label } from "../lib/plot";
import { TAU } from "../lib/dsp";
import {
  arrayFactor, steeringPhase, hasGratingLobe, directivityFromCut, toDbi,
} from "../lib/antenna";
import "../components/sim.css";
import "./antenna.css";

export default function Beamforming() {
  const [N, setN] = useState(6);
  const [dLambda, setDLambda] = useState(0.5);
  const [steerDeg, setSteerDeg] = useState(90); // 90 = broadside
  const [showField, setShowField] = useState(true);

  const steer = (steerDeg * Math.PI) / 180;
  const alpha = steeringPhase(dLambda, steer);
  const grating = hasGratingLobe(dLambda, steer);

  const field = useMemo(
    () => (a: number) => arrayFactor(a, N, dLambda, alpha),
    [N, dLambda, alpha]
  );
  const dBi = useMemo(() => toDbi(directivityFromCut(field)), [field]);
  // phase per element in degrees, for the readout
  const phaseStepDeg = ((alpha % TAU) * 180) / Math.PI;

  /* ---- the physical 2-D interference field: N point sources on the x-axis,
     each delayed by the steering phase, emitting circular waves that sum.
     The constructive ridge points at the steer angle. This is the "aha". ---- */
  const drawField = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    ctx.fillStyle = "#070b12";
    ctx.fillRect(0, 0, w, h);
    if (!showField) {
      drawArrayOnly(ctx, w, h, N, dLambda, steer);
      return;
    }
    // resolution: compute on a downsampled grid for speed, then the image scales
    const cell = 3;
    const gw = Math.ceil(w / cell);
    const gh = Math.ceil(h / cell);
    const img = ctx.createImageData(gw, gh);
    const data = img.data;

    // place sources along the bottom-centre, spacing in pixels
    const pxPerLambda = 46;
    const spacingPx = dLambda * pxPerLambda;
    const cx = w / 2;
    const sy = h - 26; // source row near the bottom
    const sources: { x: number; ph: number }[] = [];
    for (let i = 0; i < N; i++) {
      const x = cx + (i - (N - 1) / 2) * spacingPx;
      sources.push({ x, ph: i * alpha }); // progressive phase
    }
    const k = TAU / pxPerLambda; // wavenumber (px)
    const time = t * 3.2;

    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        const px = gx * cell;
        const py = gy * cell;
        let re = 0, im = 0;
        for (const s of sources) {
          const dx = px - s.x;
          const dy = py - sy;
          const dist = Math.sqrt(dx * dx + dy * dy) + 1;
          const phase = k * dist - time - s.ph;
          const amp = 1 / Math.sqrt(dist) * 6; // cylindrical spreading
          re += Math.cos(phase) * amp;
          im += Math.sin(phase) * amp;
        }
        const mag = Math.hypot(re, im) / N;
        // colour: amber where field is strong (the beam), dark elsewhere
        const v = Math.min(1, mag * 0.5);
        const o = (gy * gw + gx) * 4;
        data[o] = 18 + v * 230;
        data[o + 1] = 22 + v * 150;
        data[o + 2] = 34 + v * 30;
        data[o + 3] = 255;
      }
    }
    // blit (scaled up)
    const tmp = document.createElement("canvas");
    tmp.width = gw; tmp.height = gh;
    tmp.getContext("2d")!.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(tmp, 0, 0, w, h);

    // draw the source elements
    for (let i = 0; i < N; i++) {
      const x = cx + (i - (N - 1) / 2) * spacingPx;
      ctx.fillStyle = COLORS.tealSoft;
      ctx.shadowColor = COLORS.teal; ctx.shadowBlur = 6;
      ctx.beginPath(); ctx.arc(x, sy, 3.5, 0, TAU); ctx.fill();
    }
    ctx.shadowBlur = 0;

    // the steer-direction arrow — same convention as the polar plot:
    // θ measured from the +x (array) axis, drawn into the upper half-plane.
    const len = Math.min(w, h) * 0.42;
    const bx = cx - Math.cos(steer) * len;
    const by = sy - Math.sin(steer) * len;
    ctx.strokeStyle = "rgba(122,220,214,0.8)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.moveTo(cx, sy); ctx.lineTo(bx, by); ctx.stroke();
    ctx.setLineDash([]);

    label(ctx, "wavefronts combine into a steered beam", 10, 16, "rgba(236,235,228,0.7)",
      "10px 'IBM Plex Mono', monospace", "left");
    label(ctx, `steer ${steerDeg}°`, w - 10, 16, COLORS.teal,
      "10px 'IBM Plex Mono', monospace", "right");
  };

  /* ---- the resulting polar pattern (always shown) ---- */
  const drawPolar = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = "#0a0e16";
    ctx.fillRect(0, 0, w, h);
    const r = pad({ x: 0, y: 0, w, h }, 16);
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h * 0.62;
    const R = Math.min(r.w, r.h * 1.1) / 2 - 14;

    // half-plane rings (the array radiates into the upper half here)
    ctx.strokeStyle = "rgba(150,170,210,0.12)";
    for (const frac of [0.33, 0.66, 1]) {
      ctx.beginPath(); ctx.arc(cx, cy, R * frac, Math.PI, TAU); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.stroke();
    // angle ticks
    ctx.fillStyle = COLORS.muted; ctx.font = "8px 'IBM Plex Mono', monospace";
    ctx.textAlign = "center";
    for (const deg of [0, 30, 60, 90, 120, 150, 180]) {
      const a = (deg * Math.PI) / 180;
      const x = cx - Math.cos(a) * (R + 8);
      const y = cy - Math.sin(a) * (R + 8);
      ctx.fillText(`${deg}°`, x, y);
    }

    // pattern (θ from array axis, 0..π → upper half plane)
    const radFor = (f: number) => {
      const db = 20 * Math.log10(Math.max(f, 1e-4));
      return Math.max(0, (db + 30) / 30) * R;
    };
    ctx.beginPath();
    const STEPS = 360;
    for (let i = 0; i <= STEPS; i++) {
      const th = (i / STEPS) * Math.PI; // 0..π
      const rr = radFor(arrayFactor(th, N, dLambda, alpha));
      // map θ (from +x axis) into the upper half: x = cx - cos θ, y = cy - sin θ
      const x = cx - Math.cos(th) * rr;
      const y = cy - Math.sin(th) * rr;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.fillStyle = grating ? "rgba(232,99,124,0.13)" : "rgba(240,168,48,0.13)";
    ctx.strokeStyle = grating ? COLORS.coral : COLORS.amber;
    ctx.lineWidth = 2.2;
    ctx.shadowColor = grating ? COLORS.coral : COLORS.amber; ctx.shadowBlur = 9;
    ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;

    // mark the intended steer direction
    const sx = cx - Math.cos(steer) * R;
    const syy = cy - Math.sin(steer) * R;
    ctx.strokeStyle = "rgba(122,220,214,0.7)";
    ctx.setLineDash([3, 3]); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(sx, syy); ctx.stroke();
    ctx.setLineDash([]);

    label(ctx, "array pattern", r.x + 2, r.y + 8, COLORS.muted,
      "10px 'IBM Plex Mono', monospace", "left");
    if (grating)
      label(ctx, "⚠ GRATING LOBE", r.x + r.w - 4, r.y + 8, COLORS.coral,
        "10px 'IBM Plex Mono', monospace", "right");
  };

  return (
    <>
      <Section title="Beamforming: steering a beam with no moving parts">
        <p>
          A dish aims its beam by physically turning. A <strong>phased array</strong>{" "}
          does something far slicker: it keeps every element bolted in place and
          steers the beam <em>electronically</em>, by adjusting the <strong>phase</strong>{" "}
          fed to each element. Change the phases in microseconds and the beam leaps
          to a new direction. This is how 5G towers track your phone, how radar
          sweeps the sky without a spinning dish, and how Starlink terminals follow
          satellites across the sky from a flat panel.
        </p>
        <p>
          The mechanism is pure <strong>interference</strong> — the superposition
          you met early on. Each element emits the same wave; where their crests
          line up, the field reinforces into a strong beam; elsewhere they cancel.
          By delaying each element a little more than the last, you tilt the
          direction in which everything lines up.
        </p>
        <div className="sim sim-cols">
          <div className="sim-stack">
            <Screen draw={drawField} height={260}
              label="physical wave field · sources interfering" live={showField} />
            <Screen draw={drawPolar} height={230} animate={false}
              label="resulting beam pattern" />
          </div>
          <Panel title="Array controls">
            <Slider label="Elements  N" value={N} min={2} max={16} step={1}
              format={(v) => v.toFixed(0)} onChange={setN} />
            <Slider label="Spacing  d" value={dLambda} min={0.25} max={1.0} step={0.01}
              unit="λ" color="var(--teal)"
              format={(v) => `${v.toFixed(2)}λ`} onChange={setDLambda} />
            <Slider label="Steer angle  θ₀" value={steerDeg} min={20} max={160} step={1}
              unit="°" color="var(--coral)" onChange={setSteerDeg} />
            <div className="readout-row">
              <Readout label="Phase / element" value={`${phaseStepDeg.toFixed(0)}`} unit="°" />
              <Readout label="Array gain" value={dBi.toFixed(1)} unit="dBi" color="var(--teal)" />
            </div>
            <Toggle label="Show wave field" checked={showField} onChange={setShowField} />
            {grating && (
              <p className="hint" style={{ color: "var(--coral)" }}>
                ⚠ Spacing too large for this steer angle — a duplicate "grating
                lobe" beam has appeared. Reduce d below ~0.5λ.
              </p>
            )}
          </Panel>
        </div>
      </Section>

      <Section title="The steering rule">
        <p>
          To point the beam at angle <M>{"\\theta_0"}</M>, each element gets a phase
          shift that exactly compensates for the extra distance its wave travels to
          a far-off observer in that direction. For elements spaced{" "}
          <M>{"d"}</M> apart, the progressive phase between neighbours is:
        </p>
        <Eq>{"\\alpha = -\\,2\\pi \\frac{d}{\\lambda}\\,\\cos\\theta_0"}</Eq>
        <p>
          At broadside (<M>{"\\theta_0 = 90°"}</M>) the cosine is zero, so every
          element is in phase — the beam fires straight out. Tilt <M>{"\\theta_0"}</M>{" "}
          and the required phase ramps up. Drag the <strong>steer angle</strong>{" "}
          slider and watch both the physical beam in the field <em>and</em> the polar
          lobe swing together, while the elements never move.
        </p>
        <Callout kind="key" title="Why this is revolutionary">
          Mechanical steering is slow, heavy, and can only look one place at a time.
          A phased array steers in microseconds, can form <em>multiple</em> beams at
          once, can null out a jammer while tracking a target, and has no moving
          parts to wear out. The catch is cost and complexity: every element needs
          its own controllable phase shifter (and often its own tiny amplifier).
          Modern silicon made that cheap — which is why phased arrays went from
          billion-dollar warships to the flat panel on a rooftop.
        </Callout>
      </Section>

      <Section title="More elements, sharper beam — and the grating-lobe trap">
        <p>
          Two knobs shape the beam. <strong>More elements</strong> (a longer array)
          narrows the main lobe and raises gain — each doubling adds about 3 dB.{" "}
          <strong>Spacing</strong> is subtler. You'd think wider spacing (a bigger
          array) is always better, but past about <M>{"d = \\lambda/2"}</M> a nasty
          thing happens: a <strong>second full-strength beam</strong> — a{" "}
          <strong>grating lobe</strong> — appears in an unwanted direction, because
          the waves line up there <em>too</em>. The plot turns coral to warn you.
        </p>
        <Eq>{"\\text{grating lobe when }\\; \\frac{d}{\\lambda}\\,(1 + |\\cos\\theta_0|) \\ge 1"}</Eq>
        <p>
          This is why nearly every phased array uses <M>{"d \\approx \\lambda/2"}</M>:
          it's the sweet spot that packs maximum aperture into each element without
          spawning grating lobes, even when steered far off broadside. Set the
          spacing to 1.0λ and sweep the steer angle to watch the phantom beam crash
          in.
        </p>
        <TryThis>
          Start at N=2, d=0.5λ, broadside. The beam is broad and weak. Crank N to 16
          — it tightens into a sharp blade and the gain climbs past 12 dBi. Now drag
          the steer angle and notice the beam <em>widens</em> as it approaches
          endfire (0° or 180°): the array's effective aperture shrinks when you look
          along it. Finally push spacing to 0.9λ and steer toward 40° — a coral
          grating lobe appears. That single screen contains the three rules every
          array designer lives by.
        </TryThis>
      </Section>

      <Section title="Where you meet phased arrays">
        <ul>
          <li><strong>5G mmWave</strong> — dozens of tiny patch elements on a phone and tower form pencil beams that track each other; without beamforming, mmWave's path loss would make it useless.</li>
          <li><strong>Radar</strong> — AESA (active electronically-scanned array) radars on jets and ships sweep and track many targets at once, electronically.</li>
          <li><strong>Satellite internet</strong> — Starlink/OneWeb user terminals are flat phased arrays that electronically follow satellites racing overhead.</li>
          <li><strong>Wi-Fi 6/7</strong> — routers use (modest) beamforming to aim energy toward each client device instead of wasting it omnidirectionally.</li>
          <li><strong>Radio astronomy</strong> — arrays of dishes combine signals in software to synthesise one enormous virtual aperture (the same math, scaled to kilometres).</li>
        </ul>
        <Callout kind="intuition" title="It's all the winding/phasor idea again">
          Adding a phase to each element is exactly multiplying its signal by a
          phasor <M>{"e^{j\\alpha}"}</M> — the same complex rotation from the phasor
          and Fourier lessons. In fact, the array pattern <em>is</em> the spatial
          Fourier transform of the element excitations. Beamforming, the DFT, and
          mixing are the same mathematics wearing different hats.
        </Callout>
      </Section>
    </>
  );
}

/* fallback when the wave field is hidden: just draw the elements + steer line */
function drawArrayOnly(ctx: CanvasRenderingContext2D, w: number, h: number,
  N: number, dLambda: number, steer: number) {
  const cx = w / 2;
  const sy = h - 26;
  const spacingPx = dLambda * 46;
  ctx.strokeStyle = "rgba(150,170,210,0.2)";
  ctx.beginPath(); ctx.moveTo(20, sy); ctx.lineTo(w - 20, sy); ctx.stroke();
  for (let i = 0; i < N; i++) {
    const x = cx + (i - (N - 1) / 2) * spacingPx;
    ctx.fillStyle = COLORS.amber;
    ctx.shadowColor = COLORS.amber; ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.arc(x, sy, 4, 0, TAU); ctx.fill();
  }
  ctx.shadowBlur = 0;
  const len = Math.min(w, h) * 0.42;
  const bx = cx - Math.cos(steer) * len;
  const by = sy - Math.sin(steer) * len;
  ctx.strokeStyle = "rgba(122,220,214,0.8)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx, sy); ctx.lineTo(bx, by); ctx.stroke();
  label(ctx, "wave field hidden", 10, 16, COLORS.muted,
    "10px 'IBM Plex Mono', monospace", "left");
}
