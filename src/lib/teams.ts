import { supabase } from './supabase';

export interface Workspace {
  id: string;
  name: string;
  role: 'owner' | 'member';
}
export interface Member {
  user_id: string;
  email: string | null;
  role: 'owner' | 'member';
}
export interface Folder {
  id: string;
  name: string;
  workspace_id: string | null;
}

function sb() {
  if (!supabase) throw new Error('Accounts are not set up on this site.');
  return supabase;
}
const check = <T,>({ data, error }: { data: T; error: { message: string } | null }): T => {
  if (error) throw new Error(error.message);
  return data;
};

/** Teams the signed-in person belongs to. */
export async function listWorkspaces(userId: string): Promise<Workspace[]> {
  const rows = check(await sb().from('workspace_members').select('role, workspaces(id, name)').eq('user_id', userId)) as unknown as {
    role: 'owner' | 'member';
    workspaces: { id: string; name: string } | null;
  }[];
  return rows.filter((r) => r.workspaces).map((r) => ({ id: r.workspaces!.id, name: r.workspaces!.name, role: r.role }));
}

export async function createWorkspace(name: string): Promise<string> {
  const row = check(await sb().from('workspaces').insert({ name }).select('id').single()) as { id: string };
  return row.id;
}

export async function listMembers(workspaceId: string): Promise<Member[]> {
  return check(await sb().from('workspace_members').select('user_id, email, role').eq('workspace_id', workspaceId).order('joined_at')) as Member[];
}

export async function removeMember(workspaceId: string, userId: string) {
  check(await sb().from('workspace_members').delete().eq('workspace_id', workspaceId).eq('user_id', userId));
}

export async function deleteWorkspace(workspaceId: string) {
  check(await sb().from('workspaces').delete().eq('id', workspaceId));
}

/** A link that lets someone join the team for the next 14 days. */
export async function createInviteLink(workspaceId: string): Promise<string> {
  const row = check(await sb().from('invites').insert({ workspace_id: workspaceId }).select('token').single()) as { token: string };
  return `${window.location.origin}/?invite=${row.token}`;
}

export async function acceptInvite(token: string): Promise<string> {
  return check(await sb().rpc('accept_invite', { invite_token: token })) as string;
}

/** Folders in a team, or the person's own folders when workspaceId is null. */
export async function listFolders(workspaceId: string | null, userId: string): Promise<Folder[]> {
  let q = sb().from('folders').select('id, name, workspace_id').order('name');
  q = workspaceId ? q.eq('workspace_id', workspaceId) : q.is('workspace_id', null).eq('user_id', userId);
  return check(await q) as Folder[];
}

export async function createFolder(workspaceId: string | null, name: string): Promise<Folder> {
  return check(await sb().from('folders').insert({ workspace_id: workspaceId, name }).select('id, name, workspace_id').single()) as Folder;
}

export async function deleteFolder(id: string) {
  check(await sb().from('folders').delete().eq('id', id));
}
