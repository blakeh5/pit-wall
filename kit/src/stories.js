/* ===== Stories: scrolling chart features. Every number comes from the hosted results and lap data ===== */
const STORY = [
  { id: 'antonelli-2026', y: 2026, t: 'Five in a row', s: 'How Kimi Antonelli won the 2026 title', c: 'mercedes', async load() {
    const X = await stSeason(2026, ['antonelli', 'russell', 'max_verstappen', 'norris', 'hamilton']);
    return [
      ['Round 1: Russell strikes first', 'George Russell wins in Melbourne with his young teammate second. Seven points separate the two Mercedes.', X(1, ['antonelli', 'russell'])],
      ['Rounds 2 to 6: five wins', 'Antonelli wins in China, then Japan, Miami, Canada and Monaco. By the time he leaves Monte-Carlo he has 156 points. Hamilton, his nearest rival, has 90.', X(6, ['antonelli', 'hamilton'])],
      ['Rounds 7 to 9: the wobble', 'Sixteenth in Barcelona and fifteenth at Silverstone. Russell closes to within 25 points.', X(9, ['antonelli', 'russell'])],
      ['Rounds 10 to 14: pulling clear', 'Wins at Spa, Monza and Madrid stretch the lead to 81.', X(14, ['antonelli', 'russell'])],
      ['Round 19: settled in Mexico', 'Third place in Mexico City is enough. He is 119 points up with four rounds and 100 points to go.', X(19, ['antonelli', 'max_verstappen'])],
      ['The finish', 'Verstappen wins four of the last eight to climb to second. Antonelli ends on 442 points and ten wins.', X(23, ['antonelli', 'max_verstappen', 'russell'])]]; } },
  { id: 'abu-dhabi-2021', y: 2021, t: 'Level on points', s: 'Hamilton and Verstappen, 2021', c: 'red_bull', async load() {
    const X = await stSeason(2021, ['max_verstappen', 'hamilton', 'bottas', 'perez']), W = await stWP(2021, 22, ['hamilton', 'max_verstappen']), O = await stOdds(2021, ['hamilton', 'max_verstappen']);
    return [
      ['A two-man season', 'Two drivers, a long way clear of everyone else, trading the lead all year.', X(18, ['max_verstappen', 'hamilton'])],
      ['Hamilton’s charge', 'After Mexico he is 19 points behind. Then he wins in Brazil, Qatar and Saudi Arabia.', X(21, ['max_verstappen', 'hamilton'])],
      ['369.5 each', 'They reach the last race with exactly the same points. Verstappen has more wins, so Hamilton must finish ahead.', O()],
      ['Abu Dhabi, lap 1', 'Hamilton takes the lead at the start and controls the race.', W(1, 30)],
      ['Lap 53', 'A crash brings out the safety car. Verstappen stops for fresh soft tyres. Hamilton stays out on old hards.', W(1, 54)],
      ['Lap 58', 'The race restarts with one lap left. Verstappen passes and is champion, 395.5 points to 387.5.', W(1, 58)]]; } },
  { id: 'canada-2011', y: 2011, t: 'From last to first', s: 'Jenson Button in Canada, 2011', c: 'mclaren', async load() {
    const P = await stPos(2011, 7, ['button', 'vettel']);
    return [
      ['Lap 7', 'Sixth in the rain, Button tangles with teammate Lewis Hamilton. He pits, and drops to 14th.', P(1, 9)],
      ['Three stops in 19 laps', 'A penalty and the changing weather keep bringing him back to the pits. On lap 20 he is 11th.', P(1, 25)],
      ['Lap 37: dead last', 'After a long rain stoppage, he touches Fernando Alonso and gets a puncture. He comes out 21st and last.', P(1, 40)],
      ['The climb', 'Twenty-first on lap 40, eighth by lap 50, fourth by lap 55.', P(30, 58)],
      ['Lap 70', 'He is second, chasing Sebastian Vettel, who has led almost all day. On the last lap Vettel slides wide and Button goes through to win.', P(1, 70)]]; } },
  { id: 'brazil-2008', y: 2008, t: 'One corner', s: 'The 2008 title, decided on the last lap', c: 'mclaren', async load() {
    const X = await stSeason(2008, ['hamilton', 'massa', 'raikkonen', 'kubica']), P = await stPos(2008, 18, ['hamilton', 'massa', 'vettel', 'glock']);
    return [
      ['Seven points', 'Lewis Hamilton arrives in Brazil with 94 points to Felipe Massa’s 87. Fifth place will do.', X(17, ['hamilton', 'massa'])],
      ['Lap 60', 'Massa leads his home race. Hamilton is fourth, and safe.', P(1, 62)],
      ['Lap 66: rain', 'The leaders stop for wet tyres. Timo Glock doesn’t, and jumps to fourth. Hamilton is fifth.', P(58, 68)],
      ['Lap 69', 'Vettel gets past. Hamilton is sixth, and Massa is champion as it stands.', P(58, 70)],
      ['Lap 71', 'Glock is crawling on dry tyres in the wet. Vettel and Hamilton both pass him near the end of the last lap.', P(58, 71)],
      ['98 to 97', 'Massa wins the race. Hamilton wins the title by a point.', X(18, ['hamilton', 'massa'])]]; } },
  { id: 'raikkonen-2007', y: 2007, t: 'Seventeen points down', s: 'Kimi Räikkönen’s great escape, 2007', c: 'ferrari', async load() {
    const X = await stSeason(2007, ['raikkonen', 'hamilton', 'alonso', 'massa']), O = await stOdds(2007, ['raikkonen', 'hamilton', 'alonso']);
    return [
      ['Two rounds left', 'Rookie Lewis Hamilton leads with 107 points. Fernando Alonso has 95 and Räikkönen 90. A win is worth ten.', X(15, ['raikkonen', 'hamilton', 'alonso'])],
      ['What were the odds?', 'Our model has Räikkönen a long shot from midsummer on.', O(15)],
      ['China', 'Hamilton stays out too long on worn tyres and beaches the car in the pit entry. Räikkönen wins.', X(16, ['raikkonen', 'hamilton'])],
      ['Brazil', 'Hamilton’s car slows early on and he recovers only to seventh. Räikkönen wins again.', X(17, ['raikkonen', 'hamilton', 'alonso'])],
      ['110, 109, 109', 'One point covers the top three. Räikkönen is champion.', O()]]; } },
  { id: 'abu-dhabi-2010', y: 2010, t: 'Four into one', s: 'The four-way finale of 2010', c: 'red_bull', async load() {
    const X = await stSeason(2010, ['vettel', 'alonso', 'webber', 'hamilton']), P = await stPos(2010, 19, ['vettel', 'alonso', 'webber', 'petrov']);
    return [
      ['Before the finale', 'Alonso 246, Webber 238, Vettel 231, Hamilton 222. Four drivers can still win it.', X(18, ['alonso', 'webber', 'vettel'])],
      ['Lap 11: Webber stops', 'Mark Webber pits early from fifth. Ferrari decide he is the man to beat.', P(1, 14)],
      ['Lap 15: Ferrari follow', 'Alonso stops to cover him, and comes out behind Vitaly Petrov, who stopped on lap 1.', P(1, 20)],
      ['Forty laps behind a Renault', 'Alonso can’t get past. Up front, Vettel is untouched.', P(1, 55)],
      ['Vettel by four', 'He had never led the championship until the chequered flag. 256 to Alonso’s 252.', X(19, ['vettel', 'alonso', 'webber'])]]; } },
  { id: 'monaco-1988', y: 1988, t: 'A race against himself', s: 'Ayrton Senna at Monaco, 1988', c: 'mclaren', async load() {
    const G = await stGap(1988, 3, 'senna', 'prost'), W = await stWP(1988, 3, ['senna', 'prost', 'berger']);
    return [
      ['Fourteen seconds in ten laps', 'Senna starts from pole and vanishes. Alain Prost, in the same car, is stuck behind Gerhard Berger.', G(10)],
      ['Lap 50', 'The gap to Prost is 54 seconds.', G(50)],
      ['Lap 54: Prost gets second', 'With clear road ahead, Prost starts to lap faster. Senna answers with a 1:26.698 on lap 60.', G(66)],
      ['Lap 67', 'Leading by 54 seconds, Senna hits the barrier at Portier. He is out.', W(1, 78)],
      ['Prost wins', 'The model gave Senna a 99% chance a few laps earlier.', W(40, 78)]]; } },
  { id: 'adelaide-1986', y: 1986, t: 'The Adelaide blowout', s: 'Mansell, Piquet, Prost and one tyre', c: 'williams', async load() {
    const X = await stSeason(1986, ['prost', 'mansell', 'piquet', 'senna']), P = await stPos(1986, 16, ['prost', 'mansell', 'piquet', 'keke_rosberg']), W = await stWP(1986, 16, ['prost', 'piquet', 'keke_rosberg', 'mansell']);
    return [
      ['Three men, one race', 'Nigel Mansell comes to Adelaide on 70 points, ahead of Prost on 64 and Nelson Piquet on 63. Third place is enough for him.', stBar([['Mansell', 70, 'williams'], ['Prost', 64, 'mclaren'], ['Piquet', 63, 'williams']], 1986)],
      ['Rosberg leads', 'Keke Rosberg, in his last Grand Prix, runs away at the front. Prost has a puncture on lap 32 and drops to fourth.', P(1, 60)],
      ['Lap 63: the first tyre goes', 'Rosberg stops with a failed tyre. Mansell is third, exactly where he needs to be.', P(50, 63)],
      ['Lap 64', 'Mansell’s left rear explodes at close to 300 km/h on the back straight. He holds it, but his title is gone.', P(50, 66)],
      ['Piquet comes in', 'Williams can’t risk the same thing happening again and call Piquet in from the lead. Prost goes by.', W(1, 82)],
      ['Prost, by two', 'He wins the race by 4.2 seconds and the championship 72 to 70.', stBar([['Prost', 72, 'mclaren'], ['Mansell', 70, 'williams'], ['Piquet', 69, 'williams']], 1986)]]; } }
];
const stTeam = (c, y, id) => { const k = c.dIdx.get(id); for (const i of c.years[y]) { const z = c.res[i].find(z => z[0] === k); if (z) return c.CK[z[1]]; } };
function stCols(c, y, ids) { const u = {}, o = {}; ids.forEach(id => { let k = legible(tcYear(stTeam(c, y, id), y)); if (u[k]) k = mixC(k, document.documentElement.dataset.theme === 'dark' ? '#ffffff' : '#000000', .5); u[k] = 1; o[id] = k; }); return o; }
const stLine = (c, ids, hot, col, pts, o) => () => chart('line', { ...o, h: mobile() ? 235 : 380, endLabels: true, series: ids.map(id => ({ name: id, label: hot.includes(id) ? (mobile() ? dshort(drvOf(c, id)) : dlast(drvOf(c, id))) : false, color: hot.includes(id) ? col[id] : 'var(--line)', bold: id === hot[0], w: hot.includes(id) ? 3.5 : 1.5, dots: false, pts: pts(id) })) });
async function stSeason(y, ids) { const c = await LOCAL.load(), rd = c.years[y], P = {}, col = stCols(c, y, ids); ids.forEach(id => { const k = c.dIdx.get(id); let s = 0; P[id] = [[0, 0]].concat(rd.map((i, n) => { [c.res[i], c.spr[i] || []].forEach(t => t.forEach(z => { if (z[0] === k) s += z[7] || 0; })); return [n + 1, s, dname(drvOf(c, id)) + ' after ' + gpShort(c.R[i][3]) + ': ' + fmtPts(s)]; })); }); const mx = Math.max(...ids.map(id => P[id][rd.length][1]));
  return (to, hot) => stLine(c, ids, hot, col, id => P[id].slice(0, to + 1), { xMin: 0, xMax: rd.length, yMin: 0, yMax: Math.max(...ids.map(id => P[id][to][1])) * 1.05 || mx, xTicks: rd.map((_, i) => [i + 1, String(i + 1)]), alt: 'Points by round' }); }
async function stLaps(y, r) { const l = await LOCAL.query(y + '/' + r + '/laps.json'); return l.Races[0].Laps; }
async function stPos(y, r, ids) { const c = await LOCAL.load(), L = await stLaps(y, r), col = stCols(c, y, ids), n = Math.max(...L[0].Timings.map(t => +t.position)), P = {}; ids.forEach(id => P[id] = L.map(l => { const t = l.Timings.find(t => t.driverId === id); return t ? [+l.number, +t.position, dname(drvOf(c, id)) + ', lap ' + l.number + ': ' + ordinal(t.position)] : null; }).filter(Boolean));
  return (a, b) => stLine(c, ids, ids, col, id => P[id].filter(p => p[0] >= a && p[0] <= b), { invert: true, yMin: 1, yMax: Math.max(6, ...ids.flatMap(id => P[id].filter(p => p[0] >= a && p[0] <= b).map(p => p[1]))), yTicks: [1, 5, 10, 15, 20].filter(v => v <= n), xMin: a, xMax: b, alt: 'Position by lap' }); }
async function stWP(y, r, ids) { const c = await LOCAL.load(), W = await fetch('data/wp/' + y + '-' + r + '.json').then(r => r.json()), use = ids.filter(d => W.d.includes(d)), col = stCols(c, y, use); return (a, b) => stLine(c, use, use, col, id => W.p[W.d.indexOf(id)].map((v, k) => [W.l[k], v / 10]).filter(p => p[0] >= a && p[0] <= b), { yMin: 0, yMax: 100, yTicks: [0, 25, 50, 75, 100], yFmt: v => v + '%', xMin: a, xMax: b, alt: 'Chance of winning by lap' }); }
async function stOdds(y, ids) { const c = await LOCAL.load(), O = (await dataFile('odds.json')).s[y], col = stCols(c, y, ids); return to => stLine(c, ids, ids, col, id => (O.p[O.d.indexOf(id)] || []).slice(0, to == null ? 99 : to + 1).map((v, k) => [k, v / 10]), { yMin: 0, yMax: 100, yTicks: [0, 25, 50, 75, 100], yFmt: v => v + '%', xMin: 0, xMax: O.p[0].length - 1, alt: 'Title odds by round' }); }
async function stGap(y, r, a, b) { const L = await stLaps(y, r); let A = 0, B = 0; const G = []; L.forEach(l => { const x = l.Timings.find(t => t.driverId === a), z = l.Timings.find(t => t.driverId === b); if (!x || !z) return; A += lapSecs(x.time); B += lapSecs(z.time); G.push([+l.number, B - A, 'Lap ' + l.number + ': ' + (B - A).toFixed(1) + 's']); }); return to => () => chart('line', { h: mobile() ? 235 : 380, series: [{ name: 'Lead', label: false, color: 'var(--red)', bold: true, dots: false, pts: G.filter(p => p[0] <= to) }], yMin: 0, yMax: 60, yFmt: v => v + 's', xMin: 1, xMax: 78, alt: 'Senna’s lead over Prost by lap' }); }
const stBar = (rows, y) => () => chart('hbar', { items: rows.map(([l, v, t], i) => ({ label: l, value: v, color: i === 2 && rows.filter(r => r[2] === t).length > 1 ? mixC(tcYear(t, y), '#8A8F98', .4) : legible(tcYear(t, y)) })) });

route(/^\/stories$/, async () => '<div class="labtop"><a class="back" href="#/lab">‹ Race lab</a><h1 class="page">Stories</h1><p class="sub">Title fights and races, told in charts.</p></div><div class="labg stg">' + STORY.map(s => '<a class="stc" href="#/stories/' + s.id + '" style="--c:' + themeOf(s.c, s.y)[0] + ';--d:' + themeOf(s.c, s.y)[2] + '"><em>' + s.y + '</em><b>' + s.t + '</b><span>' + s.s + '</span></a>').join('') + '</div>', 'lab');
let STO = null;
route(/^\/stories\/([a-z0-9\-]+)$/, async ([id], q, tok) => {
  const s = STORY.find(x => x.id === id); if (!s) return '<h1 class="page">Story not found</h1><p><a href="#/stories">All stories</a></p>'; const steps = await s.load(); if (stale(tok)) return; STO = { s, steps }; setTheme(s.c, s.y); const nx = STORY[(STORY.indexOf(s) + 1) % STORY.length];
  return '<div class="labtop"><a class="back" href="#/stories">‹ Stories</a><h1 class="page">' + s.t + '</h1><p class="sub">' + s.s + '</p></div><div class="scr"><div class="scf"><div class="card"><div id="stf"></div></div></div><div class="scs">' + steps.map(([h, t], i) => '<div class="sst" data-i="' + i + '"><h3>' + h + '</h3><p>' + t + '</p></div>').join('') + '</div></div><div class="endactions"><a class="btn" href="#/season/' + s.y + '">' + s.y + ' season</a><a class="btn pri" href="#/stories/' + nx.id + '">Next: ' + nx.t + ' ›</a></div>';
}, 'lab');
ROUTES[ROUTES.length - 1].fn.after = main => {
  if (!STO) return; const { steps } = STO; let cur = -1; const els = $$('.sst', main), f = $('#stf');
  const set = i => { if (i === cur) return; cur = i; els.forEach((e, k) => e.classList.toggle('on', k === i)); f.innerHTML = steps[i][2](); drawCharts(f); };
  const pick = () => { if (!f.isConnected) { removeEventListener('scroll', pick); return; } const line = innerHeight * (innerWidth < 900 ? .72 : .5); let b = 0; els.forEach((e, k) => { if (e.getBoundingClientRect().top < line) b = k; }); set(b); };
  addEventListener('scroll', pick, { passive: true }); pick(); STO.set = set;
};
