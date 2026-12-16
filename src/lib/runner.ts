import { compact, decodeFile, placeOnOriginal, SR, type Piece } from './audio';
import { duration } from './format';
import { applyVocabulary, parseVocabulary } from './vocab';
import type { Segment, Settings, VadMessage, WhisperMessage } from '../types';
import type { Target } from './translate';

export type JobState = 'queued' | 'running' | 'done' | 'failed';

export interface Job {
  id: string;
  file: File;
  settings: Settings;
  state: JobState;
  status: string;
  progress: number;
  segments: Segment[];
  length: number;
  skipped: number;
  error?: string;
  retried?: boolean;
  /** Saving to the signed-in account's history. */
  saved?: 'saving' | 'saved' | 'failed';
  /** Hindi or English versions made after transcription, and which one is shown. */
  translations?: Partial<Record<Target, Segment[]>>;
  viewLang?: 'original' | Target;
  map: Piece[] | null;
}

const newWhisper = () => new Worker(new URL('../workers/whisper.worker.ts', import.meta.url), { type: 'module' });
const newVad = () => new Worker(new URL('../workers/vad.worker.ts', import.meta.url), { type: 'module' });

/**
 * Runs transcription jobs one at a time. Whisper stays loaded in one worker
 * between files; silence detection runs in a short-lived worker of its own.
 */
export class Transcriber {
  jobs: Job[] = [];
  private queue: Job[] = [];
  private current: Job | null = null;
  private whisper: Worker | null = null;
  private vad: Worker | null = null;

  constructor(
    private onChange: () => void,
    private onDone: (job: Job) => void = () => {},
  ) {}

  /** Lets the page record extra state on a job, such as whether it was saved. */
  patch(job: Job, p: Partial<Job>) {
    this.update(job, p);
  }

  get busy() {
    return !!this.current;
  }

  add(file: File, settings: Settings) {
    const job: Job = {
      id: Math.random().toString(36).slice(2),
      file,
      settings: { ...settings },
      state: 'queued',
      status: 'Waiting',
      progress: 0,
      segments: [],
      length: 0,
      skipped: 0,
      map: null,
    };
    this.jobs = [job, ...this.jobs];
    this.queue.push(job);
    this.changed();
    void this.next();
  }

  cancel(id: string) {
    this.queue = this.queue.filter((j) => j.id !== id);
    if (this.current?.id === id) {
      this.stopWorkers();
      this.current = null;
    }
    this.jobs = this.jobs.filter((j) => j.id !== id);
    this.changed();
    void this.next();
  }

  private changed() {
    this.onChange();
  }

  private update(job: Job, patch: Partial<Job>) {
    Object.assign(job, patch);
    this.changed();
  }

  private stopWorkers() {
    this.whisper?.terminate();
    this.whisper = null;
    this.vad?.terminate();
    this.vad = null;
  }

  private async next() {
    if (this.current) return;
    const job = this.queue.shift();
    if (!job) return;
    this.current = job;
    this.update(job, { state: 'running', status: 'Reading the audio' });

    let audio: Float32Array;
    try {
      audio = await decodeFile(job.file);
    } catch {
      this.fail(job, 'This file could not be read as audio. Try converting it to MP3 or WAV.');
      return;
    }
    if (this.current !== job) return;
    job.length = audio.length / SR;
    job.map = null;

    if (job.settings.skipSilence) {
      const spans = await this.findSpeech(job, audio);
      if (this.current !== job) return;
      if (spans) {
        if (!spans.length) {
          this.finish(job);
          return;
        }
        const c = compact(audio, spans);
        audio = c.audio;
        job.map = c.pieces;
        const skipped = job.length - audio.length / SR;
        job.skipped = skipped > 5 ? skipped : 0;
      }
    }

    if (!this.whisper) {
      this.whisper = newWhisper();
      this.whisper.onmessage = (e: MessageEvent<WhisperMessage>) => this.onWhisper(e.data);
      this.whisper.onerror = (e) => this.current && this.onWhisper({ type: 'error', id: this.current.id, message: e.message || 'The transcriber stopped unexpectedly.' });
    }
    const s = job.settings;
    this.whisper.postMessage({ type: 'run', id: job.id, audio, model: s.model, language: s.language, task: s.task, gpu: s.gpu }, [audio.buffer]);
  }

  /** Finds speech in a separate worker. Resolves null if that fails, so everything gets transcribed. */
  private findSpeech(job: Job, audio: Float32Array): Promise<[number, number][] | null> {
    return new Promise((resolve) => {
      this.update(job, { status: 'Finding where people speak', progress: 0 });
      try {
        this.vad = newVad();
      } catch {
        resolve(null);
        return;
      }
      const end = (v: [number, number][] | null) => {
        this.vad?.terminate();
        this.vad = null;
        resolve(v);
      };
      this.vad.onmessage = ({ data: m }: MessageEvent<VadMessage>) => {
        if (m.type === 'progress') this.update(job, { status: `Finding where people speak: ${Math.round(m.f * 100)}%`, progress: m.f });
        else if (m.type === 'done') end(m.spans);
        else end(null);
      };
      this.vad.onerror = () => end(null);
      this.vad.postMessage({ audio: audio.slice() });
    });
  }

  private onWhisper(m: WhisperMessage) {
    const job = this.current;
    if (!job) return;
    switch (m.type) {
      case 'download':
        this.update(job, { status: `Downloading the model, first time only: ${(m.loaded / 1e6).toFixed(0)} of ${(m.total / 1e6).toFixed(0)} MB`, progress: m.loaded / m.total });
        break;
      case 'stage':
        if (m.stage === 'loading') this.update(job, { status: 'Preparing the model' });
        else this.update(job, { progress: 0, status: `Listening to ${duration(job.length)} of audio${job.skipped ? `, skipping ${duration(job.skipped)} of silence` : ''}` });
        break;
      case 'progress': {
        const terms = parseVocabulary(job.settings.vocabulary ?? '');
        const fresh = m.segments.map((s) => ({ ...placeOnOriginal(job.map, s), text: applyVocabulary(s.text, terms) }));
        const left = (m.elapsed / m.done) * (m.total - m.done);
        this.update(job, {
          segments: [...job.segments, ...fresh],
          progress: m.done / m.total,
          status: `${Math.round((m.done / m.total) * 100)}% done, about ${duration(left)} left`,
        });
        break;
      }
      case 'done':
        this.finish(job);
        break;
      case 'error':
        // The graphics card path failed: start again on the processor before giving up.
        // The large model is too slow there, so it falls back to the accurate one.
        if (job.settings.gpu && !job.retried) {
          this.stopWorkers();
          this.current = null;
          job.retried = true;
          job.settings.gpu = false;
          if (job.settings.model === 'turbo') job.settings.model = 'small';
          this.update(job, { segments: [], status: 'Retrying without the graphics card' });
          this.queue.unshift(job);
          void this.next();
        } else this.fail(job, m.message);
        break;
    }
  }

  private finish(job: Job) {
    const lines = job.segments.length;
    this.update(job, {
      state: 'done',
      progress: 1,
      status: `Done. ${duration(job.length)} of audio, ${lines} line${lines === 1 ? '' : 's'}${job.skipped ? `, ${duration(job.skipped)} of silence skipped` : ''}`,
    });
    this.current = null;
    if (lines) this.onDone(job);
    void this.next();
  }

  private fail(job: Job, message: string) {
    this.update(job, { state: 'failed', status: 'Stopped', error: message });
    if (this.current === job) {
      this.stopWorkers();
      this.current = null;
    }
    void this.next();
  }
}

/** The lines currently shown for a job: the original or a translation. */
export function visibleSegments(job: Job): Segment[] {
  const v = job.viewLang;
  return (v && v !== 'original' && job.translations?.[v]) || job.segments;
}
