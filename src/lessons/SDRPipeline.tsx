import { useState } from "react";
import { Screen } from "../components/Screen";
import { Section, Callout, TryThis } from "../components/Content";
import { COLORS, pad, roundRectPath } from "../lib/plot";
import { TAU } from "../lib/dsp";
import "../components/sim.css";

const STAGES = [
  {
    key: "ant", short: "Antenna", domain: "analog RF",
    title: "Antenna",
    body: "A conductor sized to the wavelength turns the passing electromagnetic wave back into a tiny RF voltage — picowatts, riding at the carrier frequency. Everything downstream is an effort to rescue the information from that whisper. (See the antenna chapter for how this conversion works.)",
  },
  {
    key: "lna", short: "LNA", domain: "analog RF",
    title: "Low-Noise Amplifier",
    body: "The signal is far too weak to digitize, so the very first active block boosts it — gently, and above all quietly. Whatever noise the LNA adds here gets amplified by everything after it, so its 'noise figure' largely sets the receiver's sensitivity. First amplifier = most important amplifier.",
  },
  {
    key: "mix", short: "Mixer × LO", domain: "analog RF",
    title: "Mixer + Local Oscillator",
    body: "The heart of tuning. Multiplying by the LO slides your chosen slice of spectrum down toward 0 Hz (zero-IF) or a low IF. Change the LO frequency and you change the station — this is the dial. Most SDR dongles do this in quadrature, producing the I and Q pair directly.",
  },
  {
    key: "lpf", short: "LPF", domain: "analog RF",
    title: "Anti-alias / channel filter",
    body: "A low-pass filter keeps only the band you care about and — crucially — removes everything above half the sample rate. Without it, those high frequencies would fold back and corrupt your samples forever (the Nyquist lesson's warning). It also rejects the image frequency.",
  },
  {
    key: "adc", short: "ADC", domain: "→ digital",
    title: "Analog-to-Digital Converter",
    body: "The bridge to software. The ADC samples the filtered signal fs times per second and rounds each one to a fixed number of bits (8 on a cheap RTL-SDR). From here on, the signal is just a stream of numbers — sampling and quantization, made real.",
  },
  {
    key: "iq", short: "I/Q stream", domain: "digital",
    title: "Complex (I/Q) baseband",
    body: "The samples arrive as complex pairs: I + jQ. This is the universal currency of SDR — a stream that carries amplitude, phase and the sign of frequency, centred on your tuned frequency. USB carries it to your computer as interleaved bytes.",
  },
  {
    key: "dsp", short: "DSP", domain: "your software",
    title: "DSP & demodulation",
    body: "Now it's all math on arrays. Filter to the exact channel, FFT for the spectrum display, then demodulate: envelope for AM, discriminator for FM, constellation slicing for QAM. The output is audio, or bits, or decoded packets — whatever the signal was carrying.",
  },
  {
    key: "you", short: "Your code", domain: "your software",
    title: "Your application",
    body: "GQRX playing FM. A script decoding ADS-B from aircraft. A notebook plotting a waterfall. This is where you live — and thanks to SDR, swapping from a broadcast receiver to a pager decoder is a change of software, not hardware.",
  },
];

export default function SDRPipeline() {
  const [sel, setSel] = useState(2);

  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    ctx.fillStyle = "#0a0e16";
    ctx.fillRect(0, 0, w, h);
    const r = pad({ x: 0, y: 0, w, h }, 16);
    const n = STAGES.length;
    const gap = 10;
    const bw = (r.w - gap * (n - 1)) / n;
    const bh = Math.min(64, r.h * 0.42);
    const by = r.y + (r.h - bh) / 2;

    // domain bands behind blocks
    const domains = [
      { label: "ANALOG RF", from: 0, to: 4, color: "rgba(70,198,192,0.06)" },
      { label: "DIGITAL", from: 4, to: 6, color: "rgba(240,168,48,0.06)" },
      { label: "SOFTWARE", from: 6, to: 8, color: "rgba(138,160,255,0.07)" },
    ];
    for (const d of domains) {
      const x0 = r.x + d.from * (bw + gap);
      const x1 = r.x + d.to * (bw + gap) - gap;
      ctx.fillStyle = d.color;
      roundRectPath(ctx, x0, r.y, x1 - x0, r.h, 10);
      ctx.fill();
      ctx.fillStyle = "rgba(180,195,225,0.4)";
      ctx.font = "9px 'IBM Plex Mono', monospace";
      ctx.textAlign = "left";
      ctx.fillText(d.label, x0 + 6, r.y + 12);
    }

    // connectors + flowing pulse
    const pulse = (t * 0.18) % 1;
    for (let i = 0; i < n; i++) {
      const x = r.x + i * (bw + gap);
      const cxMid = x + bw / 2;
      // connector to next
      if (i < n - 1) {
        const xa = x + bw, xb = x + bw + gap;
        ctx.strokeStyle = "rgba(150,170,210,0.3)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(xa, by + bh / 2); ctx.lineTo(xb, by + bh / 2);
        ctx.stroke();
      }
      const active = i === sel;
      // block
      ctx.save();
      roundRectPath(ctx, x, by, bw, bh, 9);
      ctx.fillStyle = active ? "rgba(240,168,48,0.14)" : "#121826";
      ctx.fill();
      ctx.lineWidth = active ? 2 : 1;
      ctx.strokeStyle = active ? COLORS.amber : "rgba(120,140,180,0.3)";
      if (active) { ctx.shadowColor = COLORS.amber; ctx.shadowBlur = 14; }
      ctx.stroke();
      ctx.restore();
      // label
      ctx.fillStyle = active ? COLORS.amber : COLORS.ink;
      ctx.font = "600 11px 'IBM Plex Sans', sans-serif";
      ctx.textAlign = "center";
      wrapText(ctx, STAGES[i].short, cxMid, by + bh / 2 + 3, bw - 8, 12);
      // index
      ctx.fillStyle = COLORS.muted;
      ctx.font = "9px 'IBM Plex Mono', monospace";
      ctx.fillText(String(i + 1), cxMid, by - 6);
    }

    // pulse dot traveling the whole chain
    const px = r.x + pulse * (r.w);
    ctx.save();
    ctx.fillStyle = COLORS.teal;
    ctx.shadowColor = COLORS.teal; ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(Math.min(px, r.x + r.w), by + bh / 2, 4, 0, TAU);
    ctx.fill();
    ctx.restore();
  };

  const stage = STAGES[sel];

  return (
    <>
      <Section title="The whole journey, one block at a time">
        <p>
          You now know every individual idea inside a software-defined radio — what
          a signal is, how it's modulated, how mixing tunes it, how sampling and
          I/Q turn it into numbers. This lesson assembles them into the complete
          chain a real signal travels: from a wave in the air to decoded
          information in your code. Click any block to inspect it.
        </p>
        <div className="sim sim-stack">
          <Screen draw={draw} height={170} label="RX signal chain · click a stage" live />
          <div className="stage-tabs">
            {STAGES.map((s, i) => (
              <button key={s.key}
                className={"stage-tab" + (i === sel ? " active" : "")}
                onClick={() => setSel(i)}>
                <span className="stage-tab-n">{i + 1}</span>
                {s.short}
              </button>
            ))}
          </div>
          <div className="ctl-panel">
            <div className="ctl-panel-head">
              <span className="ctl-panel-title">{stage.title}</span>
              <span className="tag">{stage.domain}</span>
            </div>
            <div className="ctl-panel-body">
              <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.65 }}>{stage.body}</p>
            </div>
          </div>
        </div>
      </Section>

      <Section title="What makes it “software” defined">
        <p>
          In an old radio, every one of those analog blocks was tuned, soldered
          hardware — an AM radio could only ever do AM. The SDR insight is to push
          the digital boundary as close to the antenna as possible: digitize early,
          then do <em>all</em> the selective, clever work — filtering, demodulation,
          decoding — in software on the I/Q stream. Change the program and the same
          hardware becomes a different radio entirely.
        </p>
        <Callout kind="key" title="A real example: your $30 dongle">
          An RTL-SDR is a mass-produced TV-tuner chip (the R820T tuner + RTL2832U).
          The tuner is the LNA + mixer + filter; the RTL2832U is the ADC and USB
          interface, streaming 8-bit I/Q at up to ~2.4 million samples/second. Every
          other block in this diagram — the demodulators, the waterfall, the
          decoders — is just code running on your laptop.
        </Callout>
      </Section>

      <Section title="Transmit is the same chain, reversed">
        <p>
          To send rather than receive, run the diagram right-to-left: your software
          generates I/Q samples, a DAC turns them into an analog waveform, a mixer
          upconverts them to the carrier, a power amplifier (the loud cousin of the
          LNA) drives the antenna, and the antenna launches the wave. Same physics,
          same math, opposite direction. Which brings us to the one block we've
          treated as a black box all along — the antenna itself.
        </p>
        <TryThis>
          Walk the stages 1 → 8 in order and narrate the signal's life out loud: "a
          wave hits the antenna, gets amplified quietly, mixed down by the LO,
          filtered, sampled into bits, packaged as I/Q, demodulated in software,
          and handed to my app." If every step makes sense, you understand an SDR
          better than most people who own one.
        </TryThis>
      </Section>
    </>
  );
}

function wrapText(
  ctx: CanvasRenderingContext2D, text: string, x: number, y: number,
  maxW: number, lh: number
) {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line); line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  const startY = y - ((lines.length - 1) * lh) / 2;
  lines.forEach((l, i) => ctx.fillText(l, x, startY + i * lh));
}
