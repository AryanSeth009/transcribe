import { transcriptHeader } from './format';
import { model as modelInfo } from './models';
import type { Job } from './runner';

export function jobHeader(job: Job): string {
  const s = job.settings;
  const m = modelInfo(s.model);
  return transcriptHeader(job.file.name, m.name, m.english ? 'english' : s.language || null, m.english ? 'transcribe' : s.task);
}

export const baseName = (n: string) => n.replace(/\.[^.]+$/, '');
