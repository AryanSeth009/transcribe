/// <reference lib="webworker" />
// Translates transcript lines between Hindi and English in the browser (Helsinki-NLP OPUS-MT models).
import { pipeline, env, type TranslationPipeline } from '@huggingface/transformers';

declare const self: DedicatedWorkerGlobalScope;
env.allowLocalModels = false;

const MODELS = { hi: 'Xenova/opus-mt-en-hi', en: 'Xenova/opus-mt-hi-en' } as const;
export type Target = keyof typeof MODELS;

const loaded: Partial<Record<Target, TranslationPipeline>> = {};

self.onmessage = async ({ data }: MessageEvent<{ target: Target; texts: string[] }>) => {
  try {
    const files = new Map<string, { loaded: number; total: number }>();
    loaded[data.target] ??= (await pipeline('translation', MODELS[data.target], {
      dtype: 'q8',
      progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
        if (p.status !== 'progress' || !p.file || !p.total) return;
        files.set(p.file, { loaded: p.loaded ?? 0, total: p.total });
        let l = 0;
        let t = 0;
        for (const f of files.values()) {
          l += f.loaded;
          t += f.total;
        }
        self.postMessage({ type: 'download', loaded: l, total: t });
      },
    })) as TranslationPipeline;
    const tr = loaded[data.target]!;
    const out: string[] = [];
    for (let i = 0; i < data.texts.length; i++) {
      const text = data.texts[i].trim();
      if (!text) {
        out.push('');
        continue;
      }
      const res = (await tr(text, { max_new_tokens: 256 })) as { translation_text: string }[];
      out.push(res[0]?.translation_text ?? '');
      self.postMessage({ type: 'progress', done: i + 1, total: data.texts.length });
    }
    self.postMessage({ type: 'done', texts: out });
  } catch (e) {
    self.postMessage({ type: 'error', message: String((e as Error)?.message ?? e) });
  }
};
