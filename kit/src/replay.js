/* ===== Race replay ===== */
let RP = null;
route(/^\/lab\/replay(?:\/(\d{4})\/(\d+))?$/, async ([y, r], q, tok) => {
  const L = await TEL.races('r'); if (stale(tok)) return;
  const o = L.find(x => x.y === +y && x.r === +r) || L[0]; if (!o) return labTop('Race replay', 'No replays are available yet.', 'play');
  RP = { L, o };
  const ys = uniq(L.map(x => x.y));
  return labTop('Race replay', esc(o.y + ' ' + o.name) + (y && (o.y !== +y || o.r !== +r) ? ' (the race you asked for has no replay yet)' : ''), 'play') +
    '<div class="card tight rpsel">' + xsSelect('rpy', 'Season', ys.map(v => [v, v]), o.y) + xsSelect('rpr', 'Race', L.filter(x => x.y === o.y).sort(by(x => x.r)).map(x => [x.r, x.r + '. ' + gpShort(x.name)]), o.r) + '<a class="btn" href="#/race/' + o.y + '/' + o.r + '">Race report</a></div><div id="rpbox">' + loading('Loading the race…') + '</div>';
}, 'lab');
ROUTES[ROUTES.length - 1].fn.after = async main => {
  if (!RP) return; const { L, o } = RP, tok = Router.token;
  $('#rpy').onchange = e => { const y = +e.target.value; location.hash = '#/lab/replay/' + y + '/' + L.filter(x => x.y === y).sort(by(x => x.r))[0].r; };
  $('#rpr').onchange = e => { location.hash = '#/lab/replay/' + o.y + '/' + e.target.value; };
  try { const [R, c] = await Promise.all([TEL.file(o.y + '-' + o.r + '-r'), LOCAL.load()]); if (!stale(tok)) replayRun($('#rpbox'), R, c); } catch (e) { if (!stale(tok)) $('#rpbox').innerHTML = errBox(e); }
};
const TSTAT = { 2: ['Yellow flag', '#E8B800'], 4: ['Safety car', '#F58220'], 5: ['Red flag', '#D7192B'], 6: ['Virtual safety car', '#F58220'], 7: ['Virtual safety car ending', '#F58220'] };
const TYC = { S: '#E8384F', M: '#F5C400', H: '#C9CDD3', I: '#3BAA3B', W: '#2F6FD6', U: '#FF7EB6', C: '#8A8F98' }, TYN = { S: 'Soft', M: 'Medium', H: 'Hard', I: 'Intermediate', W: 'Wet', U: 'Ultrasoft / hypersoft' };
const niceMsg = s => { s = s.replace(/CARS? (\d+) \(([A-Z]{3})\)/g, '$2').replace(/ - /g, ': '); const keep = /^[A-Z]{3}$/; return s.split(' ').map((w, i) => /^(VSC|SC|DRS|FIA)$/.test(w) ? w : (keep.test(w.replace(/\W/g, '')) && !/^(FOR|THE|LAP|PIT|RED|CAR|AND|END|NOT|SET|OUT|OFF)$/.test(w.replace(/\W/g, ''))) ? w : i ? w.toLowerCase() : w[0] + w.slice(1).toLowerCase()).join(' '); };
function replayRun(box, R, core) {
  const P = R.path, cars = R.cars.map(k => {
    const n = k.s.length, f = new Float32Array(n + 1); f[0] = k.p0; const u = R.step / P.L; for (let i = 0; i < n; i++) f[i + 1] = f[i] + TELA[k.s[i]] * u;
    /* positions arrive a little unevenly, so ease them over three seconds */
    { let a = f[0]; for (let i = 1; i < n; i++) { const b = f[i]; f[i] = a * .25 + b * .5 + f[i + 1] * .25; a = b; } }
    const D = drvOf(core, k.id), col = legible(tcYear(k.tm, R.y)); return { ...k, f, D, col, last: dlast(D), num: null };
  }), N = cars.length, T = R.T;
  /* teammates share a colour, so the second car gets a white ring */
  const seen = {}; cars.forEach(k => { k.two = !!seen[k.tm]; seen[k.tm] = 1; });
  const prog = (k, t) => { if (t >= k.f.length - 1) return k.f[k.f.length - 1]; const i = Math.floor(t); return k.f[i] + (k.f[i + 1] - k.f[i]) * (t - i); };
  const when = (k, p) => { let a = 0, b = k.f.length - 1; if (k.f[b] < p) return null; while (b - a > 1) { const m = (a + b) >> 1; if (k.f[m] < p) a = m; else b = m; } return a + (p - k.f[a]) / (k.f[b] - k.f[a] || 1); };
  const flag = t => { let s = '1'; for (const [a, b] of R.trk) { if (a > t) break; s = b; } return s; };
  const bands = []; R.trk.forEach(([a, s], i) => { if ('4567'.includes(s)) { const e = R.trk[i + 1] ? R.trk[i + 1][0] : T, l = bands[bands.length - 1]; if (l && l.e === a && TSTAT[l.s][1] === TSTAT[s][1]) l.e = e; else bands.push({ a, e, s }); } });
  const ev = [];
  R.msg.forEach(([t, m]) => ev.push({ t, h: /RED FLAG/.test(m) ? 'red' : /PENALTY/.test(m) ? 'pen' : 'sc', x: niceMsg(m) }));
  cars.forEach(k => { k.pit.forEach(([a]) => { const s = k.st.filter(z => when(k, z[1] - 1) != null && when(k, z[1] - 1) >= a - 5)[0]; ev.push({ t: a, h: 'pit', x: k.c + ' pits' + (s && TYN[s[0]] ? ', ' + TYN[s[0]].toLowerCase() + ' tyres' : '') }); }); if (!k.fin && k.end < T - 40) ev.push({ t: Math.round(k.end), h: 'out', x: k.c + ' out of the race' }); });
  R.ot.forEach(([t, a, b]) => ev.push({ t, h: 'ot', x: a + ' passes ' + b })); ev.sort((a, b) => a.t - b.t);
  const winT = Math.min(...cars.filter(k => k.fin && k.laps === R.laps).map(k => k.end));
  box.innerHTML = '<div class="rpgrid"><div class="card rpm"><div class="rph"><b id="rpl">Lap 1<small>/' + R.laps + '</small></b><span id="rpf" class="rpf"></span><em id="rpt">0:00</em></div><div class="cvw"><canvas id="rpcv" role="img" aria-label="Circuit with every car"></canvas></div><div id="rpp"></div><div class="rpev" id="rpev" aria-live="off"></div></div>' +
    '<div class="card rptw"><div class="row" style="justify-content:space-between;margin-bottom:6px"><b>Running order</b>' + seg('rpg', [['int', 'Interval'], ['lead', 'To leader']], 'int') + '</div><div class="rpo" style="height:' + N * 25 + 'px">' + cars.map((k, i) => '<button class="rpr" data-i="' + i + '" style="--tc:' + k.col + '"><b></b><i></i><strong>' + k.c + '</strong><span class="ty"></span><em></em></button>').join('') + '</div><p class="explain">Tap a driver to follow them.</p></div></div>' +
    (R.lo ? '<p class="explain"><b>Car positions weren’t recorded for this race, so cars move at a steady pace through each lap.</b> Lap times, stops and the order at the line are real. ' : '<p class="explain">Positions come from each car’s transmitted location, once a second, matched to official lap times. ') + (R.ot.length ? 'Overtakes are counted from the live running order. ' : '') + 'The order shown is on the road, so time penalties applied afterwards can change the official result.</p>';
  const cv = $('#rpcv'), rows = $$('.rpr', box), rowOf = i => rows[i]; let g, W, H, F, base = {}, follow = null, gapMode = 'int', lastTick = -1;
  const setup = () => { H = trackH(P, cv.parentNode.clientWidth, mobile() ? 360 : 560); [g, W, H] = fitCanvas(cv, H); F = trackFit(P, W, H, 22); base = {}; };
  const baseFor = s => {
    if (base[s]) return base[s]; const q = cv.width / W; g.setTransform(q, 0, 0, q, 0, 0); g.clearRect(0, 0, W, H); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = TSTAT[s] ? TSTAT[s][1] : cssv('--line'); g.globalAlpha = TSTAT[s] ? .55 : 1; g.lineWidth = mobile() ? 13 : 16; strokeTrack(g, F); g.globalAlpha = 1; g.strokeStyle = cssv('--card'); g.lineWidth = mobile() ? 7 : 9; strokeTrack(g, F);
    const [sx, sy, dx, dy] = F.at(0), l = Math.hypot(dx, dy) || 1; g.strokeStyle = cssv('--red'); g.lineWidth = 3; g.beginPath(); g.moveTo(sx - dy / l * 11, sy + dx / l * 11); g.lineTo(sx + dy / l * 11, sy - dx / l * 11); g.stroke();
    return base[s] = snap(cv);
  };
  const draw = t => {
    const s = flag(t), st = cars.map((k, i) => { const out = !k.fin && t >= k.end, done = k.fin && t >= k.end; return { k, i, p: done ? k.laps : k.fin ? Math.min(prog(k, t), k.laps - 1e-4) : prog(k, t), out, done }; });
    const ord = st.slice().sort((a, b) => (a.out - b.out) || (a.out ? b.p - a.p : (Math.abs(b.p - a.p) > 1e-6 ? b.p - a.p : a.k.end - b.k.end)));
    const bg = baseFor(TSTAT[s] ? s : '1'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(bg, 0, 0); const r = cv.width / W; g.setTransform(r, 0, 0, r, 0, 0);
    const rad = mobile() ? 6 : 7.5; g.font = '800 ' + (mobile() ? 9.5 : 11) + 'px ' + cssv('--font'); g.textAlign = 'center';
    const text = cssv('--text'), card = cssv('--card');
    ord.slice().reverse().forEach(o => {
      if (o.out && t > o.k.end + 60 || o.done && t > o.k.end + 8) return; const [x, y] = F.at(o.p), pit = o.k.pit.some(([a, b]) => t >= a && t <= (b || a + 25)), hot = follow === o.i, pos = ord.indexOf(o);
      g.globalAlpha = o.out ? .35 : follow != null && !hot ? .45 : 1; g.beginPath(); g.arc(x, y, hot ? rad + 3 : rad, 0, 7); g.fillStyle = pit ? card : o.k.col; g.fill(); g.lineWidth = pit ? 3 : 2; g.strokeStyle = pit ? o.k.col : o.k.two ? text : card; g.stroke();
      if (hot || (follow == null && pos < 3)) { g.globalAlpha = 1; const w = g.measureText(o.k.c).width + 8; g.fillStyle = card; g.fillRect(x - w / 2, y - rad - 17, w, 14); g.fillStyle = text; g.fillText(o.k.c, x, y - rad - 6); }
    }); g.globalAlpha = 1;
    const sec1 = Math.floor(t * 2); if (sec1 === lastTick && pl.on) return; lastTick = sec1;
    const lead = ord[0], lap = Math.max(1, Math.min(R.laps, Math.floor(lead.p) + 1));
    $('#rpl').innerHTML = (t >= winT ? 'Finish' : 'Lap ' + lap + '<small>/' + R.laps + '</small>'); const tt = Math.floor(t); $('#rpt').textContent = (tt >= 3600 ? Math.floor(tt / 3600) + ':' + String(Math.floor(tt / 60) % 60).padStart(2, '0') : Math.floor(tt / 60)) + ':' + String(tt % 60).padStart(2, '0');
    let rain = 0; for (const [a, v] of R.rain || []) { if (a > t) break; rain = v; } const fl = $('#rpf'); fl.textContent = TSTAT[s] ? TSTAT[s][0] : rain ? 'Rain' : ''; fl.style.background = TSTAT[s] ? TSTAT[s][1] : '#2F6FD6'; fl.style.display = TSTAT[s] || rain ? '' : 'none';
    ord.forEach((o, i) => {
      const el = rowOf(o.i); el.style.transform = 'translateY(' + i * 25 + 'px)'; el.classList.toggle('out', o.out); el.classList.toggle('on', follow === o.i); el.children[0].textContent = o.out ? '–' : i + 1;
      const lp = Math.floor(o.p) + 1, z = o.k.st.filter(q => q[1] <= lp).pop(), ty = el.children[3]; if (z) { ty.textContent = z[0] === 'U' ? 'S' : z[0]; ty.style.setProperty('--ty', TYC[z[0]] || '#888'); }
      const inPit = o.k.pit.some(([a, b]) => t >= a && t <= (b || a + 25)); let v = '';
      if (o.out) v = 'OUT'; else if (inPit) v = 'PIT'; else if (!i) v = gapMode === 'int' ? 'Leader' : 'Leader'; else { const ref = gapMode === 'int' ? ord[i - 1] : lead, d = ref.p - o.p; if (t < 3) v = ''; else if (o.done && ref.done && o.k.laps === ref.k.laps) v = '+' + (o.k.end - ref.k.end).toFixed(1); else if (d >= 1) v = '+' + Math.floor(d) + ' lap' + (d >= 2 ? 's' : ''); else { const w = when(ref.k, o.p); v = w == null ? '' : '+' + Math.max(0, t - w).toFixed(1); } }
      el.children[4].textContent = v;
    });
    const near = ev.filter(e => e.t <= t && e.t > t - Math.max(20, 14 * pl.rate)).slice(-4).reverse(); $('#rpev').innerHTML = near.map(e => '<span class="' + e.h + '">' + esc(e.x) + '</span>').join('') || '<span class="muted">' + (t < 1 ? 'Press play for lights out' : '&nbsp;') + '</span>';
  };
  setup(); const pl = new Player({ el: $('#rpp'), T, rates: [1, 5, 10, 20, 40, 80], rate: 20, draw });
  $('.plm', box).innerHTML = bands.map(b => '<i style="left:' + b.a / T * 100 + '%;width:' + Math.max(.4, (b.e - b.a) / T * 100) + '%;background:' + TSTAT[b.s][1] + '"' + tipA(TSTAT[b.s][0]) + '></i>').join('');
  rows.forEach(el => el.onclick = () => { const i = +el.dataset.i; follow = follow === i ? null : i; lastTick = -1; pl.draw(); }); onSeg(box, 'rpg', v => { gapMode = v; lastTick = -1; pl.draw(); });
  pl.draw(); onLabResize(box, () => { setup(); lastTick = -1; pl.draw(); }); RP.pl = pl;
}
