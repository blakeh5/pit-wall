/* ===== Season simulator, strategy simulator, alternate history ===== */
let gSpare = null;
function gauss() { if (gSpare != null) { const g = gSpare; gSpare = null; return g; } let u, v, s; do { u = Math.random() * 2 - 1; v = Math.random() * 2 - 1; s = u * u + v * v; } while (s >= 1 || !s); s = Math.sqrt(-2 * Math.log(s) / s); gSpare = v * s; return u * s; }
/* same model as kit/data/season_odds.py */
function simSeason(N, adj, o = {}) {
  const n = N.mu.length, team = []; N.teams.forEach((t, k) => t[1].forEach(() => team.push(k))); const left = N.cal.slice(N.done), S = new Float64Array(n), z = new Float64Array(n), P = Float64Array.from(N.pts), W = new Int16Array(n), td = N.teams.map(() => gauss() * N.drift * Math.sqrt(Math.min(1, left.length / 12)));
  for (let i = 0; i < n; i++) z[i] = gauss(); for (let i = 0; i < n; i++) { let v = N.mu[i] + (adj[team[i]] || 0) + td[team[i]]; for (let j = 0; j <= i; j++) v += N.L[i][j] * z[j]; S[i] = v; }
  const pts = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1], sp = [8, 7, 6, 5, 4, 3, 2, 1], x = new Float64Array(n), ix = Array.from({ length: n }, (_, i) => i), log = o.log ? [] : null;
  left.forEach(r => {
    if (r[2]) { for (let i = 0; i < n; i++) x[i] = S[i] + gauss() * N.race; ix.sort((a, b) => x[b] - x[a]); for (let k = 0; k < 8; k++) P[ix[k]] += sp[k]; }
    for (let i = 0; i < n; i++) x[i] = Math.random() < N.dnf ? -99 : S[i] + gauss() * N.race; ix.sort((a, b) => x[b] - x[a]); for (let k = 0; k < 10; k++) if (x[ix[k]] > -50) P[ix[k]] += pts[k]; W[ix[0]]++; if (log) log.push(ix.slice(0, 3));
  });
  return { P, W, team, log };
}
let SS = null;
route(/^\/lab\/season$/, async (p, q, tok) => {
  const [O, c] = await Promise.all([dataFile('odds.json'), LOCAL.load()]); if (stale(tok)) return; const ys = Object.keys(O.s).map(Number).sort((a, b) => b - a), N = O.next;
  SS = { O, c, adj: {}, y: ys.includes(+q.get('y')) ? +q.get('y') : ys[0] };
  return labTop('Season simulator', N ? 'The ' + N.y + ' season, played out ten thousand times.' : 'Title odds through every season since 1991.', 'dice') + (N ?
    sec('next', N.y + ' title odds', 'trophy', '<div class="card"><div class="progress"><i id="ssp"></i></div><div id="ssd"></div><p class="explain">' + (N.done ? 'After round ' + N.done + '. ' : 'Before a wheel has turned, based on how each driver and car went last season. ') + 'Big rule changes or a surprise car aren’t in the numbers.</p></div>') +
    sec('cars', 'Car upgrades', 'car', '<div class="card"><p class="explain">Give a team a faster or slower car and watch the odds move.</p><div class="ssl">' + N.teams.map((t, k) => '<label style="--tc:' + legible(teamColour(t[0])) + '"><span>' + esc(teamName(c, t[0])) + '</span><input type="range" min="-1" max="1" step=".1" value="0" data-t="' + k + '" aria-label="' + esc(teamName(c, t[0])) + ' car strength"><em>0</em></label>').join('') + '</div><button class="btn" id="ssr">Reset</button></div>') +
    sec('one', 'One season', 'flag', '<div class="card"><p class="explain">A single roll of the dice, race by race.</p><button class="btn pri" id="ssb">' + icon('dice', '', 16) + ' Play a season</button><div id="sso"></div></div>') : '') +
    sec('past', 'Title odds by round', 'line', '<div class="card"><div class="row" style="margin-bottom:8px">' + xsSelect('ssy', 'Season', ys.map(v => [v, v]), SS.y) + '</div><div id="ssh"></div><p class="explain">What the model would have said after each round, knowing only the results so far.</p></div>') +
    sec('acc', 'Accuracy', 'chart', '<div class="grid g2"><div class="card"><div class="cardtitle">Predicted and actual</div>' + calChart(O.cal) + '<p class="explain">Dots near the line mean the percentages can be taken at face value.</p></div><div class="card"><div class="cardtitle">Favourite became champion</div>' + chart('hbar', { items: O.stages.map(([k, v, n]) => ({ label: ['Before round 1', 'First quarter', 'Second quarter', 'Third quarter', 'Final quarter'][k], value: Math.round(v * 100), color: 'var(--red)', tip: n + ' predictions' })), max: 100, labelW: 120, fmt: v => v + '%' }) + '<p class="explain">Tested on every season from 1991, using only earlier results each time.</p></div></div>');
}, 'lab');
ROUTES[ROUTES.length - 1].fn.after = main => {
  if (!SS) return; const { O, c } = SS, N = O.next, nm = id => { const D = drvOf(c, id); return D; };
  if (N) {
    const ids = N.teams.flatMap(t => t[1]), tm = N.teams.flatMap(t => t[1].map(() => t[0])); let run = 0;
    const go = () => {
      const me = ++run, n = ids.length, T = new Int32Array(n), CT = new Int32Array(N.teams.length), all = Array.from({ length: n }, () => []), W = new Float64Array(n); let k = 0; const NS = 10000, tok = Router.token;
      const step = () => { if (me !== run || stale(tok)) return; for (let q = 0; q < 500; q++, k++) { const r = simSeason(N, SS.adj); let b = 0; const tp = new Float64Array(N.teams.length); for (let i = 0; i < n; i++) { if (r.P[i] > r.P[b] || (r.P[i] === r.P[b] && r.W[i] > r.W[b])) b = i; tp[r.team[i]] += r.P[i]; all[i].push(r.P[i]); W[i] += r.W[i]; } T[b]++; CT[tp.indexOf(Math.max(...tp))]++; } $('#ssp').style.width = k / NS * 100 + '%'; if (k < NS) setTimeout(step, 0); else show(); };
      const show = () => { const Q = ids.map((id, i) => { const s = all[i].sort((a, b) => a - b); return { id, i, t: T[i] / NS, m: s[NS / 2], lo: s[NS * .1], hi: s[NS * .9], w: W[i] / NS }; }).sort((a, b) => b.t - a.t || b.m - a.m), used = {};
        $('#ssd').innerHTML = '<div class="grid g2"><div><div class="cardtitle">Drivers’ title</div>' + chart('hbar', { items: Q.filter(x => x.t >= .001).slice(0, 12).map(x => ({ label: dlast(nm(x.id)), value: x.t * 100, color: legible(teamColour(tm[x.i])), tip: dname(nm(x.id)) + ': champion in ' + pct1(x.t) + ' of simulated seasons' })), fmt: v => pct1(v / 100) }) + '</div><div><div class="cardtitle">Teams’ title</div>' + chart('hbar', { items: N.teams.map((t, i) => ({ t: t[0], v: CT[i] / NS })).filter(x => x.v >= .001).sort((a, b) => b.v - a.v).map(x => ({ label: teamName(c, x.t), value: x.v * 100, color: legible(teamColour(x.t)) })), fmt: v => pct1(v / 100) }) + '</div></div><div class="cardtitle" style="margin-top:12px">Season totals</div>' +
          table([{ k: 'n', label: 'Driver', cls: 'nm', val: x => dlast(nm(x.id)), fmt: x => sw(teamColour(tm[x.i])) + esc(mobile() ? dlast(nm(x.id)) : dname(nm(x.id))) }, { k: 't', label: 'Title', n: 1, fmt: x => x.t ? pct1(x.t) : '—' }, { k: 'm', label: 'Points', n: 1, fmt: x => Math.round(x.m) }, { k: 'r', label: 'Likely range', n: 1, val: x => x.hi, fmt: x => Math.round(x.lo) + '–' + Math.round(x.hi) }, { k: 'w', label: 'Wins', n: 1, fmt: x => x.w.toFixed(1) }], Q, { sort: 'm', dir: -1 }) + '<p class="explain">Points and wins are the middle of ten thousand seasons. Eight in ten land inside the likely range.</p>'; drawCharts($('#ssd')); };
      setTimeout(step, 0);
    };
    go(); let db; $$('.ssl input').forEach(i => i.oninput = () => { SS.adj[i.dataset.t] = +i.value * .5; i.nextElementSibling.textContent = (i.value > 0 ? '+' : i.value < 0 ? '−' : '') + Math.abs(Math.round(i.value * 10)); clearTimeout(db); db = setTimeout(go, 250); });
    $('#ssr').onclick = () => { SS.adj = {}; $$('.ssl input').forEach(i => { i.value = 0; i.nextElementSibling.textContent = '0'; }); go(); };
    $('#ssb').onclick = () => { const r = simSeason(N, SS.adj, { log: true }), ord = ids.map((id, i) => i).sort((a, b) => r.P[b] - r.P[a] || r.W[b] - r.W[a]), ch = ord[0], left = N.cal.slice(N.done); $('#ssb').innerHTML = icon('dice', '', 16) + ' Play another'; const pal = i => legible(teamColour(tm[i]));
      $('#sso').innerHTML = '<div class="oneh" style="--c:' + pal(ch) + '">' + icon('trophy', '', 26) + '<div><b>' + esc(dname(nm(ids[ch]))) + '</b><span>' + N.y + ' champion with ' + r.P[ch] + ' points and ' + r.W[ch] + ' wins, ' + (r.P[ch] - r.P[ord[1]]) + ' clear of ' + esc(dlast(nm(ids[ord[1]]))) + '</span></div></div><div class="grid g2"><div><div class="cardtitle">Winners</div><div class="onew">' + r.log.map((t, k) => '<div style="--c:' + pal(t[0]) + '"' + tipA(t.map(i => dlast(nm(ids[i]))).join(', ')) + '><small>' + esc(left[k][3]) + '</small><b>' + esc(dshort(nm(ids[t[0]]))) + '</b></div>').join('') + '</div></div><div><div class="cardtitle">Final points</div>' + chart('hbar', { items: ord.slice(0, 10).map(i => ({ label: dlast(nm(ids[i])), value: r.P[i], color: pal(i) })) }) + '</div></div>'; drawCharts($('#sso')); };
  }
  const hist = () => { const s = O.s[SS.y], used = {}, rd = c.years[SS.y]; setQ({ y: SS.y === Math.max(...Object.keys(O.s).map(Number)) ? null : SS.y }); const team = id => { const k = c.dIdx.get(id); for (const i of rd) { const z = c.res[i].find(z => z[0] === k); if (z) return c.CK[z[1]]; } };
    $('#ssh').innerHTML = chart('line', { series: s.d.map((id, i) => { let col = legible(tcYear(team(id), SS.y)); if (used[col]) col = mixC(col, document.documentElement.dataset.theme === 'dark' ? '#ffffff' : '#000000', .45); used[col] = 1; const D = drvOf(c, id); return { name: dlast(D), label: Math.max(...s.p[i]) > 120 ? (mobile() ? dshort(D) : dlast(D)) : false, color: col, bold: s.p[i][s.p[i].length - 1] === 1000, dots: true, pts: s.p[i].map((v, k) => [k, v / 10, dname(D) + (k ? ' after ' + gpShort(c.R[rd[k - 1]][3]) : ' before the season') + ': ' + pct1(v / 1000)]) }; }), yMin: 0, yMax: 100, yTicks: [0, 25, 50, 75, 100], yFmt: v => v + '%', endLabels: true, xTicks: s.p[0].map((_, k) => [k, k ? String(k) : 'Pre']), alt: 'Title odds by round' }); drawCharts($('#ssh')); };
  hist(); $('#ssy').onchange = e => { SS.y = +e.target.value; hist(); }; setChips((N ? [['next', N.y + ' odds'], ['cars', 'Upgrades'], ['one', 'One season']] : []).concat([['past', 'By round'], ['acc', 'Accuracy']]));
};

/* ---------- strategy simulator ---------- */
const CPN = { S: 'Soft', M: 'Medium', H: 'Hard' };
class Strat {
  constructor(S, M) {
    this.S = S; this.M = M; this.N = S.laps; const mid = S.laps / 2;
    this.off = {}; ['S', 'M', 'H'].forEach(k => { const b = Object.values(M.cp)[0] || [0, .05]; this.off[k] = M.cp[k] || [({ S: -.35, M: 0, H: .3 })[k] + (M.cp.M ? M.cp.M[0] : b[0]), ({ S: .09, M: .06, H: .04 })[k]]; });
    Object.keys(M.cp).forEach(k => { this.off[k] = M.cp[k]; });
    this.D = S.d.map((d, i) => {
      const T = Array(this.N + 2).fill(null), fl = Array(this.N + 2).fill('1'); d.n.forEach((l, k) => { if (l <= this.N) { T[l] = d.t[k]; fl[l] = d.fl[k]; } });
      const last = Math.min(this.N, Math.max(0, ...d.n)), fin = /^\d+$/.test(d.cls) && T[last] != null, pin = new Set(d.pin.filter(l => l < this.N)), stints = d.st.map(s => ({ cp: this.off[s[0]] ? s[0] : 'M', from: s[1], age: s[2] })), stops = stints.slice(1).map(s => ({ lap: s.from - 1, cp: s.cp, age: s.age, free: !pin.has(s.from - 1) }));
      return { ...d, i, T, fl, last, fin, pin, start: stints[0] || { cp: 'M', from: 1, age: 1 }, stops, base: M.drv[i] };
    }).filter(d => d.last > 0 && d.base);
    /* laps run behind a safety car, under a VSC or red flag, going by most of the field */
    this.neu = Array.from({ length: this.N + 2 }, (_, l) => { const on = this.D.filter(d => d.T[l]), a = on.filter(d => /[4567]/.test(d.fl[l])); return on.length && a.length > on.length * .4 ? (on.some(d => d.fl[l] === '5') ? 5 : on.some(d => d.fl[l] === '4') ? 4 : 6) : 0; });
    this.med = this.neu.map((v, l) => { const a = this.D.map(d => d.T[l]).filter(Boolean).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : null; });
    const typ = this.med.filter(Boolean).slice().sort((x, y) => x - y), base = typ[typ.length >> 1]; for (let l = 2; l <= this.N; l++) if (!this.neu[l] && this.med[l] > base * 1.18) this.neu[l] = this.med[l] > base * 2.2 ? 5 : 6;
    /* a car can be classified without reaching the flag: it stopped before the winner finished */
    const tot = d => d.T.reduce((a, v) => a + (v || 0), 0), wt = Math.min(...this.D.filter(d => d.fin && d.last === this.N).map(tot)); this.D.forEach(d => { if (d.fin && d.last < this.N && tot(d) < wt - 4) d.fin = false; });
    this.mt = (d, l, cp, age) => d.base + M.fuel * (l - mid) + this.off[cp][0] + this.off[cp][1] * age;
    this.D.forEach(d => { d.res = Array(this.N + 2).fill(0); const pl = this.plan(d, d.stops); for (let l = 1; l <= d.last; l++) { const [cp, age] = pl[l]; if (d.T[l] == null) d.T[l] = this.mt(d, l, cp, age) + (l === 1 ? 6 : 0); d.res[l] = d.T[l] - this.mt(d, l, cp, age); } });
    this.real = this.run({});
  }
  plan(d, stops, start) { const o = [], s = start || d.start.cp; let cp = s, age = d.start.age, k = 0; const q = stops.slice().sort((a, b) => a.lap - b.lap); for (let l = 1; l <= this.N; l++) { while (k < q.length && l > q[k].lap) { cp = q[k].cp; age = q[k].age || 1; if (l > q[k].lap + 1) age += l - q[k].lap - 1; k++; } o[l] = [cp, age++]; } return o; }
  /* opt: {id: driver index, stops, start, nosc} */
  run(opt) {
    const N = this.N, M = this.M, D = this.D, cum = new Map(), out = [], hist = D.map(() => []);
    const lapT = D.map(d => {
      const ch = opt.id === d.i, stops = ch ? opt.stops : d.stops, start = ch ? opt.start : null, t = Array(N + 2).fill(0), changed = ch || opt.nosc, pl = this.plan(d, stops, start), was = this.plan(d, d.stops), own = new Set(d.stops.map(s => s.lap)), at = (a, l) => a.find(s => s.lap === l), as = l => !!at(stops, l) === own.has(l) && (!at(stops, l) || at(stops, l).cp === at(d.stops, l).cp);
      for (let l = 1; l <= N; l++) {
        const neu = this.neu[l] && !opt.nosc, real = l <= d.last, st = stops.find(s => s.lap === l), out1 = stops.find(s => s.lap === l - 1), wasIn = own.has(l), wasOut = own.has(l - 1);
        if (real && !(opt.nosc && this.neu[l]) && (!changed || (pl[l][0] === was[l][0] && pl[l][1] === was[l][1] && as(l) && as(l - 1) && !(opt.nosc && (this.neu[l - 1] && own.has(l - 1)))))) { t[l] = d.T[l]; continue; }
        const m = this.mt(d, l, pl[l][0], pl[l][1]);
        if (neu && real) { t[l] = wasIn || wasOut ? Math.max(this.med[l] || m, m) : d.T[l]; }
        else { let r = real && !this.neu[l] && !wasIn && !wasOut ? d.res[l] : 0; if (l > 1) r = Math.max(-2.5, Math.min(l < 4 ? 8 : 4, r)); else r = d.res[1]; t[l] = m + r; }
        const same = st && wasIn, keep = same && !(this.neu[l] && opt.nosc);
        if (st) { const free = this.neu[l] === 5 || this.neu[l + 1] === 5; t[l] += free && !opt.nosc ? 0 : (this.neu[l] && !opt.nosc ? M.scpit : M.pit); if (keep) t[l] += 0; }
      }
      return t;
    });
    const alt = D.map(d => opt.id === d.i || !!opt.nosc), any = alt.some(Boolean); let c = D.map(() => 0);
    for (let l = 1; l <= N; l++) {
      const live = D.map((d, k) => k).filter(k => D[k].fin || l <= D[k].last), prev = c.slice(), nx = c.slice(); live.forEach(k => nx[k] = c[k] + lapT[k][l]);
      if (any && l > 1) {
        const o = live.slice().sort((a, b) => prev[a] - prev[b]);
        for (let q = 1; q < o.length; q++) { const j = o[q]; for (let r = q - 1; r >= Math.max(0, q - 4); r--) { const i = o[r]; if (!(alt[i] || alt[j])) continue; if (nx[j] < nx[i] + .35 && nx[j] > nx[i] - 1.1) { const adv = lapT[i][l] - lapT[j][l]; if (adv < (l < 4 ? .3 : .7)) nx[j] = nx[i] + .4; } } }
        /* the field closes up behind a safety car */
        if (!opt.nosc && (this.neu[l] === 4 || this.neu[l] === 5) && this.neu[l + 1] !== 4 && this.neu[l + 1] !== 5) { const z = live.slice().sort((a, b) => nx[a] - nx[b]); let shift = 0; for (let q = 1; q < z.length; q++) { nx[z[q]] -= shift; const g = nx[z[q]] - nx[z[q - 1]]; if (g > 1.6 && g < 100 && (alt[z[q]] || alt[z[q - 1]])) { const s = g - 1.2; nx[z[q]] -= s; if (alt[z[q - 1]]) shift += s; } } }
      }
      c = nx; live.forEach(k => hist[k][l] = c[k]);
    }
    const order = D.map((d, k) => ({ d, k, t: c[k], out: !d.fin })).sort((a, b) => a.out - b.out || (a.out ? b.d.last - a.d.last : a.t - b.t)); order.forEach((o, i) => o.pos = i + 1); return { order, hist, lapT };
  }
}
let SG = null;
route(/^\/lab\/strategy(?:\/(\d{4})\/(\d+))?$/, async ([y, r], q, tok) => {
  const [M, L, c] = await Promise.all([dataFile('strat.json'), TEL.races('s'), LOCAL.load()]); if (stale(tok)) return; const ok = L.filter(o => M[o.y + '-' + o.r] && M[o.y + '-' + o.r].cp); const o = ok.find(x => x.y === +y && x.r === +r) || ok[0];
  SG = { M: M[o.y + '-' + o.r], o, ok, c, all: M }; const maes = Object.values(M).filter(v => v.mae).map(v => v.mae).sort((a, b) => a - b); SG.mae = maes[maes.length >> 1];
  return labTop('Strategy simulator', esc(o.y + ' ' + o.name) + (y && (o.y !== +y || o.r !== +r) ? ' (wet races can’t be simulated, so here’s another)' : ''), 'tyre') + '<div class="card tight rpsel">' + xsSelect('sgy', 'Season', uniq(ok.map(x => x.y)).map(v => [v, v]), o.y) + xsSelect('sgr', 'Race', ok.filter(x => x.y === o.y).sort(by(x => x.r)).map(x => [x.r, x.r + '. ' + gpShort(x.name)]), o.r) + '<a class="btn" href="#/race/' + o.y + '/' + o.r + '">Race report</a></div><div id="sgbox">' + loading('Loading the race…') + '</div>';
}, 'lab');
ROUTES[ROUTES.length - 1].fn.after = async main => {
  if (!SG) return; const { o, ok, c } = SG, tok = Router.token; $('#sgy').onchange = e => { const y = +e.target.value; location.hash = '#/lab/strategy/' + y + '/' + ok.filter(x => x.y === y).sort(by(x => x.r))[0].r; }; $('#sgr').onchange = e => location.hash = '#/lab/strategy/' + o.y + '/' + e.target.value;
  let S; try { S = await TEL.file(o.y + '-' + o.r + '-s'); } catch (e) { if (!stale(tok)) $('#sgbox').innerHTML = errBox(e); return; } if (stale(tok)) return;
  const X = new Strat(S, SG.M), box = $('#sgbox'), nm = d => dlast(drvOf(c, d.id)), start0 = X.real.order[1] || X.real.order[0]; SG.X = X; SG.id = start0.d.i; SG.nosc = false;
  const cur = () => X.D.find(d => d.i === SG.id), reset = () => { const d = cur(); SG.stops = d.stops.map(s => ({ ...s })); SG.start = d.start.cp; }; reset();
  const hasSC = X.neu.some(Boolean), cps = ['S', 'M', 'H'];
  box.innerHTML = sec('plan', 'Strategy', 'tyre', '<div class="card"><div class="row" style="margin-bottom:8px">' + xsSelect('sgd', 'Driver', X.real.order.filter(q => !q.out).map(q => [q.d.i, q.pos + '. ' + nm(q.d)]), SG.id) + (hasSC ? '<label class="ck"><input type="checkbox" id="sgn"> No safety cars</label>' : '') + '</div><div id="sgp"></div><div class="row" style="margin-top:10px"><button class="btn" id="sga">Add a stop</button><button class="btn" id="sgb">Find the best</button><button class="btn" id="sgx">Reset</button></div></div>') + '<div id="sgo"></div>' +
    '<p class="explain">Tyre wear, fuel burn and pit-lane time are fitted to this race’s own laps. Tested on laps held back from the fit, the typical miss is ' + SG.M.mae.toFixed(2) + 's a lap here and ' + SG.mae.toFixed(2) + 's across all races. Rivals keep their real strategies, and a car stuck behind another needs a clear pace advantage to pass. Compounds nobody used in this race are based on typical values.</p>';
  const plan = () => {
    const d = cur(), N = X.N, st = [{ cp: SG.start, a: 1 }].concat(SG.stops.slice().sort((a, b) => a.lap - b.lap).map(s => ({ cp: s.cp, a: s.lap + 1 }))), bar = s => s.map((x, i) => { const e = s[i + 1] ? s[i + 1].a - 1 : N; return '<i style="width:' + (e - x.a + 1) / N * 100 + '%;background:' + TYC[x.cp] + '">' + (e - x.a + 1) + '</i>'; }).join('');
    const sel = (v, k) => '<div class="seg cps" data-k="' + k + '">' + cps.map(p => '<button data-v="' + p + '" class="' + (p === v ? 'on' : '') + '" aria-label="' + CPN[p] + '"><span class="ty" style="--ty:' + TYC[p] + '">' + p + '</span></button>').join('') + '</div>';
    $('#sgp').innerHTML = '<div class="stb"><small>Raced</small><div>' + bar([{ cp: d.start.cp, a: 1 }].concat(d.stops.map(s => ({ cp: s.cp, a: s.lap + 1 })))) + '</div><small>Yours</small><div>' + bar(st) + '</div></div><div class="sgs"><div><b>Start</b><span></span>' + sel(SG.start, -1) + '<span></span></div>' + SG.stops.map((s, i) => '<div><b>Stop ' + (i + 1) + '</b><label><input type="range" min="2" max="' + (N - 2) + '" value="' + s.lap + '" data-i="' + i + '" aria-label="Lap for stop ' + (i + 1) + '"><em>Lap ' + s.lap + '</em></label>' + sel(s.cp, i) + '<button class="rm" data-i="' + i + '" aria-label="Remove stop ' + (i + 1) + '">×</button></div>').join('') + '</div>' + (uniq(st.map(x => x.cp)).length < 2 && !X.neu.includes(5) ? '<p class="explain" style="color:var(--red)">The rules need two different dry compounds, so this wouldn’t be legal.</p>' : '');
    $('#sga').disabled = SG.stops.length >= 4;
  };
  const res = () => {
    const d = cur(), R = X.run({ id: d.i, stops: SG.stops, start: SG.start, nosc: SG.nosc }), was = X.real.order.find(q => q.d === d), now = R.order.find(q => q.d === d), k = X.D.indexOf(d), same = JSON.stringify(SG.stops.map(s => [s.lap, s.cp])) === JSON.stringify(d.stops.map(s => [s.lap, s.cp])) && SG.start === d.start.cp && !SG.nosc, use = same ? X.real : R, w = use.order[0], me = use.order.find(q => q.d === d);
    const gap = (A, l) => { const b = Math.min(...X.D.map((_, i) => A.hist[i][l]).filter(v => v != null)); return A.hist[k][l] == null ? null : A.hist[k][l] - b; }, laps = Array.from({ length: X.N }, (_, i) => i + 1), col = legible(tcYear(d.tm, o.y));
    $('#sgo').innerHTML = '<div class="grid g3s">' + tile('Finish', ordinal(me.pos), 'was ' + ordinal(was.pos)) + tile('Gap to lead', me.pos === 1 ? 'Winner' : '+' + (me.t - w.t).toFixed(1) + '<small>s</small>', was.pos === 1 ? 'won it' : 'was +' + (was.t - X.real.order[0].t).toFixed(1) + 's') + tile('Race time', same ? 'As raced' : (R.order.find(q => q.d === d).t - was.t > 0 ? '+' : '−') + Math.abs(now.t - was.t).toFixed(1) + '<small>s</small>', SG.nosc ? 'no slow laps' : same ? '' : 'vs real race') + '</div>' +
      '<div class="grid g2"><div class="card"><div class="cardtitle">' + esc(nm(d)) + '’s gap to the lead</div>' + chart('line', { series: [{ name: 'Raced', label: 'Raced', color: 'var(--cmp)', dots: false, dash: '5 4', pts: laps.map(l => [l, gap(X.real, l)]).filter(p => p[1] != null && p[1] < 120) }, { name: 'Yours', label: same ? false : 'Yours', color: col, bold: true, dots: false, pts: laps.map(l => [l, gap(use, l)]).filter(p => p[1] != null && p[1] < 120) }], invert: true, yMin: 0, yFmt: v => v + 's', endLabels: true, alt: 'Gap to the lead by lap' }) + '</div><div class="card"><div class="cardtitle">Finishing order</div><div class="rank tight">' + use.order.slice(0, 12).map(q => { const a = X.real.order.find(z => z.d === q.d).pos; return '<div class="' + (q.d === d ? 'me' : '') + '"><b>' + (q.out ? '–' : q.pos) + '</b><span>' + sw(tcYear(q.d.tm, o.y)) + '<strong>' + esc(nm(q.d)) + '</strong></span>' + moveBadge(q.out ? 0 : a - q.pos) + '<em>' + (q.out ? 'Out' : q.pos === 1 ? 'Winner' : '+' + (q.t - w.t).toFixed(1)) + '</em></div>'; }).join('') + '</div></div></div>'; drawCharts($('#sgo'));
  };
  const upd = () => { plan(); res(); }; upd();
  $('#sgd').onchange = e => { SG.id = +e.target.value; reset(); upd(); }; const nn = $('#sgn'); if (nn) nn.onchange = () => { SG.nosc = nn.checked; res(); };
  $('#sga').onclick = () => { const s = SG.stops, last = s.length ? Math.max(...s.map(x => x.lap)) : 0; s.push({ lap: Math.min(X.N - 2, Math.round((last + X.N) / 2)), cp: SG.start === 'H' ? 'M' : 'H' }); s.sort((a, b) => a.lap - b.lap); upd(); }; $('#sgx').onclick = () => { reset(); SG.nosc = false; if (nn) nn.checked = false; upd(); };
  $('#sgb').onclick = () => { const b = $('#sgb'); b.disabled = true; b.textContent = 'Searching…'; setTimeout(() => {
    let best = null; const known = cps.filter(p => SG.M.cp[p]), P = known.length > 1 ? known : cps, d = cur(), N = X.N, tryIt = (start, stops) => { if (uniq([start, ...stops.map(s => s.cp)]).length < 2) return; const r = X.run({ id: d.i, stops, start, nosc: SG.nosc }).order.find(q => q.d === d), v = r.pos * 1000 + r.t / 1000; if (!best || v < best.v) best = { v, start, stops }; };
    for (const a of P) for (const b2 of P) for (let l = 6; l < N - 5; l += 1) tryIt(a, [{ lap: l, cp: b2 }]);
    for (const a of P) for (const b2 of P) for (const c2 of P) for (let l = 8; l < N - 16; l += 4) for (let m = l + 8; m < N - 6; m += 4) tryIt(a, [{ lap: l, cp: b2 }, { lap: m, cp: c2 }]);
    if (best) { SG.start = best.start; SG.stops = best.stops.map(s => ({ ...s })); } b.disabled = false; b.textContent = 'Find the best'; upd(); }, 30); };
  let t0; $('#sgp').addEventListener('input', e => { const i = e.target.dataset.i; if (i == null) return; SG.stops[i].lap = +e.target.value; delete SG.stops[i].free; delete SG.stops[i].age; e.target.nextElementSibling.textContent = 'Lap ' + e.target.value; clearTimeout(t0); t0 = setTimeout(res, 60); }); $('#sgp').addEventListener('change', e => { if (e.target.dataset.i != null) { SG.stops.sort((a, b) => a.lap - b.lap); upd(); } });
  $('#sgp').addEventListener('click', e => { const r = e.target.closest('.rm'), s = e.target.closest('.cps button'); if (r) { SG.stops.splice(+r.dataset.i, 1); upd(); } else if (s) { const k = +s.parentNode.dataset.k; if (k < 0) SG.start = s.dataset.v; else { SG.stops[k].cp = s.dataset.v; delete SG.stops[k].age; } upd(); } });
};

/* ---------- alternate history ---------- */
const PSYS = { real: ['As it was', null], p50: ['1950–59: 8-6-4-3-2', [8, 6, 4, 3, 2]], p61: ['1961–90: 9-6-4-3-2-1', [9, 6, 4, 3, 2, 1]], p91: ['1991–2002: 10-6-4-3-2-1', [10, 6, 4, 3, 2, 1]], p03: ['2003–09: 10-8-6-5-4-3-2-1', [10, 8, 6, 5, 4, 3, 2, 1]], p10: ['2010 on: 25-18-15…', [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]], win: ['Most wins', null] };
function altSeason(c, F, y, o) {
  const P = {}, ids = c.years[y].filter(i => c.res[i].length), own = +y >= 2010 ? 'p10' : y >= 2003 ? 'p03' : y >= 1991 ? 'p91' : y >= 1961 ? 'p61' : 'p50', gone = new Set(o.gone.map(d => c.dIdx.get(d)));
  const rules = o.sys !== 'real' || gone.size || o.fail !== 'no', sys = o.sys === 'real' ? PSYS[own][1] : PSYS[o.sys][1];
  ids.forEach((i, k) => {
    const add = (d, t, pts, pos) => { const p = P[d] || (P[d] = { d, t, pts: 0, w: 0, cum: Array(ids.length).fill(0), pos: [] }); p.t = t; p.pts += pts; p.cum[k] += pts; if (pos) { p.pos.push(pos); if (pos === 1) p.w++; } };
    if (!rules) { c.res[i].forEach(z => add(z[0], z[1], z[7] || 0, /^\d+$/.test(z[5]) ? z[6] : 0)); (c.spr[i] || []).forEach(z => add(z[0], z[1], z[7] || 0)); return; }
    let ord = [], seen = new Set(); c.res[i].forEach(z => { if (/^\d+$/.test(z[5]) && !seen.has(z[0])) { seen.add(z[0]); ord.push([z[0], z[1]]); } else if (!P[z[0]]) add(z[0], z[1], 0, 0); });
    if (o.fail !== 'no') (F[i] || []).filter(f => !seen.has(f[0]) && f[1] && (o.fail === 'all' || f[2] === 'm')).sort((a, b) => a[1] - b[1]).forEach(f => { const z = c.res[i].find(z => z[0] === f[0]); seen.add(f[0]); ord.splice(Math.min(f[1] - 1, ord.length), 0, [f[0], z[1]]); });
    ord = ord.filter(q => !gone.has(q[0])); ord.forEach(([d, t], n) => add(d, t, sys ? sys[n] || 0 : n ? 0 : 1, n + 1));
    if ((c.spr[i] || []).length && o.sys !== 'win') { const sp = y === '2021' || +y === 2021 ? [3, 2, 1] : [8, 7, 6, 5, 4, 3, 2, 1]; c.spr[i].filter(z => /^\d+$/.test(z[5]) && !gone.has(z[0])).forEach((z, n) => add(z[0], z[1], sp[n] || 0)); }
  });
  const L = Object.values(P).filter(p => !gone.has(p.d)), cnt = (p, n) => p.pos.filter(v => v === n).length; L.sort((a, b) => { if (b.pts !== a.pts) return b.pts - a.pts; for (let n = 1; n < 12; n++) { const q = cnt(b, n) - cnt(a, n); if (q) return q; } return 0; }); L.forEach(p => { let s = 0; p.cum = p.cum.map(v => s += v); }); return { L, ids, rules };
}
let AH = null;
route(/^\/lab\/history$/, async (p, q, tok) => {
  const [F, c] = await Promise.all([dataFile('alt.json'), LOCAL.load()]); if (stale(tok)) return; const ys = Object.keys(c.DS).map(Number).sort((a, b) => b - a);
  AH = { F, c, ys, y: ys.includes(+q.get('y')) ? +q.get('y') : 2021, sys: PSYS[q.get('sys')] ? q.get('sys') : 'real', fail: ['no', 'car', 'all'].includes(q.get('fail')) ? q.get('fail') : 'no', gone: (q.get('gone') || '').split(',').filter(d => c.dIdx.has(d)) };
  return labTop('Alternate history', 'Change the rules, or who turned up, and re-run any championship.', 'swap') + '<div class="card ahc"><label>Season ' + xsSelect('ahy', 'Season', ys.map(y => [y, y]), AH.y) + '</label><label>Points ' + xsSelect('ahs', 'Points system', Object.entries(PSYS).map(([k, v]) => [k, v[0]]), AH.sys) + '</label><label>Retirements ' + xsSelect('ahf', 'Retirements', [['no', 'As they happened'], ['car', 'No car failures'], ['all', 'Nobody retires']], AH.fail) + '</label><label>Leave out <select id="ahg" aria-label="Leave out a driver"></select></label><div id="ahp" class="full"></div></div><div id="aho"></div>' +
    sec('every', 'Champions who change', 'trophy', '<div class="card"><p class="explain" id="ahn"></p><div id="ahe"></div></div>');
}, 'lab');
ROUTES[ROUTES.length - 1].fn.after = main => {
  if (!AH) return; const { F, c } = AH, D = i => c.drv[i], champ = y => c.DS[y][1][0][0];
  const draw = () => {
    const y = AH.y, base = altSeason(c, F, y, { sys: 'real', fail: 'no', gone: [] }), R = altSeason(c, F, y, AH), off = c.DS[y][1], rk = new Map(off.map((z, i) => [z[0], i + 1])), real = champ(y), now = R.L[0].d, col = p => legible(tcYear(c.CK[p.t], y)); setQ({ y, sys: AH.sys === 'real' ? null : AH.sys, fail: AH.fail === 'no' ? null : AH.fail, gone: AH.gone.join(',') || null });
    $('#ahg').innerHTML = '<option value="">Choose a driver</option>' + off.slice(0, 30).filter(z => !AH.gone.includes(c.DK[z[0]])).map(z => xsOpt(c.DK[z[0]], dname(D(z[0])))).join(''); $('#ahp').innerHTML = AH.gone.map(d => '<button class="pill" data-g="' + d + '">Without ' + esc(dlast(D(c.dIdx.get(d)))) + ' ×</button>').join('');
    const used = {}, top = R.L.slice(0, 5), names = c.years[y].filter(i => c.res[i].length).map(i => gpShort(c.R[i][3])), unit = AH.sys === 'win' ? 'wins' : 'points';
    $('#aho').innerHTML = '<div class="oneh" style="--c:' + col(R.L[0]) + '">' + icon('trophy', '', 28) + '<div><b>' + esc(dname(D(now))) + '</b><span>' + (R.rules ? (now === real ? 'Still the ' + y + ' champion' : y + ' champion instead of ' + esc(dname(D(real)))) : y + ' champion') + (R.L[1] ? ', ' + fmtPts(R.L[0].pts) + ' to ' + fmtPts(R.L[1].pts) + ' over ' + esc(dlast(D(R.L[1].d))) : '') + '</span></div></div>' +
      sec('chart', 'Title fight', 'line', '<div class="card">' + chart('line', { series: top.map((p, i) => { let k = col(p); if (used[k]) k = mixC(k, document.documentElement.dataset.theme === 'dark' ? '#ffffff' : '#000000', .45); used[k] = 1; return { name: dlast(D(p.d)), label: mobile() ? dshort(D(p.d)) : dlast(D(p.d)), color: k, bold: !i, pts: p.cum.map((v, r) => [r + 1, v, dname(D(p.d)) + ' after ' + names[r] + ': ' + fmtPts(v)]) }; }), yMin: 0, endLabels: true, xTicks: names.map((_, i) => [i + 1, String(i + 1)]), alt: 'Running total by round' }) + '</div>') +
      sec('tab', 'Final standings', 'grid', '<div class="card">' + table([{ k: 'r', label: abbr('Pos'), n: 1 }, { k: 'mv', label: '', n: 1, nosort: 1, fmt: r => r.o ? moveBadge(r.o - r.r) : '' }, { k: 'n', label: 'Driver', cls: 'nm', val: r => dlast(D(r.d)), fmt: r => sw(tcYear(c.CK[r.t], y)) + dlink(D(r.d)) }, { k: 'pts', label: AH.sys === 'win' ? 'Wins' : 'Points', n: 1, fmt: r => fmtPts(r.pts) }].concat(AH.sys === 'win' ? [] : [{ k: 'w', label: 'Wins', n: 1 }], [{ k: 'op', label: 'Official', n: 1, fmt: r => r.op == null ? '—' : fmtPts(r.op) }]), R.L.slice(0, 25).map((p, i) => ({ ...p, r: i + 1, o: rk.get(p.d), op: off.find(z => z[0] === p.d)?.[1] })), { sort: 'r', dir: 1, hl: r => r.d === real }) + '<p class="explain">' + (y < 1991 ? 'Before 1991 only a driver’s best results counted, so the official total can be lower than the sum of every race. Here everything counts. ' : '') + (R.rules ? 'Points go by finishing position. Fastest-lap points and half-points races aren’t included. ' : '') + (AH.fail !== 'no' ? 'A car that stopped is given the place it was running in at the time, or its grid place for races before 1982.' : '') + '</p></div>'); drawCharts($('#aho'));
    if (!R.rules) { $('#ahn').textContent = 'Pick another points system, or change how retirements count, to see which world champions would change.'; $('#ahe').innerHTML = ''; return; }
    const o = { ...AH, gone: AH.gone }, ch = AH.ys.map(v => ({ y: v, a: champ(v), b: altSeason(c, F, v, o).L[0]?.d })).filter(q => q.b != null && q.a !== q.b), T = {}; AH.ys.forEach(v => { const b = altSeason(c, F, v, o).L[0]?.d; if (b != null) T[b] = (T[b] || 0) + 1; });
    const t2 = Object.entries(T).sort((a, b) => b[1] - a[1]).slice(0, 8); $('#ahn').textContent = 'With these settings applied to every season, ' + ch.length + ' of ' + AH.ys.length + ' titles go to someone else.' + (y < 1991 || ch.some(q => q.y < 1991) ? ' Some of the older ones change only because every result counts here.' : '');
    $('#ahe').innerHTML = '<div class="grid g2"><div><div class="cardtitle">Titles changed</div><div class="rank tight ahl">' + ch.map(q => '<button data-y="' + q.y + '"><b>' + q.y + '</b><span><strong>' + esc(dlast(D(q.b))) + '</strong><small>not ' + esc(dlast(D(q.a))) + '</small></span></button>').join('') + '</div></div><div><div class="cardtitle">Most titles</div>' + chart('hbar', { items: t2.map(([d, n]) => ({ label: dlast(D(+d)), value: n, color: 'var(--red)', tip: dname(D(+d)) + ': ' + n })) }) + '</div></div>'; drawCharts($('#ahe'));
  };
  draw(); $('#ahy').onchange = e => { AH.y = +e.target.value; AH.gone = []; draw(); }; $('#ahs').onchange = e => { AH.sys = e.target.value; draw(); }; $('#ahf').onchange = e => { AH.fail = e.target.value; draw(); }; $('#ahg').onchange = e => { if (e.target.value) AH.gone.push(e.target.value); draw(); };
  main.addEventListener('click', e => { const g = e.target.closest('[data-g]'), y = e.target.closest('[data-y]'); if (!$('#ahy')) return; if (g && g.tagName === 'BUTTON') { AH.gone = AH.gone.filter(d => d !== g.dataset.g); draw(); } else if (y) { AH.y = +y.dataset.y; $('#ahy').value = AH.y; draw(); scrollTo(0, 0); } });
};
