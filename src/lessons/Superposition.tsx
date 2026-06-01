import { useRef, useState } from "react";
import { Screen } from "../components/Screen";
import { Slider, Panel, Button, Toggle } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M, Eq } from "../components/Math";
import { COLORS, drawGrid, drawTrace, pad, plotBackground } from "../lib/plot";
import { TAU } from "../lib/dsp";
import { Tone } from "../lib/audio";
import "../components/sim.css";

export default function Superposition() {
  const [f1, setF1] = useState(3);
  const [a1, setA1] = useState(0.7);
  const [f2, setF2] = useState(3.4);
  const [a2, setA2] = useState(0.7);
  const [phase2, setPhase2] = useState(0);
  const [showParts, setShowParts] = useState(true);
  const [playing, setPlaying] = useState(false);

  const t1 = useRef<Tone | null>(null);
  const t2 = useRef<Tone | null>(null);

  // map "cycles across the window" to audible Hz around middle A
  const hz = (f: number) => 220 + f * 30;

  function togglePlay() {
    if (!t1.current) t1.current = new Tone();
    if (!t2.current) t2.current = new Tone();
    if (playing) {
      t1.current.stop();
      t2.current.stop();
      setPlaying(false);
    } else {
      t1.current.frequency = hz(f1);
      t1.current.volume = a1 * 0.12;
      t2.current.frequency = hz(f2);
      t2.current.volume = a2 * 0.12;
      t1.current.start();
      t2.current.start();
      setPlaying(true);
    }
  }
  function live(which: 1 | 2, part: "f" | "a", v: number) {
    const tone = which === 1 ? t1.current : t2.current;
    if (!tone || !playing) return;
    if (part === "f") tone.frequency = hz(v);
    else tone.volume = v * 0.12;
  }

  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    const r = pad({ x: 0, y: 0, w, h }, 16);
    plotBackground(ctx, r);
    drawGrid(ctx, r, 10, 6, true);
    const scroll = t * 0.5;
    const w1 = (xn: number) => a1 * Math.sin((xn + scroll) * TAU * f1);
    const w2 = (xn: number) => a2 * Math.sin((xn + scroll) * TAU * f2 + phase2);

    if (showParts) {
      drawTrace(ctx, r, w1, COLORS.teal, { lineWidth: 1.6, glow: false, alpha: 0.7 });
      drawTrace(ctx, r, w2, COLORS.coral, { lineWidth: 1.6, glow: false, alpha: 0.7 });
    }
    // the sum, scaled so two unit waves still fit
    drawTrace(ctx, r, (xn) => (w1(xn) + w2(xn)) / 2, COLORS.amber, {
      lineWidth: 2.8,
    });
  };

  const beat = Math.abs(hz(f1) - hz(f2));

  return (
    <>
      <Section title="Waves just add up">
        <p>
          Here is the single most useful rule in all of signal processing, and
          it's almost suspiciously simple: when two waves occupy the same place,
          the result is their <strong>sum</strong>, point by point. Where two
          crests line up they reinforce; where a crest meets a trough they cancel.
          That's it. This is the <strong>principle of superposition</strong>.
        </p>
        <Eq>{"x(t) = x_1(t) + x_2(t)"}</Eq>
        <p>
          It sounds trivial, but everything downstream depends on it: interference,
          beats, the Fourier transform, how multiple radio stations share the air,
          even how an antenna array steers a beam. Let's feel it.
        </p>
      </Section>

      <Section title="Two waves, one sum">
        <div className="sim sim-cols">
          <Screen
            draw={draw}
            height={300}
            label="oscilloscope · sum of two sines"
            corner={
              <span className="screen-chip">
                Δf ≈ {beat.toFixed(0)} Hz
              </span>
            }
          />
          <Panel title="Two tone generator">
            <Slider label="Wave A — freq" value={f1} min={1} max={8} step={0.05}
              unit="cyc" color="var(--teal)"
              onChange={(v) => { setF1(v); live(1, "f", v); }} />
            <Slider label="Wave A — amp" value={a1} min={0} max={1}
              color="var(--teal)"
              onChange={(v) => { setA1(v); live(1, "a", v); }} />
            <Slider label="Wave B — freq" value={f2} min={1} max={8} step={0.05}
              unit="cyc" color="var(--coral)"
              onChange={(v) => { setF2(v); live(2, "f", v); }} />
            <Slider label="Wave B — amp" value={a2} min={0} max={1}
              color="var(--coral)"
              onChange={(v) => { setA2(v); live(2, "a", v); }} />
            <Slider label="Wave B — phase" value={phase2} min={0} max={TAU} step={0.01}
              color="var(--coral)"
              format={(v) => `${(v / Math.PI).toFixed(2)}π`}
              onChange={setPhase2} />
            <Toggle label="Show component waves" checked={showParts} onChange={setShowParts} />
            <Button onClick={togglePlay} variant={playing ? "ghost" : "solid"}>
              {playing ? "■ Stop" : "▶ Hear the beat"}
            </Button>
          </Panel>
        </div>
        <div className="legend">
          <span><i style={{ background: COLORS.teal }} /> Wave A</span>
          <span><i style={{ background: COLORS.coral }} /> Wave B</span>
          <span><i style={{ background: COLORS.amber }} /> A + B (the sum)</span>
        </div>
      </Section>

      <Section title="Interference: same frequency">
        <p>
          Set <strong>Wave A</strong> and <strong>Wave B</strong> to the{" "}
          <em>same</em> frequency and play with Wave B's phase:
        </p>
        <ul>
          <li>
            Phase <M>{"0"}</M> → crests align → <strong>constructive</strong>{" "}
            interference. The sum is twice as tall.
          </li>
          <li>
            Phase <M>{"\\pi"}</M> → a crest meets a trough → <strong>destructive</strong>{" "}
            interference. They cancel to a flat line.
          </li>
        </ul>
        <Callout kind="intuition">
          This single fact is why phase matters so much in radio. Two copies of
          the same signal arriving slightly out of step — say one straight from
          the antenna and one bounced off a building — can <em>add up</em> or{" "}
          <em>wipe each other out</em>. That's multipath fading: the reason your
          signal sometimes dies if you move the antenna by a few centimetres.
        </Callout>
      </Section>

      <Section title="Beats: nearly the same frequency">
        <p>
          Now make the two frequencies <em>close but not equal</em> (the default).
          The sum swells and fades, swells and fades. That slow pulsing is a{" "}
          <strong>beat</strong>, and its rate is exactly the difference of the two
          frequencies:
        </p>
        <Eq>{"f_\\text{beat} = |f_1 - f_2|"}</Eq>
        <p>
          Press <strong>Hear the beat</strong> and you'll literally hear the
          volume throb. Piano tuners use this: when two strings are slightly off,
          you hear beats; tune until the throbbing slows to a stop and the strings
          are in unison.
        </p>
        <TryThis>
          Slowly drag Wave B's frequency toward Wave A's. The beats get slower and
          slower, then freeze into steady interference at the moment the
          frequencies match. That "zero-beat" is how mixers and PLLs lock onto a
          carrier — a trick you'll meet again in the SDR chapter.
        </TryThis>
      </Section>
    </>
  );
}
