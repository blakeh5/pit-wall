/* ===== Race lab: telemetry loader, hub, shared canvas and player pieces ===== */
Object.assign(IC, {
  play: '<path d="M7 4l13 8-13 8z"/>', cube: '<path d="M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10"/>', dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 9v.01M15 15v.01M15 9v.01M9 15v.01"/>',
  ghost: '<path d="M5 21V10a7 7 0 0 1 14 0v11l-3-2-2 2-2-2-2 2-2-2z"/><path d="M10 10v.5M14 10v.5"/>', print: '<path d="M7 11a5 5 0 0 1 10 0c0 5-1 8-2 10M10 21c1-3 2-6 2-10M4 14c1-2 0-4 1-6a8 8 0 0 1 14 0M7 19c.6-2 1-4 1-5"/>',
  lab: '<path d="M9 3h6M10 3v6l-6 10a1.5 1.5 0 0 0 1.300 2h13.400a1.500 1.500 0 0 0 1.300-2l-6-10V3M7 15h10"/>', game: '<rect x="2" y="7" width="20" height="11" rx="5.500"/><path d="M7 10.500v4M5 12.500h4M15.500 11.500v.01M18 13.500v.01"/>'
});
const cssv = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const TELA = (() => { const o = {}; let k = 0; for (let c = 35; c < 127; c++) if (c !== 92) o[String.fromCharCode(c)] = k++; return o; })();
const TEL = {
  ix: null,
  async index() { if (!this.ix) { const r = await fetch('data/tel/index.json?v=' + BUILD); if (!r.ok) throw new Error('Telemetry list not found'); this.ix = await r.json(); } return this.ix; },
  async file(name) {
    const key = 'tel1:' + name, hit = await Cache.get(key); if (hit) return hit.d;
    const r = await fetch('data/tel/' + name + '.json'); if (!r.ok) throw new Error('No telemetry for this race');
    const d = await r.json(); await Cache.set(key, { t: Date.now(), d }); return d;
  },
  /* newest first: [{y, r, name, cir, date}] for races that have the wanted file */
  async races(kind) {
    const [ix, c] = await Promise.all([this.index(), LOCAL.load()]), out = [];
    Object.keys(ix).forEach(y => ix[y].forEach(([r, k]) => { if (!k.includes(kind)) return; const i = (c.years[y] || []).find(j => c.R[j][1] === r); if (i == null) return; out.push({ y: +y, r, name: c.R[i][3], cir: c.CIK[c.R[i][2]], date: c.R[i][4], i }); }));
    return out.sort((a, b) => b.y - a.y || b.r - a.r);
  }
};
const DATA1 = {};
async function dataFile(n) { if (!DATA1[n]) DATA1[n] = fetch('data/' + n + '?v=' + BUILD).then(r => { if (!r.ok) throw new Error('Could not load ' + n); return r.json(); }).catch(e => { delete DATA1[n]; throw e; }); return DATA1[n]; }
const gpShort = n => n.replace(/ Grand Prix$/, '').replace(/^Bahrain Grand Prix in Malaysia$/, 'Bahrain (Sepang)');
const drvOf = (c, id) => c.drv[c.dIdx.get(id)] || { driverId: id, familyName: id, givenName: '' };
const teamName = (c, id) => (c.con[c.cIdx.get(id)]?.name || id).replace(/ F1 Team$/, '').replace(/^RB$/, 'Racing Bulls');
const labTop = (title, sub, ic) => '<div class="labtop"><a class="back" href="#/lab">‹ Race lab</a><h1 class="page">' + icon(ic || 'lab', '', 22) + title + '</h1><p class="sub">' + sub + '</p></div>';
const legible = col => { const dark = document.documentElement.dataset.theme === 'dark', L = lumC(col); return dark ? (L < .09 ? mixC(col, '#ffffff', .45) : col) : (L > .5 ? mixC(col, '#000000', .35) : col); };
/* second colour when two laps are from the same team */
function pairCols(a, b) { const A = legible(a); let B = legible(b); const d = hexRGB(A).reduce((s, v, i) => s + Math.abs(v - hexRGB(B)[i]), 0); if (d < 110) B = document.documentElement.dataset.theme === 'dark' ? '#F4F5F7' : '#15171C'; return [A, B]; }

function fitCanvas(cv, h) {
  const w = Math.floor(cv.parentNode.clientWidth), r = Math.min(2.5, devicePixelRatio || 1); cv.style.width = w + 'px'; cv.style.height = h + 'px'; cv.width = Math.round(w * r); cv.height = Math.round(h * r);
  const g = cv.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); return [g, w, h];
}
/* copy of a finished background, so each frame only redraws the cars */
const snap = cv => { const o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height; o.getContext('2d').drawImage(cv, 0, 0); return o; };
/* flat circuit fitted to a canvas; returns place(fraction) -> [x, y] */
function trackFit(P, W, H, pad) {
  const w = Math.max(...P.x), h = Math.max(...P.y), k = Math.min((W - 2 * pad) / w, (H - 2 * pad) / h), ox = (W - w * k) / 2, oy = (H - h * k) / 2, n = P.n;
  const X = P.x.map(v => ox + v * k), Y = P.y.map(v => oy + v * k);
  return { X, Y, n, at(f) { f = ((f % 1) + 1) % 1 * n; const i = Math.floor(f) % n, j = (i + 1) % n, t = f - Math.floor(f); return [X[i] + (X[j] - X[i]) * t, Y[i] + (Y[j] - Y[i]) * t, X[j] - X[i], Y[j] - Y[i]]; } };
}
function strokeTrack(g, T, a = 0, b = 1) { const n = T.n, s = Math.floor(a * n), e = Math.ceil(b * n); g.beginPath(); for (let i = s; i <= e; i++) { const j = i % n; i === s ? g.moveTo(T.X[j], T.Y[j]) : g.lineTo(T.X[j], T.Y[j]); } g.stroke(); }
const trackH = (P, W, max) => { const w = Math.max(...P.x), h = Math.max(...P.y); return Math.round(Math.max(210, Math.min(max, W * h / w + 40))); };

/* play / pause / speed / scrub, driven by requestAnimationFrame; stops itself when its page goes away */
class Player {
  constructor(o) { this.o = o; this.t = 0; this.T = o.T; this.rate = o.rate || 1; this.on = false; this.last = 0; this.el = o.el; o.el.innerHTML = this.html(); this.wire(); this.loop = this.loop.bind(this); }
  html() { return '<div class="ply"><button class="plb" aria-label="Play">' + icon('play', '', 20) + '</button><div class="pls"><div class="plm"></div><input type="range" min="0" max="' + this.T + '" step="' + (this.T > 400 ? 1 : .01) + '" value="0" aria-label="Position in time"></div>' + (this.o.rates.length > 1 ? '<select class="plr" aria-label="Playback speed">' + this.o.rates.map(r => '<option value="' + r + '"' + (r === this.rate ? ' selected' : '') + '>' + r + '×</option>').join('') + '</select>' : '') + '</div>'; }
  wire() {
    this.b = $('.plb', this.el); this.r = $('input', this.el);
    this.b.onclick = () => this.on ? this.pause() : this.play(); this.r.oninput = () => { this.t = +this.r.value; this.draw(); };
    const s = $('.plr', this.el); if (s) s.onchange = () => { this.rate = +s.value; };
  }
  play() { if (this.t >= this.T - .02) this.t = 0; this.on = true; this.last = 0; this.b.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="4" width="5" height="16" rx="1"/><rect x="14" y="4" width="5" height="16" rx="1"/></svg>'; this.b.setAttribute('aria-label', 'Pause'); requestAnimationFrame(this.loop); }
  pause() { this.on = false; this.b.innerHTML = icon('play', '', 20); this.b.setAttribute('aria-label', 'Play'); }
  loop(ts) { if (!this.on) return; if (!this.el.isConnected) { this.on = false; return; } if (this.last) this.t = Math.min(this.T, this.t + Math.min(.1, (ts - this.last) / 1000) * this.rate); this.last = ts; this.draw(); if (this.t >= this.T) { this.pause(); return; } requestAnimationFrame(this.loop); }
  seek(t) { this.t = Math.max(0, Math.min(this.T, t)); this.draw(); }
  draw() { this.r.value = this.t; this.o.draw(this.t); }
}
let labRs = null; addEventListener('resize', () => { if (labRs) { clearTimeout(labRs.q); labRs.q = setTimeout(() => labRs && labRs.fn(), 160); } });
const onLabResize = (el, fn) => { let w = innerWidth; labRs = { fn: () => { if (!el.isConnected) { labRs = null; return; } if (innerWidth !== w) { w = innerWidth; fn(); } } }; };

/* ---------- hub ---------- */
const LAB = [
  ['Watch', [['#/lab/replay', 'Race replay', 'Every car on the circuit, 2018 on', 'play'], ['#/lab/ghost', 'Ghost laps', 'Two qualifying laps, side by side', 'ghost'], ['#/lab/3d', '3D circuits', 'Elevation, speed and a lap from the cockpit', 'cube'], ['#/stories', 'Stories', 'Great title fights and races in charts', 'book']]],
  ['Analyse', [['#/lab/swings', 'Win probability', 'Comebacks and heartbreaks, lap by lap', 'line'], ['#/lab/styles', 'Driving styles', 'Braking, corner speed and throttle', 'print'], ['#/lab/ratings', 'All-time ratings', 'Drivers since 1950, car taken out', 'star']]],
  ['What if', [['#/lab/season', 'Season simulator', 'Title odds, thousands of seasons at a time', 'dice'], ['#/lab/strategy', 'Strategy simulator', 'Move a pit stop, remove a safety car', 'tyre'], ['#/lab/history', 'Alternate history', 'Other points systems, missing drivers', 'swap']]]
];
route(/^\/lab$/, async () => {
  const L = await TEL.races('r').catch(() => []), l = L[0];
  let h = '<h1 class="page">Race lab</h1><p class="sub">Telemetry, models and simulators.</p>';
  if (l) { const M = await trackMaps().then(() => mapFor({ circuitId: l.cir, Location: {} })).catch(() => null); h += '<a class="labhero" href="#/lab/replay/' + l.y + '/' + l.r + '">' + (M ? trackArt(M, { car: true, glow: true, col: '#fff', sw: 12 }) : '') + '<div><div class="eyebrow">' + icon('play', '', 13) + ' Latest replay</div><h2>' + l.y + ' ' + esc(gpShort(l.name)) + ' GP</h2><span>Watch the race ›</span></div></a>'; }
  return h + LAB.map(([t, a]) => band(t, a[0][3]) + '<div class="labg">' + a.map(([hr, n, d, ic]) => '<a class="labc" href="' + hr + '"><i>' + icon(ic, '', 24) + '</i><b>' + n + '</b><span>' + d + '</span></a>').join('') + '</div>').join('');
}, 'lab');

/* links from race pages into the lab, only where there is data */
async function labLinks(y, rd) {
  const box = $('#lablinks'); if (!box) return; const L = await TEL.races('r').catch(() => []), has = L.some(o => o.y === y && o.r === rd), M = has ? await dataFile('strat.json').catch(() => ({})) : {}, m = M[y + '-' + rd]; if (!box.isConnected) return;
  const a = (h, l, i) => '<a href="' + h + '">' + icon(i) + l + '</a>'; box.innerHTML = (has ? a('#/lab/replay/' + y + '/' + rd, 'Watch replay', 'play') + a('#/lab/ghost?a=' + y + '-' + rd + '-AAA', 'Ghost laps', 'ghost') + a('#/lab/3d/' + y + '-' + rd, '3D circuit', 'cube') + (m && m.cp ? a('#/lab/strategy/' + y + '/' + rd, 'Change strategy', 'tyre') : '') : ''); if (!box.innerHTML) box.remove();
}
