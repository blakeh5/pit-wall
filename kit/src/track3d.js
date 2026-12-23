/* ===== 3D circuits: spin the track, or ride the pole lap ===== */
let T3 = null;
route(/^\/lab\/3d(?:\/([a-z0-9_\-]+))?$/, async ([id], q, tok) => {
  const [L, c] = await Promise.all([TEL.races('q'), LOCAL.load()]); if (stale(tok)) return;
  const m = (id || '').match(/^(\d{4})-(\d+)$/); let o = m ? L.find(x => x.y === +m[1] && x.r === +m[2]) : L.find(x => x.cir === id); const miss = id && !o; o = o || L[0];
  T3 = { L, c, o, mode: 'speed', ex: 4, ride: q.get('ride') === '1' };
  const best = {}; L.forEach(x => { if (!best[x.cir]) best[x.cir] = x; });
  const cs = Object.values(best).map(x => [x.cir, c.cir[c.ciIdx.get(x.cir)].Location.locality]).sort((a, b) => a[1].localeCompare(b[1])), C = c.cir[c.ciIdx.get(o.cir)];
  return labTop('3D circuits', esc(C.circuitName) + (miss ? ' (there’s no 3D data for the circuit you asked for)' : ''), 'cube') + '<div class="card tight rpsel">' + xsSelect('t3c', 'Circuit', cs, o.cir) + xsSelect('t3y', 'Season', L.filter(x => x.cir === o.cir).map(x => [x.y + '-' + x.r, x.y + (L.filter(z => z.cir === o.cir && z.y === x.y).length > 1 ? ' ' + gpShort(x.name) : '')]), o.y + '-' + o.r) + '<a class="btn" href="#/track/' + o.cir + '">Track page</a></div><div id="t3box">' + loading('Loading the circuit…') + '</div>';
}, 'lab');
ROUTES[ROUTES.length - 1].fn.after = async () => {
  if (!T3) return; const { o } = T3, tok = Router.token; $('#t3c').onchange = e => location.hash = '#/lab/3d/' + e.target.value; $('#t3y').onchange = e => location.hash = '#/lab/3d/' + e.target.value;
  try { const Q = await TEL.file(o.y + '-' + o.r + '-q'); if (!stale(tok)) track3d($('#t3box'), Q); } catch (e) { if (!stale(tok)) $('#t3box').innerHTML = errBox(e); }
};
const lerpStops = (S, v) => { if (v <= S[0][0]) return S[0][1]; for (let i = 1; i < S.length; i++) if (v <= S[i][0]) { const f = (v - S[i - 1][0]) / (S[i][0] - S[i - 1][0]); return S[i][1].map((c, k) => S[i - 1][1][k] + (c - S[i - 1][1][k]) * f); } return S[S.length - 1][1]; };
const T3M = {
  speed: { l: 'Speed', S: [[60, [214, 63, 52]], [140, [240, 150, 50]], [220, [244, 200, 66]], [330, [58, 164, 98]]], leg: [['60 km/h', 60], ['140', 140], ['220', 220], ['330', 330]] },
  long: { l: 'Braking', S: [[-5, [214, 36, 52]], [-2, [240, 130, 60]], [0, [150, 156, 166]], [1.2, [58, 164, 98]]], leg: [['5g braking', -5], ['2g', -2], ['Steady', 0], ['Accelerating', 1.2]] },
  lat: { l: 'Cornering', S: [[0, [150, 156, 166]], [2, [96, 142, 214]], [3.5, [132, 86, 206]], [5, [226, 48, 140]]], leg: [['0g', 0], ['2g', 2], ['3.5g', 3.5], ['5g', 5]] },
  z: { l: 'Elevation', S: null }
};
function track3d(box, Q) {
  const P = Q.path, n = P.n, pole = telLap(Q, Q.gc), rng = Math.max(...P.z), cx = Math.max(...P.x) / 2, cy = Math.max(...P.y) / 2, D = drvOf(T3.c, pole.id), span = Math.max(cx, cy) * 2;
  const climb = P.z.reduce((s, z, i) => s + Math.max(0, P.z[(i + 1) % n] - z), 0), vmax = Math.max(...pole.v), gmax = Math.max(...Q.gl.map(Math.abs)), full = pole.thr.filter(v => v >= 98).length / n;
  T3M.z.S = [[0, [48, 110, 190]], [rng * .5, [90, 180, 150]], [rng * .8 || 1, [240, 200, 90]], [rng || 2, [200, 90, 50]]]; T3M.z.leg = [['Lowest', 0], ['', rng * .5], ['', rng * .8], ['+' + rng.toFixed(0) + ' m', rng]];
  box.innerHTML = '<div class="card t3card"><div class="row t3ctl">' + seg('t3v', [['orbit', 'Spin'], ['ride', 'Ride a lap']], T3.ride ? 'ride' : 'orbit') + '<span id="t3orb" class="row">' + seg('t3m', Object.entries(T3M).map(([k, v]) => [k, v.l]), T3.mode) + seg('t3e', [['1', 'True height'], ['4', '4×'], ['8', '8×']], String(T3.ex)) + '</span></div><div class="cvw t3w"><canvas id="t3cv" role="img" aria-label="Circuit in three dimensions"></canvas><div id="t3hud" class="t3hud"></div></div><div id="t3leg" class="legend"></div><div id="t3pl"></div><p class="explain" id="t3x"></p></div>' +
    '<div class="grid g4">' + tile('Height range', rng.toFixed(0) + '<small> m</small>', 'lowest to highest point') + tile('Climb per lap', climb.toFixed(0) + '<small> m</small>', 'total uphill') + tile('Top speed', vmax + '<small> km/h</small>', esc(dlast(D)) + '’s qualifying lap') + tile('Full throttle', Math.round(full * 100) + '<small>%</small>', 'of the lap distance') + '</div>' +
    sec('prof', 'Elevation profile', 'line', '<div class="card">' + chart('line', { h: 190, series: [{ name: 'Height', color: 'var(--red)', bold: true, dots: false, pts: P.z.map((z, i) => [i / n * P.L / 1000, z]) }], yFmt: v => v + ' m', yMin: 0, yMax: Math.max(5, rng * 1.08), xTicks: niceTicks(0, P.L / 1000, mobile() ? 5 : 8).map(v => [v, v + ' km']), alt: 'Height along the lap' }) + '<p class="explain">Height comes from the cars’ position signal. It’s good for shape, and less exact than a survey.</p></div>') +
    '<p><a class="btn" href="#/lab/ghost?a=' + Q.y + '-' + Q.r + '-' + Q.laps[0].c + '">' + icon('ghost', '', 16) + ' Ghost laps here</a></p>';
  drawCharts(box);
  const cv = $('#t3cv'); let g, W, H, yaw = .6, pit = .75, zoom = 1, spin = !matchMedia('(prefers-reduced-motion: reduce)').matches, pl = null, alive = true, mode = T3.ride ? 'ride' : 'orbit';
  const val = i => T3.mode === 'speed' ? pole.v[i] : T3.mode === 'long' ? Q.gx[i] : T3.mode === 'lat' ? Math.abs(Q.gl[i]) : P.z[i], rgb = (a, k = 1) => 'rgb(' + a.map(v => Math.round(v * k)).join(',') + ')';
  const size = () => { [g, W, H] = fitCanvas(cv, mode === 'ride' ? (mobile() ? 300 : 480) : (mobile() ? 340 : 540)); };
  const leg = () => { $('#t3leg').innerHTML = mode === 'ride' ? '' : T3M[T3.mode].leg.filter(x => x[0]).map(([l, v]) => '<span><i style="--c:' + rgb(lerpStops(T3M[T3.mode].S, v)) + ';height:10px"></i>' + l + '</span>').join(''); $('#t3x').textContent = mode === 'ride' ? 'The view from ' + dlast(D) + '’s car on a ' + fmtLap(pole.t) + ' lap in ' + Q.y + '. Road width and scenery are drawn in; the line, hills and speed are real.' : 'Drag to turn it, pinch or scroll to zoom. Colours are from ' + dlast(D) + '’s qualifying lap in ' + Q.y + '.'; $('#t3orb').style.display = mode === 'ride' ? 'none' : ''; };
  const orbit = () => {
    const dark = document.documentElement.dataset.theme === 'dark'; g.clearRect(0, 0, W, H); const s = Math.min(W, H * 1.5) / span * .92 * zoom, sy = Math.sin(yaw), cyw = Math.cos(yaw), sp = Math.sin(pit), cp = Math.cos(pit), zc = rng / 2 * T3.ex;
    const pr = (x, y, z) => { const a = x - cx, b = y - cy, u = a * cyw - b * sy, v = a * sy + b * cyw, w = z * T3.ex - zc; return [W / 2 + u * s, H / 2 + (v * sp - w * cp) * s, v * cp + w * sp]; };
    const base = -span * .035 / Math.max(1, T3.ex) * 1.0, top = P.x.map((x, i) => pr(x, P.y[i], P.z[i])), bot = P.x.map((x, i) => pr(x, P.y[i], base));
    /* floor grid */
    g.strokeStyle = cssv('--line'); g.lineWidth = 1; const st = span / 8, e = span * .62; for (let k = -5; k <= 5; k++) { const a = pr(cx + k * st, cy - e, base), b = pr(cx + k * st, cy + e, base), c = pr(cx - e, cy + k * st, base), d = pr(cx + e, cy + k * st, base); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.moveTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.stroke(); }
    const ord = Array.from({ length: n }, (_, i) => i).sort((a, b) => top[a][2] - top[b][2]);
    ord.forEach(i => { const j = (i + 1) % n, c = lerpStops(T3M[T3.mode].S, val(i)); g.fillStyle = rgb(c, dark ? .34 : .8); g.globalAlpha = dark ? .75 : .3; g.beginPath(); g.moveTo(top[i][0], top[i][1]); g.lineTo(top[j][0], top[j][1]); g.lineTo(bot[j][0], bot[j][1]); g.lineTo(bot[i][0], bot[i][1]); g.fill(); g.globalAlpha = 1; g.strokeStyle = rgb(c); g.lineWidth = Math.max(4, 5.5 * zoom); g.lineCap = 'round'; g.beginPath(); g.moveTo(top[i][0], top[i][1]); g.lineTo(top[j][0], top[j][1]); g.stroke(); });
    g.font = '700 11px ' + cssv('--font'); g.textAlign = 'center'; Q.corn.forEach(([k, i]) => { const [x, y] = top[i]; g.fillStyle = cssv('--card'); g.beginPath(); g.arc(x, y - 15, 8.5, 0, 7); g.fill(); g.strokeStyle = cssv('--grey'); g.lineWidth = 1; g.stroke(); g.fillStyle = cssv('--text'); g.fillText(k, x, y - 11); });
    const s0 = top[0]; g.fillStyle = cssv('--red'); g.beginPath(); g.arc(s0[0], s0[1], 6, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
    const f = lapFracAt(pole, (performance.now() / 1000 * 1.0) % pole.t) * n, i = Math.floor(f) % n, j = (i + 1) % n, q = f - Math.floor(f); g.fillStyle = cssv('--text'); g.strokeStyle = cssv('--card'); g.beginPath(); g.arc(top[i][0] + (top[j][0] - top[i][0]) * q, top[i][1] + (top[j][1] - top[i][1]) * q, 6, 0, 7); g.fill(); g.stroke();
  };
  /* finer line for the ride: smooth curve through the 10 m points */
  const M = 4, fn = n * M, fx = new Float32Array(fn), fy = new Float32Array(fn), fz = new Float32Array(fn), cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < n; i++) for (let m = 0; m < M; m++) { const a = (i + n - 1) % n, c = (i + 1) % n, d = (i + 2) % n, t = m / M, k = i * M + m; fx[k] = cr(P.x[a], P.x[i], P.x[c], P.x[d], t); fy[k] = cr(P.y[a], P.y[i], P.y[c], P.y[d], t); fz[k] = cr(P.z[a], P.z[i], P.z[c], P.z[d], t); }
  const nxA = new Float32Array(fn), nyA = new Float32Array(fn), kap = new Float32Array(fn); for (let i = 0; i < fn; i++) { const a = (i + fn - 3) % fn, b = (i + 3) % fn, dx = fx[b] - fx[a], dy = fy[b] - fy[a], l = Math.hypot(dx, dy) || 1; nxA[i] = -dy / l; nyA[i] = dx / l; } for (let i = 0; i < fn; i++) { const b = (i + 6) % fn; kap[i] = nxA[i] * nyA[b] - nyA[i] * nxA[b]; }
  const HALF = 6.5, trees = Array.from({ length: Math.floor(fn / 7) }, (_, k) => { const i = k * 7, s = k % 2 ? 1 : -1, r = Math.sin(k * 12.9898) * 43758.5453, u = r - Math.floor(r); return { i, o: s * (22 + u * 60), h: 5 + u * 9 }; });
  let sm = null;
  const ride = t => {
    const f = lapFracAt(pole, t) * fn, i0 = Math.floor(f) % fn, u = f - Math.floor(f), at = (A, i, q = 0) => A[i % fn] + (A[(i + 1) % fn] - A[i % fn]) * q, px = at(fx, i0, u), py = at(fy, i0, u), pz = at(fz, i0, u) + 1.35, la = i0 + 9; const tx = at(fx, la, u) - px, ty = at(fy, la, u) - py, tz = at(fz, la, u) + .9 - pz, l = Math.hypot(tx, ty) || 1, c = tx / l, s = ty / l, slope = tz / l;
    const roll = Math.max(-.06, Math.min(.06, -(Q.gl[Math.floor(i0 / M)] || 0) * .012)); sm = sm == null ? roll : sm + (roll - sm) * .15;
    const F = W * (mobile() ? .72 : .62), hz = H * .46; const NEAR = .5, cam = (x, y, z) => { const a = x - px, b = y - py, d = a * c + b * s; return [-a * s + b * c, z - pz - d * slope, d]; }, scr = p => [W / 2 + p[0] / p[2] * F, hz - p[1] / p[2] * F, p[2]], pr = (x, y, z) => { const p = cam(x, y, z); return p[2] < .8 ? null : scr(p); };
    g.save(); g.clearRect(0, 0, W, H); g.translate(W / 2, H / 2); g.rotate(sm); g.scale(1.1, 1.1); g.translate(-W / 2, -H / 2);
    const horizon = hz + slope * F * .0; const sky = g.createLinearGradient(0, 0, 0, horizon); sky.addColorStop(0, '#3E78B8'); sky.addColorStop(1, '#CFE3F2'); g.fillStyle = sky; g.fillRect(-40, -40, W + 80, H + 80); const hy = hz + slope * F; g.fillStyle = '#5E9150'; g.fillRect(-40, hy, W + 80, H * 2);
    const AH = 330, step = i => i < 30 ? 1 : i < 90 ? 2 : 4, idx = []; for (let k = -5; k < AH; k += step(k)) idx.push(k);
    const L = idx.map(k => { const i = (i0 + k + fn) % fn, z = fz[i], a = nxA[i], b = nyA[i], q = o => cam(fx[i] + a * o, fy[i] + b * o, z); return { i, k, gl: q(-60), gr: q(60), l: q(-HALF), r: q(HALF), kl: q(-HALF - 1.3), kr: q(HALF + 1.3), cl: q(-.12), c: q(.12) }; });
    /* cut each piece of road where it passes under the car, rather than dropping it and letting grass show through */
    const quad = (a, b, c2, d, col) => {
      const P4 = [a, b, c2, d], out = []; for (let q = 0; q < 4; q++) { const u1 = P4[q], u2 = P4[(q + 1) % 4], in1 = u1[2] >= NEAR, in2 = u2[2] >= NEAR; if (in1) out.push(u1); if (in1 !== in2) { const f1 = (NEAR - u1[2]) / (u2[2] - u1[2]); out.push([u1[0] + (u2[0] - u1[0]) * f1, u1[1] + (u2[1] - u1[1]) * f1, NEAR]); } }
      if (out.length < 3) return; g.fillStyle = col; g.beginPath(); out.forEach((v, q) => { const e = scr(v); q ? g.lineTo(e[0], e[1]) : g.moveTo(e[0], e[1]); }); g.closePath(); g.fill(); g.strokeStyle = col; g.lineWidth = .7; g.stroke();
    };
    const fog = (col, d) => { const q = Math.max(0, Math.min(.55, d / 1500)); return rgb(col.map((v, i) => v + ([190, 214, 226][i] - v) * q)); };
    for (let k = L.length - 2; k >= 0; k--) {
      const a = L[k], b = L[k + 1], ds = a.k * P.L / fn, bandN = Math.floor(a.i / 10) % 2, k2 = Math.abs(kap[a.i]) > .035;
      quad(a.gl, a.kl, b.kl, b.gl, fog(bandN ? [92, 146, 78] : [100, 156, 85], ds)); quad(a.kr, a.gr, b.gr, b.kr, fog(bandN ? [92, 146, 78] : [100, 156, 85], ds));
      const kc = k2 ? (Math.floor(a.i / 3) % 2 ? [206, 40, 48] : [240, 240, 240]) : [225, 225, 225], w1 = k2 ? a.kl : a.l, w2 = k2 ? b.kl : b.l; if (k2) { quad(a.kl, a.l, b.l, b.kl, fog(kc, ds)); quad(a.r, a.kr, b.kr, b.r, fog(kc, ds)); } else { quad(a.kl, a.l, b.l, b.kl, fog([120, 140, 100], ds)); quad(a.r, a.kr, b.kr, b.r, fog([120, 140, 100], ds)); }
      quad(a.l, a.r, b.r, b.l, fog(bandN ? [66, 69, 76] : [70, 73, 80], ds)); if (Math.floor(a.i / 6) % 3 === 0) quad(a.cl, a.c, b.c, b.cl, fog([205, 205, 205], ds)); if (a.i < 3 || a.i > fn - 2) quad(a.l, a.r, b.r, b.l, '#fff');
      trees.length && a.k > 3 && (() => { const lo = a.i, hi = a.i + (b.k - a.k); for (let q = Math.ceil(lo / 7); q * 7 < hi; q++) { const T = trees[q % trees.length]; if (!T) continue; const p = pr(fx[T.i] + nxA[T.i] * T.o, fy[T.i] + nyA[T.i] * T.o, fz[T.i]); if (!p) continue; const h = T.h / p[2] * F, w = h * .55; g.fillStyle = fog([70, 52, 40], p[2]); g.fillRect(p[0] - w * .06, p[1] - h * .3, w * .12, h * .3); g.fillStyle = fog([44, 98, 58], p[2]); g.beginPath(); g.moveTo(p[0], p[1] - h); g.lineTo(p[0] - w / 2, p[1] - h * .22); g.lineTo(p[0] + w / 2, p[1] - h * .22); g.fill(); } })();
      const co = Q.corn.find(z => { const q = ((z[1] - 8 + n) % n) * M; return q >= a.i && q < a.i + (b.k - a.k); }); if (co && ds < 420) { const o = kap[(co[1] * M) % fn] > 0 ? -11 : 11, p = pr(fx[a.i] + nxA[a.i] * o, fy[a.i] + nyA[a.i] * o, fz[a.i] + 3.2); if (p) { const z = 2.6 / p[2] * F; g.fillStyle = '#D7192B'; g.fillRect(p[0] - z * .6, p[1] - z * .5, z * 1.2, z); g.fillStyle = '#fff'; g.font = '800 ' + z * .7 + 'px ' + cssv('--font'); g.textAlign = 'center'; g.fillText(co[0], p[0], p[1] + z * .25); } }
    }
    g.restore();
    /* nose of the car */
    const nw = Math.min(W * .2, 120); g.fillStyle = tcYear(pole.tm, Q.y); g.beginPath(); g.moveTo(W / 2 - nw * .5, H + 2); g.quadraticCurveTo(W / 2 - nw * .24, H - nw * .62, W / 2, H - nw * .66); g.quadraticCurveTo(W / 2 + nw * .24, H - nw * .62, W / 2 + nw * .5, H + 2); g.fill(); g.strokeStyle = '#16181D'; g.lineWidth = nw * .07; g.beginPath(); g.moveTo(W / 2, H - nw * .75); g.lineTo(W / 2, H); g.stroke();
    const i = Math.min(n - 1, Math.floor(lapFracAt(pole, t) * n)); const nc = Q.corn.find(z => z[1] >= i) || Q.corn[0]; $('#t3hud').innerHTML = '<b>' + Math.round(pole.v[i]) + '<small>km/h</small></b><span class="gr">' + (pole.gear[i] || 'N') + '</span><span class="pdl v"><i style="height:' + Math.round(pole.thr[i]) + '%;background:#2FBF71"></i></span><span class="pdl v"><i style="height:' + (pole.brk[i] ? 100 : 0) + '%;background:#F0344A"></i></span><em>' + (nc ? 'Turn ' + esc(nc[0]) : 'Lap') + '<small>' + fmtLap(t, 1) + '</small></em>';
  };
  const loop = () => { if (!cv.isConnected || !alive) return; if (mode === 'orbit') { if (spin) yaw += .0028; orbit(); } requestAnimationFrame(loop); };
  const start = () => { size(); leg(); if (mode === 'ride') { $('#t3hud').style.display = ''; pl = new Player({ el: $('#t3pl'), T: pole.t, rates: [.5, 1, 1.5], rate: 1, draw: ride }); pl.draw(); setTimeout(() => { if (pl && cv.isConnected) pl.play(); }, 300); } else { if (pl) pl.pause(); pl = null; $('#t3pl').innerHTML = ''; $('#t3hud').style.display = 'none'; } };
  start(); requestAnimationFrame(loop);
  const pts = new Map(); let pd = 0; cv.style.touchAction = 'pan-y';
  cv.onpointerdown = e => { if (mode !== 'orbit') return; spin = false; pts.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => { const p = pts.get(e.pointerId); if (!p || mode !== 'orbit') return; if (pts.size === 1) { yaw -= (e.clientX - p[0]) * .008; if (e.pointerType !== 'touch') pit = Math.max(.15, Math.min(1.5, pit + (e.clientY - p[1]) * .006)); } pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pd) zoom = Math.max(.6, Math.min(4, zoom * d / pd)); pd = d; } };
  cv.onpointerup = cv.onpointercancel = e => { pts.delete(e.pointerId); pd = 0; }; cv.onwheel = e => { if (mode !== 'orbit') return; e.preventDefault(); zoom = Math.max(.6, Math.min(4, zoom * (e.deltaY < 0 ? 1.1 : .91))); };
  onSeg(box, 't3m', v => { T3.mode = v; leg(); }); onSeg(box, 't3e', v => { T3.ex = +v; }); onSeg(box, 't3v', v => { mode = v; T3.ride = v === 'ride'; start(); }); onLabResize(box, () => { size(); if (pl) pl.draw(); });
}
