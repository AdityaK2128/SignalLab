import { useState } from "react";
import { Screen } from "../components/Screen";
import { Slider, Panel, Readout } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M, Eq } from "../components/Math";
import { COLORS, drawGrid, drawTrace, pad, plotBackground, label } from "../lib/plot";
import { TAU } from "../lib/dsp";
import "../components/sim.css";

export default function RFChain() {
  const [fin, setFin] = useState(20); // input signal freq (arb units, e.g. tens of MHz)
  const [flo, setFlo] = useState(28); // local oscillator freq

  const diff = Math.abs(flo - fin);
  const sum = flo + fin;
  const image = 2 * flo - fin; // image frequency that maps to same IF

  const drawTime = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    const r = pad({ x: 0, y: 0, w, h }, 16);
    plotBackground(ctx, r);
    drawGrid(ctx, r, 8, 6, true);
    const scroll = t * 0.15;
    const sf = 0.45; // visual scale factor for cycles
    const sig = (xn: number) => Math.sin((xn + scroll) * TAU * fin * sf);
    const lo = (xn: number) => Math.sin((xn + scroll) * TAU * flo * sf);
    drawTrace(ctx, r, (xn) => 0.85 * sig(xn), COLORS.teal, { glow: false, lineWidth: 1.3, alpha: 0.5 });
    drawTrace(ctx, r, (xn) => 0.85 * lo(xn), COLORS.violet, { glow: false, lineWidth: 1.3, alpha: 0.5 });
    // product
    drawTrace(ctx, r, (xn) => 0.85 * sig(xn) * lo(xn), COLORS.amber, { lineWidth: 1.8 });
  };

  const drawSpec = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const r = pad({ x: 0, y: 0, w, h }, { t: 14, r: 14, b: 26, l: 14 });
    plotBackground(ctx, r);
    ctx.strokeStyle = "rgba(150,170,210,0.18)";
    ctx.beginPath(); ctx.moveTo(r.x, r.y + r.h); ctx.lineTo(r.x + r.w, r.y + r.h); ctx.stroke();

    const maxF = 70;
    const stem = (f: number, ht: number, color: string, name: string) => {
      if (f > maxF) return;
      const x = r.x + (f / maxF) * r.w;
      const y = r.y + r.h - ht * (r.h - 12);
      ctx.save();
      ctx.strokeStyle = color; ctx.lineWidth = 3;
      ctx.shadowColor = color; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.moveTo(x, r.y + r.h); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill();
      ctx.restore();
      label(ctx, name, x, r.y + r.h + 12, color, "9px 'IBM Plex Mono', monospace", "center");
    };
    stem(fin, 0.75, COLORS.teal, "fin");
    stem(flo, 1, COLORS.violet, "fLO");
    stem(diff, 0.6, COLORS.amber, "IF=|Δ|");
    stem(sum, 0.45, COLORS.coral, "sum");
  };

  return (
    <>
      <Section title="The one trick that makes radio tunable: mixing">
        <p>
          A receiver faces a problem: the signal it wants might be at 100 MHz, but
          its filters and converter work best at one fixed, lower frequency. The
          solution, used in virtually every radio since the 1920s, is to{" "}
          <strong>shift</strong> the desired signal down to that fixed frequency.
          The device that does it is a <strong>mixer</strong>, and the secret it
          exploits is the trig identity you already met in the AM lesson:{" "}
          <em>multiplying two sines creates sum and difference frequencies.</em>
        </p>
        <Eq>{"\\cos(2\\pi f_\\text{in} t)\\cdot\\cos(2\\pi f_\\text{LO} t) = \\tfrac12\\cos\\!\\big(2\\pi (f_\\text{LO}{-}f_\\text{in})t\\big) + \\tfrac12\\cos\\!\\big(2\\pi (f_\\text{LO}{+}f_\\text{in})t\\big)"}</Eq>
        <p>
          A mixer multiplies the incoming signal by a clean tone from a{" "}
          <strong>local oscillator (LO)</strong> that you control. Out comes the
          signal copied to two new places: <M>{"f_\\text{LO} - f_\\text{in}"}</M>{" "}
          and <M>{"f_\\text{LO} + f_\\text{in}"}</M>. Keep the low one and you've
          slid your signal down to a convenient <strong>intermediate frequency
          (IF)</strong>.
        </p>
      </Section>

      <Section title="Turn the LO, move the signal">
        <div className="sim sim-cols">
          <div className="sim-stack">
            <Screen draw={drawTime} height={200} label="time · signal × LO = product" />
            <Screen draw={drawSpec} height={170} label="spectrum · mixing products" animate={false} />
          </div>
          <Panel title="Mixer">
            <Slider label="Signal  fin" value={fin} min={5} max={45} step={0.5}
              unit="MHz" color="var(--teal)" onChange={setFin} />
            <Slider label="Local osc.  fLO" value={flo} min={5} max={45} step={0.5}
              unit="MHz" color="var(--violet-trace)" onChange={setFlo} />
            <div className="readout-row">
              <Readout label="IF = |fLO−fin|" value={diff.toFixed(1)} unit="MHz" />
              <Readout label="Image freq" value={image.toFixed(1)} unit="MHz" color="var(--coral)" />
            </div>
          </Panel>
        </div>
        <div className="legend">
          <span><i style={{ background: COLORS.teal }} /> input</span>
          <span><i style={{ background: COLORS.violet }} /> local oscillator</span>
          <span><i style={{ background: COLORS.amber }} /> product (IF)</span>
        </div>
      </Section>

      <Section title="Tuning is just choosing the LO">
        <p>
          Here's the punchline. The IF is fixed by the radio's design, so to listen
          to a different station you don't move the filters — you{" "}
          <strong>move the LO</strong>. Want the signal to land at, say, a 10 MHz
          IF? Set the LO 10 MHz away from it. Drag the LO slider and watch the IF
          spike slide. That single knob — the LO frequency — <em>is</em> the tuning
          dial of every superheterodyne radio ever built.
        </p>
        <Eq>{"f_\\text{LO} = f_\\text{in} \\pm f_\\text{IF}"}</Eq>
        <Callout kind="warning" title="The image problem">
          A mixer can't tell + from − on its own (remember the I/Q lesson?). Two
          input frequencies — <M>{"f_\\text{LO} + f_\\text{IF}"}</M> and{" "}
          <M>{"f_\\text{LO} - f_\\text{IF}"}</M> — both land on the <em>same</em> IF.
          The unwanted one is the <strong>image</strong>, and if a strong station
          sits there it'll crash your reception. Classic radios add a sharp filter
          before the mixer to kill the image; modern I/Q (zero-IF) receivers cancel
          it mathematically using both channels.
        </Callout>
      </Section>

      <Section title="Up to transmit, down to receive">
        <p>
          The very same multiplication runs in both directions. To{" "}
          <strong>transmit</strong>, you mix your low-frequency information{" "}
          <em>up</em> onto a high carrier that an antenna can radiate
          (upconversion). To <strong>receive</strong>, you mix the captured RF{" "}
          <em>down</em> to baseband where the converter and your software can handle
          it (downconversion). A radio is, at its core, two mixers facing opposite
          directions around an antenna.
        </p>
        <Callout kind="intuition">
          Recall the phasor lesson: multiplying complex exponentials{" "}
          <em>adds their angles</em>. Mixing by a tone at <M>{"f_\\text{LO}"}</M>{" "}
          is precisely multiplying by a spinning phasor — it rigidly rotates the
          whole spectrum by <M>{"f_\\text{LO}"}</M>. "Tuning" really is just
          spinning the dial of frequencies past your fixed window.
        </Callout>
        <TryThis>
          Hold the signal at 20 MHz and set the LO to 30, then to 10. Both give a
          10 MHz IF — that's the image ambiguity in action. Now keep the IF fixed
          at 10 in your head and sweep the LO to follow a moving station: that's
          exactly what happens inside the dongle when you spin the frequency in
          your SDR app.
        </TryThis>
      </Section>
    </>
  );
}
