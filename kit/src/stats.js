/* ===== Driver and team analysis, built from the self-hosted results (data/core.json) ===== */

/* Broad reason for a race that didn't end with the chequered flag. Order matters: the first match wins. */
const XS_CATS = [
  ['Crash', '#E0613A', /accident|collision|spun off|damage|debris|fatal/i],
  ['Driver', '#8E6CC7', /unwell|illness|injur|physical/i],
  ['Fuel', '#D9A520', /fuel|refuel/i],
  ['Tyres and wheels', '#4F9BD9', /tyre|puncture|wheel/i],
  ['Gearbox and drivetrain', '#2FA58C', /gearbox|transmission|clutch|driveshaft|halfshaft|differential|cv joint|axle|drivetrain|launch control/i],
  ['Engine and power', '#C2410C', /engine|power|ers|turbo|supercharger|battery|alternator|ignition|spark|magneto|distributor|injection|crankshaft|cooling|overheating|radiator|oil|water|exhaust|throttle|fire|pneumatic/i],
  ['Other mechanical', '#6E8CA8', /brake|suspension|steering|hydraulic|electric|electronic|wing|chassis|undertray|track rod|handling|vibration|mechanical|technical|seat|safety belt|safety switch/i],
  ['Disqualified', '#7A1F2B', /disqualified|excluded|underweight/i],
  ['Not classified', '#A58A6A', /not classified|^\+\d+ laps?$/i]
];
const XS_OTHER = ['Other or not given', '#9AA3AD'];
const XS_DNQ = ['Did not qualify', '#B9C0C8'];
function xsCat(st, kind) {
  if (kind === 'dnq') return XS_DNQ[0];
  if (kind === 'dsq') return 'Disqualified';
  for (const [n, , re] of XS_CATS) if (re.test(st)) return n;
  return XS_OTHER[0];
}
const XS_COL = Object.fromEntries(XS_CATS.map(([n, c]) => [n, c]).concat([XS_OTHER, XS_DNQ]));
const XS_KIND = { fin: 'Finished', dnf: 'DNF', dns: 'DNS', dsq: 'DSQ', dnq: 'DNQ' };

/* One row per result: driver, team, race, qualifying, grid, finish, laps and the reason when the race ended early */
let XSD = null;
async function xsData() {
  if (XSD) return XSD;
  const c = await LOCAL.load();
  const rows = [], byRace = [];
  c.res.forEach((rs, i) => {
    if (!rs || !rs.length) return;
    const r = c.R[i], qm = new Map();
    (c.q[i] || []).forEach(z => { if (!qm.has(z[0])) qm.set(z[0], z[3]); });
    const ml = Math.max(0, ...rs.map(z => z[8] || 0)), list = byRace[i] = [];
    rs.forEach(z => {
      const pt = String(z[5] || ''), kind = /^\d+$/.test(pt) ? 'fin' : pt === 'W' ? 'dns' : pt === 'F' ? 'dnq' : pt === 'D' || pt === 'E' ? 'dsq' : 'dnf';
      const st = c.SK[z[15]] || '', g = z[3] > 0 ? z[3] : null, q = qm.has(z[0]) ? qm.get(z[0]) : null;
      const o = { i, y: r[0], rd: r[1], ci: r[2], d: z[0], t: z[1], q, g, qp: q ?? g, f: kind === 'fin' ? +pt : null, o: z[6], pts: z[7] || 0, laps: z[8] || 0, ml, st, kind,
        start: kind !== 'dns' && kind !== 'dnq', cat: kind === 'fin' ? null : xsCat(st, kind) };
      rows.push(o); list.push(o);
    });
  });
  /* teammates: the other cars of the same team in the same race */
  byRace.forEach(list => list && list.forEach(o => { o.mates = list.filter(m => m !== o && m.t === o.t && m.d !== o.d); }));
  const last = rows.length ? rows[rows.length - 1].i : 0;
  XSD = { c, rows, byRace, upTo: c.R[last] };
  return XSD;
}

const xsMean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
const xsPct = (a, b) => b ? a / b * 100 : null;
/* Everything we show for one group of results */
function xsAgg(rows, team) {
  const starts = rows.filter(o => o.start), fin = rows.filter(o => o.kind === 'fin');
  const races = team ? new Set(rows.map(o => o.i)).size : rows.length;
  const nonFin = starts.filter(o => o.kind !== 'fin');
  const a = {
    n: rows.length, races, starts: starts.length,
    q: xsMean(rows.filter(o => o.qp != null).map(o => o.qp)),
    g: xsMean(starts.filter(o => o.g != null).map(o => o.g)),
    f: xsMean(fin.map(o => o.f)),
    o: xsMean(starts.filter(o => o.o != null).map(o => o.o)),
    gain: xsMean(fin.filter(o => o.g != null).map(o => o.g - o.f)),
    fin: fin.length, finRate: xsPct(fin.length, starts.length),
    dnf: rows.filter(o => o.kind === 'dnf').length, dns: rows.filter(o => o.kind === 'dns').length,
    dsq: rows.filter(o => o.kind === 'dsq').length, dnq: rows.filter(o => o.kind === 'dnq').length,
    wins: fin.filter(o => o.f === 1).length, pod: fin.filter(o => o.f <= 3).length,
    ptsFin: rows.filter(o => o.pts > 0).length, poles: starts.filter(o => o.g === 1).length,
    pts: rows.reduce((s, o) => s + o.pts, 0),
    lapsPct: xsPct(starts.reduce((s, o) => s + o.laps, 0), starts.reduce((s, o) => s + o.ml, 0)),
    best: fin.length ? Math.min(...fin.map(o => o.f)) : null, nonFin: nonFin.length
  };
  a.ptsPer = races ? a.pts / races : null;
  a.winRate = xsPct(a.wins, a.starts); a.podRate = xsPct(a.pod, a.starts);
  a.dnfRate = xsPct(a.dnf + a.dsq, a.starts);
  if (!team) {
    let qw = 0, ql = 0, rw = 0, rl = 0;
    rows.forEach(o => (o.mates || []).forEach(m => {
      if (o.qp != null && m.qp != null && o.qp !== m.qp) o.qp < m.qp ? qw++ : ql++;
      if (o.f != null && m.f != null) o.f < m.f ? rw++ : rl++;
    }));
    Object.assign(a, { qw, ql, rw, rl, qh: xsPct(qw, qw + ql), rh: xsPct(rw, rw + rl) });
  }
  return a;
}

/* ---------- formatting ---------- */
const x1 = v => v == null ? '—' : v.toFixed(1);
const xP = v => v == null ? '—' : Math.round(v) + '%';
const xS = v => { if (v == null) return '—'; v = Math.round(v * 10) / 10; return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1); };
/* table() prints r[k] unless a column has fmt, so give value-only columns a plain fmt */
const xtable = (cols, rows, opts) => table(cols.map(c => c.val && !c.fmt ? Object.assign({}, c, { fmt: r => { const v = c.val(r); return v == null ? '—' : esc(v); } }) : c), rows, opts);
const xyr = y => "'" + String(y).slice(2);

/* ---------- filters kept in the page link ---------- */
function xsQ() { return new URLSearchParams((location.hash.split('?')[1]) || ''); }
function setQ(obj) {
  const [p, qs] = location.hash.replace(/^#/, '').split('?'), q = new URLSearchParams(qs || '');
  for (const k in obj) { const v = obj[k]; if (v == null || v === '' || v === 'all') q.delete(k); else q.set(k, v); }
  const s = q.toString();
  try { history.replaceState(null, '', '#' + p + (s ? '?' + s : '')); } catch (e) { }
}
const xsOpt = (v, l, on) => '<option value="' + esc(v) + '"' + (String(v) === String(on) ? ' selected' : '') + '>' + esc(l) + '</option>';
function xsSelect(id, label, opts, on) { return '<select id="' + id + '" aria-label="' + esc(label) + '">' + opts.map(([v, l]) => xsOpt(v, l, on)).join('') + '</select>'; }
function xsSeasonOpts(years, decades) {
  const ys = uniq(years).sort((a, b) => b - a), o = [['all', 'All seasons']];
  if (decades) uniq(ys.map(y => Math.floor(y / 10) * 10)).forEach(d => o.push(['d' + d, d + 's']));
  return o.concat(ys.map(y => [y, String(y)]));
}
const xsSeasonOk = (sv, y) => !sv || sv === 'all' || (sv[0] === 'd' ? Math.floor(y / 10) * 10 === +sv.slice(1) : +sv === y);
const xsSeasonName = sv => !sv || sv === 'all' ? '' : sv[0] === 'd' ? 'the ' + sv.slice(1) + 's' : sv;

/* ---------- shared pieces ---------- */
function xsTiles(a, team, rows) {
  const g = groupBy(rows, o => o.y), ys = Object.keys(g).sort();
  const sp = f => ys.length > 2 ? sparkSVG(ys.map(y => f(xsAgg(g[y], team)))) : '';
  const t = [
    tile(abbr('Avg qualifying'), x1(a.q), 'lower is better', sp(b => b.q)),
    tile(abbr('Avg finish'), x1(a.f), 'excludes DNS and DNF', sp(b => b.f)),
    tile(abbr('Avg result'), x1(a.o), 'includes DNF', sp(b => b.o)),
    tile(abbr('Finish rate'), xP(a.finRate), a.fin + ' of ' + a.starts + (team ? ' car starts' : ' starts'), sp(b => b.finRate)),
    tile(abbr('+/−', 'Places gained'), xS(a.gain), 'per finish, grid to flag'),
    team ? tile('Points per race', a.ptsPer == null ? '—' : a.ptsPer.toFixed(1), fmtPts(a.pts) + ' pts in ' + a.races + ' races', sp(b => b.ptsPer))
      : tile(abbr('Head to head', 'Beat teammate'), xP(a.qh), 'qualifying ' + a.qw + '–' + a.ql + ', race ' + a.rw + '–' + a.rl),
    tile(abbr('Laps completed'), xP(a.lapsPct), 'of race laps started'),
    tile(team ? 'Car starts' : 'Starts', a.starts, [a.wins ? a.wins + ' win' + (a.wins > 1 ? 's' : '') : '', a.pod ? a.pod + ' podium' + (a.pod > 1 ? 's' : '') : '', a.poles ? a.poles + ' pole' + (a.poles > 1 ? 's' : '') : ''].filter(Boolean).join(' · ') || (a.dnq ? a.dnq + ' DNQ' : ''))
  ];
  return '<div class="grid g4">' + t.join('') + '</div>';
}

/* donut of reasons, with the field under the same filters as the outer ring */
function xsWhyDonut(rows, field) {
  const keep = o => o.start && o.kind !== 'fin';
  const cnt = list => { const m = {}; list.filter(keep).forEach(o => { m[o.cat] = (m[o.cat] || 0) + 1; }); return m; };
  const me = cnt(rows), fl = cnt(field), order = XS_CATS.map(c => c[0]).concat(XS_OTHER[0]);
  const parts = order.map(k => ({ label: k, value: me[k] || 0, color: XS_COL[k] })), ring = order.map(k => ({ label: k, value: fl[k] || 0, color: XS_COL[k] }));
  const n = sum(parts.map(p => p.value));
  return chart('donut', { parts, ring, ringLabel: 'all drivers', center: n, sub: 'DNF, DNS, DSQ', alt: 'Reasons for not finishing' });
}

function xsLog(rows, team, all) {
  const c = XSD.c, list = rows.filter(o => o.kind !== 'fin').sort(by(o => -(o.y * 100 + o.rd)));
  const shown = all ? list : list.slice(0, 25);
  const cols = [
    { k: 'r', label: 'Race', cls: 'nm', val: o => o.y * 100 + o.rd, fmt: o => '<a href="#/race/' + o.y + '/' + o.rd + '">' + esc(c.R[o.i][3].replace(/ Grand Prix$/, ' GP')) + ' ' + xyr(o.y) + '</a>' },
    team ? { k: 'd', label: 'Driver', cls: 'nm', val: o => c.drv[o.d].familyName, fmt: o => '<a href="#/driver/' + c.DK[o.d] + '">' + esc(dlast(c.drv[o.d])) + '</a>' }
      : { k: 't', label: 'Team', cls: 'nm hide-m', val: o => c.con[o.t].name, fmt: o => sw(tcYear(c.CK[o.t], o.y)) + esc(c.con[o.t].name) },
    { k: 'kind', label: 'Result', val: o => XS_KIND[o.kind], fmt: o => abbr(XS_KIND[o.kind]) },
    { k: 'laps', label: abbr('Laps'), n: 1, fmt: o => o.start ? o.laps + '<small class="muted">/' + o.ml + '</small>' : '—' },
    { k: 'st', label: 'Reason', cls: 'nm', val: o => o.st, fmt: o => '<span class="sw" style="--tc:' + XS_COL[o.cat] + '"></span>' + esc(o.st || 'Not given') }
  ];
  return xtable(cols, shown) + (list.length > 25 && !all ? '<div class="row" style="margin-top:8px"><button class="xsmore" data-xs="all">Show all ' + list.length + '</button></div>' : '');
}

function xsBreakChart(groups, m, team) {
  const rows = groups.filter(g => g.a.starts);
  if (m === 'qf' || m === 'ho') {
    const qf = m === 'qf', A = g => qf ? g.a.q : g.a.f, B = g => qf ? g.a.f : g.a.o;
    const v = rows.flatMap(g => [A(g), B(g)]).filter(x => x != null), hi = Math.max(5, Math.ceil(Math.max(...v, 1)));
    const dot = c => '<i style="--c:' + c + ';height:9px;width:9px;border-radius:50%"></i>';
    return chart('dumbbell', { rows: rows.map(g => ({ label: g.label, a: A(g), b: B(g), href: g.href,
      tip: g.name + ': ' + (qf ? 'qualified ' + x1(g.a.q) + ' on average, finished ' + x1(g.a.f) : 'avg finish ' + x1(g.a.f) + ', ' + x1(g.a.o) + ' counting DNF') + ' (' + g.a.fin + ' finishes from ' + g.a.starts + ' starts)',
      note: A(g) != null && B(g) != null ? xS(A(g) - B(g)) : '' })).map(r => r.b == null ? Object.assign(r, { b: r.a, a: null }) : r), min: 1, max: hi, lowerBetter: true, alt: qf ? 'Average qualifying and finishing position' : 'Average finish without and with DNF' })
      + '<div class="legend"><span>' + dot('var(--cmp)') + (qf ? 'Avg qualifying' : 'Avg finish, no DNF') + '</span><span>' + dot('var(--good)') + (qf ? 'Avg finish, better' : 'With DNF, better') + '</span><span>' + dot('var(--red)') + (qf ? 'Avg finish, worse' : 'With DNF, worse') + '</span></div>';
  }
  const val = g => m === 'fr' ? g.a.finRate : g.a.ptsPer;
  const fmt = m === 'fr' ? v => Math.round(v) + '%' : v => v.toFixed(1);
  return chart('hbar', { items: rows.filter(g => val(g) != null).map(g => ({ label: g.label, value: val(g), color: g.color, href: g.href, tip: g.name + ': ' + fmt(val(g)) + (m === 'fr' ? ' (' + g.a.fin + ' of ' + g.a.starts + ')' : '') })), max: m === 'fr' ? 100 : undefined, fmt, alt: 'Breakdown' });
}

function xsBreakTable(groups, team, keyLabel) {
  return xtable([
    { k: 'name', label: keyLabel, cls: 'nm', val: g => g.sort, fmt: g => (g.color ? sw(g.color) : '') + (g.href ? '<a href="' + g.href + '">' + esc(g.name) + '</a>' : esc(g.name)) },
    { k: 'n', label: team ? 'Races' : 'Starts', n: 1, val: g => team ? g.a.races : g.a.starts },
    { k: 'q', label: abbr('Avg qualifying', 'Qual'), n: 1, val: g => g.a.q, fmt: g => x1(g.a.q) },
    { k: 'g', label: abbr('Grid'), n: 1, cls: 'hide-m', val: g => g.a.g, fmt: g => x1(g.a.g) },
    { k: 'f', label: abbr('Avg finish', 'Fin'), n: 1, val: g => g.a.f, fmt: g => x1(g.a.f) },
    { k: 'o', label: abbr('Avg result', 'Incl DNF'), n: 1, val: g => g.a.o, fmt: g => x1(g.a.o) },
    { k: 'gain', label: abbr('+/−'), n: 1, cls: 'hide-m', val: g => g.a.gain, fmt: g => xS(g.a.gain) },
    { k: 'fr', label: abbr('Finish rate', 'Fin %'), n: 1, val: g => g.a.finRate, fmt: g => xP(g.a.finRate) },
    { k: 'dnf', label: abbr('DNF'), n: 1, val: g => g.a.dnf + g.a.dsq },
    { k: 'dns', label: abbr('DNS'), n: 1, cls: 'hide-m', val: g => g.a.dns },
    { k: 'wins', label: 'Wins', n: 1, val: g => g.a.wins },
    { k: 'pod', label: abbr('Podium', 'Pod'), n: 1, cls: 'hide-m', val: g => g.a.pod },
    { k: 'pp', label: abbr('Pts', 'Pts/race'), n: 1, val: g => g.a.ptsPer, fmt: g => g.a.ptsPer == null ? '—' : g.a.ptsPer.toFixed(1) }
  ], groups, { sort: 'name', dir: 1 });
}

/* ---------- Analysis section on a driver or team page ---------- */
const xsSection = (id, all) => sec('xs', 'Analysis', 'grid', '<div id="xsbox">' + loading('Loading results…') + '</div>', '<a class="rlink" href="' + all + '">' + (id === 'd' ? 'All drivers' : 'All teams') + ' ›</a>');

async function xsMount(box, mode, key) {
  if (!box) return;
  let D;
  try { D = await xsData(); } catch (e) { box.innerHTML = errBox(e); return; }
  if (!box.isConnected) return;
  const c = D.c, team = mode === 't', idx = team ? c.cIdx.get(key) : c.dIdx.get(key);
  if (idx == null) { box.innerHTML = '<div class="card empty">No results on record yet.</div>'; return; }
  const mine = D.rows.filter(o => (team ? o.t : o.d) === idx);
  if (!mine.length) { box.innerHTML = '<div class="card empty">No results on record yet.</div>'; return; }
  const q = xsQ(), st = { y: q.get('xy') || 'all', c: q.get('xc') || 'all', o: q.get('xo') || 'all', b: q.get('xb') || 'y', m: q.get('xm') || 'qf', all: false };
  const years = mine.map(o => o.y), circ = uniq(mine.map(o => o.ci)).sort(by(i => c.cir[i].circuitName));
  const others = uniq(mine.map(o => team ? o.d : o.t));
  const oName = i => team ? dname(c.drv[i]) : c.con[i].name;
  others.sort(by(i => team ? c.drv[i].familyName : c.con[i].name));
  const fSeason = xsSelect('xsy', 'Season', xsSeasonOpts(years, years.length > 12), st.y);
  const fTrack = xsSelect('xsc', 'Track', [['all', 'All tracks']].concat(circ.map(i => [c.CIK[i], c.cir[i].circuitName])), st.c);
  const fOther = xsSelect('xso', team ? 'Driver' : 'Team', [['all', team ? 'All drivers' : 'All teams']].concat(others.map(i => [team ? c.DK[i] : c.CK[i], oName(i)])), st.o);
  const breaks = [['y', 'By season'], ['c', 'By track'], ['o', team ? 'By driver' : 'By team']];
  box.innerHTML = '<div class="card"><div class="xsf">' + fSeason + fTrack + fOther + '</div><p class="small muted" id="xsnote" style="margin:8px 0 0"></p></div><div id="xsmain"></div>';

  const draw = () => { try { drawX(); } catch (e) { console.warn(e); $('#xsmain').innerHTML = '<div class="err">' + esc(String(e && e.stack || e)) + '</div>'; } };
  const drawX = () => {
    const cid = st.c === 'all' ? null : c.ciIdx.get(st.c), oid = st.o === 'all' ? null : (team ? c.dIdx.get(st.o) : c.cIdx.get(st.o));
    const pass = o => xsSeasonOk(st.y, o.y) && (cid == null || o.ci === cid);
    const rows = mine.filter(o => pass(o) && (oid == null || (team ? o.d : o.t) === oid));
    const field = D.rows.filter(pass);
    const fdesc = [xsSeasonName(st.y), cid != null ? c.cir[cid].circuitName : ''].filter(Boolean).join(', ');
    const desc = [fdesc, oid != null ? oName(oid) : ''].filter(Boolean).join(', ');
    $('#xsnote').textContent = (desc ? desc + ' · ' : 'Every race · ') + 'results to ' + D.upTo[3].replace(/ Grand Prix$/, ' GP') + ' ' + D.upTo[0];
    const main = $('#xsmain');
    if (!rows.length) { main.innerHTML = '<div class="card empty">No races match these filters.</div>'; return; }
    const a = xsAgg(rows, team);
    /* breakdown groups */
    const gk = st.b === 'y' ? o => o.y : st.b === 'c' ? o => o.ci : o => team ? o.d : o.t;
    let groups = Object.entries(groupBy(rows, gk)).map(([k, list]) => {
      const kk = +k, ga = xsAgg(list, team), last = list[list.length - 1];
      if (st.b === 'y') return { name: String(kk), label: mobile() ? xyr(kk) : String(kk), sort: kk, a: ga, color: tcYear(c.CK[last.t], kk), href: null, key: kk };
      if (st.b === 'c') return { name: c.cir[kk].circuitName, label: c.cir[kk].Location.locality, sort: c.cir[kk].circuitName, a: ga, color: 'var(--red)', href: '#/track/' + c.CIK[kk], key: kk };
      return team ? { name: dname(c.drv[kk]), label: dlast(c.drv[kk]), sort: -ga.races, a: ga, color: 'var(--red)', href: '#/driver/' + c.DK[kk], key: kk }
        : { name: c.con[kk].name, label: c.con[kk].name, sort: Math.min(...list.map(o => o.y)), a: ga, color: tcYear(c.CK[kk], last.y), href: '#/team/' + c.CK[kk], key: kk };
    });
    groups.sort(by(g => g.sort));
    let chartGroups = groups;
    if (st.b === 'c') chartGroups = groups.slice().sort(by(g => -(team ? g.a.races : g.a.starts))).slice(0, 20);
    if (st.b === 'o' && team) chartGroups = groups.slice(0, 20);
    const chartNote = chartGroups.length < groups.length ? '<p class="small muted">Chart shows the ' + chartGroups.length + ' with the most races. The table has all ' + groups.length + '.</p>' : '';
    const bl = breaks.find(b => b[0] === st.b)[1].replace('By ', '');
    let h = xsTiles(a, team, rows);
    h += subh('Breakdown', 'chart') + '<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:6px">' + seg('xsb', breaks, st.b) +
      seg('xsm', [['qf', 'Qual vs finish'], ['ho', 'With DNF'], ['fr', 'Finish rate'], ['pp', 'Points']], st.m) + '</div>' +
      '<div id="xsbc">' + xsBreakChart(chartGroups, st.m, team) + '</div>' + chartNote + xsBreakTable(groups, team, bl[0].toUpperCase() + bl.slice(1)) + '</div>';
    /* retirements */
    const nf = rows.filter(o => o.kind !== 'fin');
    h += subh('Retirements', 'cog');
    if (!nf.length) h += '<div class="card empty">Finished every race under these filters.</div>';
    else {
      const ys = uniq(rows.map(o => o.y)).sort((x, y) => x - y), gy = groupBy(nf.filter(o => o.start), o => o.y);
      const per = ys.map(y => { const l = gy[y] || [], top = Object.entries(groupBy(l, o => o.cat)).sort(by(e => -e[1].length)).slice(0, 3).map(e => e[0] + ' ' + e[1].length).join(', ');
        return { label: xyr(y), value: l.length, color: 'var(--red)', tip: y + ': ' + l.length + ' DNF/DNS' + (top ? ' (' + top + ')' : ''), href: '#/season/' + y }; });
      h += '<div class="grid g2"><div class="card"><div class="cardtitle">Reasons</div>' + xsWhyDonut(rows, field) +
        '<p class="small muted">Inner ring: ' + esc(team ? c.con[idx].name : dlast(c.drv[idx])) + '. Outer ring: all drivers' + (fdesc ? ', ' + esc(fdesc) : ', every season') + '.</p></div>' +
        '<div class="card"><div class="cardtitle">' + (ys.length > 1 ? 'DNF and DNS by season' : 'DNF and DNS') + '</div>' + (ys.length > 1 ? chart('vbar', { items: per, h: 200, alt: 'Retirements by season' }) : '<div class="tile" style="box-shadow:none"><div class="val">' + nf.filter(o => o.start).length + '</div></div>') +
        '<div class="kv" style="margin-top:10px;grid-template-columns:repeat(4,auto 1fr)"><dt>' + abbr('DNF') + '</dt><dd>' + a.dnf + '</dd><dt>' + abbr('DNS') + '</dt><dd>' + a.dns + '</dd><dt>' + abbr('DSQ') + '</dt><dd>' + a.dsq + '</dd><dt>' + abbr('DNQ') + '</dt><dd>' + a.dnq + '</dd></div></div></div>';
      h += '<div class="card"><div class="cardtitle">Every DNF, DNS, DSQ and DNQ</div><div id="xslog">' + xsLog(rows, team, st.all) + '</div></div>';
    }
    main.innerHTML = h; drawCharts(main); if (anim) countUp(main); anim = true;
    XS_CUR = { rows, team };
  };
  let XS_CUR = null, anim = true;
  const save = () => setQ({ xy: st.y, xc: st.c, xo: st.o, xb: st.b === 'y' ? null : st.b, xm: st.m === 'qf' ? null : st.m });
  /* keep the control that was used at the same spot on screen; segs are redrawn, so find them again by name */
  const fix = (sel, fn) => { const e0 = $(sel, box), t0 = e0 ? e0.getBoundingClientRect().top : null; fn(); const e1 = $(sel, box); if (t0 == null || !e1) return; const d = e1.getBoundingClientRect().top - t0; if (Math.abs(d) > 2) scrollTo(scrollX, scrollY + d); };
  box.addEventListener('change', e => {
    const s = e.target.closest('select'); if (!s) return;
    if (s.id === 'xsy') st.y = s.value; else if (s.id === 'xsc') st.c = s.value; else if (s.id === 'xso') st.o = s.value; else return;
    st.all = false; tick(); save(); fix('#' + s.id, draw);
  });
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-seg] button');
    if (b) {
      const g = b.parentNode.dataset.seg; if (g !== 'xsb' && g !== 'xsm') return;
      tick(); if (g === 'xsb') st.b = b.dataset.v; else st.m = b.dataset.v;
      save(); anim = false; fix('[data-seg="' + g + '"]', draw); return;
    }
    const m = e.target.closest('.xsmore');
    if (m && XS_CUR) { tick(); st.all = true; $('#xslog').innerHTML = xsLog(XS_CUR.rows, XS_CUR.team, true); }
  });
  draw();
}

/* ---------- Leaderboards: every driver or every team ---------- */
const XS_METRICS = [
  ['q', 'Avg qualifying', 1, x1], ['f', 'Avg finish', 1, x1], ['o', 'Avg result', 1, x1], ['finRate', 'Finish rate', 0, xP],
  ['gain', 'Places gained', 0, xS], ['ptsPer', 'Points per race', 0, v => v == null ? '—' : v.toFixed(1)], ['winRate', 'Win rate', 0, xP],
  ['podRate', 'Podium rate', 0, xP], ['dnfRate', 'DNF rate', 1, xP], ['qh', 'Beat teammate', 0, xP]
];
function xsBoard(team) {
  const base = team ? '/teams/stats' : '/drivers/stats';
  return async (args, q, tok) => {
    let h = '<h1 class="page">' + (team ? 'Team stats' : 'Driver stats') + '</h1><p class="sub">' + (team ? 'Every constructor since 1950, compared.' : 'Every driver since 1950, compared.') + '</p>';
    h += sec('board', team ? 'Team comparison' : 'Driver comparison', 'chart', '<div id="xlbox">' + loading('Loading results…') + '</div>');
    return h;
  };
}
async function xsBoardMount(main, team) {
  const box = $('#xlbox'); if (!box) return;
  let D; try { D = await xsData(); } catch (e) { box.innerHTML = errBox(e); return; }
  if (!box.isConnected) return;
  const c = D.c, q = xsQ();
  const st = { y: q.get('xy') || 'all', c: q.get('xc') || 'all', o: q.get('xo') || 'all', min: q.get('xn') || '10', m: q.get('xm') || 'f' };
  const allYears = uniq(D.rows.map(o => o.y));
  const circ = uniq(D.rows.map(o => o.ci)).sort(by(i => c.cir[i].circuitName));
  const fSeason = xsSelect('xly', 'Season', xsSeasonOpts(allYears, true), st.y);
  const fTrack = xsSelect('xlc', 'Track', [['all', 'All tracks']].concat(circ.map(i => [c.CIK[i], c.cir[i].circuitName])), st.c);
  /* the drivers board can be narrowed to one team */
  const teamsAll = uniq(D.rows.map(o => o.t)).sort(by(i => c.con[i].name));
  const fTeam = team ? '' : xsSelect('xlo', 'Team', [['all', 'All teams']].concat(teamsAll.map(i => [c.CK[i], c.con[i].name])), st.o);
  const mets = XS_METRICS.filter(m => !team || m[0] !== 'qh');
  box.innerHTML = '<div class="card"><div class="xsf' + (team ? ' two' : '') + '">' + fSeason + fTrack + fTeam + '</div>' +
    '<div class="row" style="justify-content:space-between;margin-top:8px"><span class="small muted" id="xlnote"></span>' + seg('xln', [['1', 'Any'], ['10', '10+'], ['50', '50+'], ['100', '100+']], st.min) + '</div></div>' +
    '<div class="card"><div class="row" style="margin-bottom:8px">' + xsSelect('xlm', 'Measure', mets.map(m => [m[0], m[1]]), st.m) + '</div><div id="xlchart"></div><div id="xlt"></div></div>';
  const draw = () => {
    const cid = st.c === 'all' ? null : c.ciIdx.get(st.c), oid = team || st.o === 'all' ? null : c.cIdx.get(st.o);
    const rows = D.rows.filter(o => xsSeasonOk(st.y, o.y) && (cid == null || o.ci === cid) && (oid == null || o.t === oid));
    const min = +st.min, met = mets.find(m => m[0] === st.m) || mets[1];
    const list = Object.entries(groupBy(rows, o => team ? o.t : o.d)).map(([k, l]) => {
      const kk = +k, a = xsAgg(l, team), last = l[l.length - 1];
      return team ? { k: kk, name: c.con[kk].name, label: c.con[kk].name, href: '#/team/' + c.CK[kk], color: tcYear(c.CK[kk], last.y), a, n: a.races, span: uniq(l.map(o => o.y)) }
        : { k: kk, name: dname(c.drv[kk]), label: mobile() ? dlast(c.drv[kk]) : dname(c.drv[kk]), href: '#/driver/' + c.DK[kk], color: tcYear(c.CK[last.t], last.y), team: c.con[last.t].name, a, n: a.starts, span: uniq(l.map(o => o.y)) };
    }).filter(r => r.n >= min && r.a[met[0]] != null);
    const desc = [xsSeasonName(st.y), cid != null ? c.cir[cid].circuitName : '', oid != null ? c.con[oid].name : ''].filter(Boolean).join(', ');
    $('#xlnote').textContent = (desc || 'All seasons') + ' · ' + list.length + (team ? ' teams' : ' drivers') + ' with ' + (min > 1 ? min + '+ ' : '') + (team ? 'races' : 'starts');
    const lowFirst = met[2] === 1, ranked = list.slice().sort(by(r => (lowFirst ? 1 : -1) * r.a[met[0]]));
    const linkQ = (st.y !== 'all' ? '?xy=' + st.y : '') + (cid != null ? (st.y !== 'all' ? '&' : '?') + 'xc=' + st.c : '');
    const top = ranked.slice(0, 20);
    const hi = top.length ? Math.max(...top.map(r => Math.abs(r.a[met[0]]))) : 1;
    const span = r => r.span.length > 1 ? Math.min(...r.span) + '–' + Math.max(...r.span) : String(r.span[0]);
    $('#xlchart').innerHTML = top.length ? '<div class="cardtitle">' + esc(met[1]) + (lowFirst ? ', lowest first' : '') + '</div>' + chart('hbar', { items: top.map(r => ({ label: r.label, value: Math.abs(r.a[met[0]]), color: r.color, href: r.href + linkQ, raw: r.a[met[0]], tip: r.name + ' (' + span(r) + '): ' + met[3](r.a[met[0]]) + ' from ' + r.n + (team ? ' races' : ' starts') })), fmt: (v, it) => met[3](it.raw), max: met[0].endsWith('Rate') || met[0] === 'qh' ? Math.min(100, Math.ceil(hi / 10) * 10) : undefined, alt: met[1] }) : '<div class="empty">No one matches these filters.</div>';
    $('#xlt').innerHTML = list.length ? xtable([
      { k: 'name', label: team ? 'Team' : 'Driver', cls: 'nm', val: r => r.name, fmt: r => sw(r.color) + '<a href="' + r.href + linkQ + '">' + esc(r.name) + '</a>' },
      { k: 'yrs', label: 'Years', cls: 'hide-m', val: r => Math.min(...r.span), fmt: r => span(r) },
      { k: 'n', label: team ? 'Races' : 'Starts', n: 1 },
      { k: 'q', label: abbr('Avg qualifying', 'Qual'), n: 1, val: r => r.a.q, fmt: r => x1(r.a.q) },
      { k: 'f', label: abbr('Avg finish', 'Fin'), n: 1, val: r => r.a.f, fmt: r => x1(r.a.f) },
      { k: 'o', label: abbr('Avg result', 'Incl DNF'), n: 1, val: r => r.a.o, fmt: r => x1(r.a.o) },
      { k: 'gain', label: abbr('+/−'), n: 1, cls: 'hide-m', val: r => r.a.gain, fmt: r => xS(r.a.gain) },
      { k: 'fr', label: abbr('Finish rate', 'Fin %'), n: 1, val: r => r.a.finRate, fmt: r => xP(r.a.finRate) },
      { k: 'dnf', label: abbr('DNF'), n: 1, val: r => r.a.dnf + r.a.dsq },
      { k: 'w', label: 'Wins', n: 1, val: r => r.a.wins },
      { k: 'pp', label: abbr('Pts', 'Pts/race'), n: 1, cls: 'hide-m', val: r => r.a.ptsPer, fmt: r => r.a.ptsPer == null ? '—' : r.a.ptsPer.toFixed(1) }
    ].concat(team ? [] : [{ k: 'qh', label: abbr('Head to head', 'H2H'), n: 1, cls: 'hide-m', val: r => r.a.qh, fmt: r => xP(r.a.qh) }]), ranked, { sort: { q: 'q', f: 'f', o: 'o', finRate: 'fr', gain: 'gain', ptsPer: 'pp', winRate: 'w', podRate: 'w', dnfRate: 'dnf', qh: 'qh' }[met[0]], dir: lowFirst ? 1 : -1 }) : '';
    drawCharts($('#xlchart'));
  };
  const save = () => setQ({ xy: st.y, xc: st.c, xo: st.o, xn: st.min === '10' ? null : st.min, xm: st.m === 'f' ? null : st.m });
  box.addEventListener('change', e => {
    const s = e.target.closest('select'); if (!s) return;
    if (s.id === 'xly') st.y = s.value; else if (s.id === 'xlc') st.c = s.value; else if (s.id === 'xlo') st.o = s.value; else if (s.id === 'xlm') st.m = s.value; else return;
    tick(); save(); draw();
  });
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-seg="xln"] button'); if (!b) return;
    $$('button', b.parentNode).forEach(x => x.classList.toggle('on', x === b));
    tick(); st.min = b.dataset.v; save(); draw();
  });
  draw();
}
route(/^\/drivers\/stats$/, xsBoard(false), 'drivers');
ROUTES[ROUTES.length - 1].fn.after = main => xsBoardMount(main, false);
route(/^\/teams\/stats$/, xsBoard(true), 'teams');
ROUTES[ROUTES.length - 1].fn.after = main => xsBoardMount(main, true);
