/* ===== Look: team themes, heroes, timing tower, podium, track art, count-ups ===== */

/* Team palettes: [primary, secondary, deep base]. Secondaries are chosen to read on light and dark backgrounds. */
const THEMES = {
  mercedes: ['#00D7B6', '#9AA4AA', '#04211E'], ferrari: ['#E8002D', '#FFCE00', '#2A0109'], red_bull: ['#3671C6', '#E3173E', '#0A1631'],
  mclaren: ['#FF8000', '#3FB8F0', '#1A1C20'], aston_martin: ['#229971', '#C7D300', '#05211A'], alpine: ['#0093CC', '#FF5FA8', '#061630'],
  williams: ['#1868DB', '#64C4FF', '#041A3C'], rb: ['#6692FF', '#E3173E', '#0C1434'], racing_bulls: ['#6692FF', '#E3173E', '#0C1434'],
  alphatauri: ['#4E7C9B', '#C8102E', '#0B1420'], toro_rosso: ['#2A55C8', '#E3173E', '#0A1430'], sauber: ['#52E252', '#2B6E2B', '#081A08'],
  kick_sauber: ['#52E252', '#2B6E2B', '#081A08'], alfa: ['#B12039', '#8A8F98', '#200508'], audi: ['#E8173B', '#A3A6AB', '#17181B'],
  haas: ['#B6BABD', '#E6002B', '#151619'], cadillac: ['#C9A86A', '#8A8F98', '#121212'], renault: ['#FFD800', '#1E2A3A', '#1C1800'],
  force_india: ['#F596C8', '#FF8000', '#1E1426'], racing_point: ['#F596C8', '#3C6FD8', '#1E1426'], lotus_f1: ['#C9A227', '#7A0F18', '#110E06'],
  brawn: ['#B8FD6E', '#4A5A3A', '#121510'], toyota: ['#CC0000', '#8A8F98', '#1E0B0B'], jordan: ['#F0C400', '#2C9A4B', '#1C1800'],
  benetton: ['#12A36E', '#2B5BD7', '#06200F'], minardi: ['#3A3A3A', '#FFC400', '#121212'], bar: ['#B9BCC0', '#E30613', '#16171A'],
  jaguar: ['#0B6B4A', '#C9A227', '#031A12'], tyrrell: ['#1F3E8F', '#4FA3E0', '#0A1430'], ligier: ['#2D5FAE', '#E8E2D0', '#0A1530'],
  arrows: ['#F27C00', '#111111', '#1C0F02'], stewart: ['#BDBDBD', '#1E6B3A', '#141414'], honda: ['#D0D0D0', '#CC0000', '#141414'],
  bmw_sauber: ['#6CA0DC', '#1E3B70', '#0E1A2A'], spyker: ['#F58220', '#222222', '#1C0F04'], super_aguri: ['#C04040', '#D0D0D0', '#1C0808'],
  lotus_racing: ['#2E6B3A', '#E8B800', '#0A1C0F'], team_lotus: ['#2E6B3A', '#E8B800', '#0A1C0F'], lotus: ['#2E6B3A', '#E8B800', '#0A1C0F'],
  virgin: ['#C00000', '#555555', '#1A0505'], marussia: ['#8B1A1A', '#555555', '#160606'], manor: ['#ED1C24', '#1E3A70', '#1A0606'],
  caterham: ['#2F7D32', '#E8B800', '#08180A'], hrt: ['#9C8A5A', '#8A2222', '#141210'], brabham: ['#1E5AA8', '#9AA4AA', '#0A1A33'],
  march: ['#D35400', '#1E1E1E', '#1C0C02'], prost: ['#1C3F94', '#9AA4AA', '#081230'], matra: ['#1E5AA8', '#C8102E', '#081A33'],
  cooper: ['#1E5A3A', '#9AA4AA', '#06180F'], brm: ['#1E5A3A', '#F58220', '#06180F'], vanwall: ['#1E5A3A', '#C9A227', '#06180F'],
  maserati: ['#B3122E', '#1E3A70', '#1C0408'], alfa_romeo: ['#B12039', '#8A8F98', '#200508'], wolf: ['#1E3A70', '#C9A227', '#081230'],
  shadow: ['#2A2A2A', '#C9A227', '#0E0E0E'], hesketh: ['#E8E8E8', '#C8102E', '#141414'], surtees: ['#C8102E', '#1E3A70', '#1C0408']
};
const hexRGB = h => { h = String(h).replace('#', ''); if (h.length === 3) h = h.split('').map(x => x + x).join(''); const n = parseInt(h, 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const rgbHex = a => '#' + a.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mixC = (a, b, t) => { const x = hexRGB(a), y = hexRGB(b); return rgbHex(x.map((v, i) => v + (y[i] - v) * t)); };
const lumC = h => { const [r, g, b] = hexRGB(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
function themeOf(id, y) {
  const e = eraOf(id, y === undefined ? ERA : y); if (e) return e;
  if (THEMES[id]) return THEMES[id];
  const p = baseTeamColour(id); return [p, mixC(p, '#8A8F98', .5), mixC(p, '#000000', .84)];
}
const inkOn = c => lumC(c) > .42 ? '#111' : '#fff';
function setTheme(id, y) {
  const r = document.documentElement.style, meta = document.querySelector('meta[name=theme-color]');
  const keys = ['--acc', '--acc2', '--acc-dark', '--acc-ink', '--acc-text-l', '--acc-text-d', '--acc2-ink'];
  if (!id) { keys.forEach(k => r.removeProperty(k)); if (meta) meta.content = '#1B1E24'; document.body.removeAttribute('data-team'); return; }
  const [a, b, d] = themeOf(id, y), L = lumC(a);
  r.setProperty('--acc', a); r.setProperty('--acc2', b); r.setProperty('--acc-dark', d);
  r.setProperty('--acc-ink', inkOn(a)); r.setProperty('--acc2-ink', inkOn(b));
  r.setProperty('--acc-text-l', L > .3 ? mixC(a, '#000000', L > .55 ? .55 : .38) : a);
  r.setProperty('--acc-text-d', L < .07 ? mixC(a, '#ffffff', .5) : a);
  if (meta) meta.content = d; document.body.dataset.team = id;
}

/* numbers that count up when they scroll into view */
const cnt = v => (typeof v === 'number' && Number.isInteger(v)) || /^\d{1,6}$/.test(String(v)) ? '<span data-count="' + v + '">' + v + '</span>' : v;
let cntIO = null;
function countUp(root = document) {
  const els = $$('[data-count]', root); if (!els.length) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const run = el => {
    const to = +el.dataset.count; if (!to) return; const t0 = performance.now(), dur = Math.min(1400, 500 + to * 6);
    const step = t => { const p = Math.max(0, Math.min(1, (t - t0) / dur)), e = 1 - Math.pow(1 - p, 3); el.textContent = Math.round(to * e); if (p < 1) requestAnimationFrame(step); };
    el.textContent = '0'; requestAnimationFrame(step);
  };
  cntIO = cntIO || new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { cntIO.unobserve(e.target); run(e.target); } }), { threshold: .4 });
  els.forEach(el => { if (el.dataset.cd) return; el.dataset.cd = 1; cntIO.observe(el); });
}

/* big themed hero for team, driver, race and track pages */
function xhero(o) {
  return '<div class="xhero' + (o.cls ? ' ' + o.cls : '') + '">' + (o.ghost ? '<div class="ghost">' + esc(o.ghost) + '</div>' : '') + (o.art || '') +
    (o.sw ? '<div class="swatches">' + o.sw.map(c => '<i style="background:' + c + '"></i>').join('') + '</div>' : '') +
    '<div class="eyebrow">' + o.eyebrow + '</div><h1>' + o.title + '</h1>' + (o.sub ? '<div class="hsub">' + o.sub + '</div>' : '') +
    (o.stats ? '<div class="hstats">' + o.stats.map(([v, l]) => '<div><b>' + cnt(v) + '</b><span>' + l + '</span></div>').join('') + '</div>' : '') + '</div>';
}

/* broadcast-style timing tower */
function tower(rows, o = {}) {
  const max = Math.max(...rows.map(r => r.v || 0), 1);
  return '<div class="tower' + (o.cls ? ' ' + o.cls : '') + '">' + (o.title ? '<div class="twh"><span>' + o.title + '</span>' + (o.right ? '<em>' + o.right + '</em>' : '') + '</div>' : '') +
    rows.map((r, i) => '<a class="twr' + (i < 3 ? ' top' : '') + (r.hide ? ' more' : '') + '" href="' + r.href + '" style="--tc:' + r.col + ';--p:' + Math.round((r.v || 0) / max * 100) + '%"><span class="tp">' + r.pos + '</span><span class="tb">' + (r.badge || '') + '</span><i></i><b>' + esc(r.code) + '</b><span class="tn">' + esc(r.name) + '</span><span class="tv">' + r.val + '</span>' + (o.gap === false ? '' : '<span class="tg">' + (r.gap || '') + '</span>') + '</a>').join('') +
    (rows.some(r => r.hide) ? '<button class="twmore" onclick="this.parentNode.classList.add(\'all\');tick()">Show all ' + rows.length + '</button>' : '') + '</div>';
}

/* stepped podium: P2, P1, P3 */
function podiumBlocks(R, extra) {
  const top = [R[1], R[0], R[2]].filter(Boolean);
  return '<div class="pblocks">' + top.map(x => {
    const p = +x.position, gap = p === 1 ? (x.Time?.time || '') : (x.Time?.time || x.status || '');
    return '<a class="pblk p' + p + '" href="#/driver/' + x.Driver.driverId + '" style="--tc:' + tc(x.Constructor) + ';--tink:' + inkOn(tc(x.Constructor)) + '"><div class="pd"><b>' + esc(dshort(x.Driver)) + '</b><span class="pn">' + esc(dname(x.Driver)) + '</span><span class="pt">' + esc(x.Constructor.name) + '</span>' + (gap ? '<span class="pg">' + esc(gap) + '</span>' : '') + '</div><div class="step"><span>' + p + '</span></div></a>';
  }).join('') + '</div>' + (extra || '');
}

/* circuit outline art (from tracks.json) */
function trackPathD(t) { return t.path.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join('') + 'Z'; }
function trackArt(t, o = {}) {
  if (!t || !t.path) return '';
  const pad = 40, d = trackPathD(t), vb = (-pad) + ' ' + (-pad) + ' ' + (t.w + 2 * pad) + ' ' + (t.h + 2 * pad), sw = o.sw || 14;
  let s = '<svg class="tart ' + (o.cls || '') + '" viewBox="' + vb + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">';
  if (o.glow) s += '<path d="' + d + '" fill="none" stroke="' + (o.glowCol || 'var(--acc)') + '" stroke-width="' + sw * 3 + '" stroke-linejoin="round" opacity=".25" filter="blur(6px)"/>';
  if (o.speed && t.sp) {
    t.path.forEach((p, i) => { const q = t.path[(i + 1) % t.path.length]; s += '<path d="M' + p[0] + ' ' + p[1] + 'L' + q[0] + ' ' + q[1] + '" stroke="' + spdCol((t.sp[i] + t.sp[(i + 1) % t.sp.length]) / 2) + '" stroke-width="' + sw + '" stroke-linecap="round"/>'; });
  } else s += '<path d="' + d + '" fill="none" stroke="' + (o.col || 'currentColor') + '" stroke-width="' + sw + '" stroke-linejoin="round" stroke-linecap="round"' + (o.draw ? ' class="tdraw" pathLength="1"' : '') + '/>';
  if (o.sf !== false && t.sf) s += '<circle cx="' + t.sf[0] + '" cy="' + t.sf[1] + '" r="' + sw * 1.1 + '" fill="var(--acc)" stroke="#fff" stroke-width="' + sw * .35 + '"/>';
  if (o.car && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const dur = Math.max(6, Math.min(14, (t.len || 5000) / 520));
    s += '<circle r="' + sw * .9 + '" fill="#fff" class="car"><animateMotion dur="' + dur.toFixed(1) + 's" repeatCount="indefinite" rotate="auto" path="' + d + '"/></circle>';
    s += '<circle r="' + sw * 2.2 + '" fill="var(--acc)" opacity=".35"><animateMotion dur="' + dur.toFixed(1) + 's" repeatCount="indefinite" path="' + d + '"/></circle>';
  }
  return s + '</svg>';
}

/* next-race hero with live countdown and lapping car */
function nextHero(nx) {
  if (!nx) return '';
  const d = raceDate(nx), t = typeof mapFor === 'function' && MAPS ? mapFor(nx.Circuit) : null, C = nx.Circuit;
  return '<a class="nexthero" href="' + raceHref(nx) + '"><div class="nh-art">' + trackArt(t, { car: true, glow: true, col: '#fff', sw: 12 }) + '</div><div class="nh-l">' +
    '<div class="eyebrow">' + icon('flag', '', 13) + ' Next race · Round ' + nx.round + '</div><h2>' + esc(nx.raceName) + '</h2><div class="nh-loc">' + esc(C.Location.locality) + ', ' + esc(C.Location.country) + '</div>' +
    '<div class="cdbox" id="cd" data-t="' + d.getTime() + '">' + ['days', 'hrs', 'min', 'sec'].map(u => '<div><b data-u="' + u + '">--</b><span>' + u + '</span></div>').join('') + '</div>' +
    '<div class="nh-when">' + DAY[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()] + (nx.time ? ', ' + fmtTime(d) + ' your time' : '') + '</div></div></a>';
}
function runCountdown() {
  clearInterval(cdTimer);
  const el = $('#cd'); if (!el) return; const t = +el.dataset.t;
  const upd = () => {
    if (!document.body.contains(el)) { clearInterval(cdTimer); return; }
    let s = Math.max(0, Math.floor((t - Date.now()) / 1000)); const v = { days: Math.floor(s / 86400) }; s %= 86400;
    v.hrs = Math.floor(s / 3600); s %= 3600; v.min = Math.floor(s / 60); v.sec = s % 60;
    $$('b[data-u]', el).forEach(b => { const n = String(v[b.dataset.u]).padStart(2, '0'); if (b.textContent !== n) { b.textContent = n; b.classList.remove('flip'); void b.offsetWidth; b.classList.add('flip'); } });
  };
  upd(); cdTimer = setInterval(upd, 1000);
}

/* livery card for a team */
function teamCard(C, o = {}) {
  const [a, b, d] = themeOf(C.constructorId);
  return '<a class="tcard" href="#/team/' + C.constructorId + '" style="--c:' + a + ';--c2:' + b + ';--d:' + d + ';--ci:' + inkOn(a) + '">' + (o.pos ? '<span class="tp">' + o.pos + '</span>' : '') +
    '<span class="tn"><b>' + esc(C.name) + '</b><span>' + esc(o.sub || C.nationality || '') + '</span>' + (o.drivers ? '<span class="drv">' + o.drivers + '</span>' : '') + '</span>' +
    (o.pts != null ? '<span class="tpts">' + o.pts + '<small>PTS</small></span>' : '') + (o.bar != null ? '<span class="tbar"><i style="width:' + o.bar + '%"></i></span>' : '') + '</a>';
}
