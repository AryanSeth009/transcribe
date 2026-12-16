import type { Segment } from '../types';

export type Target = 'hi' | 'en';
export const TARGET_NAME: Record<Target, string> = { hi: 'Hindi', en: 'English' };

/** Rough guess at which way to translate: Devanagari text goes to English, anything else to Hindi. */
export function suggestTarget(segments: Segment[]): Target {
  const sample = segments.slice(0, 20).map((s) => s.text).join(' ');
  const deva = (sample.match(/[ऀ-ॿ]/g) ?? []).length;
  return deva > sample.length * 0.2 ? 'en' : 'hi';
}

/**
 * Translates each line, keeping its timestamps. The model (about 110 MB)
 * downloads once per direction and is cached by the browser.
 */
export function translateSegments(segments: Segment[], target: Target, onStatus: (s: string) => void): Promise<Segment[]> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('../workers/translate.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = ({ data: m }) => {
      if (m.type === 'download') onStatus(`Downloading the ${TARGET_NAME[target]} translator, first time only: ${Math.round((m.loaded / m.total) * 100)}%`);
      else if (m.type === 'progress') onStatus(`Translating to ${TARGET_NAME[target]}: ${m.done} of ${m.total} lines`);
      else if (m.type === 'done') {
        w.terminate();
        resolve(segments.map((s, i) => ({ ...s, text: m.texts[i] || s.text })));
      } else {
        w.terminate();
        reject(new Error(m.message));
      }
    };
    w.onerror = (e) => {
      w.terminate();
      reject(new Error(e.message || 'The translator stopped unexpectedly.'));
    };
    w.postMessage({ target, texts: segments.map((s) => s.text) });
  });
}
