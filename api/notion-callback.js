// Notion sign-in: swaps the one-time code for the person's access token and hands
// it back to the page in the address fragment, which never reaches a server.
// Needs NOTION_CLIENT_ID and NOTION_CLIENT_SECRET in Vercel's environment variables.
export default async function handler(req, res) {
  const code = req.query.code;
  if (!code) return res.redirect(302, '/?notion=cancelled');
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const redirect_uri = `https://${host}/api/notion-callback`;
  const auth = Buffer.from(`${process.env.NOTION_CLIENT_ID}:${process.env.NOTION_CLIENT_SECRET}`).toString('base64');
  const r = await fetch('https://api.notion.com/v1/oauth/token', {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json', 'Notion-Version': '2022-06-28' },
    body: JSON.stringify({ grant_type: 'authorization_code', code, redirect_uri }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.access_token) return res.redirect(302, '/?notion=failed');
  res.redirect(302, `/?notion=connected#notion_token=${encodeURIComponent(data.access_token)}`);
}
