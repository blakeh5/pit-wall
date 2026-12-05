// Synthetic Ergast/Jolpica + OpenF1 responses for offline layout testing (not real data).
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = a => a[Math.floor(rnd() * a.length)];
const TEAMS = ['mclaren:McLaren', 'ferrari:Ferrari', 'red_bull:Red Bull', 'mercedes:Mercedes', 'aston_martin:Aston Martin', 'alpine:Alpine F1 Team', 'williams:Williams', 'rb:RB F1 Team', 'audi:Audi', 'haas:Haas F1 Team', 'cadillac:Cadillac F1 Team']
  .map(s => { const [id, name] = s.split(':'); return { constructorId: id, url: '', name, nationality: 'British' }; });
const DN = ['Lando Norris', 'Oscar Piastri', 'Charles Leclerc', 'Lewis Hamilton', 'Max Verstappen', 'Yuki Tsunoda', 'George Russell', 'Andrea Kimi Antonelli', 'Fernando Alonso', 'Lance Stroll', 'Pierre Gasly', 'Franco Colapinto', 'Alexander Albon', 'Carlos Sainz', 'Liam Lawson', 'Isack Hadjar', 'Nico Hülkenberg', 'Gabriel Bortoleto', 'Esteban Ocon', 'Oliver Bearman', 'Sergio Pérez', 'Valtteri Bottas'];
const DRIVERS = DN.map((n, i) => { const p = n.split(' '), fam = p.pop(); return { driverId: fam.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''), permanentNumber: String([4, 81, 16, 44, 1, 22, 63, 12, 14, 18, 10, 43, 23, 55, 30, 6, 27, 5, 31, 87, 11, 77][i]), code: fam.slice(0, 3).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, ''), url: '', givenName: p.join(' '), familyName: fam, dateOfBirth: (1990 + i % 12) + '-0' + (1 + i % 9) + '-1' + (i % 9), nationality: pick(['British', 'Australian', 'Monegasque', 'Dutch', 'Spanish', 'French', 'Thai', 'German', 'Mexican', 'Finnish']) }; });
const CIRC = [['albert_park', 'Albert Park Grand Prix Circuit', 'Melbourne', 'Australia', -37.85, 144.97, 'Australian'], ['shanghai', 'Shanghai International Circuit', 'Shanghai', 'China', 31.34, 121.22, 'Chinese'], ['suzuka', 'Suzuka Circuit', 'Suzuka', 'Japan', 34.84, 136.54, 'Japanese'], ['bahrain', 'Bahrain International Circuit', 'Sakhir', 'Bahrain', 26.03, 50.51, 'Bahrain'], ['jeddah', 'Jeddah Corniche Circuit', 'Jeddah', 'Saudi Arabia', 21.63, 39.1, 'Saudi Arabian'], ['miami', 'Miami International Autodrome', 'Miami', 'USA', 25.96, -80.24, 'Miami'], ['imola', 'Autodromo Enzo e Dino Ferrari', 'Imola', 'Italy', 44.34, 11.71, 'Emilia Romagna'], ['monaco', 'Circuit de Monaco', 'Monte-Carlo', 'Monaco', 43.73, 7.42, 'Monaco'], ['catalunya', 'Circuit de Barcelona-Catalunya', 'Montmeló', 'Spain', 41.57, 2.26, 'Spanish'], ['villeneuve', 'Circuit Gilles Villeneuve', 'Montreal', 'Canada', 45.5, -73.52, 'Canadian'], ['red_bull_ring', 'Red Bull Ring', 'Spielberg', 'Austria', 47.22, 14.76, 'Austrian'], ['silverstone', 'Silverstone Circuit', 'Silverstone', 'UK', 52.07, -1.02, 'British'], ['spa', 'Circuit de Spa-Francorchamps', 'Spa', 'Belgium', 50.44, 5.97, 'Belgian'], ['hungaroring', 'Hungaroring', 'Budapest', 'Hungary', 47.58, 19.25, 'Hungarian'], ['zandvoort', 'Circuit Park Zandvoort', 'Zandvoort', 'Netherlands', 52.39, 4.54, 'Dutch'], ['monza', 'Autodromo Nazionale di Monza', 'Monza', 'Italy', 45.62, 9.28, 'Italian'], ['baku', 'Baku City Circuit', 'Baku', 'Azerbaijan', 40.37, 49.85, 'Azerbaijan'], ['marina_bay', 'Marina Bay Street Circuit', 'Marina Bay', 'Singapore', 1.29, 103.86, 'Singapore'], ['americas', 'Circuit of the Americas', 'Austin', 'USA', 30.13, -97.64, 'United States'], ['rodriguez', 'Autódromo Hermanos Rodríguez', 'Mexico City', 'Mexico', 19.4, -99.09, 'Mexico City'], ['interlagos', 'Autódromo José Carlos Pace', 'São Paulo', 'Brazil', -23.7, -46.7, 'São Paulo'], ['vegas', 'Las Vegas Strip Street Circuit', 'Las Vegas', 'USA', 36.11, -115.17, 'Las Vegas'], ['losail', 'Losail International Circuit', 'Al Daayen', 'Qatar', 25.49, 51.45, 'Qatar'], ['yas_marina', 'Yas Marina Circuit', 'Abu Dhabi', 'UAE', 24.47, 54.6, 'Abu Dhabi'], ['nurburgring', 'Nürburgring', 'Nürburg', 'Germany', 50.33, 6.94, 'German'], ['estoril', 'Autódromo do Estoril', 'Estoril', 'Portugal', 38.75, -9.39, 'Portuguese']]
  .map(([id, n, loc, c, la, lo, gp]) => ({ circuitId: id, url: '', circuitName: n, Location: { lat: String(la), long: String(lo), locality: loc, country: c }, gp }));
const PTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1], SPTS = [8, 7, 6, 5, 4, 3, 2, 1];
const NOW = Date.now(), Y0 = 2018, Y1 = 2026;
const fmt = s => { const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(3); };
const RACES = [];
for (let y = Y0; y <= Y1; y++) {
  const n = y === Y1 ? 24 : 22, start = Date.UTC(y, 2, 8);
  const grid = DRIVERS.slice(0, 20).map((D, i) => ({ D, C: TEAMS[Math.floor(i / 2) % TEAMS.length], skill: 20 - i + (y % 3 === 0 && i === 4 ? 12 : 0) + rnd() * 3 }));
  for (let r = 1; r <= n; r++) {
    const C = CIRC[(r - 1) % 24], date = new Date(start + (r - 1) * (y === Y1 ? 11.9 : 12) * 86400e3);
    const base = 75 + ((r * 7) % 20) + (y - Y0) * -0.25 + (C.circuitId === 'spa' ? 30 : 0);
    const race = { season: String(y), round: String(r), url: '', raceName: C.gp + ' Grand Prix', Circuit: { ...C, gp: undefined }, date: date.toISOString().slice(0, 10), time: '05:00:00Z' };
    race.done = date.getTime() < NOW - 3 * 3600e3;
    if (race.done) {
      const order = grid.map(g => ({ ...g, perf: g.skill + rnd() * 10 })).sort((a, b) => b.perf - a.perf);
      const q = grid.map(g => ({ ...g, qp: g.skill + rnd() * 8 })).sort((a, b) => b.qp - a.qp);
      const qmap = new Map(q.map((g, i) => [g.D.driverId, i + 1]));
      const flI = Math.floor(rnd() * 8), laps = 52;
      race.Results = order.map((g, i) => {
        const dnf = i >= 17 && rnd() < .6;
        const fl = base + 1.2 + i * 0.05 + rnd() * .5 - (i === flI ? 1 : 0);
        return { number: g.D.permanentNumber, position: String(i + 1), positionText: dnf ? 'R' : String(i + 1), points: String(!dnf && i < 10 ? PTS[i] + (i === flI && y < 2025 ? 1 : 0) : 0), Driver: g.D, Constructor: g.C, grid: String(qmap.get(g.D.driverId)), laps: String(dnf ? 20 + Math.floor(rnd() * 20) : laps - (i > 14 ? 1 : 0)), status: dnf ? pick(['Engine', 'Collision', 'Gearbox', 'Brakes']) : (i > 14 ? '+1 Lap' : 'Finished'), Time: !dnf && i <= 14 ? { millis: String(5400000 + i * 4000), time: i === 0 ? '1:30:00.000' : '+' + (i * 4.1).toFixed(3) } : undefined, FastestLap: { rank: String(i === flI ? 1 : i + 2), lap: String(30 + i), Time: { time: fmt(fl) }, AverageSpeed: { units: 'kph', speed: '221.4' } } };
      });
      const fr = race.Results.map(x => ({ x, s: +x.FastestLap.Time.time.split(':')[0] * 60 + +x.FastestLap.Time.time.split(':')[1] })).sort((a, b) => a.s - b.s);
      fr.forEach((o, k) => o.x.FastestLap.rank = String(k + 1));
      race.QualifyingResults = q.map((g, i) => ({ number: g.D.permanentNumber, position: String(i + 1), Driver: g.D, Constructor: g.C, Q1: fmt(base + .8 + i * .04), Q2: i < 15 ? fmt(base + .4 + i * .035) : undefined, Q3: i < 10 ? fmt(base + i * .03) : undefined }));
      if (y >= 2021 && r % 6 === 0) race.SprintResults = order.slice().reverse().map((g, i) => ({ number: g.D.permanentNumber, position: String(i + 1), positionText: String(i + 1), points: String(i < 8 ? SPTS[i] : 0), Driver: g.D, Constructor: g.C, grid: String(i + 1), laps: '19', status: 'Finished', Time: { time: i ? '+' + (i * 1.3).toFixed(3) : '30:00.000' } }));
      race.PitStops = race.Results.flatMap((x, i) => [1, 2].slice(0, 1 + (i % 2)).map(s => ({ driverId: x.Driver.driverId, lap: String(15 + s * 12 + i % 5), stop: String(s), time: '15:00:00', duration: (21 + rnd() * 4).toFixed(3) })));
      race.lapsN = laps;
    }
    RACES.push(race);
  }
}
function lapsFor(race) {
  const ids = race.Results.map(x => x.Driver.driverId); const out = [];
  let ord = race.QualifyingResults.map(x => x.Driver.driverId);
  for (let l = 1; l <= race.lapsN; l++) {
    if (rnd() < .3) { const i = Math.floor(rnd() * 19); [ord[i], ord[i + 1]] = [ord[i + 1], ord[i]]; }
    if (l === race.lapsN) ord = ids.slice();
    out.push({ number: String(l), Timings: ord.map((id, k) => ({ driverId: id, position: String(k + 1), time: fmt(80 + k * .05 + rnd() * .8 + (l === 1 ? 8 : 0) + (l % 17 === 0 ? 20 : 0)) })) });
  }
  return out;
}
const RES = ['results', 'qualifying', 'sprint', 'pitstops', 'laps', 'driverstandings', 'constructorstandings', 'drivers', 'constructors', 'circuits', 'races', 'seasons', 'status', 'fastest', 'grid'];
const strip = r => { const { Results, QualifyingResults, SprintResults, PitStops, done, lapsN, ...rest } = r; return rest; };
export function jolpica(u) {
  const url = new URL(u), limit = +(url.searchParams.get('limit') || 30), offset = +(url.searchParams.get('offset') || 0);
  let segs = url.pathname.replace(/^\/ergast\/f1\//, '').replace(/\.json$/, '').split('/').filter(Boolean);
  const f = {};
  if (segs[0] === 'current') { f.year = Y1; segs.shift(); } else if (/^\d{4}$/.test(segs[0] || '')) { f.year = +segs.shift(); }
  if (f.year && segs[0] === 'last') { const done = RACES.filter(r => +r.season === f.year && r.done); f.round = done.length ? +done[done.length - 1].round : 0; segs.shift(); }
  else if (f.year && /^\d+$/.test(segs[0] || '')) f.round = +segs.shift();
  let resource = 'races';
  for (let i = 0; i < segs.length;) { const k = segs[i], v = segs[i + 1] && !RES.includes(segs[i + 1]) ? segs[i + 1] : null; f[k] = v; resource = k; i += v ? 2 : 1; }
  let rs = RACES.filter(r => (!f.year || +r.season === f.year) && (!f.round || +r.round === f.round) && (!f.circuits || r.Circuit.circuitId === f.circuits));
  const md = { xmlns: '', series: 'f1', url: u, limit: String(limit), offset: String(offset) };
  const page = (rows, total) => ({ ...md, total: String(total) });
  const rowFilter = x => (!f.drivers || x.Driver.driverId === f.drivers) && (!f.constructors || x.Constructor.constructorId === f.constructors) && (!f.grid || x.grid === f.grid) && (!f.fastest || x.FastestLap?.rank === f.fastest);
  const raceRows = (field, posKey) => {
    const rows = []; rs.filter(r => r.done).forEach(r => (r[field] || []).forEach(x => { if (rowFilter(x) && (!f[posKey] || x.position === f[posKey])) rows.push([r, x]); }));
    const sl = rows.slice(offset, offset + limit), m = new Map();
    sl.forEach(([r, x]) => { if (!m.has(r)) m.set(r, { ...strip(r), [field]: [] }); m.get(r)[field].push(x); });
    return { MRData: { ...page(sl, rows.length), RaceTable: { season: f.year ? String(f.year) : undefined, Races: [...m.values()] } } };
  };
  if (resource === 'results') return raceRows('Results', 'results');
  if (resource === 'qualifying') return raceRows('QualifyingResults', 'qualifying');
  if (resource === 'sprint') return raceRows('SprintResults', 'sprint');
  if (resource === 'pitstops') { const r = rs.find(r => r.done); const all = r ? r.PitStops : []; return { MRData: { ...page(0, all.length), RaceTable: { Races: r ? [{ ...strip(r), PitStops: all.slice(offset, offset + limit) }] : [] } } }; }
  if (resource === 'laps') {
    const r = rs.find(r => r.done); if (!r) return { MRData: { ...page(0, 0), RaceTable: { Races: [] } } };
    r._laps = r._laps || lapsFor(r); const flat = r._laps.flatMap(l => l.Timings.map(t => [l.number, t])), sl = flat.slice(offset, offset + limit), m = new Map();
    sl.forEach(([n, t]) => { if (!m.has(n)) m.set(n, { number: n, Timings: [] }); m.get(n).Timings.push(t); });
    return { MRData: { ...page(0, flat.length), RaceTable: { Races: [{ ...strip(r), Laps: [...m.values()] }] } } };
  }
  if (resource === 'driverstandings' || resource === 'constructorstandings') {
    const team = resource === 'constructorstandings', years = f.year ? [f.year] : [...new Set(RACES.map(r => +r.season))];
    const lists = [];
    years.forEach(y => {
      const done = RACES.filter(r => +r.season === y && r.done && (!f.round || +r.round <= f.round)); if (!done.length) return;
      const tot = {};
      done.forEach(r => [...r.Results, ...(r.SprintResults || [])].forEach(x => { const k = team ? x.Constructor.constructorId : x.Driver.driverId; const t = tot[k] || (tot[k] = { pts: 0, wins: 0, D: x.Driver, C: x.Constructor }); t.pts += +x.points; }));
      done.forEach(r => { const k = team ? r.Results[0].Constructor.constructorId : r.Results[0].Driver.driverId; tot[k].wins++; });
      let arr = Object.entries(tot).sort((a, b) => b[1].pts - a[1].pts).map(([k, t], i) => team ? { position: String(i + 1), positionText: String(i + 1), points: String(t.pts), wins: String(t.wins), Constructor: t.C } : { position: String(i + 1), positionText: String(i + 1), points: String(t.pts), wins: String(t.wins), Driver: t.D, Constructors: [t.C] });
      if (f.drivers) arr = arr.filter(s => s.Driver.driverId === f.drivers); if (f.constructors) arr = arr.filter(s => (s.Constructor || s.Constructors[0]).constructorId === f.constructors);
      if (arr.length) lists.push({ season: String(y), round: String(done.length), [team ? 'ConstructorStandings' : 'DriverStandings']: arr });
    });
    return { MRData: { ...page(0, lists.length), StandingsTable: { season: f.year ? String(f.year) : undefined, StandingsLists: lists.slice(offset, offset + limit) } } };
  }
  if (resource === 'drivers') { let a = f.drivers ? DRIVERS.filter(d => d.driverId === f.drivers) : f.constructors ? DRIVERS.filter((d, i) => TEAMS[Math.floor(i / 2) % TEAMS.length].constructorId === f.constructors) : DRIVERS; return { MRData: { ...page(0, a.length), DriverTable: { Drivers: a.slice(offset, offset + limit) } } }; }
  if (resource === 'constructors') { const a = f.constructors ? TEAMS.filter(t => t.constructorId === f.constructors) : TEAMS; return { MRData: { ...page(0, a.length), ConstructorTable: { Constructors: a.slice(offset, offset + limit) } } }; }
  if (resource === 'circuits') { const a = (f.circuits ? CIRC.filter(c => c.circuitId === f.circuits) : CIRC).map(c => { const { gp, ...x } = c; return x; }); return { MRData: { ...page(0, a.length), CircuitTable: { Circuits: a.slice(offset, offset + limit) } } }; }
  const a = rs.map(strip); return { MRData: { ...page(0, a.length), RaceTable: { season: f.year ? String(f.year) : undefined, Races: a.slice(offset, offset + limit) } } };
}
export function openf1(u) {
  const url = new URL(u), p = url.pathname.replace('/v1/', '');
  if (p === 'sessions') { const y = +url.searchParams.get('year'); return RACES.filter(r => +r.season === y).map((r, i) => ({ session_key: y * 100 + +r.round, date_start: r.date + 'T05:00:00+00:00', session_name: 'Race' })); }
  if (p === 'stints') { const k = +url.searchParams.get('session_key'), r = RACES.find(r => +r.season * 100 + +r.round === k); if (!r?.done) return []; return r.Results.flatMap(x => { const n = +x.laps, a = Math.floor(n * .4); return [{ driver_number: +x.number, stint_number: 1, compound: 'MEDIUM', lap_start: 1, lap_end: a, tyre_age_at_start: 0 }, { driver_number: +x.number, stint_number: 2, compound: pick(['HARD', 'SOFT']), lap_start: a + 1, lap_end: n, tyre_age_at_start: 2 }]; }); }
  return [];
}
