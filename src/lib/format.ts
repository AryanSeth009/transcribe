import type { Segment } from '../types';
import { LANGUAGES } from './models';

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** 00:01:02, or 00:01:02,345 for subtitles. */
export function timestamp(seconds: number, srt = false): string {
  const ms = Math.round(seconds * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor(ms / 60000) % 60;
  const s = Math.floor(ms / 1000) % 60;
  return srt ? `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms % 1000, 3)}` : `${pad(h)}:${pad(m)}:${pad(s)}`;
}

export function duration(s: number): string {
  if (s < 60) return `${Math.round(s)} s`;
  if (s < 600) return `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
  return `${Math.round(s / 60)} min`;
}

export function toText(header: string, segments: Segment[]): string {
  return `${header}\n\n${segments.map((s) => `[${timestamp(s.start)} - ${timestamp(s.end)}] ${s.text}`).join('\n')}\n`;
}

export function toSrt(segments: Segment[]): string {
  return segments.map((s, i) => `${i + 1}\n${timestamp(s.start, true)} --> ${timestamp(s.end, true)}\n${s.text}\n`).join('\n');
}

export function download(name: string, text: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Copies with the clipboard API, or the older execCommand where that is missing. */
export async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    /* fall through */
  }
  const t = document.createElement('textarea');
  t.value = text;
  t.setAttribute('readonly', '');
  t.style.position = 'fixed';
  t.style.opacity = '0';
  document.body.append(t);
  t.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  t.remove();
  return ok;
}

/** First line of a .txt transcript, e.g. "Transcript of call.mp3 (whisper-base in the browser, language: Hindi)". */
export function transcriptHeader(fileName: string, modelName: string, language: string | null, task: string): string {
  const lang = language ? LANGUAGES.find(([v]) => v === language)?.[1] : '';
  return `Transcript of ${fileName} (${modelName} in the browser${lang ? `, language: ${lang}` : ''}${task === 'translate' ? ', translated to English' : ''})`;
}
