// Runs Whisper in the visitor's browser. Audio never leaves their device.
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';

env.allowLocalModels = false;

const MODELS = {
  tiny: { id: 'onnx-community/whisper-tiny' },
  base: { id: 'onnx-community/whisper-base' },
  small: { id: 'onnx-community/whisper-small' },
  distil: { id: 'onnx-community/distil-small.en', english: true },
  turbo: { id: 'onnx-community/whisper-large-v3-turbo', big: true },
};

const SR = 16000;
const BLOCK_S = 60; // feed the model one minute at a time so progress and text arrive steadily

let asr = null;
let loadedKey = '';
let usedDevice = 'wasm';

function post(type, extra) {
  self.postMessage({ type, ...extra });
}

async function load(model, wantGpu) {
  const key = `${model}|${wantGpu}`;
  if (asr && loadedKey === key) return;
  if (asr) {
    await asr.dispose?.();
    asr = null;
  }
  const files = new Map();
  const progress_callback = (p) => {
    if (p.status === 'progress' && p.total) {
      files.set(p.file, { loaded: p.loaded, total: p.total });
      let loaded = 0;
      let total = 0;
      for (const f of files.values()) {
        loaded += f.loaded;
        total += f.total;
      }
      post('download', { loaded, total });
    }
  };
  // Only ask for the graphics card when the browser can really give us one.
  // If it still fails, the page restarts this worker on the processor.
  let adapter = null;
  if (wantGpu && self.navigator?.gpu) {
    try {
      adapter = await navigator.gpu.requestAdapter();
    } catch {}
  }
  // Lighter weights where they don't cost accuracy: half precision or 4-bit on the
  // graphics card, 8-bit on the processor.
  const f16 = !!adapter?.features?.has('shader-f16');
  const m = MODELS[model];
  let opts;
  if (!adapter) opts = { device: 'wasm', dtype: 'q8' };
  else if (m.big)
    opts = { device: 'webgpu', dtype: f16 ? { encoder_model: 'q4f16', decoder_model_merged: 'q4f16' } : { encoder_model: 'q4', decoder_model_merged: 'q4' } };
  else opts = { device: 'webgpu', dtype: { encoder_model: f16 ? 'fp16' : 'fp32', decoder_model_merged: 'q4' } };
  asr = await pipeline('automatic-speech-recognition', m.id, { ...opts, progress_callback });
  usedDevice = opts.device;
  loadedKey = key;
}

// Safety net for loops that still slip through: when a phrase of 1 to 12 words
// repeats back to back more than twice (single words: more than four times),
// keep two copies and mark the cut.
export function collapseRepeats(text) {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length < 6) return text;
  const norm = words.map((w) => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, ''));
  const out = [];
  let i = 0;
  let cut = false;
  while (i < words.length) {
    let skipped = false;
    for (let n = 1; n <= 12 && i + n * 3 <= words.length; n++) {
      let reps = 1;
      while (i + (reps + 1) * n <= words.length) {
        let same = true;
        for (let k = 0; k < n; k++) {
          if (norm[i + k] !== norm[i + reps * n + k] || !norm[i + k]) {
            same = false;
            break;
          }
        }
        if (!same) break;
        reps++;
      }
      if (reps > (n === 1 ? 4 : 2)) {
        out.push(...words.slice(i, i + 2 * n));
        i += reps * n;
        cut = skipped = true;
        break;
      }
    }
    if (!skipped) out.push(words[i++]);
  }
  return cut ? `${out.join(' ')} [repeats removed]` : text;
}

// Cut near each minute mark at the quietest moment, so a block rarely splits a word.
function blocks(audio) {
  const out = [];
  const win = Math.round(SR * 0.1);
  let start = 0;
  while (start < audio.length) {
    let end = start + BLOCK_S * SR;
    if (end >= audio.length - 5 * SR) {
      out.push([start, audio.length]);
      break;
    }
    let best = end;
    let bestE = Infinity;
    for (let s = end - 4 * SR; s + win <= end; s += win) {
      let e = 0;
      for (let i = s; i < s + win; i++) e += audio[i] * audio[i];
      if (e < bestE) {
        bestE = e;
        best = s + (win >> 1);
      }
    }
    out.push([start, best]);
    start = best;
  }
  return out;
}

async function run({ id, audio, language, task, model }) {
  if (MODELS[model].english) {
    // English-only models refuse a language or task setting.
    language = null;
    task = null;
  }
  const parts = blocks(audio);
  const segments = [];
  const t0 = performance.now();
  for (let i = 0; i < parts.length; i++) {
    const [a, b] = parts[i];
    const offset = a / SR;
    const blockEnd = b / SR;
    const decode = (extra) =>
      asr(audio.subarray(a, b), {
        chunk_length_s: 30,
        stride_length_s: 5,
        return_timestamps: true,
        language: language || null,
        task: task || null,
        ...extra,
      });
    const toSegs = (res) => {
      const list = [];
      let looped = false;
      for (const c of res.chunks || [{ text: res.text, timestamp: [0, blockEnd - offset] }]) {
        const raw = (c.text || '').trim();
        const text = collapseRepeats(raw);
        if (text !== raw) looped = true;
        if (!text) continue;
        const s = Math.min(offset + (c.timestamp?.[0] ?? 0), blockEnd);
        const e = Math.min(c.timestamp?.[1] != null ? offset + c.timestamp[1] : blockEnd, blockEnd);
        list.push({ start: s, end: Math.max(e, s), text });
      }
      return { list, looped };
    };
    let { list: fresh, looped } = toSegs(await decode({}));
    // Whisper sometimes gets stuck repeating a phrase on noisy or overlapping speech,
    // and loses the rest of that stretch. Decode this minute again, this time
    // forbidding any 8-token run (about 6 words) from repeating within a window.
    if (looped) fresh = toSegs(await decode({ no_repeat_ngram_size: 8 })).list;
    segments.push(...fresh);
    post('progress', {
      id,
      done: blockEnd,
      total: audio.length / SR,
      elapsed: (performance.now() - t0) / 1000,
      segments: fresh,
    });
  }
  post('done', { id, segments, device: usedDevice });
}

self.onmessage = async ({ data }) => {
  if (data.type !== 'run') return;
  try {
    post('stage', { id: data.id, stage: 'loading' });
    await load(data.model, data.gpu);
    post('stage', { id: data.id, stage: 'transcribing', device: usedDevice });
    await run(data);
  } catch (e) {
    post('error', { id: data.id, message: String(e?.message || e), gpu: usedDevice === 'webgpu' || !!data.gpu });
  }
};
