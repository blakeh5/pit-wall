"""Build public/tracks.json: circuit outlines, official corner numbers and corner names.

Run with: python3 -I build_tracks.py <tracing_insights_root> <track_atlas_tracks.jsonl> <out.json>
<tracing_insights_root> holds folders ti2019, ti2020, ti2021, ti2025, ti2026 (TracingInsights season repos,
Apache-2.0) with each session's corners.json and one lap of *_tel.json checked out.
Corner names come from tobi/track-atlas (MIT; names from OpenStreetMap (ODbL) and
Lovely Sim Racing track data (CC BY-NC-SA 4.0)). Numbers and positions are F1's official ones.
"""
import json, math, os, re, sys, glob

ROOT, ATLAS, OUT = sys.argv[1], sys.argv[2], sys.argv[3]

# (season, Grand Prix folder) -> Jolpica circuitId(s). Latest season with each layout wins.
SOURCES = [
    ('2026', 'Australian Grand Prix', ['albert_park']), ('2026', 'Austrian Grand Prix', ['red_bull_ring']),
    ('2026', 'Azerbaijan Grand Prix', ['baku']), ('2026', 'Bahrain Grand Prix', ['bahrain']),
    ('2026', 'Barcelona Grand Prix', ['catalunya']), ('2026', 'Belgian Grand Prix', ['spa']),
    ('2026', 'British Grand Prix', ['silverstone']), ('2026', 'Canadian Grand Prix', ['villeneuve']),
    ('2026', 'Chinese Grand Prix', ['shanghai']), ('2026', 'Dutch Grand Prix', ['zandvoort']),
    ('2026', 'Hungarian Grand Prix', ['hungaroring']), ('2026', 'Italian Grand Prix', ['monza']),
    ('2026', 'Japanese Grand Prix', ['suzuka']), ('2026', 'Las Vegas Grand Prix', ['vegas']),
    ('2026', 'Mexico City Grand Prix', ['rodriguez']), ('2026', 'Miami Grand Prix', ['miami']),
    ('2026', 'Monaco Grand Prix', ['monaco']), ('2026', 'Qatar Grand Prix', ['losail']),
    ('2026', 'Singapore Grand Prix', ['marina_bay']), ('2026', 'Spanish Grand Prix', ['madring', 'madrid']),
    ('2026', 'São Paulo Grand Prix', ['interlagos']), ('2026', 'United States Grand Prix', ['americas']),
    ('2025', 'Abu Dhabi Grand Prix', ['yas_marina']), ('2025', 'Saudi Arabian Grand Prix', ['jeddah']),
    ('2025', 'Emilia Romagna Grand Prix', ['imola']),
    ('2021', 'French Grand Prix', ['ricard']), ('2021', 'Portuguese Grand Prix', ['portimao']),
    ('2021', 'Russian Grand Prix', ['sochi']), ('2021', 'Turkish Grand Prix', ['istanbul']),
    ('2020', 'Eifel Grand Prix', ['nurburgring']), ('2020', 'Tuscan Grand Prix', ['mugello']),
    ('2019', 'German Grand Prix', ['hockenheimring']),
]
ATLAS_SLUG = {
    'bahrain': 'bahrain', 'baku': 'baku', 'catalunya': 'barcelona', 'americas': 'circuit-of-the-americas',
    'hungaroring': 'hungaroring', 'imola': 'imola', 'interlagos': 'interlagos', 'jeddah': 'jeddah', 'vegas': 'las-vegas',
    'losail': 'losail', 'albert_park': 'melbourne', 'rodriguez': 'mexico-city', 'miami': 'miami', 'monaco': 'monaco',
    'villeneuve': 'montreal', 'monza': 'monza', 'mugello': 'mugello', 'ricard': 'paul-ricard', 'portimao': 'portimao',
    'red_bull_ring': 'red-bull-ring', 'shanghai': 'shanghai', 'silverstone': 'silverstone', 'marina_bay': 'singapore',
    'spa': 'spa-francorchamps', 'suzuka': 'suzuka', 'yas_marina': 'yas-marina', 'zandvoort': 'zandvoort',
}
GENERIC = {'chicane', 'hairpin', 'straight', 'kink'}
PLACEHOLDER = re.compile(r'^((t|turn|curva|virage|kurve)\s*\d+[a-z]?|chicane)$', re.I)

def rot(x, y, a):  # FastF1's rotate(): row vector times [[cos, sin], [-sin, cos]]
    c, s = math.cos(a), math.sin(a)
    return x * c - y * s, x * s + y * c

def rdp_loop(pts, eps):
    far = max(range(len(pts)), key=lambda i: (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2)
    return rdp(pts[:far + 1], eps)[:-1] + rdp(pts[far:], eps)

def rdp(pts, eps):
    if len(pts) < 3: return pts
    (x1, y1), (x2, y2) = pts[0], pts[-1]
    dx, dy = x2 - x1, y2 - y1; L = math.hypot(dx, dy) or 1e-9
    i, dmax = 0, -1
    for k in range(1, len(pts) - 1):
        d = abs(dy * pts[k][0] - dx * pts[k][1] + x2 * y1 - y2 * x1) / L
        if d > dmax: i, dmax = k, d
    if dmax > eps: return rdp(pts[:i + 1], eps)[:-1] + rdp(pts[i:], eps)
    return [pts[0], pts[-1]]

atlas = {}
for line in open(ATLAS, encoding='utf-8'):
    r = json.loads(line); atlas[r['slug']] = r

def atlas_names(cid, nums, letters, frac):
    """Map atlas corner names onto official corners: by turn number when the counts agree, else by lap fraction."""
    n_corners = len(nums)
    slug = ATLAS_SLUG.get(cid)
    if not slug or slug not in atlas: return {}, {}
    L = atlas[slug]['layouts'][0]
    items = [i for p in L['point_layers'] if p['kind'] == 'corners' for i in p['items']]
    by_number = len({n for n in nums}) == len(items)
    cand = []
    for it in items:
        lb = it.get('labels', {})
        off, drv = (lb.get('official') or '').strip(), (lb.get('driver') or '').strip()
        if PLACEHOLDER.match(drv): drv = ''
        if PLACEHOLDER.match(off): off = ''
        name = off if off and off.lower() not in GENERIC else (drv or off)
        if not name: continue
        if by_number:
            ks = [k for k in range(n_corners) if nums[k] == it.get('number') and not letters[k]]
            if not ks or abs(frac[ks[0]] - it['marker']) > 0.08: continue
            best = ks[0]
        else:
            best = min(range(n_corners), key=lambda k: abs(frac[k] - it['marker']))
            if abs(frac[best] - it['marker']) > 0.025: continue
        cand.append((best, name, off, drv))
    by_corner = {}
    for k, name, off, drv in cand:
        by_corner.setdefault(k, []).append((name, off, drv))
    names, alt = {}, {}
    for k, opts in by_corner.items():
        opts.sort(key=lambda o: (not o[1], len(o[0])))
        names[k] = opts[0][0]
        others = {o for o in (opts[0][1], opts[0][2]) if o and o != names[k] and o.lower() not in GENERIC}
        if others: alt[k] = sorted(others)[0]
    # A name repeated on corners that aren't next to each other is a data error: keep only official ones, else drop.
    groups = {}
    for k, opts in by_corner.items():
        if k not in names: continue
        for lab in {names[k]} | {o[2] for o in opts if o[2]}: groups.setdefault(lab, []).append(k)
    for nm, ks in groups.items():
        ks.sort()
        if ks[-1] - ks[0] + 1 == len(ks): continue
        keep = {k for k in ks if any(o[1] for o in by_corner[k])}
        if len(keep) == len(ks): keep = set()
        for k in ks:
            if k not in keep: names.pop(k, None); alt.pop(k, None)
    return names, alt

def best_lap(files, C):
    """Pick the lap trace that passes closest to every corner and closes on itself (no data drop-outs)."""
    best, bs = None, None
    for f in files:
        try:
            T = json.load(open(f, encoding='utf-8'))['tel']
            P = [(float(x), float(y)) for x, y in zip(T.get('x') or [], T.get('y') or []) if x not in (None, '') and y not in (None, '')]
            T['x'], T['y'] = [p[0] for p in P], [p[1] for p in P]
            T['distance'] = [float(v) for v in T.get('distance') or [] if v not in (None, '')]
        except Exception: continue
        if len(P) < 200: continue
        gap = max(math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) for i in range(1, len(P)))
        close = math.hypot(P[0][0] - P[-1][0], P[0][1] - P[-1][1])
        off = max([min(math.hypot(px - cx, py - cy) for px, py in P) for cx, cy in zip(C.get('X') or [], C.get('Y') or [])] or [0])
        score = off + close * .5 + max(0, gap - 600)
        if bs is None or score < bs: best, bs = T, score
    return best

def med(v):
    v = sorted(v); n = len(v)
    return None if not n else (v[n // 2] if n % 2 else (v[n // 2 - 1] + v[n // 2]) / 2)

def corner_stats(files, C, lap):
    """Per-corner apex speed / gear / average speed, plus first braking point, as medians over every usable lap."""
    ds = C.get('Distance') or []
    acc = [{'v': [], 'a': [], 'g': [], 'ga': [], 'in': [], 'out': []} for _ in ds]
    brk = []
    for f in files:
        try:
            T = json.load(open(f, encoding='utf-8'))['tel']
            D = [float(v) for v in T['distance']]; V = [float(v) for v in T['speed']]; G = [float(v) for v in T['gear']]; B = T.get('brake') or []
        except Exception: continue
        n = min(len(D), len(V), len(G))
        if n < 200 or abs(max(D[:n]) - lap) > lap * .03: continue
        sc = lap / max(D[:n]); D = [d * sc for d in D[:n]]  # telemetry distance is integrated speed, so it drifts; pin each lap to the reference length
        for k, dc in enumerate(ds):
            w = [i for i in range(n) if abs(D[i] - dc) <= 45]
            if len(w) < 3: continue
            i0 = min(w, key=lambda i: V[i])
            acc[k]['v'].append(V[i0]); acc[k]['g'].append(G[i0])
            acc[k]['a'].append(sum(V[i] for i in w) / len(w)); acc[k]['ga'].append(sum(G[i] for i in w) / len(w))
        if ds and B and len(B) >= n:  # start of the braking zone that leads into turn 1 (none if the corner is flat out)
            w = [i for i in range(n) if abs(D[i] - ds[0]) <= 45]
            if w:
                i = min(w, key=lambda i: V[i]); j = i
                while j > 0 and D[i] - D[j] < 350 and not B[j]: j -= 1
                if B[j]:
                    while j > 0 and B[j - 1]: j -= 1
                    if 5 < D[j] < ds[0] and ds[0] - D[j] < 280: brk.append(D[j])
    res = []
    for a in acc:
        res.append({'v': round(med(a['v'])), 'a': round(med(a['a'])), 'g': round(med(a['g'])), 'ga': round(med(a['ga']), 1) } if a['v'] else None)
    return res, (round(med(brk)) if brk else None)

import bisect
def laps_of(files, lap):
    L = []
    for f in files:
        try:
            T = json.load(open(f, encoding='utf-8'))['tel']
            D = [float(v) for v in T['distance']]; V = [float(v) for v in T['speed']]; G = [float(v) for v in T['gear']]
        except Exception: continue
        n = min(len(D), len(V), len(G))
        if n < 200 or abs(max(D[:n]) - lap) > lap * .03: continue
        sc = lap / max(D[:n]); L.append(([d * sc for d in D[:n]], V[:n], G[:n]))
    return L

def trace(laps, dists):
    """Median speed (km/h) and gear at each distance along the lap, across all usable laps."""
    sp, gr = [], []
    for dc in dists:
        v, g = [], []
        for D, V, G in laps:
            i = min(max(bisect.bisect_left(D, dc), 0), len(D) - 1); v.append(V[i]); g.append(G[i])
        sp.append(round(med(v)) if v else 0); gr.append(round(med(g)) if g else 0)
    return sp, gr

out = {}
for season, gp, ids in SOURCES:
    TF = []
    C = T = None
    for ssn in [season] + (['2025'] if season == '2026' and gp != 'Spanish Grand Prix' else []):
        base = os.path.join(ROOT, 'ti' + ssn, gp)
        cf = [p for p in (os.path.join(base, 'Qualifying', 'corners.json'), os.path.join(base, 'Race', 'corners.json')) if os.path.exists(p)]
        good = [p for p in cf if json.load(open(p, encoding='utf-8')).get('CornerNumber')]
        tf = (sorted(glob.glob(os.path.join(base, 'Race', '*', '*_tel.json'))) + sorted(glob.glob(os.path.join(base, 'Qualifying', '*', '*_tel.json'))))[:80]
        if tf and (good or cf):
            C = json.load(open((good or cf)[0], encoding='utf-8')); T = best_lap(tf, C); season = ssn; TF = tf
            if good: break
    if not T: print('missing', season, gp); continue
    C['CornerNumber'] = C.get('CornerNumber') or []
    a = (C.get('Rotation') or 0) / 180 * math.pi
    raw = [(x, y) for x, y in zip(T['x'], T['y']) if x is not None and y is not None]
    pts = [rot(x, y, a) for x, y in raw]
    pts = [(x, -y) for x, y in pts]  # SVG y runs downward
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    minx, miny, span = min(xs), min(ys), max(max(xs) - min(xs), max(ys) - min(ys))
    S = 1000 / span
    norm = lambda x, y: (round((x - minx) * S, 1), round((y - miny) * S, 1))
    simple = rdp_loop([norm(*p) for p in pts], 0.6)
    lap = max(d for d in T['distance'] if d is not None)
    nums, letters = C['CornerNumber'], C.get('CornerLetter') or [''] * len(C['CornerNumber'])
    frac = [d / lap for d in (C.get('Distance') or [])]
    names, alt = atlas_names(ids[0], nums, letters, frac) if nums else ({}, {})
    corners = []
    for k in range(len(nums)):
        x, y = C['X'][k], C['Y'][k]
        oa = C['Angle'][k] / 180 * math.pi
        ox, oy = rot(500, 0, oa)
        cx, cy = rot(x, y, a); lx, ly = rot(x + ox, y + oy, a)
        c = {'n': str(nums[k]) + (letters[k] or ''), 'x': norm(cx, -cy)[0], 'y': norm(cx, -cy)[1], 'lx': norm(lx, -ly)[0], 'ly': norm(lx, -ly)[1], 'd': round(C['Distance'][k])}
        if k in names: c['name'] = names[k]
        if k in alt: c['aka'] = alt[k]
        corners.append(c)
    cs, brake1 = corner_stats(TF, C, lap) if nums else ([], None)
    ix = {}
    for i, p in enumerate(pts): ix.setdefault(norm(*p), i)
    dist_of = [T['distance'][ix[q]] if q in ix else None for q in simple]
    if None not in dist_of and nums:
        _l = laps_of(TF, lap)
        if _l: rec_sp, rec_gr = trace(_l, dist_of)
        else: rec_sp = rec_gr = None
    else: rec_sp = rec_gr = None
    for c, st in zip(corners, cs):
        if st: c.update(st)
    sx, sy = simple[0]; nx, ny = next(p for p in simple[1:] if math.hypot(p[0] - sx, p[1] - sy) > 15)
    rec = {'src': season + ' ' + gp.replace(' Grand Prix', ' GP'), 'len': round(lap), 'w': round((max(xs) - minx) * S, 1), 'h': round((max(ys) - miny) * S, 1),
           'path': simple, 'sf': [sx, sy], 'dir': [round(nx - sx, 1), round(ny - sy, 1)], 'corners': corners}
    if brake1: rec['b1'] = brake1
    if rec_sp: rec['sp'], rec['gr'] = rec_sp, rec_gr
    if 'madring' in ids: rec['loc'] = 'Madrid'
    for i in ids: out[i] = rec
    named = sum(1 for c in corners if 'name' in c)
    print(f"{ids[0]:15} {season} {len(simple):4} pts  {len(corners):2} corners  {named:2} named")
json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('wrote', OUT, os.path.getsize(OUT) // 1024, 'KB')
