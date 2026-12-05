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
      o += '<path d="' + d + '" fill="none" stroke="' + se.color + '" stroke-width="' + w + '" stroke-linejoin="round" stroke-linecap="round"' + (se.dash ? ' stroke-dasharray="' + se.dash + '"' : '') + (se.op ? ' opacity="' + se.op + '"' : '') + '/>';
      if (se.dots !== false && pts.length <= 80) pts.forEach(p => o += '<circle cx="' + X(p[0]).toFixed(1) + '" cy="' + Y(p[1]).toFixed(1) + '" r="' + (pts.length > 16 ? 2.6 : mobile() ? 4.5 : 3.5) + '" fill="' + se.color + '" stroke="var(--card)" stroke-width="1.2"' + tipA(p[2]) + hrefA(p[3]) + '/>');
      if (s.endLabels && se.label !== false) { const p = pts[pts.length - 1]; ends.push({ y: Y(p[1]), t: se.label || se.name, c: se.color, bold: se.bold }); }
    });
    ends.sort((a, b) => a.y - b.y); for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < fs + 1) ends[i].y = ends[i - 1].y + fs + 1;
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
    const size = Math.min(200, W * .5), r = size / 2 - 4, ir = r * .62, cx = size / 2, cy = size / 2;
    const tot = sum(parts.map(p => p.value)); let a = -Math.PI / 2;
    const arc = (r1, r2, a0, a1) => { const big = a1 - a0 > Math.PI ? 1 : 0; const p = (rr, aa) => (cx + rr * Math.cos(aa)).toFixed(2) + ' ' + (cy + rr * Math.sin(aa)).toFixed(2); return 'M' + p(r1, a0) + 'A' + r1 + ' ' + r1 + ' 0 ' + big + ' 1 ' + p(r1, a1) + 'L' + p(r2, a1) + 'A' + r2 + ' ' + r2 + ' 0 ' + big + ' 0 ' + p(r2, a0) + 'Z'; };
    let o = '<div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">' + svgOpen(size, size);
    parts.forEach(p => { const a1 = a + (p.value / tot) * Math.PI * 2 - (parts.length > 1 ? .015 : 0); o += '<path d="' + arc(r, ir, a, Math.max(a + .001, a1 - 0.0001)) + '" fill="' + p.color + '"' + tipA(p.tip || (p.label + ': ' + p.value + ' (' + Math.round(p.value / tot * 100) + '%)')) + hrefA(p.href) + '/>'; a += (p.value / tot) * Math.PI * 2; });
    if (s.center != null) o += '<text x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle" class="lbl-strong" style="font-size:22px">' + esc(s.center) + '</text>' + (s.sub ? '<text x="' + cx + '" y="' + (cy + 22) + '" text-anchor="middle">' + esc(s.sub) + '</text>' : '');
    o += '</svg><div class="legend" style="flex-direction:column;flex:1;min-width:120px">' + parts.map(p => '<span><i style="--c:' + p.color + ';height:10px;width:10px;border-radius:3px"></i>' + esc(p.label) + ' <b style="color:var(--text)">' + p.value + '</b></span>').join('') + '</div></div>';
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
      for (let lon = -150; lon <= 180; lon += 30) o += '<line class="gl" x1="' + X(lon) + '" x2="' + X(lon) + '" y1="' + T + '" y2="' + B + '"/>';
      for (let lat = -60; lat <= 75; lat += 15) o += '<line class="' + (lat === 0 ? 'ax' : 'gl') + '" x1="' + L + '" x2="' + R + '" y1="' + Y(lat) + '" y2="' + Y(lat) + '"/>';
      (s.areas || []).forEach(a => o += txt(X(a[0]), Y(a[1]), a[2], { a: 'middle', extra: ' opacity=".55" style="font-size:' + (mobile() ? 11 : 12) + 'px;letter-spacing:.12em"' }));
    } else {
      niceTicks(s.yDom[0], s.yDom[1], 4).forEach(v => o += '<line class="gl" x1="' + L + '" x2="' + R + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/>' + txt(L - 5, Y(v) + 4, v, { a: 'end' }));
    }
    s.pts.slice().sort((a, b) => (a.bold ? 1 : 0) - (b.bold ? 1 : 0)).forEach(p => o += '<circle class="hov" cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="' + (p.r || 5) + '" fill="' + (p.color || 'var(--red)') + '" stroke="var(--card)" stroke-width="1.5"' + (p.op ? ' opacity="' + p.op + '"' : '') + tipA(p.tip) + hrefA(p.href) + '/>');
    return o + '</svg>';
  },
  heat(s, W) {
    const rows = s.rows; if (!rows.length) return '<div class="empty">No data for this chart</div>';
    const LW = mobile() ? 50 : 120, n = s.cols.length, cw = Math.max(mobile() ? 20 : 22, Math.min(36, (W - LW) / n)), rh = mobile() ? 22 : 20;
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
    try { b.innerHTML = DRAW[c.type](c.spec, W); } catch (e) { console.warn(e); b.innerHTML = '<div class="empty">Chart unavailable</div>'; }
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
