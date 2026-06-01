import { useEffect, useRef, useState } from "react";
import { Screen } from "../components/Screen";
import { Panel, Segmented, Button } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { M } from "../components/Math";
import { COLORS, pad, plotBackground, label, Waterfall as WF } from "../lib/plot";
import { TAU, magnitudeSpectrum, toDb } from "../lib/dsp";
import { detectPitch, freqToNote, NoteInfo } from "../lib/fourier";
import { getAudioContext } from "../lib/audio";
import "../components/sim.css";

type View = "tuner" | "harmonics" | "waterfall";

export default function VoiceLab() {
  const [view, setView] = useState<View>("tuner");
  const [micOn, setMicOn] = useState(false);
  const [denied, setDenied] = useState(false);

  const mic = useRef<{
    analyser: AnalyserNode;
    time: Float32Array<ArrayBuffer>;
    freq: Uint8Array<ArrayBuffer>;
    stream: MediaStream;
    sr: number;
  } | null>(null);

  const wf = useRef<WF | null>(null);
  if (!wf.current) wf.current = new WF(512, 200);

  // smoothed pitch readout state (held in a ref so the canvas loop can read it)
  const pitchState = useRef<{ hz: number; note: NoteInfo | null; conf: number }>({
    hz: -1, note: null, conf: 0,
  });
  const [, force] = useState(0); // light re-render so the side panel updates

  useEffect(() => () => stopMic(), []);

  function stopMic() {
    if (mic.current) {
      mic.current.stream.getTracks().forEach((t) => t.stop());
      mic.current = null;
    }
    setMicOn(false);
  }
  async function startMic() {
    try {
      setDenied(false);
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      const ac = getAudioContext();
      const src = ac.createMediaStreamSource(stream);
      const analyser = ac.createAnalyser();
      analyser.fftSize = 4096;
      analyser.smoothingTimeConstant = 0.5;
      src.connect(analyser);
      mic.current = {
        analyser,
        time: new Float32Array(analyser.fftSize),
        freq: new Uint8Array(analyser.frequencyBinCount),
        stream,
        sr: ac.sampleRate,
      };
      setMicOn(true);
    } catch {
      setDenied(true);
    }
  }

  let frameTick = 0;

  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = "#0a0e16";
    ctx.fillRect(0, 0, w, h);

    if (!mic.current) {
      label(ctx, "enable the microphone to begin", w / 2, h / 2, COLORS.muted,
        "13px 'IBM Plex Mono', monospace", "center");
      return;
    }
    const { analyser, time, freq, sr } = mic.current;
    analyser.getFloatTimeDomainData(time);

    // pitch detection on the time-domain buffer
    const hz = detectPitch(time, sr, { fMin: 70, fMax: 1200, threshold: 0.006 });
    const note = hz > 0 ? freqToNote(hz) : null;
    // simple smoothing / hold
    const prev = pitchState.current;
    const smoothed = hz > 0
      ? (prev.hz > 0 ? prev.hz * 0.7 + hz * 0.3 : hz)
      : prev.hz;
    pitchState.current = {
      hz: hz > 0 ? smoothed : prev.hz,
      note: hz > 0 ? freqToNote(smoothed) : prev.note,
      conf: hz > 0 ? 1 : Math.max(0, prev.conf - 0.05),
    };
    // throttle panel re-renders to ~10/s
    if ((frameTick++ & 7) === 0) force((x) => x + 1);

    if (view === "tuner") drawTuner(ctx, w, h, pitchState.current);
    else if (view === "harmonics") drawHarmonics(ctx, w, h, time, freq, sr, pitchState.current);
    else {
      // the waterfall reads the frequency-domain bytes; populate them here (the
      // pitch/harmonics paths only need the time-domain buffer, so this analyser
      // read happens lazily only for the view that needs it).
      analyser.getByteFrequencyData(freq);
      drawWaterfall(ctx, w, h, freq);
    }
  };

  // ---------- TUNER ----------
  function drawTuner(ctx: CanvasRenderingContext2D, w: number, h: number,
    st: { hz: number; note: NoteInfo | null; conf: number }) {
    const cx = w / 2;
    const note = st.note;
    const live = st.conf > 0.2 && note;

    // big note name
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = live ? COLORS.ink : "rgba(120,140,180,0.4)";
    ctx.font = "600 64px 'Bricolage Grotesque', sans-serif";
    ctx.fillText(live ? `${note!.name}${note!.octave}` : "—", cx, h * 0.36);

    if (live) {
      ctx.font = "14px 'IBM Plex Mono', monospace";
      ctx.fillStyle = COLORS.muted;
      ctx.fillText(`${st.hz.toFixed(1)} Hz`, cx, h * 0.36 + 52);
    }

    // cents meter — a horizontal needle gauge
    const gy = h * 0.74;
    const gw = Math.min(w - 80, 460);
    const gx = cx - gw / 2;
    // scale ticks: -50..+50 cents
    ctx.strokeStyle = "rgba(150,170,210,0.25)";
    ctx.lineWidth = 1;
    for (let c = -50; c <= 50; c += 10) {
      const x = gx + ((c + 50) / 100) * gw;
      const big = c === 0;
      ctx.strokeStyle = big ? COLORS.teal : "rgba(150,170,210,0.25)";
      ctx.beginPath();
      ctx.moveTo(x, gy - (big ? 16 : 9));
      ctx.lineTo(x, gy + (big ? 16 : 9));
      ctx.stroke();
    }
    // "in tune" zone ±5 cents
    ctx.fillStyle = "rgba(70,198,192,0.10)";
    ctx.fillRect(gx + (45 / 100) * gw, gy - 16, (10 / 100) * gw, 32);

    if (live) {
      const cents = Math.max(-50, Math.min(50, note!.cents));
      const nx = gx + ((cents + 50) / 100) * gw;
      const inTune = Math.abs(cents) <= 5;
      const col = inTune ? COLORS.teal : Math.abs(cents) < 20 ? COLORS.amber : COLORS.coral;
      // needle
      ctx.strokeStyle = col; ctx.lineWidth = 3;
      ctx.shadowColor = col; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.moveTo(nx, gy - 22); ctx.lineTo(nx, gy + 22); ctx.stroke();
      ctx.shadowBlur = 0;
      // label
      ctx.fillStyle = col; ctx.font = "13px 'IBM Plex Mono', monospace";
      ctx.fillText(
        inTune ? "IN TUNE" : `${cents > 0 ? "+" : ""}${cents} cents ${cents > 0 ? "sharp ♯" : "flat ♭"}`,
        cx, gy + 40
      );
    }
    ctx.fillStyle = COLORS.muted; ctx.font = "9px 'IBM Plex Mono', monospace";
    ctx.fillText("♭ flat", gx, gy + 40);
    ctx.fillText("sharp ♯", gx + gw, gy + 40);
  }

  // ---------- HARMONICS ----------
  function drawHarmonics(ctx: CanvasRenderingContext2D, w: number, h: number,
    time: Float32Array, freq: Uint8Array, sr: number,
    st: { hz: number; note: NoteInfo | null; conf: number }) {
    const r = pad({ x: 0, y: 0, w, h }, { t: 16, r: 14, b: 26, l: 14 });
    plotBackground(ctx, r);

    // build a spectrum from the time buffer (our FFT, nice & normalised)
    const spec = magnitudeSpectrum(time.slice(0, 2048), true);
    const binHz = sr / 2048;
    const maxHz = 4000;
    const maxBin = Math.min(spec.length - 1, Math.floor(maxHz / binHz));

    let maxV = 1e-6;
    for (let i = 1; i <= maxBin; i++) maxV = Math.max(maxV, spec[i]);

    // spectrum fill
    ctx.beginPath();
    ctx.moveTo(r.x, r.y + r.h);
    for (let i = 1; i <= maxBin; i++) {
      const x = r.x + (i / maxBin) * r.w;
      const y = r.y + r.h - (spec[i] / maxV) * (r.h - 8);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(r.x + r.w, r.y + r.h);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
    grad.addColorStop(0, "rgba(240,168,48,0.4)");
    grad.addColorStop(1, "rgba(240,168,48,0.02)");
    ctx.fillStyle = grad; ctx.fill();
    ctx.strokeStyle = COLORS.amber; ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 1; i <= maxBin; i++) {
      const x = r.x + (i / maxBin) * r.w;
      const y = r.y + r.h - (spec[i] / maxV) * (r.h - 8);
      i === 1 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();

    // mark the harmonic series f0, 2f0, 3f0...
    const f0 = st.hz;
    if (f0 > 0 && st.conf > 0.2) {
      for (let k = 1; k * f0 < maxHz; k++) {
        const x = r.x + ((k * f0) / maxHz) * r.w;
        ctx.strokeStyle = k === 1 ? COLORS.teal : "rgba(122,220,214,0.4)";
        ctx.lineWidth = k === 1 ? 1.6 : 1;
        ctx.setLineDash(k === 1 ? [] : [2, 3]);
        ctx.beginPath(); ctx.moveTo(x, r.y); ctx.lineTo(x, r.y + r.h); ctx.stroke();
        ctx.setLineDash([]);
        if (k <= 6) label(ctx, k === 1 ? "f₀" : `${k}f₀`, x, r.y + 8,
          k === 1 ? COLORS.teal : COLORS.muted, "9px 'IBM Plex Mono', monospace", "center");
      }
      label(ctx, `fundamental ≈ ${f0.toFixed(0)} Hz`, r.x + r.w - 4, r.y + 8,
        COLORS.teal, "10px 'IBM Plex Mono', monospace", "right");
    }

    // freq axis
    for (let f = 1000; f <= 4000; f += 1000) {
      const x = r.x + (f / maxHz) * r.w;
      label(ctx, `${f / 1000}k`, x, r.y + r.h + 12, COLORS.muted,
        "9px 'IBM Plex Mono', monospace", "center");
    }
  }

  // ---------- WATERFALL ----------
  function drawWaterfall(ctx: CanvasRenderingContext2D, w: number, h: number, freq: Uint8Array) {
    const mags = new Float32Array(freq.length >> 2); // show lower quarter (more detail)
    for (let i = 0; i < mags.length; i++) mags[i] = freq[i] / 255;
    wf.current!.push(mags);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(wf.current!.canvas, 0, 0, w, h);
    label(ctx, "frequency →", w / 2, h - 8, "rgba(255,255,255,0.5)",
      "9px 'IBM Plex Mono', monospace", "center");
  }

  const st = pitchState.current;

  return (
    <>
      <Section title="Your voice, transformed in real time">
        <p>
          Time to point everything you've learned at the most personal signal there
          is: <strong>your own voice</strong>. Enable the microphone and this lesson
          becomes a live instrument — a tuner that names the note you're singing, a
          harmonic analyzer that reveals the hidden recipe of your vowels, and a
          waterfall of your speech. It's all the FFT, running on you.
        </p>
        <div className="sim sim-cols">
          <Screen draw={draw} height={360} label={`voice lab · ${view}`} live={micOn} />
          <Panel title="Microphone">
            {!micOn ? (
              <Button onClick={startMic} variant="solid">● Enable microphone</Button>
            ) : (
              <Button onClick={stopMic}>■ Stop</Button>
            )}
            {denied && <p className="hint">Mic blocked — allow it in your browser's site settings, then retry.</p>}
            <Segmented label="View" value={view} onChange={setView}
              options={[
                { value: "tuner", label: "Tuner" },
                { value: "harmonics", label: "Harmonics" },
                { value: "waterfall", label: "Waterfall" },
              ]} />
            {micOn && view === "tuner" && (
              <div className="chip" style={{ display: "block", lineHeight: 1.6 }}>
                {st.note && st.conf > 0.2 ? (
                  <>nearest note <b>{st.note.name}{st.note.octave}</b><br />
                  {st.hz.toFixed(1)} Hz · {st.note.cents > 0 ? "+" : ""}{st.note.cents}¢</>
                ) : "sing or hum a steady note…"}
              </div>
            )}
            <p className="hint">
              Use headphones to avoid feedback. Best with a sustained "ah" or a hum.
            </p>
          </Panel>
        </div>
      </Section>

      <Section title="The tuner: pitch is a frequency">
        <p>
          A musical note is nothing more than a frequency. Middle A is 440 Hz; the A
          an octave up is 880 Hz — <strong>doubling the frequency raises the pitch by
          an octave</strong>. The <strong>Tuner</strong> view finds the fundamental
          frequency of your voice and maps it to the nearest note, showing how many{" "}
          <strong>cents</strong> (hundredths of a semitone) sharp or flat you are.
        </p>
        <Callout kind="key" title="How it finds your pitch — autocorrelation">
          Rather than hunting for a spectral peak (which fails when the fundamental
          is weak), the tuner uses <strong>autocorrelation</strong>: it slides a copy
          of the sound against itself and finds the time-shift where it best matches.
          That shift is the period; one over the period is the pitch. It's robust,
          it's how most real tuners and the famous YIN algorithm work, and it lives
          in <code>src/lib/fourier.ts</code> — tested against synthetic tones to be
          accurate within 1%.
        </Callout>
        <TryThis>
          Hum a low note and slowly slide up like a siren. Watch the note name climb{" "}
          <M>{"C \\to D \\to E\\dots"}</M> and the needle swing as you pass through
          each pitch. Try to hold a note dead-centre (in tune) — harder than it
          looks! Singers and instrumentalists train exactly this feedback loop.
        </TryThis>
      </Section>

      <Section title="The harmonics: why you sound like you">
        <p>
          Switch to <strong>Harmonics</strong> and sing a steady vowel. You'll see a
          tall spike at your fundamental <M>{"f_0"}</M> (teal line) and a whole
          ladder of evenly-spaced spikes above it at <M>{"2f_0, 3f_0, 4f_0\\dots"}</M>
          — the <strong>harmonic series</strong>. This is the frequency-domain lesson
          made flesh: your voice is a sum of harmonics, and the <em>relative heights</em>{" "}
          of those harmonics are your unique timbre.
        </p>
        <p>
          Change the vowel — "ee" vs "oh" vs "ah" — at the <em>same pitch</em>. The
          fundamental barely moves, but the pattern of harmonic peaks shifts
          dramatically. Those broad emphasised regions are <strong>formants</strong>,
          the resonances of your vocal tract, and they're how you (and a speech
          recogniser) tell vowels apart.
        </p>
        <Callout kind="intuition" title="Same note, different instrument">
          Play A440 on a flute and a violin and the fundamental is identical — yet
          they sound utterly different. The difference is entirely in the harmonics:
          a flute is nearly a pure sine (few harmonics), a violin is rich and buzzy
          (many strong harmonics). Timbre <em>is</em> the harmonic recipe. You're
          watching yours live.
        </Callout>
      </Section>

      <Section title="A clap is every frequency at once">
        <p>
          One last bit of intuition. Switch to the <strong>Waterfall</strong> and{" "}
          <strong>clap once</strong>, sharply. You'll see a brief vertical streak
          spanning the <em>entire</em> frequency range — a flash of all colours at
          once. A sudden click or clap is an <strong>impulse</strong>, and an impulse
          contains every frequency equally.
        </p>
        <p>
          This is the deepest duality in signal processing, seen with your own hands:
          something maximally <em>sharp and brief in time</em> is maximally{" "}
          <em>spread out in frequency</em>. A pure sustained tone is the opposite — a
          single frequency, but it must last a long time. You cannot have both at
          once. It's the same time-vs-frequency trade behind the spectrum analyzer's
          resolution, behind Carson's rule for FM, and — in physics — behind
          Heisenberg's uncertainty principle.
        </p>
        <TryThis>
          In the Waterfall view, alternate between a sustained whistle (a thin
          bright <em>line</em> — one frequency, lasting in time) and sharp claps
          (horizontal <em>streaks</em> — all frequencies, no duration). Seeing both
          shapes back to back is the entire time–frequency uncertainty principle in
          one breath.
        </TryThis>
      </Section>
    </>
  );
}
