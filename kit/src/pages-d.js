/* ===== Trends: what suits whom, within a rules era ===== */
const ERAS = [{ id: '2026', label: '2026 rules', from: 2026, to: 9999, note: 'New power units, active aerodynamics and smaller, lighter cars arrived for 2026.' }];
const TR_CODE = { albert_park: 'AUS', shanghai: 'CHN', suzuka: 'JPN', miami: 'MIA', villeneuve: 'CAN', monaco: 'MON', catalunya: 'BCN', red_bull_ring: 'AUT', silverstone: 'GBR', spa: 'BEL', hungaroring: 'HUN', zandvoort: 'NED', monza: 'ITA', madring: 'MAD', baku: 'AZE', sepang: 'MAS', marina_bay: 'SIN', americas: 'USA', rodriguez: 'MEX', interlagos: 'BRA', vegas: 'LAS', losail: 'QAT', yas_marina: 'ABU' };
const TR = { ent: 'team', met: 'both', era: ERAS[ERAS.length - 1], D: null, pick: null, trait: null };
const TR_MIN = 8;
const mean = a => a.length ? sum(a) / a.length : null;
const signed = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d);
function pearson(xs, ys) {
  const n = xs.length; if (n < 6) return null;
  const mx = mean(xs), my = mean(ys); let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}
function divCol(v, max) { const t = Math.min(1, Math.abs(v) / max); return 'color-mix(in srgb,' + (v >= 0 ? 'var(--good)' : 'var(--bad)') + ' ' + Math.round(t * 85) + '%,var(--card2))'; }

/* weekend-by-weekend positions for every team and driver in the era */
async function trendData(era) {
  const top = Math.min(era.to, +CUR || era.from), ents = { team: new Map(), driver: new Map() }, cols = [];
  for (let y = era.from; y <= top; y++) {
    const [rcs, qs] = await Promise.all([seasonResults(y).catch(() => []), races(y + '/qualifying.json').catch(() => [])]);
    const qm = new Map(qs.map(r => [+r.round, r.QualifyingResults || []]));
    for (const r of rcs) {
      const R = r.Results || []; if (R.length < 10) continue;
      const cid = r.Circuit.circuitId, key = y + '-' + r.round, Q = qm.get(+r.round) || [];
      if (!cols.find(c => c.id === cid)) cols.push({ id: cid, name: r.Circuit.circuitName, loc: r.Circuit.Location.locality, code: TR_CODE[cid] || fold(r.Circuit.Location.locality).slice(0, 3).toUpperCase() });
      const add = (kind, id, name, colour, href, q, f) => {
        let e = ents[kind].get(id); if (!e) ents[kind].set(id, e = { id, name, kind, href, wk: new Map() });
        e.colour = colour; e.last = y;
        e.wk.set(key, { cid, q, r: f });
      };
      const grp = (arr, f) => { const m = new Map(); arr.forEach(x => { const k = f(x); (m.get(k) || m.set(k, []).get(k)).push(x); }); return m; };
      const fin = x => /^\d+$/.test(x.positionText || '') ? +x.position : null;
      const teams = grp(R, x => x.Constructor.constructorId);
      teams.forEach((rows, id) => {
        const C = rows[0].Constructor, qq = Q.filter(x => x.Constructor.constructorId === id).map(x => +x.position);
        add('team', id, C.name, tcYear(id, y), '#/team/' + id, mean(qq), mean(rows.map(fin).filter(v => v != null)));
      });
      R.forEach(x => {
        const D = x.Driver, qd = Q.find(z => z.Driver.driverId === D.driverId);
        add('driver', D.driverId, dname(D), tcYear(x.Constructor.constructorId, y), '#/driver/' + D.driverId, qd ? +qd.position : null, fin(x));
      });
    }
  }
  /* per entity: own averages, then each weekend as places better (+) or worse (−) than that average */
  const tyres = await tyreData();
  for (const kind of ['team', 'driver']) {
    const list = [...ents[kind].values()].filter(e => e.wk.size >= TR_MIN);
    list.forEach(e => {
      const w = [...e.wk.values()];
      e.aq = mean(w.map(x => x.q).filter(v => v != null)); e.ar = mean(w.map(x => x.r).filter(v => v != null));
      e.avg = mean([e.aq, e.ar].filter(v => v != null));
      e.d = {}; /* metric -> circuit -> mean delta */
      for (const m of ['quali', 'race', 'both']) {
        const by = new Map();
        w.forEach(x => {
          const dq = x.q != null && e.aq != null ? e.aq - x.q : null, dr = x.r != null && e.ar != null ? e.ar - x.r : null;
          const v = m === 'quali' ? dq : m === 'race' ? dr : mean([dq, dr].filter(z => z != null));
          if (v == null) return; (by.get(x.cid) || by.set(x.cid, []).get(x.cid)).push(v);
        });
        e.d[m] = new Map([...by].map(([c, a]) => [c, mean(a)]));
      }
      e.r = {};
      for (const m of ['quali', 'race', 'both']) {
        e.r[m] = {};
        TY_METRICS.forEach(([k]) => {
          const pts = cols.filter(c => e.d[m].has(c.id) && tyres[c.id] && tyres[c.id].score[k] != null).map(c => [tyres[c.id].score[k], e.d[m].get(c.id)]);
          e.r[m][k] = pearson(pts.map(p => p[0]), pts.map(p => p[1]));
        });
      }
    });
    list.sort(by(e => e.avg)); ents[kind] = list;
  }
  return { ents, cols, tyres, seasons: top - era.from + 1 };
}

const trShort = e => e.kind === 'driver' ? e.name.split(' ').slice(-1)[0] : e.name.replace(' F1 Team', '').replace('Aston Martin', 'Aston');
function trLabelTop(e, m, n, dir) {
  const a = [...e.d[m]].filter(([, v]) => dir > 0 ? v > 0 : v < 0).sort(by(x => x[1] * -dir));
  return a.slice(0, n).map(([c, v]) => (TY_NAME[c] || c) + ' ' + signed(v));
}
function trPattern(e, m) {
  const f = TY_METRICS.map(([k, l]) => [k, l, e.r[m][k]]).filter(x => x[2] != null && Math.abs(x[2]) >= .4).sort(by(x => -Math.abs(x[2]))).slice(0, 2);
  if (!f.length) return '<span class="muted">No clear pattern</span>';
  return f.map(x => '<b>' + (x[2] > 0 ? 'High ' : 'Low ') + esc(x[1].toLowerCase()) + '</b> <span class="muted">' + signed(x[2], 2).replace(/([+−])0\./, '$1.') + '</span>').join(', ');
}
function trBody(T) {
  const E = T.ents[TR.ent], m = TR.met, name = TR.ent === 'team' ? 'team' : 'driver';
  if (!E.length) return '<div class="card empty">Not enough races yet. A ' + name + ' needs at least ' + TR_MIN + ' race weekends in this era.</div>';
  const max = 3;
  const heat = {
    cols: T.cols.map(c => c.code),
    labelW: mobile() ? 78 : 130,
    cw: mobile() ? 28 : 0,
    rows: E.map(e => ({
      label: e.name, short: trShort(e), href: e.href,
      cells: T.cols.map(c => { const v = e.d[m].get(c.id); return v == null ? null : { color: divCol(v, max), text: Math.abs(v) >= 0.5 ? signed(v, 0).replace('+0', '') : '', tc: Math.abs(v) > 2 ? '#fff' : 'var(--text)', tip: e.name + ' at ' + c.name + ': ' + signed(v) + ' places ' + (v >= 0 ? 'better' : 'worse') + ' than their own average' }; })
    }))
  };
  const rheat = {
    cols: TY_METRICS.map(x => TY_SHORT[x[0]]), labelW: heat.labelW, cw: mobile() ? 40 : 0,
    rows: E.map(e => ({
      label: e.name, short: trShort(e), href: e.href,
      cells: TY_METRICS.map(([k, l]) => { const r = e.r[m][k]; return r == null ? null : { color: divCol(r, .7), text: r.toFixed(1).replace('0.', '.').replace('-', '−'), tc: Math.abs(r) > .45 ? '#fff' : 'var(--text)', tip: e.name + ': ' + (r >= 0 ? 'better' : 'worse') + ' than their own average at tracks that score high on ' + l.toLowerCase() + ' (correlation ' + r.toFixed(2) + ')' }; })
    }))
  };
  /* strongest single link to feature */
  if (!TR.pick || !E.find(e => e.id === TR.pick)) {
    let best = null; E.forEach(e => TY_METRICS.forEach(([k]) => { const r = e.r[m][k]; if (r != null && (!best || Math.abs(r) > Math.abs(best[2]))) best = [e.id, k, r]; }));
    TR.pick = best ? best[0] : E[0].id; TR.trait = best ? best[1] : TY_METRICS[0][0];
  }
  const rows = E.map(e => ({ e }));
  let h = sec('where', 'Where they beat their own average', 'bolt',
    '<div class="card"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px"><b>Places better or worse than their ' + name + ' average</b>' + seg('trm', [['both', 'Qualifying and race'], ['quali', 'Qualifying'], ['race', 'Race']], m) + '</div>' +
    chart('heat', heat, 'Places gained or lost against their own season average at each circuit') +
    '<p class="explain">Green means they did better here than they usually do, red means worse. Numbers are places. ' + (TR.ent === 'team' ? 'A team’s figure is the average of its two cars.' : 'Race figures leave out races the driver didn’t finish.') + '</p></div>');
  h += sec('themes', 'What suits each ' + name, 'track',
    '<div class="card"><b>Do they like a type of track?</b>' + chart('heat', rheat, 'How each ' + name + '’s results move with each track trait') +
    '<p class="explain">Each box links a ' + name + '’s results to a track trait. Green: they beat their own average where the trait is high. Red: they do better where it is low. Strong links start around .4. The trait scores come from the <a href="#/tracks">tyre guide</a>.</p></div>' +
    '<div class="card" style="margin-top:12px">' + table([
      { k: 'nm', label: name === 'team' ? 'Team' : 'Driver', cls: 'nm', val: r => r.e.name, fmt: r => sw(r.e.colour) + '<a href="' + r.e.href + '">' + esc(r.e.name) + '</a>' },
      { k: 'best', label: 'Best tracks', cls: 'nm wrapc', val: r => r.e.name, fmt: r => esc(trLabelTop(r.e, m, 3, 1).join(', ')) },
      { k: 'worst', label: 'Hardest tracks', cls: 'nm wrapc', val: r => r.e.name, fmt: r => esc(trLabelTop(r.e, m, 3, -1).join(', ')) },
      { k: 'pat', label: 'Leans towards', cls: 'nm wrapc', val: r => r.e.name, fmt: r => trPattern(r.e, m) }
    ], rows, { sort: null }) + '</div>');
  const ent = E.find(e => e.id === TR.pick), tk = TR.trait, tn = TY_METRICS.find(x => x[0] === tk)[1];
  h += sec('evidence', 'See the pattern', 'chart', '<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:8px"><select id="trent" aria-label="' + name + '">' + E.map(e => '<option value="' + esc(e.id) + '"' + (e.id === TR.pick ? ' selected' : '') + '>' + esc(e.name) + '</option>').join('') + '</select>' +
    '<select id="trtrait" aria-label="Track trait">' + TY_METRICS.map(x => '<option value="' + x[0] + '"' + (x[0] === tk ? ' selected' : '') + '>' + esc(x[1]) + '</option>').join('') + '</select></div><div id="trev">' + trScatter(T, ent, tk) + '</div></div>');
  return h;
}
function trScatter(T, e, k) {
  const m = TR.met, tn = TY_METRICS.find(x => x[0] === k)[1];
  const pts = T.cols.filter(c => e.d[m].has(c.id) && T.tyres[c.id] && T.tyres[c.id].score[k] != null).map(c => ({ x: T.tyres[c.id].score[k], y: e.d[m].get(c.id), c }));
  if (pts.length < 4) return '<div class="empty">Not enough circuits to plot.</div>';
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y), mx = mean(xs), my = mean(ys); let sxx = 0, sxy = 0; pts.forEach(p => { sxx += (p.x - mx) ** 2; sxy += (p.x - mx) * (p.y - my); });
  const sl = sxx ? sxy / sxx : 0, ic = my - sl * mx, ymax = Math.max(3, Math.ceil(Math.max(...ys.map(Math.abs)))), r = e.r[m][k];
  const spec = { xDom: [.5, 5.5], yDom: [-ymax, ymax], ratio: .55, xTicks: [1, 2, 3, 4, 5], zero: true, line: [[1, ic + sl], [5, ic + sl * 5]], pts: pts.map(p => ({ x: p.x, y: p.y, r: 6, bold: true, color: p.y >= 0 ? 'var(--good)' : 'var(--bad)', tip: p.c.name + ': ' + tn.toLowerCase() + ' ' + p.x.toFixed(1) + ' out of 5, ' + signed(p.y) + ' places vs own average', href: '#/track/' + p.c.id })) };
  return chart('scatter', spec, e.name + ' against track ' + tn.toLowerCase()) + '<p class="explain"><b>' + esc(e.name) + '</b>: each dot is a circuit, further right means more ' + esc(tn.toLowerCase()) + '. ' + (r == null ? '' : Math.abs(r) < .25 ? 'Hardly any link here (' + r.toFixed(2).replace('0.', '.') + ').' : 'The line slopes ' + (sl > 0 ? 'up' : 'down') + ': they do ' + (sl > 0 ? 'better' : 'worse') + ' as ' + esc(tn.toLowerCase()) + ' rises (' + signed(r, 2).replace(/([+−])0\./, '$1.') + ').') + '</p>';
}
route(/^\/trends$/, async (p, q, tok) => {
  if (!CUR) await loadCurrent();
  const era = TR.era, T = await trendData(era); if (stale(tok)) return;
  TR.D = T;
  return '<h1 class="page">Trends</h1><p class="sub">Which tracks suit which ' + (TR.ent === 'team' ? 'teams' : 'drivers') + ', judged inside one set of rules. ' + esc(era.label) + ': ' + esc(era.note) + '</p>' +
    '<div class="row" style="gap:10px;flex-wrap:wrap;margin:6px 0 12px">' + seg('tre', [['team', 'Teams'], ['driver', 'Drivers']], TR.ent) + '<span class="muted small">' + T.seasons + (T.seasons === 1 ? ' season' : ' seasons') + ' so far, ' + T.cols.length + ' circuits</span></div>' +
    '<div id="trbody">' + trBody(T) + '</div>' +
    '<div class="card" style="margin-top:12px">' + collapsible('Small samples, so treat these as leanings.', 'There are only about ' + T.cols.length + ' circuits per season, so one odd weekend (a crash, a safety car, rain) can swing a result. A pattern that holds across several traits, or across seasons, is more believable than a single strong box. Rules eras are kept apart on purpose: cars from different rules would blur the answer. Each team’s or driver’s own average sets the baseline, so a slow team that is unusually good at one circuit still shows green.') + '</div>';
}, 'trends');
ROUTES[ROUTES.length - 1].fn.after = main => {
  setChips([['where', 'Where they shine'], ['themes', 'What suits them'], ['evidence', 'The pattern']]);
  const T = TR.D; if (!T) return;
  const redo = () => { $('#trbody').innerHTML = trBody(T); drawCharts($('#trbody')); wire(); };
  const wire = () => {
    const a = $('#trent'), b = $('#trtrait'); if (!a) return;
    const upd = () => { TR.pick = a.value; TR.trait = b.value; const e = T.ents[TR.ent].find(x => x.id === TR.pick); $('#trev').innerHTML = trScatter(T, e, TR.trait); drawCharts($('#trev')); };
    a.onchange = b.onchange = upd;
  };
  onSeg(main, 'tre', v => { TR.ent = v; TR.pick = null; const s = $('.sub'); if (s) s.innerHTML = s.innerHTML.replace(/Which tracks suit which \w+/, 'Which tracks suit which ' + (v === 'team' ? 'teams' : 'drivers')); redo(); });
  onSeg(main, 'trm', v => { TR.met = v; redo(); });
  wire();
};
