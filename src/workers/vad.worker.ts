/// <reference lib="webworker" />
// Finds where people are speaking with the Silero VAD model, so silent stretches can be skipped.
// Runs in its own worker with its own copy of ONNX Runtime, apart from Whisper.
import * as ort from 'onnxruntime-web/wasm';
import type { VadMessage } from '../types';

declare const self: DedicatedWorkerGlobalScope;

ort.env.wasm.numThreads = 1;

const MODEL = 'https://huggingface.co/onnx-community/silero-vad/resolve/main/onnx/model.onnx';
const SR = 16000;
const WIN = 512; // 32 ms
const CTX = 64; // Silero v5 also looks at the last 64 samples of the previous window

let session: ort.InferenceSession | null = null;
const post = (m: VadMessage) => self.postMessage(m);

/** Returns [startSample, endSample] spans that contain speech. */
async function detect(audio: Float32Array): Promise<[number, number][]> {
  session ??= await ort.InferenceSession.create(MODEL, { executionProviders: ['wasm'] });
  const sr = new ort.Tensor('int64', BigInt64Array.from([BigInt(SR)]), []);
  let state: ort.Tensor = new ort.Tensor('float32', new Float32Array(2 * 128), [2, 1, 128]);
  const input = new Float32Array(CTX + WIN);
  const n = Math.floor(audio.length / WIN);
  const probs = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const s = i * WIN;
    if (s >= CTX) input.set(audio.subarray(s - CTX, s), 0);
    else input.fill(0, 0, CTX);
    input.set(audio.subarray(s, s + WIN), CTX);
    const out = await session.run({ input: new ort.Tensor('float32', input, [1, CTX + WIN]), state, sr });
    probs[i] = (out.output.data as Float32Array)[0];
    state = out.stateN as ort.Tensor;
    if (i % 2000 === 0) post({ type: 'progress', f: i / n });
  }

  // Hysteresis like Silero's own helper: speech starts above 0.5 and ends below 0.35.
  const ON = 0.5;
  const OFF = 0.35;
  const minSilence = Math.round((0.8 * SR) / WIN);
  const minSpeech = Math.round((0.25 * SR) / WIN);
  const spans: [number, number][] = [];
  let start = -1;
  let quiet = 0;
  for (let i = 0; i < n; i++) {
    const p = probs[i];
    if (start < 0) {
      if (p >= ON) {
        start = i;
        quiet = 0;
      }
    } else if (p < OFF) {
      if (++quiet >= minSilence) {
        const end = i - quiet + 1;
        if (end - start >= minSpeech) spans.push([start, end]);
        start = -1;
      }
    } else quiet = 0;
  }
  if (start >= 0 && n - start >= minSpeech) spans.push([start, n]);

  // Pad each span so word edges are kept, and merge spans that end up close.
  const pad = Math.round(0.4 * SR);
  const merged: [number, number][] = [];
  for (const [a, b] of spans) {
    const s = Math.max(0, a * WIN - pad);
    const e = Math.min(audio.length, b * WIN + pad);
    const last = merged[merged.length - 1];
    if (last && s <= last[1] + SR) last[1] = Math.max(last[1], e);
    else merged.push([s, e]);
  }
  return merged;
}

self.onmessage = async ({ data }: MessageEvent<{ audio: Float32Array }>) => {
  try {
    post({ type: 'done', spans: await detect(data.audio) });
  } catch (e) {
    post({ type: 'error', message: String((e as Error)?.message ?? e) });
  }
};
