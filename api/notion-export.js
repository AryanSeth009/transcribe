// Creates a Notion page with the transcript, under the first page the person
// shared with the app when they connected Notion.
const NOTION = 'https://api.notion.com/v1';
const headers = (token) => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'Notion-Version': '2022-06-28' });
const pad = (n) => String(n).padStart(2, '0');
const ts = (s) => `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(Math.floor(s) % 60)}`;
const rich = (content, extra = {}) => ({ type: 'text', text: { content: String(content).slice(0, 2000) }, annotations: extra });

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  if (!token) return res.status(401).json({ error: 'Not connected to Notion' });
  const { title = 'Transcript', header = '', segments = [] } = req.body || {};

  const search = await fetch(`${NOTION}/search`, {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({ filter: { property: 'object', value: 'page' }, page_size: 1 }),
  });
  if (search.status === 401) return res.status(401).json({ error: 'Notion access expired' });
  const found = await search.json();
  const parent = found.results?.[0]?.id;
  if (!parent) return res.status(400).json({ error: 'Share at least one Notion page with Transcribe when you connect, so there is somewhere to put transcripts.' });

  const blocks = [
    { object: 'block', type: 'paragraph', paragraph: { rich_text: [rich(header, { italic: true, color: 'gray' })] } },
    ...segments.map((s) => ({
      object: 'block',
      type: 'paragraph',
      paragraph: { rich_text: [rich(`${ts(s.start)}  `, { bold: true, color: 'green' }), rich(s.text)] },
    })),
  ];
  const page = await fetch(`${NOTION}/pages`, {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({ parent: { page_id: parent }, properties: { title: { title: [rich(title)] } }, children: blocks.slice(0, 100) }),
  });
  const created = await page.json();
  if (!page.ok) return res.status(page.status).json({ error: created.message || 'Notion refused the page' });
  // Notion takes at most 100 blocks per request.
  for (let i = 100; i < blocks.length; i += 100) {
    const more = await fetch(`${NOTION}/blocks/${created.id}/children`, { method: 'PATCH', headers: headers(token), body: JSON.stringify({ children: blocks.slice(i, i + 100) }) });
    if (!more.ok) break;
  }
  res.status(200).json({ url: created.url });
}
