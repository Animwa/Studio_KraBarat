// Vercel Serverless Function: /api/gas
// Menyembunyikan URL Web App Google Apps Script di sisi server (process.env.GAS_WEBAPP_URL)

function validateGasUrl(rawUrl: string | undefined): string | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (parsed.hostname !== 'script.google.com') return null;
  if (!parsed.pathname.endsWith('/exec')) return null;
  if (parsed.search || parsed.hash) return null;
  return parsed.toString();
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({
      status: 'error',
      code: 'ACCESS_REQUIRED',
      message: 'Metode tidak diizinkan. Gunakan POST.',
    });
    return;
  }

  const gasUrl = validateGasUrl(process.env.GAS_WEBAPP_URL);
  if (!gasUrl) {
    res.status(500).json({
      status: 'error',
      message: 'GAS_WEBAPP_URL belum dikonfigurasi atau format tidak valid.',
    });
    return;
  }

  try {
    const rawBody = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const action = typeof rawBody.action === 'string' ? rawBody.action.trim() : '';
    if (!action) {
      res.status(400).json({ status: 'error', message: 'Parameter action wajib diisi.' });
      return;
    }

    const upstream = await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(rawBody),
      redirect: 'follow',
    });

    const text = await upstream.text();
    try {
      const json = JSON.parse(text);
      res.status(upstream.ok ? 200 : 502).json(json);
    } catch {
      res.status(502).json({
        status: 'error',
        message: 'Respons Google Apps Script bukan JSON valid.',
      });
    }
  } catch {
    res.status(502).json({
      status: 'error',
      message: 'Gagal menghubungi backend Google Apps Script.',
    });
  }
}
