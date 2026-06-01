import { useState } from "react";
import { Screen } from "../components/Screen";
import { Slider, Panel, Readout } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M, Eq } from "../components/Math";
import { COLORS, pad, plotBackground, label } from "../lib/plot";
import { gaussian } from "../lib/dsp";
import "../components/sim.css";

export default function NoiseSNR() {
  const [sigDb, setSigDb] = useState(-60);
  const [floorDb, setFloorDb] = useState(-95);
  const snr = sigDb - floorDb;

  const TOP = -10, BOT = -130;
  const yFor = (db: number, r: { y: number; h: number }) =>
    r.y + ((TOP - db) / (TOP - BOT)) * r.h;

  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const r = pad({ x: 0, y: 0, w, h }, { t: 14, r: 14, b: 22, l: 40 });
    plotBackground(ctx, r);

    // dB gridlines
    ctx.save();
    ctx.strokeStyle = "rgba(150,170,210,0.10)";
    ctx.fillStyle = COLORS.muted;
    ctx.font = "9px 'IBM Plex Mono', monospace";
    ctx.textAlign = "right";
    for (let db = TOP; db >= BOT; db -= 20) {
      const y = yFor(db, r);
      ctx.beginPath(); ctx.moveTo(r.x, y); ctx.lineTo(r.x + r.w, y); ctx.stroke();
      ctx.fillText(`${db}`, r.x - 6, y + 3);
    }
    ctx.restore();

    // noise grass
    ctx.save();
    ctx.strokeStyle = "rgba(122,220,214,0.55)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    const npts = Math.floor(r.w);
    for (let i = 0; i <= npts; i++) {
      const x = r.x + i;
      const db = floorDb + gaussian() * 3.5; // grass jitter
      const y = yFor(db, r);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    // average noise floor line
    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = "rgba(122,220,214,0.8)";
    const yf = yFor(floorDb, r);
    ctx.beginPath(); ctx.moveTo(r.x, yf); ctx.lineTo(r.x + r.w, yf); ctx.stroke();
    ctx.restore();
    label(ctx, "noise floor", r.x + r.w - 4, yf - 8, "rgba(122,220,214,0.9)",
      "9px 'IBM Plex Mono', monospace", "right");

    // signal peak with a narrow skirt
    const cx = r.x + r.w * 0.5;
    const peakY = yFor(sigDb, r);
    ctx.save();
    const grad = ctx.createLinearGradient(0, peakY, 0, r.y + r.h);
    grad.addColorStop(0, "rgba(240,168,48,0.6)");
    grad.addColorStop(1, "rgba(240,168,48,0.02)");
    ctx.beginPath();
    ctx.moveTo(cx - 40, r.y + r.h);
    for (let dx = -40; dx <= 40; dx++) {
      const env = Math.exp(-(dx * dx) / (2 * 9 * 9));
      const db = floorDb + (sigDb - floorDb) * env;
      ctx.lineTo(cx + dx, yFor(db, r));
    }
    ctx.lineTo(cx + 40, r.y + r.h);
    ctx.closePath();
    ctx.fillStyle = grad; ctx.fill();
    ctx.restore();

    // SNR bracket
    ctx.save();
    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(cx + 60, peakY); ctx.lineTo(cx + 60, yf);
    ctx.stroke();
    ctx.restore();
    label(ctx, `SNR ${snr.toFixed(0)} dB`, cx + 66, (peakY + yf) / 2, COLORS.amber,
      "11px 'IBM Plex Mono', monospace", "left");

    label(ctx, "dBm", r.x - 34, r.y + 6, COLORS.muted,
      "9px 'IBM Plex Mono', monospace", "left");
  };

  return (
    <>
      <Section title="Why radio breathes in decibels">
        <p>
          Radio deals in absurd ranges. The signal leaving a transmitter might be a
          hundred watts; the scrap that reaches your antenna from a distant
          satellite can be a billionth of a billionth of that. No linear scale can
          show both. So radio uses the <strong>decibel</strong> — a logarithmic
          ratio — where multiplying becomes adding and enormous ranges fit on one
          modest axis.
        </p>
        <Eq>{"\\text{dB} = 10\\,\\log_{10}\\!\\frac{P_1}{P_2} \\qquad (\\text{power ratio})"}</Eq>
        <p>
          A few anchors worth memorising: <strong>+3 dB ≈ double</strong> the power,
          <strong> +10 dB = ten times</strong>, <strong>−3 dB ≈ half</strong>. When
          a value is referenced to one milliwatt we write <strong>dBm</strong>:
          0 dBm = 1 mW, −30 dBm = 1 µW, and a typical weak-but-usable signal might
          be −100 dBm. Because they're logarithms, gains and losses along a chain
          just <em>add up</em>.
        </p>
      </Section>

      <Section title="Signal, noise floor, and the gap between them">
        <p>
          Every receiver hums with a faint, irreducible <strong>noise floor</strong>
          — mostly thermal noise from the random jiggle of electrons, present in any
          conductor above absolute zero. Your signal is only useful insofar as it
          rises <em>above</em> that floor. The height of that gap, in dB, is the{" "}
          <strong>signal-to-noise ratio</strong>.
        </p>
        <div className="sim sim-cols">
          <Screen draw={draw} height={300} label="receiver spectrum · signal over noise" live />
          <Panel title="Link budget">
            <Slider label="Signal power" value={sigDb} min={-120} max={-20} step={1}
              unit="dBm" onChange={setSigDb} />
            <Slider label="Noise floor" value={floorDb} min={-120} max={-60} step={1}
              unit="dBm" color="var(--teal)" onChange={setFloorDb} />
            <Readout label="SNR" value={snr.toFixed(0)} unit="dB"
              color={snr > 10 ? "var(--teal)" : snr > 0 ? "var(--amber)" : "var(--coral)"} />
            <p className="hint">
              {snr <= 0 ? "Signal is buried in the noise — undecodable."
                : snr < 10 ? "Marginal — only robust modes (FM, FSK, QPSK) survive."
                : snr < 25 ? "Comfortable — good for most schemes."
                : "Excellent — high-order QAM and fast data are on the table."}
            </p>
          </Panel>
        </div>
      </Section>

      <Section title="What SNR actually buys you">
        <p>
          SNR isn't just a quality score — it sets a hard ceiling on how much data
          you can push through. Claude Shannon's capacity theorem, the founding
          result of information theory, says the maximum error-free rate over a
          channel of bandwidth <M>{"B"}</M> is:
        </p>
        <Eq>{"C = B \\,\\log_2\\!\\left(1 + \\text{SNR}\\right) \\quad\\text{bits/second}"}</Eq>
        <p>
          This is why the QAM lesson's adaptive trick works: more SNR → a bigger{" "}
          <M>{"\\log_2"}</M> term → room for a denser constellation and a faster
          link. It's also why every dB matters. A better antenna, a quieter
          low-noise amplifier, or simply getting closer all raise SNR, and each
          extra few dB can unlock the next rung of speed.
        </p>
        <Callout kind="key" title="Processing gain: digging below the floor">
          Remarkably, you can decode signals whose SNR is <em>negative</em> — buried
          beneath the noise — if you know what to look for. Averaging, correlation
          and spread-spectrum tricks (how GPS works at −20 dB SNR) trade time and
          bandwidth for <strong>processing gain</strong>, pulling a known pattern
          out of the hiss. Noise is random; your signal isn't, and that difference
          is exploitable.
        </Callout>
        <TryThis>
          Drag the signal down until it vanishes into the teal grass — that's SNR ≈
          0 dB, the edge of legibility. Now nudge the noise floor down instead (a
          better receiver) and the same weak signal re-emerges. You just performed
          a link-budget improvement: the two sliders are the two ways every RF
          engineer wins.
        </TryThis>
      </Section>
    </>
  );
}
