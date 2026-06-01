/* Tests for the IQ file parsers (src/lib/iqfile.ts). We synthesise byte
   buffers in each format and confirm they decode back to the right samples. */
import { parseIq, parseWav, guessFormat, iqStats } from "../src/lib/iqfile.ts";

let pass = 0, fail = 0;
const approx = (a, b, eps = 1e-3) => Math.abs(a - b) <= eps;
function check(name, cond, detail = "") {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  FAIL ${name}  ${detail}`); }
}

console.log("\n— format guessing from filename —");
check("rtl .cu8 → cu8", guessFormat("capture.cu8") === "cu8");
check(".bin → cu8 (RTL default)", guessFormat("dump.bin") === "cu8");
check(".iq → cu8", guessFormat("rec.iq") === "cu8");
check(".cf32 → cf32", guessFormat("gnuradio.cf32") === "cf32");
check(".cs16 → cs16", guessFormat("hackrf.cs16") === "cs16");
check(".cs8 → cs8", guessFormat("x.cs8") === "cs8");
check(".wav → wav-auto", guessFormat("rec.WAV") === "wav-auto");

console.log("\n— cu8 (unsigned 8-bit, RTL-SDR) —");
{
  // I sequence 0,127,255 → -1, ~0, +1 ; Q likewise
  const bytes = new Uint8Array([0, 0, 127, 127, 255, 255]);
  const d = parseIq(bytes.buffer, "cu8");
  check("3 complex samples", d.count === 3);
  check("byte 0 → I=-1", approx(d.I[0], -1, 0.01));
  check("byte 127 → I≈0", approx(d.I[1], 0, 0.01));
  check("byte 255 → I=+1", approx(d.I[2], 1, 0.01));
  check("isComplex", d.isComplex === true);
}

console.log("\n— cs8 (signed 8-bit) —");
{
  const bytes = new Int8Array([-128, 0, 64, -64]);
  const d = parseIq(bytes.buffer, "cs8");
  check("2 complex samples", d.count === 2);
  check("-128 → -1", approx(d.I[0], -1, 0.01));
  check("0 → 0", approx(d.Q[0], 0, 0.01));
  check("64 → 0.5", approx(d.I[1], 0.5, 0.01));
}

console.log("\n— cs16 (signed 16-bit LE) —");
{
  const arr = new Int16Array([0, 16384, -32768, 32767]);
  const d = parseIq(arr.buffer, "cs16");
  check("2 complex samples", d.count === 2);
  check("0 → 0", approx(d.I[0], 0));
  check("16384 → 0.5", approx(d.Q[0], 0.5, 0.001));
  check("-32768 → -1", approx(d.I[1], -1, 0.001));
}

console.log("\n— cf32 (32-bit float) —");
{
  const arr = new Float32Array([0.25, -0.5, 1.0, -1.0]);
  const d = parseIq(arr.buffer, "cf32");
  check("2 complex samples", d.count === 2);
  check("I[0]=0.25", approx(d.I[0], 0.25));
  check("Q[0]=-0.5", approx(d.Q[0], -0.5));
  check("I[1]=1.0", approx(d.I[1], 1.0));
}

console.log("\n— odd / truncated buffers don't crash —");
{
  const odd = new Uint8Array([10, 20, 30]); // 1.5 pairs
  const d = parseIq(odd.buffer, "cu8");
  check("cu8 truncates to whole pairs", d.count === 1);
  const short = new Uint8Array([1, 2, 3, 4, 5]); // not multiple of 4
  const d2 = parseIq(short.buffer, "cs16");
  check("cs16 truncates safely", d2.count === 1);
}

console.log("\n— WAV stereo = I/Q —");
{
  // build a tiny 16-bit stereo WAV: 2 frames, L=I, R=Q
  const buf = makeWav([[0.5, -0.5], [1.0, 0.0]], 16, 2, 44100);
  const d = parseWav(buf);
  check("2 frames", d.count === 2);
  check("stereo flagged complex", d.isComplex === true);
  check("L→I[0]≈0.5", approx(d.I[0], 0.5, 0.001));
  check("R→Q[0]≈-0.5", approx(d.Q[0], -0.5, 0.001));
  check("sample rate parsed", d.sampleRate === 44100);
}

console.log("\n— WAV mono = real only (Q=0) —");
{
  const buf = makeWav([[0.3], [-0.7]], 16, 1, 8000);
  const d = parseWav(buf);
  check("mono not complex", d.isComplex === false);
  check("I[1]≈-0.7", approx(d.I[1], -0.7, 0.001));
  check("Q all zero", d.Q[0] === 0 && d.Q[1] === 0);
}

console.log("\n— WAV float32 —");
{
  const buf = makeWav([[0.123, -0.456]], 32, 2, 48000, true);
  const d = parseWav(buf);
  check("float32 L≈0.123", approx(d.I[0], 0.123, 1e-5));
  check("float32 R≈-0.456", approx(d.Q[0], -0.456, 1e-5));
}

console.log("\n— rejects non-WAV —");
{
  let threw = false;
  try { parseWav(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]).buffer); }
  catch { threw = true; }
  check("throws on garbage", threw);
}

console.log("\n— iqStats detects a DC offset —");
{
  // build a signal biased by +0.5 on I
  const N = 1000;
  const I = new Float32Array(N), Q = new Float32Array(N);
  for (let i = 0; i < N; i++) { I[i] = 0.5 + Math.sin(i) * 0.1; Q[i] = Math.cos(i) * 0.1; }
  const s = iqStats({ I, Q, count: N, format: "", sampleRate: null, isComplex: true });
  check("mean I ≈ 0.5 (DC spike)", approx(s.meanI, 0.5, 0.02), `meanI=${s.meanI}`);
  check("dcOffset ≈ 0.5", approx(s.dcOffset, 0.5, 0.02));
}

console.log(`\n========  ${pass} passed, ${fail} failed  ========\n`);
process.exit(fail ? 1 : 0);

/* helper: synthesise a WAV buffer from frames of channel samples in [-1,1] */
function makeWav(frames, bits, channels, sampleRate, isFloat = false) {
  const bytesPer = bits / 8;
  const dataLen = frames.length * channels * bytesPer;
  const buf = new ArrayBuffer(44 + dataLen);
  const dv = new DataView(buf);
  const wstr = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  wstr(0, "RIFF"); dv.setUint32(4, 36 + dataLen, true); wstr(8, "WAVE");
  wstr(12, "fmt "); dv.setUint32(16, 16, true);
  dv.setUint16(20, isFloat ? 3 : 1, true);
  dv.setUint16(22, channels, true);
  dv.setUint32(24, sampleRate, true);
  dv.setUint32(28, sampleRate * channels * bytesPer, true);
  dv.setUint16(32, channels * bytesPer, true);
  dv.setUint16(34, bits, true);
  wstr(36, "data"); dv.setUint32(40, dataLen, true);
  let o = 44;
  for (const fr of frames) {
    for (let c = 0; c < channels; c++) {
      const v = fr[c];
      if (isFloat) { dv.setFloat32(o, v, true); o += 4; }
      else if (bits === 16) { dv.setInt16(o, Math.round(v * 32767), true); o += 2; }
      else if (bits === 8) { dv.setUint8(o, Math.round(v * 127) + 128); o += 1; }
    }
  }
  return buf;
}
