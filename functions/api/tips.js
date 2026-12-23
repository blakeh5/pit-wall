// Shared store for Family tipping (Cloudflare Pages Function).
// Off until a KV namespace is bound to this Pages project as TIPS; until then the site shares tips by link instead.
// GET ?ping=1 -> {ok}; GET ?room=<code> -> tips; POST ?room=<code> merges {p, t} and returns the result.
const MAX = 60000, ROOM = /^[a-z0-9]{8,16}$/, ID = /^[a-z0-9]{1,12}$/, RACE = /^\d{4}-(\d{1,2}|s)$/, REF = /^[a-z0-9_]{1,40}$/;
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
function clean(b, now) {
  const p = {}, t = {};
  for (const [i, v] of Object.entries((b && b.p) || {}).slice(0, 20)) if (ID.test(i) && v && typeof v.n === 'string') p[i] = { n: v.n.slice(0, 14), c: /^#[0-9A-Fa-f]{6}$/.test(v.c) ? v.c : '#888888', at: Math.min(+v.at || 0, now), ...(v.x ? { x: 1 } : {}) };
  for (const [r, m] of Object.entries((b && b.t) || {}).slice(0, 120)) if (RACE.test(r) && m) { t[r] = {}; for (const [i, v] of Object.entries(m).slice(0, 20)) if (ID.test(i) && v && Array.isArray(v.v)) t[r][i] = { v: v.v.slice(0, 4).map(x => typeof x === 'string' && REF.test(x) ? x : null), at: Math.min(+v.at || 0, now) }; }
  return { p, t };
}
export function merge(a, b, now) {
  for (const [i, v] of Object.entries(b.p)) if (!a.p[i] || v.at > a.p[i].at) a.p[i] = v;
  // a changed tip is stamped with the server's clock, so a phone with the wrong time can't tip after the cut-off
  for (const [r, m] of Object.entries(b.t)) { a.t[r] = a.t[r] || {}; for (const [i, v] of Object.entries(m)) { const o = a.t[r][i]; if (!o || (v.at > o.at && JSON.stringify(o.v) !== JSON.stringify(v.v))) a.t[r][i] = { v: v.v, at: now }; } }
  return a;
}
export async function onRequest({ request, env }) {
  const u = new URL(request.url); if (!env.TIPS) return json({ ok: false }, 501); if (u.searchParams.get('ping')) return json({ ok: true });
  const room = u.searchParams.get('room') || ''; if (!ROOM.test(room)) return json({ error: 'Bad code' }, 400);
  const cur = (await env.TIPS.get('room:' + room, 'json')) || { p: {}, t: {} }; if (request.method === 'GET') return json(cur); if (request.method !== 'POST') return json({ error: 'Not allowed' }, 405);
  const txt = await request.text(); if (txt.length > MAX) return json({ error: 'Too big' }, 413); let b; try { b = JSON.parse(txt); } catch (e) { return json({ error: 'Bad data' }, 400); }
  const now = Date.now(), before = JSON.stringify(cur), out = merge(cur, clean(b, now), now), s = JSON.stringify(out); if (s.length > MAX) return json({ error: 'Room is full' }, 413);
  if (s !== before) await env.TIPS.put('room:' + room, s, { expirationTtl: 400 * 86400 }); return json(out);
}
