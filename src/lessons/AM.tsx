import { useState } from "react";
import { Screen } from "../components/Screen";
import { Slider, Panel, Readout } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M, Eq } from "../components/Math";
import { COLORS, drawGrid, drawTrace, pad, plotBackground, label } from "../lib/plot";
import { TAU } from "../lib/dsp";
import "../components/sim.css";

export default function AM() {
  const [fm, setFm] = useState(1); // message cycles across window
  const [m, setM] = useState(0.6); // modulation index
  const fc = 18; // carrier cycles across window

  const over = m > 1;

  const drawTime = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    const r = pad({ x: 0, y: 0, w, h }, 16);
    plotBackground(ctx, r);
    drawGrid(ctx, r, 8, 6, true);
    const scroll = t * 0.25;
    const msg = (xn: number) => Math.sin((xn + scroll) * TAU * fm);
    const env = (xn: number) => 1 + m * msg(xn);

    // envelope (top & bottom), highlighting message
    ctx.save();
    ctx.setLineDash([4, 4]);
    drawTrace(ctx, r, (xn) => 0.9 * env(xn), COLORS.coral, { glow: false, lineWidth: 1.4, alpha: 0.9 });
    drawTrace(ctx, r, (xn) => -0.9 * env(xn), COLORS.coral, { glow: false, lineWidth: 1.4, alpha: 0.9 });
    ctx.restore();

    // modulated carrier
    drawTrace(ctx, r,
      (xn) => 0.9 * env(xn) * Math.sin((xn + scroll) * TAU * fc),
      COLORS.amber, { lineWidth: 1.8 });

    if (over) {
      label(ctx, "OVER-MODULATED — envelope crosses zero", r.x + r.w / 2, r.y + 16,
        COLORS.coral, "11px 'IBM Plex Mono', monospace", "center");
    }
  };

  const drawSpec = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const r = pad({ x: 0, y: 0, w, h }, { t: 14, r: 14, b: 26, l: 14 });
    plotBackground(ctx, r);
    ctx.strokeStyle = "rgba(150,170,210,0.18)";
    ctx.beginPath(); ctx.moveTo(r.x, r.y + r.h); ctx.lineTo(r.x + r.w, r.y + r.h); ctx.stroke();

    const center = r.x + r.w / 2;
    const scale = r.w / 60; // px per "cycle" freq unit
    const stem = (freqOffset: number, height: number, color: string, name: string) => {
      const x = center + freqOffset * scale;
      const y = r.y + r.h - height * (r.h - 10);
      ctx.save();
      ctx.strokeStyle = color; ctx.lineWidth = 3;
      ctx.shadowColor = color; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.moveTo(x, r.y + r.h); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill();
      ctx.restore();
      label(ctx, name, x, r.y + r.h + 12, COLORS.muted,
        "9px 'IBM Plex Mono', monospace", "center");
    };
    stem(0, 1, COLORS.amber, "fc");
    stem(-fm, m / 2, COLORS.teal, "fc−fm");
    stem(fm, m / 2, COLORS.teal, "fc+fm");
    label(ctx, "← lower sideband   |   upper sideband →", center, r.y + 12,
      COLORS.muted, "10px 'IBM Plex Mono', monospace", "center");
  };

  return (
    <>
      <Section title="Riding a message on a carrier's loudness">
        <p>
          A message you actually want to send — speech, music, data — is usually
          low-frequency and can't radiate efficiently from an antenna. The fix is{" "}
          <strong>modulation</strong>: let the message ride on a high-frequency{" "}
          <strong>carrier</strong> that <em>can</em> radiate. The oldest scheme,
          and the easiest to picture, is <strong>amplitude modulation</strong> —
          make the carrier louder and softer in step with the message.
        </p>
        <Eq>{"s(t) = \\big[\\,1 + m\\,\\underbrace{x(t)}_{\\text{message}}\\,\\big]\\,\\cos(2\\pi f_c t)"}</Eq>
        <p>
          The carrier wiggles fast; its <em>amplitude</em> traces the message. That
          slow outline hugging the fast carrier is the <strong>envelope</strong>,
          and it <em>is</em> your message. A simple diode-and-capacitor "envelope
          detector" — the heart of a crystal radio — recovers it with no power at
          all.
        </p>
      </Section>

      <Section title="The modulation index, m">
        <div className="sim sim-cols">
          <div className="sim-stack">
            <Screen draw={drawTime} height={220} label="time domain · AM waveform"
              corner={<span className="screen-chip" style={{ color: over ? COLORS.coral : COLORS.teal }}>
                {over ? "m > 1" : `m = ${m.toFixed(2)}`}</span>} />
            <Screen draw={drawSpec} height={160} label="spectrum · carrier + 2 sidebands" animate={false} />
          </div>
          <Panel title="AM transmitter">
            <Slider label="Message freq  fm" value={fm} min={0.5} max={3} step={0.1}
              unit="cyc" color="var(--coral)" onChange={setFm} />
            <Slider label="Modulation index  m" value={m} min={0} max={1.5} step={0.01}
              onChange={setM} />
            <div className="readout-row">
              <Readout label="Depth" value={`${(m * 100).toFixed(0)}%`}
                color={over ? "var(--coral)" : "var(--amber)"} />
              <Readout label="Bandwidth" value={`2fm`} unit="" color="var(--teal)" />
            </div>
          </Panel>
        </div>
      </Section>

      <Section title="Where did the sidebands come from?">
        <p>
          Look at the spectrum. AM doesn't produce one frequency — it produces{" "}
          <strong>three</strong>: the carrier, plus a copy of the message shifted
          up to <M>{"f_c + f_m"}</M> and another down to <M>{"f_c - f_m"}</M>. These
          mirror-image copies are the <strong>sidebands</strong>. Multiplying two
          sinusoids always does this; a trig identity spells it out:
        </p>
        <Eq>{"\\cos(\\omega_c t)\\cos(\\omega_m t) = \\tfrac12\\cos((\\omega_c{-}\\omega_m)t) + \\tfrac12\\cos((\\omega_c{+}\\omega_m)t)"}</Eq>
        <p>
          So an AM signal occupies a band <strong>twice</strong> the message's
          highest frequency — that's why an AM broadcast station is allotted ~10 kHz
          even though it only carries ~5 kHz of audio. The information lives
          entirely in the sidebands; the carrier itself carries none of it, which is
          why power-conscious modes (SSB) throw the carrier and one sideband away.
        </p>
        <Callout kind="warning" title="Don't over-modulate">
          Push <M>{"m"}</M> past 1 and the envelope tries to go negative — it folds
          over and crosses zero. The envelope detector then mangles the message
          into a buzzing, distorted mess, and the splatter spills into neighbouring
          channels. Keep <M>{"m \\le 1"}</M> (100% depth) and watch the top and
          bottom envelopes just kiss at the troughs.
        </Callout>
        <TryThis>
          Set <M>{"m = 1"}</M> exactly and watch the envelope pinch to zero at each
          message trough — that's full modulation, the most you can do cleanly. Now
          ease it to 0 and the carrier becomes a plain unmodulated tone, sidebands
          gone: no message, no information.
        </TryThis>
      </Section>
    </>
  );
}
