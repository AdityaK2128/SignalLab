import { useEffect, useRef, useState } from "react";
import { Screen } from "../components/Screen";
import { Slider, Panel, Segmented, Toggle, Button } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { COLORS, drawGrid, pad, plotBackground, label } from "../lib/plot";
import { TAU, magnitudeSpectrum, gaussian, toDb } from "../lib/dsp";
import { getAudioContext } from "../lib/audio";
import "../components/sim.css";

const SR = 8000; // synthesis sample rate
const N = 1024; // FFT size

export default function SpectrumAnalyzer() {
  const [mode, setMode] = useState<"synth" | "mic">("synth");
  const [f1, setF1] = useState(700);
  const [f2, setF2] = useState(1500);
  const [tone2On, setTone2On] = useState(true);
  const [noise, setNoise] = useState(0.05);
  const [logFreq, setLogFreq] = useState(false);
  const [micState, setMicState] = useState<"off" | "asking" | "on" | "denied">("off");

  const mic = useRef<{
    analyser: AnalyserNode;
    time: Uint8Array<ArrayBuffer>;
    freq: Uint8Array<ArrayBuffer>;
    stream: MediaStream;
  } | null>(null);

  // clean up mic on unmount / mode change
  useEffect(() => {
    return () => stopMic();
  }, []);
  useEffect(() => {
    if (mode === "synth") stopMic();
  }, [mode]);

  function stopMic() {
    if (mic.current) {
      mic.current.stream.getTracks().forEach((t) => t.stop());
      mic.current = null;
    }
    setMicState("off");
  }

  async function startMic() {
    try {
      setMicState("asking");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ac = getAudioContext();
      const src = ac.createMediaStreamSource(stream);
      const analyser = ac.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.6;
      src.connect(analyser);
      mic.current = {
        analyser,
        time: new Uint8Array(analyser.fftSize),
        freq: new Uint8Array(analyser.frequencyBinCount),
        stream,
      };
      setMicState("on");
    } catch {
      setMicState("denied");
    }
  }

  // ---- synth: build one buffer and its spectrum ----
  function synthBuffer(t: number): Float32Array {
    const buf = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const tt = i / SR;
      let s = 0.6 * Math.sin(TAU * f1 * tt);
      if (tone2On) s += 0.45 * Math.sin(TAU * f2 * tt + 0.5);
      s += noise * gaussian();
      buf[i] = s;
    }
    return buf;
  }

  const drawTime = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    const r = pad({ x: 0, y: 0, w, h }, 14);
    plotBackground(ctx, r);
    drawGrid(ctx, r, 10, 4, true);
    ctx.save();
    ctx.strokeStyle = COLORS.teal;
    ctx.lineWidth = 1.8;
    ctx.shadowColor = COLORS.teal;
    ctx.shadowBlur = 6;
    ctx.beginPath();
    if (mode === "mic" && mic.current) {
      const { analyser, time } = mic.current;
      analyser.getByteTimeDomainData(time);
      const step = time.length / r.w;
      for (let x = 0; x < r.w; x++) {
        const v = (time[Math.floor(x * step)] - 128) / 128;
        const px = r.x + x;
        const py = r.y + r.h / 2 - v * (r.h / 2) * 0.9;
        x === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
    } else {
      const buf = synthBuffer(t);
      const show = 240; // samples
      for (let x = 0; x <= r.w; x++) {
        const idx = Math.floor((x / r.w) * show);
        const v = buf[idx];
        const px = r.x + x;
        const py = r.y + r.h / 2 - v * (r.h / 2) * 0.55;
        x === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
    }
    ctx.stroke();
    ctx.restore();
  };

  const peakRef = useRef<Float32Array | null>(null);

  const drawSpec = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    const r = pad({ x: 0, y: 0, w, h }, { t: 14, r: 14, b: 26, l: 38 });
    plotBackground(ctx, r);

    // dB grid
    ctx.save();
    ctx.strokeStyle = "rgba(150,170,210,0.10)";
    ctx.fillStyle = COLORS.muted;
    ctx.font = "9px 'IBM Plex Mono', monospace";
    ctx.textAlign = "right";
    for (let db = 0; db >= -80; db -= 20) {
      const y = r.y + (-db / 80) * r.h;
      ctx.beginPath(); ctx.moveTo(r.x, y); ctx.lineTo(r.x + r.w, y); ctx.stroke();
      ctx.fillText(`${db}`, r.x - 6, y + 3);
    }
    ctx.restore();

    let mags: Float32Array;
    let binHz: number;
    if (mode === "mic" && mic.current) {
      const { analyser, freq } = mic.current;
      analyser.getByteFrequencyData(freq);
      mags = new Float32Array(freq.length);
      for (let i = 0; i < freq.length; i++) mags[i] = freq[i] / 255; // 0..1 (already log-ish)
      binHz = getAudioContext().sampleRate / analyser.fftSize;
    } else {
      const spec = magnitudeSpectrum(synthBuffer(t), true);
      mags = new Float32Array(spec.length);
      for (let i = 0; i < spec.length; i++) {
        // to normalised 0..1 over an 80 dB window
        const db = toDb(spec[i]);
        mags[i] = Math.max(0, (db + 80) / 80);
      }
      binHz = SR / N;
    }

    // peak hold
    if (!peakRef.current || peakRef.current.length !== mags.length) {
      peakRef.current = new Float32Array(mags.length);
    }
    const peak = peakRef.current;
    for (let i = 0; i < mags.length; i++) {
      peak[i] = Math.max(mags[i], peak[i] - 0.004);
    }

    const nyquist = mags.length * binHz;
    const xFor = (hz: number) => {
      if (logFreq) {
        const lo = Math.log10(50), hi = Math.log10(nyquist);
        return r.x + ((Math.log10(Math.max(50, hz)) - lo) / (hi - lo)) * r.w;
      }
      return r.x + (hz / nyquist) * r.w;
    };

    // filled spectrum
    ctx.save();
    const grad = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
    grad.addColorStop(0, "rgba(240,168,48,0.55)");
    grad.addColorStop(1, "rgba(240,168,48,0.02)");
    ctx.beginPath();
    ctx.moveTo(r.x, r.y + r.h);
    for (let i = 1; i < mags.length; i++) {
      const x = xFor(i * binHz);
      const y = r.y + r.h - mags[i] * r.h;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(r.x + r.w, r.y + r.h);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    // outline
    ctx.beginPath();
    for (let i = 1; i < mags.length; i++) {
      const x = xFor(i * binHz);
      const y = r.y + r.h - mags[i] * r.h;
      i === 1 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 1.6;
    ctx.shadowColor = COLORS.amber;
    ctx.shadowBlur = 6;
    ctx.stroke();
    ctx.restore();

    // peak-hold line
    ctx.save();
    ctx.strokeStyle = "rgba(122,220,214,0.7)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < peak.length; i++) {
      const x = xFor(i * binHz);
      const y = r.y + r.h - peak[i] * r.h;
      i === 1 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    // frequency axis ticks
    ctx.fillStyle = COLORS.muted;
    ctx.font = "9px 'IBM Plex Mono', monospace";
    ctx.textAlign = "center";
    const ticks = logFreq ? [100, 300, 1000, 3000] : [1000, 2000, 3000, 4000];
    for (const f of ticks) {
      if (f > nyquist) continue;
      const x = xFor(f);
      ctx.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, x, r.y + r.h + 12);
    }
    label(ctx, "Hz", r.x + r.w, r.y + r.h + 12, COLORS.muted,
      "9px 'IBM Plex Mono', monospace", "right");
    label(ctx, "dB", r.x - 30, r.y + 6, COLORS.muted,
      "9px 'IBM Plex Mono', monospace", "left");
  };

  return (
    <>
      <Section title="The instrument you'll live inside">
        <p>
          Open any SDR program — SDR#, GQRX, SDRangel — and the view that
          dominates the screen is the <strong>spectrum</strong>: power versus
          frequency, updating live. Learn to read it and the invisible radio world
          becomes legible. Each bump is a transmission; its position is the
          frequency, its height is the strength.
        </p>
        <p>
          The display below runs a genuine FFT — the same Cooley–Tukey algorithm
          from the last lesson — every single frame. Design a signal with the
          sliders, or point it at your microphone and watch your own voice.
        </p>
      </Section>

      <Section title="A working analyzer">
        <div className="sim sim-cols">
          <div className="sim-stack">
            <Screen draw={drawTime} height={150} label="time domain" live={mode === "mic"} />
            <Screen draw={drawSpec} height={250} label="spectrum · FFT magnitude (dB)"
              live={mode === "mic"} />
          </div>
          <Panel title="Source">
            <Segmented value={mode} onChange={setMode}
              options={[
                { value: "synth", label: "Synth" },
                { value: "mic", label: "Mic" },
              ]} />
            {mode === "synth" ? (
              <>
                <Slider label="Tone 1" value={f1} min={100} max={3800} step={10}
                  unit="Hz" onChange={setF1} />
                <Toggle label="Second tone" checked={tone2On} onChange={setTone2On} />
                <Slider label="Tone 2" value={f2} min={100} max={3800} step={10}
                  unit="Hz" color="var(--teal)" disabled={!tone2On} onChange={setF2} />
                <Slider label="Noise floor" value={noise} min={0} max={0.4} step={0.005}
                  color="var(--coral)" onChange={setNoise} />
              </>
            ) : (
              <div className="sim-controls">
                {micState !== "on" ? (
                  <Button onClick={startMic} variant="solid">
                    {micState === "asking" ? "Requesting…" : "● Enable microphone"}
                  </Button>
                ) : (
                  <Button onClick={stopMic}>■ Stop microphone</Button>
                )}
                {micState === "denied" && (
                  <p className="hint">
                    Mic permission was blocked. Allow it in your browser's site
                    settings, then try again.
                  </p>
                )}
                <p className="hint">
                  Whistle a steady note and watch a single sharp peak appear.
                  Speaking shows a forest of harmonics — your voice's recipe.
                </p>
              </div>
            )}
            <Toggle label="Log frequency axis" checked={logFreq} onChange={setLogFreq} />
          </Panel>
        </div>
        <div className="legend">
          <span><i style={{ background: COLORS.amber }} /> live spectrum</span>
          <span><i style={{ background: "rgba(122,220,214,0.9)" }} /> peak hold</span>
        </div>
      </Section>

      <Section title="What the axes mean">
        <ul>
          <li>
            <strong>Horizontal = frequency.</strong> A pure tone shows up as one
            narrow spike. Move the Tone 1 slider and watch the spike slide.
          </li>
          <li>
            <strong>Vertical = power, in decibels.</strong> dB is logarithmic, so
            it can show a strong local station and a faint distant one on the same
            screen. (We devote a whole lesson to why radio lives in dB.)
          </li>
          <li>
            <strong>The grass along the bottom</strong> is the noise floor. A
            signal is only usable if it pokes well above it — that margin is the
            signal-to-noise ratio.
          </li>
        </ul>
        <Callout kind="key" title="Resolution vs. speed">
          A bigger FFT (more samples) gives finer frequency resolution — you can
          tell two close signals apart — but takes longer to gather, so it updates
          more slowly and blurs fast changes. That time-vs-frequency tradeoff is
          the same Fourier tension from the last lesson, now staring back at you
          from the instrument.
        </Callout>
        <TryThis>
          In Synth mode, slide the two tones until they almost touch. At some
          point the FFT can no longer resolve them into two peaks — they merge
          into one blob. That merge point <em>is</em> your resolution limit.
          Switch on the log axis to see how SDR software spreads the low end out.
        </TryThis>
      </Section>
    </>
  );
}
