import { useRef, useState } from "react";
import { Screen } from "../components/Screen";
import { Slider, Panel, Toggle, Readout } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M, Eq } from "../components/Math";
import { COLORS } from "../lib/plot";
import { TAU } from "../lib/dsp";
import "../components/sim.css";

export default function IQSignals() {
  const [freq, setFreq] = useState(1); // can be negative
  const [onlyI, setOnlyI] = useState(false);
  const iTrail = useRef<number[]>([]);
  const qTrail = useRef<number[]>([]);

  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    ctx.fillStyle = "#0a0e16";
    ctx.fillRect(0, 0, w, h);

    const m = 14;
    const dial = Math.min(h - m * 2, w * 0.36);
    const cx = m + dial / 2;
    const cy = h / 2;
    const R = dial / 2 - 8;

    const ang = t * freq * TAU * 0.5;
    const I = Math.cos(ang);
    const Q = onlyI ? 0 : Math.sin(ang);

    // --- I/Q plane ---
    ctx.save();
    ctx.strokeStyle = "rgba(150,170,210,0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - R - 6, cy); ctx.lineTo(cx + R + 6, cy);
    ctx.moveTo(cx, cy - R - 6); ctx.lineTo(cx, cy + R + 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.strokeStyle = "rgba(150,170,210,0.16)";
    ctx.stroke();
    ctx.restore();

    // arrow to the I/Q point
    const px = cx + I * R;
    const py = cy - Q * R;
    ctx.save();
    ctx.strokeStyle = onlyI ? COLORS.muted : COLORS.amber;
    ctx.lineWidth = 2.4;
    ctx.shadowColor = onlyI ? "transparent" : COLORS.amber;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(cx, cy); ctx.lineTo(px, py);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = onlyI ? COLORS.muted : COLORS.amberSoft;
    ctx.beginPath(); ctx.arc(px, py, 4.5, 0, TAU); ctx.fill();

    // labels
    ctx.font = "10px 'IBM Plex Mono', monospace";
    ctx.fillStyle = COLORS.muted;
    ctx.textAlign = "center";
    ctx.fillText("I (cos)", cx + R - 10, cy + 14);
    ctx.fillText("Q (sin)", cx + 16, cy - R + 4);
    // direction hint
    ctx.fillStyle = freq >= 0 ? COLORS.teal : COLORS.coral;
    ctx.fillText(
      onlyI ? "ambiguous!" : freq >= 0 ? "↺ +freq" : "↻ −freq",
      cx, cy + R + 18
    );

    // --- I & Q traces on the right ---
    iTrail.current.push(I);
    qTrail.current.push(Q);
    const maxLen = 200;
    if (iTrail.current.length > maxLen) iTrail.current.shift();
    if (qTrail.current.length > maxLen) qTrail.current.shift();

    const plotX = m + dial + 26;
    const plotW = w - plotX - m;
    const half = h / 2;
    const ampH = (half - 24) / 2;
    const yI = m + 16 + ampH;
    const yQ = half + 16 + ampH;

    const drawWave = (trail: number[], yc: number, color: string, name: string) => {
      ctx.save();
      ctx.strokeStyle = "rgba(150,170,210,0.15)";
      ctx.beginPath(); ctx.moveTo(plotX, yc); ctx.lineTo(plotX + plotW, yc); ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.shadowColor = color;
      ctx.shadowBlur = 6;
      ctx.beginPath();
      const n = trail.length;
      for (let i = 0; i < n; i++) {
        const v = trail[n - 1 - i];
        const x = plotX + (i / maxLen) * plotW;
        const y = yc - v * ampH;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = "11px 'IBM Plex Mono', monospace";
      ctx.textAlign = "left";
      ctx.shadowBlur = 0;
      ctx.fillText(name, plotX + 2, yc - ampH - 4);
      ctx.restore();
    };
    drawWave(iTrail.current, yI, COLORS.amber, "I = cos(ωt)");
    drawWave(qTrail.current, yQ, onlyI ? COLORS.muted : COLORS.teal,
      onlyI ? "Q = 0 (discarded)" : "Q = sin(ωt)");
  };

  return (
    <>
      <Section title="Why every SDR hands you two streams">
        <p>
          Plug in an RTL-SDR and the samples come in <em>pairs</em>: I and Q.
          Newcomers find this baffling — why two numbers per sample? The answer is
          one of the most elegant ideas in radio, and once it clicks, the whole
          architecture of an SDR snaps into focus.
        </p>
        <p>
          <strong>I</strong> stands for <strong>in-phase</strong> and{" "}
          <strong>Q</strong> for <strong>quadrature</strong> (90° out of phase).
          Together they're the two coordinates of our spinning phasor — the real
          and imaginary parts of a complex sample:
        </p>
        <Eq>{"\\text{sample} = I + jQ = A\\,e^{j(\\omega t + \\varphi)}"}</Eq>
        <p>
          One complex number per instant captures amplitude (<M>{"A"}</M>, the
          arrow's length), phase (<M>{"\\varphi"}</M>, its angle) <em>and</em>{" "}
          which way it's spinning — all at once.
        </p>
      </Section>

      <Section title="The thing a single channel can't do: tell + from −">
        <p>
          Drag the frequency slider into negative numbers and watch the phasor
          reverse its spin. Positive frequency spins one way; negative the other.
          The I and Q waves stay the same height but their <em>timing</em> swaps —
          Q leads instead of lags.
        </p>
        <div className="sim sim-stack">
          <Screen draw={draw} height={300} label="complex baseband · I/Q" live />
          <Panel title="Complex signal">
            <div className="sim-cols" style={{ alignItems: "start" }}>
              <Slider label="Frequency (signed)" value={freq} min={-3} max={3} step={0.05}
                unit="cyc" color={freq >= 0 ? "var(--teal)" : "var(--coral)"}
                onChange={setFreq} />
              <Toggle label="Throw away Q (keep only I)" checked={onlyI} onChange={setOnlyI} />
            </div>
            <Readout label="Spin direction"
              value={onlyI ? "unknown" : freq >= 0 ? "+ (counter-cw)" : "− (clockwise)"}
              color={onlyI ? "var(--coral)" : freq >= 0 ? "var(--teal)" : "var(--coral)"} />
          </Panel>
        </div>
        <Callout kind="key" title="Now flip on “keep only I”">
          With Q discarded, the arrow collapses onto the horizontal axis — it just
          slides back and forth. A back-and-forth motion is identical whether the
          phasor was spinning left or right. <strong>You've lost the sign of the
          frequency.</strong> A signal 10 kHz above your tuned frequency and one 10
          kHz below now look <em>exactly the same</em>. That ambiguity is why one
          real channel isn't enough — and why SDRs keep both I and Q.
        </Callout>
      </Section>

      <Section title="How the radio actually produces I and Q">
        <p>
          The receiver multiplies the incoming signal by two copies of its local
          oscillator that are 90° apart — a cosine for I and a sine for Q. This{" "}
          <strong>quadrature downconversion</strong> slides the band of interest
          down to be centred on 0 Hz, where the I/Q pair can represent both sides
          of the carrier without ambiguity:
        </p>
        <Eq>{"I = x(t)\\cos(\\omega_0 t), \\qquad Q = -x(t)\\sin(\\omega_0 t)"}</Eq>
        <p>
          The result is called <strong>complex baseband</strong>. Everything your
          SDR software does — filtering, demodulating AM/FM, decoding digital
          symbols — operates on this stream of complex numbers. We'll trace the
          full path in the RF-chain and SDR-pipeline lessons.
        </p>
        <Callout kind="intuition">
          Mental picture: a real signal can only say "the field is this strong
          right now." A complex I/Q signal says "the field is this strong{" "}
          <em>and</em> it's pointing in this direction <em>and</em> rotating this
          way." That extra directional information is exactly what lets one antenna
          and one receiver pull apart the crowd of stations packed around the dial.
        </Callout>
        <TryThis>
          Leave Q on and park the frequency at 0. The arrow freezes — that's a
          signal sitting exactly at your tuning frequency (DC in baseband). Nudge
          frequency a hair positive, then a hair negative: the same tiny spin rate,
          opposite directions. Only because you kept Q can you still tell them
          apart.
        </TryThis>
      </Section>
    </>
  );
}
