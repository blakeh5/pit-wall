/* ===== Tracks, Track, Records, Glossary, Guide, Settings, Lights ===== */
const AREAS = [[-100, 52, 'N. AMERICA'], [-58, -28, 'S. AMERICA'], [12, 60, 'EUROPE'], [52, 15, 'MIDDLE EAST'], [108, 42, 'ASIA'], [134, -30, 'AUSTRALIA'], [20, -5, 'AFRICA']];

/* ---------- TRACKS ---------- */
let TRK = null;
route(/^\/tracks$/, async (p, q, tok) => {
  if (!CUR) await loadCurrent();
  const all = (await J('circuits.json', { ttl: 7 * DAYMS })).Circuits || [];
  if (stale(tok)) return;
  const cur = new Map(SCHED.map(r => [r.Circuit.circuitId, r]));
  let h = '<h1 class="page">Tracks</h1><p class="sub">' + all.length + ' circuits have hosted a world championship race. ' + cur.size + ' are on the ' + CUR + ' calendar.</p>';
  h += sec('map', 'Circuit map', 'globe', '<div class="card">' + chart('scatter', { geo: true, xDom: [-170, 180], yDom: [-50, 72], ratio: .46, areas: AREAS, pts: all.map(c => ({ x: +c.Location.long, y: +c.Location.lat, r: cur.has(c.circuitId) ? 6 : 4, bold: cur.has(c.circuitId), color: cur.has(c.circuitId) ? 'var(--red)' : 'var(--cmp)', op: cur.has(c.circuitId) ? 1 : .7, tip: c.circuitName + ', ' + c.Location.country + (cur.has(c.circuitId) ? ' (' + CUR + ' round ' + cur.get(c.circuitId).round + ')' : ''), href: '#/track/' + c.circuitId })) }, 'Map of every circuit') + legend([[CUR + ' calendar', 'var(--red)'], ['Past circuits', 'var(--cmp)']]) + '</div>');
  await trackMaps(); const nowT = Date.now(), nxR = SCHED.find(r => raceDate(r).getTime() > nowT);
  h += sec('season', 'On the ' + CUR + ' calendar', 'cal', '<div class="trks">' + SCHED.map(r => { const d = raceDate(r), t = mapFor(r.Circuit), past = d.getTime() < nowT; return '<a class="trk' + (r === nxR ? ' next' : past ? ' done' : '') + '" href="#/track/' + r.Circuit.circuitId + '"><div class="r">R' + r.round + ' · ' + d.getDate() + ' ' + MON[d.getMonth()] + (r === nxR ? ' · NEXT' : '') + '</div><div class="ta">' + (t ? trackArt(t, { col: '#fff', sw: 18, sf: true }) : icon('track', '', 40)) + '</div><b>' + esc(r.Circuit.Location.locality) + '</b><span>' + esc(r.Circuit.circuitName) + '</span></a>'; }).join('') + '</div>');
  const tyh = tyreHeat(await tyreData(), SCHED); if (tyh) h += tyh;
  h += sec('all', 'Every circuit', 'track', '<div class="card"><input type="search" id="csearch" placeholder="Filter by name or country" autocomplete="off" style="margin-bottom:8px"><div id="ctab"></div></div>');
  TRK = all;
  return h;
}, 'tracks');
ROUTES[ROUTES.length - 1].fn.after = () => {
  setChips([['map', 'Map'], ['season', 'This season']].concat($('#tyres') ? [['tyres', 'Tyres']] : []).concat([['all', 'Every circuit']]));
  const draw = s => { $('#ctab').innerHTML = table([{ k: 'nm', label: 'Circuit', cls: 'nm', val: c => c.circuitName, fmt: c => '<a href="#/track/' + c.circuitId + '">' + esc(c.circuitName) + '</a>' }, { k: 'loc', label: 'Place', cls: 'nm', val: c => c.Location.locality, fmt: c => esc(c.Location.locality) }, { k: 'cty', label: 'Country', val: c => c.Location.country, fmt: c => esc(c.Location.country) }], TRK.filter(c => !s || fold(c.circuitName + ' ' + c.Location.country + ' ' + c.Location.locality).includes(s)), { sort: 'nm', dir: 1 }); };
  draw(''); $('#csearch').addEventListener('input', e => draw(fold(e.target.value.trim())));
};

/* ---------- TRACK ---------- */
let TRACK = null, MAPS = null;
async function trackMaps() {
  if (MAPS) return MAPS;
  try { const r = await fetch('tracks.json?v=' + BUILD); MAPS = r.ok ? await r.json() : {}; } catch (e) { MAPS = {}; }
  return MAPS;
}
function mapFor(C) {
  const M = MAPS || {}; if (M[C.circuitId]) return M[C.circuitId];
  const loc = fold(C.Location.locality); return Object.values(M).find(t => fold(t.loc || '') === loc) || null;
}
const TM = { layer: 'spd', metric: 'v' };
function tmLegend(layer, hasMetric) {
  if (layer === 'spd') return '<div class="tmleg"><span>50 km/h</span><i style="background:linear-gradient(90deg,' + [50, 90, 130, 170, 210, 270, 330].map(spdCol).join(',') + ')"></i><span>330 km/h</span><em>Slow corner → flat out</em></div>';
  if (layer === 'gear') return '<div class="tmleg gear">' + GEAR_COLS.map((c, i) => '<b style="background:' + c + ';color:' + (darkFill(c) ? '#fff' : '#111') + '">' + (i + 1) + '</b>').join('') + '<em>Gear (median across laps)</em></div>';
  return '';
}
function tmDraw(t, C) {
  const lay = TM.layer;
  $('#tmapc').innerHTML = chart('trackmap', { track: t, layer: lay, metric: TM.metric }, 'Map of ' + C.circuitName + (lay === 'spd' ? ', coloured by corner speed' : lay === 'gear' ? ', coloured by gear' : ' with corner numbers')) + tmLegend(lay);
  drawCharts($('#tmapc'));
  const mb = $('#tmmet'); if (mb) mb.style.display = lay === 'spd' ? '' : 'none';
}
function cornerStats(C, t) {
  const cs = t.corners.filter(c => c.v != null); if (!cs.length) return '';
  const slow = cs.reduce((a, c) => c.v < a.v ? c : a), fast = cs.reduce((a, c) => c.v > a.v ? c : a), avg = Math.round(sum(cs.map(c => c.a)) / cs.length), c1 = t.corners[0];
  const low = cs.filter(c => c.g <= 3).length;
  let h = '<div class="grid g4" style="margin:12px 0">' + tile('Start line to Turn 1', c1.d.toLocaleString() + ' m', t.b1 ? 'braking starts about ' + t.b1.toLocaleString() + ' m from the line' : 'no heavy braking zone') +
    tile('Slowest corner', slow.v + ' km/h', 'Turn ' + esc(slow.n) + (slow.name ? ', ' + esc(slow.name) : '') + ' · gear ' + slow.g) +
    tile('Quickest corner', fast.v + ' km/h', 'Turn ' + esc(fast.n) + (fast.name ? ', ' + esc(fast.name) : '') + ' · gear ' + fast.g) +
    tile('Average corner speed', avg + ' km/h', low + ' of ' + cs.length + ' corners taken in 3rd gear or lower') + '</div>';
  return h;
}
function cornerSpeeds(t) {
  const cs = t.corners.filter(c => c.v != null); if (!cs.length) return '';
  let h = subh('Corner by corner', 'timer') + '<div class="card"><div class="cardtitle">Slowest point of each corner (km/h)</div>' + chart('vbar', { items: cs.map(c => ({ label: c.n, value: c.v, color: spdCol(c.v), tip: 'Turn ' + c.n + (c.name ? ' (' + c.name + ')' : '') + ': ' + c.v + ' km/h at the slowest point, ' + c.a + ' km/h on average, gear ' + c.g })) }, 'Slowest speed in each corner') + '</div>';
  h += table([
    { k: 'n', label: 'Turn', n: 1, val: c => parseInt(c.n) + (/[A-Z]$/.test(c.n) ? .5 : 0), fmt: c => esc(c.n) },
    { k: 'name', label: 'Name', cls: 'wrapcell hide-m', val: c => c.name || '', fmt: c => esc(c.name || '') },
    { k: 'd', label: 'From the line', n: 1, val: c => c.d, fmt: c => c.d.toLocaleString() + ' m' },
    { k: 'v', label: 'Slowest', n: 1, val: c => c.v, fmt: c => '<span class="dot" style="background:' + spdCol(c.v) + '"></span>' + c.v + ' km/h' },
    { k: 'a', label: 'Average', n: 1, val: c => c.a, fmt: c => c.a + ' km/h' },
    { k: 'g', label: 'Gear', n: 1, val: c => c.g, fmt: c => c.g },
    { k: 'ga', label: 'Avg gear', n: 1, cls: 'hide-m', val: c => c.ga, fmt: c => c.ga.toFixed(1) }], cs, { sort: 'n', dir: 1 });
  return h;
}
function mapSection(C) {
  const t = mapFor(C); if (!t) return '';
  const named = t.corners.filter(c => c.name), hasSp = !!(t.sp && t.corners.some(c => c.v != null));
  const layers = [].concat(hasSp ? [['spd', 'Speed'], ['gear', 'Gear']] : [], named.length ? [['name', 'Names']] : [], [['num', 'Numbers']]);
  TM.layer = layers[0][0];
  let h = (hasSp ? cornerStats(C, t) : '') + '<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:6px;gap:8px"><b>' + (t.corners.length ? t.corners.filter(c => !/[A-Z]$/.test(c.n)).length + ' corners' : 'Layout') + ' · ' + (t.len / 1000).toFixed(3) + ' km</b>' + (layers.length > 1 ? seg('tml', layers, TM.layer) : '') + '</div>' +
    (hasSp ? '<div id="tmmet" class="row" style="margin-bottom:6px"><span class="small muted">Corner colour:</span>' + seg('tmm', [['v', 'Slowest point'], ['a', 'Average']], TM.metric) + '</div>' : '') +
    '<div id="tmapc">' + chart('trackmap', { track: t, layer: TM.layer, metric: TM.metric }, 'Map of ' + C.circuitName) + (hasSp ? tmLegend(TM.layer) : '') + '</div>' +
    '<p class="explain">' + (t.corners.length ? 'Tap a corner for its name, distance from the start line, speed and gear. Red line: start and finish; arrow: race direction. ' + (hasSp ? 'The track is coloured by speed along the lap, and each corner badge by its speed. Speeds and gears are the median of several 2019–2026 race laps (' + esc(t.src) + ' layout), so they show typical race pace rather than a single flying lap. Slowest is the minimum speed in the corner, Average is the mean over about 90 m of track around it, and Gear is the gear at the slowest point.' : '') : 'Official corner numbers haven’t been published for this layout yet.') + ' Older races here may have used a different layout.</p>';
  if (hasSp) h += cornerSpeeds(t);
  if (named.length) {
    const runs = []; t.corners.forEach(c => { const l = runs[runs.length - 1]; if (c.name && l && l.name === c.name && l.last === t.corners.indexOf(c) - 1) { l.to = c.n; l.last++; } else if (c.name) runs.push({ name: c.name, aka: c.aka, from: c.n, to: c.n, d: c.d, last: t.corners.indexOf(c) }); });
    h += subh('Named corners', 'flag') + table([
      { k: 'from', label: 'Turn', n: 1, val: r => parseInt(r.from), fmt: r => r.from === r.to ? esc(r.from) : esc(r.from) + '–' + esc(r.to) },
      { k: 'name', label: 'Name', cls: 'wrapcell', fmt: r => '<b>' + esc(r.name) + '</b>' + (r.aka ? ' <span class="muted">(' + esc(r.aka) + ')</span>' : '') },
      { k: 'd', label: 'From the line', n: 1, fmt: r => r.d.toLocaleString() + ' m' }], runs, { sort: 'from', dir: 1 });
  }
  h += '<p class="small muted" style="margin-top:8px">Layout, corner numbers, speed and gear: F1 timing data via TracingInsights. Corner names: track-atlas, from OpenStreetMap contributors (ODbL) and Lovely Sim Racing (CC BY-NC-SA 4.0). Distances are measured from the start/finish line; the front row starts a few metres behind it.</p></div>';
  return sec('map', 'Track map', 'track', h);
}

route(/^\/track\/([a-z0-9_\-]+)$/, async ([id], q, tok) => {
  if (!CUR) await loadCurrent();
  const [, info, held, wins, fast, pq, TYD, PD] = await Promise.all([trackMaps(), J('circuits/' + id + '.json', { single: true }), races('circuits/' + id + '/races.json'), races('circuits/' + id + '/results/1.json'), races('circuits/' + id + '/fastest/1/results.json').catch(() => []), races('circuits/' + id + '/qualifying/1.json').catch(() => []), tyreData(), pitData()]);
  if (stale(tok)) return;
  const C = info.Circuits?.[0]; if (!C) return '<h1 class="page">Track not found</h1>';
  const H = held.sort(by(r => +r.season)), W = wins.map(r => ({ r, x: r.Results[0] })).filter(o => o.x).sort(by(o => +o.r.season));
  const F = fast.map(r => ({ r, x: r.Results[0], s: lapSecs(r.Results[0]?.FastestLap?.Time?.time) })).filter(o => o.s).sort(by(o => +o.r.season));
  const Pq = pq.map(r => { const x = r.QualifyingResults?.[0]; const s = x ? Math.min(...[x.Q1, x.Q2, x.Q3].map(lapSecs).filter(v => v)) : null; return { r, x, s: isFinite(s) ? s : null }; }).filter(o => o.s).sort(by(o => +o.r.season));
  const recR = F.slice().sort(by(o => o.s))[0], recP = Pq.slice().sort(by(o => o.s))[0];
  const byD = Object.values(groupBy(W, o => o.x.Driver.driverId)).map(a => ({ D: a[0].x.Driver, C: a[a.length - 1].x.Constructor, n: a.length, ys: a.map(o => o.r.season) })).sort(by(o => -o.n));
  const byT = Object.values(groupBy(W, o => o.x.Constructor.constructorId)).map(a => ({ C: a[0].x.Constructor, n: a.length })).sort(by(o => -o.n));
  const nextHere = SCHED.find(r => r.Circuit.circuitId === id && raceDate(r).getTime() > Date.now());
  const tmh = mapFor(C), ncorn = tmh ? tmh.corners.filter(c => !/[A-Z]$/.test(c.n)).length : 0;
  let h = xhero({ cls: 'trackh', eyebrow: icon('track', '', 13) + ' ' + esc(C.Location.locality) + ', ' + esc(C.Location.country), title: esc(C.circuitName),
    sub: H.length ? H.length + ' world championship race' + (H.length > 1 ? 's' : '') + ', ' + H[0].season + (H.length > 1 ? '–' + H[H.length - 1].season : '') : 'No world championship race yet',
    art: tmh ? '<div class="hart">' + trackArt(tmh, { speed: !!tmh.sp, col: '#fff', sw: 13, car: true, glow: true }) + '</div>' : '',
    stats: [[H.length, 'Races'], [tmh ? (tmh.len / 1000).toFixed(3) + '<small> km</small>' : '—', 'Lap length'], [ncorn || '—', 'Corners'], [tmh && tmh.corners[0] ? tmh.corners[0].d.toLocaleString() + '<small> m</small>' : '—', 'To Turn 1']] });
  if (nextHere) h += countdownBlock(nextHere);
  h += '<div class="grid g3">' +
    tile(abbr('Lap record', 'Race lap record'), recR ? fmtLap(recR.s) : '—', recR ? esc(dname(recR.x.Driver)) + ', ' + recR.r.season : 'no lap data (pre-2004)', F.length > 1 ? sparkSVG(F.map(o => -o.s)) : '') +
    tile(abbr('Pole time', 'Fastest pole'), recP ? fmtLap(recP.s) : '—', recP ? esc(dname(recP.x.Driver)) + ', ' + recP.r.season : 'no qualifying times', Pq.length > 1 ? sparkSVG(Pq.map(o => -o.s), 'var(--grey)') : '') +
    tile('Most wins', byD[0] ? byD[0].n : 0, byD[0] ? esc(dname(byD[0].D)) : '') + '</div>';
  h += '<div id="tlab" class="jumps"></div>';
  const secs = [];
  const ms = mapSection(C); if (ms) { h += ms; secs.push(['map', 'Track map']); }
  const ts = tyreSection(id, TYD);
  if (ts) { h += ts; secs.push(['tyres', 'Tyres']); }
  const ps = pitSection(id, PD); if (ps) { h += ps; secs.push(['pits', 'Pit stops']); }
  if (F.length || Pq.length) {
    h += sec('speed', 'Lap times by year', 'timer', '<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:6px"><b>Best lap each year</b>' + seg('tk', [['race', 'Fastest race lap'], ['pole', 'Pole lap']], F.length ? 'race' : 'pole') + '</div><div id="tkc"></div>' + collapsible('Lower is faster. Tap a dot for the race.', 'Circuits are re-profiled from time to time, and cars and rules change, so a jump up or down can be a new layout rather than slower cars. Race laps are recorded from 2004; qualifying times are patchy before 2003.') + '</div>');
    secs.push(['speed', 'Lap times']);
  }
  if (W.length) {
    const gridDist = Array.from({ length: 10 }, (_, i) => i + 1).map(g => ({ label: g === 10 ? '10+' : String(g), value: W.filter(o => g === 10 ? (+o.x.grid >= 10 || o.x.grid === '0') : +o.x.grid === g).length }));
    h += sec('winners', 'Winners', 'trophy', '<div class="grid g2"><div class="card"><div class="cardtitle">Most wins</div>' + chart('hbar', { items: byD.slice(0, 10).map(o => ({ label: dlast(o.D), value: o.n, color: tc(o.C), tip: dname(o.D) + ': ' + o.ys.join(', '), href: '#/driver/' + o.D.driverId })) }) + '</div><div class="card"><div class="cardtitle">Wins by team</div>' + chart('donut', { parts: byT.slice(0, 8).map(o => ({ label: o.C.name, value: o.n, color: tc(o.C), href: '#/team/' + o.C.constructorId })).concat(byT.length > 8 ? [{ label: 'Others', value: sum(byT.slice(8).map(o => o.n)), color: 'var(--grey)' }] : []), center: W.length, sub: 'races' }) + '</div></div>' +
      '<div class="card"><div class="cardtitle">Winners’ grid positions</div>' + chart('vbar', { items: gridDist.map(g => ({ ...g, color: g.label === '1' ? 'var(--red)' : 'var(--grey)', tip: g.value + ' wins from ' + (g.label === '1' ? 'pole' : 'grid ' + g.label) })), h: 190 }) + '<p class="explain">' + Math.round((gridDist[0].value / W.length) * 100) + '% of races here were won from ' + abbr('Pole', 'pole') + '.</p></div>');
    secs.push(['winners', 'Winners']);
    h += sec('history', 'Every winner', 'flag', '<div class="card">' + table([
      { k: 'y', label: 'Year', n: 1, val: o => +o.r.season, fmt: o => '<a href="' + raceHref(o.r) + '">' + o.r.season + '</a>' },
      { k: 'd', label: 'Winner', cls: 'nm', val: o => o.x.Driver.familyName, fmt: o => sw(tc(o.x.Constructor)) + dlink(o.x.Driver) },
      { k: 't', label: 'Team', cls: 'nm', val: o => o.x.Constructor.name, fmt: o => esc(o.x.Constructor.name) },
      { k: 'g', label: abbr('Grid'), n: 1, val: o => +o.x.grid || 99, fmt: o => o.x.grid === '0' ? 'Pit' : o.x.grid },
      { k: 'fl', label: abbr('Fastest lap'), n: 1, val: o => F.find(f => f.r.season === o.r.season)?.s, fmt: o => { const f = F.find(f => f.r.season === o.r.season); return f ? fmtLap(f.s) : ''; } }
    ], W, { sort: 'y', dir: -1 }) + '</div>');
    secs.push(['history', 'Every winner']);
  }
  TRACK = { F, Pq, secs, C };
  return h;
}, 'tracks');
ROUTES[ROUTES.length - 1].fn.after = main => {
  if (!TRACK) return; setChips(TRACK.secs);
  TEL.races('q').then(L => { const b = $('#tlab'), o = L.find(x => x.cir === TRACK.C.circuitId); if (!b) return; if (!o) { b.remove(); return; } b.innerHTML = '<a href="#/lab/3d/' + o.cir + '">' + icon('cube') + 'Circuit in 3D</a><a href="#/lab/3d/' + o.cir + '?ride=1">' + icon('play') + 'Ride a lap</a><a href="#/lab/ghost?a=' + o.y + '-' + o.r + '-AAA">' + icon('ghost') + 'Ghost laps</a>'; }).catch(() => { });
  if ($('#tmapc')) {
    const t = mapFor(TRACK.C), redraw = () => tmDraw(t, TRACK.C);
    onSeg(main, 'tml', v => { TM.layer = v; redraw(); });
    onSeg(main, 'tmm', v => { TM.metric = v; redraw(); });
    if ($('#tmmet')) $('#tmmet').style.display = TM.layer === 'spd' ? '' : 'none';
    drawCharts($('#tmapc'));
  }
  const draw = m => {
    const A = m === 'race' ? TRACK.F : TRACK.Pq, best = Math.min(...A.map(o => o.s));
    $('#tkc').innerHTML = A.length ? chart('line', { series: [{ name: m, color: 'var(--red)', bold: true, pts: A.map(o => [+o.r.season, o.s, o.r.season + ': ' + fmtLap(o.s) + ' by ' + dname(o.x.Driver) + (o.s === best ? ' (record)' : ''), raceHref(o.r)]) }], yFmt: v => fmtLap(v, 1), yW: 54, pad: .08, alt: 'Best lap by year' }) : '<div class="empty">No times recorded.</div>';
    drawCharts($('#tkc'));
  };
  if ($('#tkc')) { draw(TRACK.F.length ? 'race' : 'pole'); onSeg(main, 'tk', draw); }
  if ($('#plbox')) onSeg(main, 'pl', v => { $('#plbox').innerHTML = PITBARS(v); drawCharts($('#plbox')); });
};

/* ---------- RECORDS ---------- */
let REC = null;
route(/^\/records$/, async () => {
  if (!CUR) await loadCurrent();
  REC = null;
  return '<h1 class="page">Records</h1><p class="sub">Lap records at every circuit, plus the all-time greats.</p>' +
    '<div class="card" id="recload"><b>Gathering records…</b><div class="progress"><i id="recbar"></i></div><div class="small muted" id="recmsg">Starting</div></div><div id="recout"></div>';
}, 'records');
ROUTES[ROUTES.length - 1].fn.after = () => buildRecords(Router.token);
async function buildRecords(tok) {
  const msg = t => { const m = $('#recmsg'); if (m) m.textContent = t; };
  const bar = p => { const b = $('#recbar'); if (b) b.style.width = Math.round(p * 100) + '%'; };
  try {
    const fy = [], qy = []; for (let y = 2004; y <= CUR; y++) fy.push(y); for (let y = 1994; y <= CUR; y++) qy.push(y);
    const total = fy.length + qy.length + 2; let done = 0;
    const step = t => { done++; bar(done / (total + 20)); msg(t); };
    const fast = [], quali = [];
    for (const y of fy) { if (stale(tok)) return; fast.push(...await races(y + '/fastest/1/results.json', { single: true })); step('Fastest laps: ' + y); }
    for (const y of qy) { if (stale(tok)) return; try { quali.push(...await races(y + '/qualifying/1.json', { single: true })); } catch (e) { } step('Pole laps: ' + y); }
    msg('All-time wins and poles…');
    const wins = await races('results/1.json', { ttl: 12 * HOUR, onPage: (i, n) => { bar((done + i / n * 10) / (total + 20)); msg('All-time wins: page ' + i + ' of ' + n); } });
    if (stale(tok)) return;
    const poles = await races('grid/1/results.json', { ttl: 12 * HOUR, onPage: (i, n) => { bar((done + 10 + i / n * 10) / (total + 20)); msg('All-time poles: page ' + i + ' of ' + n); } });
    if (stale(tok)) return;
    bar(1); REC = { fast, quali, wins, poles }; renderRecords();
  } catch (e) { if (!stale(tok)) $('#recout').innerHTML = errBox(e); }
}
function renderRecords() {
  const { fast, quali, wins, poles } = REC;
  const circ = {};
  fast.forEach(r => { const x = r.Results?.[0], s = lapSecs(x?.FastestLap?.Time?.time); if (!s) return; const c = circ[r.Circuit.circuitId] || (circ[r.Circuit.circuitId] = { C: r.Circuit, last: 0 }); c.last = Math.max(c.last, +r.season); if (!c.race || s < c.race.s) c.race = { s, D: x.Driver, Cn: x.Constructor, y: r.season, r }; });
  quali.forEach(r => { const x = r.QualifyingResults?.[0]; if (!x) return; const s = Math.min(...[x.Q1, x.Q2, x.Q3].map(lapSecs).filter(v => v)); if (!isFinite(s)) return; const c = circ[r.Circuit.circuitId] || (circ[r.Circuit.circuitId] = { C: r.Circuit, last: 0 }); c.last = Math.max(c.last, +r.season); if (!c.pole || s < c.pole.s) c.pole = { s, D: x.Driver, Cn: x.Constructor, y: r.season, r }; });
  const C = Object.values(circ);
  const holders = {}; C.forEach(c => ['race', 'pole'].forEach(k => { if (!c[k]) return; const id = c[k].D.driverId; const h = holders[id] || (holders[id] = { D: c[k].D, race: 0, pole: 0 }); h[k]++; }));
  const H = Object.values(holders).sort(by(h => -(h.race + h.pole))).slice(0, 12);
  const flc = Object.values(groupBy(fast.filter(r => r.Results?.[0]), r => r.Results[0].Driver.driverId)).map(a => ({ D: a[0].Results[0].Driver, C: a[a.length - 1].Results[0].Constructor, n: a.length })).sort(by(o => -o.n));
  const leader = (arr) => Object.values(groupBy(arr.filter(r => r.Results?.[0]), r => r.Results[0].Driver.driverId)).map(a => ({ D: a[0].Results[0].Driver, C: a[a.length - 1].Results[0].Constructor, n: a.length, first: a[0].season, last: a[a.length - 1].season })).sort(by(o => -o.n));
  const WL = leader(wins), PL = leader(poles);
  const TW = Object.values(groupBy(wins.filter(r => r.Results?.[0]), r => r.Results[0].Constructor.constructorId)).map(a => ({ C: a[0].Results[0].Constructor, n: a.length })).sort(by(o => -o.n));
  let h = '';
  h += sec('laprec', 'Lap records by circuit', 'timer', '<div class="card">' + collapsible('The fastest race lap and fastest pole lap at each circuit.', 'Race laps are recorded from 2004 and qualifying times from the mid-1990s, so older records aren’t included. Circuits are re-profiled over the years, so a record may have been set on a different layout. Tap a time for that race.') +
    '<label class="small"><input type="checkbox" id="reccur" checked> Only circuits raced on since ' + (CUR - 3) + '</label><div id="rectab" style="margin-top:8px"></div></div>' +
    '<div class="card"><div class="cardtitle">Most lap records</div>' + chart('hbar', { items: H.map(h => ({ label: dlast(h.D), value: h.race + h.pole, color: 'var(--red)', tip: dname(h.D) + ': ' + h.race + ' race lap, ' + h.pole + ' pole lap records', href: '#/driver/' + h.D.driverId })) }) + '<p class="explain">Race lap records plus pole lap records, across every circuit.</p></div>');
  h += sec('greats', 'All-time records', 'trophy', '<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:6px"><b>Most…</b>' + seg('gr', [['w', 'Wins'], ['p', 'Poles'], ['f', 'Fastest laps'], ['t', 'Team wins']], 'w') + '</div><div id="grc"></div><div id="grt"></div></div>');
  $('#recload').remove(); $('#recout').innerHTML = h;
  setChips([['laprec', 'Lap records'], ['greats', 'All-time records']]);
  const drawTab = () => {
    const only = $('#reccur').checked; const rows = C.filter(c => !only || c.last >= CUR - 3).sort(by(c => c.C.circuitName));
    $('#rectab').innerHTML = table([
      { k: 'nm', label: 'Circuit', cls: 'nm', val: c => c.C.circuitName, fmt: c => '<a href="#/track/' + c.C.circuitId + '">' + esc(mobile() ? c.C.Location.locality : c.C.circuitName) + '</a>' },
      { k: 'rs', label: abbr('Lap record', 'Race lap'), n: 1, val: c => c.race?.s, fmt: c => c.race ? '<a href="' + raceHref(c.race.r) + '">' + fmtLap(c.race.s) + '</a>' : '—' },
      { k: 'rd', label: 'Set by', cls: 'nm', val: c => c.race?.D.familyName, fmt: c => c.race ? sw(tc(c.race.Cn)) + esc(dlast(c.race.D)) + ' <span class="muted">' + c.race.y + '</span>' : '' },
      { k: 'ps', label: abbr('Pole time', 'Pole lap'), n: 1, val: c => c.pole?.s, fmt: c => c.pole ? '<a href="' + raceHref(c.pole.r) + '">' + fmtLap(c.pole.s) + '</a>' : '—' },
      { k: 'pd', label: 'Set by', cls: 'nm', val: c => c.pole?.D.familyName, fmt: c => c.pole ? sw(tc(c.pole.Cn)) + esc(dlast(c.pole.D)) + ' <span class="muted">' + c.pole.y + '</span>' : '' }
    ], rows, { sort: 'nm', dir: 1, sticky: !mobile() });
  };
  drawTab(); $('#reccur').onchange = drawTab;
  const drawG = m => {
    const L = m === 'w' ? WL : m === 'p' ? PL : m === 'f' ? flc : TW;
    const items = L.slice(0, 15).map(o => m === 't' ? { label: o.C.name, value: o.n, color: tc(o.C), href: '#/team/' + o.C.constructorId, tip: o.C.name + ': ' + o.n + ' wins' } : { label: dlast(o.D), value: o.n, color: tc(o.C), href: '#/driver/' + o.D.driverId, tip: dname(o.D) + ': ' + o.n + (o.first ? ' (' + o.first + '–' + o.last + ')' : '') });
    $('#grc').innerHTML = chart('hbar', { items }) + (m === 'f' ? '<p class="explain">Fastest laps are counted from 2004, when the data begins.</p>' : m === 'p' ? '<p class="explain">Counted as starting from the front of the grid, which is almost always pole.</p>' : '');
    $('#grt').innerHTML = table(m === 't' ? [{ k: 'i', label: '#', n: 1, val: o => L.indexOf(o) + 1, fmt: o => L.indexOf(o) + 1 }, { k: 'nm', label: 'Team', cls: 'nm', val: o => o.C.name, fmt: o => sw(tc(o.C)) + clink(o.C) }, { k: 'n', label: 'Wins', n: 1 }] :
      [{ k: 'i', label: '#', n: 1, val: o => L.indexOf(o) + 1, fmt: o => L.indexOf(o) + 1 }, { k: 'nm', label: 'Driver', cls: 'nm', val: o => o.D.familyName, fmt: o => sw(tc(o.C)) + dlink(o.D) }, { k: 'n', label: m === 'w' ? 'Wins' : m === 'p' ? 'Poles' : 'Fastest laps', n: 1 }].concat(m === 'f' ? [] : [{ k: 'first', label: 'Span', fmt: o => o.first + '–' + o.last }]), L.slice(0, 50), { sort: 'n', dir: -1 });
    drawCharts($('#grc'));
  };
  drawG('w'); onSeg($('#recout'), 'gr', drawG);
  drawCharts($('#recout'));
}

/* ---------- GLOSSARY ---------- */
route(/^\/glossary$/, async (p, q) => {
  const s = q.get('q') || '';
  const keys = Object.keys(GLOSS).sort((a, b) => a.localeCompare(b));
  return '<h1 class="page">Glossary</h1><p class="sub">Every abbreviation and term used on the site. Tap any dotted-underlined word to see its meaning.</p><div class="card"><input type="search" id="gq" placeholder="Search terms" value="' + esc(s) + '"><dl id="gl" style="margin:12px 0 0">' + keys.map(k => '<div class="gterm" data-k="' + esc(fold(k + ' ' + GLOSS[k])) + '" style="padding:9px 0;border-bottom:1px solid var(--line)"><dt style="font-weight:800">' + esc(k) + '</dt><dd style="margin:2px 0 0" class="muted">' + esc(GLOSS[k]) + '</dd></div>').join('') + '</dl></div>';
}, 'more');
ROUTES[ROUTES.length - 1].fn.after = () => { const f = () => { const s = fold($('#gq').value.trim()); $$('.gterm').forEach(g => g.style.display = !s || g.dataset.k.includes(s) ? '' : 'none'); }; $('#gq').addEventListener('input', f); f(); };

/* ---------- GUIDE ---------- */
route(/^\/guide$/, async () => {
  const q = (t, b) => '<div class="card"><div class="cardtitle">' + t + '</div><div class="small">' + b + '</div></div>';
  return '<h1 class="page">How it works</h1><p class="sub">Data sources, coverage and navigation.</p>' +
    sec('data', 'Data sources', 'info', q('History stored with the site', '<p>Every season, result, qualifying session, standings table, lap chart and pit stop back to 1950 is stored with Pit Wall itself, taken from the <b>TracingInsights RaceData</b> copy of the Ergast database. A job checks for new results twice a day, so a race appears within about half a day.</p>') +
      q('Live sources', '<p><b>Jolpica F1</b> (the successor to Ergast) fills the gap between a race finishing and the next update, and supplies upcoming session times. <b>OpenF1</b> adds tyre strategy and track evolution from 2023 on. <b>Pirelli</b> publishes the asphalt ratings in the tyre guide. Your browser asks these services directly.</p>') +
      q('How far back each kind of data goes', '<div class="tscroll"><table class="t"><tbody><tr><td>Results, standings, grid</td><td class="n">1950 on</td></tr><tr><td>Constructors’ championship</td><td class="n">1958 on</td></tr><tr><td>Qualifying times</td><td class="n">patchy before 2003</td></tr><tr><td>Lap-by-lap positions and times</td><td class="n">1982 on</td></tr><tr><td>Fastest lap of each race</td><td class="n">2004 on</td></tr><tr><td>Pit stops</td><td class="n">2011 on</td></tr><tr><td>Sprints</td><td class="n">2021 on</td></tr><tr><td>Tyre stints on race pages</td><td class="n">2023 on</td></tr><tr><td>Win probability</td><td class="n">1982 on</td></tr><tr><td>Title odds by round</td><td class="n">1991 on</td></tr><tr><td>Replays, ghost laps, 3D circuits</td><td class="n">2018 on</td></tr><tr><td>Overtakes in replays</td><td class="n">2026 on</td></tr></tbody></table></div>')) +
    sec('speed', 'Speed and storage', 'bolt', q('First visit', '<p>The first page you open downloads the whole history once (about half a megabyte) and keeps it on your device, so every page after that opens straight away and works without the live services. It updates itself when new results are published.</p><p>You can clear the saved data in <a href="#/settings">Settings</a>.</p>')) +
    sec('caveats', 'Notes on the numbers', 'chart', q('Points across eras', '<p>The points system has changed many times (a win was worth 8, 9, 10 and now 25 points), so compare championship positions, wins and podiums across eras rather than points.</p>') +
      q('Lap records', '<p>A circuit’s lap record here is the fastest race lap in the data, from 2004 on. Tracks get re-profiled, so a record can belong to an older layout. Pole records use the fastest qualifying lap of whoever took pole.</p>') +
      q('Driver and team analysis', '<p>Averages use championship races only; sprints are left out. Qualifying position comes from qualifying results from 1994 on and from the starting grid before that. Average finish counts classified finishes only; average result also counts retirements, ranked behind the finishers by laps completed. Reasons for a DNF or DNS are the official retirement notes, grouped into broad types; some recent races only say “Retired”.</p>') +
      q('Models and simulators', '<p>Win probability, title odds, ratings and the simulators are estimates. Each page shows how the model did when it was tested on races or seasons it hadn’t seen. They don’t know about weather forecasts, upgrades or team orders.</p>') +
      q('Car data', '<p>Replays, ghost laps, 3D circuits and driving styles use the timing feed’s car data, shrunk to fit a phone. Cars report their position and speed about four times a second, so small details between those points are smoothed.</p>') +
      q('Poles', '<p>Career pole counts use starting first on the grid, which matches pole in almost every case. Grid penalties can occasionally move the pole sitter back.</p>')) +
    sec('use', 'Navigation', 'grid', q('Tips', '<ul><li>Tap any chart point or bar for details; many open the race, driver or team.</li><li>Tap a table heading to sort (biggest first, tap again to flip).</li><li>Dotted-underlined words explain themselves when tapped.</li><li>Use the chips under the menu to jump around long pages.</li><li>Settings has dark mode, larger text and vibration.</li></ul>')) +
    '<div class="card small muted">Pit Wall is an unofficial fan project. It stores only your settings and cached race data, on your device. Nothing personal is collected.</div>';
}, 'more');

/* ---------- SETTINGS ---------- */
route(/^\/settings$/, async () => {
  let n = 0; try { const db = await Cache.open(); if (db) n = await new Promise(r => { const q = db.transaction('c').objectStore('c').count(); q.onsuccess = () => r(q.result); q.onerror = () => r(0); }); } catch (e) { }
  return '<h1 class="page">Settings</h1><p class="sub">Saved on this device only.</p><div class="card">' +
    '<div class="settings-row"><div><b>Appearance</b><div class="small muted">System follows your device</div></div>' + seg('th', [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']], Settings.theme) + '</div>' +
    '<div class="settings-row"><div><b>Text size</b></div>' + seg('sz', [['normal', 'Normal'], ['large', 'Large']], Settings.size) + '</div>' +
    '<div class="settings-row"><div><b>Vibration</b><div class="small muted">A light tick when you tap</div></div>' + seg('vb', [['on', 'On'], ['off', 'Off']], Settings.vib ? 'on' : 'off') + '</div>' +
    '<div class="settings-row dlrow"><div><b>Download all data</b><div class="small muted">Stores every race’s lap chart and pit stops (about 24 MB) on this device, a few seconds apart, so race pages open straight away. Press it once. It keeps going while Pit Wall is open and carries on at your next visit.</div><div id="dlbar" class="progress" style="margin-top:8px"><i></i></div><div class="small muted" id="dlmsg" style="margin-top:4px"></div></div><button class="btn" id="dlgo">Download</button></div>' +
    '<div class="settings-row"><div><b>Saved race data</b><div class="small muted" id="cachen">' + n + ' items stored</div></div><button class="btn" id="clr">Clear</button></div></div>' +
    '<p class="small muted">Version ' + BUILD + '</p>';
}, 'set');
ROUTES[ROUTES.length - 1].fn.after = main => {
  onSeg(main, 'th', v => Settings.save('theme', v)); onSeg(main, 'sz', v => { Settings.save('size', v); drawCharts(); });
  onSeg(main, 'vb', v => { Settings.save('vib', v === 'on'); tick(); });
  const dl = () => {
    const btn = $('#dlgo'); if (!btn) { DL.onchange = null; return; }
    const pct = DL.total ? Math.round(DL.have / DL.total * 100) : (DL.st === 'done' ? 100 : 0);
    $('#dlbar i').style.width = pct + '%';
    $('#dlmsg').textContent = DL.msg || (DL.st === 'off' ? '' : DL.st === 'done' ? 'All ' + DL.total + ' races are stored on this device.' : DL.have + ' of ' + (DL.total || '…') + ' races stored' + (DL.st === 'paused' ? ' (paused)' : ''));
    btn.textContent = DL.st === 'on' ? 'Pause' : DL.st === 'paused' ? 'Continue' : DL.st === 'done' ? 'Check again' : 'Download';
    btn.disabled = false;
  };
  DL.onchange = dl; DL.plan().then(dl).catch(dl); dl();
  $('#dlgo').onclick = () => { tick(); if (DL.st === 'on') DL.pause(''); else DL.start(); };
  $('#clr').onclick = async () => { DL.pause(''); DL.save('off'); await Cache.clear(); LOCAL.laps.clear(); LOCAL.core = null; LOCAL.loading = null; DL.have = 0; $('#cachen').textContent = 'Cleared'; dl(); };
};

/* ---------- LIGHTS OUT (hidden) ---------- */
route(/^\/lights$/, async () => {
  const best = store.get('bestReact', null);
  return '<div class="lightsgame"><h1 class="page">Lights out</h1><p class="sub">You found the start line. Wait for the five red lights to go out, then tap as fast as you can.</p><div class="lights"><i></i><i></i><i></i><i></i><i></i></div><button class="pad" id="pad">Tap to get ready</button><div class="res" id="res">&nbsp;</div><div class="small muted" id="best">' + (best ? 'Your best: ' + best + ' ms' : 'No best time yet') + '</div><p class="small muted" style="margin-top:18px">Top drivers react in about 200 ms.</p></div>';
}, 'home');
ROUTES[ROUTES.length - 1].fn.after = () => {
  const L = $$('.lightsgame .lights i'), pad = $('#pad'), res = $('#res'); let state = 'idle', timers = [], t0 = 0;
  const clear = () => { timers.forEach(clearTimeout); timers = []; };
  pad.onclick = () => {
    if (state === 'idle') {
      state = 'arming'; pad.textContent = 'Wait for it…'; res.innerHTML = '&nbsp;'; L.forEach(l => l.classList.remove('on'));
      L.forEach((l, i) => timers.push(setTimeout(() => l.classList.add('on'), 700 + i * 900)));
      timers.push(setTimeout(() => { L.forEach(l => l.classList.remove('on')); t0 = performance.now(); state = 'go'; pad.textContent = 'GO!'; }, 700 + 4 * 900 + 400 + Math.random() * 2600));
    } else if (state === 'arming') { clear(); L.forEach(l => l.classList.remove('on')); res.textContent = 'Jump start!'; pad.textContent = 'Tap to try again'; state = 'idle'; if (navigator.vibrate && Settings.vib) navigator.vibrate([40, 40, 40]); }
    else if (state === 'go') {
      const ms = Math.round(performance.now() - t0); res.textContent = ms + ' ms'; state = 'idle'; pad.textContent = 'Tap to go again';
      const b = store.get('bestReact', null); if (!b || ms < b) { store.set('bestReact', ms); $('#best').textContent = 'New best: ' + ms + ' ms'; }
    }
  };
};
