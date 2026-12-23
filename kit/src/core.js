/* ===== Pit Wall core: utils, settings, haptics, cache, data, router, header ===== */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const num = v => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
const sum = a => a.reduce((x, y) => x + y, 0);
const uniq = a => [...new Set(a)];
const by = (f, dir = 1) => (a, b) => { const x = f(a), y = f(b); return x < y ? -dir : x > y ? dir : 0; };
const groupBy = (a, f) => a.reduce((m, x) => { const k = f(x); (m[k] = m[k] || []).push(x); return m; }, {});
const fmtPts = p => { const n = num(p); return Number.isInteger(n) ? String(n) : n.toFixed(1); };
const ordinal = n => { n = +n; const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };

/* lap time "1:21.046" -> seconds */
function lapSecs(t) {
  if (!t) return null; t = String(t).trim();
  const m = t.match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/); if (!m) return null;
  return (m[1] ? +m[1] * 60 : 0) + +m[2];
}
function fmtLap(s, dp = 3) {
  if (s == null || isNaN(s)) return '—';
  const m = Math.floor(s / 60), r = s - m * 60;
  return (m ? m + ':' + (r < 10 ? '0' : '') : '') + r.toFixed(dp);
}
/* times read "2:00pm" */
function fmtTime(d) {
  let h = d.getHours(), m = d.getMinutes(); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12;
  return h + ':' + String(m).padStart(2, '0') + ap;
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function fmtDate(d, withDay = true) { return (withDay ? DAY[d.getDay()] + ' ' : '') + d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); }
function raceDate(r) { return new Date(r.date + 'T' + (r.time || '12:00:00Z')); }
function age(dob, at = new Date()) { const d = new Date(dob); let a = at.getFullYear() - d.getFullYear(); if (at.getMonth() < d.getMonth() || (at.getMonth() === d.getMonth() && at.getDate() < d.getDate())) a--; return a; }
const dname = D => D ? (D.givenName + ' ' + D.familyName) : '';
const dshort = D => D ? (D.code || D.familyName.slice(0, 3).toUpperCase()) : '';
const dlast = D => D ? D.familyName : '';

/* ---------- Settings (device only) ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('pw.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('pw.' + k, JSON.stringify(v)); } catch (e) { } }
};
const Settings = {
  theme: store.get('theme', 'system'), size: store.get('size', 'normal'), vib: store.get('vib', true),
  apply() {
    const dark = this.theme === 'dark' || (this.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.dataset.size = this.size;
    const m = $('meta[name=theme-color]'); if (m) m.content = '#1B1E24';
  },
  save(k, v) { this[k] = v; store.set(k, v); this.apply(); }
};
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => Settings.apply()); } catch (e) { }

/* ---------- Haptics ---------- */
let hapLabel = null;
function tick() {
  if (!Settings.vib) return;
  try {
    if (navigator.vibrate) { navigator.vibrate(8); return; }
    if (!hapLabel) {
      hapLabel = document.createElement('label'); hapLabel.className = 'hapt'; hapLabel.setAttribute('aria-hidden', 'true');
      const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1;
      hapLabel.appendChild(i); document.body.appendChild(hapLabel);
    }
    /* iOS: the switch tick focuses the hidden checkbox, which can scroll the page to it; put the view back */
    const x = scrollX, y = scrollY;
    hapLabel.click();
    const inp = hapLabel.firstChild; if (document.activeElement === inp) inp.blur();
    if (scrollY !== y || scrollX !== x) scrollTo(x, y);
  } catch (e) { }
}
document.addEventListener('click', e => {
  if (e.target.closest('.hapt')) return;
  if (e.target.closest('a,button,.seg button,th,[data-href],select')) tick();
}, true);

/* ---------- Cache (IndexedDB, falls back to memory) ---------- */
const Cache = {
  db: undefined, mem: new Map(),
  open() {
    if (this.db !== undefined) return Promise.resolve(this.db);
    return new Promise(res => {
      try {
        const r = indexedDB.open('pitwall', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('c');
        r.onsuccess = () => { this.db = r.result; res(this.db); };
        r.onerror = () => { this.db = null; res(null); };
      } catch (e) { this.db = null; res(null); }
    });
  },
  async get(k) {
    if (this.mem.has(k)) return this.mem.get(k);
    const db = await this.open(); if (!db) return null;
    return new Promise(res => {
      try { const q = db.transaction('c').objectStore('c').get(k); q.onsuccess = () => { if (q.result) this.mem.set(k, q.result); res(q.result || null); }; q.onerror = () => res(null); }
      catch (e) { res(null); }
    });
  },
  async set(k, v) {
    this.mem.set(k, v); const db = await this.open(); if (!db) return;
    try { db.transaction('c', 'readwrite').objectStore('c').put(v, k); } catch (e) { }
  },
  /* write straight to IndexedDB without keeping a copy in memory (used by the bulk download) */
  async setQuiet(k, v) {
    const db = await this.open(); if (!db) return false;
    return new Promise(res => { try { const tx = db.transaction('c', 'readwrite'); tx.objectStore('c').put(v, k); tx.oncomplete = () => res(true); tx.onerror = tx.onabort = () => res(false); } catch (e) { res(false); } });
  },
  async keys() {
    const db = await this.open(); if (!db) return [];
    return new Promise(res => { try { const q = db.transaction('c').objectStore('c').getAllKeys(); q.onsuccess = () => res(q.result || []); q.onerror = () => res([]); } catch (e) { res([]); } });
  },
  async clear() {
    this.mem.clear(); const db = await this.open(); if (!db) return;
    try { db.transaction('c', 'readwrite').objectStore('c').clear(); } catch (e) { }
  }
};

/* ---------- Polite request queue per host ---------- */
const HOSTS = {
  jol: { base: 'https://api.jolpi.ca/ergast/f1/', gap: 300 },
  of1: { base: 'https://api.openf1.org/v1/', gap: 420 }
};
const qState = {};
function queued(host, fn) {
  const st = qState[host] || (qState[host] = { chain: Promise.resolve(), last: 0 });
  const p = st.chain.then(async () => {
    const wait = Math.max(st.last + HOSTS[host].gap, st.pause || 0) - Date.now(); if (wait > 0) await sleep(wait);
    st.last = Date.now(); return fn();
  });
  st.chain = p.catch(() => { }); return p;
}
const inflight = new Map();
const MIN = 60e3, HOUR = 3600e3, DAYMS = 86400e3;
async function getJSON(host, path, ttl = 20 * MIN) {
  const url = HOSTS[host].base + path, key = host + ':' + path;
  const hit = await Cache.get(key);
  if (hit && Date.now() - hit.t < ttl) return hit.d;
  if (inflight.has(key)) return inflight.get(key);
  const p = (async () => {
    const st = () => qState[host] || (qState[host] = { chain: Promise.resolve(), last: 0 });
    /* Jolpica has the hosted copy to fall back on, so give up on it sooner */
    const backoff = host === 'jol' ? [800] : [1200, 3000], N = host === 'jol' ? 2 : 3;
    for (let attempt = 0; attempt < N; attempt++) {
      try {
        const res = await queued(host, () => fetch(url, { headers: { Accept: 'application/json' } }));
        if (res.status === 429 || res.status >= 500) { if (attempt === N - 1) break; st().pause = Date.now() + backoff[attempt]; await sleep(backoff[attempt]); continue; }
        if (!res.ok) throw Object.assign(new Error('HTTP ' + res.status), { hard: true });
        const d = await res.json(); await Cache.set(key, { t: Date.now(), d }); return d;
      } catch (e) {
        /* a blocked or rate-limited response shows up as a network error in the browser */
        if (e.hard || attempt === N - 1) { if (hit) return hit.d; if (!e.hard) e.busy = true; throw e; }
        await sleep(backoff[attempt]);
      }
    }
    if (hit) return hit.d; throw Object.assign(new Error('Data service busy'), { busy: true });
  })();
  inflight.set(key, p);
  try { return await p; } finally { inflight.delete(key); }
}

/* ---------- Jolpica (Ergast-compatible) ---------- */
let CUR = null; // current season number, set at boot
function ttlFor(path) {
  const m = path.match(/^(\d{4})\//) || path.match(/^(\d{4})\.json/);
  if (m && CUR && +m[1] < CUR) return 30 * DAYMS;
  if (/^(drivers|constructors|circuits)(\.json|\/[a-z_0-9]+\.json)/.test(path)) return 3 * DAYMS;
  if (/^(drivers|constructors|circuits)\//.test(path)) return 12 * HOUR;
  return 20 * MIN;
}
function mergeRaces(all) {
  const map = new Map();
  for (const r of all) {
    const k = r.season + '-' + r.round;
    if (!map.has(k)) { map.set(k, { ...r }); continue; }
    const m = map.get(k);
    for (const f of ['Results', 'QualifyingResults', 'SprintResults', 'PitStops']) if (r[f]) m[f] = (m[f] || []).concat(r[f]);
    if (r.Laps) {
      const lm = new Map((m.Laps || []).map(l => [l.number, l]));
      for (const l of r.Laps) { if (lm.has(l.number)) lm.get(l.number).Timings = lm.get(l.number).Timings.concat(l.Timings); else lm.set(l.number, { ...l }); }
      m.Laps = [...lm.values()].sort(by(l => +l.number));
    }
  }
  return [...map.values()];
}
/* Fetch every page of a query and merge into one MRData-like table. */
async function J(path, opts = {}) {
  if (!opts.live) {
    try { const t = await LOCAL.query(path); if (t) return t; } catch (e) { }
  }
  /* if the live service failed recently, go straight to the hosted copy rather than waiting on retries */
  if (!opts.live && LOCAL.downUntil > Date.now()) { const t = await LOCAL.query(path, true).catch(() => null); if (t) return t; }
  try { return await Jlive(path, opts); }
  catch (e) {
    /* live service busy: fall back to the hosted copy even if it is a day behind */
    LOCAL.downUntil = Date.now() + 2 * 60 * 1000;
    const t = opts.live ? null : await LOCAL.query(path, true).catch(() => null);
    if (t) return t; throw e;
  }
}
async function Jlive(path, opts = {}) {
  const ttl = opts.ttl ?? ttlFor(path), limit = 100;
  const sep = path.includes('?') ? '&' : '?';
  const first = await getJSON('jol', path + sep + 'limit=' + limit + '&offset=0', ttl);
  const md = first.MRData, total = +md.total;
  const pages = [md];
  if (!opts.single) {
    const n = Math.ceil(total / limit);
    for (let i = 1; i < n; i++) {
      const pd = await getJSON('jol', path + sep + 'limit=' + limit + '&offset=' + i * limit, ttl);
      pages.push(pd.MRData); opts.onPage && opts.onPage(i + 1, n);
    }
  }
  const tkey = Object.keys(md).find(k => k.endsWith('Table'));
  if (!tkey) return { total };
  const out = { ...md[tkey] };
  const arrKey = Object.keys(md[tkey]).find(k => Array.isArray(md[tkey][k]));
  if (arrKey) {
    let arr = pages.flatMap(p => p[tkey][arrKey] || []);
    if (arrKey === 'Races') arr = mergeRaces(arr);
    out[arrKey] = arr;
  }
  out.total = total;
  return out;
}
const races = async (p, o) => (await J(p, o)).Races || [];

/* ---------- OpenF1 (2023 onward) ---------- */
async function OF(path, ttl = 30 * DAYMS) { return getJSON('of1', path, ttl); }
async function of1Session(race) {
  const y = +race.season; if (y < 2023) return null;
  const list = await OF('sessions?year=' + y + '&session_name=Race', y < CUR ? 30 * DAYMS : HOUR);
  const target = race.date;
  return list.find(s => (s.date_start || '').slice(0, 10) === target) ||
    list.find(s => Math.abs(new Date(s.date_start) - raceDate(race)) < 2 * DAYMS) || null;
}

/* ---------- Team colours (soft) ---------- */
const TEAMC = {
  mercedes: '#00A19C', ferrari: '#E8002D', red_bull: '#3671C6', mclaren: '#FF8000', aston_martin: '#229971',
  alpine: '#0093CC', williams: '#64C4FF', rb: '#6692FF', racing_bulls: '#6692FF', alphatauri: '#4E7C9B', toro_rosso: '#469BFF',
  sauber: '#52E252', alfa: '#B12039', audi: '#A3A6AB', haas: '#B6BABD', cadillac: '#C9A86A', renault: '#FFD800',
  force_india: '#F596C8', racing_point: '#F596C8', lotus_f1: '#FFB800', brawn: '#B8FD6E', toyota: '#CC5555',
  jordan: '#F0C400', benetton: '#12A36E', minardi: '#6E6E6E', bar: '#C8C8C8', jaguar: '#00563F', tyrrell: '#3A5BA0',
  ligier: '#2D5FAE', arrows: '#F27C00', stewart: '#BDBDBD', honda: '#D0D0D0', bmw_sauber: '#6CA0DC', spyker: '#F58220',
  super_aguri: '#C04040', lotus_racing: '#2E6B3A', virgin: '#B00000', marussia: '#8B1A1A', manor: '#ED1C24', caterham: '#2F7D32',
  hrt: '#9C8A5A', team_lotus: '#2E6B3A', brabham: '#1E5AA8', lotus: '#2E6B3A', march: '#D35400', prost: '#1C3F94'
};
const FALL = ['#7E8CE0', '#E07E9C', '#7EC9E0', '#E0B27E', '#9CE07E', '#B57EE0', '#E07E7E', '#7EE0C2'];
function teamColour(id) {
  if (!id) return '#8A8F98'; if (TEAMC[id]) return TEAMC[id];
  let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return FALL[h % FALL.length];
}
const tc = C => teamColour(C && C.constructorId);

/* ---------- Icons ---------- */
const IC = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  flag: '<path d="M5 21V4m0 0h11l-2 4 2 4H5"/>',
  helmet: '<path d="M3 15a9 9 0 0 1 18-2v4H9l-2 3H4a1 1 0 0 1-1-1zM12 13h9"/>',
  car: '<path d="M2 15h20M5 15l2-5h10l2 5M6 18a2 2 0 1 0 0-.1M18 18a2 2 0 1 0 0-.1M10 10V7h4v3"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4a3 3 0 0 0 4 4M16 6h4a3 3 0 0 1-4 4M12 13v4M8 21h8M9 17h6"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M10 2h4"/>',
  track: '<path d="M4 17c0-4 3-4 5-6s1-6 5-6 6 3 4 6-6 1-6 5 4 5 6 3"/><circle cx="4" cy="17" r="1.5"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
  line: '<path d="M3 17l5-5 4 3 8-8M3 21h18"/>',
  cog: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20a7 7 0 0 1 14 0M16 4a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 4 6"/>',
  pit: '<path d="M4 20V8l8-4 8 4v12M9 20v-6h6v6"/>',
  grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
  book: '<path d="M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-6a3 3 0 0 0-3 3"/><path d="M20 4v14h-7"/>',
  tyre: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>',
  swap: '<path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>'
};
const icon = (n, cls = '', sz = 18) => '<svg class="' + cls + '" width="' + sz + '" height="' + sz + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[n] || '') + '</svg>';

/* ---------- Logo ---------- */
function logoSVG() {
  return '<svg viewBox="0 0 300 64" role="img" aria-label="Pit Wall"><title>Pit Wall</title>' +
    '<g transform="skewX(-14)"><rect x="18" y="8" width="54" height="48" rx="6" fill="#D7192B"/>' +
    '<rect x="28" y="19" width="34" height="5" rx="2.5" fill="#fff"/><rect x="34" y="29.5" width="28" height="5" rx="2.5" fill="#fff" opacity=".85"/><rect x="40" y="40" width="22" height="5" rx="2.5" fill="#fff" opacity=".7"/></g>' +
    '<text x="82" y="45" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Arial,sans-serif" font-size="38" font-weight="900" font-style="italic" letter-spacing="-1" fill="currentColor">PIT<tspan fill="#D7192B" dx="7">WALL</tspan></text></svg>';
}
function markSVG(size = 18) {
  return '<svg viewBox="0 0 30 24" width="' + size + '" height="' + Math.round(size * .8) + '" aria-hidden="true"><g transform="skewX(-14)"><rect x="6" y="1" width="22" height="22" rx="3" fill="#D7192B"/><rect x="10" y="6" width="14" height="2.6" rx="1.3" fill="#fff"/><rect x="13" y="11" width="11" height="2.6" rx="1.3" fill="#fff"/><rect x="16" y="16" width="8" height="2.6" rx="1.3" fill="#fff"/></g></svg>';
}

/* ---------- Glossary ---------- */
const GLOSS = {
  DNF: 'Did not finish: the car retired before the end of the race.',
  DSQ: 'Disqualified from the results.',
  DNS: 'Did not start the race.',
  DNQ: 'Did not qualify (or prequalify) for the race, so never started.',
  'Avg qualifying': 'Average qualifying position. Qualifying results start in 1994; for earlier races the starting grid is used.',
  'Avg finish': 'Average finishing position in races where the car was classified. DNS, DNF and DSQ are left out.',
  'Avg result': 'Average official result including retirements: cars that retired are ranked behind the finishers by laps completed. DNS is left out.',
  'Finish rate': 'Share of starts that ended with the car classified as a finisher.',
  'Laps completed': 'Laps completed as a share of the race distance, across every start.',
  'Head to head': 'How often the driver beat a teammate in the same car: in qualifying (or on the grid before 1994), and in the race when both finished.',
  Pole: 'First place on the starting grid, normally earned by the fastest qualifying lap.',
  'Fastest lap': 'The quickest single lap anyone set during the race.',
  Q1: 'First part of knockout qualifying. The slowest cars are knocked out.',
  Q2: 'Second part of knockout qualifying.',
  Q3: 'Final part of qualifying, where the top ten fight for pole.',
  Grid: 'The starting position for the race.',
  Pts: 'Championship points scored.',
  'Pos': 'Finishing or championship position.',
  Sprint: 'A short Saturday race (about 100 km) worth fewer points, held at some events since 2021.',
  WDC: 'World Drivers’ Championship.',
  WCC: 'World Constructors’ Championship (the teams’ title, first awarded in 1958).',
  Constructor: 'The team that builds and enters the car.',
  'Pit stop': 'A stop in the pit lane, usually for tyres. Pit stop times here are the time spent in the pit lane, not just the stop itself.',
  Stint: 'A run of laps on one set of tyres.',
  Compound: 'The tyre type: Soft, Medium, Hard, Intermediate or Wet.',
  'Lap record': 'Here: the fastest race lap recorded at a circuit since 2004 (when lap data begins). Layout changes mean old and new times aren’t always like for like.',
  'Gap': 'Time behind the leader or the fastest driver.',
  '+/−': 'Places gained (+) or lost (−) from grid to finish.',
  Laps: 'Number of laps completed.',
  Podium: 'A top-three finish.',
  'Pole time': 'The fastest qualifying lap of the session that set pole.',
  'Conversion': 'How often a pole sitter went on to win.',
  Braking: 'Tyre guide: how hard and how often the cars brake over a lap, scored 1 (lightest on the calendar) to 5 (heaviest).',
  Traction: 'Tyre guide: acceleration out of slow corners, where the rear tyres drive the car forward. Scored 1 to 5.',
  Lateral: 'Tyre guide: sideways cornering load over a lap. Scored 1 to 5.',
  'Tyre stress': 'Tyre guide: braking, acceleration and cornering loads combined. Scored 1 to 5.',
  Downforce: 'Tyre guide: how much downforce the layout calls for, from the share of the lap spent off full throttle. Scored 1 to 5.',
  'Track evolution': 'Tyre guide: how much quicker the cars get from first practice to qualifying as rubber builds up. Scored 1 to 5.',
  'Asphalt abrasion': 'How rough the track surface is, and so how much it wears the tyres. From Pirelli’s race preview: Low, Medium or High.',
  'Asphalt grip': 'How much grip the track surface itself offers. From Pirelli’s race preview: Low, Medium or High.'
};
Object.assign(GLOSS, { 'Win probability': 'The chance of winning the race, worked out at the end of each lap from position, gaps, pace, stops and form.', 'Ghost lap': 'Two laps from different times shown on the circuit together, as if the cars were racing.', Interval: 'The time gap to the car directly ahead.', Apex: 'The slowest, innermost point of a corner.', 'Safety car': 'A car that slows and bunches up the field while the track is cleared.', VSC: 'Virtual safety car: every driver must slow to a set pace, and the gaps between them stay about the same.' });
const abbr = (k, label) => '<abbr data-g="' + esc(k) + '" tabindex="0">' + esc(label || k) + '</abbr>';

/* ---------- Tooltip + glossary pop ---------- */
function setupTips() {
  const tip = document.createElement('div'); tip.id = 'tip'; document.body.appendChild(tip);
  const g = document.createElement('div'); g.id = 'gpop'; document.body.appendChild(g);
  const place = (el, x, y) => {
    const w = el.offsetWidth, h = el.offsetHeight;
    let L = Math.min(Math.max(8, x - w / 2), innerWidth - w - 8), T = y - h - 12; if (T < 8) T = y + 18;
    el.style.left = L + 'px'; el.style.top = T + 'px';
  };
  let tipEl = null;
  const show = (t, x, y) => { tip.innerHTML = t; tip.classList.add('show'); place(tip, x, y); };
  document.addEventListener('pointerover', e => {
    const t = e.target.closest('[data-tip]'); if (!t || e.pointerType === 'touch') return;
    tipEl = t; show(t.getAttribute('data-tip'), e.clientX, e.clientY);
  });
  document.addEventListener('pointermove', e => { if (tipEl && e.pointerType !== 'touch') place(tip, e.clientX, e.clientY); });
  document.addEventListener('pointerout', e => { if (tipEl && !e.relatedTarget?.closest?.('[data-tip]')) { tip.classList.remove('show'); tipEl = null; } });
  document.addEventListener('click', e => {
    const gk = e.target.closest('abbr[data-g]');
    if (gk) {
      const k = gk.dataset.g; g.innerHTML = '<b>' + esc(k) + '</b>' + esc(GLOSS[k] || '') + '<br><a href="#/glossary?q=' + encodeURIComponent(k) + '">Open glossary ›</a>';
      g.classList.add('show'); const r = gk.getBoundingClientRect(); place(g, r.left + r.width / 2, r.top); e.preventDefault(); return;
    }
    if (!e.target.closest('#gpop')) g.classList.remove('show');
    const h = e.target.closest('[data-href]');
    if (h) { location.hash = h.getAttribute('data-href'); return; }
    const t = e.target.closest('[data-tip]');
    if (t) { show(t.getAttribute('data-tip'), e.clientX, e.clientY); clearTimeout(show._t); show._t = setTimeout(() => tip.classList.remove('show'), 2600); }
    else tip.classList.remove('show');
  });
  addEventListener('scroll', () => { tip.classList.remove('show'); g.classList.remove('show'); }, { passive: true });
}

/* ---------- Sortable tables ---------- */
const TBL = {};
let tblN = 0;
/* cols: {k,label,n:bool,fmt(row),val(row),cls,first} ; opts: {sort:k, dir:-1|1, hl(row), id, limit} */
function table(cols, rows, opts = {}) {
  const id = 't' + (++tblN); TBL[id] = { cols, rows: rows.slice(), opts, sort: opts.sort ?? null, dir: opts.dir ?? 1 };
  return '<div class="tscroll"><table class="t' + (opts.sticky ? ' sticky1' : '') + '" id="' + id + '">' + thead(id) + '<tbody>' + tbody(id) + '</tbody></table></div>';
}
function thead(id) {
  const T = TBL[id];
  return '<thead><tr>' + T.cols.map((c, i) => '<th data-i="' + i + '" class="' + (c.n ? 'n ' : '') + (/hide-m/.test(c.cls || '') ? 'hide-m ' : '') + (T.sort === c.k ? 'sorted ' + (T.dir < 0 ? 'desc' : 'asc') : '') + '">' + (c.label || '') + '</th>').join('') + '</tr></thead>';
}
function tbody(id) {
  const T = TBL[id]; let rows = T.rows;
  if (T.sort != null) { const c = T.cols.find(c => c.k === T.sort); const f = c.val || (r => r[c.k]); rows = rows.slice().sort((a, b) => { let x = f(a), y = f(b); if (x == null || x === '') return 1; if (y == null || y === '') return -1; return (x < y ? -1 : x > y ? 1 : 0) * T.dir; }); }
  return rows.map(r => '<tr' + (T.opts.hl && T.opts.hl(r) ? ' class="hl"' : '') + '>' + T.cols.map(c => '<td class="' + (c.n ? 'n ' : '') + (c.cls || '') + '">' + (c.fmt ? c.fmt(r) : esc(r[c.k])) + '</td>').join('') + '</tr>').join('') || '<tr><td colspan="' + T.cols.length + '" class="muted">No data</td></tr>';
}
document.addEventListener('click', e => {
  const th = e.target.closest('table.t th'); if (!th || e.target.closest('abbr')) return;
  const tb = th.closest('table'), T = TBL[tb.id]; if (!T) return;
  const c = T.cols[+th.dataset.i]; if (!c || c.nosort) return;
  if (T.sort === c.k) T.dir = -T.dir; else { T.sort = c.k; T.dir = -1; }
  tb.tHead.outerHTML = thead(tb.id); tb.tBodies[0].innerHTML = tbody(tb.id);
});

/* ---------- Page helpers ---------- */
const band = (title, ic, id, rlink) => '<h2 class="band"' + (id ? ' id="h-' + id + '"' : '') + '><span class="ic">' + icon(ic) + '</span>' + title + (rlink || '') + '</h2>';
const sec = (id, title, ic, body, rlink) => '<section class="sec" id="' + id + '">' + band(title, ic, null, rlink) + body + '</section>';
const subh = (t, ic) => '<h3 class="subh">' + (ic ? icon(ic) : '') + t + '</h3>';
const loading = (t = 'Loading data…') => '<div class="loading"><span class="spin"></span>' + esc(t) + '</div>';
const errBox = e => { const busy = e && (e.busy || /NetworkError|Failed to fetch|Load failed|HTTP 429/i.test(e.message || ''));
  return '<div class="err"><b>' + (busy ? 'The free F1 data service is busy or limiting requests.' : 'Couldn’t load this data.') + '</b><br>' + (busy ? 'It allows about 500 requests an hour from each device. Pages you’ve already opened still work from your device, and this one should load again in a few minutes.' : esc(e && e.message || e)) + '<br><button class="btn" style="margin-top:8px" onclick="Router.go()">Try again</button></div>'; };
const dlink = D => '<a href="#/driver/' + esc(D.driverId) + '">' + esc(dname(D)) + '</a>';
const clink = C => '<a href="#/team/' + esc(C.constructorId) + '">' + esc(C.name) + '</a>';
const sw = c => '<span class="sw" style="--tc:' + c + '"></span>';
function tile(label, val, note, spark) { return '<div class="tile"><div class="lbl">' + label + '</div><div class="val">' + cnt(val) + '</div>' + (note ? '<div class="note">' + note + '</div>' : '') + (spark || '') + '</div>'; }
function moveBadge(d) { if (!d) return '<span class="badge flat">–</span>'; return d > 0 ? '<span class="badge up">+' + d + '</span>' : '<span class="badge down">−' + (-d) + '</span>'; }
function seg(name, opts, on) { return '<div class="seg" data-seg="' + name + '">' + opts.map(([v, l]) => '<button data-v="' + v + '" class="' + (v === on ? 'on' : '') + '">' + l + '</button>').join('') + '</div>'; }
function onSeg(root, name, fn) {
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-seg="' + name + '"] button'); if (!b) return;
    const t0 = b.getBoundingClientRect().top, y0 = scrollY;
    $$('button', b.parentNode).forEach(x => x.classList.toggle('on', x === b)); fn(b.dataset.v);
    /* keep the toggle where it was on screen, whatever the redraw did to the page height */
    const fix = () => { const nb = $('[data-seg="' + name + '"] button.on', root) || b; if (!nb.isConnected) return; const d = nb.getBoundingClientRect().top - t0; if (Math.abs(d) > 2) scrollTo(scrollX, scrollY + d); };
    fix(); requestAnimationFrame(fix);
  });
}
function collapsible(short, more) { return '<p class="explain collapsible">' + short + ' <span class="more">' + more + '</span> <button class="see-more" onclick="this.parentNode.classList.add(\'open\')">See more</button></p>'; }

/* ---------- Chips row ---------- */
let chipObs = null;
function setChips(list) {
  const box = $('#chips'), cl = $('#chiplist');
  if (chipObs) { chipObs.disconnect(); chipObs = null; }
  if (!list || !list.length) { box.classList.remove('show'); cl.innerHTML = ''; if ($('#sidesecs')) $('#sidesecs').innerHTML = ''; return; }
  cl.innerHTML = list.map(([id, l]) => '<a href="#" data-sec="' + id + '">' + esc(l) + '</a>').join('');
  box.classList.add('show');
  const side = $('#sidesecs'); if (side) side.innerHTML = '<div class="ss-h">On this page</div>' + cl.innerHTML;
  const vis = new Map();
  chipObs = new IntersectionObserver(es => {
    es.forEach(e => vis.set(e.target.id, e.isIntersecting ? e.boundingClientRect.top : null));
    const on = [...vis.entries()].filter(([, v]) => v != null).sort((a, b) => a[1] - b[1])[0];
    if (on) $$('a', cl).forEach(a => { const isOn = a.dataset.sec === on[0]; a.classList.toggle('on', isOn); if (isOn && box.offsetParent) cl.scrollTo({ left: a.offsetLeft - cl.clientWidth / 2 + a.offsetWidth / 2, behavior: 'smooth' }); });
    if (on) $$('#sidesecs a').forEach(a => a.classList.toggle('on', a.dataset.sec === on[0]));
  }, { rootMargin: '-90px 0px -55% 0px' });
  list.forEach(([id]) => { const s = document.getElementById(id); if (s) chipObs.observe(s); });
}
document.addEventListener('click', e => {
  const a = e.target.closest('#chiplist a,#sidesecs a'); if (a) { e.preventDefault(); const s = document.getElementById(a.dataset.sec); if (s) s.scrollIntoView({ behavior: 'smooth' }); }
  const ar = e.target.closest('.chiparrow'); if (ar) $('#chiplist').scrollBy({ left: +ar.dataset.d * 160, behavior: 'smooth' });
});
function jumpTiles(list) { return '<div class="jumps">' + list.map(([id, l, ic]) => '<a href="#" onclick="event.preventDefault();document.getElementById(\'' + id + '\').scrollIntoView({behavior:\'smooth\'})">' + icon(ic || 'chart') + esc(l) + '</a>').join('') + '</div>'; }

/* ---------- Router ---------- */
const ROUTES = [];
const route = (re, fn, tab) => ROUTES.push({ re, fn, tab });
const Router = {
  token: 0,
  async go() {
    const h = location.hash.replace(/^#/, '') || '/';
    const [path, qs] = h.split('?'); const q = new URLSearchParams(qs || '');
    const tok = ++this.token; const main = $('#main');
    setChips(null); ERA = null; setTheme(null);
    for (const r of ROUTES) {
      const m = path.match(r.re); if (!m) continue;
      const args = m.slice(1).map(x => x == null ? undefined : decodeURIComponent(x));
      $$('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === r.tab));
      const on = $('#tabs a.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' });
      main.innerHTML = '<div class="wrap">' + loading() + '</div>';
      try {
        const html = await r.fn(args, q, tok);
        if (tok !== this.token) return;
        if (html != null) { main.innerHTML = '<div class="wrap">' + html + footer() + '</div>'; }
        if (!q.get('keep')) window.scrollTo(0, 0);
        drawCharts(main);
        r.fn.after && r.fn.after(main, args, q);
        countUp(main);
        if ($('#wxb')) fillWeather();
        const hashSec = q.get('s'); if (hashSec) { const el = document.getElementById(hashSec); if (el) el.scrollIntoView(); }
      } catch (e) { console.warn(e); if (tok === this.token) main.innerHTML = '<div class="wrap"><h1 class="page">Something went wrong</h1>' + errBox(e) + footer() + '</div>'; }
      return;
    }
    main.innerHTML = '<div class="wrap"><h1 class="page">Page not found</h1><p><a href="#/">Back home</a></p>' + footer() + '</div>';
  }
};
const stale = tok => tok !== Router.token;
function footer() {
  return '<div class="notice">' + markSVG(14) + ' <b>Pit Wall</b> is an unofficial fan site and isn’t associated with Formula 1 companies, the FIA or any team. F1 and FORMULA 1 are trademarks of Formula One Licensing B.V. Data from <a href="https://github.com/TracingInsights" target="_blank" rel="noopener">TracingInsights</a>, <a href="https://github.com/jolpica/jolpica-f1" target="_blank" rel="noopener">Jolpica F1</a> and <a href="https://openf1.org" target="_blank" rel="noopener">OpenF1</a>, weather from <a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo</a>, cached on your device. <a href="#/guide">How it works</a> · <a href="#/glossary">Glossary</a> · <a href="#/settings">Settings</a></div>';
}

/* ---------- Header behaviour ---------- */
function setupHeader() {
  $('#banner .biglogo').innerHTML = logoSVG(); $('#barlogo').innerHTML = logoSVG();
  /* icons for the desktop sidebar (hidden in the mobile tab bar) */
  const TI = { home: 'home', season: 'cal', drivers: 'helmet', teams: 'car', tracks: 'track', records: 'trophy', trends: 'chart', lab: 'lab', games: 'game', more: 'book', set: 'cog' };
  $$('#tabs a').forEach(a => { if (TI[a.dataset.tab]) a.insertAdjacentHTML('afterbegin', icon(TI[a.dataset.tab], 'ti', 18)); });
  const io = new IntersectionObserver(([e]) => document.body.classList.toggle('condensed', !e.isIntersecting), { threshold: 0 });
  io.observe($('#banner'));
  const tabs = $('#tabs'), more = $('.tabs-more');
  const upd = () => more.classList.toggle('show', tabs.scrollLeft + tabs.clientWidth < tabs.scrollWidth - 4);
  tabs.addEventListener('scroll', upd, { passive: true }); addEventListener('resize', upd); setTimeout(upd, 50);
  /* easter egg: tap the logo five times quickly */
  let taps = [];
  $('#banner .biglogo').addEventListener('click', () => { const n = Date.now(); taps = taps.filter(t => n - t < 1500); taps.push(n); if (taps.length >= 5) { taps = []; location.hash = '#/lights'; } });
}

/* ---------- Version check ---------- */
function setupVersion() {
  const check = async () => {
    try { const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return; const v = await r.json(); if (v.build && v.build !== BUILD) $('#newver').classList.add('show'); } catch (e) { }
  };
  $('#newver').onclick = () => location.reload();
  setTimeout(check, 8000); setInterval(check, 10 * MIN);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
}

/* ---------- Splash (first visit) ---------- */
function splash() {
  if (store.get('seenSplash', false) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  store.set('seenSplash', true);
  const s = document.createElement('div'); s.id = 'splash';
  s.innerHTML = '<div class="lights"><i></i><i></i><i></i><i></i><i></i></div><div class="lg" style="width:min(320px,74vw);color:#fff">' + logoSVG() + '</div>';
  document.body.appendChild(s);
  const L = $$('.lights i', s); L.forEach((l, i) => setTimeout(() => l.classList.add('on'), 180 + i * 220));
  setTimeout(() => L.forEach(l => l.classList.remove('on')), 1500);
  setTimeout(() => s.classList.add('out'), 1750); setTimeout(() => s.remove(), 2300);
  s.onclick = () => { s.classList.add('out'); setTimeout(() => s.remove(), 450); };
}

/* ---------- Current season ---------- */
let SCHED = null;
async function loadCurrent() {
  const t = await J('current.json', { ttl: HOUR, single: true });
  CUR = +t.season; SCHED = t.Races || [];
  return { season: CUR, races: SCHED };
}
