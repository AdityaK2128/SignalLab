import { useRef, useState } from "react";
import { Screen } from "../components/Screen";
import { Slider, Panel, Segmented, Readout } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M, Eq } from "../components/Math";
import { COLORS, pad } from "../lib/plot";
import { TAU, gaussian } from "../lib/dsp";
import "../components/sim.css";

type Pt = { x: number; y: number; age: number; ok: boolean };

export default function QAM() {
  const [order, setOrder] = useState<"4" | "16" | "64">("16");
  const [noise, setNoise] = useState(0.12);
  const pts = useRef<Pt[]>([]);

  const nQAM = parseInt(order);
  const side = Math.sqrt(nQAM); // levels per axis
  const bitsPerSym = Math.log2(nQAM);
  // ideal levels: e.g. [-3,-1,1,3] for 16-QAM, normalised to ~[-1,1]
  const maxLevel = side - 1;
  const levels: number[] = [];
  for (let i = 0; i < side; i++) levels.push((2 * i - maxLevel) / maxLevel);

  // rough SNR estimate from noise std (symbol energy ~ 1)
  const snr = (10 * Math.log10(1 / (2 * noise * noise + 1e-6))).toFixed(0);

  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, dt: number) => {
    ctx.fillStyle = "#0a0e16";
    ctx.fillRect(0, 0, w, h);
    const r = pad({ x: 0, y: 0, w, h }, 18);
    const size = Math.min(r.w, r.h);
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const sc = (size / 2) * 0.82;

    // axes
    ctx.strokeStyle = "rgba(150,170,210,0.18)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - sc - 8, cy); ctx.lineTo(cx + sc + 8, cy);
    ctx.moveTo(cx, cy - sc - 8); ctx.lineTo(cx, cy + sc + 8);
    ctx.stroke();

    // decision-boundary grid: lines midway between adjacent ideal levels
    ctx.strokeStyle = "rgba(150,170,210,0.07)";
    for (let i = 0; i < side - 1; i++) {
      const mid = (levels[i] + levels[i + 1]) / 2;
      const px = cx + mid * sc;
      const py = cy - mid * sc;
      ctx.beginPath(); ctx.moveTo(px, cy - sc); ctx.lineTo(px, cy + sc); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - sc, py); ctx.lineTo(cx + sc, py); ctx.stroke();
    }

    // spawn new received symbols
    const spawn = nQAM <= 16 ? 2 : 4;
    for (let s = 0; s < spawn; s++) {
      const ix = levels[Math.floor(Math.random() * side)];
      const iy = levels[Math.floor(Math.random() * side)];
      const rx = ix + gaussian() * noise;
      const ry = iy + gaussian() * noise;
      // decoded correctly if nearest level matches
      const nx = nearest(levels, rx);
      const ny = nearest(levels, ry);
      const ok = nx === ix && ny === iy;
      pts.current.push({ x: rx, y: ry, age: 0, ok });
    }
    // age & cull
    pts.current.forEach((p) => (p.age += dt));
    pts.current = pts.current.filter((p) => p.age < 2.2);
    if (pts.current.length > 600) pts.current.splice(0, pts.current.length - 600);

    // received cloud
    for (const p of pts.current) {
      const a = Math.max(0, 1 - p.age / 2.2);
      ctx.fillStyle = p.ok
        ? `rgba(240,168,48,${a * 0.7})`
        : `rgba(232,99,124,${a * 0.85})`;
      ctx.beginPath();
      ctx.arc(cx + p.x * sc, cy - p.y * sc, 2.2, 0, TAU);
      ctx.fill();
    }

    // ideal constellation points
    for (const lx of levels) {
      for (const ly of levels) {
        ctx.save();
        ctx.strokeStyle = COLORS.teal;
        ctx.fillStyle = "rgba(70,198,192,0.15)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(cx + lx * sc, cy - ly * sc, 4, 0, TAU);
        ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    }

    ctx.font = "10px 'IBM Plex Mono', monospace";
    ctx.fillStyle = COLORS.muted;
    ctx.textAlign = "left";
    ctx.fillText("I →", cx + sc - 14, cy + 14);
    ctx.fillText("Q ↑", cx + 8, cy - sc + 6);
  };

  return (
    <>
      <Section title="A map of every symbol you can send">
        <p>
          We ended the last lesson with a hint: draw each possible symbol as a
          point on the I/Q plane. That picture is a <strong>constellation
          diagram</strong>, and it's how every modern radio engineer thinks about
          digital modulation. The horizontal axis is the in-phase (I) component,
          the vertical is quadrature (Q). A symbol is a single point; its distance
          from the origin is amplitude, its angle is phase.
        </p>
        <p>
          <strong>QAM — Quadrature Amplitude Modulation</strong> — simply arranges
          its symbols on a tidy square grid, using several amplitude levels on{" "}
          <em>both</em> I and Q at once. The teal rings below are the ideal
          symbols; the drifting cloud is what the receiver actually sees once noise
          has had its way.
        </p>
        <div className="sim sim-cols">
          <Screen draw={draw} height={340} label={`${nQAM}-QAM constellation`} live />
          <Panel title="Link conditions">
            <Segmented label="Constellation" value={order} onChange={setOrder}
              options={[
                { value: "4", label: "4 (QPSK)" },
                { value: "16", label: "16" },
                { value: "64", label: "64" },
              ]} />
            <Slider label="Channel noise" value={noise} min={0.02} max={0.45} step={0.005}
              color="var(--coral)" onChange={setNoise} />
            <div className="readout-row">
              <Readout label="Bits / symbol" value={bitsPerSym.toString()} />
              <Readout label="≈ SNR" value={snr} unit="dB" color="var(--teal)" />
            </div>
          </Panel>
        </div>
        <div className="legend">
          <span><i style={{ background: COLORS.teal }} /> ideal symbol</span>
          <span><i style={{ background: COLORS.amber }} /> received (decoded OK)</span>
          <span><i style={{ background: COLORS.coral }} /> received (bit error)</span>
        </div>
      </Section>

      <Section title="The fundamental trade: rate vs. robustness">
        <p>
          Each symbol carries <M>{"\\log_2 M"}</M> bits, so going from 4-QAM to
          64-QAM triples your data rate in the same bandwidth:
        </p>
        <Eq>{"\\text{bits per symbol} = \\log_2 M"}</Eq>
        <p>
          But there's no free lunch. Packing 64 points into the same space leaves
          them crowded close together. The same amount of noise that 4-QAM laughs
          off will smear 64-QAM's points across their decision boundaries — and
          every time a received dot lands in the wrong cell, that's a{" "}
          <strong>bit error</strong> (the red dots).
        </p>
        <Callout kind="intuition" title="This is adaptive modulation, live">
          Your phone and Wi-Fi router do exactly this dance every few milliseconds.
          Strong signal, low noise? Switch to 256- or 1024-QAM and blast data.
          Signal fading? Drop back to 16-QAM or QPSK to keep the link alive, slower
          but reliable. Crank the noise slider up and watch <em>why</em> they back
          off — the cloud explodes and errors bloom.
        </Callout>
      </Section>

      <Section title="Reading a real constellation">
        <p>
          When you capture a signal in an SDR and view its constellation, the
          health of the link is written in the shape of the cloud:
        </p>
        <ul>
          <li><strong>Tight dots</strong> on the ideal points → clean, high SNR.</li>
          <li><strong>Fuzzy blobs</strong> → additive noise (the case here).</li>
          <li><strong>A rotating smear</strong> → a frequency/phase offset between
            transmitter and receiver oscillators.</li>
          <li><strong>A swirl or stretch</strong> → distortion or I/Q imbalance in
            the hardware.</li>
        </ul>
        <p>
          The spread is quantified as <strong>EVM</strong> (error vector
          magnitude): the average distance from each received dot to where it
          should be. It's the single number that tells you how much margin a link
          has before it starts making errors.
        </p>
        <TryThis>
          Set 64-QAM and slowly raise the noise. There's a fairly sudden point
          where red errors go from rare to constant — the cloud's edge reaches the
          decision boundaries. Now switch to QPSK at that <em>same</em> noise: the
          four points are so far apart that errors essentially vanish. That gap is
          the rate-vs-robustness trade in one screen.
        </TryThis>
      </Section>
    </>
  );
}

function nearest(levels: number[], v: number): number {
  let best = levels[0];
  let bd = Math.abs(v - best);
  for (const l of levels) {
    const d = Math.abs(v - l);
    if (d < bd) { bd = d; best = l; }
  }
  return best;
}
