const { cmd } = require('./_redis');

const WALLET = /^0x[a-fA-F0-9]{40}$/;
const HANDLE = /^[A-Za-z0-9_]{1,15}$/;
const STATUS_URL = /^https:\/\/(?:www\.)?(?:x|twitter)\.com\/[A-Za-z0-9_]{1,15}\/status\/\d+/;

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};

    // Honeypot: bots fill the hidden field, humans never see it.
    if (b.website) return res.status(200).json({ ok: true });

    const x = String(b.x || '').trim().replace(/^@/, '');
    const wallet = String(b.wallet || '').trim();
    const comment = String(b.comment || '').trim().slice(0, 300);

    if (!HANDLE.test(x)) return res.status(400).json({ error: 'Enter a valid X username.' });
    if (!WALLET.test(wallet)) return res.status(400).json({ error: 'Enter a valid wallet address (0x…, 42 characters).' });
    if (!STATUS_URL.test(comment)) return res.status(400).json({ error: 'Paste the link to your comment on X.' });

    const xKey = x.toLowerCase();
    const wKey = wallet.toLowerCase();

    const newX = await cmd('SADD', 'wl:x', xKey);
    if (newX === 0) return res.status(409).json({ error: 'This X account has already applied.' });

    const entry = JSON.stringify({ x, wallet, comment, at: new Date().toISOString() });
    const newWallet = await cmd('HSETNX', 'wl:wallets', wKey, entry);
    if (newWallet === 0) {
      await cmd('SREM', 'wl:x', xKey);
      return res.status(409).json({ error: 'This wallet has already applied.' });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Server error. Try again in a moment.' });
  }
};
