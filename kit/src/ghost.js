/* ===== Ghost laps: two qualifying laps raced against each other ===== */
let GH = null;
function telLap(Q, code) {
  const l = Q.laps.find(x => x.c === code) || Q.laps[0], n = Q.path.n, t = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) t[i + 1] = t[i] + l.dt[i] / 1000;
  return { ...l, y: Q.y, r: Q.r, name: Q.name, n, tt: t, thr: [...l.th].map(c => TELA[c] / .9), brk: [...l.br].map(Number), gear: [...l.g].map(Number) };
}
const lapAt = (L, a, f) => { const x = Math.max(0, Math.min(.99999, f)) * L.n, i = Math.floor(x), j = Math.min(L.n - 1, i + 1); return a[i] + (a[j] - a[i]) * (x - i); };
const lapTimeAt = (L, f) => { const x = Math.max(0, Math.min(1, f)) * L.n, i = Math.min(L.n - 1, Math.floor(x)); return L.tt[i] + (L.tt[i + 1] - L.tt[i]) * (x - i); };
function lapFracAt(L, t) { if (t >= L.t) return 1; let a = 0, b = L.n; while (b - a > 1) { const m = (a + b) >> 1; if (L.tt[m] <= t) a = m; else b = m; } return (a + (t - L.tt[a]) / (L.tt[b] - L.tt[a] || 1)) / L.n; }

route(/^\/lab\/ghost$/, async (p, q, tok) => {
  const [L, c] = await Promise.all([TEL.races('q'), LOCAL.load()]); if (stale(tok)) return;
  if (!L.length) return labTop('Ghost laps', 'No telemetry is available yet.', 'ghost');
  const parse = s => { const m = (s || '').match(/^(\d{4})-(\d+)-([A-Z]{3})$/); return m && L.find(o => o.y === +m[1] && o.r === +m[2]) ? { y: +m[1], r: +m[2], c: m[3] } : null; };
  const a = parse(q.get('a')), b = parse(q.get('b')), first = a ? L.find(o => o.y === a.y && o.r === a.r) : L[0];
  GH = { L, c, cir: first.cir, a: a || { y: first.y, r: first.r, c: null }, b: b || { y: first.y, r: first.r, c: null }, metric: 'speed' };
  const cs = uniq(L.map(o => o.cir)).map(k => [k, c.cir[c.ciIdx.get(k)].Location.locality]).sort((x, y) => x[1].localeCompare(y[1]));
  return labTop('Ghost laps', 'Pick a circuit and any two qualifying laps since 2018.', 'ghost') +
    '<div class="card tight ghsel"><label class="full">Circuit ' + xsSelect('ghc', 'Circuit', cs, first.cir) + '</label><div class="ghr a"><i></i><select id="ghay" aria-label="First lap season"></select><select id="ghad" aria-label="First lap driver"></select></div><div class="ghr b"><i></i><select id="ghby" aria-label="Second lap season"></select><select id="ghbd" aria-label="Second lap driver"></select></div></div><div id="ghbox">' + loading('Loading laps…') + '</div>';
}, 'lab');
ROUTES[ROUTES.length - 1].fn.after = main => {
  if (!GH) return; const G = GH;
  const yrs = () => G.L.filter(o => o.cir === G.cir), key = o => o.y + '-' + o.r;
  const lab = o => o.y + (yrs().filter(x => x.y === o.y).length > 1 ? ' ' + gpShort(o.name) : '');
  const fillY = () => ['a', 'b'].forEach(s => { $('#gh' + s + 'y').innerHTML = yrs().map(o => xsOpt(key(o), lab(o), key(G[s]))).join(''); });
  const load = async () => {
    const tok = Router.token, box = $('#ghbox');
    try {
      const [A, B] = await Promise.all([TEL.file(G.a.y + '-' + G.a.r + '-q'), TEL.file(G.b.y + '-' + G.b.r + '-q')]); if (stale(tok)) return;
      if (!A.laps.some(l => l.c === G.a.c)) G.a.c = A.laps[0].c;
      if (!B.laps.some(l => l.c === G.b.c) || (key(G.a) === key(G.b) && G.a.c === G.b.c)) G.b.c = (B.laps.find(l => key(G.a) !== key(G.b) || l.c !== G.a.c) || B.laps[0]).c;
      const opt = (Q, on) => Q.laps.map((l, i) => xsOpt(l.c, (i + 1) + '. ' + dlast(drvOf(G.c, l.id)) + ' · ' + fmtLap(l.t), on)).join('');
      $('#ghad').innerHTML = opt(A, G.a.c); $('#ghbd').innerHTML = opt(B, G.b.c);
      setQ({ a: key(G.a) + '-' + G.a.c, b: key(G.b) + '-' + G.b.c });
      ghostDraw(box, A, B, G);
    } catch (e) { box.innerHTML = errBox(e); }
  };
  fillY(); load();
  $('#ghc').onchange = e => { G.cir = e.target.value; const o = yrs()[0]; G.a = { y: o.y, r: o.r }; G.b = { y: o.y, r: o.r }; fillY(); load(); };
  ['a', 'b'].forEach(s => { $('#gh' + s + 'y').onchange = e => { const [y, r] = e.target.value.split('-').map(Number); G[s] = { y, r, c: G[s].c }; load(); }; $('#gh' + s + 'd').onchange = e => { G[s].c = e.target.value; load(); }; });
};
function ghostDraw(box, QA, QB, G) {
  const A = telLap(QA, G.a.c), B = telLap(QB, G.b.c), P = QA.path, n = P.n, same = QA.y === QB.y && QA.r === QB.r;
  const [ca, cb] = pairCols(tcYear(A.tm, A.y), tcYear(B.tm, B.y)), nm = l => l.c + (same ? '' : " '" + String(l.y).slice(2)), na = nm(A), nb = nm(B);
  const sel = $('.ghsel'); if (sel) { sel.style.setProperty('--ca', ca); sel.style.setProperty('--cb', cb); }
  const delta = Array.from({ length: n + 1 }, (_, i) => lapTimeAt(B, i / n) - A.tt[i]); /* + = B behind */
  const layout = Math.abs(QA.path.L - QB.path.L) / QA.path.L > .012;
  /* a few circuits have no published corner list, so cut those into twelve equal parts */
  const named = QA.corn.length > 0, corn = named ? QA.corn : Array.from({ length: 12 }, (_, i) => [String(i + 1), Math.round((i + .5) / 12 * n)]), Z = named ? 'Turn ' : 'part ', zones = corn.map(([k, i], j) => { const p = j ? corn[j - 1][1] : 0, nx = j < corn.length - 1 ? corn[j + 1][1] : n; return { k, s: j ? Math.round((p + i) / 2) : 0, e: j < corn.length - 1 ? Math.round((i + nx) / 2) : n, i }; }).map(z => ({ ...z, d: delta[z.e] - delta[z.s] }));
  const big = zones.slice().sort((x, y) => Math.abs(y.d) - Math.abs(x.d))[0], gap = B.t - A.t, win = gap >= 0 ? A : B, dn = l => dlast(drvOf(G.c, l.id));
  box.innerHTML = (layout ? '<div class="card tight small">These laps are on different versions of the circuit (' + (QA.path.L / 1000).toFixed(2) + ' km and ' + (QB.path.L / 1000).toFixed(2) + ' km), so corner-by-corner gaps are only a guide.</div>' : '') +
    (QA.wet !== QB.wet ? '<div class="card tight small">One of these sessions was wet.</div>' : '') +
    '<div class="card ghm"><div class="ghh"><div class="gp" style="--c:' + ca + '"><b>' + esc(dn(A)) + '</b><span>' + A.y + ' ' + esc(teamName(G.c, A.tm)) + '</span><em>' + fmtLap(A.t) + '</em></div><div class="gd"><b id="ghd">0.000</b><span id="ghw">level</span></div><div class="gp r" style="--c:' + cb + '"><b>' + esc(dn(B)) + '</b><span>' + B.y + ' ' + esc(teamName(G.c, B.tm)) + '</span><em>' + fmtLap(B.t) + '</em></div></div><div class="cvw"><canvas id="ghcv" role="img" aria-label="Circuit with both cars"></canvas></div><div id="ghg" class="ghg"></div><div id="ghp"></div></div>' +
    sec('trace', 'Lap traces', 'line', '<div class="card"><div class="cvw"><canvas id="ghtr" role="img" aria-label="Gap, speed, throttle and brake along the lap"></canvas></div><p class="explain">Drag across the chart to move both cars. The top line is the gap: below the centre line, ' + esc(na) + ' is ahead.</p></div>') +
    sec('zones', named ? 'Time by corner' : 'Time by part of the lap', 'timer', '<div class="card"><p class="explain">' + esc(dn(win)) + ' was quicker by ' + Math.abs(gap).toFixed(3) + 's. The biggest single difference was ' + Math.abs(big.d).toFixed(3) + 's ' + (named ? 'around ' : 'in ') + Z + esc(big.k) + ', in favour of ' + esc(dn(big.d > 0 ? A : B)) + '.</p>' +
      chart('divbar', { items: zones.map(z => ({ label: (named ? 'T' : '') + z.k, value: -z.d, color: z.d > 0 ? ca : cb, tip: (named ? 'Turn ' : 'Part ') + z.k + ': ' + dn(z.d > 0 ? A : B) + ' gained ' + Math.abs(z.d).toFixed(3) + 's. Slowest point ' + Math.round(A.v[z.i]) + ' and ' + Math.round(lapAt(B, B.v, z.i / n)) + ' km/h' })), left: na, right: nb, cl: ca, cr: cb, fmt: v => Math.abs(v).toFixed(3) }, 'Time gained around each corner') +
      table([{ k: 'k', label: 'Sector' }, { k: 'a', label: esc(na), n: 1, fmt: r => r.a ? r.a.toFixed(3) : '—' }, { k: 'b', label: esc(nb), n: 1, fmt: r => r.b ? r.b.toFixed(3) : '—' }, { k: 'd', label: abbr('Gap'), n: 1, val: r => r.b - r.a, fmt: r => r.a && r.b ? (r.b - r.a >= 0 ? '+' : '−') + Math.abs(r.b - r.a).toFixed(3) : '—' }], [0, 1, 2].map(i => ({ k: 'Sector ' + (i + 1), a: A.s[i], b: B.s[i] })).concat([{ k: 'Lap', a: A.t, b: B.t }])) + '</div>') +
    '<p class="explain">Car data is sampled about four times a second and lined up with the official sector times, so the gap is exact at the end of each sector and good to about 0.05s in between. <a href="#/lab/3d/' + A.y + '-' + A.r + '">This circuit in 3D ›</a></p>';
  drawCharts(box);
  const T = Math.max(A.t, B.t) + .6, cv = $('#ghcv'), tr = $('#ghtr'); let g, W, H, F, base, tg, tW, tH, tbase;
  const setup = () => {
    H = trackH(P, cv.parentNode.clientWidth, mobile() ? 330 : 430); [g, W, H] = fitCanvas(cv, H); F = trackFit(P, W, H, 24);
    g.clearRect(0, 0, W, H); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = cssv('--line'); g.lineWidth = 11; strokeTrack(g, F);
    /* colour the road by who is gaining there */
    const seg = 4; for (let i = 0; i < n; i += seg) { const d = delta[Math.min(n, i + seg)] - delta[i]; g.strokeStyle = d > 0 ? ca : cb; g.globalAlpha = Math.min(1, .18 + Math.abs(d) * 45); g.lineWidth = 5; strokeTrack(g, F, i / n, Math.min(1, (i + seg) / n)); } g.globalAlpha = 1;
    const [sx, sy, dx, dy] = F.at(0), l = Math.hypot(dx, dy) || 1; g.strokeStyle = cssv('--text'); g.lineWidth = 3; g.beginPath(); g.moveTo(sx - dy / l * 9, sy + dx / l * 9); g.lineTo(sx + dy / l * 9, sy - dx / l * 9); g.stroke();
    g.fillStyle = cssv('--muted'); g.font = '600 10px ' + cssv('--font'); g.textAlign = 'center'; const cx = W / 2, cy = H / 2;
    corn.forEach(([k, i]) => { const [x, y, ddx, ddy] = F.at(i / n), q = Math.hypot(ddx, ddy) || 1; let nx = -ddy / q, ny = ddx / q; if ((x + nx * 9 - cx) ** 2 + (y + ny * 9 - cy) ** 2 < (x - cx) ** 2 + (y - cy) ** 2) { nx = -nx; ny = -ny; } g.fillText(k, x + nx * 14, y + ny * 14 + 3.5); });
    base = snap(cv);
    [tg, tW, tH] = fitCanvas(tr, mobile() ? 330 : 380); drawTr();
  };
  const PL = 34, rowsH = () => [[0, .24], [.27, .66], [.7, .83], [.87, .97]].map(([a, b]) => [a * tH + 8, b * tH + 4]);
  const drawTr = () => {
    const X = f => PL + f * (tW - PL - 6), R = rowsH(); tg.clearRect(0, 0, tW, tH); tg.font = '600 10px ' + cssv('--font'); tg.lineJoin = 'round';
    const line = (vals, m, r, lo, hi, col, w = 1.6) => { tg.strokeStyle = col; tg.lineWidth = w; tg.beginPath(); for (let i = 0; i < m; i++) { const x = X(i / m), y = r[1] - (vals(i) - lo) / (hi - lo) * (r[1] - r[0]); i ? tg.lineTo(x, y) : tg.moveTo(x, y); } tg.stroke(); };
    tg.strokeStyle = cssv('--line'); tg.lineWidth = 1; corn.forEach(([k, i]) => { tg.beginPath(); tg.moveTo(X(i / n), R[0][0]); tg.lineTo(X(i / n), R[3][1]); tg.stroke(); });
    tg.fillStyle = cssv('--muted'); tg.textAlign = 'left'; [['GAP', 0], ['KM/H', 1], ['THR', 2], ['BRK', 3]].forEach(([t, i]) => tg.fillText(t, 0, R[i][0] + 8));
    const mx = Math.max(.05, ...delta.map(Math.abs)); tg.strokeStyle = cssv('--grey'); const mid = (R[0][0] + R[0][1]) / 2; tg.beginPath(); tg.moveTo(PL, mid); tg.lineTo(tW - 6, mid); tg.stroke();
    line(i => -delta[i], n + 1, R[0], -mx, mx, cssv('--text'), 2.2); tg.fillText('±' + mx.toFixed(2), 0, R[0][0] + 21);
    line(i => B.v[i], B.n, R[1], 40, 360, cb); line(i => A.v[i], A.n, R[1], 40, 360, ca, 2);
    line(i => B.thr[i], B.n, R[2], 0, 100, cb, 1.3); line(i => A.thr[i], A.n, R[2], 0, 100, ca, 1.5);
    const br = (L, y0, col) => { tg.fillStyle = col; for (let i = 0; i < L.n; i++) if (L.brk[i]) tg.fillRect(X(i / L.n), y0, (tW - PL - 6) / L.n + .6, 5); }; br(A, R[3][0], ca); br(B, R[3][0] + 8, cb);
    tg.fillStyle = cssv('--muted'); tg.textAlign = 'center'; let lx = -99; corn.forEach(([k, i]) => { const x = X(i / n); if (x - lx > 15) { tg.fillText(k, x, tH - 1); lx = x; } });
    tbase = snap(tr);
  };
  const pedal = (L, f, c, k) => { const i = Math.min(L.n - 1, Math.floor(f * L.n)); return '<div style="--c:' + c + '"><b>' + esc(k) + '</b><em>' + Math.round(lapAt(L, L.v, f)) + '<small> km/h</small></em><span class="gr">' + (L.gear[i] || 'N') + '</span><span class="pdl"><i style="width:' + Math.round(L.thr[i]) + '%;background:var(--good)"></i></span><span class="pdl"><i style="width:' + (L.brk[i] ? 100 : 0) + '%;background:var(--red)"></i></span></div>'; };
  const draw = t => {
    const fa = lapFracAt(A, t), fb = lapFracAt(B, t), lead = Math.max(fa, fb), d = lapTimeAt(B, Math.min(fa, fb)) - lapTimeAt(A, Math.min(fa, fb));
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(base, 0, 0); const r = cv.width / W; g.setTransform(r, 0, 0, r, 0, 0);
    [[fb, cb], [fa, ca]].forEach(([f, c]) => { for (let k = 1; k < 9; k++) { const [x, y] = F.at(Math.max(0, f - k * .0045)); g.globalAlpha = .3 * (1 - k / 9); g.fillStyle = c; g.beginPath(); g.arc(x, y, 6 - k * .5, 0, 7); g.fill(); } g.globalAlpha = 1; const [x, y] = F.at(f === 1 ? .99999 : f); g.fillStyle = c; g.strokeStyle = cssv('--card'); g.lineWidth = 2; g.beginPath(); g.arc(x, y, 7.5, 0, 7); g.fill(); g.stroke(); });
    $('#ghd').textContent = (Math.abs(d) < .0005 ? '' : '+') + Math.abs(d).toFixed(3); $('#ghw').textContent = Math.abs(d) < .0005 ? 'level' : (d > 0 ? na : nb) + ' ahead'; $('#ghd').style.color = Math.abs(d) < .0005 ? '' : d > 0 ? ca : cb;
    $('#ghg').innerHTML = pedal(A, fa, ca, na) + pedal(B, fb, cb, nb);
    tg.setTransform(1, 0, 0, 1, 0, 0); tg.clearRect(0, 0, tr.width, tr.height); tg.drawImage(tbase, 0, 0); tg.setTransform(r, 0, 0, r, 0, 0); const x = PL + lead * (tW - PL - 6); tg.strokeStyle = cssv('--text'); tg.lineWidth = 1.5; tg.beginPath(); tg.moveTo(x, 4); tg.lineTo(x, tH - 12); tg.stroke();
  };
  setup(); const pl = new Player({ el: $('#ghp'), T, rates: [.25, .5, 1, 2, 4], rate: 1, draw }); pl.draw();
  const scrub = e => { const b = tr.getBoundingClientRect(), f = Math.max(0, Math.min(1, (e.clientX - b.left - PL) / (tW - PL - 6))); pl.pause(); pl.seek(Math.min(lapTimeAt(A, f), lapTimeAt(B, f))); };
  tr.style.touchAction = 'pan-y'; tr.onpointerdown = e => { tr.setPointerCapture(e.pointerId); scrub(e); }; tr.onpointermove = e => { if (e.buttons || e.pressure > 0) scrub(e); };
  onLabResize(box, () => { setup(); pl.draw(); }); G.pl = pl;
  setChips([['ghbox', 'Laps'], ['trace', 'Traces'], ['zones', 'By corner']]);
}
/* two-sided bars around a centre line */
DRAW.divbar = function (s, W) {
  const it = s.items; if (!it.length) return '<div class="empty">No data for this chart</div>';
  const rh = s.rh || (mobile() ? 24 : 22), LW = s.labelW || 40, top = s.left ? 22 : 4, H = it.length * rh + top + 4, max = s.max || Math.max(...it.map(i => Math.abs(i.value)), 1e-6), cx = LW + (W - LW) / 2, half = (W - LW) / 2 - (s.valW || 44);
  let o = svgOpen(W, H); if (s.left) o += txt(cx - 8, 13, '‹ ' + s.left, { a: 'end', fill: s.cl, extra: ' font-weight="700"' }) + txt(cx + 8, 13, s.right + ' ›', { fill: s.cr, extra: ' font-weight="700"' });
  o += '<line class="ax" x1="' + cx + '" x2="' + cx + '" y1="' + top + '" y2="' + (H - 2) + '"/>';
  it.forEach((i, k) => { const y = top + k * rh, w = Math.max(1, Math.abs(i.value) / max * half), neg = i.value < 0; o += '<g class="hov"' + tipA(i.tip) + hrefA(i.href) + '><rect x="0" y="' + y + '" width="' + W + '" height="' + (rh - 2) + '" fill="transparent"/>' + txt(LW - 6, y + rh / 2 + 3, i.label, { a: 'end', cls: i.bold ? 'lbl-strong' : '' }) + '<rect x="' + (neg ? cx - w : cx).toFixed(1) + '" y="' + (y + 4) + '" width="' + w.toFixed(1) + '" height="' + (rh - 9) + '" rx="3" fill="' + i.color + '"/>' + txt(neg ? cx - w - 5 : cx + w + 5, y + rh / 2 + 3, s.fmt ? s.fmt(i.value, i) : i.value, { a: neg ? 'end' : 'start' }) + '</g>'; });
  return o + '</svg>';
};
