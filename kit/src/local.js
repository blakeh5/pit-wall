/* ---------- Self-hosted history ----------
   data/core.json holds every race, result, qualifying, sprint and final standings table,
   built from the TracingInsights RaceData mirror and refreshed daily by a GitHub Action.
   LOCAL.query(path) answers the same Ergast-style paths the site asks Jolpica for, in the
   same shape. It returns null when the live service should answer instead:
   - schedules for a season that still has races to come (session times can change)
   - anything in a season where a finished race has no results here yet */
const LOCAL = {
  core: null, loading: null, laps: new Map(),
  /* lap files never change once a race is done, so they are stored by race, not by data version */
  LK: 'local:laps2:',
  async fetchLap(k) { const res = await fetch('data/laps/' + k + '.json'); return res.ok ? res.json() : null; },
  async load() {
    if (this.core) return this.core;
    if (!this.loading) this.loading = (async () => {
      const ver = await fetch('data/version.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : {}).catch(() => ({}));
      const key = 'local:core:' + (ver.v || 0), hit = await Cache.get(key);
      let c = hit && hit.d;
      if (!c) {
        const r = await fetch('data/core.json' + (ver.v ? '?v=' + ver.v : ''));
        if (!r.ok) throw new Error('no local data');
        c = await r.json(); await Cache.set(key, { t: Date.now(), d: c });
      }
      return this.prep(c);
    })().catch(e => { this.loading = null; throw e; });
    return this.loading;
  },
  prep(c) {
    const s = x => x == null ? undefined : String(x);
    c.drv = c.D.map((d, i) => {
      const o = { driverId: c.DK[i], url: d[6] || '', givenName: d[2], familyName: d[3], dateOfBirth: d[4] || '', nationality: d[5] };
      if (d[0]) o.permanentNumber = d[0]; if (d[1]) o.code = d[1]; return o;
    });
    c.con = c.C.map((x, i) => ({ constructorId: c.CK[i], url: x[2] || '', name: x[0], nationality: x[1] }));
    c.cir = c.CI.map((x, i) => ({ circuitId: c.CIK[i], url: x[5] || '', circuitName: x[0], Location: { lat: s(x[3]), long: s(x[4]), locality: x[1], country: x[2] } }));
    c.dIdx = new Map(c.DK.map((k, i) => [k, i])); c.cIdx = new Map(c.CK.map((k, i) => [k, i])); c.ciIdx = new Map(c.CIK.map((k, i) => [k, i]));
    c.lapSet = new Set(c.laps);
    c.years = {}; c.R.forEach((r, i) => (c.years[r[0]] || (c.years[r[0]] = [])).push(i));
    this.core = c; return c;
  },
  race(c, i) {
    const r = c.R[i], o = { season: String(r[0]), round: String(r[1]), url: r[6] || '', raceName: r[3], Circuit: c.cir[r[2]], date: r[4] };
    if (r[5]) o.time = r[5] + 'Z';
    for (const k in r[7]) { const [d, t] = r[7][k]; o[k] = { date: d }; if (t) o[k].time = t + 'Z'; }
    return o;
  },
  result(c, z) {
    const s = x => x == null ? undefined : String(x);
    const o = { number: s(z[2]), position: s(z[6]), positionText: z[5], points: s(z[7]), Driver: c.drv[z[0]], Constructor: c.con[z[1]],
      grid: s(z[3]), laps: s(z[8]), status: c.SK[z[15]] || '' };
    if (z[9] || z[10]) o.Time = { millis: s(z[10]), time: z[9] || '' };
    if (z[11] || z[13]) { o.FastestLap = { lap: s(z[11]), Time: { time: z[13] || '' } }; if (z[12] != null) o.FastestLap.rank = s(z[12]); if (z[14]) o.FastestLap.AverageSpeed = { units: 'kph', speed: s(z[14]) }; }
    return o;
  },
  qres(c, z) {
    const o = { number: z[2] == null ? undefined : String(z[2]), position: String(z[3]), Driver: c.drv[z[0]], Constructor: c.con[z[1]] };
    if (z[4]) o.Q1 = z[4]; if (z[5]) o.Q2 = z[5]; if (z[6]) o.Q3 = z[6]; return o;
  },
  /* true when this season's local data can't be trusted to be complete */
  stale(c, y, needSched) {
    const ids = c.years[y]; if (!ids) return true;
    const now = Date.now();
    for (const i of ids) {
      const r = c.R[i], t = Date.parse(r[4] + 'T' + (r[5] || '12:00:00') + 'Z');
      if (t > now) { if (needSched) return true; continue; }
      if (now - t > 4 * HOUR && !c.res[i].length) return true;
    }
    return false;
  },
  RES: new Set(['races', 'results', 'qualifying', 'sprint', 'laps', 'pitstops', 'driverstandings', 'constructorstandings', 'drivers', 'constructors', 'circuits', 'seasons', 'status', 'fastest', 'grid']),
  parse(path) {
    const t = path.split('?')[0].replace(/\.json$/, '').split('/').filter(Boolean);
    const q = { f: {} }; let i = 0;
    if (t[i] === 'current' || /^\d{4}$/.test(t[i])) { q.season = t[i]; i++; if (/^(\d+|last)$/.test(t[i] || '')) { q.round = t[i]; i++; } }
    while (i < t.length) {
      const name = t[i], val = t[i + 1];
      if (!this.RES.has(name)) return null;
      if (val !== undefined && !this.RES.has(val)) {
        if (i + 2 >= t.length) { q.res = name; q.val = val; } else q.f[name] = val;
        i += 2;
      } else { if (i === t.length - 1) q.res = name; else return null; i++; }
    }
    if (!q.res) q.res = 'races';
    return q;
  },
  async query(path, force) {
    const q = this.parse(path); if (!q) return null;
    const c = await this.load();
    const maxY = Math.max(...Object.keys(c.years).map(Number));
    if (q.season === 'current') { if (!force) return null; q.season = String(maxY); }
    const y = q.season ? +q.season : null;
    const sched = q.res === 'races' && !q.f.drivers && !q.f.constructors;
    if (y && y > maxY) return null;
    if (force) { /* use whatever is here */ } else
    /* only the newest season can be incomplete; history queries with no season always come from here */
    if (y && y >= maxY - 1 && this.stale(c, y, sched)) return null;
    const f = q.f, ids = (y ? c.years[y] || [] : c.R.map((_, i) => i)).filter(i => {
      const r = c.R[i];
      if (q.round) { const last = c.years[r[0]].filter(j => c.res[j].length).map(j => c.R[j][1]).pop(); if (r[1] !== (q.round === 'last' ? last : +q.round)) return false; }
      if (f.circuits && c.CIK[r[2]] !== f.circuits) return false;
      return true;
    });
    const di = f.drivers != null ? c.dIdx.get(f.drivers) : null, ci = f.constructors != null ? c.cIdx.get(f.constructors) : null;
    if ((f.drivers && di == null) || (f.constructors && ci == null)) return { total: 0, Races: [] };
    const keep = z => (di == null || z[0] === di) && (ci == null || z[1] === ci) && (f.grid == null || z[3] === +f.grid) &&
      (f.results == null || z[6] === +f.results) && (f.fastest == null || z[12] === +f.fastest);
    const wrap = (key, arr, extra) => ({ ...(y ? { season: String(y) } : {}), ...(q.round ? { round: q.round } : {}), ...extra, [key]: arr, total: arr.length });
    const resRows = (tab, i, more) => tab[i].filter(z => keep(z) && (!more || more(z)));
    switch (q.res) {
      case 'races': {
        const out = ids.filter(i => (di == null && ci == null) || c.res[i].some(keep)).map(i => this.race(c, i));
        return wrap('Races', out);
      }
      case 'results': case 'sprint': {
        const tab = q.res === 'sprint' ? c.spr : c.res, field = q.res === 'sprint' ? 'SprintResults' : 'Results';
        const pos = q.val != null ? +q.val : null;
        const out = [];
        for (const i of ids) { const rs = resRows(tab, i, pos == null ? null : z => z[6] === pos && /^\d+$/.test(z[5])); if (rs.length) out.push({ ...this.race(c, i), [field]: rs.map(z => this.result(c, z)) }); }
        return wrap('Races', out);
      }
      case 'fastest': {
        const n = +q.val, out = [];
        for (const i of ids) { const rs = c.res[i].filter(z => keep(z) && z[12] === n); if (rs.length) out.push({ ...this.race(c, i), Results: rs.map(z => this.result(c, z)) }); }
        return wrap('Races', out);
      }
      case 'qualifying': {
        const pos = q.val != null ? +q.val : null, out = [];
        for (const i of ids) {
          const rs = c.q[i].filter(z => (di == null || z[0] === di) && (ci == null || z[1] === ci) && (pos == null || z[3] === pos));
          if (rs.length) out.push({ ...this.race(c, i), QualifyingResults: rs.map(z => this.qres(c, z)) });
        }
        return wrap('Races', out);
      }
      case 'laps': case 'pitstops': {
        if (ids.length !== 1) return null;
        const i = ids[0], r = c.R[i];
        if (!c.lapSet.has(i)) return wrap('Races', []);
        const k = r[0] + '-' + r[1];
        let d = this.laps.get(k);
        if (!d) {
          const hit = await Cache.get(this.LK + k);
          d = hit && hit.d;
          if (!d) { d = await this.fetchLap(k); if (!d) return null; await Cache.set(this.LK + k, { t: Date.now(), d }); }
          this.laps.set(k, d);
        }
        const dref = f.drivers;
        if (q.res === 'laps') {
          const L = d.L.filter(l => q.val == null || l[0] === +q.val).map(l => ({ number: String(l[0]), Timings: l[1].filter(t => !dref || t[0] === dref).map(t => ({ driverId: t[0], position: String(t[1]), time: t[2] })) }));
          return wrap('Races', L.length ? [{ ...this.race(c, i), Laps: L }] : []);
        }
        const P = d.P.filter(p => !dref || p[0] === dref).map(p => ({ driverId: p[0], lap: String(p[1]), stop: String(p[2]), time: p[3], duration: p[4] }));
        return wrap('Races', P.length ? [{ ...this.race(c, i), PitStops: P }] : []);
      }
      case 'driverstandings': case 'constructorstandings': {
        const isD = q.res === 'driverstandings', S = isD ? c.DS : c.CS, ys = y ? [y] : Object.keys(S).map(Number).sort((a, b) => a - b);
        const lists = [];
        for (const yy of ys) {
          const e = S[yy]; if (!e) continue;
          let rows = e[1];
          if (isD && di != null) rows = rows.filter(z => z[0] === di);
          if (!isD && ci != null) rows = rows.filter(z => z[0] === ci);
          if (q.val != null) rows = rows.filter(z => z[2] === +q.val);
          if (isD && ci != null) { const ds = new Set(); for (const i of c.years[yy]) for (const z of c.res[i]) if (z[1] === ci) ds.add(z[0]); rows = rows.filter(z => ds.has(z[0])); }
          if (!rows.length) continue;
          const teams = isD ? (() => { const m = new Map(); for (const i of c.years[yy]) for (const z of c.res[i]) { const a = m.get(z[0]) || []; if (!a.includes(z[1])) a.push(z[1]); m.set(z[0], a); } return m; })() : null;
          const s = x => x == null ? '' : String(x);
          lists.push({ season: String(yy), round: String(e[0]), [isD ? 'DriverStandings' : 'ConstructorStandings']: rows.map(z => {
            const o = { position: s(z[2]), positionText: z[3], points: s(z[1]), wins: s(z[4]) };
            if (isD) { o.Driver = c.drv[z[0]]; o.Constructors = (teams.get(z[0]) || []).map(k => c.con[k]); } else o.Constructor = c.con[z[0]];
            return o;
          }) });
        }
        return { ...(y ? { season: String(y) } : {}), StandingsLists: lists, total: lists.length };
      }
      case 'drivers': case 'constructors': {
        const isD = q.res === 'drivers', want = q.val;
        let set;
        if (!y && di == null && ci == null && !f.circuits && !f.grid && !f.results) set = (isD ? c.drv : c.con).map((_, i) => i);
        else { set = new Set(); for (const i of ids) for (const z of c.res[i]) if (keep(z)) set.add(isD ? z[0] : z[1]); set = [...set]; }
        let out = set.map(k => (isD ? c.drv : c.con)[k]);
        if (want) out = out.filter(o => (isD ? o.driverId : o.constructorId) === want);
        out.sort((a, b) => isD ? a.familyName.localeCompare(b.familyName) : a.name.localeCompare(b.name));
        return wrap(isD ? 'Drivers' : 'Constructors', out);
      }
      case 'circuits': {
        let out;
        if (!y && di == null && ci == null && q.val == null) out = c.cir.slice();
        else if (q.val != null && !y && di == null && ci == null) out = c.cir.filter(o => o.circuitId === q.val);
        else out = [...new Set(ids.filter(i => (di == null && ci == null) || c.res[i].some(keep)).map(i => c.R[i][2]))].map(k => c.cir[k]).filter(o => q.val == null || o.circuitId === q.val);
        out.sort((a, b) => a.circuitName.localeCompare(b.circuitName));
        return wrap('Circuits', out);
      }
      case 'seasons': {
        const ys = [...new Set(ids.filter(i => (di == null && ci == null) || c.res[i].some(keep)).map(i => c.R[i][0]))].sort((a, b) => a - b);
        return wrap('Seasons', ys.map(v => ({ season: String(v), url: '' })));
      }
    }
    return null;
  }
};
