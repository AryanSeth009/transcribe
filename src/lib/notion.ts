import type { Doc } from './exporters';

/**
 * Notion export. Notion's API can't be called from a browser directly, so two
 * small Vercel functions (api/notion-callback.js and api/notion-export.js) do
 * the sign-in exchange and page creation. The person's Notion token stays in
 * their own browser.
 */
const CLIENT_ID = import.meta.env.VITE_NOTION_CLIENT_ID as string | undefined;
export const notionEnabled = !!CLIENT_ID;
const KEY = 'transcribe-notion-token';
const PENDING = 'transcribe-notion-pending';

/** Called on load: picks up the token the callback put in the address. */
export function takeNotionToken(): boolean {
  const m = window.location.hash.match(/^#notion_token=([^&]+)/);
  if (!m) return false;
  try {
    localStorage.setItem(KEY, decodeURIComponent(m[1]));
  } catch {
    /* ignore */
  }
  history.replaceState(null, '', window.location.pathname + window.location.search);
  return true;
}

export function pendingNotionExport(): Doc | null {
  try {
    const d = sessionStorage.getItem(PENDING);
    sessionStorage.removeItem(PENDING);
    return d ? (JSON.parse(d) as Doc) : null;
  } catch {
    return null;
  }
}

/** Creates a Notion page and returns its link, or sends the person to connect Notion first. */
export async function exportToNotion(d: Doc): Promise<string | null> {
  if (!CLIENT_ID) throw new Error('Notion export is not set up on this site.');
  let tok: string | null = null;
  try {
    tok = localStorage.getItem(KEY);
  } catch {
    tok = null;
  }
  if (!tok) {
    try {
      sessionStorage.setItem(PENDING, JSON.stringify(d));
    } catch {
      /* the export just won't resume */
    }
    const redirect = `${window.location.origin}/api/notion-callback`;
    window.location.href = `https://api.notion.com/v1/oauth/authorize?client_id=${encodeURIComponent(CLIENT_ID)}&response_type=code&owner=user&redirect_uri=${encodeURIComponent(redirect)}`;
    return null;
  }
  const res = await fetch('/api/notion-export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
    body: JSON.stringify(d),
  });
  const out = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (res.status === 401) {
    localStorage.removeItem(KEY);
    throw new Error('Notion needs you to connect again. Try once more.');
  }
  if (!res.ok || !out.url) throw new Error(out.error || 'Notion export failed.');
  return out.url;
}
