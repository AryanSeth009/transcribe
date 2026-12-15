import type { Segment } from '../types';

export const SR = 16000;

/** Decodes any audio or video file the browser can play into 16 kHz mono. */
export async function decodeFile(file: File): Promise<Float32Array> {
  const buf = await file.arrayBuffer();
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx({ sampleRate: SR });
  try {
    const decoded = await ctx.decodeAudioData(buf);
    if (decoded.numberOfChannels === 1) return decoded.getChannelData(0);
    const mix = new Float32Array(decoded.length);
    for (let c = 0; c < decoded.numberOfChannels; c++) {
      const d = decoded.getChannelData(c);
      for (let i = 0; i < d.length; i++) mix[i] += d[i] / decoded.numberOfChannels;
    }
    return mix;
  } finally {
    void ctx.close();
  }
}

/** Where a piece of the shortened recording sits in the original (seconds). */
export interface Piece {
  c: number;
  o: number;
  len: number;
}

const GAP = SR / 2; // half a second of silence between joined pieces

/** Joins the speech spans into one shorter recording. */
export function compact(audio: Float32Array, spans: [number, number][]): { audio: Float32Array; pieces: Piece[] } {
  let len = 0;
  for (const [a, b] of spans) len += b - a + GAP;
  const out = new Float32Array(len);
  const pieces: Piece[] = [];
  let c = 0;
  for (const [a, b] of spans) {
    out.set(audio.subarray(a, b), c);
    pieces.push({ c: c / SR, o: a / SR, len: (b - a) / SR });
    c += b - a + GAP;
  }
  return { audio: out, pieces };
}

function toOriginal(map: Piece[], t: number): number {
  let p = map[0];
  for (const q of map) {
    if (q.c <= t) p = q;
    else break;
  }
  return p.o + Math.min(Math.max(t - p.c, 0), p.len);
}

/**
 * Puts a line's timestamps back on the original recording's clock. Whisper's
 * timestamps are approximate, so a line can spill a little into a neighbouring
 * piece: only pieces that hold a fair share of the line count.
 */
export function placeOnOriginal(map: Piece[] | null, seg: Segment): Segment {
  if (!map?.length) return seg;
  const { start: s, end: e } = seg;
  const need = Math.min(3, 0.25 * Math.max(e - s, 0.1));
  const hit = map.filter((p) => Math.min(e, p.c + p.len) - Math.max(s, p.c) >= need);
  let start: number;
  let end: number;
  if (hit.length) {
    const first = hit[0];
    const last = hit[hit.length - 1];
    start = toOriginal(map, Math.max(s, first.c));
    end = toOriginal(map, Math.min(e, last.c + last.len));
  } else {
    start = toOriginal(map, s);
    end = toOriginal(map, e);
  }
  return { ...seg, start, end: Math.max(start, end) };
}
