/* MERCY leaderboard: a tiny program that runs on Netlify (not in the browser).
   It reads every account's level from Netlify Identity and sends back the best players, without anyone's email.
   The website asks it at /.netlify/functions/leaderboard (add ?me=<code> to also get your own place). */
const crypto = require('crypto');
const AVS = /^[a-z]{2,12}$/;
let cache = null; // the list is kept for a minute, so the leaderboard stays fast

const json = (status, body) => ({
  statusCode: status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=30' },
  body: JSON.stringify(body)
});
const code = id => crypto.createHash('sha256').update(String(id)).digest('hex').slice(0, 12);
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, n);

async function everyone(identity) {
  const out = [];
  for (let page = 1; page <= 50; page++) {
    const res = await fetch(identity.url + '/admin/users?page=' + page + '&per_page=100', { headers: { Authorization: 'Bearer ' + identity.token } });
    if (!res.ok) throw new Error('Identity said ' + res.status);
    const j = await res.json();
    const users = (j && j.users) || [];
    for (const u of users) {
      const md = u.user_metadata || {}, m = md.mercy;
      if (!m || typeof m !== 'object' || m.hide || !(+m.g > 0)) continue; // only players who have played, and who want to be shown
      const r = Math.round(+m.r);
      if (!(r >= 100 && r <= 5000)) continue;
      out.push({
        k: code(u.id), name: clean(md.full_name || 'Player', 16) || 'Player', r,
        g: Math.max(0, Math.round(+m.g) || 0), w: Math.max(0, Math.round(+m.w) || 0),
        av: AVS.test(m.av) ? m.av : undefined, col: AVS.test(m.col) ? m.col : undefined
      });
    }
    if (!users.length) break;
  }
  out.sort((a, b) => (b.r - a.r) || (b.w - a.w) || (a.g - b.g) || (a.name < b.name ? -1 : 1));
  return out;
}

exports.handler = async (event, context) => {
  const identity = context && context.clientContext && context.clientContext.identity;
  if (!identity || !identity.url || !identity.token) return json(503, { error: "Accounts aren't switched on for this website yet, so there's no leaderboard." });
  try {
    if (!cache || Date.now() - cache.at > 60000) cache = { at: Date.now(), list: await everyone(identity) };
  } catch (e) {
    return json(502, { error: "Couldn't load the leaderboard just now. Try again in a minute." });
  }
  const me = clean((event && event.queryStringParameters && event.queryStringParameters.me) || '', 12);
  const list = cache.list, i = me ? list.findIndex(p => p.k === me) : -1;
  return json(200, { players: list.slice(0, 50), total: list.length, me: i >= 0 ? Object.assign({ rank: i + 1 }, list[i]) : null, at: cache.at });
};
