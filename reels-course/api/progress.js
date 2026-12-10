// Vercel serverless function: saves and loads course progress in Upstash Redis.
// Same setup as the switch-25 tracker. Needs the Upstash Redis integration (Vercel Marketplace),
// which sets KV_REST_API_URL and KV_REST_API_TOKEN (UPSTASH_REDIS_REST_* also work).

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const KEY_RE = /^[a-f0-9]{64}$/;
const MAX_BYTES = 400_000;

async function redis(command) {
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  });
  if (!r.ok) throw new Error(`redis ${r.status}`);
  return (await r.json()).result;
}

async function readBody(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!URL_ || !TOKEN) return res.status(503).json({ error: 'not_configured' });

  try {
    if (req.method === 'GET') {
      const key = String(req.query?.key ?? new URL(req.url, 'http://x').searchParams.get('key') ?? '');
      if (!KEY_RE.test(key)) return res.status(400).json({ error: 'bad_key' });
      const raw = await redis(['GET', `rto:${key}`]);
      return res.status(200).json({ data: raw ? JSON.parse(raw) : null });
    }

    if (req.method === 'PUT' || req.method === 'POST') {
      const body = await readBody(req);
      const key = String(body?.key ?? '');
      if (!KEY_RE.test(key)) return res.status(400).json({ error: 'bad_key' });
      const json = JSON.stringify(body.data ?? null);
      if (json.length > MAX_BYTES) return res.status(413).json({ error: 'too_large' });
      await redis(['SET', `rto:${key}`, json]);
      return res.status(200).json({ ok: true });
    }

    res.setHeader('Allow', 'GET, PUT');
    return res.status(405).json({ error: 'method_not_allowed' });
  } catch (e) {
    return res.status(500).json({ error: 'server_error' });
  }
}
