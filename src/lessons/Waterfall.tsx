import { useEffect, useMemo, useRef, useState } from "react";
import { Screen } from "../components/Screen";
import { Panel, Segmented, Slider, Button, Toggle } from "../components/ui/Controls";
import { Section, Callout, TryThis } from "../components/Content";
import { COLORS, pad, plotBackground, label, Waterfall as WF } from "../lib/plot";
import { TAU, magnitudeSpectrum, gaussian, toDb } from "../lib/dsp";
import { getAudioContext } from "../lib/audio";
import "../components/sim.css";

type Scene = "tones" | "chirp" | "hopper" | "packets" | "mic";

const FFT = 512;
const SR = 8000;

export default function WaterfallLesson() {
  const [scene, setScene] = useState<Scene>("chirp");
  const [intensity, setIntensity] = useState(0.6); // contrast
  const [noise, setNoise] = useState(0.08);
  const [micState, setMicState] = useState<"off" | "on" | "denied">("off");

  const wf = useMemo(() => new WF(FFT, 240), []);
  const phase = useRef(0);
  const mic = useRef<{ analyser: AnalyserNode; buf: Uint8Array<ArrayBuffer>; stream: MediaStream } | null>(null);

  useEffect(() => () => stopMic(), []);
  useEffect(() => {
    wf.clear();
    if (scene !== "mic") stopMic();
  }, [scene]);

  function stopMic() {
    if (mic.current) {
      mic.current.stream.getTracks().forEach((t) => t.stop());
      mic.current = null;
    }
    setMicState("off");
  }
  async function startMic() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ac = getAudioContext();
      const src = ac.createMediaStreamSource(stream);
      const analyser = ac.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.4;
      src.connect(analyser);
      mic.current = { analyser, buf: new Uint8Array(analyser.frequencyBinCount), stream };
      setMicState("on");
    } catch {
      setMicState("denied");
    }
  }

  // build one block of synthetic spectrum for the current scene
  function synthSpectrum(t: number): Float32Array {
    const N = FFT;
    const I = new Float32Array(N);
    for (let n = 0; n < N; n++) {
      const tt = (t * N + n) / SR;
      let s = 0;
      if (scene === "tones") {
        s += Math.sin(TAU * 800 * tt);
        s += 0.8 * Math.sin(TAU * 1700 * tt);
        s += 0.6 * Math.sin(TAU * 2600 * tt);
      } else if (scene === "chirp") {
        // repeating up-chirp 300→3500 Hz every ~0.5s
        const period = 0.5;
        const ph = (tt % period) / period;
        const f = 300 + ph * 3200;
        s += Math.sin(TAU * f * tt);
      } else if (scene === "hopper") {
        // frequency-hopping: pick a channel that changes a few times/sec
        const hop = Math.floor(tt * 8) % 6;
        const f = 500 + hop * 520;
        s += Math.sin(TAU * f * tt);
      } else if (scene === "packets") {
        // bursty transmissions at two fixed frequencies
        const on1 = Math.sin(tt * 3) > 0.3;
        const on2 = Math.sin(tt * 5 + 1) > 0.6;
        if (on1) s += Math.sin(TAU * 1100 * tt);
        if (on2) s += 0.9 * Math.sin(TAU * 2900 * tt);
      }
      s += noise * gaussian();
      I[n] = s;
    }
    return magnitudeSpectrum(I, true);
  }

  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    ctx.fillStyle = "#06080f";
    ctx.fillRect(0, 0, w, h);

    // top strip: instantaneous spectrum; rest: waterfall
    const specH = Math.round(h * 0.26);
    const specR = pad({ x: 0, y: 0, w, h: specH }, { t: 12, r: 12, b: 6, l: 34 });
    const wfR = { x: 12, y: specH + 6, w: w - 24, h: h - specH - 18 };

    // compute the new spectrum row (normalised to ~0..1 in dB window)
    let mags: Float32Array;
    if (scene === "mic" && mic.current) {
      const { analyser, buf } = mic.current;
      analyser.getByteFrequencyData(buf);
      mags = new Float32Array(buf.length);
      for (let i = 0; i < buf.length; i++) mags[i] = (buf[i] / 255) * (0.6 + intensity);
    } else {
      const spec = synthSpectrum(t);
      mags = new Float32Array(spec.length);
      for (let i = 0; i < spec.length; i++) {
        const db = toDb(spec[i]);
        mags[i] = Math.max(0, (db + 70) / 70) * (0.6 + intensity);
      }
    }
    wf.push(mags);

    // draw instantaneous spectrum
    plotBackground(ctx, specR);
    ctx.save();
    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 1.6;
    ctx.shadowColor = COLORS.amber; ctx.shadowBlur = 5;
    ctx.beginPath();
    for (let i = 0; i < mags.length; i++) {
      const x = specR.x + (i / (mags.length - 1)) * specR.w;
      const y = specR.y + specR.h - Math.min(1, mags[i]) * specR.h;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
    label(ctx, "live spectrum", specR.x + 2, specR.y + 8, COLORS.muted,
      "9px 'IBM Plex Mono', monospace", "left");

    // blit waterfall canvas, scaled to fit
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(wf.canvas, wfR.x, wfR.y, wfR.w, wfR.h);
    ctx.strokeStyle = "rgba(120,140,180,0.25)";
    ctx.strokeRect(wfR.x, wfR.y, wfR.w, wfR.h);

    // axis labels
    label(ctx, "frequency →", wfR.x + wfR.w / 2, wfR.y + wfR.h + 9, COLORS.muted,
      "9px 'IBM Plex Mono', monospace", "center");
    ctx.save();
    ctx.translate(wfR.x - 2, wfR.y + wfR.h / 2);
    ctx.rotate(-Math.PI / 2);
    label(ctx, "time ↓ (newest on top)", 0, 0, COLORS.muted,
      "9px 'IBM Plex Mono', monospace", "center");
    ctx.restore();
  };

  const sceneHelp: Record<Scene, string> = {
    tones: "Three steady carriers. On a waterfall, a constant signal draws a straight vertical line — the easiest thing to spot.",
    chirp: "A swept tone, like radar or a LoRa packet. The sweep becomes a clean diagonal streak — a shape your eye catches instantly even in noise.",
    hopper: "Frequency-hopping spread spectrum (think Bluetooth). The signal jumps channels to dodge interference and eavesdroppers — a scatter of dashes across the band.",
    packets: "Bursty digital transmissions at two frequencies. Each 'on' period is a bright rectangle — this is what pagers, ADS-B and IoT devices look like.",
    mic: "Your microphone. Whistle a glissando to draw your own chirp; speak to see voice formants scroll by.",
  };

  return (
    <>
      <Section title="The waterfall: seeing signals across time">
        <p>
          A spectrum analyzer shows you <em>now</em>. But radio is full of signals
          that come and go, sweep, hop, and burst — and to catch those you need to
          see how the spectrum evolves. The <strong>waterfall</strong> (or
          spectrogram) is the answer, and it's the single most iconic view in all of
          SDR. It stacks one spectrum per moment into a scrolling image:
          <strong> frequency across, time down, and brightness = strength.</strong>
        </p>
        <p>
          Suddenly the invisible becomes a picture you can read at a glance. Steady
          carriers are vertical lines. A sweep is a diagonal. A hopper scatters
          dots. A digital burst is a bright rectangle. Train your eye here and you'll
          recognise transmissions in your own captures.
        </p>
        <div className="sim sim-cols">
          <Screen draw={draw} height={380} label="spectrogram" live />
          <Panel title="Scene">
            <Segmented value={scene} onChange={setScene}
              options={[
                { value: "chirp", label: "Chirp" },
                { value: "hopper", label: "Hop" },
                { value: "packets", label: "Burst" },
              ]} />
            <Segmented value={scene} onChange={setScene}
              options={[
                { value: "tones", label: "Carriers" },
                { value: "mic", label: "Mic" },
              ]} />
            {scene === "mic" ? (
              <div className="sim-controls">
                {micState !== "on" ? (
                  <Button onClick={startMic} variant="solid">● Enable microphone</Button>
                ) : (
                  <Button onClick={stopMic}>■ Stop microphone</Button>
                )}
                {micState === "denied" && (
                  <p className="hint">Mic blocked — allow it in site settings.</p>
                )}
              </div>
            ) : (
              <Slider label="Background noise" value={noise} min={0} max={0.3} step={0.005}
                color="var(--coral)" onChange={setNoise} />
            )}
            <Slider label="Contrast" value={intensity} min={0} max={1} step={0.02}
              color="var(--teal)" onChange={setIntensity} />
            <p className="hint">{sceneHelp[scene]}</p>
          </Panel>
        </div>
      </Section>

      <Section title="Why the picture, not just the plot?">
        <p>
          The waterfall trades instant detail for <strong>memory</strong>. A
          transient that flashes for 50 ms would be a blink you'd miss on a live
          spectrum, but on a waterfall it's a permanent mark scrolling down the
          screen — you can study it after it's gone. This is how operators find
          weak, intermittent, or hidden signals: not by staring at the spectrum, but
          by watching the patterns crawl.
        </p>
        <Callout kind="key" title="It's the Fourier time-frequency trade, made visible">
          Each row is one FFT over a short block of samples. Use a <em>longer</em>{" "}
          block and you get finer frequency detail but coarser timing (tall, blurry
          events); a <em>shorter</em> block sharpens timing but smears frequency.
          That's the exact uncertainty trade-off from the frequency-domain lesson —
          here you literally see it as the resolution of the image.
        </Callout>
      </Section>

      <Section title="Reading real captures">
        <p>
          Everything in your SDR software's waterfall is one of these shapes:
        </p>
        <ul>
          <li><strong>Vertical line</strong> → a constant carrier (an unmodulated beacon, a local oscillator leak).</li>
          <li><strong>Fuzzy vertical band</strong> → a modulated signal; its width is its bandwidth (wide = FM/data, narrow = CW/SSB).</li>
          <li><strong>Diagonal streak</strong> → a chirp (radar, LoRa, some jammers).</li>
          <li><strong>Scattered dashes</strong> → frequency hopping (Bluetooth, some telemetry).</li>
          <li><strong>Bright rectangles</strong> → bursty packets (ADS-B, pagers, IoT, your car key fob).</li>
        </ul>
        <TryThis>
          Switch to the <strong>Hop</strong> scene and follow a single transmission:
          it leaps between channels several times a second. Now imagine trying to
          jam or intercept it — you'd have to cover the whole band at once. That's
          exactly why hopping was invented. Then try <strong>Mic</strong> and whistle
          a slow rising note to paint your own diagonal chirp.
        </TryThis>
      </Section>
    </>
  );
}
