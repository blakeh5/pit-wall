/* ===== Tyre guide: Pirelli-style ratings for circuits on the current calendar =====
   tyre.json is built by kit/data/build_tyre.py: six scores worked out from race-lap telemetry
   (1 = lightest on the calendar, 5 = heaviest), plus Pirelli's compound choice and asphalt descriptions. */
let TYRES = null, TYRE_Y = null;
async function tyreData() {
  if (TYRES) return TYRES;
  try { const r = await fetch('tyre.json?v=' + BUILD); const d = r.ok ? await r.json() : {}; TYRES = d.tracks || {}; TYRE_Y = d.year || null; } catch (e) { TYRES = {}; }
  return TYRES;
}
const TY_METRICS = [
  ['braking', 'Braking', 'How hard and how often the cars brake, from the deceleration through a lap.'],
  ['traction', 'Traction', 'Acceleration out of slow corners, where the rear tyres drive the car forward.'],
  ['lateral', 'Lateral', 'Sideways load through the corners, from the cornering force through a lap.'],
  ['stress', 'Tyre stress', 'Braking, acceleration and cornering loads combined: the overall work the tyres do.'],
  ['downforce', 'Downforce', 'How much of the lap is spent off full throttle. More corners and less flat-out running call for more downforce.'],
  ['evolution', 'Track evolution', 'How much quicker the cars get from first practice to qualifying as rubber builds up on the track.']
];
const TY_SHORT = { braking: 'Brake', traction: 'Tract', lateral: 'Lat', stress: 'Stress', downforce: 'Dwnf', evolution: 'Evo', abrasion: 'Abr', grip: 'Grip' };
const TYRE_COL = { Hard: '#E6E8EB', Medium: '#F5C400', Soft: '#E8384F' };
const LVL = [null, 'Low', 'Medium', 'High'];
const TY_NAME = { albert_park: 'Melbourne', shanghai: 'Shanghai', suzuka: 'Suzuka', miami: 'Miami', villeneuve: 'Montreal', monaco: 'Monaco', catalunya: 'Barcelona', red_bull_ring: 'Spielberg', silverstone: 'Silverstone', spa: 'Spa', hungaroring: 'Budapest', zandvoort: 'Zandvoort', monza: 'Monza', madring: 'Madrid', baku: 'Baku', sepang: 'Sepang', marina_bay: 'Singapore', americas: 'Austin', rodriguez: 'Mexico City', interlagos: 'São Paulo', vegas: 'Las Vegas', losail: 'Lusail', yas_marina: 'Abu Dhabi' };
const ord = n => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');

/* radar: s.axes [{label}], s.series [{vals (1-5), color, name, dash, fill}] */
DRAW.radar = function (s, W) {
  const n = s.axes.length, sz = Math.min(W, mobile() ? 360 : 420), H = sz * .86, cx = W / 2, cy = H / 2 + 4, R = Math.min(sz * .3, W / 2 - (mobile() ? 78 : 96));
  const pt = (i, v) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n, r = R * v / 5; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
  let o = svgOpen(W, H);
  /* shaded bands from lightest (centre) to heaviest (edge) so each point reads against the scale */
  for (let k = 5; k >= 1; k--) o += '<polygon fill="var(--acc,var(--red))" fill-opacity="' + (.025 + k * .018).toFixed(3) + '" stroke="var(--line)" stroke-width="1" points="' + s.axes.map((_, i) => pt(i, k).map(v => v.toFixed(1)).join(',')).join(' ') + '"/>';
  for (let k = 1; k <= 5; k++) { const [x, y] = pt(0, k); o += '<text x="' + (x + 5).toFixed(1) + '" y="' + (y + 3).toFixed(1) + '" style="font-size:9px;fill:var(--muted)">' + k + '</text>'; }
  s.axes.forEach((a, i) => {
    const [x, y] = pt(i, 5), [lx, ly] = pt(i, 6.15);
    o += '<line class="gl" x1="' + cx + '" y1="' + cy + '" x2="' + x.toFixed(1) + '" y2="' + y.toFixed(1) + '"/>';
    o += txt(lx, ly + 4, a.label, { a: Math.abs(lx - cx) < 8 ? 'middle' : lx > cx ? 'start' : 'end', extra: ' style="font-size:' + (mobile() ? 11 : 12) + 'px;font-weight:700"' });
  });
  s.series.forEach(se => {
    const P = se.vals.map((v, i) => pt(i, v == null ? 0 : v));
    o += '<polygon points="' + P.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ') + '" fill="' + (se.fill ? se.color : 'none') + '" fill-opacity="' + (se.fill ? .22 : 0) + '" stroke="' + se.color + '" stroke-width="' + (se.dash ? 1.6 : 2.6) + '"' + (se.dash ? ' stroke-dasharray="5 4"' : '') + ' stroke-linejoin="round"/>';
    if (!se.dash) P.forEach((p, i) => { if (se.vals[i] != null) o += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="4.5" fill="' + se.color + '"' + tipA(s.axes[i].label + ': ' + se.vals[i] + ' of 5') + '/>'; });
  });
  return o + '</svg>';
};

function tyreAvg(T) {
  const out = {};
  for (const [k] of TY_METRICS) { const v = Object.values(T).map(t => t.score[k]).filter(x => x != null); out[k] = v.length ? +(sum(v) / v.length).toFixed(1) : null; }
  return out;
}
function tyreRank(T, id, k) {
  const v = Object.entries(T).filter(([, t]) => t.score[k] != null).sort((a, b) => b[1].score[k] - a[1].score[k]);
  const i = v.findIndex(([x]) => x === id); return i < 0 ? null : [i + 1, v.length];
}
function tyreDetail(t, k) {
  const r = t.raw;
  return {
    braking: 'peak about ' + r.pkBrake + ' g',
    traction: 'average push out of corners taken under 200 km/h',
    lateral: 'peak about ' + r.pkLat + ' g',
    stress: 'top speed ' + r.top + ' km/h, lap average ' + r.avg + ' km/h',
    downforce: r.ft + '% of the lap at full throttle',
    evolution: r.evolution != null ? r.evolution.toFixed(1) + '% quicker from first practice to qualifying' : 'no comparable practice and qualifying times'
  }[k];
}
function levelMeter(n) { return '<span class="lvl">' + [1, 2, 3].map(i => '<i class="' + (n && i <= n ? 'on' : '') + '"></i>').join('') + '</span>'; }
function compoundRow(cs) {
  if (!cs) return '';
  const names = ['Hard', 'Medium', 'Soft'];
  return '<div class="cmpd">' + ['C1', 'C2', 'C3', 'C4', 'C5'].map(c => { const i = cs.indexOf(c), nm = names[i]; return '<div class="cp' + (i < 0 ? ' off' : '') + '"' + (nm ? ' style="--tc:' + TYRE_COL[nm] + '"' : '') + '><span class="ring"><b>' + c + '</b></span><small>' + (nm || 'not used') + '</small></div>'; }).join('') + '</div>';
}

function tyreSection(id, T) {
  const t = T[id]; if (!t) return '';
  const avg = tyreAvg(T);
  const acc = 'var(--acc,var(--red))';
  const radar = chart('radar', { axes: TY_METRICS.map(([, l]) => ({ label: l })), series: [{ vals: TY_METRICS.map(([k]) => avg[k]), color: 'var(--grey)', dash: true, name: 'Calendar average' }, { vals: TY_METRICS.map(([k]) => t.score[k]), color: acc, fill: true, name: 'This track' }] }, 'Tyre demands compared with the calendar average');
  const bars = TY_METRICS.map(([k, l, g]) => {
    const v = t.score[k], rk = tyreRank(T, id, k);
    return '<div class="tyb"><div class="tyb-h"><b>' + abbr(l, l) + '</b><span>' + (v == null ? '—' : v.toFixed(1)) + '<small> / 5</small></span></div>' +
      '<div class="tyb-bar"><i style="width:' + (v == null ? 0 : (v / 5 * 100)) + '%"></i><em style="left:' + (avg[k] / 5 * 100) + '%" title="Calendar average"></em></div>' +
      '<div class="tyb-s">' + (rk ? ord(rk[0]) + ' highest of ' + rk[1] + ' · ' : '') + esc(tyreDetail(t, k)) + '</div></div>';
  }).join('');
  const asphalt = '<div class="asph"><div><span>' + abbr('Asphalt abrasion', 'Abrasion') + '</span>' + levelMeter(t.score.abrasion) + '<b>' + (LVL[t.score.abrasion] || 'Not described') + '</b></div>' +
    '<div><span>' + abbr('Asphalt grip', 'Grip') + '</span>' + levelMeter(t.score.grip) + '<b>' + (LVL[t.score.grip] || 'Not described') + '</b></div></div>' +
    (t.note ? '<p class="small" style="margin:8px 0 0">' + esc(t.note) + '</p>' : '');
  return sec('tyres', 'Tyre guide', 'tyre',
    '<div class="grid g2"><div class="card"><div class="cardtitle">Pirelli’s ' + (TYRE_Y || '') + ' compounds</div>' + compoundRow(t.compounds) +
    '<div class="cardtitle" style="margin-top:14px">Asphalt</div>' + asphalt + '<p class="explain">Compounds and asphalt from Pirelli’s ' + (TYRE_Y || '') + ' race preview. Levels are read from Pirelli’s description of the surface.</p></div>' +
    '<div class="card"><div class="cardtitle">Tyre demands</div>' + radar + legend([['This track', acc], ['Calendar average', 'var(--grey)']]) + '<p class="explain">Rings run from 1 at the centre (lightest on the calendar) to 5 at the edge (heaviest).</p></div></div>' +
    '<div class="grid g2"><div class="card">' + tyreLoad(t) + '</div>' +
    '<div class="card">' + bars + collapsible('Scores run from 1 (lightest on the ' + (TYRE_Y || '') + ' calendar) to 5 (heaviest). The tick on each bar is the calendar average.',
      'Worked out from car telemetry: the median of about 30 racing laps from ' + esc(t.src) + ' (' + t.laps + ' laps, safety car and pit laps removed). Braking, traction, lateral and tyre stress use the measured acceleration averaged over the lap; downforce uses the share of the lap off full throttle; track evolution compares each driver’s best first-practice lap with their best qualifying lap (2025 and 2026 events). Each figure is then scaled from the lowest to the highest circuit on the calendar. Pirelli publishes its own 1–5 ratings, which can differ.') + '</div></div>');
}

/* estimated work done by each tyre over a lap (FL, FR, RL, RR), drawn as a car from above */
const TY_POS = ['front-left', 'front-right', 'rear-left', 'rear-right'];
function tyreLoad(t) {
  if (!t.tyres) return '';
  const m = Math.max(...t.tyres), pc = t.tyres.map(v => Math.round(v / m * 100)), top = pc.indexOf(100);
  const col = p => 'hsl(' + Math.round(130 - 130 * Math.max(0, (p - 55) / 45)) + ',75%,' + (p === 100 ? 45 : 50) + '%)';
  const tyre = (i, x, y) => '<g' + tipA(TY_POS[i] + ': ' + pc[i] + '% of the hardest-working tyre') + '><rect x="' + x + '" y="' + y + '" width="44" height="74" rx="12" fill="' + col(pc[i]) + '"/>' +
    '<rect x="' + (x + 8) + '" y="' + y + '" width="28" height="74" rx="4" fill="#fff" fill-opacity=".16"/>' +
    '<text x="' + (x + 22) + '" y="' + (y + 43) + '" text-anchor="middle" style="font-size:14px;font-weight:900;fill:#111">' + pc[i] + '</text></g>';
  let o = '<svg class="chart t-tyres" viewBox="0 0 220 250" style="max-width:240px;display:block;margin:4px auto 0" role="img" aria-label="Load on each tyre">';
  o += '<text x="110" y="14" text-anchor="middle" style="font-size:11px;font-weight:700;fill:var(--muted)">FRONT</text>';
  o += '<path d="M110 26 L132 40 L136 120 L148 150 L146 222 L74 222 L72 150 L84 120 L88 40 Z" fill="var(--line)" stroke="var(--muted)" stroke-opacity=".4"/>';
  o += '<rect x="76" y="226" width="68" height="8" rx="3" fill="var(--line)"/><rect x="82" y="22" width="56" height="6" rx="3" fill="var(--line)"/>';
  o += tyre(0, 22, 38) + tyre(1, 154, 38) + tyre(2, 22, 150) + tyre(3, 154, 150);
  o += '<text x="110" y="248" text-anchor="middle" style="font-size:11px;font-weight:700;fill:var(--muted)">REAR</text></svg>';
  return '<div class="cardtitle">Hardest-working tyre: ' + TY_POS[top] + '</div>' + o +
    '<p class="explain">Each tyre’s share of the work over a lap, as a percentage of the hardest-working one. Estimated from telemetry: braking loads mostly the fronts, slow-corner acceleration the rears, and cornering the outside pair.</p>';
}

/* calendar-wide heatmap for the Tracks page */
function tyreHeat(T, sched) {
  const ids = Object.keys(T);
  if (!ids.length) return '';
  const cols = [...TY_METRICS.map(([k]) => k), 'abrasion', 'grip'];
  const col = (k, v) => { if (v == null) return null; let f = ['abrasion', 'grip'].includes(k) ? (v - 1) / 2 : (v - 1) / 4; if (k === 'grip') f = 1 - f; /* low grip is the harder case */ return 'hsl(' + Math.round(150 - 150 * f) + ',' + 52 + '%,' + Math.round(46 - 6 * f) + '%)'; };
  const name = id => TY_NAME[id] || (sched.find(r => r.Circuit.circuitId === id)?.Circuit || LOCAL.core?.cir.find(c => c.circuitId === id))?.Location.locality || id;
  const rows = ids.sort((a, b) => (T[b].score.stress || 0) - (T[a].score.stress || 0)).map(id => ({
    label: name(id), short: name(id), href: '#/track/' + id + '?s=tyres',
    cells: cols.map(k => { const v = T[id].score[k]; return v == null ? { color: 'var(--line)', text: '–', tc: 'var(--muted)', tip: TY_SHORT[k] + ': not described' } : { color: col(k, v), text: ['abrasion', 'grip'].includes(k) ? LVL[v][0] : v.toFixed(0), tip: name(id) + ' · ' + (TY_METRICS.find(m => m[0] === k)?.[1] || (k === 'abrasion' ? 'Asphalt abrasion' : 'Asphalt grip')) + ': ' + (['abrasion', 'grip'].includes(k) ? LVL[v] : v.toFixed(1) + ' of 5') }; })
  }));
  return sec('tyres', 'Tyre demands, ' + (TYRE_Y || '') + ' calendar', 'tyre', '<div class="card">' + chart('heat', { labelW: mobile() ? 82 : 110, cols: cols.map(k => TY_SHORT[k]), rows }, 'Tyre demands for every circuit on the calendar') +
    '<p class="explain">Sorted by tyre stress, heaviest first. Red is the harder case for the tyres. 1–5 scores come from car telemetry; Abr (asphalt abrasion) and Grip are from Pirelli, as L, M or H. Tap a row for that track’s tyre guide.</p></div>');
}

/* ===== Pit stops and safety cars per circuit (data/pits.json, built with the hosted history) ===== */
let PITS = null, PITBARS = null;
async function pitData() {
  if (PITS) return PITS;
  try { const v = await fetch('data/version.json', { cache: 'no-store' }).then(r => r.json()).catch(() => ({})); const r = await fetch('data/pits.json?v=' + (v.v || BUILD)); PITS = r.ok ? await r.json() : {}; } catch (e) { PITS = {}; }
  return PITS;
}
function pitSection(id, P) {
  const p = P[id]; if (!p || !p.races.length) return '';
  const last = p.races.slice(-10), save = p.normal != null && p.scLoss != null ? p.normal - p.scLoss : null;
  let h = '<div class="grid g3" style="margin-bottom:12px">' +
    tile('Pit stop loss', p.normal != null ? p.normal.toFixed(1) + 's' : '–', 'normal racing, median of the last ' + Math.min(5, p.races.length) + ' races') +
    tile('Under SC or VSC', p.scLoss != null ? p.scLoss.toFixed(1) + 's' : '–', save != null ? 'about ' + save.toFixed(0) + 's less than a normal stop' : 'no stops under a neutralisation found') +
    tile('Safety car chance', p.scRate + '%', 'races with a safety car, VSC or red flag, last ' + p.scN) + '</div>';
  const bars = m => chart('vbar', { h: 190, yFmt: v => v + 's', items: p.races.filter(r => r[m] != null).slice(-12).map(r => ({ label: "'" + String(r.y).slice(2), value: r[m], color: m === 'normal' ? 'var(--acc,var(--red))' : 'var(--grey)', tip: r.y + ': ' + r[m].toFixed(1) + 's lost' + (m === 'scLoss' ? ' (stop under SC or VSC)' : ''), href: r.rd ? '#/race/' + r.y + '/' + r.rd : null })) });
  h += '<div class="grid g2"><div class="card"><div class="cardtitle">Pit stop loss by year</div>' + seg('pl', [['normal', 'Normal'], ['scLoss', 'Under SC/VSC']], 'normal') + '<div id="plbox">' + bars('normal') + '</div></div>' +
    '<div class="card"><div class="cardtitle">Neutralisations by race</div><div class="scstrip">' + last.map(r => '<span class="' + (r.sc ? 'on' : '') + '"' + tipA(r.y + ': ' + (r.sc ? r.sc + ' period' + (r.sc > 1 ? 's' : '') + ', ' + r.scLaps + ' laps' : 'none')) + '><b>' + (r.sc || '–') + '</b><small>' + r.y + '</small></span>').join('') + '</div>' +
    '<p class="explain">Number of safety car, VSC or red-flag periods in each race.</p></div></div>';
  h += '<div class="card">' + collapsible('Pit stop loss is the time a stop costs compared with staying out.', 'Worked out from lap times: the in-lap plus the out-lap, minus two of the driver’s normal racing laps. Under a safety car or VSC the comparison is the field’s laps at the same time, which are slow too, so a stop costs less. Neutralised laps are spotted when the field’s median lap is 20% or more slower than normal, so a few slow wet laps can count. Stops from 2011 on.') + '</div>';
  PITBARS = bars;
  return sec('pits', 'Pit stops and safety cars', 'timer', h);
}
