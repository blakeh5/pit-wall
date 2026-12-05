/* ===== Drivers, Driver, Teams, Team ===== */
const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const isFin = x => /^\d+$/.test(x.positionText);
function seasonDone(y) { return y < CUR || (y === CUR && SCHED && !SCHED.some(r => raceDate(r).getTime() > Date.now())); }
function searchBox(id, ph) { return '<div class="card"><input type="search" id="' + id + '" placeholder="' + esc(ph) + '" autocomplete="off"><div id="' + id + 'r" style="margin-top:10px"></div></div>'; }

/* ---------- DRIVERS ---------- */
route(/^\/drivers$/, async (p, q, tok) => {
  if (!CUR) await loadCurrent();
  let st = await J(CUR + '/driverstandings.json', { single: true });
  let y = CUR, list = st.StandingsLists?.[0]?.DriverStandings || [];
  if (!list.length) { y = CUR - 1; st = await J(y + '/driverstandings.json', { single: true }); list = st.StandingsLists?.[0]?.DriverStandings || []; }
  let h = '<h1 class="page">Drivers</h1><p class="sub">The ' + y + ' grid, plus every driver since 1950.</p>';
  h += sec('find', 'Find any driver', 'search', searchBox('dsearch', 'Search by name, e.g. Senna, Brabham, Piastri'));
  h += sec('grid', y + ' grid', 'helmet', '<div class="cards-list">' + list.map(s => '<a class="pcard" href="#/driver/' + s.Driver.driverId + '" style="--tc:' + tc(s.Constructors?.[0]) + '"><div class="big">' + esc(s.Driver.permanentNumber || s.position) + '</div><div class="mid"><b>' + esc(dname(s.Driver)) + '</b><span>' + esc(s.Constructors?.[0]?.name || '') + ' · ' + esc(s.Driver.nationality) + '</span></div><div class="pts">' + fmtPts(s.points) + '<small>' + ordinal(s.position) + '</small></div></a>').join('') + '</div>');
  return h;
}, 'drivers');
ROUTES[ROUTES.length - 1].fn.after = () => wireSearch('dsearch', () => J('drivers.json', { ttl: 7 * DAYMS }).then(t => t.Drivers || []),
  (d, s) => fold(dname(d)).includes(s) || fold(d.code).includes(s),
  d => '<a class="pcard" href="#/driver/' + d.driverId + '"><div class="big">' + esc(d.permanentNumber || '') + '</div><div class="mid"><b>' + esc(dname(d)) + '</b><span>' + esc(d.nationality) + (d.dateOfBirth ? ' · born ' + d.dateOfBirth.slice(0, 4) : '') + '</span></div></a>');
function wireSearch(id, loader, match, render) {
  const inp = $('#' + id), out = $('#' + id + 'r'); if (!inp) return;
  let all = null, busy = false;
  const run = async () => {
    const s = fold(inp.value.trim()); if (s.length < 2) { out.innerHTML = ''; return; }
    if (!all) { if (busy) return; busy = true; out.innerHTML = loading('Loading the full list (first time only)…'); try { all = await loader(); } catch (e) { out.innerHTML = errBox(e); busy = false; return; } busy = false; }
    const hits = all.filter(x => match(x, s)).slice(0, 40);
    out.innerHTML = hits.length ? '<div class="cards-list">' + hits.map(render).join('') + '</div>' : '<p class="muted small">No matches.</p>';
  };
  let t; inp.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 220); });
}

/* ---------- DRIVER ---------- */
let DRV = null;
route(/^\/driver\/([a-z0-9_\-]+)$/, async ([id], q, tok) => {
  if (!CUR) await loadCurrent();
  const [info, st, res] = await Promise.all([J('drivers/' + id + '.json', { single: true }), J('drivers/' + id + '/driverstandings.json'), races('drivers/' + id + '/results.json')]);
  if (stale(tok)) return;
  const D = info.Drivers?.[0]; if (!D) return '<h1 class="page">Driver not found</h1>';
  const R = res.map(r => ({ r, x: r.Results[0] })).filter(o => o.x).sort(by(o => +o.r.season * 100 + +o.r.round));
  const S = (st.StandingsLists || []).map(l => ({ y: +l.season, s: l.DriverStandings[0] })).filter(o => o.s).sort(by(o => o.y));
  const wins = R.filter(o => o.x.position === '1'), pods = R.filter(o => isFin(o.x) && +o.x.position <= 3), poles = R.filter(o => o.x.grid === '1');
  const fls = R.filter(o => o.x.FastestLap?.rank === '1'), titles = S.filter(o => o.s.position === '1' && seasonDone(o.y));
  const pts = sum(R.map(o => num(o.x.points))), dnf = R.filter(o => !isFin(o.x));
  const teams = []; R.forEach(o => { const c = o.x.Constructor, t = teams[teams.length - 1]; if (t && t.C.constructorId === c.constructorId) { t.to = +o.r.season; t.n++; } else teams.push({ C: c, from: +o.r.season, to: +o.r.season, n: 1 }); });
  const lastC = R.length ? R[R.length - 1].x.Constructor : null;
  let h = '<h1 class="page">' + esc(dname(D)) + '</h1><p class="sub">' + [D.nationality, D.dateOfBirth ? 'born ' + fmtDate(new Date(D.dateOfBirth + 'T12:00:00'), false) + (seasonDone(S[S.length - 1]?.y || 0) ? '' : ' (age ' + age(D.dateOfBirth) + ')') : '', D.permanentNumber ? 'car #' + D.permanentNumber : '', D.code].filter(Boolean).map(esc).join(' · ') + '</p>';
  if (!R.length) return h + '<div class="card empty">No race results recorded for this driver yet.</div>';
  const first = R[0], lastR = R[R.length - 1];
  h += '<div class="card teamstripe" style="--tc:' + tc(lastC) + '"><div class="kv"><dt>Seasons</dt><dd>' + (S.length || uniq(R.map(o => o.r.season)).length) + ' (' + first.r.season + (lastR.r.season !== first.r.season ? '–' + lastR.r.season : '') + ')</dd><dt>Debut</dt><dd><a href="' + raceHref(first.r) + '">' + esc(first.r.raceName) + ' ' + first.r.season + '</a></dd><dt>Latest</dt><dd><a href="' + raceHref(lastR.r) + '">' + esc(lastR.r.raceName) + ' ' + lastR.r.season + '</a></dd><dt>Teams</dt><dd>' + uniq(teams.map(t => t.C.constructorId)).map(cid => { const C = teams.find(t => t.C.constructorId === cid).C; return '<a class="pill" href="#/team/' + cid + '">' + esc(C.name) + '</a>'; }).join(' ') + '</dd></div></div>';
  const winPct = R.length ? Math.round(wins.length / R.length * 100) : 0;
  h += '<div class="grid g4">' + tile(abbr('WDC', 'Titles'), titles.length, titles.map(t => t.y).join(', ') || 'none yet') + tile('Wins', wins.length, winPct + '% of ' + R.length + ' races', sparkSVG(seasonSeries(R, o => o.x.position === '1'))) +
    tile(abbr('Podium', 'Podiums'), pods.length, Math.round(pods.length / R.length * 100) + '% of races', sparkSVG(seasonSeries(R, o => isFin(o.x) && +o.x.position <= 3))) + tile(abbr('Pole', 'Poles'), poles.length, 'started from the front') +
    tile(abbr('Fastest lap', 'Fastest laps'), fls.length, 'recorded from 2004') + tile('Points', fmtPts(pts), 'points systems vary by era', sparkSVG(S.map(o => num(o.s.points)))) + tile('Best finish', R.some(o => isFin(o.x)) ? ordinal(Math.min(...R.filter(o => isFin(o.x)).map(o => +o.x.position))) : '\u2014', wins.length ? wins.length + ' times' : '') + tile(abbr('DNF', 'Retirements'), dnf.length, Math.round(dnf.length / R.length * 100) + '% of races') + '</div>';
  const secs = [['career', 'Career'], ['mix', 'Results'], ['teams', 'Teams'], ['circuits', 'Best tracks'], ['mate', 'Teammates'], ['seasons', 'Seasons']];
  h += jumpTiles(secs.map(([a, b], i) => [a, b, ['line', 'chart', 'car', 'track', 'swap', 'cal'][i]]));
  h += sec('career', 'Career at a glance', 'line', '<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:6px"><b>Season by season</b>' + seg('dv', [['pos', 'Championship'], ['pts', 'Points'], ['wins', 'Wins']], 'pos') + '</div><div id="dvc"></div></div>');
  const mix = [['Wins', wins.length, '#C9A227'], ['Other podiums', pods.length - wins.length, '#9AA3AD'], ['Points finishes', R.filter(o => isFin(o.x) && +o.x.position > 3 && num(o.x.points) > 0).length, 'var(--good)'], ['Other finishes', R.filter(o => isFin(o.x) && +o.x.position > 3 && !num(o.x.points)).length, '#6E8CA8'], ['Did not finish', dnf.length, 'var(--grey)']];
  const posDist = Array.from({ length: 20 }, (_, i) => ({ label: String(i + 1), value: R.filter(o => isFin(o.x) && +o.x.position === i + 1).length, color: i < 3 ? posColour(i + 1) : 'var(--red)', tip: ordinal(i + 1) + ': ' + R.filter(o => isFin(o.x) && +o.x.position === i + 1).length + ' times' }));
  h += sec('mix', 'How the races went', 'chart', '<div class="grid g2"><div class="card"><div class="cardtitle">Result mix</div>' + chart('donut', { parts: mix.map(([l, v, c]) => ({ label: l, value: v, color: c })), center: R.length, sub: 'races' }) + '</div><div class="card"><div class="cardtitle">Finishing positions</div>' + chart('vbar', { items: posDist, h: 200 }) + '</div></div>');
  const yMin = Math.min(...teams.map(t => t.from)), yMax = Math.max(...teams.map(t => t.to)) + 1;
  const trows = uniq(teams.map(t => t.C.constructorId)).map(cid => { const ts = teams.filter(t => t.C.constructorId === cid); return { label: ts[0].C.name.length > 12 && mobile() ? ts[0].C.name.slice(0, 11) + '…' : ts[0].C.name, color: tc(ts[0].C), segs: ts.map(t => ({ from: t.from, to: t.to + 1, color: tc(t.C), tip: t.C.name + ': ' + t.from + (t.to > t.from ? '–' + t.to : '') + ', ' + t.n + ' races' })) }; });
  h += sec('teams', 'Teams driven for', 'car', '<div class="card">' + chart('stints', { rows: trows, min: yMin, max: yMax, labelW: mobile() ? 90 : 130 }) + '</div>');
  const byCirc = Object.values(groupBy(R, o => o.r.Circuit.circuitId)).map(a => ({ C: a[0].r.Circuit, n: a.length, w: a.filter(o => o.x.position === '1').length, p: a.filter(o => isFin(o.x) && +o.x.position <= 3).length, avg: (() => { const f = a.filter(o => isFin(o.x)); return f.length ? sum(f.map(o => +o.x.position)) / f.length : null; })() }));
  const best = byCirc.filter(c => c.w || c.p).sort(by(c => -(c.w * 10 + c.p))).slice(0, 12);
  h += sec('circuits', 'Happiest hunting grounds', 'track', '<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:6px"><b>Wins and podiums by circuit</b>' + seg('dc', [['w', 'Wins'], ['p', 'Podiums']], wins.length ? 'w' : 'p') + '</div><div id="dcc"></div>' + table([
    { k: 'nm', label: 'Circuit', cls: 'nm', val: c => c.C.circuitName, fmt: c => '<a href="#/track/' + c.C.circuitId + '">' + esc(c.C.circuitName) + '</a>' },
    { k: 'n', label: 'Races', n: 1 }, { k: 'w', label: 'Wins', n: 1 }, { k: 'p', label: abbr('Podium', 'Pod'), n: 1 }, { k: 'avg', label: 'Avg finish', n: 1, fmt: c => c.avg ? c.avg.toFixed(1) : '—' }], byCirc, { sort: 'w', dir: -1 }) + '</div>');
  const seasons = uniq(R.map(o => +o.r.season)).sort((a, b) => b - a);
  h += sec('mate', 'Teammate battles', 'swap', '<div class="card"><p class="small muted">Pick a season to compare against the teammate. Driver in red, teammate in grey.</p><div class="row"><select id="msel">' + seasons.map(v => '<option>' + v + '</option>').join('') + '</select></div><div id="mbox" style="margin-top:10px"></div></div>');
  const seasonRows = seasons.map(y => { const rr = R.filter(o => +o.r.season === y), s = S.find(o => o.y === y)?.s; return { y, team: uniq(rr.map(o => o.x.Constructor.name)).join(' / '), C: rr[rr.length - 1].x.Constructor, pos: s ? +s.position : null, pts: s ? num(s.points) : sum(rr.map(o => num(o.x.points))), w: rr.filter(o => o.x.position === '1').length, pod: rr.filter(o => isFin(o.x) && +o.x.position <= 3).length, n: rr.length }; });
  h += sec('seasons', 'Season by season', 'cal', '<div class="card">' + table([
    { k: 'y', label: 'Year', n: 1, fmt: r => '<a href="#/season/' + r.y + '">' + r.y + '</a>' },
    { k: 'team', label: 'Team', cls: 'nm hide-m', fmt: r => sw(tc(r.C)) + esc(r.team) },
    { k: 'pos', label: abbr('Pos'), n: 1, fmt: r => r.pos ? ordinal(r.pos) : '—' }, { k: 'pts', label: abbr('Pts'), n: 1, fmt: r => fmtPts(r.pts) },
    { k: 'w', label: 'Wins', n: 1 }, { k: 'pod', label: abbr('Podium', 'Pod'), n: 1 }, { k: 'n', label: 'Races', n: 1 }], seasonRows, { sort: 'y', dir: -1 }) + '</div>');
  DRV = { D, R, S, seasonRows, best, tok };
  return h;
}, 'drivers');
function seasonSeries(R, f) { const g = groupBy(R, o => o.r.season); return Object.keys(g).sort().map(y => g[y].filter(f).length); }
ROUTES[ROUTES.length - 1].fn.after = main => {
  if (!DRV) return;
  setChips([['career', 'Career'], ['mix', 'Results'], ['teams', 'Teams'], ['circuits', 'Best tracks'], ['mate', 'Teammates'], ['seasons', 'Seasons']]);
  const drawCareer = m => {
    const rows = DRV.seasonRows.slice().sort(by(r => r.y));
    let c;
    if (m === 'pos') c = chart('line', { series: [{ name: 'Position', color: 'var(--red)', bold: true, pts: rows.filter(r => r.pos).map(r => [r.y, r.pos, r.y + ': ' + ordinal(r.pos) + ' with ' + fmtPts(r.pts) + ' pts (' + r.team + ')', '#/season/' + r.y]) }], invert: true, yMin: 1, yMax: Math.max(5, ...rows.map(r => r.pos || 0)), xTicks: rows.map(r => [r.y, "'" + String(r.y).slice(2)]), alt: 'Championship position by season' });
    else c = chart('vbar', { items: rows.map(r => ({ label: "'" + String(r.y).slice(2), value: m === 'pts' ? r.pts : r.w, color: tc(r.C), tip: r.y + ' (' + r.team + '): ' + (m === 'pts' ? fmtPts(r.pts) + ' pts' : r.w + ' wins'), href: '#/season/' + r.y })) });
    $('#dvc').innerHTML = c; drawCharts($('#dvc'));
  };
  const drawCirc = m => { $('#dcc').innerHTML = chart('hbar', { items: DRV.best.slice().sort(by(c => -(m === 'w' ? c.w * 100 + c.p : c.p))).filter(c => c[m]).map(c => ({ label: c.C.Location.locality, value: c[m], color: 'var(--red)', tip: c.C.circuitName + ': ' + c.w + ' wins, ' + c.p + ' podiums from ' + c.n + ' races', href: '#/track/' + c.C.circuitId })) }); drawCharts($('#dcc')); };
  drawCareer('pos'); onSeg(main, 'dv', drawCareer);
  drawCirc(DRV.best.some(c => c.w) ? 'w' : 'p'); onSeg(main, 'dc', drawCirc);
  const ms = $('#msel'); ms.onchange = () => mateBattle(+ms.value); mateBattle(+ms.value);
};
async function mateBattle(y) {
  const box = $('#mbox'), tok = Router.token, me = DRV.D.driverId;
  const mine = DRV.R.filter(o => +o.r.season === y); if (!mine.length) return;
  const cid = Object.entries(groupBy(mine, o => o.x.Constructor.constructorId)).sort((a, b) => b[1].length - a[1].length)[0][0];
  box.innerHTML = loading('Loading ' + y + ' team results…');
  try {
    const tr = await races(y + '/constructors/' + cid + '/results.json'); if (stale(tok)) return;
    const mates = {}; tr.forEach(r => r.Results.forEach(x => { if (x.Driver.driverId !== me) { (mates[x.Driver.driverId] = mates[x.Driver.driverId] || { D: x.Driver, n: 0 }).n++; } }));
    const mate = Object.values(mates).sort(by(m => -m.n))[0];
    if (!mate) { box.innerHTML = '<p class="muted small">No teammate found for ' + y + '.</p>'; return; }
    const pairs = tr.map(r => ({ r, a: r.Results.find(x => x.Driver.driverId === me), b: r.Results.find(x => x.Driver.driverId === mate.D.driverId) })).filter(p => p.a && p.b);
    const gA = pairs.filter(p => +p.a.grid && +p.b.grid && +p.a.grid < +p.b.grid).length, gB = pairs.filter(p => +p.a.grid && +p.b.grid && +p.b.grid < +p.a.grid).length;
    const both = pairs.filter(p => isFin(p.a) && isFin(p.b)), fA = both.filter(p => +p.a.position < +p.b.position).length, fB = both.length - fA;
    const pA = sum(pairs.map(p => num(p.a.points))), pB = sum(pairs.map(p => num(p.b.points)));
    const others = Object.values(mates).filter(m => m !== mate).map(m => esc(dname(m.D))).join(', ');
    const bar = (l, a, b, fmt = v => v) => '<div style="margin:8px 0"><div class="row small" style="justify-content:space-between"><b style="color:var(--red)">' + fmt(a) + '</b><span class="muted">' + l + '</span><b style="color:var(--muted)">' + fmt(b) + '</b></div><div style="display:flex;height:10px;border-radius:6px;overflow:hidden;background:var(--line)"><i style="width:' + (a + b ? a / (a + b) * 100 : 50) + '%;background:var(--red)"></i><i style="flex:1;background:var(--cmp)"></i></div></div>';
    box.innerHTML = '<div class="row small" style="justify-content:space-between"><b>' + esc(dlast(DRV.D)) + '</b><span class="muted">' + y + ' · ' + esc(tr[0]?.Results[0]?.Constructor.name || '') + '</span><a href="#/driver/' + mate.D.driverId + '"><b>' + esc(dlast(mate.D)) + '</b></a></div>' +
      bar('Ahead on the grid', gA, gB) + bar('Ahead at the finish (both finished)', fA, fB) + bar('Points together', pA, pB, fmtPts) +
      chart('line', { series: [{ name: dlast(mate.D), label: dshort(mate.D), color: 'var(--cmp)', pts: pairs.map(p => [+p.r.round, isFin(p.b) ? +p.b.position : null, dname(mate.D) + ', ' + shortRace(p.r) + ': ' + (isFin(p.b) ? ordinal(p.b.position) : p.b.status), raceHref(p.r)]) }, { name: dlast(DRV.D), label: dshort(DRV.D), color: 'var(--red)', bold: true, pts: pairs.map(p => [+p.r.round, isFin(p.a) ? +p.a.position : null, dname(DRV.D) + ', ' + shortRace(p.r) + ': ' + (isFin(p.a) ? ordinal(p.a.position) : p.a.status), raceHref(p.r)]) }], invert: true, yMin: 1, endLabels: true, xTicks: pairs.map(p => [+p.r.round, p.r.round]), alt: 'Finishing positions, driver and teammate' }) +
      '<p class="explain">Finishing position by round. Gaps are races where that driver didn’t finish.' + (others ? ' Also partnered: ' + others + '.' : '') + '</p>';
    drawCharts(box);
  } catch (e) { box.innerHTML = errBox(e); }
}

/* ---------- TEAMS ---------- */
route(/^\/teams$/, async () => {
  if (!CUR) await loadCurrent();
  let y = CUR, st = await J(y + '/constructorstandings.json', { single: true }), list = st.StandingsLists?.[0]?.ConstructorStandings || [];
  if (!list.length) { y = CUR - 1; st = await J(y + '/constructorstandings.json', { single: true }); list = st.StandingsLists?.[0]?.ConstructorStandings || []; }
  let h = '<h1 class="page">Teams</h1><p class="sub">This year’s ' + abbr('Constructor', 'constructors') + ', and every team since 1950.</p>';
  h += sec('find', 'Find any team', 'search', searchBox('tsearch', 'Search, e.g. Lotus, Tyrrell, Brawn'));
  h += sec('now', y + ' teams', 'car', '<div class="cards-list">' + list.map(s => '<a class="pcard" href="#/team/' + s.Constructor.constructorId + '" style="--tc:' + tc(s.Constructor) + '"><div class="big">' + s.position + '</div><div class="mid"><b>' + esc(s.Constructor.name) + '</b><span>' + esc(s.Constructor.nationality) + ' · ' + s.wins + ' wins</span></div><div class="pts">' + fmtPts(s.points) + '<small>pts</small></div></a>').join('') + '</div>');
  return h;
}, 'teams');
ROUTES[ROUTES.length - 1].fn.after = () => wireSearch('tsearch', () => J('constructors.json', { ttl: 7 * DAYMS }).then(t => t.Constructors || []),
  (c, s) => fold(c.name).includes(s), c => '<a class="pcard" href="#/team/' + c.constructorId + '" style="--tc:' + tc(c) + '"><div class="mid"><b>' + esc(c.name) + '</b><span>' + esc(c.nationality) + '</span></div></a>');

/* ---------- TEAM ---------- */
let TEAM = null;
route(/^\/team\/([a-z0-9_\-]+)$/, async ([id], q, tok) => {
  if (!CUR) await loadCurrent();
  const [info, st, wr, pr, dr] = await Promise.all([J('constructors/' + id + '.json', { single: true }), J('constructors/' + id + '/constructorstandings.json'), races('constructors/' + id + '/results/1.json'), races('constructors/' + id + '/grid/1/results.json').catch(() => []), J('constructors/' + id + '/drivers.json').catch(() => ({}))]);
  if (stale(tok)) return;
  const C = info.Constructors?.[0]; if (!C) return '<h1 class="page">Team not found</h1>';
  const col = tc(C);
  const S = (st.StandingsLists || []).map(l => ({ y: +l.season, s: l.ConstructorStandings[0] })).filter(o => o.s).sort(by(o => o.y));
  const titles = S.filter(o => o.s.position === '1' && seasonDone(o.y));
  const W = wr.map(r => ({ r, x: r.Results[0] })).filter(o => o.x).sort(by(o => +o.r.season * 100 + +o.r.round));
  const P = pr.map(r => ({ r, x: r.Results[0] })).filter(o => o.x);
  let h = '<h1 class="page">' + esc(C.name) + '</h1><p class="sub">' + esc(C.nationality) + ' constructor' + (S.length ? ' · championship seasons ' + S[0].y + '–' + S[S.length - 1].y : '') + '</p>';
  h += '<div class="grid g4">' + tile(abbr('WCC', 'Titles'), titles.length, titles.map(t => t.y).slice(-6).join(', ') || 'none yet') + tile('Wins', W.length, W.length ? 'latest: ' + esc(W[W.length - 1].r.raceName.replace(' Grand Prix', '')) + ' ' + W[W.length - 1].r.season : '', sparkSVG(winsPerSeason(W, S).map(x => x.n), col)) +
    tile(abbr('Pole', 'Poles'), P.length, 'started from the front') + tile('Drivers', (dr.Drivers || []).length, 'have raced for the team') + '</div>';
  if (!S.length && !W.length) h += '<div class="card empty">This team has no championship standings or wins on record (the constructors’ title began in 1958).</div>';
  if (S.length) h += sec('hist', 'Championship history', 'line', '<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:6px"><b>Season by season</b>' + seg('tv', [['pos', 'Position'], ['pts', 'Points'], ['wins', 'Wins']], 'pos') + '</div><div id="tvc"></div><p class="explain">Points systems have changed many times, so compare positions across eras rather than points.</p></div>');
  if (W.length) {
    const byD = Object.values(groupBy(W, o => o.x.Driver.driverId)).map(a => ({ D: a[0].x.Driver, n: a.length })).sort(by(o => -o.n));
    const byC = Object.values(groupBy(W, o => o.r.Circuit.circuitId)).map(a => ({ C: a[0].r.Circuit, n: a.length })).sort(by(o => -o.n)).slice(0, 10);
    h += sec('wins', 'Who won for them', 'trophy', '<div class="grid g2"><div class="card"><div class="cardtitle">Wins by driver</div>' + chart('hbar', { items: byD.slice(0, 15).map(o => ({ label: dlast(o.D), value: o.n, color: col, tip: dname(o.D) + ': ' + o.n + ' wins', href: '#/driver/' + o.D.driverId })) }) + '</div><div class="card"><div class="cardtitle">Favourite tracks</div>' + chart('hbar', { items: byC.map(o => ({ label: o.C.Location.locality, value: o.n, color: 'var(--grey)', tip: o.C.circuitName + ': ' + o.n + ' wins', href: '#/track/' + o.C.circuitId })) }) + '</div></div>' +
      '<div class="card"><div class="cardtitle">Recent wins</div>' + table([{ k: 'y', label: 'Race', val: o => +o.r.season * 100 + +o.r.round, fmt: o => '<a href="' + raceHref(o.r) + '">' + esc(shortRace(o.r)) + ' ' + o.r.season + '</a>' }, { k: 'd', label: 'Driver', cls: 'nm', val: o => o.x.Driver.familyName, fmt: o => dlink(o.x.Driver) }, { k: 'g', label: abbr('Grid'), n: 1, val: o => +o.x.grid, fmt: o => o.x.grid }], W.slice(-15).reverse(), { sort: 'y', dir: -1 }) + '</div>');
  }
  const drivers = (dr.Drivers || []);
  if (drivers.length) h += sec('drivers', 'Everyone who raced for them', 'users', '<div class="card">' + drivers.map(d => '<a class="pill" href="#/driver/' + d.driverId + '">' + esc(dname(d)) + '</a>').join(' ') + '</div>');
  TEAM = { C, S, W, col };
  return h;
}, 'teams');
function winsPerSeason(W, S) { const g = groupBy(W, o => o.r.season); const ys = uniq(S.map(o => o.y).concat(Object.keys(g).map(Number))).sort((a, b) => a - b); return ys.map(y => ({ y, n: (g[y] || []).length })); }
ROUTES[ROUTES.length - 1].fn.after = main => {
  if (!TEAM || !TEAM.S.length) return;
  setChips([['hist', 'History'], ['wins', 'Wins'], ['drivers', 'Drivers']].filter(([i]) => document.getElementById(i)));
  const draw = m => {
    const S = TEAM.S; let c;
    if (m === 'pos') c = chart('line', { series: [{ name: TEAM.C.name, color: 'var(--red)', bold: true, pts: S.map(o => [o.y, +o.s.position, o.y + ': ' + ordinal(o.s.position) + ', ' + fmtPts(o.s.points) + ' pts, ' + o.s.wins + ' wins', '#/season/' + o.y]) }], invert: true, yMin: 1, yMax: Math.max(5, ...S.map(o => +o.s.position)), alt: 'Constructors’ championship position by season' });
    else if (m === 'pts') c = chart('vbar', { items: S.map(o => ({ label: "'" + String(o.y).slice(2), value: num(o.s.points), color: TEAM.col, tip: o.y + ': ' + fmtPts(o.s.points) + ' pts', href: '#/season/' + o.y })) });
    else c = chart('vbar', { items: winsPerSeason(TEAM.W, S).map(o => ({ label: "'" + String(o.y).slice(2), value: o.n, color: TEAM.col, tip: o.y + ': ' + o.n + ' wins', href: '#/season/' + o.y })) });
    $('#tvc').innerHTML = c; drawCharts($('#tvc'));
  };
  draw('pos'); onSeg(main, 'tv', draw);
};
