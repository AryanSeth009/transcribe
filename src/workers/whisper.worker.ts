/// <reference lib="webworker" />
// Runs Whisper in the visitor's browser. Audio never leaves their device.
import { pipeline, env, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers';
import { model as modelInfo } from '../lib/models';
import { collapseRepeats } from '../lib/repeats';
import type { ModelKey, Segment, WhisperMessage, WhisperRequest } from '../types';

declare const self: DedicatedWorkerGlobalScope;

env.allowLocalModels = false;

const SR = 16000;
const BLOCK_S = 60; // one minute at a time, so progress and text arrive steadily

let asr: AutomaticSpeechRecognitionPipeline | null = null;
let loadedKey = '';
let usedDevice = 'wasm';

const post = (m: WhisperMessage) => self.postMessage(m);

interface GpuAdapter {
  features: { has(f: string): boolean };
}

async function load(key: ModelKey, wantGpu: boolean) {
  const cacheKey = `${key}|${wantGpu}`;
  if (asr && loadedKey === cacheKey) return;
  if (asr) {
    await asr.dispose();
    asr = null;
  }

  const files = new Map<string, { loaded: number; total: number }>();
  const progress_callback = (p: { status: string; file?: string; loaded?: number; total?: number }) => {
    if (p.status !== 'progress' || !p.total || !p.file) return;
    files.set(p.file, { loaded: p.loaded ?? 0, total: p.total });
    let loaded = 0;
    let total = 0;
    for (const f of files.values()) {
      loaded += f.loaded;
      total += f.total;
    }
    post({ type: 'download', loaded, total });
  };

  // Only ask for the graphics card when the browser can really give us one.
  // If it still fails, the page starts again on the processor.
  let adapter: GpuAdapter | null = null;
  const gpu = (self.navigator as unknown as { gpu?: { requestAdapter(): Promise<GpuAdapter | null> } }).gpu;
  if (wantGpu && gpu) {
    try {
      adapter = await gpu.requestAdapter();
    } catch {
      adapter = null;
    }
  }

  // Lighter weights where they don't cost accuracy: half precision or 4-bit on
  // the graphics card, 8-bit on the processor.
  const f16 = !!adapter?.features.has('shader-f16');
  const m = modelInfo(key);
  const opts = !adapter
    ? { device: 'wasm' as const, dtype: 'q8' as const }
    : m.gpuOnly
      ? { device: 'webgpu' as const, dtype: f16 ? { encoder_model: 'q4f16' as const, decoder_model_merged: 'q4f16' as const } : { encoder_model: 'q4' as const, decoder_model_merged: 'q4' as const } }
      : { device: 'webgpu' as const, dtype: { encoder_model: f16 ? ('fp16' as const) : ('fp32' as const), decoder_model_merged: 'q4' as const } };

  asr = (await pipeline('automatic-speech-recognition', m.id, { ...opts, progress_callback })) as AutomaticSpeechRecognitionPipeline;
  usedDevice = opts.device;
  loadedKey = cacheKey;
}

/** Cuts near each minute mark at the quietest moment, so a block rarely splits a word. */
function blocks(audio: Float32Array): [number, number][] {
  const out: [number, number][] = [];
  const win = Math.round(SR * 0.1);
  let start = 0;
  while (start < audio.length) {
    const end = start + BLOCK_S * SR;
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

interface Chunk {
  text: string;
  timestamp: [number, number | null];
}

async function run({ id, audio, language, task, model }: WhisperRequest) {
  // English-only models refuse a language or task setting.
  const english = !!modelInfo(model).english;
  const parts = blocks(audio);
  const segments: Segment[] = [];
  const t0 = performance.now();

  for (const [a, b] of parts) {
    const offset = a / SR;
    const blockEnd = b / SR;
    const decode = async (extra: Record<string, unknown>) => {
      const res = (await asr!(audio.subarray(a, b), {
        chunk_length_s: 30,
        stride_length_s: 5,
        return_timestamps: true,
        ...(english ? {} : { language: language || undefined, task }),
        ...extra,
      })) as { text: string; chunks?: Chunk[] };
      const list: Segment[] = [];
      let looped = false;
      for (const c of res.chunks ?? [{ text: res.text, timestamp: [0, blockEnd - offset] as [number, number] }]) {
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

    let { list: fresh, looped } = await decode({});
    // Whisper sometimes gets stuck repeating a phrase on noisy or overlapping
    // speech and loses the rest of that stretch. Decode this minute again, this
    // time forbidding any 8-token run (about 6 words) from repeating.
    if (looped) fresh = (await decode({ no_repeat_ngram_size: 8 })).list;

    segments.push(...fresh);
    post({ type: 'progress', id, done: blockEnd, total: audio.length / SR, elapsed: (performance.now() - t0) / 1000, segments: fresh });
  }
  post({ type: 'done', id, segments, device: usedDevice });
}

self.onmessage = async ({ data }: MessageEvent<WhisperRequest>) => {
  if (data.type !== 'run') return;
  try {
    post({ type: 'stage', id: data.id, stage: 'loading' });
    await load(data.model, data.gpu);
    post({ type: 'stage', id: data.id, stage: 'transcribing', device: usedDevice });
    await run(data);
  } catch (e) {
    post({ type: 'error', id: data.id, message: String((e as Error)?.message ?? e) });
  }
};
