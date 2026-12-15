import type { Segment, Settings } from '../types';
import { model as modelInfo } from './models';
import { supabase } from './supabase';

export interface SavedTranscript {
  id: string;
  title: string;
  file_name: string;
  model: string;
  language: string | null;
  task: string;
  duration_s: number;
  segments: Segment[];
  created_at: string;
}

const COLUMNS = 'id,title,file_name,model,language,task,duration_s,segments,created_at';

function db() {
  if (!supabase) throw new Error('Accounts are not set up on this site.');
  return supabase.from('transcripts');
}

export async function saveTranscript(fileName: string, settings: Settings, duration: number, segments: Segment[]): Promise<string> {
  const m = modelInfo(settings.model);
  const { data, error } = await db()
    .insert({
      title: fileName.replace(/\.[^.]+$/, ''),
      file_name: fileName,
      model: m.name,
      language: m.english ? 'english' : settings.language || null,
      task: m.english ? 'transcribe' : settings.task,
      duration_s: duration,
      segments,
      full_text: segments.map((s) => s.text).join(' '),
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

/** Newest first. A search matches the title or anywhere in the text. */
export async function listTranscripts(search: string): Promise<SavedTranscript[]> {
  let q = db().select(COLUMNS).order('created_at', { ascending: false }).limit(200);
  const s = search.trim().replace(/[%_,()]/g, ' ');
  if (s) q = q.or(`title.ilike.%${s}%,full_text.ilike.%${s}%`);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as SavedTranscript[];
}

export async function renameTranscript(id: string, title: string) {
  const { error } = await db().update({ title }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteTranscript(id: string) {
  const { error } = await db().delete().eq('id', id);
  if (error) throw new Error(error.message);
}
