import { useMemo, useState } from "react";
import { Screen } from "../components/Screen";
import { Slider, Panel, Readout } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M, Eq } from "../components/Math";
import { COLORS, pad, label } from "../lib/plot";
import { TAU } from "../lib/dsp";
import {
  AntennaKind, CATALOG, BANDS, elementSize, directivityFromCut, toDbi,
} from "../lib/antenna";
import "../components/sim.css";
import "./antenna.css";

const ORDER: AntennaKind[] = [
  "monopole", "dipole", "loop", "yagi", "patch", "helical", "horn", "dish", "isotropic",
];

const TAB_LABEL: Record<AntennaKind, string> = {
  monopole: "Monopole",
  dipole: "Dipole",
  loop: "Loop",
  yagi: "Yagi",
  patch: "Patch",
  helical: "Helical",
  horn: "Horn",
  dish: "Dish",
  isotropic: "Isotropic",
};

export default function AntennaZoo() {
  const [kind, setKind] = useState<AntennaKind>("dipole");
  const [bandIdx, setBandIdx] = useState(2); // FM/VHF
  const [elements, setElements] = useState(6);
  const [dishD, setDishD] = useState(20);

  const spec = CATALOG[kind];
  const band = BANDS[bandIdx];
  const size = elementSize(band.freqHz);

  const opts = { elements, diameterLambda: dishD };
  const field = useMemo(() => (a: number) => spec.pattern(a, opts),
    [kind, elements, dishD]);

  const dBi = useMemo(() => toDbi(directivityFromCut(field)), [field]);

  // physical size of THIS antenna at the chosen band
  const physicalSize = useMemo(() => {
    switch (kind) {
      case "monopole": return { label: "element length (λ/4)", m: size.quarterWave };
      case "dipole": return { label: "tip-to-tip (λ/2)", m: size.halfWave };
      case "loop": return { label: "loop diameter (~λ/10)", m: size.lambda / 10 };
      case "yagi": return { label: `boom length (~${(elements * 0.2).toFixed(1)}λ)`, m: size.lambda * elements * 0.2 };
      case "patch": return { label: "patch side (~λ/2)", m: size.halfWave };
      case "helical": return { label: `length (~${(elements * 0.25).toFixed(1)}λ)`, m: size.lambda * elements * 0.25 };
      case "horn": return { label: "aperture (~1.5λ)", m: size.lambda * 1.5 };
      case "dish": return { label: `diameter (${dishD}λ)`, m: size.lambda * dishD };
      default: return { label: "—", m: 0 };
    }
  }, [kind, band, elements, dishD, size]);

  const drawPolar = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = "#0a0e16";
    ctx.fillRect(0, 0, w, h);
    const r = pad({ x: 0, y: 0, w, h }, 16);
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const R = Math.min(r.w, r.h) / 2 - 18;

    // rings + labels (dB scale: 0, -10, -20, -30 from outer to inner)
    ctx.strokeStyle = "rgba(150,170,210,0.12)";
    ctx.fillStyle = COLORS.muted;
    ctx.font = "8px 'IBM Plex Mono', monospace";
    ctx.textAlign = "left";
    // label rings just below centre so they never collide with the top-left
    // "elevation pattern" caption.
    for (const [frac, lbl] of [[1, "0"], [0.75, "-10"], [0.5, "-20"], [0.25, "-30"]] as const) {
      ctx.beginPath(); ctx.arc(cx, cy, R * frac, 0, TAU); ctx.stroke();
      ctx.fillText(`${lbl}dB`, cx + 3, cy + R * frac - 2);
    }
    // spokes
    for (let a = 0; a < 360; a += 30) {
      const rad = (a * Math.PI) / 180;
      ctx.strokeStyle = "rgba(150,170,210,0.07)";
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(rad) * R, cy + Math.sin(rad) * R); ctx.stroke();
    }

    // map field (0..1) → radius using a dB scale so side lobes are visible
    const radFor = (fieldVal: number) => {
      const db = 20 * Math.log10(Math.max(fieldVal, 1e-4));
      const frac = Math.max(0, (db + 40) / 40); // -40dB floor at centre
      return frac * R;
    };

    // the pattern — plot angle 0 = +x (right). Most directional types fire +x.
    ctx.beginPath();
    const STEPS = 360;
    for (let i = 0; i <= STEPS; i++) {
      const ang = (i / STEPS) * TAU;
      const rr = radFor(field(ang));
      const x = cx + Math.cos(ang) * rr;
      const y = cy + Math.sin(ang) * rr;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = "rgba(240,168,48,0.13)";
    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 2.2;
    ctx.shadowColor = COLORS.amber; ctx.shadowBlur = 10;
    ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;

    // a little glyph showing the antenna's orientation at the centre
    drawGlyph(ctx, cx, cy, kind, elements);

    label(ctx, "elevation pattern", r.x + 2, r.y + 8, COLORS.muted,
      "10px 'IBM Plex Mono', monospace", "left");
    // direction hint
    ctx.fillStyle = COLORS.teal;
    ctx.font = "9px 'IBM Plex Mono', monospace"; ctx.textAlign = "right";
    ctx.fillText("boresight →", r.x + r.w - 4, cy - 4);
  };

  return (
    <>
      <Section title="The antenna zoo">
        <p>
          There is no single "best" antenna — each shape is a deliberate trade
          between <strong>gain, beamwidth, bandwidth, size, polarization and
          cost</strong>. An AM tower, a rooftop TV Yagi, the speck inside your phone,
          and a deep-space dish are all answers to different questions. This lesson
          is a hands-on tour: pick a type, see its real radiation pattern, watch it
          physically resize as you change frequency, and read what it's actually
          for.
        </p>
        <div className="sim sim-cols">
          <div className="sim-stack">
            <Screen draw={drawPolar} height={340} animate={false}
              label={spec.name}
              corner={<span className="screen-chip">{dBi.toFixed(1)} dBi</span>} />
            <div className="antenna-zoo-tabs">
              {ORDER.map((k) => (
                <button key={k}
                  className={"zoo-tab" + (k === kind ? " active" : "")}
                  onClick={() => setKind(k)}>
                  {TAB_LABEL[k]}
                </button>
              ))}
            </div>
          </div>
          <Panel title="Spec sheet">
            <div className="readout-row">
              <Readout label="Typical gain"
                value={spec.typicalGainDbi[0] === spec.typicalGainDbi[1]
                  ? `${spec.typicalGainDbi[0]}` : `${spec.typicalGainDbi[0]}–${spec.typicalGainDbi[1]}`}
                unit="dBi" />
              <Readout label="This pattern" value={dBi.toFixed(1)} unit="dBi" color="var(--teal)" />
            </div>
            {(kind === "yagi" || kind === "helical") && (
              <Slider label="Elements" value={elements} min={2} max={16} step={1}
                format={(v) => v.toFixed(0)} onChange={setElements} />
            )}
            {kind === "dish" && (
              <Slider label="Diameter" value={dishD} min={5} max={60} step={1}
                unit="λ" format={(v) => `${v.toFixed(0)}λ`} color="var(--teal)" onChange={setDishD} />
            )}
            <div className="spec-grid">
              <div><span className="spec-k">Polarization</span><span className="spec-v">{spec.polarization}</span></div>
              <div><span className="spec-k">Bandwidth</span><span className="spec-v">{spec.bandwidth}</span></div>
              <div><span className="spec-k">Protocols</span><span className="spec-v">{spec.protocols.join(" · ") || "—"}</span></div>
            </div>
            <p className="spec-note">{spec.sizeNote}</p>
            <p className="spec-use"><b>Used for:</b> {spec.uses}</p>
          </Panel>
        </div>
      </Section>

      <Section title="Size is set by the band — watch it change">
        <p>
          The single most important fact about any antenna: its size is locked to
          the <strong>wavelength</strong>, and wavelength is set by frequency
          (<M>{"\\lambda = c/f"}</M>). Pick a band below and the readout shows how
          big <em>this</em> antenna actually has to be there. The same dipole is a
          150-metre monster at AM and a 6-centimetre sliver at Wi-Fi.
        </p>
        <div className="sim sim-cols">
          <Panel title="Operating band">
            <div className="band-strip">
              {BANDS.map((b, i) => (
                <button key={b.id}
                  className={"band-pill" + (i === bandIdx ? " active" : "")}
                  onClick={() => setBandIdx(i)}>
                  {b.name}
                  <small>{fmtHz(b.freqHz)}</small>
                </button>
              ))}
            </div>
            <p className="hint">{band.note}</p>
          </Panel>
          <div className="sim-stack">
            <Readout label={`${spec.name} — ${physicalSize.label}`}
              value={fmtLen(physicalSize.m)} />
            <div className="readout-row">
              <Readout label="Wavelength λ" value={fmtLen(size.lambda)} color="var(--teal)" />
              <Readout label="Protocols here" value="" />
            </div>
            <p className="hint" style={{ marginTop: -6 }}>{band.protocols}</p>
          </div>
        </div>
        <Callout kind="key" title="Why you can't just shrink an antenna">
          An antenna radiates efficiently only when it's an appreciable fraction of
          a wavelength — typically <M>{"\\lambda/4"}</M> or more. Make it much
          smaller and it stops radiating and starts just storing energy (it becomes
          a tiny capacitor/inductor), so efficiency collapses. That's the iron law
          behind every "why is the antenna so big / so small" question: it's chasing
          a fraction of <M>{"\\lambda"}</M>. Clever tricks (loading coils, meandered
          traces, ferrite loops) fake electrical length, but always at the cost of
          bandwidth or efficiency.
        </Callout>
      </Section>

      <Section title="How to read a radiation pattern">
        <p>
          The polar plot is a slice through the antenna's "loudness" in every
          direction, on a <strong>dB scale</strong> (so the outer ring is the peak
          and each ring inward is 10 dB weaker). Three features tell you almost
          everything:
        </p>
        <ul>
          <li><strong>Main lobe</strong> — the direction of peak radiation. Narrow = high gain, focused; round = low gain, omnidirectional.</li>
          <li><strong>Nulls</strong> — directions of (near) zero radiation. A dipole has deep nulls off its tips; loops have nulls broadside — useful for <em>rejecting</em> an interferer by pointing a null at it.</li>
          <li><strong>Side &amp; back lobes</strong> — unwanted leakage in other directions. They waste power and let interference in; good design suppresses them.</li>
        </ul>
        <p>
          Step through the zoo and watch the shape morph: the omnidirectional
          <strong> monopole</strong> (a full circle), the figure-eight{" "}
          <strong>dipole</strong>, the forward pencil of a <strong>Yagi</strong> or{" "}
          <strong>dish</strong>. By <strong>reciprocity</strong>, this exact pattern
          describes how well the antenna <em>receives</em> from each direction too —
          so it's equally a map of where you'll hear best.
        </p>
        <Eq>{"G\\,[\\text{dBi}] = 10\\log_{10}\\!\\frac{\\text{peak power density}}{\\text{isotropic average}}"}</Eq>
        <TryThis>
          Select the <strong>Yagi</strong> and push its element count from 2 to 16.
          The main lobe sharpens into a tight forward beam and the dBi climbs — but
          watch the little side lobes sprout. Then select the <strong>dish</strong>{" "}
          and grow its diameter: the beam becomes a needle and gain rockets past 30
          dBi, which is exactly why satellite dishes must be aimed so precisely.
        </TryThis>
      </Section>
    </>
  );
}

/* a tiny schematic of the antenna drawn at the polar centre */
function drawGlyph(ctx: CanvasRenderingContext2D, cx: number, cy: number,
  kind: AntennaKind, elements: number) {
  ctx.save();
  ctx.strokeStyle = COLORS.tealSoft;
  ctx.fillStyle = COLORS.tealSoft;
  ctx.lineWidth = 2;
  ctx.shadowColor = COLORS.teal; ctx.shadowBlur = 4;
  const s = 13;
  switch (kind) {
    case "monopole":
      ctx.beginPath(); ctx.moveTo(cx, cy + s); ctx.lineTo(cx, cy - s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - s, cy + s); ctx.lineTo(cx + s, cy + s); ctx.stroke();
      break;
    case "dipole":
      ctx.beginPath(); ctx.moveTo(cx, cy - s); ctx.lineTo(cx, cy + s); ctx.stroke();
      break;
    case "loop":
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.8, 0, TAU); ctx.stroke();
      break;
    case "yagi": {
      const n = Math.min(elements, 7);
      for (let i = 0; i < n; i++) {
        const x = cx - s + (i / (n - 1)) * s * 2;
        const len = i === 0 ? s : s * (0.85 - i * 0.05);
        ctx.beginPath(); ctx.moveTo(x, cy - len); ctx.lineTo(x, cy + len); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(cx - s, cy); ctx.lineTo(cx + s, cy); ctx.stroke();
      break;
    }
    case "dish":
      ctx.beginPath(); ctx.arc(cx - s * 0.3, cy, s, -Math.PI / 2.4, Math.PI / 2.4); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx + s * 0.5, cy, 2, 0, TAU); ctx.fill();
      break;
    case "patch":
      ctx.strokeRect(cx - s, cy - s * 0.7, s * 2, s * 1.4);
      break;
    case "helical":
      ctx.beginPath();
      for (let t = 0; t <= 1; t += 0.04) {
        const x = cx - s + t * s * 2;
        const y = cy + Math.sin(t * TAU * 3) * s * 0.6;
        t === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
      break;
    case "horn":
      ctx.beginPath();
      ctx.moveTo(cx - s, cy - 3); ctx.lineTo(cx, cy - 2); ctx.lineTo(cx + s, cy - s);
      ctx.moveTo(cx - s, cy + 3); ctx.lineTo(cx, cy + 2); ctx.lineTo(cx + s, cy + s);
      ctx.stroke();
      break;
    default:
      ctx.beginPath(); ctx.arc(cx, cy, 3, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function fmtLen(m: number): string {
  if (m >= 1000) return `${(m / 1000).toFixed(2)} km`;
  if (m >= 1) return `${m.toFixed(2)} m`;
  if (m >= 0.01) return `${(m * 100).toFixed(1)} cm`;
  return `${(m * 1000).toFixed(1)} mm`;
}
function fmtHz(hz: number): string {
  if (hz >= 1e9) return `${(hz / 1e9).toFixed(hz >= 10e9 ? 0 : 1)} GHz`;
  if (hz >= 1e6) return `${(hz / 1e6).toFixed(0)} MHz`;
  if (hz >= 1e3) return `${(hz / 1e3).toFixed(0)} kHz`;
  return `${hz} Hz`;
}
