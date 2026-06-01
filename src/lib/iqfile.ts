/* =========================================================================
   iqfile.ts — parse the IQ recording formats SDR tools actually produce.
   Everything is interleaved I,Q,I,Q… The job is to decode the sample format
   and normalise to Float32 in roughly [-1, 1].

     cu8  : unsigned 8-bit  (RTL-SDR / rtl_sdr .bin, .cu8)   bias 127.5
     cs8  : signed 8-bit    (HackRF .cs8, some .iq)          /128
     cs16 : signed 16-bit LE (many tools, .cs16, .sc16)      /32768
     cf32 : 32-bit float    (GNU Radio .cf32, .fc32)         as-is
     wav  : RIFF/WAVE, stereo = I(L)/Q(R), mono = real only

   We keep it dependency-free and defensive: unknown WAV chunks are skipped,
   files are capped so a giant capture can't lock up the browser.
   ========================================================================= */

export type IqFormat = "cu8" | "cs8" | "cs16" | "cf32" | "wav-auto";

export type IqData = {
  I: Float32Array;
  Q: Float32Array;
  count: number;
  format: string;
  sampleRate: number | null; // known only for WAV
  isComplex: boolean;
};

const MAX_SAMPLES = 1 << 21; // ~2M complex samples cap (keeps memory sane)

/** Guess a format from the file extension; fall back to cu8 (RTL-SDR default). */
export function guessFormat(name: string): IqFormat {
  const n = name.toLowerCase();
  if (n.endsWith(".wav")) return "wav-auto";
  if (n.endsWith(".cf32") || n.endsWith(".fc32") || n.endsWith(".f32")) return "cf32";
  if (n.endsWith(".cs16") || n.endsWith(".sc16") || n.endsWith(".c16")) return "cs16";
  if (n.endsWith(".cs8") || n.endsWith(".sc8")) return "cs8";
  if (n.endsWith(".cu8") || n.endsWith(".cu08")) return "cu8";
  // .iq / .bin / .raw / .dat → assume RTL-SDR cu8, the most common hobby capture
  return "cu8";
}

export function parseIq(buffer: ArrayBuffer, format: IqFormat): IqData {
  if (format === "wav-auto") return parseWav(buffer);

  let I: Float32Array;
  let Q: Float32Array;
  let label: string;

  if (format === "cu8") {
    const raw = new Uint8Array(buffer);
    const pairs = Math.min(Math.floor(raw.length / 2), MAX_SAMPLES);
    I = new Float32Array(pairs);
    Q = new Float32Array(pairs);
    for (let i = 0; i < pairs; i++) {
      I[i] = (raw[2 * i] - 127.5) / 127.5;
      Q[i] = (raw[2 * i + 1] - 127.5) / 127.5;
    }
    label = "unsigned 8-bit (RTL-SDR)";
  } else if (format === "cs8") {
    const raw = new Int8Array(buffer);
    const pairs = Math.min(Math.floor(raw.length / 2), MAX_SAMPLES);
    I = new Float32Array(pairs);
    Q = new Float32Array(pairs);
    for (let i = 0; i < pairs; i++) {
      I[i] = raw[2 * i] / 128;
      Q[i] = raw[2 * i + 1] / 128;
    }
    label = "signed 8-bit";
  } else if (format === "cs16") {
    const usable = buffer.byteLength - (buffer.byteLength % 4);
    const raw = new Int16Array(buffer, 0, usable / 2); // little-endian (host)
    const pairs = Math.min(Math.floor(raw.length / 2), MAX_SAMPLES);
    I = new Float32Array(pairs);
    Q = new Float32Array(pairs);
    for (let i = 0; i < pairs; i++) {
      I[i] = raw[2 * i] / 32768;
      Q[i] = raw[2 * i + 1] / 32768;
    }
    label = "signed 16-bit";
  } else {
    // cf32
    const usable = buffer.byteLength - (buffer.byteLength % 8);
    const raw = new Float32Array(buffer, 0, usable / 4);
    const pairs = Math.min(Math.floor(raw.length / 2), MAX_SAMPLES);
    I = new Float32Array(pairs);
    Q = new Float32Array(pairs);
    for (let i = 0; i < pairs; i++) {
      I[i] = raw[2 * i];
      Q[i] = raw[2 * i + 1];
    }
    label = "32-bit float";
  }

  return { I, Q, count: I.length, format: label, sampleRate: null, isComplex: true };
}

/** Minimal RIFF/WAVE reader: PCM int8/16/24/32 and float32, mono or stereo. */
export function parseWav(buffer: ArrayBuffer): IqData {
  const dv = new DataView(buffer);
  const tag = (o: number) =>
    String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));

  if (dv.byteLength < 12 || tag(0) !== "RIFF" || tag(8) !== "WAVE")
    throw new Error("Not a WAV file (missing RIFF/WAVE header).");

  let pos = 12;
  let fmt = 1, channels = 1, sampleRate = 48000, bits = 16;
  let dataOffset = -1, dataLen = 0;

  while (pos + 8 <= dv.byteLength) {
    const id = tag(pos);
    const size = dv.getUint32(pos + 4, true);
    const body = pos + 8;
    if (id === "fmt ") {
      fmt = dv.getUint16(body, true);
      channels = dv.getUint16(body + 2, true);
      sampleRate = dv.getUint32(body + 4, true);
      bits = dv.getUint16(body + 14, true);
    } else if (id === "data") {
      dataOffset = body;
      dataLen = size;
    }
    pos = body + size + (size & 1); // chunks are word-aligned
    if (dataOffset >= 0 && id === "data") break;
  }
  if (dataOffset < 0) throw new Error("WAV has no data chunk.");

  const bytesPerSample = bits / 8;
  const frameBytes = bytesPerSample * channels;
  const usableLen = Math.min(dataLen, dv.byteLength - dataOffset);
  const frames = Math.min(Math.floor(usableLen / frameBytes), MAX_SAMPLES);

  const readSample = (o: number): number => {
    if (fmt === 3 && bits === 32) return dv.getFloat32(o, true);
    if (bits === 8) return (dv.getUint8(o) - 128) / 128; // WAV 8-bit is unsigned
    if (bits === 16) return dv.getInt16(o, true) / 32768;
    if (bits === 24) {
      const b0 = dv.getUint8(o), b1 = dv.getUint8(o + 1), b2 = dv.getUint8(o + 2);
      let v = b0 | (b1 << 8) | (b2 << 16);
      if (v & 0x800000) v -= 0x1000000;
      return v / 8388608;
    }
    if (bits === 32) return dv.getInt32(o, true) / 2147483648;
    return 0;
  };

  const I = new Float32Array(frames);
  const Q = new Float32Array(frames);
  const stereo = channels >= 2;
  for (let f = 0; f < frames; f++) {
    const base = dataOffset + f * frameBytes;
    I[f] = readSample(base);
    Q[f] = stereo ? readSample(base + bytesPerSample) : 0;
  }

  return {
    I,
    Q,
    count: frames,
    format: `WAV ${bits}-bit ${stereo ? "stereo I/Q" : "mono (real)"} @ ${sampleRate} Hz`,
    sampleRate,
    isComplex: stereo,
  };
}

/** Quick stats for the info panel and DC-offset/IQ-balance hints. */
export function iqStats(d: IqData) {
  let meanI = 0, meanQ = 0, peak = 0, power = 0;
  const n = d.count;
  for (let i = 0; i < n; i++) {
    meanI += d.I[i];
    meanQ += d.Q[i];
  }
  meanI /= n || 1;
  meanQ /= n || 1;
  for (let i = 0; i < n; i++) {
    const ii = d.I[i] - meanI;
    const qq = d.Q[i] - meanQ;
    const mag = Math.hypot(ii, qq);
    if (mag > peak) peak = mag;
    power += ii * ii + qq * qq;
  }
  return {
    meanI,
    meanQ,
    dcOffset: Math.hypot(meanI, meanQ),
    peak,
    rms: Math.sqrt(power / (n || 1)),
  };
}
