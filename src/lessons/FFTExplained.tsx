import { useMemo, useState } from "react";
import { Screen } from "../components/Screen";
import { Panel, Slider, Button, Readout } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M, Eq } from "../components/Math";
import { COLORS, pad, plotBackground, label } from "../lib/plot";
import { TAU } from "../lib/dsp";
import { naiveDFTMag, dftOps, fftOps } from "../lib/fourier";
import { fft } from "../lib/dsp";
import "../components/sim.css";

export default function FFTExplained() {
  const [logN, setLogN] = useState(10); // N = 2^logN
  const N = 1 << logN;
  const [race, setRace] = useState<null | {
    dftMs: number; fftMs: number; N: number;
  }>(null);
  const [racing, setRacing] = useState(false);

  const dOps = dftOps(N);
  const fOps = fftOps(N);
  const speedup = dOps / fOps;

  // ---- the N^2 vs N log N growth curves ----
  const drawGrowth = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const r = pad({ x: 0, y: 0, w, h }, { t: 16, r: 14, b: 24, l: 40 });
    plotBackground(ctx, r);

    const maxLogN = 16;
    const maxOps = dftOps(1 << maxLogN); // N^2 dominates the top
    const yLog = (ops: number) =>
      r.y + r.h - (Math.log10(Math.max(1, ops)) / Math.log10(maxOps)) * r.h;
    const xFor = (ln: number) => r.x + ((ln - 4) / (maxLogN - 4)) * r.w;

    // grid + y labels (log decades)
    ctx.strokeStyle = "rgba(150,170,210,0.08)";
    ctx.fillStyle = COLORS.muted;
    ctx.font = "9px 'IBM Plex Mono', monospace";
    ctx.textAlign = "right";
    for (let d = 0; d <= 9; d += 3) {
      const y = r.y + r.h - (d / Math.log10(maxOps)) * r.h;
      ctx.beginPath(); ctx.moveTo(r.x, y); ctx.lineTo(r.x + r.w, y); ctx.stroke();
      ctx.fillText(`10^${d}`, r.x - 5, y + 3);
    }

    const curve = (fn: (n: number) => number, color: string) => {
      ctx.strokeStyle = color; ctx.lineWidth = 2.2;
      ctx.shadowColor = color; ctx.shadowBlur = 5;
      ctx.beginPath();
      for (let ln = 4; ln <= maxLogN; ln += 0.25) {
        const n = Math.pow(2, ln);
        const x = xFor(ln);
        const y = yLog(fn(n));
        ln === 4 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    };
    curve(dftOps, COLORS.coral);
    curve(fftOps, COLORS.teal);

    // current-N markers
    const mark = (ops: number, color: string) => {
      const x = xFor(logN);
      const y = yLog(ops);
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fill();
    };
    mark(dOps, COLORS.coral);
    mark(fOps, COLORS.teal);
    ctx.strokeStyle = "rgba(150,170,210,0.3)";
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(xFor(logN), r.y); ctx.lineTo(xFor(logN), r.y + r.h); ctx.stroke();
    ctx.setLineDash([]);

    // x labels
    ctx.fillStyle = COLORS.muted; ctx.textAlign = "center";
    for (let ln = 6; ln <= 16; ln += 2) {
      label(ctx, `2^${ln}`, xFor(ln), r.y + r.h + 12, COLORS.muted,
        "9px 'IBM Plex Mono', monospace", "center");
    }
    label(ctx, "N (points) →", r.x + r.w - 4, r.y + r.h + 12, COLORS.muted,
      "9px 'IBM Plex Mono', monospace", "right");
    // legend
    label(ctx, "■ DFT  ~N²", r.x + 46, r.y + 10, COLORS.coral, "10px 'IBM Plex Mono', monospace", "left");
    label(ctx, "■ FFT  ~N·log₂N", r.x + 130, r.y + 10, COLORS.teal, "10px 'IBM Plex Mono', monospace", "left");
  };

  // ---- the butterfly: split even/odd recursion tree ----
  const drawButterfly = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = "#0a0e16";
    ctx.fillRect(0, 0, w, h);
    const r = pad({ x: 0, y: 0, w, h }, 14);
    const levels = 4; // show splitting 16 → 8 → 4 → 2 → 1
    const levelH = r.h / levels;
    for (let lvl = 0; lvl < levels; lvl++) {
      const groups = 1 << lvl; // number of boxes at this level
      const size = 16 >> lvl; // size of each
      const y = r.y + lvl * levelH + 14;
      const boxW = r.w / groups;
      for (let g = 0; g < groups; g++) {
        const cx = r.x + g * boxW + boxW / 2;
        const bw = Math.min(boxW - 10, 120);
        // box
        ctx.fillStyle = lvl === levels - 1 ? "rgba(240,168,48,0.16)" : "rgba(70,198,192,0.08)";
        ctx.strokeStyle = lvl === levels - 1 ? COLORS.amber : "rgba(70,198,192,0.5)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.rect(cx - bw / 2, y - 10, bw, 20);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = lvl === levels - 1 ? COLORS.amberSoft : COLORS.tealSoft;
        ctx.font = "10px 'IBM Plex Mono', monospace";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(size === 1 ? "1 pt" : `${size} pts`, cx, y);
        // connectors to children (even/odd split)
        if (lvl < levels - 1) {
          const childW = r.w / (groups * 2);
          for (const cgi of [0, 1]) {
            const childCx = r.x + (g * 2 + cgi) * childW + childW / 2;
            ctx.strokeStyle = cgi === 0 ? "rgba(122,220,214,0.4)" : "rgba(240,168,48,0.35)";
            ctx.beginPath();
            ctx.moveTo(cx, y + 10);
            ctx.lineTo(childCx, y + levelH - 24);
            ctx.stroke();
          }
        }
      }
    }
    label(ctx, "split into EVEN / ODD samples, recursively", r.x + 4, r.y + 4,
      COLORS.muted, "10px 'IBM Plex Mono', monospace", "left");
  };

  async function runRace() {
    setRacing(true);
    setRace(null);
    // build a test signal
    const sig = new Float32Array(N);
    for (let i = 0; i < N; i++) sig[i] = Math.sin(TAU * 20 * i / N) + 0.5 * Math.random();

    await new Promise((res) => setTimeout(res, 30)); // let UI paint "racing…"

    // time the naive DFT (cap N so the page never locks up)
    const dftN = Math.min(N, 4096);
    const dftSig = sig.subarray(0, dftN);
    let t0 = performance.now();
    naiveDFTMag(dftSig);
    let dftMs = performance.now() - t0;
    // scale the measured DFT time up to the full N by the N^2 ratio (estimate)
    dftMs *= (N / dftN) * (N / dftN);

    // time the FFT for real
    const re = new Float32Array(sig);
    const im = new Float32Array(N);
    t0 = performance.now();
    fft(re, im);
    const fftMs = performance.now() - t0;

    setRace({ dftMs, fftMs, N });
    setRacing(false);
  }

  const fmtMs = (ms: number) =>
    ms < 1 ? `${(ms * 1000).toFixed(0)} µs`
      : ms < 1000 ? `${ms.toFixed(1)} ms`
      : ms < 60000 ? `${(ms / 1000).toFixed(1)} s`
      : `${(ms / 60000).toFixed(1)} min`;

  return (
    <>
      <Section title="The algorithm that runs the modern world">
        <p>
          The Fourier transform is everywhere — every spectrum, every waterfall,
          your phone's audio, MP3s, JPEGs, MRI scanners, 5G. But the{" "}
          <em>definition</em> of the discrete Fourier transform is brutally slow.
          What makes it practical is one of the most important algorithms ever
          written: the <strong>Fast Fourier Transform</strong>. Let's see why it's
          fast — and why that speed matters.
        </p>
        <p>
          The straightforward <strong>DFT</strong> computes each of <M>{"N"}</M>{" "}
          output frequencies by summing over all <M>{"N"}</M> input samples. That's{" "}
          <M>{"N \\times N = N^2"}</M> multiply-adds. Double the data and the work
          <em>quadruples</em>. For the millions of samples an SDR spits out per
          second, <M>{"N^2"}</M> is hopeless.
        </p>
        <Eq>{"X_k = \\sum_{n=0}^{N-1} x_n\\, e^{-2\\pi i k n / N} \\quad\\Rightarrow\\quad N^2 \\text{ operations}"}</Eq>
      </Section>

      <Section title="Divide and conquer: the one trick">
        <p>
          In 1965 Cooley and Tukey popularised the escape (Gauss had it in 1805!).
          The insight: <strong>split the samples into even-indexed and odd-indexed
          halves</strong>. The DFT of the whole turns out to be a simple combination
          of the DFTs of those two halves. Each half is itself split again, and
          again, until you're left with trivial 1-point transforms.
        </p>
        <div className="sim sim-stack">
          <Screen draw={drawButterfly} height={210} animate={false} label="recursive even/odd splitting" />
        </div>
        <p>
          Because you can halve <M>{"N"}</M> only <M>{"\\log_2 N"}</M> times, and
          each level of recombination costs <M>{"N"}</M> work, the whole thing runs
          in <M>{"N\\log_2 N"}</M> instead of <M>{"N^2"}</M>. That single change in
          growth rate is the difference between "instant" and "impossible".
        </p>
        <Eq>{"N^2 \\;\\longrightarrow\\; N\\log_2 N"}</Eq>
        <Callout kind="key" title="The butterfly">
          Each recombination step pairs up two values, multiplies one by a phase
          factor (a "twiddle"), then forms their sum and difference. Drawn out, the
          crossing lines look like a butterfly — hence the name. The whole FFT is
          just a few thousand butterflies flapping in the right order. The real,
          working FFT powering every spectrum in this site is exactly this, in{" "}
          <code>src/lib/dsp.ts</code>.
        </Callout>
      </Section>

      <Section title="See the gap explode">
        <p>
          The two curves below are <M>{"N^2"}</M> (DFT, coral) and{" "}
          <M>{"N\\log_2 N"}</M> (FFT, teal) on a logarithmic axis. Slide{" "}
          <M>{"N"}</M> upward and watch them tear apart. At small sizes they're
          close; by a million points the FFT is doing tens of thousands of times
          less work.
        </p>
        <div className="sim sim-cols">
          <Screen draw={drawGrowth} height={260} animate={false} label="operation count (log scale)" />
          <Panel title="Problem size">
            <Slider label="N = 2^k" value={logN} min={6} max={16} step={1}
              format={(v) => `2^${v} = ${(1 << v).toLocaleString()}`}
              onChange={(v) => { setLogN(v); setRace(null); }} />
            <div className="readout-row">
              <Readout label="DFT ops  N²" value={fmtBig(dOps)} color="var(--coral)" />
              <Readout label="FFT ops  N·log₂N" value={fmtBig(fOps)} color="var(--teal)" />
            </div>
            <Readout label="FFT speed-up" value={`${fmtBig(speedup)}×`} />
          </Panel>
        </div>
      </Section>

      <Section title="Race them on your actual machine">
        <p>
          Numbers are abstract — let's <em>feel</em> it. Press the button and your
          browser will run a real FFT on <M>{"N"}</M> points, time it, and compare
          against the naive DFT (estimated from a capped run so the page survives).
        </p>
        <div className="sim sim-stack">
          <Panel title="Benchmark">
            <div className="btn-row">
              <Button onClick={runRace} variant="solid">
                {racing ? "racing…" : `▶ Race at N = ${N.toLocaleString()}`}
              </Button>
            </div>
            {race && (
              <div className="readout-row">
                <Readout label="naive DFT (est.)" value={fmtMs(race.dftMs)} color="var(--coral)" />
                <Readout label="FFT (measured)" value={fmtMs(race.fftMs)} color="var(--teal)" />
                <Readout label="FFT faster by"
                  value={`${fmtBig(race.dftMs / Math.max(race.fftMs, 1e-3))}×`} />
              </div>
            )}
            <p className="hint">
              The FFT time is genuinely measured. The DFT time is extrapolated from a
              capped run via its N² scaling — running the full naive DFT at large N
              could freeze the tab for minutes, which is rather the point.
            </p>
          </Panel>
        </div>
        <Callout kind="intuition" title="Why you should care as an SDR user">
          An RTL-SDR streams ~2.4 million complex samples per second. To show you a
          live waterfall, your computer must transform that flood in real time. With
          an <M>{"N^2"}</M> DFT, a single 1-million-point transform would be{" "}
          <M>{"10^{12}"}</M> operations — minutes of compute for one frame. The FFT
          turns it into <M>{"\\sim 2\\times10^7"}</M> — a couple of milliseconds.
          Real-time spectral analysis simply does not exist without this algorithm.
        </Callout>
        <TryThis>
          Crank <M>{"N"}</M> to <strong>2¹⁶ = 65,536</strong> and race. The FFT
          stays in the low milliseconds while the estimated DFT balloons into
          seconds. Then think about the growth curves: every time you double{" "}
          <M>{"N"}</M>, the DFT bar roughly quadruples but the FFT bar barely
          nudges. That's <M>{"N\\log N"}</M> quietly winning.
        </TryThis>
      </Section>
    </>
  );
}

function fmtBig(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
  return n.toFixed(0);
}
