import { useState } from "react";
import { Screen } from "../components/Screen";
import { Slider, Panel, Button, Readout } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M, Eq } from "../components/Math";
import { COLORS, drawGrid, drawTrace, pad, plotBackground } from "../lib/plot";
import { TAU } from "../lib/dsp";
import { getAudioContext, playBuffer } from "../lib/audio";
import "../components/sim.css";

export default function Quantization() {
  const [bits, setBits] = useState(3);
  const levels = Math.pow(2, bits);
  const snr = (6.02 * bits + 1.76).toFixed(1);

  const quantize = (v: number) => {
    // v in [-1,1] -> nearest of `levels` steps
    const step = 2 / (levels - 1);
    return Math.round((v + 1) / step) * step - 1;
  };

  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const r = pad({ x: 0, y: 0, w, h }, { t: 14, r: 14, b: 14, l: 14 });
    plotBackground(ctx, r);

    // quantization levels as faint horizontal lines
    ctx.save();
    ctx.strokeStyle = "rgba(150,170,210,0.12)";
    ctx.lineWidth = 1;
    for (let i = 0; i < levels; i++) {
      const v = -1 + (2 * i) / (levels - 1);
      const y = r.y + r.h / 2 - (v * r.h) / 2 / 1.1;
      ctx.beginPath(); ctx.moveTo(r.x, y); ctx.lineTo(r.x + r.w, y); ctx.stroke();
    }
    ctx.restore();

    const sig = (xn: number) => Math.sin(xn * TAU * 2) / 1.1;

    // original smooth wave (faint)
    drawTrace(ctx, r, sig, "rgba(150,170,210,0.5)", { glow: false, lineWidth: 1.4 });

    // quantized staircase
    ctx.save();
    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 2.4;
    ctx.shadowColor = COLORS.amber;
    ctx.shadowBlur = 7;
    ctx.beginPath();
    const steps = 400;
    let prevY = 0;
    for (let i = 0; i <= steps; i++) {
      const xn = i / steps;
      const q = quantize(Math.sin(xn * TAU * 2)) / 1.1;
      const px = r.x + xn * r.w;
      const py = r.y + r.h / 2 - (q * r.h) / 2;
      if (i === 0) { ctx.moveTo(px, py); prevY = py; }
      else { ctx.lineTo(px, prevY); ctx.lineTo(px, py); prevY = py; }
    }
    ctx.stroke();
    ctx.restore();

    // quantization error along the bottom
    ctx.save();
    ctx.strokeStyle = COLORS.coral;
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const xn = i / steps;
      const raw = Math.sin(xn * TAU * 2);
      const err = (raw - quantize(raw)) * 6; // amplified to be visible
      const px = r.x + xn * r.w;
      const py = r.y + r.h - 14 - err * 8;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  };

  function playTone() {
    const ac = getAudioContext();
    const sr = ac.sampleRate;
    const dur = 1.3;
    const buf = new Float32Array(Math.floor(sr * dur));
    for (let i = 0; i < buf.length; i++) {
      const v = Math.sin(TAU * 330 * (i / sr)) * 0.8;
      buf[i] = quantize(v) * 0.6;
    }
    playBuffer(buf, sr);
  }

  return (
    <>
      <Section title="Rounding has a price">
        <p>
          Sampling fixed <em>when</em> we measure. Quantization fixes{" "}
          <em>how precisely</em> we record each measurement. A converter can't
          store every possible value — only a fixed set of levels, set by its{" "}
          <strong>bit depth</strong>. <M>{"B"}</M> bits gives{" "}
          <M>{"2^B"}</M> levels, and every sample gets rounded to the nearest one.
        </p>
        <p>
          That rounding is the staircase below. The gap between the smooth wave and
          the staircase — the red trace — is <strong>quantization error</strong>,
          and your ear and your demodulator both hear it as noise.
        </p>
        <div className="sim sim-cols">
          <Screen draw={draw} height={290}
            label={`${bits}-bit · ${levels} levels`} animate={false} />
          <Panel title="Converter">
            <Slider label="Bit depth  B" value={bits} min={1} max={8} step={1}
              unit="bit" format={(v) => v.toFixed(0)} onChange={setBits} />
            <div className="readout-row">
              <Readout label="Levels" value={levels.toString()} />
              <Readout label="Best SNR" value={snr} unit="dB" color="var(--teal)" />
            </div>
            <Button onClick={playTone} variant="solid">▶ Hear {bits}-bit tone</Button>
            <p className="hint">Each press plays a 330 Hz tone rounded to {levels} levels.</p>
          </Panel>
        </div>
        <div className="legend">
          <span><i style={{ background: "rgba(150,170,210,0.6)" }} /> original</span>
          <span><i style={{ background: COLORS.amber }} /> quantized</span>
          <span><i style={{ background: COLORS.coral }} /> error (×6)</span>
        </div>
      </Section>

      <Section title="Each bit buys you 6 dB">
        <p>
          There's a beautifully simple rule for how clean a converter can be. Every
          extra bit halves the step size, which doubles the precision — and doubling
          a voltage ratio is about <M>{"6"}</M> dB. So the best possible
          signal-to-quantization-noise ratio is:
        </p>
        <Eq>{"\\text{SNR}_\\text{max} \\approx 6.02\\,B + 1.76 \\ \\text{dB}"}</Eq>
        <p>
          A telephone's 8 bits → ~50 dB. CD audio's 16 bits → ~98 dB. A typical
          RTL-SDR dongle quantizes to just 8 bits, which is part of why it has a
          limited <strong>dynamic range</strong> — it struggles to hear a whisper
          of a signal sitting right next to a shout.
        </p>
        <Callout kind="intuition" title="Why noise, specifically?">
          When the signal is complex and busy, the rounding error jumps around
          unpredictably from sample to sample — statistically that looks and sounds
          like random hiss spread across the spectrum. That's the price of digital:
          a fixed noise floor you can only lower by spending more bits.
        </Callout>
        <Callout kind="key" title="The clever escape: dithering & oversampling">
          Engineers cheat this limit. Adding a tiny bit of <strong>dither</strong>{" "}
          (deliberate noise) before quantizing breaks up ugly, correlated
          distortion into benign hiss. And sampling much faster than needed
          (<strong>oversampling</strong>) spreads the quantization noise over a
          wider band, so a filter can throw most of it away — trading speed for
          effective bits. Modern delta-sigma converters live on this trick.
        </Callout>
        <TryThis>
          Drop to 1 bit and play the tone — it's basically a square wave, all rasp.
          Climb to 8 bits and it's smooth. Listen to where <em>you</em> stop
          noticing the grit; that's your ear's own dynamic range talking back.
        </TryThis>
      </Section>
    </>
  );
}
