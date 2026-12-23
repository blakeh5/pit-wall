/* ===== Pit Wall charts: inline SVG, drawn at real container width ===== */
const CH = {}; let chN = 0;
function chart(type, spec, alt) {
  const id = 'c' + (++chN); CH[id] = { type, spec };
  return '<div class="chartbox" data-chart="' + id + '" role="img" aria-label="' + esc(alt || spec.alt || 'Chart') + '"></div>';
}
const scale = (d0, d1, r0, r1) => v => d1 === d0 ? (r0 + r1) / 2 : r0 + (v - d0) * (r1 - r0) / (d1 - d0);
function niceTicks(lo, hi, n = 5) {
  if (lo === hi) { hi = lo + 1; }
  const span = hi - lo, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => span / s <= n) || mag * 10;
  const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6)); return out;
}
const mobile = () => innerWidth < 600;
const tipA = t => t ? ' data-tip="' + esc(t) + '"' : '';
const hrefA = h => h ? ' data-href="' + esc(h) + '"' : '';
const svgOpen = (W, H) => '<svg class="chart" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">';
function txt(x, y, s, o = {}) { return '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '"' + (o.a ? ' text-anchor="' + o.a + '"' : '') + (o.cls ? ' class="' + o.cls + '"' : '') + (o.fill ? ' style="fill:' + o.fill + '"' : '') + (o.extra || '') + '>' + esc(s) + '</text>'; }

const DRAW = {
  line(s, W) {
    const fs = mobile() ? 13 : 11, H = s.h || (mobile() ? 260 : 300);
    const endW = s.endLabels ? (mobile() ? 46 : 70) : 10;
    const L = s.yW || (mobile() ? 40 : 46), R = W - endW, T = 10, B = H - 26;
    const all = s.series.flatMap(x => x.pts);
    if (!all.length) return '<div class="empty">No data for this chart</div>';
    const xs = all.map(p => p[0]), ys = all.map(p => p[1]).filter(v => v != null);
    const x0 = s.xMin ?? Math.min(...xs), x1 = s.xMax ?? Math.max(...xs);
    let y0 = s.yMin ?? Math.min(...ys), y1 = s.yMax ?? Math.max(...ys);
    if (s.pad) { const p = (y1 - y0) * s.pad || 1; y0 -= p; y1 += p; }
    const X = scale(x0, x1, L, R), Y = s.invert ? scale(y0, y1, T, B) : scale(y0, y1, B, T);
    let o = svgOpen(W, H);
    const yt = s.yTicks || niceTicks(y0, y1, mobile() ? 4 : 5);
    yt.forEach(v => { if (v < y0 - 1e-9 || v > y1 + 1e-9) return; o += '<line class="gl" x1="' + L + '" x2="' + R + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/>' + txt(L - 6, Y(v) + 4, s.yFmt ? s.yFmt(v) : v, { a: 'end' }); });
    o += '<line class="ax" x1="' + L + '" x2="' + R + '" y1="' + B + '" y2="' + B + '"/>';
    let xt = s.xTicks || niceTicks(x0, x1, mobile() ? 5 : 8).map(v => [v, String(v)]);
    const maxT = mobile() ? 6 : 12; if (xt.length > maxT) { const k = Math.ceil(xt.length / maxT); xt = xt.filter((_, i) => i % k === 0); }
    xt.forEach(([v, l]) => o += txt(X(v), B + 17, l, { a: 'middle' }));
    if (s.yLabel) o += txt(L, T + 2, s.yLabel, { extra: ' dy="-2" style="font-size:' + (fs - 1) + 'px"' });
    const order = s.series.slice().sort((a, b) => (a.bold ? 1 : 0) - (b.bold ? 1 : 0));
    const ends = [];
    order.forEach(se => {
      const pts = se.pts.filter(p => p[1] != null); if (!pts.length) return;
      let d = '', pen = false; se.pts.forEach(p => { if (p[1] == null) { pen = false; return; } d += (pen ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1); pen = true; });
      const w = se.w || (se.bold ? 3 : 2);
      o += '<path' + (se.dash ? '' : ' class="draw" pathLength="1"') + ' d="' + d + '" fill="none" stroke="' + se.color + '" stroke-width="' + w + '" stroke-linejoin="round" stroke-linecap="round"' + (se.dash ? ' stroke-dasharray="' + se.dash + '"' : '') + (se.op ? ' opacity="' + se.op + '"' : '') + '/>';
      if (se.dots !== false && pts.length <= 80) pts.forEach(p => o += '<circle cx="' + X(p[0]).toFixed(1) + '" cy="' + Y(p[1]).toFixed(1) + '" r="' + (pts.length > 16 ? 2.6 : mobile() ? 4.5 : 3.5) + '" fill="' + se.color + '" stroke="var(--card)" stroke-width="1.2"' + tipA(p[2]) + hrefA(p[3]) + '/>');
      if (s.endLabels && se.label !== false) { const p = pts[pts.length - 1]; ends.push({ y: Y(p[1]), t: se.label || se.name, c: se.color, bold: se.bold }); }
    });
    ends.sort((a, b) => a.y - b.y); for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < fs + 1) ends[i].y = ends[i - 1].y + fs + 1;
    if (ends.length && ends[ends.length - 1].y > B) { ends[ends.length - 1].y = B; for (let i = ends.length - 2; i >= 0; i--) if (ends[i + 1].y - ends[i].y < fs + 1) ends[i].y = ends[i + 1].y - fs - 1; }
    ends.forEach(e => o += txt(R + 6, e.y + 4, e.t, { fill: e.c, extra: e.bold ? ' font-weight="700"' : '' }));
    return o + '</svg>';
  },
  hbar(s, W) {
    const items = s.items; if (!items.length) return '<div class="empty">No data for this chart</div>';
    const rh = mobile() ? 28 : 24, LW = Math.min(s.labelW || 170, Math.max(92, W * .34)), VW = s.valW || 56;
    const H = items.length * rh + 6, max = s.max ?? Math.max(...items.map(i => Math.abs(i.value)), 1);
    const X = scale(0, max, 0, W - LW - VW - 8);
    let o = svgOpen(W, H);
    items.forEach((it, i) => {
      const y = i * rh + 3, bw = Math.max(2, X(Math.abs(it.value)));
      o += '<g class="hov"' + tipA(it.tip) + hrefA(it.href) + '>';
      o += '<rect x="0" y="' + y + '" width="' + W + '" height="' + (rh - 2) + '" fill="transparent"/>';
      o += txt(LW - 8, y + rh / 2 + 3, it.label, { a: 'end', cls: it.bold ? 'lbl-strong' : '' });
      o += '<rect x="' + LW + '" y="' + (y + (it.thin ? 7 : 4)) + '" width="' + bw.toFixed(1) + '" height="' + (rh - (it.thin ? 15 : 9)) + '" rx="3" fill="' + (it.color || 'var(--red)') + '"/>';
      o += txt(LW + bw + 6, y + rh / 2 + 3, s.fmt ? s.fmt(it.value, it) : it.value, { cls: 'lbl-strong' });
      o += '</g>';
    });
    return o + '</svg>';
  },
  vbar(s, W) {
    const items = s.items; if (!items.length) return '<div class="empty">No data for this chart</div>';
    const H = s.h || (mobile() ? 220 : 240), L = mobile() ? 36 : 42, R = W - 6, T = 14, B = H - 24;
    const vals = items.map(i => i.value), hi = Math.max(0, ...vals, s.yMax || 0), lo = Math.min(0, ...vals);
    const Y = scale(lo, hi === lo ? lo + 1 : hi, B, T), bw = (R - L) / items.length;
    let o = svgOpen(W, H);
    niceTicks(lo, hi, 4).forEach(v => o += '<line class="gl" x1="' + L + '" x2="' + R + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/>' + txt(L - 5, Y(v) + 4, s.yFmt ? s.yFmt(v) : v, { a: 'end' }));
    o += '<line class="ax" x1="' + L + '" x2="' + R + '" y1="' + Y(0) + '" y2="' + Y(0) + '"/>';
    const every = Math.ceil(items.length / (mobile() ? 7 : 16));
    items.forEach((it, i) => {
      const x = L + i * bw, y = Math.min(Y(0), Y(it.value)), h = Math.max(1, Math.abs(Y(it.value) - Y(0)));
      const pad = Math.min(bw * .18, 6) + (it.thin ? bw * .12 : 0);
      o += '<g class="hov"' + tipA(it.tip) + hrefA(it.href) + '><rect x="' + x + '" y="' + T + '" width="' + bw + '" height="' + (B - T) + '" fill="transparent"/>';
      o += '<rect x="' + (x + pad).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + Math.max(1, bw - pad * 2).toFixed(1) + '" height="' + h.toFixed(1) + '" rx="2" fill="' + (it.color || 'var(--red)') + '"/></g>';
      if (i % every === 0) o += txt(x + bw / 2, B + 16, it.label, { a: 'middle' });
    });
    return o + '</svg>';
  },
  donut(s, W) {
    const parts = s.parts.filter(p => p.value > 0); if (!parts.length) return '<div class="empty">No data for this chart</div>';
    /* optional outer ring: the comparison group, same labels, drawn paler around the subject */
    const ring = s.ring ? s.ring.filter(p => p.value > 0) : null, rtot = ring ? sum(ring.map(p => p.value)) : 0;
    const size = Math.min(200, W * .5), R0 = size / 2 - 4, r = ring && rtot ? R0 * .8 : R0, ir = r * .62, cx = size / 2, cy = size / 2;
    const tot = sum(parts.map(p => p.value)); let a = -Math.PI / 2;
    const arc = (r1, r2, a0, a1) => { const big = a1 - a0 > Math.PI ? 1 : 0; const p = (rr, aa) => (cx + rr * Math.cos(aa)).toFixed(2) + ' ' + (cy + rr * Math.sin(aa)).toFixed(2); return 'M' + p(r1, a0) + 'A' + r1 + ' ' + r1 + ' 0 ' + big + ' 1 ' + p(r1, a1) + 'L' + p(r2, a1) + 'A' + r2 + ' ' + r2 + ' 0 ' + big + ' 0 ' + p(r2, a0) + 'Z'; };
    let o = '<div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">' + svgOpen(size, size);
    parts.forEach(p => { const a1 = a + (p.value / tot) * Math.PI * 2 - (parts.length > 1 ? .015 : 0); o += '<path d="' + arc(r, ir, a, Math.max(a + .001, a1 - 0.0001)) + '" fill="' + p.color + '"' + tipA(p.tip || (p.label + ': ' + p.value + ' (' + Math.round(p.value / tot * 100) + '%)')) + hrefA(p.href) + '/>'; a += (p.value / tot) * Math.PI * 2; });
    if (s.center != null) o += '<text x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle" class="lbl-strong" style="font-size:22px">' + esc(s.center) + '</text>' + (s.sub ? '<text x="' + cx + '" y="' + (cy + 22) + '" text-anchor="middle">' + esc(s.sub) + '</text>' : '');
    if (ring && rtot) { let b = -Math.PI / 2; ring.forEach(p => { const b1 = b + (p.value / rtot) * Math.PI * 2 - (ring.length > 1 ? .012 : 0); o += '<path d="' + arc(R0, r + 3, b, Math.max(b + .001, b1 - 0.0001)) + '" fill="' + p.color + '" opacity=".45"' + tipA((s.ringLabel ? s.ringLabel + ', ' : '') + p.label + ': ' + Math.round(p.value / rtot * 100) + '%') + '/>'; b += (p.value / rtot) * Math.PI * 2; }); }
    const rpct = l => { if (!ring || !rtot) return ''; const p = ring.find(x => x.label === l); return ' <small>· ' + Math.round((p ? p.value : 0) / rtot * 100) + '%' + (s.ringLabel ? ' ' + esc(s.ringLabel) : '') + '</small>'; };
    o += '</svg><div class="legend" style="flex-direction:column;flex:1;min-width:120px">' + parts.map(p => '<span><i style="--c:' + p.color + ';height:10px;width:10px;border-radius:3px"></i>' + esc(p.label) + ' <b style="color:var(--text)">' + p.value + '</b> ' + Math.round(p.value / tot * 100) + '%' + rpct(p.label) + '</span>').join('') + '</div></div>';
    return o;
  },
  dumbbell(s, W) {
    const rows = s.rows; if (!rows.length) return '<div class="empty">No data for this chart</div>';
    const rh = mobile() ? 26 : 22, LW = Math.min(150, Math.max(80, W * .3)), R = W - 34, H = rows.length * rh + 26;
    const X = scale(s.min, s.max, LW, R);
    let o = svgOpen(W, H);
    niceTicks(s.min, s.max, mobile() ? 4 : 8).forEach(v => o += '<line class="gl" x1="' + X(v) + '" x2="' + X(v) + '" y1="4" y2="' + (H - 20) + '"/>' + txt(X(v), H - 6, s.tfmt ? s.tfmt(v) : v, { a: 'middle' }));
    rows.forEach((r, i) => {
      const y = i * rh + rh / 2 + 4;
      if (r.a == null || r.b == null) { o += txt(LW - 8, y + 4, r.label, { a: 'end' }) + (r.b == null ? '' : '<circle cx="' + X(r.b) + '" cy="' + y + '" r="5" fill="var(--cmp)"/>'); return; }
      const good = s.lowerBetter ? r.b < r.a : r.b > r.a, col = r.a === r.b ? 'var(--grey)' : good ? 'var(--good)' : 'var(--red)';
      o += '<g' + tipA(r.tip) + hrefA(r.href) + '><rect x="0" y="' + (y - rh / 2) + '" width="' + W + '" height="' + rh + '" fill="transparent"/>' + txt(LW - 8, y + 4, r.label, { a: 'end', cls: r.bold ? 'lbl-strong' : '' });
      o += '<line x1="' + X(r.a) + '" x2="' + X(r.b) + '" y1="' + y + '" y2="' + y + '" stroke="' + col + '" stroke-width="3" opacity=".55"/>';
      o += '<circle cx="' + X(r.a) + '" cy="' + y + '" r="4.5" fill="var(--cmp)"/><circle cx="' + X(r.b) + '" cy="' + y + '" r="5.5" fill="' + col + '"/>';
      if (r.note) o += txt(R + 6, y + 4, r.note, { fill: col, extra: ' font-weight="700"' });
      o += '</g>';
    });
    return o + '</svg>';
  },
  scatter(s, W) {
    const H = s.h || Math.round(W * (s.ratio || .5)), L = s.geo ? 4 : 40, R = W - 6, T = 6, B = H - (s.geo ? 6 : 22);
    const X = scale(s.xDom[0], s.xDom[1], L, R), Y = scale(s.yDom[0], s.yDom[1], B, T);
    let o = svgOpen(W, H);
    if (s.geo) {
      o += '<rect x="' + L + '" y="' + T + '" width="' + (R - L) + '" height="' + (B - T) + '" rx="10" fill="var(--card2)"/>';
      o += '<clipPath id="wclip"><rect x="' + L + '" y="' + T + '" width="' + (R - L) + '" height="' + (B - T) + '" rx="10"/></clipPath><path d="' + worldPath(X, Y) + '" clip-path="url(#wclip)" class="land"/>';
      for (let lon = -150; lon <= 180; lon += 30) o += '<line class="gl" x1="' + X(lon) + '" x2="' + X(lon) + '" y1="' + T + '" y2="' + B + '"/>';
      for (let lat = -60; lat <= 75; lat += 15) o += '<line class="' + (lat === 0 ? 'ax' : 'gl') + '" x1="' + L + '" x2="' + R + '" y1="' + Y(lat) + '" y2="' + Y(lat) + '"/>';
      (s.areas || []).forEach(a => o += txt(X(a[0]), Y(a[1]), a[2], { a: 'middle', extra: ' opacity=".55" style="font-size:' + (mobile() ? 11 : 12) + 'px;letter-spacing:.12em"' }));
    } else {
      niceTicks(s.yDom[0], s.yDom[1], 4).forEach(v => o += '<line class="gl" x1="' + L + '" x2="' + R + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/>' + txt(L - 5, Y(v) + 4, v, { a: 'end' }));
    }
    if (!s.geo && s.xTicks) s.xTicks.forEach(v => o += txt(X(v), H - 6, v, { a: 'middle' }));
    if (!s.geo && s.zero) o += '<line class="ax" x1="' + L + '" x2="' + R + '" y1="' + Y(0) + '" y2="' + Y(0) + '"/>';
    if (s.line) o += '<line x1="' + X(s.line[0][0]) + '" y1="' + Y(s.line[0][1]) + '" x2="' + X(s.line[1][0]) + '" y2="' + Y(s.line[1][1]) + '" stroke="var(--red)" stroke-width="2" stroke-dasharray="5 4" opacity=".8"/>';
    s.pts.slice().sort((a, b) => (a.bold ? 1 : 0) - (b.bold ? 1 : 0)).forEach(p => o += '<circle class="hov" cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="' + (p.r || 5) + '" fill="' + (p.color || 'var(--red)') + '" stroke="var(--card)" stroke-width="1.5"' + (p.op ? ' opacity="' + p.op + '"' : '') + tipA(p.tip) + hrefA(p.href) + '/>');
    return o + '</svg>';
  },
  heat(s, W) {
    const rows = s.rows; if (!rows.length) return '<div class="empty">No data for this chart</div>';
    const LW = s.labelW || (mobile() ? 50 : 120), n = s.cols.length, cw = s.cw || Math.max(mobile() ? 20 : 22, Math.min(36, (W - LW) / n)), rh = mobile() ? 22 : 20;
    const Wd = LW + n * cw + 4, H = rows.length * rh + 22;
    let o = '<div style="overflow-x:auto">' + svgOpen(Wd, H).replace('class="chart"', 'class="chart heat"');
    s.cols.forEach((c, j) => o += txt(LW + j * cw + cw / 2, 13, c, { a: 'middle', extra: ' style="font-size:10px"' }));
    rows.forEach((r, i) => {
      const y = 20 + i * rh;
      o += '<g' + hrefA(r.href) + '>' + txt(LW - 6, y + rh / 2 + 4, mobile() ? (r.short || r.label) : r.label, { a: 'end' }) + '</g>';
      r.cells.forEach((c, j) => { if (!c) return; o += '<g' + tipA(c.tip) + hrefA(c.href) + '><rect x="' + (LW + j * cw + 1) + '" y="' + (y + 1) + '" width="' + (cw - 2) + '" height="' + (rh - 2) + '" rx="3" fill="' + c.color + '"/>' + (c.text != null ? txt(LW + j * cw + cw / 2, y + rh / 2 + 4, c.text, { a: 'middle', fill: c.tc || '#fff', extra: ' style="font-size:10px;font-weight:700"' }) : '') + '</g>'; });
    });
    return o + '</svg></div>';
  },
  stints(s, W) {
    const rows = s.rows; if (!rows.length) return '<div class="empty">No data for this chart</div>';
    const LW = s.labelW || (mobile() ? 44 : 60), R = W - 6, rh = mobile() ? 22 : 20, H = rows.length * rh + 24, X = scale(s.min || 0, s.max, LW, R);
    let o = svgOpen(W, H);
    niceTicks(s.min || 0, s.max, mobile() ? 4 : 8).filter(v => Number.isInteger(v)).forEach(v => o += '<line class="gl" x1="' + X(v) + '" x2="' + X(v) + '" y1="2" y2="' + (H - 20) + '"/>' + txt(X(v), H - 5, v, { a: 'middle' }));
    rows.forEach((r, i) => {
      const y = i * rh + 2;
      o += txt(LW - 6, y + rh / 2 + 4, r.label, { a: 'end', fill: r.color, extra: ' font-weight="700"' });
      r.segs.forEach(g => o += '<rect x="' + X(g.from).toFixed(1) + '" y="' + (y + 3) + '" width="' + Math.max(1, X(g.to) - X(g.from) - 1.5).toFixed(1) + '" height="' + (rh - 6) + '" rx="4" fill="' + g.color + '" stroke="var(--line)"' + tipA(g.tip) + '/>');
    });
    return o + '</svg>';
  }
};
function sparkSVG(vals, color = 'var(--red)', dots = true) {
  const v = vals.filter(x => x != null); if (v.length < 2) return '';
  const W = 120, H = 34, lo = Math.min(...v), hi = Math.max(...v), X = scale(0, v.length - 1, 2, W - 2), Y = scale(lo, hi === lo ? lo + 1 : hi, H - 3, 3);
  let o = '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">';
  if (dots) v.forEach((x, i) => o += '<circle cx="' + X(i) + '" cy="' + Y(x) + '" r="1.6" fill="' + color + '" opacity=".25"/>');
  o += '<path d="' + v.map((x, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(x).toFixed(1)).join('') + '" fill="none" stroke="' + color + '" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>';
  return o;
}
const lastW = new WeakMap();
function drawCharts(root = document) {
  $$('.chartbox', root).forEach(b => {
    const c = CH[b.dataset.chart]; if (!c) return;
    const W = Math.floor(b.clientWidth) || 320; if (lastW.get(b) === W && b.firstChild) return;
    lastW.set(b, W);
    try { b.innerHTML = DRAW[c.type](c.spec, W); const sv = b.firstElementChild; if (sv && sv.classList) sv.classList.add('t-' + c.type); if (b.dataset.done) b.classList.add('noani'); b.dataset.done = 1; } catch (e) { console.warn(e); b.innerHTML = '<div class="empty">Chart unavailable</div>'; }
  });
}
let rsT; addEventListener('resize', () => { clearTimeout(rsT); rsT = setTimeout(() => drawCharts(), 150); });
function legend(items) { return '<div class="legend">' + items.map(([l, c]) => '<span><i style="--c:' + c + '"></i>' + esc(l) + '</span>').join('') + '</div>'; }
/* Finishing-position colour scale (red-to-green style, with grey for non-finishes) */
function posColour(p, finished = true) {
  if (!finished || !p) return '#8A8F98';
  if (p === 1) return '#C9A227'; if (p === 2) return '#9AA3AD'; if (p === 3) return '#B0703C';
  if (p <= 10) return 'hsl(' + (150 - (p - 4) * 6) + ',48%,40%)';
  return 'hsl(' + Math.max(0, 25 - (p - 11)) + ',45%,' + (48 - Math.min(14, p - 11)) + '%)';
}
/* Track map: outline, start line, direction arrow, official corner numbers, corner-name labels */
/* corner-speed and gear colour scales (fixed ranges so colours mean the same thing on every circuit) */
const SPD_STOPS = [[50, [214, 63, 52]], [130, [240, 150, 50]], [210, [244, 200, 66]], [330, [58, 164, 98]]];
function spdCol(v) {
  if (v == null) return '#999'; const S = SPD_STOPS; if (v <= S[0][0]) return 'rgb(' + S[0][1] + ')'; if (v >= S[S.length - 1][0]) return 'rgb(' + S[S.length - 1][1] + ')';
  for (let i = 1; i < S.length; i++) if (v <= S[i][0]) { const f = (v - S[i - 1][0]) / (S[i][0] - S[i - 1][0]); return 'rgb(' + S[i][1].map((c, k) => Math.round(S[i - 1][1][k] + (c - S[i - 1][1][k]) * f)).join(',') + ')'; }
}
const GEAR_COLS = ['#f6e34b', '#c7dc3c', '#84cc52', '#38b37a', '#1f98a0', '#2b78a8', '#3e53a0', '#5a2d82'];
const gearCol = g => GEAR_COLS[Math.max(0, Math.min(7, Math.round(g) - 1))];
const darkFill = c => { const m = c.match(/\d+/g); if (c[0] === '#') { const n = parseInt(c.slice(1), 16); return ((n >> 16) * .3 + ((n >> 8) & 255) * .59 + (n & 255) * .11) < 130; } return m ? (m[0] * .3 + m[1] * .59 + m[2] * .11) < 130 : false; };
/* qualifying gap map: cars laid out along a straight, spaced by gap to pole */
DRAW.qgap = function (s, W) {
  const items = s.items, n = items.length; if (!n) return '<div class="empty">No qualifying times</div>';
  const mob = mobile(), top = 26, rowMin = mob ? 20 : 21, H0 = Math.max(320, n * 22), max = Math.max(...items.map(i => i.gap), .001);
  const Y = g => top + g / max * H0, cx = W / 2, lane = mob ? 40 : 56, pw = mob ? 92 : 112, ph = 18;
  const side = [[], []]; items.forEach((it, i) => side[i % 2].push({ it, y: Y(it.gap), i }));
  let lastY = top + H0;
  side.forEach(a => { let last = -1e9; a.forEach(o => { o.ly = Math.max(o.y, last + rowMin); last = o.ly; lastY = Math.max(lastY, o.ly); }); });
  const H = lastY + 28;
  let o = svgOpen(W, H).replace('class="chart"', 'class="chart qgap"');
  o += '<rect x="' + (cx - lane / 2) + '" y="' + (top - 12) + '" width="' + lane + '" height="' + (H - top - 6) + '" rx="8" fill="var(--card2)" stroke="var(--line)"/>';
  niceTicks(0, max, 6).filter(v => v > 0 && v <= max).forEach(v => o += '<line class="gl" x1="4" x2="' + (W - 4) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/>' + txt(4, Y(v) - 3, '+' + v.toFixed(1) + 's', { extra: ' style="font-size:10px" opacity=".6"' }));
  o += txt(cx, top - 16, 'POLE', { a: 'middle', fill: 'var(--red)', extra: ' style="font-size:10px;font-weight:800;letter-spacing:.1em"' });
  side.forEach((a, si) => a.forEach(({ it, y, ly, i }) => {
    const left = si === 0, slot = cx + (left ? -1 : 1) * lane / 4, edge = cx + (left ? -1 : 1) * lane / 2, px = left ? cx - lane / 2 - 12 - pw : cx + lane / 2 + 12;
    const nearX = left ? px + pw : px;
    o += '<g' + tipA(it.tip) + hrefA(it.href) + '><line x1="' + slot + '" y1="' + y.toFixed(1) + '" x2="' + edge + '" y2="' + y.toFixed(1) + '" stroke="' + it.color + '" stroke-width="1.5" opacity=".7"/>' +
      '<polyline points="' + edge + ',' + y.toFixed(1) + ' ' + (nearX + (left ? 10 : -10)) + ',' + ly.toFixed(1) + ' ' + nearX + ',' + ly.toFixed(1) + '" fill="none" stroke="var(--muted)" stroke-width="1" opacity=".6"/>' +
      '<rect x="' + (slot - 5) + '" y="' + (y - 10).toFixed(1) + '" width="10" height="20" rx="3" fill="' + it.color + '" stroke="var(--card)" stroke-width="1.5"/>' +
      '<rect x="' + px + '" y="' + (ly - ph / 2).toFixed(1) + '" width="' + pw + '" height="' + ph + '" rx="5" fill="' + (i ? 'var(--card)' : 'var(--red)') + '" stroke="var(--line)"/>' +
      '<rect x="' + (left ? px + pw - 4 : px) + '" y="' + (ly - ph / 2).toFixed(1) + '" width="4" height="' + ph + '" rx="2" fill="' + it.color + '"/>' +
      txt(left ? px + 8 : px + 10, ly + 4, it.code, { fill: i ? 'var(--text)' : '#fff', extra: ' style="font-size:11px;font-weight:800;letter-spacing:.04em"' }) +
      txt(left ? px + pw - 9 : px + pw - 7, ly + 4, it.text, { a: 'end', fill: i ? 'var(--muted)' : '#fff', extra: ' style="font-size:11px;font-variant-numeric:tabular-nums"' }) + '</g>';
  }));
  return o + '</svg>';
};
DRAW.trackmap = function (s, W) {
  const t = s.track, m = mobile(), pad = m ? 26 : 56, Hmax = s.hmax || (m ? 460 : 560);
  const k = Math.min((W - 2 * pad) / t.w, (Hmax - 2 * pad) / t.h);
  const H = Math.round(t.h * k + 2 * pad), ox = (W - t.w * k) / 2, oy = pad;
  const P = (x, y) => [ox + x * k, oy + y * k];
  const d = t.path.map((p, i) => (i ? 'L' : 'M') + P(p[0], p[1]).map(v => v.toFixed(1)).join(' ')).join('') + 'Z';
  let o = svgOpen(W, H).replace('class="chart"', 'class="chart trackmap"');
  o += '<path d="' + d + '" fill="none" stroke="var(--line)" stroke-width="' + (m ? 11 : 14) + '" stroke-linejoin="round" stroke-linecap="round"/>';
  const layer = s.layer || 'name', paint = (layer === 'spd' || layer === 'gear') && t.sp && t.gr, metric = s.metric || 'v', pv = layer === 'gear' ? gearCol : spdCol;
  if (paint) {
    const vals = layer === 'gear' ? t.gr : t.sp; let defs = '', segs = '';
    t.path.forEach((p, i) => { const j = (i + 1) % t.path.length, q = t.path[j], [x1, y1] = P(p[0], p[1]), [x2, y2] = P(q[0], q[1]);
      defs += '<linearGradient id="tg' + i + '" gradientUnits="userSpaceOnUse" x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '"><stop offset="0" stop-color="' + pv(vals[i]) + '"/><stop offset="1" stop-color="' + pv(vals[j]) + '"/></linearGradient>';
      segs += '<path d="M' + x1.toFixed(1) + ' ' + y1.toFixed(1) + 'L' + x2.toFixed(1) + ' ' + y2.toFixed(1) + '" stroke="url(#tg' + i + ')"' + tipA(layer === 'gear' ? 'Gear ' + vals[i] + '\u2013' + vals[j] : vals[i] + '\u2013' + vals[j] + ' km/h along this stretch') + '/>'; });
    o += '<defs>' + defs + '</defs><g fill="none" stroke-width="' + (m ? 6 : 8) + '" stroke-linecap="round" stroke-linejoin="round">' + segs + '</g>';
  } else o += '<path d="' + d + '" fill="none" stroke="var(--text)" stroke-width="' + (m ? 4 : 5) + '" stroke-linejoin="round" stroke-linecap="round"/>';
  /* start / finish line and direction arrow */
  const [sx, sy] = P(t.sf[0], t.sf[1]), dl = Math.hypot(t.dir[0], t.dir[1]) || 1, ux = t.dir[0] / dl, uy = t.dir[1] / dl, nx = -uy, ny = ux;
  o += '<line x1="' + (sx - nx * 11) + '" y1="' + (sy - ny * 11) + '" x2="' + (sx + nx * 11) + '" y2="' + (sy + ny * 11) + '" stroke="var(--red)" stroke-width="4" data-tip="Start / finish line"/>';
  const ax = sx + nx * 22 + ux * 6, ay = sy + ny * 22 + uy * 6;
  o += '<path d="M' + (ax - ux * 10) + ' ' + (ay - uy * 10) + 'L' + (ax + ux * 10) + ' ' + (ay + uy * 10) + 'M' + (ax + ux * 10 - ux * 6 + nx * 5) + ' ' + (ay + uy * 10 - uy * 6 + ny * 5) + 'L' + (ax + ux * 10) + ' ' + (ay + uy * 10) + 'L' + (ax + ux * 10 - ux * 6 - nx * 5) + ' ' + (ay + uy * 10 - uy * 6 - ny * 5) + '" fill="none" stroke="var(--red)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" data-tip="Race direction"/>';
  /* corner badges, pushed clear of the track */
  const r = m ? 9.5 : 10.5, boxes = [];
  const B = t.corners.map(c => {
    const [cx, cy] = P(c.x, c.y); let [bx, by] = P(c.lx, c.ly);
    let vx = bx - cx, vy = by - cy, vl = Math.hypot(vx, vy) || 1; vx /= vl; vy /= vl;
    const dist = Math.max(vl, r + 9); bx = cx + vx * dist; by = cy + vy * dist;
    boxes.push([bx - r, by - r, bx + r, by + r]);
    return { c, cx, cy, bx, by, vx, vy };
  });
  B.forEach(b => {
    const c = b.c, has = c.v != null, tip = 'Turn ' + c.n + (c.name ? ': ' + c.name : '') + (c.aka ? ' (also ' + c.aka + ')' : '') + ' · ' + c.d.toLocaleString() + ' m from the line' + (has ? ' · slowest point ' + c.v + ' km/h, average ' + c.a + ' km/h, gear ' + c.g + ' (average gear ' + c.ga.toFixed(1) + ')' : ''),
      fill = paint && has ? (layer === 'gear' ? gearCol(c.ga) : spdCol(c[metric])) : 'var(--card)', ink = paint && has ? (darkFill(fill) ? '#fff' : '#111') : 'var(--text)';
    o += '<g' + tipA(tip) + '><line x1="' + b.cx.toFixed(1) + '" y1="' + b.cy.toFixed(1) + '" x2="' + b.bx.toFixed(1) + '" y2="' + b.by.toFixed(1) + '" stroke="var(--grey)" stroke-width="1"/>' +
      '<circle cx="' + b.bx.toFixed(1) + '" cy="' + b.by.toFixed(1) + '" r="' + r + '" fill="' + fill + '" stroke="' + (paint ? 'var(--text)' : 'var(--red)') + '" stroke-width="1.6"/>' +
      '<text x="' + b.bx.toFixed(1) + '" y="' + (b.by + 3.8).toFixed(1) + '" text-anchor="middle" class="lbl-strong" style="font-size:' + (b.c.n.length > 2 ? 8.5 : 10.5) + 'px;fill:' + ink + '">' + esc(b.c.n) + '</text></g>';
  });
  /* corner-name labels: one per run of consecutive corners sharing a name, placed where they don't collide */
  if (layer === 'name' && s.names !== false) {
    const runs = []; B.forEach(b => { const last = runs[runs.length - 1]; if (b.c.name && last && last.name === b.c.name && last.items[last.items.length - 1] === B.indexOf(b) - 1) last.items.push(B.indexOf(b)); else if (b.c.name) runs.push({ name: b.c.name, items: [B.indexOf(b)] }); });
    const fs = m ? 9.5 : 11.5, cw = fs * .56, hit = (a, q) => a[0] < q[2] && a[2] > q[0] && a[1] < q[3] && a[3] > q[1];
    const dense = []; t.path.forEach((p, i) => { const q = t.path[(i + 1) % t.path.length], [x1, y1] = P(p[0], p[1]), [x2, y2] = P(q[0], q[1]), n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 5)); for (let j = 0; j < n; j++) dense.push([x1 + (x2 - x1) * j / n, y1 + (y2 - y1) * j / n]); });
    const near = (x1, y1, x2, y2) => dense.some(([px, py]) => px > x1 - 5 && px < x2 + 5 && py > y1 - 5 && py < y2 + 5);
    runs.forEach(run => {
      const it = run.items.map(i => B[i]);
      let mx = sum(it.map(b => b.bx)) / it.length, my = sum(it.map(b => b.by)) / it.length, vx = sum(it.map(b => b.vx)), vy = sum(it.map(b => b.vy)); const vl = Math.hypot(vx, vy) || 1; vx /= vl; vy /= vl;
      const w = run.name.length * cw, h = fs + 2;
      const cands = []; for (const dd of [r + 4, r + 14, r + 26, r + 40]) for (const a of [0, .45, -.45, .9, -.9, 1.35, -1.35, 1.8, -1.8, Math.PI]) cands.push([dd, a]);
      for (const [dd, rotA] of cands) {
        const ca = Math.cos(rotA), sa = Math.sin(rotA), ux2 = vx * ca - vy * sa, uy2 = vx * sa + vy * ca;
        const px = mx + ux2 * dd, py = my + uy2 * dd, anchor = ux2 > .35 ? 'start' : ux2 < -.35 ? 'end' : 'middle';
        let x1 = anchor === 'start' ? px : anchor === 'end' ? px - w : px - w / 2, y1 = py - h / 2 + (uy2 > .35 ? h * .4 : uy2 < -.35 ? -h * .4 : 0);
        if (x1 < 2 || x1 + w > W - 2 || y1 < 2 || y1 + h > H - 2) continue;
        const bb = [x1, y1, x1 + w, y1 + h];
        if (boxes.some(q => hit(bb, q)) || near(...bb)) continue;
        boxes.push(bb);
        o += '<text x="' + (anchor === 'start' ? x1 : anchor === 'end' ? x1 + w : x1 + w / 2).toFixed(1) + '" y="' + (y1 + h - 3).toFixed(1) + '" text-anchor="' + anchor + '" style="font-size:' + fs + 'px;fill:var(--muted);font-style:italic"' + tipA('Turn' + (it.length > 1 ? 's ' + it[0].c.n + '–' + it[it.length - 1].c.n : ' ' + it[0].c.n) + ': ' + run.name) + '>' + esc(run.name) + '</text>';
        run.placed = true; break;
      }
    });
    s.unplaced = runs.filter(r => !r.placed).length;
  }
  return o + '</svg>';
};
