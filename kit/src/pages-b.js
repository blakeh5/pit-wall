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
  const seen = {};
  h += sec('grid', y + ' grid', 'helmet', '<div class="dcards">' + list.map(s => { const C = s.Constructors?.[s.Constructors.length - 1], [a, b2, d] = themeOf(C?.constructorId), k = (seen[C?.constructorId] = (seen[C?.constructorId] || 0) + 1);
    return '<a class="dcard' + (k > 1 ? ' alt' : '') + '" href="#/driver/' + s.Driver.driverId + '" style="--acc:' + a + ';--acc2:' + b2 + ';--acc-dark:' + d + '">' + (s.Driver.permanentNumber ? '<div class="no">' + esc(s.Driver.permanentNumber) + '</div>' : '') +
      '<div class="code">' + esc(dshort(s.Driver)) + '<span class="flagc">' + esc(C?.name || '') + '</span></div><div class="fn">' + esc(s.Driver.givenName) + '</div><div class="ln">' + esc(s.Driver.familyName) + '</div>' +
      '<div class="ds"><div><b>' + ordinal(s.position) + '</b><span>Position</span></div><div><b>' + cnt(Math.round(num(s.points)) === num(s.points) ? num(s.points) : fmtPts(s.points)) + '</b><span>Points</span></div><div><b>' + cnt(+s.wins) + '</b><span>Wins</span></div></div>' +
      '<div class="small" style="margin-top:8px;opacity:.8">' + esc(s.Driver.nationality || '') + '</div></a>'; }).join('') + '</div>');
  h += sec('find', 'Find any driver', 'search', searchBox('dsearch', 'Search by name, e.g. Senna, Brabham, Piastri'), '<a class="rlink" href="#/drivers/stats">Compare drivers ›</a>');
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
  const subTxt = [D.nationality, D.dateOfBirth ? 'born ' + fmtDate(new Date(D.dateOfBirth + 'T12:00:00'), false) + (seasonDone(S[S.length - 1]?.y || 0) ? '' : ' (age ' + age(D.dateOfBirth) + ')') : '', D.permanentNumber ? 'car #' + D.permanentNumber : '', D.code].filter(Boolean).map(esc).join(' · ');
  if (lastC) setTheme(lastC.constructorId, +R[R.length - 1].r.season);
  const seasonsN = uniq(R.map(o => o.r.season)).length;
  let h = xhero({ eyebrow: icon('helmet', '', 13) + ' ' + (lastC ? esc(lastC.name) : 'Driver'), title: '<small>' + esc(D.givenName) + ' </small>' + esc(D.familyName), ghost: D.permanentNumber || D.code || '', sw: lastC ? themeOf(lastC.constructorId).slice(0, 2) : null, sub: subTxt,
    stats: [[R.length, 'Races'], [seasonsN, 'Seasons'], [teams.length ? uniq(teams.map(t => t.C.constructorId)).length : 0, 'Teams'], [Math.round(pts), 'Points']] });
  if (!R.length) return h + '<div class="card empty">No race results recorded for this driver yet.</div>';
  const first = R[0], lastR = R[R.length - 1];
  h += '<div class="card teamstripe" style="--tc:' + tc(lastC) + '"><div class="kv"><dt>Seasons</dt><dd>' + (S.length || uniq(R.map(o => o.r.season)).length) + ' (' + first.r.season + (lastR.r.season !== first.r.season ? '–' + lastR.r.season : '') + ')</dd><dt>Debut</dt><dd><a href="' + raceHref(first.r) + '">' + esc(first.r.raceName) + ' ' + first.r.season + '</a></dd><dt>Latest</dt><dd><a href="' + raceHref(lastR.r) + '">' + esc(lastR.r.raceName) + ' ' + lastR.r.season + '</a></dd><dt>Teams</dt><dd>' + uniq(teams.map(t => t.C.constructorId)).map(cid => { const C = teams.find(t => t.C.constructorId === cid).C; return '<a class="pill" href="#/team/' + cid + '">' + esc(C.name) + '</a>'; }).join(' ') + '</dd></div></div>';
  const winPct = R.length ? Math.round(wins.length / R.length * 100) : 0;
  h += '<div class="grid g4">' + tile(abbr('WDC', 'Titles'), titles.length, titles.map(t => t.y).join(', ') || 'none yet') + tile('Wins', wins.length, winPct + '% of ' + R.length + ' races', sparkSVG(seasonSeries(R, o => o.x.position === '1'))) +
    tile(abbr('Podium', 'Podiums'), pods.length, Math.round(pods.length / R.length * 100) + '% of races', sparkSVG(seasonSeries(R, o => isFin(o.x) && +o.x.position <= 3))) + tile(abbr('Pole', 'Poles'), poles.length, 'started from the front') +
    tile(abbr('Fastest lap', 'Fastest laps'), fls.length, 'recorded from 2004') + tile('Points', fmtPts(pts), 'points systems vary by era', sparkSVG(S.map(o => num(o.s.points)))) + tile('Best finish', R.some(o => isFin(o.x)) ? ordinal(Math.min(...R.filter(o => isFin(o.x)).map(o => +o.x.position))) : '\u2014', wins.length ? wins.length + ' times' : '') + tile(abbr('DNF', 'Retirements'), dnf.length, Math.round(dnf.length / R.length * 100) + '% of races') + '</div>';
  const secs = [['career', 'Career'], ['mix', 'Results'], ['xs', 'Analysis'], ['teams', 'Teams'], ['circuits', 'Best tracks'], ['mate', 'Teammates'], ['seasons', 'Seasons']];
  h += jumpTiles(secs.map(([a, b], i) => [a, b, ['line', 'chart', 'grid', 'car', 'track', 'swap', 'cal'][i]]));
  h += sec('career', 'Career summary', 'line', '<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:6px"><b>Season by season</b>' + seg('dv', [['pos', 'Championship'], ['pts', 'Points'], ['wins', 'Wins']], 'pos') + '</div><div id="dvc"></div></div>');
  const mix = [['Wins', wins.length, '#C9A227'], ['Other podiums', pods.length - wins.length, '#9AA3AD'], ['Points finishes', R.filter(o => isFin(o.x) && +o.x.position > 3 && num(o.x.points) > 0).length, 'var(--good)'], ['Other finishes', R.filter(o => isFin(o.x) && +o.x.position > 3 && !num(o.x.points)).length, '#6E8CA8'], ['Did not finish', dnf.length, 'var(--grey)']];
  const posDist = Array.from({ length: 20 }, (_, i) => ({ label: String(i + 1), value: R.filter(o => isFin(o.x) && +o.x.position === i + 1).length, color: i < 3 ? posColour(i + 1) : 'var(--red)', tip: ordinal(i + 1) + ': ' + R.filter(o => isFin(o.x) && +o.x.position === i + 1).length + ' times' }));
  h += sec('mix', 'Race results', 'chart', '<div class="grid g2"><div class="card"><div class="cardtitle">Result mix</div>' + chart('donut', { parts: mix.map(([l, v, c]) => ({ label: l, value: v, color: c })), center: R.length, sub: 'races' }) + '</div><div class="card"><div class="cardtitle">Finishing positions</div>' + chart('vbar', { items: posDist, h: 200 }) + '</div></div>');
  h += xsSection('d', '#/drivers/stats') + '<div id="dlab" class="jumps"></div>';
  const yMin = Math.min(...teams.map(t => t.from)), yMax = Math.max(...teams.map(t => t.to)) + 1;
  const trows = uniq(teams.map(t => t.C.constructorId)).map(cid => { const ts = teams.filter(t => t.C.constructorId === cid); return { label: ts[0].C.name.length > 12 && mobile() ? ts[0].C.name.slice(0, 11) + '…' : ts[0].C.name, color: tc(ts[0].C), segs: ts.map(t => ({ from: t.from, to: t.to + 1, color: tc(t.C), tip: t.C.name + ': ' + t.from + (t.to > t.from ? '–' + t.to : '') + ', ' + t.n + ' races' })) }; });
  {
    /* team path: each spell with a team in order, then one cell per season coloured by team with the championship finish */
    const yr = t => t.from === t.to ? String(t.from) : t.from + '–' + String(t.to).slice(2);
    const path = teams.map((t, i) => { const rr = R.filter(o => o.x.Constructor.constructorId === t.C.constructorId && +o.r.season >= t.from && +o.r.season <= t.to), w = rr.filter(o => o.x.position === '1').length;
      return (i ? '<span class="tpa">›</span>' : '') + '<a class="tpc" href="#/team/' + t.C.constructorId + '?y=' + t.to + '" style="--tc:' + tcYear(t.C.constructorId, t.to) + '"><b>' + esc(t.C.name) + '</b><span>' + yr(t) + '</span><small>' + rr.length + ' races' + (w ? ' · ' + w + ' win' + (w > 1 ? 's' : '') : '') + '</small></a>'; }).join('');
    const ys = uniq(R.map(o => +o.r.season)).sort((a, b) => a - b);
    const strip = ys.map(y => { const rr = R.filter(o => +o.r.season === y), C = rr[rr.length - 1].x.Constructor, s = S.find(o => o.y === y)?.s, c = tcYear(C.constructorId, y);
      return '<a class="tsy" href="#/season/' + y + '" style="--tc:' + c + ';--tk:' + inkOn(c) + '"' + tipA(y + ': ' + C.name + (s ? ', ' + ordinal(+s.position) + ' in the championship' : '')) + '><small>' + "'" + String(y).slice(2) + '</small><b>' + (s ? s.position : '–') + '</b></a>'; }).join('');
    h += sec('teams', 'Teams', 'car', '<div class="card"><div class="cardtitle">Team history</div><div class="tpath">' + path + '</div></div>' +
      '<div class="card"><div class="cardtitle">Championship finish by season</div><div class="tstrip">' + strip + '</div><p class="explain">Each square is a season in that year’s team colour, with the championship position.</p></div>');
  }
  const byCirc = Object.values(groupBy(R, o => o.r.Circuit.circuitId)).map(a => ({ C: a[0].r.Circuit, n: a.length, w: a.filter(o => o.x.position === '1').length, p: a.filter(o => isFin(o.x) && +o.x.position <= 3).length, avg: (() => { const f = a.filter(o => isFin(o.x)); return f.length ? sum(f.map(o => +o.x.position)) / f.length : null; })() }));
  const best = byCirc.filter(c => c.w || c.p).sort(by(c => -(c.w * 10 + c.p))).slice(0, 12);
  h += sec('circuits', 'Best circuits', 'track', '<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:6px"><b>Wins and podiums by circuit</b>' + seg('dc', [['w', 'Wins'], ['p', 'Podiums']], wins.length ? 'w' : 'p') + '</div><div id="dcc"></div>' + table([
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
  setChips([['career', 'Career'], ['mix', 'Results'], ['xs', 'Analysis'], ['teams', 'Teams'], ['circuits', 'Best tracks'], ['mate', 'Teammates'], ['seasons', 'Seasons']]);
  xsMount($('#xsbox'), 'd', DRV.D.driverId);
  Promise.all([dataFile('ratings.json'), dataFile('style.json')]).then(([R, S]) => { const b = $('#dlab'), id = DRV.D.driverId; if (!b) return; const r = R.d.findIndex(d => d.id === id), s = S.d.some(d => d.id === id); b.innerHTML = (r >= 0 ? '<a href="#/lab/ratings?a=' + id + (id === 'fangio' ? '&b=max_verstappen' : '') + '">' + icon('star') + ordinal(r + 1) + ' in all-time ratings</a>' : '') + (s ? '<a href="#/lab/styles?a=' + id + '">' + icon('print') + 'Driving style</a>' : ''); if (!b.innerHTML) b.remove(); }).catch(() => { });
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
  let y = CUR, st = await J(y + '/constructorstandings.json', { single: true }).catch(() => ({})), list = st.StandingsLists?.[0]?.ConstructorStandings || [];
  if (!list.length) { y = CUR - 1; st = await J(y + '/constructorstandings.json', { single: true }).catch(() => ({})); list = st.StandingsLists?.[0]?.ConstructorStandings || []; }
  const ds = await J(y + '/driverstandings.json', { single: true }).catch(() => ({})), byTeam = {};
  (ds.StandingsLists?.[0]?.DriverStandings || []).forEach(s => { const c = s.Constructors?.[s.Constructors.length - 1]; if (c) (byTeam[c.constructorId] = byTeam[c.constructorId] || []).push(dlast(s.Driver)); });
  const max = num(list[0]?.points) || 1;
  let h = '<h1 class="page">Teams</h1><p class="sub">This year’s ' + abbr('Constructor', 'constructors') + ', and every team since 1950. Tap a team to see it in its own colours, with every line-up year by year.</p>';
  if (!list.length) h += '<div class="err" style="margin:12px 0">The team standings didn’t load (the free data service is busy). You can still search for any team below. <a href="#" onclick="event.preventDefault();Router.go()">Try again</a></div>';
  else h += sec('now', y + ' grid', 'car', '<div class="tcards">' + list.map(s => teamCard(s.Constructor, { pos: s.position, pts: fmtPts(s.points), sub: s.wins + ' win' + (s.wins === '1' ? '' : 's') + ' · ' + s.Constructor.nationality, drivers: (byTeam[s.Constructor.constructorId] || []).slice(0, 3).join(' · '), bar: Math.round(num(s.points) / max * 100) })).join('') + '</div>');
  h += sec('find', 'Find any team', 'search', searchBox('tsearch', 'Search, e.g. Lotus, Tyrrell, Brawn'), '<a class="rlink" href="#/teams/stats">Compare teams ›</a>');
  return h;
}, 'teams');
ROUTES[ROUTES.length - 1].fn.after = () => wireSearch('tsearch', () => J('constructors.json', { ttl: 7 * DAYMS }).then(t => t.Constructors || []),
  (c, s) => fold(c.name).includes(s), c => teamCard(c, {}));

/* ---------- TEAM ---------- */
let TEAM = null;
route(/^\/team\/([a-z0-9_\-]+)$/, async ([id], q, tok) => {
  if (!CUR) await loadCurrent();
  const soft = (p, d) => p.catch(e => { console.warn(e); PARTIAL = true; return d; }); let PARTIAL = false;
  const [info, st, wr, pr, dr, ss] = await Promise.all([J('constructors/' + id + '.json', { single: true }), soft(J('constructors/' + id + '/constructorstandings.json'), {}), soft(races('constructors/' + id + '/results/1.json'), []), soft(races('constructors/' + id + '/grid/1/results.json'), []), soft(J('constructors/' + id + '/drivers.json'), {}), soft(J('constructors/' + id + '/seasons.json'), {})]);
  if (stale(tok)) return;
  const C = info.Constructors?.[0]; if (!C) return '<h1 class="page">Team not found</h1>';
  setTheme(id);
  const [ca, cb] = themeOf(id), col = ca;
  const S = (st.StandingsLists || []).map(l => ({ y: +l.season, s: l.ConstructorStandings[0] })).filter(o => o.s).sort(by(o => o.y));
  const titles = S.filter(o => o.s.position === '1' && seasonDone(o.y));
  const W = wr.map(r => ({ r, x: r.Results[0] })).filter(o => o.x).sort(by(o => +o.r.season * 100 + +o.r.round));
  const P = pr.map(r => ({ r, x: r.Results[0] })).filter(o => o.x);
  let years = uniq((ss.SeasonTable?.Seasons || []).map(s => +s.season).concat(S.map(o => o.y), W.map(o => +o.r.season))).filter(y => y <= CUR).sort((a, b) => b - a);
  if (!years.length && PARTIAL) years = [CUR];
  const drivers = dr.Drivers || [];
  const ghost = C.name.split(/\s+/)[0].replace(/[^A-Za-z]/g, '').slice(0, 8).toUpperCase();
  let h = xhero({ eyebrow: icon('car', '', 13) + ' ' + esc(C.nationality) + ' constructor' + (years.length ? ' · ' + years[years.length - 1] + '–' + years[0] : ''), title: esc(C.name), ghost, sw: [ca, cb],
    sub: titles.length ? 'Champions in ' + titles.map(t => t.y).slice(-8).join(', ') + (titles.length > 8 ? ' and more' : '') : W.length ? 'Latest win: ' + esc(W[W.length - 1].r.raceName) + ' ' + W[W.length - 1].r.season : 'Still chasing a first win',
    stats: [[titles.length, abbr('WCC', 'Titles')], [W.length, 'Wins'], [P.length, abbr('Pole', 'Poles')], [drivers.length, 'Drivers']] });
  const secs = [];
  if (PARTIAL) h += '<div class="err" style="margin-bottom:12px"><b>Some of this team’s history didn’t load.</b> The free data service is busy; <a href="#" onclick="event.preventDefault();Router.go()">try again</a> in a few minutes for the full picture.</div>';
  if (years.length) {
    const ttl = new Set(titles.map(t => t.y)), y0 = +(q.get('y') || years[0]);
    h += sec('lineup', 'Line-up by year', 'helmet', '<div class="yearbar" id="ybar">' + years.map(y => '<button data-y="' + y + '" class="' + (ttl.has(y) ? 'ttl ' : '') + (y === y0 ? 'on' : '') + '">' + y + '</button>').join('') + '</div><div id="lineupbox"></div>');
    secs.push(['lineup', 'Line-up']); TEAM_Y = y0;
  }
  if (!S.length && !W.length && !PARTIAL) h += '<div class="card empty">This team has no championship standings or wins on record (the constructors’ title began in 1958).</div>';
  if (S.length) { h += sec('hist', 'Championship history', 'line', '<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:6px"><b>Season by season</b>' + seg('tv', [['pos', 'Position'], ['pts', 'Points'], ['wins', 'Wins']], 'pos') + '</div><div id="tvc"></div><p class="explain">Points systems have changed many times, so compare positions across eras rather than points. Tap a season to open it.</p></div>'); secs.push(['hist', 'History']); }
  h += xsSection('t', '#/teams/stats'); secs.push(['xs', 'Analysis']);
  if (W.length) {
    const byD = Object.values(groupBy(W, o => o.x.Driver.driverId)).map(a => ({ D: a[0].x.Driver, n: a.length })).sort(by(o => -o.n));
    const byC = Object.values(groupBy(W, o => o.r.Circuit.circuitId)).map(a => ({ C: a[0].r.Circuit, n: a.length })).sort(by(o => -o.n)).slice(0, 10);
    h += sec('wins', 'Race winners', 'trophy', '<div class="grid g2"><div class="card"><div class="cardtitle">Wins by driver</div>' + chart('hbar', { items: byD.slice(0, 15).map((o, i) => ({ label: dlast(o.D), value: o.n, color: i % 2 ? cb : ca, tip: dname(o.D) + ': ' + o.n + ' wins', href: '#/driver/' + o.D.driverId })) }) + '</div><div class="card"><div class="cardtitle">Best tracks</div>' + chart('hbar', { items: byC.map(o => ({ label: o.C.Location.locality, value: o.n, color: 'var(--grey)', tip: o.C.circuitName + ': ' + o.n + ' wins', href: '#/track/' + o.C.circuitId })) }) + '</div></div>' +
      '<div class="card"><div class="cardtitle">Recent wins</div>' + table([{ k: 'y', label: 'Race', val: o => +o.r.season * 100 + +o.r.round, fmt: o => '<a href="' + raceHref(o.r) + '">' + esc(shortRace(o.r)) + ' ' + o.r.season + '</a>' }, { k: 'd', label: 'Driver', cls: 'nm', val: o => o.x.Driver.familyName, fmt: o => dlink(o.x.Driver) }, { k: 'g', label: abbr('Grid'), n: 1, val: o => +o.x.grid, fmt: o => o.x.grid }], W.slice(-15).reverse(), { sort: 'y', dir: -1 }) + '</div>');
    secs.push(['wins', 'Wins']);
  }
  if (drivers.length) { h += sec('drivers', 'All drivers', 'users', '<div class="card">' + drivers.map(d => '<a class="pill" href="#/driver/' + d.driverId + '">' + esc(dname(d)) + '</a>').join(' ') + '</div>'); secs.push(['drivers', 'All drivers']); }
  TEAM = { C, S, W, col, ca, cb, secs };
  return h;
}, 'teams');
let TEAM_Y = null;
async function loadLineup(y) {
  const box = $('#lineupbox'); if (!box || !TEAM) return; TEAM_Y = y;
  $$('#ybar button').forEach(b => b.classList.toggle('on', +b.dataset.y === y));
  box.innerHTML = loading(); const id = TEAM.C.constructorId;
  let res, qual, spr;
  try {
    [res, qual, spr] = await Promise.all([races(y + '/constructors/' + id + '/results.json'), y >= 2003 ? races(y + '/constructors/' + id + '/qualifying.json').catch(() => []) : [], y >= 2021 ? races(y + '/constructors/' + id + '/sprint.json').catch(() => []) : []]);
  } catch (e) { if (TEAM_Y === y) box.innerHTML = errBox(e); return; }
  if (TEAM_Y !== y || !document.body.contains(box)) return;
  const R = res.slice().sort(by(r => +r.round)), M = {};
  const get = x => M[x.Driver.driverId] || (M[x.Driver.driverId] = { D: x.Driver, num: x.number, races: 0, pts: 0, wins: 0, pods: 0, best: 99, res: {}, q: {}, cum: [] });
  R.forEach(r => r.Results.forEach(x => { const d = get(x); d.races++; d.pts += num(x.points); d.res[r.round] = x; if (x.position === '1') d.wins++; if (isFin(x) && +x.position <= 3) d.pods++; if (isFin(x)) d.best = Math.min(d.best, +x.position); }));
  spr.forEach(r => (r.SprintResults || []).forEach(x => { if (M[x.Driver.driverId]) M[x.Driver.driverId].pts += num(x.points); else get(x).pts += num(x.points); }));
  qual.forEach(r => (r.QualifyingResults || []).forEach(x => { const d = M[x.Driver.driverId]; if (d) d.q[r.round] = +x.position; }));
  const L = Object.values(M).sort(by(d => -(d.races * 1000 + d.pts)));
  if (!L.length) { box.innerHTML = '<div class="card empty">No race results for ' + y + '.</div>'; return; }
  const sprR = {}; spr.forEach(r => (r.SprintResults || []).forEach(x => { sprR[x.Driver.driverId + '|' + r.round] = num(x.points); }));
  L.forEach(d => { let c = 0; d.cum = R.map(r => (c += (d.res[r.round] ? num(d.res[r.round].points) : 0) + (sprR[d.D.driverId + '|' + r.round] || 0))); });
  ERA = y; setTheme(id, y); const [ea, eb] = themeOf(id, y), era = eraOf(id, y) && eraOf(id, CUR) !== eraOf(id, y);
  const S = TEAM.S.find(o => o.y === y), cols = [ea, eb, '#8A8F98', '#B4B8BE', '#6B7079', '#C9CDD2'];
  let h = '<div class="lsum">' + (S ? '<b>' + ordinal(S.s.position) + '</b> in the constructors’ championship · <b>' + fmtPts(S.s.points) + '</b> pts · <b>' + S.s.wins + '</b> win' + (S.s.wins === '1' ? '' : 's') : y < 1958 ? 'No constructors’ championship before 1958' : 'Season in progress') + ' · ' + R.length + ' race' + (R.length === 1 ? '' : 's') + ' · <a href="#/season/' + y + '">' + y + ' season ›</a>' + (era ? '<span class="eratag"><i style="background:' + ea + '"></i><i style="background:' + eb + '"></i>' + y + ' livery colours</span>' : '') + '</div>';
  h += '<div class="dcards">' + L.map((d, i) => '<a class="dcard' + (i === 1 ? ' alt' : i > 1 ? ' res' : '') + '" href="#/driver/' + d.D.driverId + '">' + (d.num ? '<div class="no">' + esc(d.num) + '</div>' : '') +
    '<div class="code">' + esc(dshort(d.D)) + (d.D.nationality ? '<span class="flagc">' + esc(d.D.nationality) + '</span>' : '') + '</div><div class="fn">' + esc(d.D.givenName) + '</div><div class="ln">' + esc(d.D.familyName) + '</div>' +
    '<div class="ds"><div><b>' + cnt(Math.round(d.pts) === d.pts ? d.pts : fmtPts(d.pts)) + '</b><span>Points</span></div><div><b>' + cnt(d.wins) + '</b><span>Wins</span></div><div><b>' + cnt(d.pods) + '</b><span>Podiums</span></div><div><b>' + (d.best < 99 ? ordinal(d.best) : '—') + '</b><span>Best</span></div></div>' +
    '<div class="small" style="margin-top:8px;opacity:.8">' + d.races + ' of ' + R.length + ' races' + (i > 1 ? ' · stand-in / extra entry' : '') + '</div></a>').join('') + '</div>';
  /* head to head */
  const [A, B] = L;
  if (B && B.races >= 2) {
    const both = R.filter(r => A.res[r.round] && B.res[r.round]);
    const raceA = both.filter(r => +A.res[r.round].position < +B.res[r.round].position).length, raceB = both.length - raceA;
    const qr = R.filter(r => A.q[r.round] && B.q[r.round]), qA = qr.filter(r => A.q[r.round] < B.q[r.round]).length, qB = qr.length - qA;
    const row = (lab, a, b, fa, fb) => { const t = a + b || 1; return '<div class="hrow"><div class="lab"><strong>' + (fa || a) + '</strong><span>' + lab + '</span><strong>' + (fb || b) + '</strong></div><div class="hbar"><i style="width:' + (a / t * 100) + '%"></i><i style="width:' + (b / t * 100) + '%"></i></div></div>'; };
    h += '<div class="grid g2"><div class="card"><div class="cardtitle">Teammate battle</div><div class="h2h"><div class="who"><b style="color:var(--acc-text)">' + esc(dlast(A.D)) + '</b><b style="color:color-mix(in srgb,var(--acc2) 80%,var(--text))">' + esc(dlast(B.D)) + '</b></div>' +
      (qr.length ? row('Qualifying', qA, qB) : '') + (both.length ? row('Race finishes ahead', raceA, raceB) : '') + row('Points', A.pts, B.pts, fmtPts(A.pts), fmtPts(B.pts)) + row('Podiums', A.pods, B.pods) + '</div>' +
      '<p class="explain" style="margin-top:10px">Qualifying and race counts only include rounds where both drivers took part.</p></div>' +
      '<div class="card"><div class="cardtitle">Points by round</div>' + chart('line', { alt: 'Points by round for each driver', series: L.slice(0, 4).map((d, i) => ({ name: dlast(d.D), label: dshort(d.D), color: cols[i], bold: i === 0, w: i < 2 ? 3.5 : 2, pts: d.cum.map((v, k) => [k + 1, v, dname(d.D) + ' after ' + shortRace(R[k]) + ': ' + fmtPts(v) + ' pts', raceHref(R[k])]) })), xTicks: R.map((r, k) => [k + 1, String(r.round)]), yMin: 0, endLabels: true }) + '</div></div>';
  }
  /* race-by-race grid */
  h += '<div class="card"><div class="cardtitle">Race by race</div><div class="rgrid" style="grid-template-columns:auto repeat(' + R.length + ',28px)"><span></span>' + R.map(r => '<span class="rh" title="' + esc(r.raceName) + '">' + r.round + '</span>').join('') +
    L.map((d, i) => '<span class="rl"><i style="--c:' + cols[Math.min(i, cols.length - 1)] + '"></i>' + esc(dshort(d.D)) + '</span>' + R.map((r, k) => { const x = d.res[r.round]; if (!x) return '<span></span>';
      const f = isFin(x), p = +x.position; return '<a class="rc' + (f ? '' : ' dnf') + (f && p === 1 ? ' p1' : '') + '" href="' + raceHref(r) + '" style="animation-delay:' + (k * 18 + i * 60) + 'ms;' + (f ? 'background:' + posColour(p) : '') + '"' + tipA(dname(d.D) + ', ' + shortRace(r) + ': ' + (f ? ordinal(p) : x.status) + (x.grid && x.grid !== '0' ? ' (started ' + ordinal(x.grid) + ')' : '')) + '>' + (f ? p : 'R') + '</a>'; }).join('')).join('') + '</div>' +
    '<div class="rgrid-leg"><span><i style="background:' + posColour(1) + '"></i>Win</span><span><i style="background:' + posColour(2) + '"></i>Podium</span><span><i style="background:' + posColour(6) + '"></i>Top 10</span><span><i style="background:' + posColour(15) + '"></i>Outside top 10</span><span><i style="border:1.5px dashed var(--line)"></i>R = retired</span></div></div>';
  box.innerHTML = h; drawCharts(box); countUp(box);
  const ob = $('#ybar button.on'); if (ob) ob.scrollIntoView({ block: 'nearest', inline: 'center' });
  setQ({ y, keep: 1 });
}
function winsPerSeason(W, S) { const g = groupBy(W, o => o.r.season); const ys = uniq(S.map(o => o.y).concat(Object.keys(g).map(Number))).sort((a, b) => a - b); return ys.map(y => ({ y, n: (g[y] || []).length })); }
ROUTES[ROUTES.length - 1].fn.after = main => {
  if (!TEAM) return;
  setChips(TEAM.secs);
  xsMount($('#xsbox'), 't', TEAM.C.constructorId);
  const yb = $('#ybar'); if (yb) { yb.addEventListener('click', e => { const bt = e.target.closest('button'); if (bt) { tick(); loadLineup(+bt.dataset.y); } }); loadLineup(TEAM_Y); }
  if (!TEAM.S.length) return;
  const draw = m => {
    const S = TEAM.S; let c;
    if (m === 'pos') c = chart('line', { series: [{ name: TEAM.C.name, color: TEAM.ca, bold: true, pts: S.map(o => [o.y, +o.s.position, o.y + ': ' + ordinal(o.s.position) + ', ' + fmtPts(o.s.points) + ' pts, ' + o.s.wins + ' wins', '#/season/' + o.y]) }], invert: true, yMin: 1, yMax: Math.max(5, ...S.map(o => +o.s.position)), alt: 'Constructors’ championship position by season' });
    else if (m === 'pts') c = chart('vbar', { items: S.map(o => ({ label: "'" + String(o.y).slice(2), value: num(o.s.points), color: o.s.position === '1' ? TEAM.cb : TEAM.ca, tip: o.y + ': ' + fmtPts(o.s.points) + ' pts', href: '#/season/' + o.y })) });
    else c = chart('vbar', { items: winsPerSeason(TEAM.W, S).map(o => ({ label: "'" + String(o.y).slice(2), value: o.n, color: TEAM.col, tip: o.y + ': ' + o.n + ' wins', href: '#/season/' + o.y })) });
    $('#tvc').innerHTML = c; drawCharts($('#tvc'));
  };
  draw('pos'); onSeg(main, 'tv', draw);
};
