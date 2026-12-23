/* ===== Win probability, ratings, driving styles ===== */
const pct = v => v >= .995 && v < 1 ? '>99%' : v > 0 && v < .005 ? '<1%' : Math.round(v * 100) + '%';
const pct1 = v => v >= .1 ? Math.round(v * 100) + '%' : v >= .001 ? (v * 100).toFixed(1) + '%' : 'under 0.1%';
const oneIn = v => v >= .01 ? pct1(v) : v >= .001 ? '1 in ' + Math.round(1 / v / 10) * 10 : 'under 1 in 1,000';
const phi = x => { const t = 1 / (1 + .2316419 * Math.abs(x)), d = .3989423 * Math.exp(-x * x / 2), p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
const calChart = cal => chart('scatter', { ratio: mobile() ? .8 : .5, xDom: [0, 100], yDom: [0, 100], xTicks: [0, 25, 50, 75, 100], line: [[0, 0], [100, 100]], pts: cal.map(([p, a, n]) => ({ x: p * 100, y: a * 100, r: Math.max(4, Math.min(11, Math.sqrt(n) / 6)), color: 'var(--red)', tip: 'Given ' + pct1(p) + ', happened ' + pct1(a) + ' of the time (' + n.toLocaleString() + ' cases)' })) }, 'Predicted chance against how often it happened');

/* win probability on race pages */
async function loadWP(y, rd, race, tok) {
  const box = $('#wpbox'); if (!box) return;
  try {
    const W = await fetch('data/wp/' + y + '-' + rd + '.json').then(r => r.ok ? r.json() : null); if (stale(tok)) return;
    if (!W) { box.closest('section').remove(); return; }
    const info = new Map(race.Results.map(x => [x.Driver.driverId, x])), win = race.Results[0].Driver.driverId, nm = id => mobile() ? dshort(info.get(id)?.Driver) : dlast(info.get(id)?.Driver) || id;
    const ids = W.d.map((d, i) => i).sort((a, b) => Math.max(...W.p[b]) - Math.max(...W.p[a])).slice(0, 6), used = {};
    const col = d => { let c = legible(tcYear(info.get(d)?.Constructor.constructorId, y)); if (used[c]) c = mixC(c, document.documentElement.dataset.theme === 'dark' ? '#ffffff' : '#000000', .45); used[c] = 1; return c; };
    const moves = []; W.d.forEach((d, i) => W.p[i].forEach((v, k) => { if (k && k < W.p[i].length - 1) moves.push({ d, k, v: v - W.p[i][k - 1] }); })); moves.sort((a, b) => Math.abs(b.v) - Math.abs(a.v)); const top = []; for (const m of moves) { if (top.length >= 4) break; if (!top.some(t => Math.abs(t.k - m.k) < 2)) top.push(m); }
    const wi = W.d.indexOf(win), low = wi >= 0 ? Math.min(...W.p[wi].slice(0, -1)) : null, lowL = low != null ? W.l[W.p[wi].indexOf(low)] : 0;
    box.innerHTML = '<div class="card">' + chart('line', { series: ids.map(i => ({ name: nm(W.d[i]), label: nm(W.d[i]), color: col(W.d[i]), bold: W.d[i] === win, dots: false, pts: W.p[i].map((v, k) => [W.l[k], v / 10]) })), yMin: 0, yMax: 100, yTicks: [0, 25, 50, 75, 100], yFmt: v => v + '%', endLabels: true, alt: 'Chance of winning by lap' }) +
      '<p class="explain">' + (low != null && low < 100 ? esc(dlast(info.get(win).Driver)) + '’s chance dropped as low as ' + pct1(low / 1000) + ' on lap ' + lowL + '. ' : '') + 'The chance of winning at the end of each lap, from position, gaps, pace, pit stops and form. <a href="#/lab/swings">All-time list ›</a></p>' +
      (top.length ? '<div class="cardtitle">Biggest swings</div><div class="swl">' + top.sort((a, b) => a.k - b.k).map(m => '<div><b>Lap ' + W.l[m.k] + '</b><span>' + esc(dlast(info.get(m.d)?.Driver) || m.d) + '</span><em class="' + (m.v > 0 ? 'u' : 'd') + '">' + (m.v > 0 ? '+' : '−') + Math.round(Math.abs(m.v) / 10) + '</em></div>').join('') + '</div><p class="explain">Change in percentage points on that lap.</p>' : '') + '</div>'; drawCharts(box);
  } catch (e) { box.innerHTML = errBox(e); }
}
let SW = null;
route(/^\/lab\/swings$/, async (p, q, tok) => {
  const [W, c] = await Promise.all([dataFile('wp.json'), LOCAL.load()]); if (stale(tok)) return; SW = { W, c, mode: q.get('v') || 'come', era: q.get('era') || 'all' };
  const last = W.stages[W.stages.length - 1];
  return labTop('Win probability', W.races.length + ' races, lap by lap, since 1982.', 'line') +
    sec('list', 'Greatest swings', 'trophy', '<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:8px">' + seg('swv', [['come', 'Comebacks'], ['lost', 'Lost wins'], ['drama', 'Most dramatic']], SW.mode) + xsSelect('swe', 'Era', [['all', 'All seasons'], ['d1980', '1980s'], ['d1990', '1990s'], ['d2000', '2000s'], ['d2010', '2010s'], ['d2020', '2020s']], SW.era) + '</div><div id="swc"></div></div>') +
    sec('acc', 'Accuracy', 'chart', '<div class="grid g2"><div class="card"><div class="cardtitle">Predicted and actual</div>' + calChart(W.cal) + '<p class="explain">Each dot is a group of predictions. On the line means that things given a 70% chance happened 70% of the time.</p></div><div class="card"><div class="cardtitle">Favourite went on to win</div>' + chart('hbar', { items: W.stages.map(([a, b, f, l]) => ({ label: ['Opening laps', 'Early', 'Mid-race', 'Late', 'Closing laps'][W.stages.findIndex(s => s[0] === a)], value: Math.round(f * 100), color: 'var(--red)', tip: 'The race leader at that point won ' + pct(l) + ' of the time' })), max: 100, labelW: 110, fmt: v => v + '%' }) + '<p class="explain">Checked on seasons the model hadn’t been trained on. Simply backing the race leader is right ' + pct(W.lead) + ' of the time overall; the model’s favourite is right ' + pct(W.fav) + '. It knows nothing about tyres, weather or damage.</p></div></div>');
}, 'lab');
ROUTES[ROUTES.length - 1].fn.after = main => {
  if (!SW) return; const { W, c } = SW, nm = id => dlast(drvOf(c, id));
  const draw = () => {
    setQ({ v: SW.mode === 'come' ? null : SW.mode, era: SW.era }); let R = W.races.filter(r => xsSeasonOk(SW.era, r[0]));
    const M = { come: { s: (a, b) => a[4] - b[4], t: r => nm(r[3]) + ' was at ' + oneIn(r[4]) + ' on lap ' + r[5], v: r => r[4] >= .001 ? pct1(r[4]) : '<0.1%', h: 'Lowest chance' }, lost: { f: r => r[6] !== r[3], s: (a, b) => b[7] - a[7], t: r => nm(r[6]) + ' had it at ' + pct1(Math.min(r[7], .999)) + ' on lap ' + r[8] + '; ' + nm(r[3]) + ' won', v: r => pct1(Math.min(r[7], .999)), h: 'Highest chance' }, drama: { s: (a, b) => b[12] - a[12], t: r => 'Biggest move: ' + nm(r[9]) + ', lap ' + r[11] + '. ' + nm(r[3]) + ' won', v: r => r[12].toFixed(1), h: 'Swing total' } }[SW.mode];
    if (M.f) R = R.filter(M.f); R = R.slice().sort(M.s).slice(0, 20);
    $('#swc').innerHTML = '<div class="rank">' + R.map((r, i) => '<a href="#/race/' + r[0] + '/' + r[1] + '?s=wp"><b>' + (i + 1) + '</b><span><strong>' + r[0] + ' ' + esc(gpShort(r[2])) + '</strong><small>' + esc(M.t(r)) + '</small></span><em>' + M.v(r) + '</em></a>').join('') + '</div><p class="explain">' + (SW.mode === 'drama' ? 'Swing total adds up every change in every driver’s chance over the race. ' : '') + 'Includes wins settled by penalties or disqualification after the flag.</p>';
  };
  draw(); onSeg(main, 'swv', v => { SW.mode = v; draw(); }); $('#swe').onchange = e => { SW.era = e.target.value; draw(); };
};

/* ---------- all-time ratings ---------- */
let RT = null;
route(/^\/lab\/ratings$/, async (p, q, tok) => {
  const [R, c] = await Promise.all([dataFile('ratings.json'), LOCAL.load()]); if (stale(tok)) return;
  RT = { R, c, set: q.get('set') || 'all', a: q.get('a') || 'max_verstappen', b: q.get('b') || 'fangio' }; const opts = R.d.slice().sort((x, y) => drvOf(c, x.id).familyName.localeCompare(drvOf(c, y.id).familyName)).map(d => [d.id, dname(drvOf(c, d.id))]);
  return labTop('All-time ratings', 'Every driver since 1950, with the car taken out.', 'star') +
    sec('h2h', 'Same car, two drivers', 'swap', '<div class="card"><div class="row" style="margin-bottom:8px;flex-wrap:nowrap">' + xsSelect('rta', 'First driver', opts, RT.a) + '<span class="muted">and</span>' + xsSelect('rtb', 'Second driver', opts, RT.b) + '</div><div id="rth"></div></div>') +
    sec('top', 'Best three-year peaks', 'trophy', '<div class="card"><div class="row" style="margin-bottom:8px">' + xsSelect('rts', 'Drivers shown', [['all', 'All drivers'], ['now', 'Racing now'], ['d1950', '1950s'], ['d1960', '1960s'], ['d1970', '1970s'], ['d1980', '1980s'], ['d1990', '1990s'], ['d2000', '2000s'], ['d2010', '2010s'], ['d2020', '2020s']], RT.set) + '</div><div id="rtc"></div><p class="explain">The rating is the chance of beating an average driver of the same season in the same car, in any one qualifying session or race. Thin lines show the margin of error, so drivers whose lines overlap can’t be separated.</p></div>') +
    sec('cars', 'Best cars', 'car', '<div class="card">' + chart('hbar', { items: R.cars.slice(0, 15).map(([t, y, v]) => ({ label: y + ' ' + teamName(c, t), value: v, color: legible(tcYear(t, y)), tip: teamName(c, t) + ' in ' + y, href: '#/team/' + t + '?y=' + y })), labelW: 150, fmt: v => v.toFixed(2) }) + '<p class="explain">Car strength with the drivers taken out, measured against that year’s field.</p></div>') +
    sec('how', 'Method and accuracy', 'info', '<div class="card"><p>One model covers every qualifying and race result since 1950 and splits each into driver, driver’s form that year, car and field. Teammates share a car, so their gaps show the driver; drivers who change teams link the teams together, all the way back to 1950. Retirements are left out.</p><p>To test it, each season since 1985 was hidden and its teammate battles predicted from earlier years. It picked the winner in <b>' + pct(R.hit) + '</b> of ' + R.nb + '. A coin toss gets 50%.</p><p class="muted small">Comparing eras is the weakest part. Fangio and Verstappen are joined only by a long chain of teammates, and fields were more uneven early on, so treat it as a good argument, not a proof.</p></div>');
}, 'lab');
ROUTES[ROUTES.length - 1].fn.after = main => {
  if (!RT) return; const { R, c } = RT, by1 = new Map(R.d.map(d => [d.id, d])), P = v => phi(v * R.slope), lastY = Math.max(...R.d.flatMap(d => d.y.map(z => z[0])));
  const tmOf = id => { const i = c.dIdx.get(id); let t = null; for (let r = c.R.length - 1; r >= 0 && !t; r--) { const z = c.res[r].find(z => z[0] === i); if (z) t = [c.CK[z[1]], c.R[r][0]]; } return t; }, colOf = id => { const t = tmOf(id); return legible(t ? tcYear(t[0], t[1]) : '#8A8F98'); };
  const top = () => { let L = R.d; if (RT.set === 'now') L = L.filter(d => d.y[d.y.length - 1][0] === lastY); else if (RT.set !== 'all') { const y = +RT.set.slice(1); L = L.filter(d => d.py[0] <= y + 9 && d.py[1] >= y); } $('#rtc').innerHTML = chart('erbar', { items: L.slice(0, 25).map((d, i) => { const D = drvOf(c, d.id); return { label: (i + 1) + '. ' + (mobile() ? dlast(D) : dname(D)), value: P(d.peak) * 100, lo: P(d.peak - 1.64 * d.se) * 100, hi: P(d.peak + 1.64 * d.se) * 100, color: colOf(d.id), href: '#/driver/' + d.id, tip: dname(D) + ', ' + d.py[0] + '–' + d.py[1] + ': ' + (P(d.peak) * 100).toFixed(1) + '%' }; }), min: 50, max: 100 }, 'Peak rating with margin of error'); drawCharts($('#rtc')); };
  const h2h = () => {
    const a = by1.get(RT.a), b = by1.get(RT.b); if (!a || !b) return; const A = drvOf(c, a.id), B = drvOf(c, b.id), p = phi((a.peak - b.peak) * R.slope), se = Math.hypot(a.se, b.se), lo = phi((a.peak - b.peak - 1.64 * se) * R.slope), hi = phi((a.peak - b.peak + 1.64 * se) * R.slope), [ca, cb] = pairCols(colOf(a.id), colOf(b.id)); setQ({ a: a.id, b: b.id });
    const ln = (d, D, col) => ({ name: dlast(D), label: mobile() ? dshort(D) : dlast(D), color: col, bold: true, pts: d.y.map((z, i) => [i + 1, P(z[1]) * 100, dname(D) + ' ' + z[0] + ': ' + (P(z[1]) * 100).toFixed(0) + '%']) });
    $('#rth').innerHTML = '<div class="vs"><div style="--c:' + ca + '"><b>' + pct(p) + '</b><span>' + esc(dname(A)) + '</span><small>' + a.py.join('–') + '</small></div><div style="--c:' + cb + '"><b>' + pct(1 - p) + '</b><span>' + esc(dname(B)) + '</span><small>' + b.py.join('–') + '</small></div></div><div class="vsb"><i style="width:' + p * 100 + '%;background:' + ca + '"></i><i style="flex:1;background:' + cb + '"></i></div><p class="explain">Chance of finishing ahead in the same car on a given day, both at their best. The margin of error runs from ' + pct(lo) + ' to ' + pct(hi) + ' for ' + esc(dlast(A)) + '.</p><div class="cardtitle">Rating by year of career</div>' +
      chart('line', { series: [ln(a, A, ca), ln(b, B, cb)], yFmt: v => v + '%', pad: .08, endLabels: true, xTicks: Array.from({ length: Math.max(a.y.length, b.y.length) }, (_, i) => [i + 1, String(i + 1)]), alt: 'Rating by season of career' }); drawCharts($('#rth'));
  };
  top(); h2h(); $('#rts').onchange = e => { RT.set = e.target.value; setQ({ set: RT.set }); top(); }; $('#rta').onchange = e => { RT.a = e.target.value; h2h(); }; $('#rtb').onchange = e => { RT.b = e.target.value; h2h(); }; setChips([['h2h', 'Same car'], ['top', 'Peaks'], ['cars', 'Cars'], ['how', 'Method']]);
};
/* bars with a margin-of-error line */
DRAW.erbar = function (s, W) {
  const it = s.items; if (!it.length) return '<div class="empty">Nobody fits this filter</div>'; const rh = mobile() ? 28 : 25, LW = Math.min(170, Math.max(104, W * .33)), H = it.length * rh + 22, X = scale(s.min, s.max, LW, W - 46); let o = svgOpen(W, H);
  niceTicks(s.min, s.max, 5).forEach(v => o += '<line class="gl" x1="' + X(v) + '" x2="' + X(v) + '" y1="0" y2="' + (H - 18) + '"/>' + txt(X(v), H - 4, v + '%', { a: 'middle' }));
  it.forEach((i, k) => { const y = k * rh, m = y + rh / 2; o += '<g class="hov"' + tipA(i.tip) + hrefA(i.href) + '><rect x="0" y="' + y + '" width="' + W + '" height="' + rh + '" fill="transparent"/>' + txt(LW - 8, m + 4, i.label, { a: 'end' }) + '<rect x="' + LW + '" y="' + (m - 7) + '" width="' + Math.max(2, X(i.value) - LW).toFixed(1) + '" height="14" rx="3" fill="' + i.color + '"/><line x1="' + X(Math.max(s.min, i.lo)).toFixed(1) + '" x2="' + X(i.hi).toFixed(1) + '" y1="' + m + '" y2="' + m + '" stroke="var(--text)" stroke-width="1.6" opacity=".7"/>' + txt(W - 4, m + 4, i.value.toFixed(0) + '%', { a: 'end', cls: 'lbl-strong' }) + '</g>'; });
  return o + '</svg>';
};

/* ---------- driving styles ---------- */
const STY = { brake: ['Braking point', 'Later', 'Earlier', -1, v => Math.abs(v).toFixed(1) + ' m ' + (v < 0 ? 'later' : 'earlier')], slow: ['Slow corners', 'Slower', 'Faster', 1, v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1) + ' km/h'], med: ['Medium corners', 'Slower', 'Faster', 1, v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1) + ' km/h'], fast: ['Fast corners', 'Slower', 'Faster', 1, v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1) + ' km/h'], throttle: ['Full throttle after apex', 'Later', 'Earlier', -1, v => Math.abs(v).toFixed(1) + ' m ' + (v < 0 ? 'sooner' : 'later')], full: ['Time at full throttle', 'Less', 'More', 1, v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1) + '%'], coast: ['Coasting', 'Less', 'More', 1, v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1) + '%'] };
let ST = null;
route(/^\/lab\/styles$/, async (p, q, tok) => {
  const [S, c] = await Promise.all([dataFile('style.json'), LOCAL.load()]); if (stale(tok)) return; const ids = S.d.map(d => d.id), pick = (k, d) => ids.includes(q.get(k)) ? q.get(k) : ids.includes(d) ? d : ids[0];
  ST = { S, c, a: pick('a', 'max_verstappen'), b: pick('b', 'leclerc'), raw: q.get('v') === 'raw' }; const o = S.d.map(d => [d.id, dname(drvOf(c, d.id))]).sort((x, y) => x[1].split(' ').pop().localeCompare(y[1].split(' ').pop()));
  return labTop('Driving styles', S.d.length + ' drivers, from ' + S.laps.toLocaleString() + ' qualifying laps since 2018.', 'print') +
    sec('fp', 'Fingerprint', 'print', '<div class="card"><div class="row" style="margin-bottom:8px;flex-wrap:nowrap">' + xsSelect('sta', 'First driver', o, ST.a) + '<span class="muted">and</span>' + xsSelect('stb', 'Second driver', o, ST.b) + '</div>' + seg('stv', [['adj', 'Car taken out'], ['raw', 'As driven']], ST.raw ? 'raw' : 'adj') + '<div id="stc"></div></div>') +
    sec('map', 'Style map', 'grid', '<div class="card"><div id="stm"></div><p class="explain">Drivers who sit close together drive alike. Tap one to see their fingerprint.</p></div>') +
    sec('how', 'Method', 'info', '<div class="card"><p>Every corner of every dry qualifying lap is measured against the rest of the field: how far before the corner the brakes go on, the lowest speed, and how soon full throttle returns. Comparing teammates, and drivers who switch teams, separates the driver from the car.</p><p>Each trait was then checked by splitting the races in half and seeing whether the two halves agreed. All seven shown here hold up. Tyre wear was measured too, but it changed too much from race to race to say anything reliable about a driver, so it’s left out.</p></div>');
}, 'lab');
ROUTES[ROUTES.length - 1].fn.after = main => {
  if (!ST) return; const { S, c } = ST, K = Object.keys(STY), f = id => S.d.find(d => d.id === id), col = d => legible(tcYear(d.tm, d.y[1]));
  const draw = () => {
    const a = f(ST.a), b = f(ST.b), [ca, cb] = pairCols(col(a), col(b)), A = drvOf(c, a.id), B = drvOf(c, b.id), k = ST.raw ? 'raw' : 'z', ix = m => S.m.indexOf(m); setQ({ a: a.id, b: b.id, v: ST.raw ? 'raw' : null });
    const near = d => d.near.map(([id]) => '<button class="pill stp" data-id="' + id + '">' + esc(dlast(drvOf(c, id))) + '</button>').join(' ');
    $('#stc').innerHTML = chart('style', { a: ca, b: cb, rows: K.map(m => ({ l: STY[m][0], lo: STY[m][1], hi: STY[m][2], a: a[k][ix(m)] * STY[m][3], b: b[k][ix(m)] * STY[m][3], ta: dlast(A) + ': ' + (ST.raw ? '' : STY[m][4](a.v[ix(m)]) + ' than average'), tb: dlast(B) + ': ' + (ST.raw ? '' : STY[m][4](b.v[ix(m)]) + ' than average') })) }, 'Driving style traits for both drivers') + legend([[dname(A), ca], [dname(B), cb]]) +
      '<div class="grid g2" style="margin-top:12px"><div><b class="small">Closest to ' + esc(dlast(A)) + '</b><div>' + near(a) + '</div></div><div><b class="small">Closest to ' + esc(dlast(B)) + '</b><div>' + near(b) + '</div></div></div>'; drawCharts($('#stc'));
    const xs = S.d.map(d => d.xy[0]), ys = S.d.map(d => d.xy[1]), m = .35; $('#stm').innerHTML = chart('names', { xDom: [Math.min(...xs) - m, Math.max(...xs) + m], yDom: [Math.min(...ys) - m, Math.max(...ys) + m], pts: S.d.map(d => ({ x: d.xy[0], y: d.xy[1], l: mobile() ? dshort(drvOf(c, d.id)) : dlast(drvOf(c, d.id)), id: d.id, c: d.id === a.id ? ca : d.id === b.id ? cb : null })) }, 'Map of similar driving styles'); drawCharts($('#stm'));
  };
  draw(); $('#sta').onchange = e => { ST.a = e.target.value; draw(); }; $('#stb').onchange = e => { ST.b = e.target.value; draw(); }; onSeg(main, 'stv', v => { ST.raw = v === 'raw'; draw(); });
  main.addEventListener('click', e => { const t = e.target.closest('[data-id]'); if (!t || !$('#sta')) return; ST.a = t.dataset.id; if (ST.a === ST.b) ST.b = S.d.find(d => d.id === ST.a).near[0][0]; $('#sta').value = ST.a; $('#stb').value = ST.b; draw(); });
};
DRAW.style = function (s, W) {
  const rh = 50, H = s.rows.length * rh + 4, X = scale(-2.6, 2.6, 14, W - 14), C = v => X(Math.max(-2.6, Math.min(2.6, v))); let o = svgOpen(W, H);
  s.rows.forEach((r, i) => { const y = i * rh, m = y + 33; o += txt(W / 2, y + 14, r.l, { a: 'middle', cls: 'lbl-strong' }) + txt(6, y + 14, r.lo) + txt(W - 6, y + 14, r.hi, { a: 'end' }) + '<line x1="14" x2="' + (W - 14) + '" y1="' + m + '" y2="' + m + '" stroke="var(--line)" stroke-width="6" stroke-linecap="round"/><line x1="' + X(0) + '" x2="' + X(0) + '" y1="' + (m - 8) + '" y2="' + (m + 8) + '" stroke="var(--grey)" stroke-width="1.5"/>' +
    '<circle cx="' + C(r.b) + '" cy="' + m + '" r="8" fill="' + s.b + '" stroke="var(--card)" stroke-width="2"' + tipA(r.tb) + '/><circle cx="' + C(r.a) + '" cy="' + m + '" r="8" fill="' + s.a + '" stroke="var(--card)" stroke-width="2"' + tipA(r.ta) + '/>'; });
  return o + '</svg>';
};
DRAW.names = function (s, W) {
  const H = Math.round(W * (mobile() ? 1.05 : .55)), X = scale(s.xDom[0], s.xDom[1], 30, W - 30), Y = scale(s.yDom[0], s.yDom[1], H - 14, 14), fs = mobile() ? 11 : 13; let o = svgOpen(W, H); const P = s.pts.map(p => ({ ...p, px: X(p.x), py: Y(p.y), w: p.l.length * fs * .6 + 10 }));
  for (let k = 0; k < 90; k++) P.forEach((a, i) => P.forEach((b, j) => { if (j <= i) return; const dx = b.px - a.px, dy = b.py - a.py, ox = (a.w + b.w) / 2 - Math.abs(dx), oy = fs + 9 - Math.abs(dy); if (ox > 0 && oy > 0) { const q = (dy < 0 ? -1 : 1) * oy * .3; a.py -= q; b.py += q; } }));
  P.forEach(p => { const x = Math.max(p.w / 2 + 2, Math.min(W - p.w / 2 - 2, p.px)), y = Math.max(12, Math.min(H - 12, p.py)); o += '<g data-id="' + p.id + '" style="cursor:pointer"><rect x="' + (x - p.w / 2) + '" y="' + (y - fs * .75 - 1) + '" width="' + p.w + '" height="' + (fs + 7) + '" rx="' + (fs + 7) / 2 + '" fill="' + (p.c || 'var(--card2)') + '" stroke="var(--line)"/>' + txt(x, y + fs * .36, p.l, { a: 'middle', fill: p.c ? inkOn(p.c[0] === '#' ? p.c : '#000000') : 'var(--text)', extra: '' }).replace('style="', 'style="font-size:' + fs + 'px;font-weight:700;') + '</g>'; });
  return o + '</svg>';
};
