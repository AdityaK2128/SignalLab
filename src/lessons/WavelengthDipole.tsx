import { useState } from "react";
import { Screen } from "../components/Screen";
import { Slider, Panel, Readout } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M, Eq } from "../components/Math";
import { COLORS, pad } from "../lib/plot";
import { TAU } from "../lib/dsp";
import "../components/sim.css";

const C = 3e8;

const BANDS = [
  { name: "AM broadcast", hz: 1e6 },
  { name: "Shortwave", hz: 10e6 },
  { name: "6m ham", hz: 50e6 },
  { name: "FM / VHF", hz: 100e6 },
  { name: "ADS-B (aircraft)", hz: 1090e6 },
  { name: "GPS L1", hz: 1575e6 },
  { name: "Wi-Fi 2.4 GHz", hz: 2450e6 },
  { name: "Wi-Fi 5 GHz", hz: 5500e6 },
];

export default function WavelengthDipole() {
  const [hz, setHz] = useState(100e6);
  const lambda = C / hz;
  const half = lambda / 2;
  const quarter = lambda / 4;

  // log-frequency slider: 0..1 -> 0.5 MHz .. 6 GHz
  const loE = Math.log10(0.5e6), hiE = Math.log10(6e9);
  const sliderVal = (Math.log10(hz) - loE) / (hiE - loE);
  const setSlider = (v: number) => setHz(Math.pow(10, loE + v * (hiE - loE)));

  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    ctx.fillStyle = "#0a0e16";
    ctx.fillRect(0, 0, w, h);
    const r = pad({ x: 0, y: 0, w, h }, 24);
    const cy = r.y + r.h * 0.62;
    const span = r.w * 0.82;
    const xL = r.x + (r.w - span) / 2;
    const xR = xL + span;
    const cx = (xL + xR) / 2;
    const gap = 10;

    // the two dipole arms
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(xL, cy); ctx.lineTo(cx - gap, cy);
    ctx.moveTo(cx + gap, cy); ctx.lineTo(xR, cy);
    ctx.stroke();

    // feed point
    ctx.fillStyle = COLORS.coral;
    ctx.beginPath(); ctx.arc(cx, cy, 4, 0, TAU); ctx.fill();
    ctx.font = "10px 'IBM Plex Mono', monospace";
    ctx.fillStyle = COLORS.muted; ctx.textAlign = "center";
    ctx.fillText("feed", cx, cy + 18);

    // current standing wave: half-sine, max at center, zero at ends, oscillating
    const osc = Math.sin(t * 3);
    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 2;
    ctx.shadowColor = COLORS.amber; ctx.shadowBlur = 8;
    ctx.beginPath();
    for (let x = xL; x <= xR; x += 2) {
      const u = (x - xL) / span; // 0..1
      const env = Math.sin(u * Math.PI); // half sine
      const y = cy - env * osc * (r.h * 0.22);
      x === xL ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    // dimension line for λ/2
    ctx.strokeStyle = "rgba(150,170,210,0.5)";
    ctx.lineWidth = 1;
    const dy = cy + r.h * 0.16;
    ctx.beginPath();
    ctx.moveTo(xL, cy + 6); ctx.lineTo(xL, dy + 6);
    ctx.moveTo(xR, cy + 6); ctx.lineTo(xR, dy + 6);
    ctx.moveTo(xL, dy); ctx.lineTo(xR, dy);
    ctx.stroke();
    // arrow ticks
    ctx.fillStyle = "rgba(150,170,210,0.5)";
    [xL, xR].forEach((x, i) => {
      const dir = i === 0 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(x, dy); ctx.lineTo(x + dir * 7, dy - 3); ctx.lineTo(x + dir * 7, dy + 3);
      ctx.closePath(); ctx.fill();
    });
    ctx.fillStyle = COLORS.teal; ctx.textAlign = "center";
    ctx.font = "12px 'IBM Plex Mono', monospace";
    ctx.fillText(`half-wave dipole  =  λ/2  =  ${fmtLen(half)}`, cx, dy + 20);

    // labels
    ctx.fillStyle = COLORS.amber; ctx.textAlign = "left";
    ctx.font = "11px 'IBM Plex Mono', monospace";
    ctx.fillText("current (max at centre, zero at tips)", xL, r.y + 16);
  };

  return (
    <>
      <Section title="Why antennas are the size they are">
        <p>
          Ever wondered why an AM tower is a skyscraper but your phone's Wi-Fi
          antenna is a speck? It comes straight from the last lesson's relationship,{" "}
          <M>{"\\lambda = c/f"}</M>. An antenna works best when its size is matched
          to the <strong>wavelength</strong> of the signal — and wavelength is set
          entirely by frequency.
        </p>
        <p>
          The most fundamental resonant antenna is the <strong>half-wave dipole</strong>:
          a straight conductor exactly half a wavelength long, fed in the middle.
          At that length the antenna <em>resonates</em> — current sloshes back and
          forth along it most willingly, like a guitar string tuned to pitch,
          radiating efficiently instead of just reflecting power back at the
          transmitter.
        </p>
        <Eq>{"L_{\\lambda/2} = \\frac{\\lambda}{2} = \\frac{c}{2f}"}</Eq>
      </Section>

      <Section title="Tune the frequency, watch the antenna resize">
        <div className="sim sim-cols">
          <Screen draw={draw} height={250} label="half-wave dipole · current standing wave" live />
          <Panel title="Frequency">
            <Slider label="Frequency" value={sliderVal} min={0} max={1} step={0.001}
              format={() => fmtHz(hz)} onChange={setSlider} />
            <div className="readout-row">
              <Readout label="Wavelength λ" value={fmtLen(lambda)} color="var(--teal)" />
              <Readout label="Dipole λ/2" value={fmtLen(half)} />
            </div>
            <Readout label="Quarter-wave (whip / monopole) λ/4" value={fmtLen(quarter)}
              color="var(--coral)" />
            <div className="band-row">
              {BANDS.map((b) => (
                <button key={b.name}
                  className={"band-chip" + (Math.abs(b.hz - hz) / hz < 0.02 ? " active" : "")}
                  onClick={() => setHz(b.hz)}>
                  {b.name}
                  <small>{fmtHz(b.hz)} · λ/2 = {fmtLen(b.hz ? C / b.hz / 2 : 0)}</small>
                </button>
              ))}
            </div>
          </Panel>
        </div>
      </Section>

      <Section title="A feel for the numbers">
        <p>
          Click through the bands and the pattern jumps out. AM at 1 MHz needs a{" "}
          <em>150-metre</em> half-wave dipole — impossible, which is why AM stations
          use giant towers as quarter-wave monopoles against the ground, and why
          your portable radio cheats with a ferrite loop instead. FM at 100 MHz
          wants ~1.5 m — that's the telescoping whip on a stereo. Wi-Fi at 2.4 GHz
          needs just ~6 cm, small enough to hide inside a laptop lid.
        </p>
        <Callout kind="key" title="The quarter-wave shortcut">
          You can halve the size with a <strong>monopole</strong>: a single
          quarter-wave element working against a ground plane (the car body, the
          PCB, the Earth), which "mirrors" it into a virtual half-wave. That's the
          stubby antenna on a car roof and the trace antenna in your phone. Same
          physics, half the metal.
        </Callout>
        <Callout kind="intuition" title="Why length = current pattern">
          The amber curve is the current's standing wave. On a half-wave dipole
          exactly one half-cycle fits: current is largest at the feed and falls to
          zero at the open tips (it has nowhere to flow). That neat fit is what
          "resonant" means — and feeding it at the high-current centre is why the
          dipole's feed impedance is a convenient ~73 Ω, an easy match to coax.
        </Callout>
        <TryThis>
          Slide slowly from AM up to Wi-Fi and watch the dimension readout collapse
          from hundreds of metres to centimetres. Then think about your own gear:
          the RTL-SDR's little telescopic antenna is adjustable precisely so you can
          set it to λ/4 for whatever band you're chasing.
        </TryThis>
      </Section>
    </>
  );
}

function fmtLen(m: number): string {
  if (m >= 1000) return `${(m / 1000).toFixed(2)} km`;
  if (m >= 1) return `${m.toFixed(2)} m`;
  if (m >= 0.01) return `${(m * 100).toFixed(1)} cm`;
  return `${(m * 1000).toFixed(1)} mm`;
}
function fmtHz(hz: number): string {
  if (hz >= 1e9) return `${(hz / 1e9).toFixed(2)} GHz`;
  if (hz >= 1e6) return `${(hz / 1e6).toFixed(1)} MHz`;
  if (hz >= 1e3) return `${(hz / 1e3).toFixed(0)} kHz`;
  return `${hz.toFixed(0)} Hz`;
}
