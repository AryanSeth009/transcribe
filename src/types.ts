export type ModelKey = 'tiny' | 'base' | 'small' | 'distil' | 'turbo';
export type Task = 'transcribe' | 'translate';

export interface Segment {
  start: number;
  end: number;
  text: string;
}

export interface Settings {
  model: ModelKey;
  language: string;
  task: Task;
  gpu: boolean;
  skipSilence: boolean;
  /** Names and jargon to spell correctly, one per line or comma separated. */
  vocabulary: string;
}

/** Messages the Whisper worker receives. */
export interface WhisperRequest {
  type: 'run';
  id: string;
  audio: Float32Array;
  model: ModelKey;
  language: string;
  task: Task;
  gpu: boolean;
}

/** Messages the Whisper worker sends back. */
export type WhisperMessage =
  | { type: 'download'; loaded: number; total: number }
  | { type: 'stage'; id: string; stage: 'loading' | 'transcribing'; device?: string }
  | { type: 'progress'; id: string; done: number; total: number; elapsed: number; segments: Segment[] }
  | { type: 'done'; id: string; segments: Segment[]; device: string }
  | { type: 'error'; id: string; message: string };

export type VadMessage =
  | { type: 'progress'; f: number }
  | { type: 'done'; spans: [number, number][] }
  | { type: 'error'; message: string };
export type View = 'home' | 'history';
