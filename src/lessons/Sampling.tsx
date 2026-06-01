import { useState } from "react";
import { Screen } from "../components/Screen";
import { Slider, Panel, Toggle } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M, Eq } from "../components/Math";
import { Readout } from "../components/ui/Controls";
import { COLORS, drawGrid, drawTrace, pad, plotBackground, dot } from "../lib/plot";
import { TAU } from "../lib/dsp";
import "../components/sim.css";

export default function Sampling() {
  const [f, setF] = useState(3); // signal cycles across window
  const [fs, setFs] = useState(16); // samples across window
  const [showRecon, setShowRecon] = useState(true);

  const nyquist = fs / 2;
  const aliased = f > nyquist;
  // apparent (folded) frequency the samples appear to carry
  const apparent = f - fs * Math.round(f / fs);

  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const r = pad({ x: 0, y: 0, w, h }, 16);
    plotBackground(ctx, r);
    drawGrid(ctx, r, 8, 6, true);

    // true continuous signal (faint)
    drawTrace(ctx, r, (xn) => 0.85 * Math.sin(xn * TAU * f),
      "rgba(150,170,210,0.45)", { glow: false, lineWidth: 1.5 });

    // reconstructed / aliased wave
    if (showRecon) {
      drawTrace(ctx, r, (xn) => 0.85 * Math.sin(xn * TAU * apparent),
        aliased ? COLORS.coral : COLORS.teal, { lineWidth: 2.4 });
    }

    // sample points (and stems)
    const nSamp = Math.round(fs);
    for (let k = 0; k <= nSamp; k++) {
      const xn = k / fs;
      if (xn > 1) break;
      const v = 0.85 * Math.sin(xn * TAU * f);
      const px = r.x + xn * r.w;
      const py = r.y + r.h / 2 - (v * r.h) / 2;
      ctx.strokeStyle = "rgba(240,168,48,0.3)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px, r.y + r.h / 2);
      ctx.lineTo(px, py);
      ctx.stroke();
      dot(ctx, px, py, 3.2, COLORS.amber);
    }
  };

  return (
    <>
      <Section title="Turning a wave into numbers">
        <p>
          A computer can't store a smooth, continuous wave — it can only store a
          list of numbers. So the first thing any digital radio does is{" "}
          <strong>sample</strong>: measure the signal's value at regular instants,
          <M>{"f_s"}</M> times per second. The question that decides whether this
          works or fails spectacularly is simply: <em>how often is often
          enough?</em>
        </p>
        <div className="sim sim-cols">
          <Screen draw={draw} height={290} label="continuous wave · samples · reconstruction"
            animate={false}
            corner={<span className="screen-chip" style={{
              color: aliased ? COLORS.coral : COLORS.teal,
            }}>{aliased ? "ALIASING" : "clean"}</span>} />
          <Panel title="Sampler">
            <Slider label="Signal frequency" value={f} min={1} max={30} step={0.5}
              unit="cyc" onChange={setF} />
            <Slider label="Sample rate  fₛ" value={fs} min={4} max={48} step={1}
              unit="smp" color="var(--teal)" onChange={setFs} />
            <Toggle label="Show reconstruction" checked={showRecon} onChange={setShowRecon} />
            <div className="readout-row">
              <Readout label="Nyquist" value={nyquist.toFixed(0)} unit="cyc"
                color="var(--teal)" />
              <Readout label="Apparent" value={Math.abs(apparent).toFixed(1)} unit="cyc"
                color={aliased ? "var(--coral)" : "var(--amber)"} />
            </div>
          </Panel>
        </div>
        <div className="legend">
          <span><i style={{ background: "rgba(150,170,210,0.6)" }} /> true signal</span>
          <span><i style={{ background: COLORS.amber }} /> samples</span>
          <span><i style={{ background: COLORS.teal }} /> reconstruction</span>
        </div>
      </Section>

      <Section title="The Nyquist–Shannon rule">
        <p>
          Harry Nyquist and Claude Shannon nailed the answer: to capture a signal
          perfectly, you must sample at least <strong>twice</strong> as fast as its
          highest frequency. That threshold — half the sample rate — is the{" "}
          <strong>Nyquist frequency</strong>.
        </p>
        <Eq>{"f_s > 2 f_{\\max} \\qquad\\Longleftrightarrow\\qquad f_{\\max} < \\frac{f_s}{2}"}</Eq>
        <p>
          Keep the signal below Nyquist (the teal line in the readout) and the
          reconstruction lands exactly on the true wave. Push it above, and
          something alarming happens.
        </p>
      </Section>

      <Section title="Aliasing: when fast looks slow">
        <p>
          Set the signal frequency well above the Nyquist limit and watch the
          reconstruction turn red. The samples no longer trace the real wave —
          they trace a <strong>slower impostor</strong>. The high frequency has
          been "folded" down and now masquerades as a lower one. This is{" "}
          <strong>aliasing</strong>, and once it happens, it's irreversible: the
          samples genuinely cannot tell the two frequencies apart.
        </p>
        <Eq>{"f_\\text{alias} = \\left| f - f_s \\cdot \\mathrm{round}\\!\\left(\\tfrac{f}{f_s}\\right)\\right|"}</Eq>
        <Callout kind="warning" title="You've seen this with your eyes">
          A film camera samples at ~24 frames/sec. Spin a wheel faster than that
          and on screen it appears to slow, stop, or turn backwards — the{" "}
          <strong>wagon-wheel effect</strong>. Same phenomenon, exactly: the frame
          rate is below twice the spoke frequency, so the motion aliases.
        </Callout>
        <Callout kind="key" title="Why every ADC has a filter in front of it">
          You can't un-alias after sampling, so radios prevent it before: an{" "}
          <strong>anti-alias filter</strong> (a low-pass filter) throws away
          everything above Nyquist before the signal reaches the converter. No
          high frequencies in → none to fold down. This is the very first analog
          block in an SDR's receive chain.
        </Callout>
        <TryThis>
          Set the sample rate to 16 and sweep the signal frequency slowly from 1
          upward. Below 8 the reconstruction tracks perfectly. Cross 8 and the
          apparent frequency starts coming <em>back down</em> — at f = 16 it reads
          0 (the wheel appears frozen), then climbs again. The spectrum folds like
          an accordion around each multiple of fₛ.
        </TryThis>
      </Section>
    </>
  );
}
