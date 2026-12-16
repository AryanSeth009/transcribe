import { toHtml, type Doc } from './exporters';

/**
 * Google Docs export, entirely in the browser. It asks only for the
 * "drive.file" permission: the app can see files it creates and nothing else
 * in the person's Drive, which Google does not require a review for.
 */
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
export const googleEnabled = !!CLIENT_ID;

interface TokenClient {
  requestAccessToken(o?: { prompt?: string }): void;
}
interface Gis {
  accounts: { oauth2: { initTokenClient(c: { client_id: string; scope: string; callback: (r: { access_token?: string; error?: string }) => void }): TokenClient } };
}

let token: { value: string; until: number } | null = null;

function loadGis(): Promise<Gis> {
  const w = window as unknown as { google?: Gis };
  if (w.google?.accounts) return Promise.resolve(w.google);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.onload = () => resolve((window as unknown as { google: Gis }).google);
    s.onerror = () => reject(new Error('Could not reach Google.'));
    document.head.append(s);
  });
}

async function getToken(): Promise<string> {
  if (token && token.until > Date.now()) return token.value;
  const gis = await loadGis();
  return new Promise((resolve, reject) => {
    const client = gis.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID!,
      scope: 'https://www.googleapis.com/auth/drive.file',
      callback: (r) => {
        if (!r.access_token) return reject(new Error(r.error || 'Google sign-in was cancelled.'));
        token = { value: r.access_token, until: Date.now() + 50 * 60 * 1000 };
        resolve(r.access_token);
      },
    });
    client.requestAccessToken();
  });
}

/** Creates a Google Doc from the transcript and returns its link. */
export async function exportToGoogleDocs(d: Doc): Promise<string> {
  if (!CLIENT_ID) throw new Error('Google Docs export is not set up on this site.');
  const access = await getToken();
  const boundary = 'transcribe' + Math.random().toString(36).slice(2);
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    JSON.stringify({ name: d.title, mimeType: 'application/vnd.google-apps.document' }) +
    `\r\n--${boundary}\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n${toHtml(d)}\r\n--${boundary}--`;
  const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
    method: 'POST',
    headers: { Authorization: `Bearer ${access}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });
  if (!res.ok) throw new Error(`Google Docs said no (${res.status}).`);
  const { id } = (await res.json()) as { id: string };
  return `https://docs.google.com/document/d/${id}/edit`;
}
