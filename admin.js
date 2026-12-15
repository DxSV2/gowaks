const crypto = require('crypto');
const { cmd } = require('./_redis');

function sameKey(a, b) {
  const A = Buffer.from(String(a || ''));
  const B = Buffer.from(String(b || ''));
  return A.length === B.length && crypto.timingSafeEqual(A, B);
}

// Stop spreadsheet apps from running cells that start with = + - @
function cell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');

  const adminKey = process.env.ADMIN_KEY;
  if (!adminKey) return res.status(500).json({ error: 'ADMIN_KEY is not set on Vercel.' });
  if (!sameKey(req.headers['x-admin-key'], adminKey)) {
    return res.status(401).json({ error: 'Wrong admin key.' });
  }

  try {
    if (req.method === 'DELETE') {
      const w = String(req.query.wallet || '').toLowerCase();
      const raw = await cmd('HGET', 'wl:wallets', w);
      if (raw) {
        const e = JSON.parse(raw);
        await cmd('HDEL', 'wl:wallets', w);
        await cmd('SREM', 'wl:x', String(e.x).toLowerCase());
      }
      return res.status(200).json({ ok: true });
    }

    const vals = (await cmd('HVALS', 'wl:wallets')) || [];
    const rows = vals.map((v) => JSON.parse(v)).sort((a, b) => (a.at < b.at ? -1 : 1));

    if (req.query.format === 'csv') {
      const lines = ['no,x_username,wallet,comment_link,applied_at'];
      rows.forEach((r, i) => lines.push([i + 1, r.x, r.wallet, r.comment, r.at].map(cell).join(',')));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="gowaks-whitelist.csv"');
      return res.status(200).send(lines.join('\n'));
    }

    return res.status(200).json({ count: rows.length, rows });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Server error.' });
  }
};
