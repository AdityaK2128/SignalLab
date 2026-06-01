import { useRef, useState } from "react";
import { Screen } from "../components/Screen";
import { Slider, Segmented, Panel, Button } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M, Eq } from "../components/Math";
import { COLORS, drawGrid, drawTrace, pad, plotBackground } from "../lib/plot";
import { TAU, Waveform, waveAt } from "../lib/dsp";
import { Tone, ToneType } from "../lib/audio";
import "../components/sim.css";

export default function WhatIsASignal() {
  const [amp, setAmp] = useState(0.8);
  const [freq, setFreq] = useState(2); // cycles across the window
  const [phase, setPhase] = useState(0); // radians
  const [kind, setKind] = useState<Waveform>("sine");
  const [playing, setPlaying] = useState(false);
  const toneRef = useRef<Tone | null>(null);

  // map the visual frequency (cycles/screen) to an audible tone
  const audioHz = 110 * Math.pow(2, freq / 2); // a gentle musical-ish sweep

  function togglePlay() {
    if (!toneRef.current) toneRef.current = new Tone();
    const tone = toneRef.current;
    if (playing) {
      tone.stop();
      setPlaying(false);
    } else {
      tone.type = kind as ToneType;
      tone.frequency = audioHz;
      tone.volume = amp * 0.18;
      tone.start();
      setPlaying(true);
    }
  }
  function updateTone(next: Partial<{ f: number; a: number; k: Waveform }>) {
    const tone = toneRef.current;
    if (!tone || !playing) return;
    if (next.f !== undefined) tone.frequency = 110 * Math.pow(2, next.f / 2);
    if (next.a !== undefined) tone.volume = next.a * 0.18;
    if (next.k !== undefined) tone.type = next.k as ToneType;
  }

  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    const r = pad({ x: 0, y: 0, w, h }, 16);
    plotBackground(ctx, r);
    drawGrid(ctx, r, 8, 6, true);

    // a slowly scrolling time origin makes the trace feel "live"
    const scroll = t * 0.6;

    // faint reference: amplitude=1 envelope
    ctx.save();
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = "rgba(150,170,210,0.18)";
    ctx.lineWidth = 1;
    for (const sign of [-1, 1]) {
      const y = r.y + r.h / 2 - (sign * amp * r.h) / 2;
      ctx.beginPath();
      ctx.moveTo(r.x, y);
      ctx.lineTo(r.x + r.w, y);
      ctx.stroke();
    }
    ctx.restore();

    drawTrace(
      ctx,
      r,
      (xn) => amp * waveAt(kind, (xn + scroll) * TAU * freq + phase),
      COLORS.amber,
      { lineWidth: 2.6 }
    );

    // a marker dot riding the leading edge
    const xn0 = 0.0;
    const y0 = amp * waveAt(kind, (xn0 + scroll) * TAU * freq + phase);
    ctx.save();
    ctx.fillStyle = COLORS.amberSoft;
    ctx.shadowColor = COLORS.amber;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(r.x, r.y + r.h / 2 - (y0 * r.h) / 2, 4, 0, TAU);
    ctx.fill();
    ctx.restore();
  };

  return (
    <>
      <Section title="A signal is just a number that changes over time">
        <p>
          Strip away all the jargon and a <strong>signal</strong> is nothing more
          than some quantity that varies with time. The voltage at the terminals
          of a microphone. The current wiggling in an antenna. The brightness of
          a pixel. Plot that quantity against time and you get a <em>waveform</em>{" "}
          — the picture an oscilloscope draws.
        </p>
        <p>
          The most important waveform in all of radio is the humble{" "}
          <strong>sine wave</strong>, because — as we'll see in a few lessons — every
          other signal can be built out of sines. So let's get to know it
          intimately. A pure sinusoid is described by exactly three numbers:
        </p>
        <Eq>{"x(t) = A\\,\\sin\\!\\big(2\\pi f\\,t + \\varphi\\big)"}</Eq>
        <ul>
          <li>
            <strong>Amplitude</strong> <M>{"A"}</M> — how tall it is. How loud,
            how strong, how much power.
          </li>
          <li>
            <strong>Frequency</strong> <M>{"f"}</M> — how many full cycles happen
            per second, measured in <strong>hertz (Hz)</strong>. How high the
            pitch, how "fast" the wiggle.
          </li>
          <li>
            <strong>Phase</strong> <M>{"\\varphi"}</M> — where in its cycle the
            wave is at <M>{"t=0"}</M>. A horizontal shift.
          </li>
        </ul>
      </Section>

      <Section title="Build one yourself">
        <p>
          Grab the controls. Change one number at a time and watch what it does
          to the shape — and press play to hear it (best with headphones).
        </p>

        <div className="sim sim-cols">
          <Screen
            draw={draw}
            height={300}
            label="oscilloscope · time domain"
            corner={
              <span className="screen-chip">
                {playing ? "♪ playing" : "muted"}
              </span>
            }
          />
          <Panel title="Signal generator">
            <Segmented
              label="Waveform"
              value={kind}
              onChange={(k) => {
                setKind(k);
                updateTone({ k });
              }}
              options={[
                { value: "sine", label: "Sine" },
                { value: "square", label: "Sq" },
                { value: "triangle", label: "Tri" },
                { value: "sawtooth", label: "Saw" },
              ]}
            />
            <Slider
              label="Amplitude  A"
              value={amp}
              min={0}
              max={1}
              onChange={(v) => {
                setAmp(v);
                updateTone({ a: v });
              }}
            />
            <Slider
              label="Frequency  f"
              value={freq}
              min={0.5}
              max={12}
              step={0.1}
              unit="cyc"
              color="var(--teal)"
              onChange={(v) => {
                setFreq(v);
                updateTone({ f: v });
              }}
            />
            <Slider
              label="Phase  φ"
              value={phase}
              min={0}
              max={TAU}
              step={0.01}
              color="var(--coral)"
              format={(v) => `${(v / Math.PI).toFixed(2)}π`}
              onChange={setPhase}
            />
            <div className="btn-row">
              <Button onClick={togglePlay} variant={playing ? "ghost" : "solid"}>
                {playing ? "■ Stop" : "▶ Play tone"}
              </Button>
              <span className="chip">
                ≈ <b>{audioHz.toFixed(0)}</b> Hz
              </span>
            </div>
          </Panel>
        </div>

        <TryThis>
          Set the waveform to <strong>sine</strong> and slowly drag{" "}
          <strong>phase</strong> from 0 to 2π. The wave slides sideways and lands
          exactly back on itself — that's one full <M>{"2\\pi"}</M> cycle of
          phase. Now switch to <strong>square</strong> and <strong>sawtooth</strong>{" "}
          and listen: same frequency, very different timbre. That difference is{" "}
          <em>entirely</em> about which extra sine waves are hiding inside —
          the subject of the frequency-domain lesson.
        </TryThis>
      </Section>

      <Section title="Frequency, period, and why Hz matters">
        <p>
          Frequency and <strong>period</strong> are two ways of saying the same
          thing. The period <M>{"T"}</M> is how long one cycle takes; frequency is
          how many cycles fit in a second. They're reciprocals:
        </p>
        <Eq>{"f = \\frac{1}{T} \\qquad T = \\frac{1}{f}"}</Eq>
        <p>
          A 1 Hz wave repeats once per second. A 100 MHz FM station's carrier
          repeats one hundred million times per second — its period is just 10
          nanoseconds. The whole reason radio works is that we can make and detect
          oscillations that fast.
        </p>
        <Callout kind="key" title="The angular frequency ω">
          You'll constantly see <M>{"\\omega = 2\\pi f"}</M> (radians per second)
          instead of <M>{"f"}</M>. It's the same frequency, just measured in
          radians of phase per second rather than whole cycles. Using{" "}
          <M>{"\\omega"}</M> makes the calculus clean, which is why every textbook
          writes <M>{"\\sin(\\omega t)"}</M>. Don't let it intimidate you — it's
          a unit conversion, nothing more.
        </Callout>
      </Section>

      <Section title="Why sines, of all shapes?">
        <p>
          It's a fair question. The answer, which we'll earn properly later, is
          that a sine wave is the <strong>only</strong> waveform that keeps its
          shape when it passes through the kinds of systems radios are made of —
          capacitors, inductors, antennas, free space. Feed a sine into any such
          system and a sine of the same frequency comes out, only scaled and
          shifted. That special "shape-preserving" property is what makes the
          sine the natural alphabet of signals. Everything we do from here builds
          on these three numbers.
        </p>
        <Callout kind="intuition">
          Hold onto this mental model: <strong>amplitude is how much, frequency
          is how fast, phase is when.</strong> Almost every concept ahead —
          modulation, mixing, the Fourier transform, even antenna polarization —
          is really just a story about deliberately changing one of these three
          numbers and seeing what happens.
        </Callout>
      </Section>
    </>
  );
}
