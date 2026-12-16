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
  user_id: string;
  workspace_id: string | null;
  folder_id: string | null;
  share_id: string | null;
}

/** Where new and listed transcripts live: a team (or null for personal) and optionally a folder. */
export interface Place {
  workspaceId: string | null;
  folderId: string | null;
}

const COLUMNS = 'id,title,file_name,model,language,task,duration_s,segments,created_at,user_id,workspace_id,folder_id,share_id';

function db() {
  if (!supabase) throw new Error('Accounts are not set up on this site.');
  return supabase.from('transcripts');
}

export async function saveTranscript(fileName: string, settings: Settings, duration: number, segments: Segment[], place: Place = { workspaceId: null, folderId: null }): Promise<string> {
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
      workspace_id: place.workspaceId,
      folder_id: place.folderId,
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

/** Newest first, in one team (or personal) and optionally one folder. A search matches the title or the text. */
export async function listTranscripts(search: string, place: Place & { userId: string }): Promise<SavedTranscript[]> {
  let q = db().select(COLUMNS).order('created_at', { ascending: false }).limit(200);
  q = place.workspaceId ? q.eq('workspace_id', place.workspaceId) : q.is('workspace_id', null).eq('user_id', place.userId);
  if (place.folderId) q = q.eq('folder_id', place.folderId);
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

export async function moveTranscript(id: string, folderId: string | null) {
  const { error } = await db().update({ folder_id: folderId }).eq('id', id);
  if (error) throw new Error(error.message);
}

/** Turns the read-only link on (returns it) or off (returns null). */
export async function setSharing(id: string, on: boolean): Promise<string | null> {
  const share_id = on ? crypto.randomUUID() : null;
  const { error } = await db().update({ share_id }).eq('id', id);
  if (error) throw new Error(error.message);
  return share_id && shareUrl(share_id);
}

export const shareUrl = (shareId: string) => `${window.location.origin}/?share=${shareId}`;

export type SharedTranscript = Pick<SavedTranscript, 'title' | 'file_name' | 'model' | 'language' | 'task' | 'duration_s' | 'segments' | 'created_at'>;

/** Anyone with the link, signed in or not. */
export async function getShared(shareId: string): Promise<SharedTranscript | null> {
  if (!supabase) throw new Error('Accounts are not set up on this site.');
  const { data, error } = await supabase.rpc('get_shared_transcript', { sid: shareId });
  if (error) throw new Error(error.message);
  return ((data as SharedTranscript[]) ?? [])[0] ?? null;
}

export async function deleteTranscript(id: string) {
  const { error } = await db().delete().eq('id', id);
  if (error) throw new Error(error.message);
}
