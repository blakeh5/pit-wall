/* ===== Home, Season, Race ===== */
function mergeSprint(res, spr) {
  const m = new Map(spr.map(r => [r.round, r.SprintResults || []]));
  return res.map(r => m.has(r.round) ? { ...r, SprintResults: m.get(r.round) } : r);
}
async function seasonResults(y) {
  const [res, spr] = await Promise.all([races(y + '/results.json'), y >= 2021 ? races(y + '/sprint.json') : Promise.resolve([])]);
  return mergeSprint(res.sort(by(r => +r.round)), spr);
}
/* cumulative points + rank per round, from race (and sprint) results */
function progress(rcs) {
  const D = {};
  rcs.forEach((r, i) => {
    const add = arr => (arr || []).forEach(x => {
      const id = x.Driver.driverId;
      const d = D[id] || (D[id] = { D: x.Driver, C: x.Constructor, pts: Array(rcs.length).fill(0), wins: 0 });
      d.C = x.Constructor; d.pts[i] += num(x.points);
    });
    add(r.Results); add(r.SprintResults);
    (r.Results || []).forEach(x => { if (x.position === '1') D[x.Driver.driverId].wins++; });
  });
  const ids = Object.keys(D);
  ids.forEach(id => { let c = 0; D[id].cum = D[id].pts.map(p => c += p); D[id].rank = []; });
  for (let i = 0; i < rcs.length; i++) ids.slice().sort((a, b) => D[b].cum[i] - D[a].cum[i]).forEach((id, k) => D[id].rank[i] = k + 1);
  return D;
}
function teamProgress(rcs) {
  const T = {};
  rcs.forEach((r, i) => [...(r.Results || []), ...(r.SprintResults || [])].forEach(x => {
    const id = x.Constructor.constructorId; const t = T[id] || (T[id] = { C: x.Constructor, pts: Array(rcs.length).fill(0) }); t.pts[i] += num(x.points);
  }));
  Object.values(T).forEach(t => { let c = 0; t.cum = t.pts.map(p => c += p); }); return T;
}
const shortRace = r => (r.raceName || '').replace(/ Grand Prix$/, ' GP');
const raceHref = r => '#/race/' + r.season + '/' + r.round;
let cdTimer = null;
function startCountdown() { runCountdown(); }
function countdownBlock(nx) { return nextHero(nx); }
function progressChart(prog, n, mode, rcs, top = 8) {
  const list = Object.values(prog).sort((a, b) => b.cum[b.cum.length - 1] - a.cum[a.cum.length - 1]).slice(0, top);
  const xt = rcs.map((r, i) => [i + 1, String(r.round)]);
  return chart('line', {
    alt: 'Championship ' + (mode === 'rank' ? 'positions' : 'points') + ' by round',
    series: list.map((d, k) => ({
      name: dlast(d.D), label: dshort(d.D), color: tc(d.C), bold: k === 0, w: k === 0 ? 3.5 : 2,
      pts: (mode === 'rank' ? d.rank : d.cum).map((v, i) => [i + 1, v, dname(d.D) + ' after ' + shortRace(rcs[i]) + ': ' + (mode === 'rank' ? ordinal(v) : fmtPts(v) + ' pts'), raceHref(rcs[i])])
    })),
    xTicks: xt, invert: mode === 'rank', yMin: mode === 'rank' ? 1 : 0, yMax: mode === 'rank' ? top : undefined,
    yTicks: mode === 'rank' ? Array.from({ length: top }, (_, i) => i + 1) : undefined, endLabels: true
  });
}

/* ---------- HOME ---------- */
route(/^\/$/, async (p, q, tok) => {
  const { season } = await loadCurrent();
  let y = season, rcs = await seasonResults(season), sched = SCHED;
  if (!rcs.length) { y = season - 1; rcs = await seasonResults(y); }
  if (stale(tok)) return;
  const [ds, cs] = await Promise.all([J(y + '/driverstandings.json', { single: true }), J(y + '/constructorstandings.json', { single: true }), trackMaps()]);
  const dsl = ds.StandingsLists?.[0]?.DriverStandings || [], csl = cs.StandingsLists?.[0]?.ConstructorStandings || [];
  const now = Date.now();
  let nx = sched.find(r => raceDate(r).getTime() > now);
  if (!nx) { try { const ns = await races((season + 1) + '.json', { single: true, ttl: 6 * HOUR }); nx = ns.find(r => raceDate(r).getTime() > now); } catch (e) { } }
  const prog = progress(rcs), tprog = teamProgress(rcs), last = rcs[rcs.length - 1];
  let h = '<h1 class="sr">Pit Wall: ' + y + ' season at a glance</h1>' + nextHero(nx);
  if (nx) h += '<div class="grid g2 nxextra"><div>' + wxBox(nx) + '</div><div class="card">' + calButtons('next', [nx], { label: 'Add this weekend', name: 'F1 ' + shortRace(nx) }) + '</div></div>';
  const tcHome = y === season ? titleCalc(y, sched, rcs, prog, dsl) : null;
  if (tcHome && tcHome.live && tcHome.alive.length > 1) h += '<a class="tstrip" href="#/season/' + y + '?s=calc"><b>' + tcHome.alive.length + '</b><span>drivers can still win the title · ' + tcHome.left + ' points left</span><em>Title calculator ›</em></a>';
  if (!nx && dsl[0] && seasonDone(y)) { const ch = dsl[0], cc = ch.Constructors?.[ch.Constructors.length - 1];
    h += '<a class="champ" href="#/driver/' + ch.Driver.driverId + '" style="--c:' + themeOf(cc?.constructorId)[0] + ';--c2:' + themeOf(cc?.constructorId)[1] + ';--d:' + themeOf(cc?.constructorId)[2] + '"><div class="ghost">' + esc(ch.Driver.permanentNumber || dshort(ch.Driver)) + '</div><div class="eyebrow">' + icon('trophy', '', 14) + ' ' + y + ' World Champion</div><h2><small>' + esc(ch.Driver.givenName) + '</small>' + esc(ch.Driver.familyName) + '</h2><div class="hsub">' + esc(cc?.name || '') + ' · ' + fmtPts(ch.points) + ' points · ' + ch.wins + ' wins</div></a>'; }
  if (last) {
    const R = last.Results, fl = R.find(x => x.FastestLap?.rank === '1');
    h += '<div class="hero"><a class="toplink" href="' + raceHref(last) + '">Race report ›</a><div class="when">Latest race · Round ' + last.round + ' · ' + fmtDate(raceDate(last)) + '</div><h2>' + esc(last.raceName) + '</h2>' + podiumBlocks(R) +
      (fl ? '<div class="small" style="margin-top:10px;opacity:.85">' + icon('bolt', '', 13) + ' ' + abbr('Fastest lap') + ': ' + esc(dname(fl.Driver)) + ', ' + esc(fl.FastestLap.Time?.time || '') + ' (lap ' + esc(fl.FastestLap.lap) + ')</div>' : '') + '</div>';
  }
  /* summary strip */
  const n = rcs.length, lead = dsl[0], second = dsl[1], winners = uniq(rcs.map(r => r.Results[0]?.Driver.driverId).filter(Boolean));
  const leadP = lead && prog[lead.Driver.driverId], tlead = csl[0], tl = tlead && tprog[tlead.Constructor.constructorId];
  h += '<div class="grid g4" style="margin-bottom:12px">' +
    (lead ? tile(y === season ? 'Leader' : y + ' champion', esc(dlast(lead.Driver)), fmtPts(lead.points) + ' pts' + (second ? ' · ' + fmtPts(num(lead.points) - num(second.points)) + ' ahead' : ''), leadP ? sparkSVG(leadP.cum) : '') : '') +
    tile('Rounds', n + '<small>/' + (y === season ? sched.length : n) + '</small>', nx ? 'Next: ' + esc(shortRace(nx)) : 'Season complete', sparkSVG(rcs.map(r => r.Results.length), 'var(--grey)')) +
    tile('Different winners', winners.length, winners.slice(0, 4).map(id => esc(dlast(prog[id].D))).join(', ')) +
    (tlead ? tile(abbr('WCC', 'Teams') + ' leader', esc(tlead.Constructor.name), fmtPts(tlead.points) + ' pts', tl ? sparkSVG(tl.cum, tc(tlead.Constructor)) : '') : '') + '</div>';
  /* drivers: timing tower beside the title fight */
  const lp = num(dsl[0]?.points);
  const rows = dsl.map((s, i) => { const P = prog[s.Driver.driverId]; const mv = P && P.rank.length > 1 ? P.rank[P.rank.length - 2] - P.rank[P.rank.length - 1] : 0;
    return { pos: s.position, code: dshort(s.Driver), name: dname(s.Driver), col: tc(s.Constructors?.[0]), v: num(s.points), val: fmtPts(s.points), gap: i ? '−' + fmtPts(lp - num(s.points)) : 'LEADER', href: '#/driver/' + s.Driver.driverId, badge: mv ? moveBadge(mv) : '', hide: i >= 10 }; });
  h += band(y + ' drivers', 'helmet', null, '<a class="rlink" href="#/season/' + y + '">All standings ›</a>');
  h += '<div class="grid g2">' + tower(rows, { title: 'Drivers’ championship', right: 'after round ' + n }) +
    '<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:6px"><b>The title fight</b>' + seg('hp', [['pts', 'Points'], ['rank', 'Positions']], 'pts') + '</div><div id="hpc">' + progressChart(prog, n, 'pts', rcs) + '</div></div></div>';
  /* teams: livery cards */
  const byTeam = {}; dsl.forEach(s => { const c = s.Constructors?.[s.Constructors.length - 1]; if (c) (byTeam[c.constructorId] = byTeam[c.constructorId] || []).push(dshort(s.Driver)); });
  const tmax = num(csl[0]?.points) || 1;
  h += band(y + ' teams', 'car', null, '<a class="rlink" href="#/teams">All teams ›</a>');
  h += '<div class="tcards">' + csl.map(c => teamCard(c.Constructor, { pos: c.position, pts: fmtPts(c.points), sub: c.wins + ' win' + (c.wins === '1' ? '' : 's'), drivers: (byTeam[c.Constructor.constructorId] || []).slice(0, 3).join(' · '), bar: Math.round(num(c.points) / tmax * 100) })).join('') + '</div>';
  h += band('Race lab', 'lab', null, '<a class="rlink" href="#/lab">Everything in the lab ›</a>') + '<div class="labg">' + [['#/lab/replay', 'Race replay', 'Watch every car', 'play'], ['#/lab/season', 'Season simulator', 'Who wins the next title?', 'dice'], ['#/lab/ghost', 'Ghost laps', 'Two laps, one circuit', 'ghost'], ['#/games', 'Games', 'Today’s mystery driver', 'game']].map(([hr, n, d, ic]) => '<a class="labc" href="' + hr + '"><i>' + icon(ic, '', 24) + '</i><b>' + n + '</b><span>' + d + '</span></a>').join('') + '</div>';
  h += band('Explore', 'globe') + '<div class="jumps" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">' +
    [['#/records', 'Lap records', 'timer'], ['#/tracks', 'Every circuit', 'track'], ['#/drivers', 'Driver profiles', 'helmet'], ['#/teams', 'Team histories', 'car'], ['#/drivers/stats', 'Driver stats', 'chart'], ['#/teams/stats', 'Team stats', 'grid'], ['#/season/' + y, 'Season ' + y, 'cal'], ['#/guide', 'How it works', 'info']]
      .map(([hr, l, ic]) => '<a href="' + hr + '">' + icon(ic) + l + '</a>').join('') + '</div>';
  HOME = { prog, rcs };
  return h;
}, 'home');
let HOME = null;
ROUTES[ROUTES.length - 1].fn.after = main => {
  startCountdown();
  onSeg(main, 'hp', v => { $('#hpc').innerHTML = progressChart(HOME.prog, HOME.rcs.length, v, HOME.rcs); drawCharts($('#hpc')); });
};

/* ---------- SEASON ---------- */
let SEAS = null;
route(/^\/season(?:\/(\d{4}))?$/, async ([yy], q, tok) => {
  if (!CUR) await loadCurrent();
  const y = +(yy || CUR);
  const [sched, rcs] = await Promise.all([races(y + '.json', { single: true }), seasonResults(y)]);
  if (stale(tok)) return;
  const [ds, cs] = await Promise.all([J(y + '/driverstandings.json', { single: true }), y >= 1958 ? J(y + '/constructorstandings.json', { single: true }) : Promise.resolve({})]);
  const dsl = ds.StandingsLists?.[0]?.DriverStandings || [], csl = cs.StandingsLists?.[0]?.ConstructorStandings || [];
  const prog = progress(rcs);
  ERA = y; if (dsl[0]?.Constructors?.length) setTheme(dsl[0].Constructors[dsl[0].Constructors.length - 1].constructorId, y);
  const years = []; for (let i = CUR; i >= 1950; i--) years.push(i);
  let h = '<h1 class="page">' + y + ' season</h1><div class="picker">' + (y > 1950 ? '<a class="btn" href="#/season/' + (y - 1) + '">‹</a>' : '') +
    '<select id="ysel" aria-label="Season">' + years.map(v => '<option' + (v === y ? ' selected' : '') + '>' + v + '</option>').join('') + '</select>' + (y < CUR ? '<a class="btn" href="#/season/' + (y + 1) + '">›</a>' : '') + '</div>';
  if (!rcs.length) {
    h += '<p class="sub" style="margin-top:12px">No races have been run yet this season.</p>';
    h += sec('calendar', 'Calendar', 'cal', '<div class="card">' + calButtons('season' + y, sched.filter(r => raceDate(r).getTime() > Date.now()), { label: 'Add the ' + y + ' season', name: 'F1 ' + y, racesOnly: true }) + '</div>' + calendar(sched, []));
    SEAS = null; return h;
  }
  const poles = rcs.map(r => r.Results.find(x => x.grid === '1')).filter(Boolean);
  const conv = rcs.filter(r => r.Results[0]?.grid === '1').length;
  const champ = dsl[0];
  h += '<p class="sub">' + rcs.length + ' of ' + sched.length + ' races run' + (champ ? ' · ' + (rcs.length >= sched.length ? 'Champion: ' : 'Leader: ') + esc(dname(champ.Driver)) : '') + '</p>';
  h += '<div class="grid g4">' + tile('Races', rcs.length, sched.length > rcs.length ? (sched.length - rcs.length) + ' to go' : 'complete') +
    tile('Winners', uniq(rcs.map(r => r.Results[0].Driver.driverId)).length, 'different drivers') +
    tile(abbr('Conversion', 'Pole to win'), (poles.length ? Math.round(conv / rcs.length * 100) : 0) + '%', conv + ' of ' + rcs.length + ' races') +
    tile('Avg winner start', (sum(rcs.map(r => +r.Results[0].grid || 0)) / rcs.length).toFixed(1), 'grid position') + '</div>';
  const tcS = titleCalc(y, sched, rcs, prog, dsl), tcH = tcS ? titleSection(tcS, prog) : '';
  if (tcH) h += sec('calc', tcS.live && tcS.alive.length > 1 ? 'Title calculator' : 'How the title was won', 'trophy', tcH);
  h += sec('title', 'Title fight', 'line', '<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:6px"><span class="small muted">Top 10 by points, round by round. Tap a dot for the race.</span>' + seg('sp', [['pts', 'Points'], ['rank', 'Positions']], 'pts') + '</div><div id="spc">' + progressChart(prog, rcs.length, 'pts', rcs, 10) + '</div>' +
    collapsible('Points include sprints.', 'Some older seasons only counted a driver’s best results, so these running totals can differ from the official standings in the table below.') + '</div>');
  const podiums = id => rcs.filter(r => r.Results.slice(0, 3).some(x => x.Driver.driverId === id)).length;
  const polesOf = id => rcs.filter(r => r.Results.some(x => x.grid === '1' && x.Driver.driverId === id)).length;
  h += sec('drivers', 'Drivers’ championship', 'helmet', '<div class="card">' + table([
    { k: 'pos', label: abbr('Pos'), n: 1, val: r => +r.position, fmt: r => r.position },
    { k: 'nm', label: 'Driver', cls: 'nm', fmt: r => sw(tc(r.Constructors?.[0])) + dlink(r.Driver), val: r => r.Driver.familyName },
    { k: 'team', label: 'Team', cls: 'nm hide-m', fmt: r => esc((r.Constructors || []).map(c => c.name).join(' / ')), val: r => r.Constructors?.[0]?.name },
    { k: 'w', label: 'Wins', n: 1, val: r => +r.wins, fmt: r => r.wins },
    { k: 'pod', label: abbr('Podium', 'Pod'), n: 1, val: r => podiums(r.Driver.driverId), fmt: r => podiums(r.Driver.driverId) },
    { k: 'pl', label: abbr('Pole', 'Poles'), n: 1, val: r => polesOf(r.Driver.driverId), fmt: r => polesOf(r.Driver.driverId) },
    { k: 'pts', label: abbr('Pts'), n: 1, val: r => num(r.points), fmt: r => '<b>' + fmtPts(r.points) + '</b>' }
  ], dsl, { sort: 'pos', dir: 1 }) + '</div>');
  if (csl.length) h += sec('teams', 'Constructors’ championship', 'car', '<div class="card">' + chart('hbar', { items: csl.map(c => ({ label: c.Constructor.name, value: num(c.points), color: tc(c.Constructor), href: '#/team/' + c.Constructor.constructorId, tip: c.Constructor.name + ': ' + fmtPts(c.points) + ' pts' })), fmt: v => fmtPts(v) }) +
    table([{ k: 'pos', label: abbr('Pos'), n: 1, val: r => +r.position, fmt: r => r.position }, { k: 'nm', label: 'Team', cls: 'nm', fmt: r => sw(tc(r.Constructor)) + clink(r.Constructor), val: r => r.Constructor.name }, { k: 'w', label: 'Wins', n: 1, val: r => +r.wins, fmt: r => r.wins }, { k: 'pts', label: abbr('Pts'), n: 1, val: r => num(r.points), fmt: r => '<b>' + fmtPts(r.points) + '</b>' }], csl, { sort: 'pos', dir: 1 }) + '</div>');
  const futureR = sched.filter(r => raceDate(r).getTime() > Date.now());
  h += sec('calendar', 'Calendar and winners', 'cal', (futureR.length ? '<div class="card">' + calButtons('season' + y, futureR, { label: 'Add the ' + y + ' season', name: 'F1 ' + y, racesOnly: true }) + '</div>' : '') + calendar(sched, rcs));
  const wd = Object.entries(groupBy(rcs, r => r.Results[0].Driver.driverId)).map(([id, a]) => ({ id, n: a.length, D: a[0].Results[0].Driver, C: a[a.length - 1].Results[0].Constructor })).sort(by(x => -x.n));
  const wt = Object.entries(groupBy(rcs, r => r.Results[0].Constructor.constructorId)).map(([id, a]) => ({ id, n: a.length, C: a[0].Results[0].Constructor })).sort(by(x => -x.n));
  h += sec('winners', 'Winners', 'trophy', '<div class="grid g2"><div class="card"><div class="cardtitle">Wins by driver</div>' + chart('hbar', { items: wd.map(w => ({ label: dlast(w.D), value: w.n, color: tc(w.C), href: '#/driver/' + w.id, tip: dname(w.D) + ': ' + w.n + ' wins' })) }) + '</div><div class="card"><div class="cardtitle">Wins by team</div>' + chart('donut', { parts: wt.map(w => ({ label: w.C.name, value: w.n, color: tc(w.C), href: '#/team/' + w.id })), center: rcs.length, sub: 'races' }) + '</div></div>');
  /* results grid */
  const order = dsl.length ? dsl.map(s => s.Driver.driverId) : Object.keys(prog);
  const rows = order.filter(id => prog[id]).map(id => ({
    label: dname(prog[id].D), short: dshort(prog[id].D), href: '#/driver/' + id,
    cells: rcs.map(r => {
      const x = r.Results.find(z => z.Driver.driverId === id); if (!x) return null;
      const fin = /^\d+$/.test(x.positionText);
      return { color: posColour(+x.position, fin), text: fin ? x.position : (x.positionText === 'R' ? 'R' : x.positionText), tip: shortRace(r) + ': ' + (fin ? ordinal(x.position) : x.status) + ' (from ' + (x.grid === '0' ? 'pit lane' : ordinal(x.grid)) + ')', href: raceHref(r) };
    })
  }));
  h += sec('grid', 'Results grid', 'grid', '<div class="card">' + chart('heat', { rows, cols: rcs.map(r => String(r.round)) }) + '<p class="explain">Each square is a race finish. Gold, silver and bronze for the podium, green through the points, red-brown outside them, grey for ' + abbr('DNF', 'retirements') + '.</p></div>');
  if (y > 1950) { const lu = await lineupSection(y, rcs); if (stale(tok)) return; h += lu; }
  SEAS = { prog, rcs };
  return h;
}, 'season');
/* regular drivers per team: anyone with at least a third of the rounds (min 2) for that team */
function lineupOf(rcs) {
  const cnt = new Map();
  rcs.forEach(r => r.Results.forEach(x => { const k = x.Constructor.constructorId + '|' + x.Driver.driverId, e = cnt.get(k) || { C: x.Constructor, D: x.Driver, n: 0, last: 0 }; e.n++; e.last = +r.round; cnt.set(k, e); }));
  const min = Math.max(2, Math.ceil(rcs.length / 3)), teams = new Map(), drv = new Map();
  [...cnt.values()].sort(by(e => -e.n)).forEach(e => {
    if (e.n < min) return;
    const t = teams.get(e.C.constructorId) || { C: e.C, D: [] }; t.D.push(e); teams.set(e.C.constructorId, t);
    const d = drv.get(e.D.driverId); if (!d || e.last > d.last) drv.set(e.D.driverId, e);
  });
  return { teams, drv };
}
let QV = null;
async function lineupSection(y, rcs) {
  if (!rcs.length) return '';
  const prevR = await seasonResults(y - 1).catch(() => []); if (!prevR.length) return '';
  const A = lineupOf(prevR), B = lineupOf(rcs);
  /* who in this year's line-up had raced before? */
  const newIds = [...B.drv.keys()].filter(id => !A.drv.has(id));
  const hist = await Promise.all(newIds.map(id => J('drivers/' + id + '/seasons.json').then(t => (t.Seasons || []).map(s => +s.season).filter(v => v < y)).catch(() => [])));
  const before = new Map(newIds.map((id, i) => [id, hist[i]]));
  let same = 0, moved = 0, rookies = 0, back = 0; const kOf = new Map();
  const tag = e => {
    const id = e.D.driverId, a = A.drv.get(id);
    if (a && a.C.constructorId === e.C.constructorId) { same++; kOf.set(id, 'same'); return ''; }
    if (a) { moved++; kOf.set(id, 'moved'); return '<em class="lu-t mv">from ' + esc(a.C.name) + '</em>'; }
    const b = before.get(id) || [];
    if (!b.length) { rookies++; kOf.set(id, 'rookie'); return '<em class="lu-t rk">rookie</em>'; }
    back++; kOf.set(id, 'back'); const last = Math.max(...b); return '<em class="lu-t bk">' + (last === y - 1 ? 'full-time after standing in' : 'back, last raced ' + last) + '</em>';
  };
  const chip = (e, t, k) => '<a class="lu-d" data-k="' + k + '" href="#/driver/' + e.D.driverId + '">' + esc(dname(e.D)) + (t || '') + '</a>';
  const left = [...A.drv.values()].filter(e => !B.drv.has(e.D.driverId));
  const ids = uniq([...B.teams.keys(), ...A.teams.keys()]);
  const rows = ids.map(cid => {
    const a = A.teams.get(cid), b = B.teams.get(cid), C = (b || a).C;
    return '<div class="lu-r" style="--tc:' + tcYear(cid, y) + '"><div class="lu-team">' + clink(C) + '</div>' +
      '<div class="lu-c">' + (a ? a.D.map(e => chip(e, B.drv.get(e.D.driverId)?.C.constructorId === cid ? '' : '<em class="lu-t out">' + (B.drv.has(e.D.driverId) ? 'to ' + esc(B.drv.get(e.D.driverId).C.name) : 'left') + '</em>', B.drv.has(e.D.driverId) ? (B.drv.get(e.D.driverId).C.constructorId === cid ? 'same' : 'moved') : 'left')).join('') : '<span class="muted small">New team</span>') + '</div>' +
      '<div class="lu-c">' + (b ? b.D.map(e => { const t = tag(e); return chip(e, t, kOf.get(e.D.driverId)); }).join('') : '<span class="muted small">Gone</span>') + '</div></div>';
  }).join('');
  const out = left.filter(e => true).length;
  return sec('lineup', 'Line-up changes', 'swap', '<div class="grid g4 lu-tiles" style="margin-bottom:12px">' + [['same', tile('Same team', same)], ['moved', tile('Changed team', moved)], ['rookie back', tile('Rookies', rookies, back ? back + ' more new to a full-time seat' : '')], ['left', tile('Left', out, 'raced in ' + (y - 1) + ', not in ' + y)]].map(x => '<div class="lu-tl" tabindex="0" role="button" data-f="' + x[0] + '" title="Show these drivers in the table">' + x[1] + '</div>').join('') + '</div>' +
    '<div class="card lu"><div class="lu-r lu-h"><div>Team</div><div>' + (y - 1) + '</div><div>' + y + '</div></div>' + rows +
    '<p class="explain">Regular drivers only: anyone who started at least a third of the races for that team. Stand-ins are left out.</p></div>');
}
ROUTES[ROUTES.length - 1].fn.after = main => {
  const s = $('#ysel'); if (s) s.onchange = () => location.hash = '#/season/' + s.value;
  if (!SEAS) return;
  if ($('#drivers') && $('#teams')) { $('#drivers').classList.add('half'); $('#teams').classList.add('half'); }
  setChips([['calc', 'Title maths'], ['title', 'Title fight'], ['drivers', 'Drivers'], ['teams', 'Teams'], ['calendar', 'Calendar'], ['winners', 'Winners'], ['grid', 'Results grid'], ['lineup', 'Line-ups']].filter(([id]) => document.getElementById(id)));
  const lu = $('#lineup .lu'); if (lu) {
    let pin = null;
    const show = f => { lu.classList.toggle('hl', !!f); lu.querySelectorAll('a.lu-d').forEach(a => a.classList.toggle('on', !!f && f.split(' ').includes(a.dataset.k))); document.querySelectorAll('.lu-tl').forEach(t => t.classList.toggle('sel', !!f && t.dataset.f === f)); };
    document.querySelectorAll('.lu-tl').forEach(t => {
      const f = t.dataset.f;
      t.addEventListener('mouseenter', () => { if (!pin) show(f); });
      t.addEventListener('mouseleave', () => { if (!pin) show(null); });
      t.addEventListener('focus', () => { if (!pin) show(f); });
      t.addEventListener('blur', () => { if (!pin) show(null); });
      const go = () => { tick(); pin = pin === f ? null : f; show(pin); if (pin) { const r = lu.getBoundingClientRect(); if (r.top > innerHeight * .7 || r.bottom < 80) lu.scrollIntoView({ block: 'center', behavior: 'smooth' }); } };
      t.addEventListener('click', go);
      t.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
  }
  onSeg(main, 'sp', v => { $('#spc').innerHTML = progressChart(SEAS.prog, SEAS.rcs.length, v, SEAS.rcs, 10); drawCharts($('#spc')); });
};
function calendar(sched, rcs) {
  const res = new Map(rcs.map(r => [r.round, r])), now = Date.now();
  const nx = sched.find(r => raceDate(r).getTime() > now);
  return '<div class="cal">' + sched.map(r => {
    const R = res.get(r.round), w = R?.Results?.[0], d = raceDate(r);
    return '<a href="' + raceHref(r) + '" class="' + (nx && nx.round === r.round ? 'next' : '') + '" style="--tc:' + (w ? tc(w.Constructor) : 'var(--line)') + '"><div class="r">Round ' + r.round + ' · ' + d.getDate() + ' ' + MON[d.getMonth()] + '</div><b>' + esc(shortRace(r)) + '</b><span>' + (w ? '🏁 ' + esc(dname(w.Driver)) : (nx && nx.round === r.round ? 'Up next' : 'To come')) + '</span></a>';
  }).join('') + '</div>';
}

/* ---------- RACE ---------- */
let RACE = null;
route(/^\/race\/(\d{4})\/(\d+)$/, async ([ys, rs], q, tok) => {
  if (!CUR) await loadCurrent();
  const y = +ys, rd = +rs;
  const [rr, qr, sr] = await Promise.all([races(y + '/' + rd + '/results.json', { single: true }), races(y + '/' + rd + '/qualifying.json', { single: true }), y >= 2021 ? races(y + '/' + rd + '/sprint.json', { single: true }) : Promise.resolve([]), trackMaps()]);
  if (stale(tok)) return;
  let race = rr[0];
  const sched = race ? null : (await races(y + '.json', { single: true })).find(r => +r.round === rd);
  const info = race || qr[0] || sched;
  if (!info) return '<h1 class="page">Race not found</h1><p class="sub">There’s no round ' + rd + ' in ' + y + '.</p>';
  const C = info.Circuit, d = raceDate(info);
  ERA = y; const tm = mapFor(C);
  let h = xhero({ cls: 'race', eyebrow: icon('flag', '', 13) + ' Round ' + rd + ' · ' + fmtDate(d) + (info.time ? ', ' + fmtTime(d) + ' your time' : ''), title: '<small>' + y + ' </small>' + esc(info.raceName.replace(/ Grand Prix$/, ' GP')),
    sub: '<a href="#/track/' + C.circuitId + '">' + esc(C.circuitName) + '</a>, ' + esc(C.Location.locality) + ', ' + esc(C.Location.country), art: tm ? '<div class="hart">' + trackArt(tm, { col: '#fff', sw: 12, draw: true }) + '</div>' : '' });
  const secs = [];
  if (!race) {
    h += '<div class="card"><b>This race hasn’t been run yet.</b><p class="small muted">Results appear here a little while after the chequered flag.</p><a class="btn" href="#/track/' + C.circuitId + '">' + icon('track', '', 16) + ' Past winners at this track</a></div>';
    if (d.getTime() > Date.now()) h += countdownBlock(info) + '<div class="grid g2 nxextra"><div>' + wxBox(info) + '</div><div class="card">' + calButtons('race', [info], { label: 'Add this weekend', name: 'F1 ' + shortRace(info) }) + '</div></div>';
  } else {
    const R = race.Results, fin = x => /^\d+$/.test(x.positionText), n = R.length;
    const fl = R.find(x => x.FastestLap?.rank === '1');
    const pod = [R[1], R[0], R[2]].filter(Boolean);
    setTheme(R[0].Constructor.constructorId, y);
    h += '<div class="hero"><div class="when">' + esc(R[0].Time?.time ? 'Won in ' + R[0].Time.time + ' over ' + R[0].laps + ' laps' : R[0].laps + ' laps') + '</div>' + podiumBlocks(R) + '</div>';
    const gained = R.filter(x => fin(x) && +x.grid > 0).map(x => ({ x, g: +x.grid - +x.position })).sort(by(o => -o.g))[0];
    h += '<div class="grid g4">' + tile(abbr('Pole'), esc(dlast(R.find(x => x.grid === '1')?.Driver) || '—'), (R.find(x => x.grid === '1')?.position ? 'finished ' + ordinal(R.find(x => x.grid === '1').position) : '')) +
      tile(abbr('Fastest lap'), fl ? esc(fl.FastestLap.Time?.time || '') : '—', fl ? esc(dname(fl.Driver)) + ', lap ' + fl.FastestLap.lap : 'not recorded before 2004') +
      tile('Finishers', R.filter(fin).length + '<small>/' + n + '</small>', R.filter(x => !fin(x)).length + ' didn’t finish') +
      tile('Biggest climb', gained && gained.g > 0 ? '+' + gained.g : '—', gained && gained.g > 0 ? esc(dname(gained.x.Driver)) + ', ' + ordinal(gained.x.grid) + ' to ' + ordinal(gained.x.position) : '') + '</div>';
    h += '<div id="lablinks" class="jumps"></div>';
    h += jumpTiles([['result', 'Result', 'flag'], ['gained', 'Places gained', 'swap'], ['quali', 'Qualifying', 'timer'], ['laps', 'Fastest laps', 'bolt'], ['pits', 'Pit stops', 'pit'], ['lbl', 'Lap by lap', 'line']].concat(y >= 2023 ? [['tyres', 'Tyres', 'tyre']] : []).concat(sr[0] ? [['sprint', 'Sprint', 'flag']] : []));
    h += sec('result', 'Race result', 'flag', '<div class="card">' + table([
      { k: 'pos', label: abbr('Pos'), n: 1, val: r => fin(r) ? +r.position : 99 + +r.position, fmt: r => fin(r) ? r.position : esc(r.positionText) },
      { k: 'nm', label: 'Driver', cls: 'nm', val: r => r.Driver.familyName, fmt: r => sw(tc(r.Constructor)) + dlink(r.Driver) + (r.FastestLap?.rank === '1' ? ' <span title="Fastest lap" style="color:#8B5CF6">⚡</span>' : '') },
      { k: 'team', label: 'Team', cls: 'nm hide-m', val: r => r.Constructor.name, fmt: r => esc(r.Constructor.name) },
      { k: 'grid', label: abbr('Grid'), n: 1, val: r => +r.grid || 99, fmt: r => r.grid === '0' ? 'Pit' : r.grid },
      { k: 'pm', label: abbr('+/−'), n: 1, val: r => fin(r) && +r.grid ? +r.grid - +r.position : null, fmt: r => fin(r) && +r.grid ? moveBadge(+r.grid - +r.position) : '' },
      { k: 'laps', label: abbr('Laps'), n: 1, val: r => +r.laps, fmt: r => r.laps },
      { k: 'time', label: 'Time / status', val: r => r.Time?.millis ? +r.Time.millis : 1e12 - +r.laps, fmt: r => esc(r.Time?.time || r.status) },
      { k: 'pts', label: abbr('Pts'), n: 1, val: r => num(r.points), fmt: r => fmtPts(r.points) }
    ], R, { sort: 'pos', dir: 1 }) + '</div>');
    secs.push(['result', 'Result']);
    if (y >= 1982) { h += sec('wp', 'Win probability', 'line', '<div id="wpbox">' + loading('Working out the odds…') + '</div>'); secs.push(['wp', 'Win probability']); }
    const gr = R.filter(x => fin(x));
    h += sec('gained', 'Places gained and lost', 'swap', '<div class="card">' + chart('dumbbell', {
      min: 1, max: n, lowerBetter: true, tfmt: v => ordinal(v),
      rows: gr.map(x => { const g = +x.grid || n; return { label: dlast(x.Driver), a: g, b: +x.position, note: g - +x.position ? (g - +x.position > 0 ? '+' : '−') + Math.abs(g - +x.position) : '', tip: dname(x.Driver) + ': ' + (x.grid === '0' ? 'pit lane' : ordinal(x.grid)) + ' → ' + ordinal(x.position), href: '#/driver/' + x.Driver.driverId }; })
    }) + '<div class="legend"><span><i style="--c:var(--cmp);width:9px;height:9px;border-radius:50%"></i>Start</span><span><i style="--c:var(--good);width:9px;height:9px;border-radius:50%"></i>Finish (gained)</span><span><i style="--c:var(--red);width:9px;height:9px;border-radius:50%"></i>Finish (lost)</span></div></div>');
    secs.push(['gained', 'Places gained']);
    /* fastest laps */
    const fls = R.filter(x => x.FastestLap?.Time?.time).map(x => ({ x, s: lapSecs(x.FastestLap.Time.time) })).filter(o => o.s).sort(by(o => o.s));
    h += sec('laps', 'Fastest laps', 'bolt', fls.length ? '<div class="card"><div class="cardtitle">Best lap, gap to fastest</div>' + chart('hbar', { items: fls.map((o, i) => ({ label: dlast(o.x.Driver), value: i ? o.s - fls[0].s : 0.001, color: i ? tc(o.x.Constructor) : 'var(--red)', bold: !i, tip: dname(o.x.Driver) + ': ' + o.x.FastestLap.Time.time + ' on lap ' + o.x.FastestLap.lap + (o.x.FastestLap.AverageSpeed ? ' (' + o.x.FastestLap.AverageSpeed.speed + ' kph)' : ''), href: '#/driver/' + o.x.Driver.driverId })), fmt: (v, it) => it.bold ? fls[0].x.FastestLap.Time.time : '+' + v.toFixed(3) }) + '</div>' : '<div class="card empty">Lap-by-lap fastest laps are only recorded from 2004.</div>');
    secs.push(['laps', 'Fastest laps']);
  }
  /* qualifying */
  const Q = qr[0]?.QualifyingResults || [];
  if (Q.length || race) {
    let qh = '';
    if (!Q.length) qh = '<div class="card empty">No qualifying times recorded for this race' + (y < 2003 ? ' (they’re patchy before 2003).' : '.') + '</div>';
    else {
      const best = x => Math.min(...[x.Q1, x.Q2, x.Q3].map(lapSecs).filter(v => v));
      const pole = best(Q[0]);
      const qs = Q.map(x => ({ x, b: best(x) })).filter(o => isFinite(o.b));
      const gapItems = qs.map((o, i) => ({ code: dshort(o.x.Driver), color: tc(o.x.Constructor), gap: i ? Math.max(0.001, o.b - pole) : 0, text: i ? '+' + (o.b - pole).toFixed(3) : fmtLap(pole), href: '#/driver/' + o.x.Driver.driverId, tip: dname(o.x.Driver) + ' (' + o.x.Constructor.name + '): qualified ' + ordinal(o.x.position) + ', best ' + fmtLap(o.b) + (i ? ', ' + (o.b - pole).toFixed(3) + ' off pole' : '') }));
      const barSpec = { items: qs.map((o, i) => ({ label: dlast(o.x.Driver), value: i ? Math.max(0.001, o.b - pole) : 0.001, bold: !i, color: i ? tc(o.x.Constructor) : 'var(--red)', tip: dname(o.x.Driver) + ': qualified ' + ordinal(o.x.position) + ', best ' + fmtLap(o.b) })), fmt: (v, it) => it.bold ? fmtLap(pole) : '+' + v.toFixed(3) };
      QV = { gapItems, barSpec };
      qh = '<div class="card"><div class="row" style="justify-content:flex-end;margin-bottom:6px">' + seg('qv', [['map', 'Gap map'], ['bars', 'Bars']], 'map') + '</div><div id="qvc">' + chart('qgap', { items: gapItems }, 'Qualifying gaps to pole for the whole grid')  + '</div>' +
        '<p class="explain">Gap from each driver’s best lap in any session to the ' + abbr('Pole time', 'pole time') + '. Cars sit where they would on a straight, so the further down, the further off pole.</p>' + table([
          { k: 'pos', label: abbr('Pos'), n: 1, val: r => +r.position, fmt: r => r.position },
          { k: 'nm', label: 'Driver', cls: 'nm', val: r => r.Driver.familyName, fmt: r => sw(tc(r.Constructor)) + dlink(r.Driver) },
          { k: 'q1', label: abbr('Q1'), n: 1, val: r => lapSecs(r.Q1), fmt: r => esc(r.Q1 || '') },
          { k: 'q2', label: abbr('Q2'), n: 1, val: r => lapSecs(r.Q2), fmt: r => esc(r.Q2 || '') },
          { k: 'q3', label: abbr('Q3'), n: 1, val: r => lapSecs(r.Q3), fmt: r => esc(r.Q3 || '') },
          { k: 'gap', label: abbr('Gap'), n: 1, val: r => best(r) - pole, fmt: r => isFinite(best(r)) ? (best(r) === pole ? '—' : '+' + (best(r) - pole).toFixed(3)) : '' }
        ], Q, { sort: 'pos', dir: 1 }) + '</div>';
    }
    h += sec('quali', 'Qualifying', 'timer', qh); secs.push(['quali', 'Qualifying']);
  }
  if (race) {
    h += sec('pits', 'Pit stops', 'pit', y >= 2011 ? '<div id="pitbox">' + loading('Loading pit stops…') + '</div>' : '<div class="card empty">Pit stop data starts in 2011.</div>'); secs.push(['pits', 'Pit stops']);
    h += sec('lbl', 'Lap by lap', 'line', y >= 1982 ? '<div class="card" id="lblbox"><p class="small muted">Every driver’s position and lap time, lap by lap.</p><button class="btn pri" id="lblgo">' + icon('line', '', 16) + ' Load lap-by-lap charts</button></div>' : '<div class="card empty">Lap-by-lap timing starts in 1982.</div>'); secs.push(['lbl', 'Lap by lap']);
    if (y >= 2023) { h += sec('tyres', 'Tyre strategy', 'tyre', '<div class="card" id="tyrebox"><p class="small muted">Tyre stints from OpenF1.</p><button class="btn pri" id="tyrego">' + icon('tyre', '', 16) + ' Load tyre strategy</button></div>'); secs.push(['tyres', 'Tyres']); }
    if (sr[0]) {
      h += sec('sprint', 'Sprint', 'flag', '<div class="card">' + table([
        { k: 'pos', label: abbr('Pos'), n: 1, val: r => +r.position, fmt: r => esc(r.positionText) },
        { k: 'nm', label: 'Driver', cls: 'nm', val: r => r.Driver.familyName, fmt: r => sw(tc(r.Constructor)) + dlink(r.Driver) },
        { k: 'grid', label: abbr('Grid'), n: 1, val: r => +r.grid }, { k: 'time', label: 'Time / status', fmt: r => esc(r.Time?.time || r.status) },
        { k: 'pts', label: abbr('Pts'), n: 1, val: r => num(r.points), fmt: r => fmtPts(r.points) }], sr[0].SprintResults || [], { sort: 'pos', dir: 1 }) + '</div>'); secs.push(['sprint', 'Sprint']);
    }
  }
  /* prev / next */
  const prev = rd > 1 ? '#/race/' + y + '/' + (rd - 1) : (y > 1950 ? '#/season/' + (y - 1) : null);
  h += '<div class="endactions">' + (prev ? '<a class="btn" href="' + prev + '">‹ Previous race</a>' : '<span></span>') + '<a class="btn" href="#/season/' + y + '">' + y + ' season</a><a class="btn" href="#/race/' + y + '/' + (rd + 1) + '">Next race ›</a></div>';
  RACE = { y, rd, race, secs };
  return h;
}, 'season');
ROUTES[ROUTES.length - 1].fn.after = main => {
  if (!RACE || !RACE.race) return;
  setChips(RACE.secs);
  const { y, rd, race } = RACE, tok = Router.token;
  if (y >= 2011) loadPits(y, rd, race, tok);
  loadWP(y, rd, race, tok); labLinks(y, rd);
  const lb = $('#lblgo'); if (lb) lb.onclick = () => loadLaps(y, rd, race, tok);
  const tb = $('#tyrego'); if (tb) tb.onclick = () => loadTyres(race, tok);
  if (QV && $('#qvc')) onSeg(main, 'qv', v => { $('#qvc').innerHTML = v === 'map' ? chart('qgap', { items: QV.gapItems }, 'Qualifying gaps to pole for the whole grid') : chart('hbar', QV.barSpec, 'Gap to pole'); drawCharts($('#qvc')); });
};
async function loadPits(y, rd, race, tok) {
  const box = $('#pitbox'); if (!box) return;
  try {
    const ps = (await races(y + '/' + rd + '/pitstops.json'))[0]?.PitStops || [];
    if (stale(tok)) return;
    if (!ps.length) { box.innerHTML = '<div class="card empty">No pit stops recorded for this race.</div>'; return; }
    const byD = groupBy(ps, p => p.driverId), info = new Map(race.Results.map(x => [x.Driver.driverId, x]));
    const rows = Object.entries(byD).map(([id, a]) => ({ id, x: info.get(id), n: a.length, tot: sum(a.map(p => lapSecs(p.duration) || 0)), best: Math.min(...a.map(p => lapSecs(p.duration) || 999)), laps: a.map(p => p.lap).join(', ') })).filter(r => r.x).sort(by(r => r.tot));
    box.innerHTML = '<div class="card"><div class="cardtitle">Total time in the pit lane</div>' + chart('hbar', { items: rows.map(r => ({ label: dlast(r.x.Driver), value: r.tot, color: tc(r.x.Constructor), tip: dname(r.x.Driver) + ': ' + r.n + ' stop' + (r.n > 1 ? 's' : '') + ' (laps ' + r.laps + '), ' + r.tot.toFixed(1) + 's in total', href: '#/driver/' + r.id })), fmt: v => v.toFixed(1) + 's' }) +
      '<p class="explain">' + abbr('Pit stop', 'Pit stop') + ' times are the whole trip down the pit lane, not just the time stationary.</p>' +
      table([{ k: 'nm', label: 'Driver', cls: 'nm', val: r => r.x.Driver.familyName, fmt: r => sw(tc(r.x.Constructor)) + dlink(r.x.Driver) }, { k: 'n', label: 'Stops', n: 1 }, { k: 'laps', label: 'On laps', nosort: 1 }, { k: 'best', label: 'Quickest', n: 1, fmt: r => r.best.toFixed(3) + 's' }, { k: 'tot', label: 'Total', n: 1, fmt: r => r.tot.toFixed(3) + 's' }], rows, { sort: 'tot', dir: 1 }) + '</div>';
    drawCharts(box);
  } catch (e) { box.innerHTML = errBox(e); }
}
let LAPS = null;
async function loadLaps(y, rd, race, tok) {
  const box = $('#lblbox');
  box.innerHTML = '<p class="small muted">Loading laps… <span id="lp">0%</span></p><div class="progress"><i id="lpb"></i></div>';
  try {
    const lr = await races(y + '/' + rd + '/laps.json', { onPage: (i, n) => { const p = Math.round(i / n * 100); $('#lp') && ($('#lp').textContent = p + '%'); $('#lpb') && ($('#lpb').style.width = p + '%'); } });
    if (stale(tok)) return;
    const laps = lr[0]?.Laps || [];
    if (!laps.length) { box.innerHTML = '<div class="empty">No lap-by-lap data for this race.</div>'; return; }
    const info = new Map(race.Results.map(x => [x.Driver.driverId, x]));
    const D = {}; laps.forEach(l => l.Timings.forEach(t => { (D[t.driverId] = D[t.driverId] || []).push([+l.number, +t.position, lapSecs(t.time)]); }));
    LAPS = { D, info, sel: race.Results[0].Driver.driverId, cmp: race.Results[1]?.Driver.driverId, n: laps.length, mode: 'pos' };
    const opts = race.Results.filter(x => D[x.Driver.driverId]).map(x => '<option value="' + x.Driver.driverId + '">' + esc(dname(x.Driver)) + '</option>').join('');
    box.innerHTML = '<div class="row" style="margin-bottom:8px"><label class="small">Driver <select id="lsel">' + opts + '</select></label><label class="small">alongside <select id="lcmp"><option value="">nobody</option>' + opts + '</select></label>' + seg('lm', [['pos', 'Positions'], ['time', 'Lap times']], 'pos') + '</div><div id="lchart"></div><div id="lleg"></div>';
    $('#lsel').value = LAPS.sel; $('#lcmp').value = LAPS.cmp || '';
    $('#lsel').onchange = e => { LAPS.sel = e.target.value; drawLaps(); };
    $('#lcmp').onchange = e => { LAPS.cmp = e.target.value; drawLaps(); };
    onSeg(box, 'lm', v => { LAPS.mode = v; drawLaps(); });
    drawLaps();
  } catch (e) { box.innerHTML = errBox(e); }
}
function drawLaps() {
  const L = LAPS, name = id => (mobile() ? dshort(L.info.get(id)?.Driver) : dlast(L.info.get(id)?.Driver)) || id;
  let series;
  if (L.mode === 'pos') {
    series = Object.entries(L.D).map(([id, pts]) => ({ name: name(id), label: id === L.sel || id === L.cmp ? name(id) : false, color: id === L.sel ? 'var(--red)' : id === L.cmp ? 'var(--cmp)' : 'var(--line)', bold: id === L.sel, w: id === L.sel ? 3.5 : id === L.cmp ? 3 : 1.5, dots: false, pts: pts.map(p => [p[0], p[1], name(id) + ', lap ' + p[0] + ': ' + ordinal(p[1])]) }));
    series.sort((a, b) => (a.color === 'var(--line)' ? 0 : 1) - (b.color === 'var(--line)' ? 0 : 1));
    $('#lchart').innerHTML = chart('line', { series, invert: true, yMin: 1, yMax: Object.keys(L.D).length, yTicks: [1, 5, 10, 15, 20].filter(v => v <= Object.keys(L.D).length), endLabels: true, xMin: 1, xMax: L.n, alt: 'Position by lap' });
  } else {
    const ids = [L.sel, L.cmp].filter(Boolean);
    const allT = ids.flatMap(id => L.D[id].map(p => p[2]).filter(Boolean)).sort((a, b) => a - b);
    const med = allT[Math.floor(allT.length / 2)] || 0, cap = med * 1.12;
    series = ids.map(id => ({ name: name(id), label: name(id), color: id === L.sel ? 'var(--red)' : 'var(--cmp)', bold: id === L.sel, dots: true, pts: L.D[id].map(p => [p[0], p[2] && p[2] <= cap ? p[2] : null, name(id) + ', lap ' + p[0] + ': ' + fmtLap(p[2])]) }));
    $('#lchart').innerHTML = chart('line', { series, yFmt: v => fmtLap(v, 1), yW: 54, endLabels: true, pad: .05, alt: 'Lap times' });
    $('#lleg').innerHTML = '<p class="explain">Slow laps (safety cars, pit stops, the first lap) are left out so the racing pace is easier to read.</p>';
  }
  if (L.mode === 'pos') $('#lleg').innerHTML = legend([[name(L.sel), 'var(--red)']].concat(L.cmp ? [[name(L.cmp), 'var(--cmp)']] : []).concat([['Everyone else', 'var(--line)']]));
  drawCharts($('#lblbox'));
}
const TYRE = { SOFT: '#E8384F', MEDIUM: '#F5C400', HARD: '#E6E8EB', INTERMEDIATE: '#3BAA3B', WET: '#2F6FD6' };
async function loadTyres(race, tok) {
  const box = $('#tyrebox'); box.innerHTML = loading('Loading tyre stints…');
  try {
    const s = await of1Session(race); if (!s) { box.innerHTML = '<div class="empty">OpenF1 doesn’t have this race yet.</div>'; return; }
    const ttl = +race.season < CUR ? 30 * DAYMS : HOUR;
    const st = await OF('stints?session_key=' + s.session_key, ttl);
    if (stale(tok)) return;
    const byN = groupBy(st, x => x.driver_number);
    const rows = race.Results.filter(x => byN[x.number]).map(x => ({ label: dshort(x.Driver), color: tc(x.Constructor), segs: byN[x.number].sort(by(z => z.stint_number)).map(z => ({ from: (z.lap_start || 1) - 1, to: z.lap_end || z.lap_start, color: TYRE[(z.compound || '').toUpperCase()] || '#999', tip: dname(x.Driver) + ': ' + (z.compound || '?').toLowerCase() + ', laps ' + z.lap_start + '–' + z.lap_end + (z.tyre_age_at_start ? ' (' + z.tyre_age_at_start + ' laps old at the start)' : '') })) }));
    if (!rows.length) { box.innerHTML = '<div class="empty">No tyre data for this race.</div>'; return; }
    box.innerHTML = chart('stints', { rows, max: +race.Results[0].laps }) + legend(Object.entries(TYRE).map(([k, c]) => [k[0] + k.slice(1).toLowerCase(), c])) + '<p class="explain">Each bar is a ' + abbr('Stint', 'stint') + ', in finishing order. Tap a bar for details.</p>';
    drawCharts(box);
  } catch (e) { box.innerHTML = errBox(e); }
}
