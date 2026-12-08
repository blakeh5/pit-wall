/* ===== Era liveries, title calculator, calendar export, race-weekend weather ===== */

/* ---------- Liveries by era: [from, to, [primary, secondary, deep base]] ---------- */
const LIVERY = {
  mclaren: [[1968, 1973, ['#F58220', '#3A3F44', '#1C1006']], [1974, 1996, ['#E10600', '#C8CCD0', '#2A0303']], [1997, 2005, ['#9AA4AA', '#1E1E1E', '#121416']],
    [2006, 2014, ['#B8BEC3', '#E10600', '#14171A']], [2015, 2016, ['#4A5056', '#E10600', '#111317']], [2017, 2017, ['#FF8000', '#3A3F44', '#1A1C20']]],
  williams: [[1977, 1983, ['#2E8B57', '#1E5AA8', '#06200F']], [1984, 1993, ['#1E3A8A', '#F2C200', '#08122E']], [1994, 1997, ['#1B2A6B', '#C8102E', '#08102A']],
    [1998, 1999, ['#C8102E', '#1B2A6B', '#200508']], [2000, 2005, ['#1C4FA0', '#9AA4AA', '#08142E']], [2006, 2013, ['#13294B', '#9AA4AA', '#060E1C']], [2014, 2018, ['#1F4FA0', '#D7192B', '#0B1A33']]],
  team_lotus: [[1958, 1967, ['#2E6B3A', '#E8B800', '#0A1C0F']], [1968, 1971, ['#C8102E', '#C9A227', '#200508']], [1972, 1978, ['#1A1A1A', '#C9A227', '#0A0A0A']],
    [1979, 1980, ['#2E6B3A', '#C8102E', '#0A1C0F']], [1981, 1986, ['#1A1A1A', '#C9A227', '#0A0A0A']], [1987, 1990, ['#F2C200', '#1E5AA8', '#1C1800']], [1991, 1994, ['#2E6B3A', '#C8CCD0', '#0A1C0F']]],
  benetton: [[1986, 1993, ['#12A36E', '#2B5BD7', '#06200F']], [1994, 2001, ['#2B6CD7', '#12A36E', '#08142E']]],
  brabham: [[1962, 1975, ['#1E5A3A', '#C9A227', '#06180F']], [1976, 1981, ['#C8102E', '#C8CCD0', '#200508']], [1982, 1987, ['#1E3A8A', '#C8CCD0', '#08122E']], [1988, 1992, ['#1E5AA8', '#C8CCD0', '#081A33']]],
  renault: [[1977, 1985, ['#F2C200', '#1E1E1E', '#1C1800']], [2002, 2007, ['#1E5AA8', '#F2C200', '#08142E']], [2008, 2009, ['#F58220', '#1E5AA8', '#1C0F04']], [2010, 2011, ['#F2C200', '#1E1E1E', '#1C1800']], [2016, 2020, ['#FFD800', '#1E1E1E', '#1C1800']]],
  jordan: [[1991, 1991, ['#2E8B57', '#1E5AA8', '#06200F']], [1992, 1992, ['#1E5AA8', '#C8CCD0', '#081A33']], [1993, 1995, ['#2EA8A0', '#F2C200', '#06201E']], [1996, 2005, ['#F0C400', '#1E1E1E', '#1C1800']]],
  mercedes: [[1954, 1955, ['#C0C6CC', '#1E1E1E', '#16181A']], [2020, 2021, ['#00D2BE', '#3A3F44', '#050505']], [2022, 2023, ['#00D2BE', '#9AA4AA', '#0A0C0D']], [2024, 2025, ['#00D7B6', '#3A3F44', '#050505']]],
  sauber: [[1993, 1996, ['#2A2A2A', '#9AA4AA', '#0A0A0A']], [1997, 2005, ['#1F4E9C', '#2EA8A0', '#081A33']], [2010, 2018, ['#4A5056', '#9AA4AA', '#111317']]],
  tyrrell: [[1970, 1998, ['#1F3E8F', '#4FA3E0', '#0A1430']]],
  ferrari: [[1950, 2100, ['#E8002D', '#FFCE00', '#2A0109']]]
};
LIVERY.lotus = LIVERY.team_lotus;
let ERA = null; /* season the page is about; null = today */
function eraOf(id, y) { const L = LIVERY[id]; if (!L || !y) return null; const m = L.find(([a, b]) => y >= a && y <= b); return m ? m[2] : null; }
const baseTeamColour = teamColour;
function tcYear(id, y) { const e = eraOf(id, y); return e ? e[0] : baseTeamColour(id); }
teamColour = function (id) { return eraOf(id, ERA) ? eraOf(id, ERA)[0] : baseTeamColour(id); };

/* ---------- Title calculator ---------- */
const GP_PTS = y => y >= 2010 ? [25, 18, 15, 12, 10, 8, 6, 4, 2, 1] : y >= 2003 ? [10, 8, 6, 5, 4, 3, 2, 1] : [10, 6, 4, 3, 2, 1];
function maxRace(y, r, last) { if (y === 2014 && last) return 50; return y >= 2019 && y <= 2024 ? 26 : y >= 2010 ? 25 : 10; }
const maxSprint = y => y === 2021 ? 3 : y >= 2022 ? 8 : 0;
const hasSprint = r => !!(r.Sprint || (r.SprintResults && r.SprintResults.length));
/* points still available after the first k scheduled rounds have been run */
function leftAfter(y, sched, k) { return sum(sched.slice(k).map((r, i) => maxRace(y, r, k + i === sched.length - 1) + (hasSprint(r) ? maxSprint(y) : 0))); }

function titleCalc(y, sched, rcs, prog, dsl) {
  if (y < 1991 || !dsl.length || !sched.length) return null;
  const S = sched.slice().sort(by(r => +r.round)), done = rcs.length, live = done < S.length;
  const left = leftAfter(y, S, done), L = dsl[0], Lp = num(L.points);
  const alive = dsl.filter(s => num(s.points) + left >= Lp);
  /* when it was settled: first round after which the leader's lead beat everything still available */
  let clinch = null;
  const ids = Object.keys(prog);
  for (let i = 0; i < done; i++) {
    const order = ids.slice().sort((a, b) => prog[b].cum[i] - prog[a].cum[i]); const a = prog[order[0]], b = prog[order[1]]; if (!a || !b) continue;
    if (a.cum[i] - b.cum[i] > leftAfter(y, S, i + 1)) { clinch = { i, D: a.D, C: a.C, r: rcs[i], spare: S.length - (i + 1) }; break; }
  }
  return { y, S, done, live, left, L, Lp, alive, clinch };
}
function titleSection(t, prog) {
  if (!t) return '';
  const { y, S, done, live, left, L, Lp, alive, clinch } = t;
  let h = '';
  if (live && alive.length > 1) {
    const rem = S.length - done, nxt = S[done], spr = S.slice(done).filter(hasSprint).length;
    h += '<div class="tcalc-head"><div class="big">' + cnt(alive.length) + '</div><div><b>drivers can still win the ' + y + ' title</b><span>' + rem + ' race' + (rem === 1 ? '' : 's') + (spr ? ' and ' + spr + ' sprint' + (spr === 1 ? '' : 's') : '') + ' left · up to ' + left + ' points still available</span></div></div>';
    const top = Math.max(...alive.map(s => num(s.points) + left));
    h += '<div class="card"><div class="cardtitle">Maximum possible points</div><div class="reach">' + alive.map((s, i) => {
      const p = num(s.points), C = s.Constructors?.[s.Constructors.length - 1], gap = Lp - p;
      return '<a class="rrow" href="#/driver/' + s.Driver.driverId + '" style="--tc:' + tc(C) + '"><span class="rn"><b>' + esc(dshort(s.Driver)) + '</b><small>' + (i ? gap + ' behind' : 'leads') + '</small></span><span class="rb"><i class="now" style="width:' + (p / top * 100) + '%"></i><i class="can" style="width:' + (left / top * 100) + '%"></i><em class="lead" style="left:' + (Lp / top * 100) + '%"></em></span><span class="rv">' + fmtPts(p) + '<small>max ' + fmtPts(p + left) + '</small></span></a>';
    }).join('') + '</div><div class="legend"><span><i style="--c:var(--acc)"></i>Points now</span><span><i style="--c:repeating-linear-gradient(90deg,var(--grey) 0 3px,transparent 3px 6px)"></i>Still available</span><span><i style="--c:var(--text);width:2px;height:12px"></i>Leader’s total</span></div>' +
      '<p class="explain">' + alive.slice(1).map(s => esc(dlast(s.Driver)) + ' needs ' + fmtPts(Lp - num(s.points) + 1) + ' more points than ' + esc(dlast(L.Driver))).join('; ') + ' over the remaining rounds to finish ahead (level on points goes to countback: most wins, then most second places).</p></div>';
    /* next-race clinch scenarios against the nearest rival */
    const R = alive[1], Rp = num(R.points), P = GP_PTS(y);
    if (nxt) {
      const after = leftAfter(y, S, done + 1), nSpr = hasSprint(nxt);
      const rows = P.map((pl, k) => { const need = Lp + pl - Rp - after - (nSpr ? maxSprint(y) : 0); return { k, need }; }).concat([{ k: 'DNF', need: Lp - Rp - after - (nSpr ? maxSprint(y) : 0) }]);
      const can = rows.some(r => r.need > 0);
      h += '<div class="card"><div class="cardtitle">Clinch scenarios: ' + esc(shortRace(nxt)) + '</div>';
      if (!can) h += '<p class="explain" style="margin:0">No. Whatever happens at the ' + esc(shortRace(nxt)) + ', ' + esc(dlast(R.Driver)) + ' will still be in the fight' + (rem > 1 ? '.' : ' until the end.') + '</p>';
      else h += '<p class="explain">' + esc(dlast(L.Driver)) + ' is champion after the ' + esc(shortRace(nxt)) + ' if ' + esc(dlast(R.Driver)) + ' finishes outside the positions below' + (nSpr ? ' (this assumes ' + esc(dlast(R.Driver)) + ' also wins the sprint)' : '') + '.</p><div class="scen">' + (() => {
        const outOf = r => { if (r.need <= 0) return '<span class="ok">Title still open</span>'; const pos = P.findIndex(v => v < r.need); return pos === 0 ? '<span class="win">Champion whatever ' + esc(dlast(R.Driver)) + ' does</span>' : '<span>' + esc(dlast(R.Driver)) + ' must finish <b>' + ordinal(pos === -1 ? P.length : pos) + '</b> or better</span>'; };
        const lab = k => k === 'DNF' ? 'no points' : ordinal(k + 1), g = [];
        rows.forEach(r => { const o = outOf(r), last = g[g.length - 1]; if (last && last.o === o && r.k !== 'DNF') last.to = r.k; else g.push({ from: r.k, to: r.k, o }); });
        return g.map(x => '<div class="srow"><b>' + esc(dshort(L.Driver)) + ' ' + (x.from === x.to ? lab(x.from) : lab(x.from) + '–' + lab(x.to)) + '</b>' + x.o + '</div>').join('');
      })() + '</div><p class="explain">Uses the ' + y + ' points for a Grand Prix (' + P.slice(0, 3).join(', ') + '…). Ties are settled on countback.</p>';
      h += '</div>';
    }
  } else if (clinch || !live) {
    const ch = clinch || { D: L.Driver, r: S[S.length - 1], spare: 0 };
    h += '<div class="tcalc-head done"><div class="big">' + icon('trophy', '', 30) + '</div><div><b>' + esc(dname(ch.D)) + (live ? ' has clinched the ' : ' won the ') + y + ' title</b><span>' + (clinch ? 'Settled at the ' + esc(shortRace(ch.r)) + (ch.spare ? ', with ' + ch.spare + ' race' + (ch.spare === 1 ? '' : 's') + ' to spare' : ', the final round') : 'Decided at the final round') + '</span></div></div>';
  }
  /* chart: leader against the runner-up's best possible total */
  const ids = Object.keys(prog); if (done > 1 && ids.length > 1) {
    const fin = ids.slice().sort((a, b) => prog[b].cum[done - 1] - prog[a].cum[done - 1]), A = prog[fin[0]], B = prog[fin[1]];
    const best = B.cum.map((v, i) => v + leftAfter(y, S, i + 1)), xt = t.S.slice(0, done).map((r, i) => [i + 1, String(r.round)]);
    h += '<div class="card"><div class="cardtitle">When ' + (t.live && alive.length > 1 ? 'it could be' : 'it was') + ' settled</div>' + chart('line', { alt: 'Leader’s points against the runner-up’s best possible total', series: [
      { name: dlast(A.D), label: dshort(A.D), color: tc(A.C), bold: true, w: 3.5, pts: A.cum.map((v, i) => [i + 1, v, dname(A.D) + ' after ' + shortRace(t.S[i] || {}) + ': ' + fmtPts(v)]) },
      { name: dlast(B.D), label: dshort(B.D), color: 'var(--grey)', w: 2, pts: B.cum.map((v, i) => [i + 1, v, dname(B.D) + ': ' + fmtPts(v)]) },
      { name: dlast(B.D) + ' best case', label: 'MAX', color: 'var(--grey)', dash: '4 4', w: 2, pts: best.map((v, i) => [i + 1, v, dname(B.D) + ' could still reach ' + fmtPts(v)]) }], xTicks: xt, yMin: 0, endLabels: true }) +
      '<p class="explain">The dashed line is the most ' + esc(dlast(B.D)) + ' could still finish with after each round. Once ' + esc(dlast(A.D)) + '’s line passes it, the title is settled.</p></div>';
  }
  return h;
}

/* ---------- Add to calendar ---------- */
const SESS = [['FirstPractice', 'Practice 1', 60], ['SecondPractice', 'Practice 2', 60], ['ThirdPractice', 'Practice 3', 60], ['SprintShootout', 'Sprint Shootout', 45], ['SprintQualifying', 'Sprint Qualifying', 45], ['Sprint', 'Sprint', 60], ['Qualifying', 'Qualifying', 60]];
function sessionsOf(r, all = true) {
  const out = [];
  const mk = (o, name, mins, main) => { if (!o || !o.date) return; const timed = !!o.time; const d = new Date(o.date + 'T' + (o.time || '12:00:00Z').replace(/Z?$/, 'Z')); out.push({ name, d, mins, timed, main }); };
  if (all) SESS.forEach(([k, n, m]) => mk(r[k], n, m, k === 'Qualifying'));
  mk({ date: r.date, time: r.time }, 'Race', 120, true);
  return out.sort((a, b) => a.d - b.d);
}
const icsTime = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsEsc = s => String(s).replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\n/g, '\\n');
function icsFold(l) { const o = []; while (l.length > 74) { o.push(l.slice(0, 74)); l = ' ' + l.slice(74); } o.push(l); return o.join('\r\n'); }
function icsFor(list, all, name) {
  const now = icsTime(new Date()), L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Pit Wall//f1.kvpv.com.au//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + icsEsc(name)];
  list.forEach(r => sessionsOf(r, all).forEach(s => {
    const C = r.Circuit, url = 'https://f1.kvpv.com.au/#/race/' + r.season + '/' + r.round;
    L.push('BEGIN:VEVENT', 'UID:pitwall-' + r.season + '-' + r.round + '-' + s.name.toLowerCase().replace(/\s+/g, '') + '@f1.kvpv.com.au', 'DTSTAMP:' + now);
    if (s.timed) L.push('DTSTART:' + icsTime(s.d), 'DTEND:' + icsTime(new Date(s.d.getTime() + s.mins * 60e3)));
    else { const ds = (s.d.toISOString().slice(0, 10)).replace(/-/g, ''); L.push('DTSTART;VALUE=DATE:' + ds); }
    L.push('SUMMARY:' + icsEsc('F1 ' + shortRace(r) + ' · ' + s.name), 'LOCATION:' + icsEsc(C.circuitName + ', ' + C.Location.locality + ', ' + C.Location.country),
      'DESCRIPTION:' + icsEsc('Round ' + r.round + ' of the ' + r.season + ' Formula One season.\nStats and results: ' + url), 'URL:' + url);
    if (s.main && s.timed) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(shortRace(r) + ' ' + s.name + ' starts in 30 minutes'), 'TRIGGER:-PT30M', 'END:VALARM');
    L.push('END:VEVENT');
  }));
  L.push('END:VCALENDAR');
  return L.map(icsFold).join('\r\n') + '\r\n';
}
let CALS = {};
function calButtons(key, list, o = {}) {
  CALS[key] = { list, name: o.name || 'Formula One' };
  const one = list.length === 1 ? list[0] : null;
  let g = '';
  if (one) { const s = sessionsOf(one, false)[0]; if (s && s.timed) { const e = new Date(s.d.getTime() + 120 * 60e3); g = '<a class="btn" target="_blank" rel="noopener" href="https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent('F1 ' + shortRace(one) + ' · Race') + '&dates=' + icsTime(s.d) + '/' + icsTime(e) + '&location=' + encodeURIComponent(one.Circuit.circuitName + ', ' + one.Circuit.Location.country) + '&details=' + encodeURIComponent('https://f1.kvpv.com.au/#/race/' + one.season + '/' + one.round) + '">' + icon('cal', '', 15) + ' Google Calendar</a>'; } }
  return '<div class="calx"><div class="row"><button class="btn pri" data-cal="' + key + '" data-all="1">' + icon('cal', '', 15) + ' ' + (o.label || 'Add to calendar') + '</button>' + (o.racesOnly ? '<button class="btn" data-cal="' + key + '" data-all="0">Races only</button>' : '') + g + '</div>' +
    (o.note === false ? '' : '<p class="explain" style="margin:6px 0 0">' + (one ? 'Every session that weekend' : 'Every session of every remaining weekend') + ', in your own time zone, with a 30-minute reminder before qualifying and the race. On iPhone, tap the file and choose Add All.</p>') + '</div>';
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-cal]'); if (!b) return; const c = CALS[b.dataset.cal]; if (!c) return; tick();
  const all = b.dataset.all === '1', txt = icsFor(c.list, all, c.name), fn = (c.name.replace(/[^A-Za-z0-9 ]+/g, '').trim().replace(/\s+/g, '-') || 'F1') + (all ? '' : '-races') + '.ics';
  const url = URL.createObjectURL(new Blob([txt], { type: 'text/calendar;charset=utf-8' })), a = document.createElement('a');
  a.href = url; a.download = fn; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000);
});

/* ---------- Race-weekend weather (Open-Meteo, no key needed) ---------- */
async function wxJSON(url, ttl) {
  const key = 'wx:' + url, hit = await Cache.get(key);
  if (hit && Date.now() - hit.t < ttl) return hit.d;
  const r = await fetch(url); if (!r.ok) throw new Error('Weather HTTP ' + r.status);
  const d = await r.json(); await Cache.set(key, { t: Date.now(), d }); return d;
}
function wxIcon(c) {
  if (c == null) return ['❔', 'No data'];
  if (c === 0) return ['☀️', 'Sunny']; if (c <= 2) return ['🌤️', 'Partly cloudy']; if (c === 3) return ['☁️', 'Cloudy']; if (c <= 48) return ['🌫️', 'Fog'];
  if (c <= 57) return ['🌦️', 'Drizzle']; if (c <= 67) return ['🌧️', 'Rain']; if (c <= 77) return ['🌨️', 'Snow']; if (c <= 82) return ['🌦️', 'Showers']; if (c <= 86) return ['🌨️', 'Snow showers']; return ['⛈️', 'Thunderstorms'];
}
let WXR = null;
function wxBox(r) { WXR = r; return '<div class="wx" id="wx"><div class="wxh">' + icon('globe', '', 15) + ' Weekend weather at ' + esc(r.Circuit.Location.locality) + '</div><div id="wxb">' + loading('Checking the forecast…') + '</div></div>'; }
const ymd = d => d.toISOString().slice(0, 10);
async function fillWeather() {
  const box = $('#wxb'), r = WXR; if (!box || !r) return;
  const lat = r.Circuit.Location.lat, lon = r.Circuit.Location.long, race = new Date(r.date + 'T12:00:00Z');
  const first = r.FirstPractice?.date ? new Date(r.FirstPractice.date + 'T12:00:00Z') : new Date(race.getTime() - 2 * DAYMS);
  const daysOut = (race - Date.now()) / DAYMS, sess = sessionsOf(r, true);
  try {
    if (daysOut <= 15 && daysOut > -1) {
      const d = await wxJSON('https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&timezone=auto&start_date=' + ymd(first) + '&end_date=' + ymd(race), 2 * HOUR);
      const D = d.daily || {}; if (!D.time) throw new Error('no forecast');
      box.innerHTML = '<div class="wxdays">' + D.time.map((t, i) => {
        const [em, tx] = wxIcon(D.weather_code[i]), rain = D.precipitation_probability_max?.[i] ?? 0, dt = new Date(t + 'T12:00:00Z');
        const ss = sess.filter(s => ymd(s.d) === t).map(s => s.name.replace('Practice ', 'FP').replace('Qualifying', 'Quali'));
        return '<div class="wxd' + (t === r.date ? ' race' : '') + '"><div class="wd">' + DAY[dt.getUTCDay()] + ' ' + dt.getUTCDate() + '</div><div class="ws">' + (ss.join(' · ') || '&nbsp;') + '</div><div class="we" title="' + tx + '">' + em + '</div><div class="wt"><b>' + Math.round(D.temperature_2m_max[i]) + '°</b> ' + Math.round(D.temperature_2m_min[i]) + '°</div><div class="wr"><i style="width:' + rain + '%"></i></div><div class="wl">' + rain + '% rain · ' + Math.round(D.wind_speed_10m_max[i]) + ' km/h</div></div>';
      }).join('') + '</div><p class="explain" style="margin:8px 0 0">Forecast by <a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo</a>, local track time. It firms up closer to the weekend.</p>';
    } else if (daysOut > 15) {
      const md = r.date.slice(5), yNow = new Date().getUTCFullYear(), yrs = [1, 2, 3, 4, 5].map(k => yNow - k);
      const res = await Promise.all(yrs.map(yy => wxJSON('https://archive-api.open-meteo.com/v1/archive?latitude=' + lat + '&longitude=' + lon + '&start_date=' + yy + '-' + md + '&end_date=' + yy + '-' + md + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto', 30 * DAYMS).catch(() => null)));
      const ok = res.map((d, i) => d && d.daily && d.daily.time ? { y: yrs[i], c: d.daily.weather_code[0], hi: d.daily.temperature_2m_max[0], lo: d.daily.temperature_2m_min[0], rain: d.daily.precipitation_sum[0] } : null).filter(Boolean);
      if (!ok.length) throw new Error('no history');
      const wet = ok.filter(o => o.rain >= 1).length, hi = Math.round(sum(ok.map(o => o.hi)) / ok.length), lo = Math.round(sum(ok.map(o => o.lo)) / ok.length);
      box.innerHTML = '<div class="wxtyp"><div class="wxbig"><b>' + hi + '°</b><span>typical high · low ' + lo + '°</span></div><div class="wxbig"><b>' + wet + '<small>/' + ok.length + '</small></b><span>recent years wet on ' + fmtDate(race, false).replace(/,? \d{4}$/, '') + '</span></div></div><div class="wxdays yrs">' +
        ok.map(o => { const [em, tx] = wxIcon(o.c); return '<div class="wxd"><div class="wd">' + o.y + '</div><div class="we" title="' + tx + '">' + em + '</div><div class="wt"><b>' + Math.round(o.hi) + '°</b> ' + Math.round(o.lo) + '°</div><div class="wl">' + (o.rain >= 1 ? o.rain.toFixed(0) + ' mm rain' : 'dry') + '</div></div>'; }).join('') +
        '</div><p class="explain" style="margin:8px 0 0">The forecast opens about two weeks before the race. Until then, this is what race day looked like at the track in recent years (<a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo</a> history).</p>';
    } else box.closest('.wx').remove();
  } catch (e) { console.warn(e); box.innerHTML = '<p class="explain" style="margin:0">The weather service didn’t answer. Try again later.</p>'; }
}
