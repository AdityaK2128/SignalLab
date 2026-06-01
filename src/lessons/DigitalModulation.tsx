import { useState } from "react";
import { Screen } from "../components/Screen";
import { Panel, Segmented, Button } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M } from "../components/Math";
import { COLORS, pad, plotBackground, label } from "../lib/plot";
import { TAU } from "../lib/dsp";
import "../components/sim.css";

type Scheme = "ask" | "fsk" | "psk";

export default function DigitalModulation() {
  const [scheme, setScheme] = useState<Scheme>("psk");
  const [bits, setBits] = useState<number[]>([1, 0, 1, 1, 0, 0, 1, 0]);

  const regen = () =>
    setBits(Array.from({ length: 8 }, () => (Math.random() < 0.5 ? 0 : 1)));

  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = "#0a0e16";
    ctx.fillRect(0, 0, w, h);
    const r = pad({ x: 0, y: 0, w, h }, 14);
    const nbits = bits.length;
    const bw = r.w / nbits;
    const topH = r.h * 0.32;
    const botY = r.y + topH + 18;
    const botH = r.h - topH - 18;
    const cyc = 8; // carrier cycles per bit

    // bit boundaries
    ctx.strokeStyle = "rgba(150,170,210,0.12)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= nbits; i++) {
      const x = r.x + i * bw;
      ctx.beginPath(); ctx.moveTo(x, r.y); ctx.lineTo(x, r.y + r.h); ctx.stroke();
    }

    // --- top: the bit stream (NRZ) ---
    ctx.save();
    ctx.strokeStyle = COLORS.teal;
    ctx.lineWidth = 2.4;
    ctx.shadowColor = COLORS.teal; ctx.shadowBlur = 6;
    ctx.beginPath();
    for (let i = 0; i < nbits; i++) {
      const x0 = r.x + i * bw;
      const x1 = x0 + bw;
      const y = r.y + (bits[i] ? topH * 0.15 : topH * 0.85);
      if (i === 0) ctx.moveTo(x0, y);
      else {
        const prevY = r.y + (bits[i - 1] ? topH * 0.15 : topH * 0.85);
        ctx.lineTo(x0, prevY);
      }
      ctx.lineTo(x0, y);
      ctx.lineTo(x1, y);
    }
    ctx.stroke();
    ctx.restore();
    // bit labels
    ctx.font = "12px 'IBM Plex Mono', monospace";
    for (let i = 0; i < nbits; i++) {
      label(ctx, bits[i].toString(), r.x + i * bw + bw / 2, r.y + topH + 6,
        bits[i] ? COLORS.teal : COLORS.muted, "12px 'IBM Plex Mono', monospace", "center");
    }

    // --- bottom: modulated carrier ---
    ctx.save();
    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 1.8;
    ctx.shadowColor = COLORS.amber; ctx.shadowBlur = 6;
    ctx.beginPath();
    const cyc0 = botY + botH / 2;
    const samples = 900;
    for (let s = 0; s <= samples; s++) {
      const xn = s / samples; // 0..1 across all bits
      const bitIdx = Math.min(nbits - 1, Math.floor(xn * nbits));
      const b = bits[bitIdx];
      const phaseBase = xn * TAU * cyc * nbits;
      let v = 0;
      if (scheme === "ask") {
        v = (b ? 1 : 0.12) * Math.sin(phaseBase);
      } else if (scheme === "fsk") {
        const f = b ? cyc * 1.5 : cyc * 0.75;
        v = Math.sin(xn * TAU * f * nbits);
      } else {
        v = Math.sin(phaseBase + (b ? 0 : Math.PI));
      }
      const x = r.x + xn * r.w;
      const y = cyc0 - v * (botH / 2) * 0.85;
      s === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    label(ctx, "bits", r.x + 2, r.y + 8, COLORS.muted, "10px 'IBM Plex Mono', monospace", "left");
    label(ctx, scheme.toUpperCase() + " carrier", r.x + 2, botY + 6, COLORS.muted,
      "10px 'IBM Plex Mono', monospace", "left");
  };

  const desc: Record<Scheme, string> = {
    ask: "Amplitude-Shift Keying — bit 1 turns the carrier on, bit 0 turns it (nearly) off. The simplest of all; this is how a TV remote and cheap 433 MHz key-fobs talk (there it's called OOK, on-off keying).",
    fsk: "Frequency-Shift Keying — bit 1 sends one tone, bit 0 another. Robust against amplitude noise (like FM), used by old modems, RTTY, LoRa-style chirps and Bluetooth's basic rate.",
    psk: "Phase-Shift Keying — the carrier flips phase by 180° to mark a bit change, amplitude untouched. Far more power-efficient than ASK and the foundation of Wi-Fi, satellite and QAM.",
  };

  return (
    <>
      <Section title="From tones to bits">
        <p>
          So far the message has been smooth and analog. But almost everything
          modern — Wi-Fi, LTE, GPS, your SDR's decoded packets — sends{" "}
          <strong>bits</strong>: discrete 1s and 0s. Digital modulation is just
          analog modulation with a message that only takes a few fixed values. We
          still have the same three knobs from lesson one — amplitude, frequency,
          phase — and "keying" means switching one of them between levels to spell
          out the bits.
        </p>
        <div className="sim sim-stack">
          <Screen draw={draw} height={300} label="bit stream → keyed carrier" animate={false} />
          <Panel title="Modulator">
            <div className="sim-cols" style={{ alignItems: "center" }}>
              <Segmented label="Scheme" value={scheme} onChange={setScheme}
                options={[
                  { value: "ask", label: "ASK" },
                  { value: "fsk", label: "FSK" },
                  { value: "psk", label: "PSK" },
                ]} />
              <Button onClick={regen}>⟳ New random bits</Button>
            </div>
            <p className="hint">{desc[scheme]}</p>
          </Panel>
        </div>
        <div className="legend">
          <span><i style={{ background: COLORS.teal }} /> data bits</span>
          <span><i style={{ background: COLORS.amber }} /> modulated carrier</span>
        </div>
      </Section>

      <Section title="The three keys, side by side">
        <ul>
          <li>
            <strong>ASK</strong> keys <em>amplitude</em>. Dead simple to build, but
            wasteful and fragile — any amplitude noise or fade looks like data.
          </li>
          <li>
            <strong>FSK</strong> keys <em>frequency</em>. Constant amplitude makes
            it tough and easy to detect, at the cost of more bandwidth.
          </li>
          <li>
            <strong>PSK</strong> keys <em>phase</em>. The two states (0° and 180°)
            are as far apart as two points can be, so it's the hardest to confuse —
            the best bang-per-watt of the three.
          </li>
        </ul>
        <Callout kind="key" title="Why PSK wins, geometrically">
          Picture each possible symbol as a point on the I/Q plane from the last
          lesson. ASK puts its two points at different distances from the origin —
          close together, easy to mistake. PSK puts them on <em>opposite sides</em>{" "}
          of the origin — maximally separated for the same power. Noise has to be
          huge to push one into the other. That picture, the{" "}
          <strong>constellation</strong>, is the whole subject of the next lesson.
        </Callout>
      </Section>

      <Section title="Squeezing more bits per symbol">
        <p>
          Sending one bit per symbol (the time-slot we just drew) is slow. The next
          leap is to define <em>more than two</em> states. Use four phases instead
          of two — <strong>QPSK</strong> — and each symbol now carries{" "}
          <M>{"\\log_2 4 = 2"}</M> bits. Eight phases → 3 bits. Combine phase{" "}
          <em>and</em> amplitude and you get QAM, the workhorse that crams 6, 8, or
          10 bits into every symbol of your Wi-Fi link. More states means more data
          in the same bandwidth — until noise starts blurring them together.
        </p>
        <TryThis>
          Switch between the three schemes on the same bit pattern and watch the
          carrier closely at each bit boundary. ASK jumps in height, FSK jumps in
          pitch, PSK keeps both but snaps the wave's phase mid-stride. Hit{" "}
          <strong>New random bits</strong> a few times to see how each scheme draws
          different data.
        </TryThis>
      </Section>
    </>
  );
}
