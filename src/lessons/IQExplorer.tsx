import { useEffect, useMemo, useRef, useState } from "react";
import { Screen } from "../components/Screen";
import { Panel, Segmented, Slider, Button, Readout } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { COLORS, pad, plotBackground, label, Waterfall as WF } from "../lib/plot";
import { TAU, gaussian, toDb } from "../lib/dsp";
import { complexMagShifted } from "../lib/filters";
import {
  IqData, IqFormat, guessFormat, parseIq, iqStats,
} from "../lib/iqfile";
import "../components/sim.css";

const FFT = 1024;

/* A synthetic capture so the lesson is alive before any file is dropped:
   a few signals at different offsets from centre, with noise. Mimics an
   RTL-SDR grabbing a slice of band. */
function demoCapture(): IqData {
  const N = 1 << 18; // 262k samples
  const I = new Float32Array(N);
  const Q = new Float32Array(N);
  const mk = (i: number, fOff: number, amp: number, ph: number) => {
    const a = TAU * fOff * i + ph;
    return [amp * Math.cos(a), amp * Math.sin(a)] as const;
  };
  for (let i = 0; i < N; i++) {
    // strong carrier above centre, weaker one below, a slow drifting one
    let re = 0, im = 0;
    {
      const [a, b] = mk(i, 0.18, 0.7, 0); re += a; im += b;
    }
    {
      const [a, b] = mk(i, -0.27, 0.4, 1); re += a; im += b;
    }
    {
      const drift = 0.05 + 0.03 * Math.sin(i / 9000);
      const [a, b] = mk(i, drift, 0.5, 0); re += a; im += b;
    }
    // bursty packet near +0.4 that toggles
    if (Math.sin(i / 6000) > 0.5) {
      const [a, b] = mk(i, 0.4, 0.6, 0); re += a; im += b;
    }
    re += 0.12 * gaussian();
    im += 0.12 * gaussian();
    I[i] = re; Q[i] = im;
  }
  return { I, Q, count: N, format: "synthetic demo capture", sampleRate: 2_400_000, isComplex: true };
}

export default function IQExplorer() {
  const [data, setData] = useState<IqData>(() => demoCapture());
  const [fileName, setFileName] = useState("demo (generated)");
  const [forcedFmt, setForcedFmt] = useState<IqFormat | "auto">("auto");
  const [pos, setPos] = useState(0); // 0..1 position in the file
  const [speed, setSpeed] = useState(1); // blocks advanced per frame
  const [playing, setPlaying] = useState(true);
  const [view, setView] = useState<"spectrum" | "iq" | "time">("spectrum");
  const [err, setErr] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const wf = useMemo(() => new WF(FFT, 200), []);
  const cursor = useRef(0);
  const stats = useMemo(() => iqStats(data), [data]);
  const maxBlock = Math.max(0, data.count - FFT);

  useEffect(() => { wf.clear(); cursor.current = 0; setPos(0); }, [data]);

  async function loadFile(file: File) {
    try {
      setErr(null);
      const fmt = forcedFmt === "auto" ? guessFormat(file.name) : forcedFmt;
      const buf = await file.arrayBuffer();
      const parsed = parseIq(buf, fmt);
      if (parsed.count < FFT) {
        setErr(`File decoded to only ${parsed.count} samples — too short to analyze. Wrong format?`);
        return;
      }
      setData(parsed);
      setFileName(file.name);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not parse file.");
    }
  }

  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = "#06080f";
    ctx.fillRect(0, 0, w, h);

    // advance cursor
    if (playing && maxBlock > 0) {
      cursor.current += speed * (FFT / 4);
      if (cursor.current > maxBlock) cursor.current = 0;
      setPosThrottled(cursor.current / maxBlock);
    } else {
      cursor.current = Math.round(pos * maxBlock);
    }
    const start = Math.min(maxBlock, Math.max(0, Math.round(cursor.current)));

    if (view === "spectrum") drawSpectrum(ctx, w, h, start);
    else if (view === "iq") drawConstellation(ctx, w, h, start);
    else drawTime(ctx, w, h, start);
  };

  // throttle setPos so we don't thrash React state every frame
  const lastPos = useRef(0);
  function setPosThrottled(p: number) {
    if (Math.abs(p - lastPos.current) > 0.01) {
      lastPos.current = p;
      setPos(p);
    }
  }

  function drawSpectrum(ctx: CanvasRenderingContext2D, w: number, h: number, start: number) {
    const mags = complexMagShifted(data.I, data.Q, start, FFT, true);
    // normalise to dB window
    const norm = new Float32Array(mags.length);
    for (let i = 0; i < mags.length; i++) norm[i] = Math.max(0, (toDb(mags[i]) + 80) / 80);
    wf.push(norm);

    const specH = Math.round(h * 0.34);
    const sr = pad({ x: 0, y: 0, w, h: specH }, { t: 12, r: 12, b: 6, l: 36 });
    plotBackground(ctx, sr);
    // dB grid
    ctx.strokeStyle = "rgba(150,170,210,0.08)";
    for (let db = 0; db >= -80; db -= 20) {
      const y = sr.y + (-db / 80) * sr.h;
      ctx.beginPath(); ctx.moveTo(sr.x, y); ctx.lineTo(sr.x + sr.w, y); ctx.stroke();
      label(ctx, `${db}`, sr.x - 5, y, COLORS.muted, "8px 'IBM Plex Mono', monospace", "right");
    }
    // centre (DC) line
    ctx.strokeStyle = "rgba(232,99,124,0.4)";
    ctx.setLineDash([3, 4]);
    const xc = sr.x + sr.w / 2;
    ctx.beginPath(); ctx.moveTo(xc, sr.y); ctx.lineTo(xc, sr.y + sr.h); ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 1.5;
    ctx.shadowColor = COLORS.amber; ctx.shadowBlur = 5;
    ctx.beginPath();
    for (let i = 0; i < norm.length; i++) {
      const x = sr.x + (i / (norm.length - 1)) * sr.w;
      const y = sr.y + sr.h - Math.min(1, norm[i]) * sr.h;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    label(ctx, "−fs/2", sr.x + 2, sr.y + sr.h + 9, COLORS.muted, "9px 'IBM Plex Mono', monospace", "left");
    label(ctx, "DC", xc, sr.y + sr.h + 9, "rgba(232,99,124,0.8)", "9px 'IBM Plex Mono', monospace", "center");
    label(ctx, "+fs/2", sr.x + sr.w - 2, sr.y + sr.h + 9, COLORS.muted, "9px 'IBM Plex Mono', monospace", "right");

    // waterfall below
    const wfR = { x: 0, y: specH + 16, w, h: h - specH - 24 };
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(wf.canvas, wfR.x + 36, wfR.y, wfR.w - 48, wfR.h);
    ctx.strokeStyle = "rgba(120,140,180,0.2)";
    ctx.strokeRect(wfR.x + 36, wfR.y, wfR.w - 48, wfR.h);
  }

  function drawConstellation(ctx: CanvasRenderingContext2D, w: number, h: number, start: number) {
    const r = pad({ x: 0, y: 0, w, h }, 16);
    const size = Math.min(r.w, r.h);
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    const sc = (size / 2) * 0.86 / (stats.rms * 3 + 1e-6);
    ctx.strokeStyle = "rgba(150,170,210,0.18)";
    ctx.beginPath();
    ctx.moveTo(cx - size / 2, cy); ctx.lineTo(cx + size / 2, cy);
    ctx.moveTo(cx, cy - size / 2); ctx.lineTo(cx, cy + size / 2);
    ctx.stroke();
    // plot a few thousand IQ points
    const M = Math.min(3000, data.count - start);
    for (let i = 0; i < M; i++) {
      const x = cx + (data.I[start + i] - stats.meanI) * sc;
      const y = cy - (data.Q[start + i] - stats.meanQ) * sc;
      const a = 0.15 + 0.5 * (i / M);
      ctx.fillStyle = `rgba(240,168,48,${a})`;
      ctx.fillRect(x, y, 1.6, 1.6);
    }
    label(ctx, "I →", cx + size / 2 - 16, cy + 12, COLORS.muted, "10px 'IBM Plex Mono', monospace", "left");
    label(ctx, "Q ↑", cx + 8, cy - size / 2 + 8, COLORS.muted, "10px 'IBM Plex Mono', monospace", "left");
  }

  function drawTime(ctx: CanvasRenderingContext2D, w: number, h: number, start: number) {
    const r = pad({ x: 0, y: 0, w, h }, 16);
    plotBackground(ctx, r);
    const mid = r.y + r.h / 2;
    ctx.strokeStyle = "rgba(150,170,210,0.15)";
    ctx.beginPath(); ctx.moveTo(r.x, mid); ctx.lineTo(r.x + r.w, mid); ctx.stroke();
    const show = 600;
    const sc = 1 / (stats.peak + 1e-6);
    const tr = (arr: Float32Array, color: string) => {
      ctx.strokeStyle = color; ctx.lineWidth = 1.4; ctx.globalAlpha = 0.9;
      ctx.beginPath();
      for (let x = 0; x <= r.w; x++) {
        const idx = start + Math.floor((x / r.w) * show);
        const v = (arr[idx] ?? 0) * sc;
        const py = mid - v * (r.h / 2) * 0.9;
        x === 0 ? ctx.moveTo(r.x + x, py) : ctx.lineTo(r.x + x, py);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    };
    tr(data.I, COLORS.amber);
    tr(data.Q, COLORS.teal);
    label(ctx, "I", r.x + 4, r.y + 10, COLORS.amber, "11px 'IBM Plex Mono', monospace", "left");
    label(ctx, "Q", r.x + 18, r.y + 10, COLORS.teal, "11px 'IBM Plex Mono', monospace", "left");
  }

  return (
    <>
      <Section title="Bring your own signal">
        <p>
          This is where everything you've learned meets your actual gear. Drop in a
          raw IQ recording from your SDR — an <code>.iq</code>/<code>.cu8</code> from{" "}
          <code>rtl_sdr</code>, a <code>.cf32</code> from GNU Radio, a{" "}
          <code>.wav</code> from SDR# or GQRX — and explore it with the same
          instruments from the lessons: a two-sided spectrum, a live waterfall, the
          raw I/Q, and a constellation. It all runs locally; nothing uploads.
        </p>
        <p>
          A demo capture is already loaded and running so you can see what to expect.
        </p>

        <div
          className={"dropzone" + (dragging ? " over" : "")}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const f = e.dataTransfer.files[0];
            if (f) loadFile(f);
          }}
        >
          <div className="dropzone-inner">
            <span className="dropzone-icon">⤓</span>
            <div>
              <strong>Drop an IQ file here</strong>
              <span className="dropzone-sub">
                .iq · .cu8 · .cs8 · .cs16 · .cf32 · .wav  — or
                <label className="dropzone-browse">
                  &nbsp;browse
                  <input type="file" hidden accept=".iq,.cu8,.cs8,.cs16,.sc16,.cf32,.fc32,.bin,.raw,.dat,.wav"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) loadFile(f); }} />
                </label>
              </span>
            </div>
          </div>
        </div>
        {err && <p className="dropzone-err">⚠ {err}</p>}

        <div className="sim sim-cols">
          <Screen draw={draw} height={400} label={`IQ explorer · ${view}`} live={playing} />
          <Panel title="Capture">
            <div className="chip" style={{ display: "block" }}>
              <b style={{ color: "var(--teal)" }}>{fileName}</b>
              <br />{data.format}
              <br />{(data.count / 1000).toFixed(0)}k samples
              {data.sampleRate && <> · {(data.sampleRate / 1e6).toFixed(2)} MS/s</>}
            </div>
            <Segmented label="View" value={view} onChange={setView}
              options={[
                { value: "spectrum", label: "Spectrum" },
                { value: "iq", label: "I/Q" },
                { value: "time", label: "Time" },
              ]} />
            <Segmented label="Interpret as" value={forcedFmt} onChange={setForcedFmt}
              options={[
                { value: "auto", label: "Auto" },
                { value: "cu8", label: "cu8" },
                { value: "cs16", label: "cs16" },
                { value: "cf32", label: "cf32" },
              ]} />
            <div className="btn-row">
              <Button onClick={() => setPlaying((p) => !p)} variant={playing ? "ghost" : "solid"}>
                {playing ? "❚❚ Pause" : "▶ Play"}
              </Button>
            </div>
            <Slider label="Scrub position" value={pos} min={0} max={1} step={0.001}
              format={(v) => `${(v * 100).toFixed(0)}%`}
              onChange={(v) => { setPlaying(false); setPos(v); cursor.current = v * maxBlock; }} />
            <Slider label="Speed" value={speed} min={0.25} max={6} step={0.25}
              unit="×" color="var(--teal)" onChange={setSpeed} />
          </Panel>
        </div>

        <div className="readout-row">
          <Readout label="DC offset" value={stats.dcOffset.toFixed(3)}
            color={stats.dcOffset > 0.05 ? "var(--coral)" : "var(--teal)"} />
          <Readout label="RMS level" value={stats.rms.toFixed(3)} />
          <Readout label="Peak" value={stats.peak.toFixed(2)}
            color={stats.peak > 0.98 ? "var(--coral)" : "var(--amber)"} />
        </div>
      </Section>

      <Section title="What you're looking at">
        <p>
          Because an SDR delivers <strong>complex</strong> I/Q samples, the spectrum
          is <strong>two-sided</strong>: the centre line is DC — your tuned
          frequency — with real frequencies on the right and negative ones on the
          left. This is the payoff of the I/Q lesson: one antenna, yet you can tell a
          signal above your tuning from one below it. Each bump is a transmission
          offset from where you tuned.
        </p>
        <ul>
          <li><strong>Spectrum + waterfall:</strong> find signals and watch them over time.</li>
          <li><strong>I/Q view:</strong> the raw constellation — a clean ring is a single carrier, a blob is noise, structure hints at modulation.</li>
          <li><strong>Time view:</strong> the actual I (amber) and Q (teal) sample streams scrolling by.</li>
        </ul>
        <Callout kind="key" title="Two health checks every capture needs">
          The readouts flag the two classic SDR hardware artifacts:
          <strong> DC offset</strong> shows as a spike dead-centre (at DC) on the
          spectrum and an off-origin cloud in the I/Q view — many receivers leak a
          little. And if <strong>peak</strong> hits ~1.0 the capture is{" "}
          <strong>clipping</strong>: the gain was too high and the ADC railed,
          mangling everything. Good captures sit comfortably below full scale with a
          small DC offset.
        </Callout>
      </Section>

      <Section title="If the spectrum looks wrong, fix the format">
        <p>
          Raw IQ files carry no header saying what's inside, so the format is a guess
          from the extension. If a loaded file looks like garbage — a spectrum that's
          pure noise, or symmetric nonsense — you've almost certainly picked the
          wrong sample format. Use <strong>Interpret as</strong> to try another:
        </p>
        <ul>
          <li><strong>cu8</strong> — unsigned 8-bit. The RTL-SDR default (<code>rtl_sdr</code>, most <code>.bin</code>/<code>.iq</code> dumps).</li>
          <li><strong>cs16</strong> — signed 16-bit. HackRF, Airspy, SDRplay and many others.</li>
          <li><strong>cf32</strong> — 32-bit float. GNU Radio's native complex stream.</li>
        </ul>
        <Callout kind="intuition" title="Why guessing the format even works sometimes">
          Misreading cu8 as cs8 just shifts everything by a constant (a DC offset) —
          you'll still see the signals, just with a big centre spike. But misreading
          8-bit as 16-bit pairs up the wrong bytes and the whole thing dissolves into
          noise. The spectrum is your sanity check: real signals make sharp, stable
          features; a wrong format makes formless hash.
        </Callout>
        <TryThis>
          On the demo capture, switch the <strong>I/Q</strong> view on and watch the
          constellation — you'll see the superposition of several carriers tracing
          looping patterns. Then go back to <strong>Spectrum</strong> and scrub
          slowly: notice the burst near +0.4·fs blinking on and off in the waterfall,
          and one carrier slowly drifting. That drift is exactly the kind of
          oscillator wander you'd correct for when decoding a real signal.
        </TryThis>
      </Section>
    </>
  );
}
