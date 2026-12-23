"""Shrink TracingInsights telemetry into the small files the ghost laps, replay, 3D circuits,
driver styles and strategy pages use.

usage: python3 -I build_tel.py <public dir> <work dir> <year> [--jobs 2] [--force] [--only <round>]

Needs numpy and git; downloads only the race and qualifying files it needs, one race at a time, then deletes them.
Skips races that already have files, so the daily job only does new ones. Writes to <public>/data/tel/:
  <y>-<rd>-q.json   circuit line (x, y, z in metres) and every driver's best qualifying lap, sampled along it
  <y>-<rd>-r.json   every car's progress round the lap once a second, tyres, stops, flags, overtakes
  <y>-<rd>-s.json   lap times, tyres and flags per driver (strategy simulator and tyre wear)
  index.json        what exists
and kit/data/style/<y>-<rd>.json, the driving-style measurements used by build_models.py.
"""
import json, math, os, re, shutil, subprocess, sys, urllib.parse, unicodedata
from datetime import date
import numpy as np
try:
    import orjson
    loads = orjson.loads
except ImportError:
    loads = json.loads

argv = sys.argv[1:]
JOBS = int(argv[argv.index('--jobs') + 1]) if '--jobs' in argv else 2
ONLY = int(argv[argv.index('--only') + 1]) if '--only' in argv else None
FORCE = '--force' in argv
QONLY = '--qonly' in argv  # rebuild the qualifying files alone
PUB, WORK, YEAR = argv[0], argv[1], int(argv[2])
OUT = os.path.join(PUB, 'data', 'tel')
STYLE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'style')
os.makedirs(OUT, exist_ok=True); os.makedirs(STYLE, exist_ok=True); os.makedirs(WORK, exist_ok=True)
ALPHA = ''.join(chr(c) for c in range(35, 127) if chr(c) != '\\')  # 91 characters that need no JSON escaping
STEP = 1.15   # metres per unit in the replay strings (91 units = 104 m in a second)

core = json.load(open(os.path.join(PUB, 'data', 'core.json'), encoding='utf-8'))
norm = lambda s: re.sub(r'[^a-z]', '', unicodedata.normalize('NFD', s or '').lower())


def num(a):
    return np.array([np.nan if v in (None, 'None', '') else float(v) for v in a], dtype=float)


def dl(paths, dest):
    cfg = os.path.join(WORK, 'dl-%d.cfg' % os.getpid())
    with open(cfg, 'w', encoding='utf-8') as f:
        for p in paths:
            f.write('url = "https://raw.githubusercontent.com/TracingInsights/%d/main/%s"\noutput = "%s"\n' % (YEAR, urllib.parse.quote(p), os.path.join(dest, p)))
    for _ in range(4):
        subprocess.run(['curl', '-s', '--compressed', '--create-dirs', '-f', '-Z', '--parallel-max', '40', '--retry', '3', '-K', cfg], check=False)
        paths = [p for p in paths if not os.path.exists(os.path.join(dest, p)) or not os.path.getsize(os.path.join(dest, p))]
        if not paths:
            break
        with open(cfg, 'w', encoding='utf-8') as f:
            for p in paths:
                f.write('url = "https://raw.githubusercontent.com/TracingInsights/%d/main/%s"\noutput = "%s"\n' % (YEAR, urllib.parse.quote(p), os.path.join(dest, p)))
    os.remove(cfg)
    return paths


def rd(*p):
    try:
        with open(os.path.join(*p), 'rb') as f:
            return loads(f.read())
    except Exception:
        return None


def tel(*p):
    T = rd(*p)
    if not T or 'tel' not in T:
        return None
    T = T['tel']; o = {}
    for k in ('time', 'speed', 'gear', 'throttle', 'brake', 'rel_distance', 'distance', 'acc_x', 'acc_y', 'x', 'y', 'z'):
        if k not in T:
            return None
        o[k] = num(T[k])
    n = min(len(v) for v in o.values())
    # 2018-19 files hold (0, 0) until a car's transponder is first heard
    ok = (np.hypot(o['x'][:n], o['y'][:n]) > 5) & np.isfinite(o['time'][:n]) & np.isfinite(o['x'][:n]) & np.isfinite(o['y'][:n]) & np.isfinite(o['rel_distance'][:n])
    o = {k: v[:n][ok] for k, v in o.items()}
    if len(o['time']) < 20:
        return None
    t = o['time']; o['d0'] = np.full(len(t), T['distance'][0] if T['distance'][0] not in (None, 'None', '') else 0, float); keep = np.r_[True, np.diff(np.maximum.accumulate(t)) > 0]
    return {k: v[keep] for k, v in o.items()}


def smooth(v, k):
    if k < 2:
        return v
    ker = np.ones(k) / k
    p = np.r_[v[-k:], v, v[:k]]
    return np.convolve(p, ker, 'same')[k:-k]


class Ref:
    """Closed circuit line with fast projection of car positions on to it."""

    def __init__(self, x, y, z):
        d = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(y)))]
        L = d[-1] + math.hypot(x[0] - x[-1], y[0] - y[-1])
        n = int(round(L / 10))
        g = np.arange(n) / n * L
        xx, yy, zz = np.r_[x, x[0]], np.r_[y, y[0]], np.r_[z, z[0]]; dd = np.r_[d, L]
        self.x, self.y = smooth(np.interp(g, dd, xx), 3), smooth(np.interp(g, dd, yy), 3)
        self.z = smooth(np.interp(g, dd, zz), 9)
        self.n, self.L = n, L

    def project(self, x, y, exp, tol):
        """fraction round the lap for each position, looking only within tol of the expected fraction"""
        n = self.n; out = np.empty(len(x)); f = np.arange(n) / n
        for a in range(0, len(x), 800):
            X, Y, E = x[a:a + 800, None], y[a:a + 800, None], exp[a:a + 800, None]
            d2 = (X - self.x) ** 2 + (Y - self.y) ** 2
            off = np.abs((f - E + .5) % 1 - .5)
            d2 = np.where(off > tol, 1e18, d2)
            i = d2.argmin(1); r = np.arange(len(i))
            best = None
            for s in (-1, 1):
                j = (i + s) % n
                ux, uy = self.x[j] - self.x[i], self.y[j] - self.y[i]
                l2 = ux * ux + uy * uy + 1e-9
                t = np.clip(((X[:, 0] - self.x[i]) * ux + (Y[:, 0] - self.y[i]) * uy) / l2, 0, 1)
                e = (X[:, 0] - self.x[i] - t * ux) ** 2 + (Y[:, 0] - self.y[i] - t * uy) ** 2
                c = (i + s * t) / n
                best = (e, c) if best is None else (np.minimum(best[0], e), np.where(e < best[0], c, best[1]))
            out[a:a + 800] = best[1]
        e = exp
        return e + ((out - e + .5) % 1 - .5)  # unwrapped to sit beside the expected value


def corners_of(C):
    if not C:
        return None
    if 'CornerNumber' in C and C.get('CornerNumber'):
        return [(C['X'][i], C['Y'][i], str(C['CornerNumber'][i]) + ((C.get('CornerLetter') or [''] * 99)[i] or '')) for i in range(len(C['CornerNumber']))]
    if 'corners' in C:
        return [(c['X'], c['Y'], str(c['Number']) + (c.get('Letter') or '')) for c in C['corners']]
    return None


def enc(vals, top):
    q = np.clip(np.round(np.nan_to_num(vals) / top * 90), 0, 90).astype(int)
    return ''.join(ALPHA[i] for i in q)


def race_round(gp, info):
    ids = [i for i, r in enumerate(core['R']) if r[0] == YEAR]
    d = (info or {}).get('t0_date')
    if d:
        d0 = date.fromisoformat(d[:10])
        best = min(ids, key=lambda i: abs((date.fromisoformat(core['R'][i][4]) - d0).days))
        if abs((date.fromisoformat(core['R'][best][4]) - d0).days) <= 1:
            return best
    for i in ids:
        if norm(core['R'][i][3]) == norm(gp):
            return i
    return None


def drivers_map(i, D):
    """timing code -> (driverRef, constructorRef) through race number, then code"""
    res = core['res'][i]; m = {}
    for d in D:
        hit = [z for z in res if core['D'][z[0]][1] == d['driver']] or [z for z in res if str(z[2]) == str(d.get('dn'))]
        if hit:
            m[d['driver']] = (core['DK'][hit[0][0]], core['CK'][hit[0][1]], hit[0])
    return m


def style_of(T, W, L, corners):
    """driving-style numbers from one lap: braking points, corner speeds, pedals"""
    f = np.interp(T['rel'], W[0], W[1]); s = f * L; v = T['speed']; th = T['throttle']; br = T['brake'] > 0; t = T['time']
    dt = np.gradient(t); tot = dt.sum()
    o = {'full': float(dt[th >= 98].sum() / tot), 'coast': float(dt[(th < 5) & ~br].sum() / tot), 'brake': float(dt[br].sum() / tot),
         'part': float(dt[(th >= 5) & (th < 98)].sum() / tot), 'vmax': float(np.nanmax(v)), 'c': {}}
    for sc, name in corners:
        w = np.where(np.abs(s - sc) <= 60)[0]
        if len(w) < 3:
            continue
        i = w[np.nanargmin(v[w])]
        e = {'v': float(v[i])}
        j = i
        while j > 0 and s[i] - s[j] < 350 and not br[j]:
            j -= 1
        if br[j] and s[i] - s[j] < 120:
            k = j
            while k > 0 and br[k - 1]:
                k -= 1
            if 15 < s[i] - s[k] < 330 and v[k] - v[i] > 60:
                e['b'] = float(s[i] - s[k])
        k = i
        while k < len(s) - 1 and th[k] < 95 and s[k] - s[i] < 300:
            k += 1
        if th[k] >= 95:
            e['t'] = float(s[k] - s[i])
        o['c'][name] = e
    return o


def build(gp, i, files):
    y, r = YEAR, core['R'][i][1]
    dest = os.path.join(WORK, 'raw-%d-%d' % (y, r)); base = os.path.join(dest, gp)
    need = [f for f in files if '/Race/' in f and (f.endswith('_tel.json') or f.endswith('laptimes.json') or f.rsplit('/', 1)[1] in ('corners.json', 'cor.json', 'drivers.json', 'overtakes.json', 'rcm.json', 'session_info.json', 'weather.json'))]
    if QONLY:
        need = [f for f in need if not f.endswith('_tel.json') and not f.endswith('laptimes.json')]
    need += [f for f in files if '/Qualifying/' in f and not f.endswith('_tel.json') and f.endswith('.json')]
    lost = dl(need, dest)
    Q, RC = os.path.join(base, 'Qualifying'), os.path.join(base, 'Race')
    # ---- best qualifying laps
    qd = (rd(Q, 'drivers.json') or {}).get('drivers') or (rd(RC, 'drivers.json') or {}).get('drivers') or []
    rdv = (rd(RC, 'drivers.json') or {}).get('drivers') or qd
    fq, best = set(files), {}
    qres = {core['DK'][z[0]]: z for z in core['q'][i]}
    m = drivers_map(i, qd); mr = drivers_map(i, rdv)
    for d in qd:
        c = d['driver']; L = rd(Q, c, 'laptimes.json')
        if not L or not L.get('time'):
            continue
        t = num(L['time']); lap = L['lap']; ok = [k for k in range(len(t)) if np.isfinite(t[k]) and not (L.get('del') or [False] * len(t))[k]]
        # the lap that set the official time comes from the last session the driver reached
        z = qres.get(m.get(c, (None,))[0])
        off = None
        if z:
            for v, nm in ((z[6] if len(z) > 6 else None, 'Q3'), (z[5] if len(z) > 5 else None, 'Q2'), (z[4] if len(z) > 4 else None, 'Q1')):
                if v:
                    mm = re.match(r'(?:(\d+):)?([\d.]+)$', v)
                    off = (int(mm.group(1) or 0) * 60 + float(mm.group(2)), nm) if mm else None
                    break
        if not ok:
            continue
        k = min(ok, key=lambda k: abs(t[k] - off[0])) if off else min(ok, key=lambda k: t[k])
        if off and abs(t[k] - off[0]) > .02:
            continue
        p = '%s/Qualifying/%s/%d_tel.json' % (gp, c, int(lap[k]))
        if p in fq:
            best[c] = (k, p, L, off[1] if off else '')
    dl([b[1] for b in best.values()], dest)
    laps = {}
    for c, (k, p, L, ses) in best.items():
        T = tel(dest, p)
        if T is None or T['rel_distance'][-1] < .97 or T['time'][-1] < num(L['time'])[k] * .97:
            continue
        T['rel'] = np.maximum.accumulate((T['rel_distance'] - T['rel_distance'][0]) / (T['rel_distance'][-1] - T['rel_distance'][0]))
        T['time'] = T['time'] * num(L['time'])[k] / T['time'][-1]
        laps[c] = (T, L, k, ses)
    if len(laps) < 5:
        shutil.rmtree(dest, ignore_errors=True); return '%d-%d %s: too little qualifying data (%d laps)' % (y, r, gp, len(laps))
    # ---- circuit line: the tidiest fast lap
    corn = corners_of(rd(Q, 'corners.json')) or corners_of(rd(RC, 'corners.json')) or corners_of(rd(Q, 'cor.json')) or corners_of(rd(RC, 'cor.json')) or []
    rot = 0
    for f in ((Q, 'corners.json'), (RC, 'corners.json')):
        C = rd(*f)
        if C and C.get('Rotation') is not None:
            rot = C['Rotation']; break
    def score(T):
        gap = np.hypot(np.diff(T['x']), np.diff(T['y'])).max(); cl = math.hypot(T['x'][0] - T['x'][-1], T['y'][0] - T['y'][-1])
        off = max([np.hypot(T['x'] - a, T['y'] - b).min() for a, b, _ in corn] or [0])
        return off + cl * .5 + max(0, gap - 500)
    refc = min(laps, key=lambda c: score(laps[c][0]))
    T0 = laps[refc][0]; a = rot / 180 * math.pi; ca, sa = math.cos(a), math.sin(a)
    turn = lambda x, yy: ((x * ca - yy * sa) / 10, -(x * sa + yy * ca) / 10)  # metres, y down the page
    for T, *_ in laps.values():
        T['X'], T['Y'] = turn(T['x'], T['y'])
    zz = np.nan_to_num(T0['z']) / 10
    ref = Ref(T0['X'], T0['Y'], zz)
    n, L = ref.n, ref.L
    # ---- distance -> place on the line, shared by every lap (median, so one car's GPS noise doesn't move it)
    grid = np.linspace(0, 1, 201); W = []
    for T, *_ in laps.values():
        p = ref.project(T['X'], T['Y'], T['rel'], .05)
        W.append(np.interp(grid, T['rel'], p))
    W = np.median(np.array(W), 0); W = W - np.linspace(W[0], W[-1] - 1, 201); W = np.maximum.accumulate(W); W[0], W[-1] = 0, 1
    WW = (grid, W)
    # ---- pin each lap to its official sector times
    sf = [[], []]
    for T, Lp, k, _ in laps.values():
        s1, s2 = num(Lp['s1'])[k], num(Lp['s2'])[k]
        if np.isfinite(s1) and np.isfinite(s2):
            sf[0].append(np.interp(s1, T['time'], T['rel'])); sf[1].append(np.interp(s1 + s2, T['time'], T['rel']))
    sl = [float(np.median(v)) if len(v) >= 3 else None for v in sf]
    nodes = np.arange(n + 1) / n
    qout, tms = [], {}
    cs = []
    for x, yy, nm in corn:
        X, Y = turn(x, yy); d2 = (ref.x - X) ** 2 + (ref.y - Y) ** 2; cs.append((nm, int(d2.argmin())))
    cs.sort(key=lambda c: c[1])
    style = {}
    for c, (T, Lp, k, ses) in laps.items():
        rel = T['rel']; s1, s2 = num(Lp['s1'])[k], num(Lp['s2'])[k]; tot = float(num(Lp['time'])[k])
        if sl[0] and np.isfinite(s1) and np.isfinite(s2):
            r1, r2 = np.interp(s1, T['time'], rel), np.interp(s1 + s2, T['time'], rel)
            if abs(r1 - sl[0]) < .02 and abs(r2 - sl[1]) < .02:
                rel = np.interp(rel, [0, r1, r2, 1], [0, sl[0], sl[1], 1])
        T['rel'] = rel
        f0_ = np.interp(rel, *WW); own = ref.project(T['X'], T['Y'], np.clip(f0_, 0, 1), .04) - f0_
        # nudge the lap on to its own GPS track, smoothed over a tenth of a lap so signal noise doesn't come through
        u = np.interp(nodes, f0_, own); w_ = int(.1 * n) | 1; ker = np.hanning(w_ + 2)[1:-1]; ker /= ker.sum()
        u = np.convolve(np.pad(u, w_ // 2, mode='edge'), ker, 'valid'); u = u - np.linspace(u[0], u[-1], len(u))
        f = f0_ + np.interp(f0_, nodes, np.clip(u, -.012, .012)); f = np.maximum.accumulate(f + np.arange(len(f)) * 1e-9)
        at = lambda v: np.interp(nodes, f, v)
        tm = at(T['time']); tm[0], tm[-1] = 0, tot
        if sl[0] and np.isfinite(s1) and np.isfinite(s2):  # official sector times are exact, so make the curve pass through them
            q1, q2 = np.interp([sl[0], sl[1]], *WW); e1, e2 = s1 - np.interp(q1, nodes, tm), s1 + s2 - np.interp(q2, nodes, tm)
            if abs(e1) < .8 and abs(e2) < .8:
                tm = tm + np.interp(nodes, [0, q1, q2, 1], [0, e1, e2, 0])
        tms[c] = (tm, tot)
        o = {'c': c, 'id': m.get(c, (None,))[0], 'tm': m.get(c, (None, None))[1], 'ses': ses, 't': round(tot, 3),
             's': [None if not np.isfinite(num(Lp[q])[k]) else float(num(Lp[q])[k]) for q in ('s1', 's2', 's3')],
             'cp': (Lp.get('compound') or [None] * 99)[k], 'v': [int(round(q)) for q in np.nan_to_num(at(T['speed']))[:-1]],
             'th': enc(at(T['throttle'])[:-1], 100), 'br': ''.join('1' if q > .5 else '0' for q in at((T['brake'] > 0) * 1.)[:-1]),
             'g': ''.join(str(int(min(8, max(0, round(q))))) for q in T['gear'][np.clip(np.searchsorted(f, nodes[:-1]), 0, len(f) - 1)])}
        qout.append(o)
        style[c] = style_of(T, WW, L, [(q[1] / n * L, q[0]) for q in cs]); style[c]['id'] = o['id']; style[c]['tm'] = o['tm']
    # smooth each lap's gap to the session's typical lap, so sampling noise in slow corners doesn't look like time won or lost
    typ = np.median(np.array([v / v[-1] for v, _ in tms.values()]), 0); w_ = int(.035 * n) | 1; ker = np.hanning(w_ + 2)[1:-1]; ker /= ker.sum()
    for o in qout:
        tm, tot = tms[o['c']]; z = tm - typ * tot; zs = np.convolve(np.pad(z, w_ // 2, mode='reflect', reflect_type='odd'), ker, 'valid')
        zs[0], zs[-1] = 0, 0; ms = np.maximum.accumulate(np.round((typ * tot + zs) * 1000)).astype(int); ms[-1] = round(tot * 1000); o['dt'] = [int(q) for q in np.diff(ms)]
    qout.sort(key=lambda o: ((qres.get(o['id']) or [0, 0, 0, 99])[3], o['t']))
    gc = next((o['c'] for o in qout if abs(np.nan_to_num(laps[o['c']][0]['acc_y'])).max() > 15), refc); T0 = laps[gc][0]
    f0 = np.interp(T0['rel'], *WW); f0 = np.maximum.accumulate(f0 + np.arange(len(f0)) * 1e-9)
    gl = smooth(np.clip(np.interp(nodes, f0, np.nan_to_num(T0['acc_y'])) / 9.81, -6.5, 6.5), 5)[:-1]
    gx = smooth(np.clip(np.interp(nodes, f0, np.nan_to_num(T0['acc_x'])) / 9.81, -6.5, 3), 3)[:-1]
    x0, y0, z0 = ref.x.min(), ref.y.min(), ref.z.min()
    path = {'n': n, 'L': round(L), 'x': [round(float(v), 1) for v in ref.x - x0], 'y': [round(float(v), 1) for v in ref.y - y0], 'z': [round(float(v), 1) for v in ref.z - z0]}
    head = {'y': y, 'r': r, 'name': core['R'][i][3], 'cir': core['CIK'][core['R'][i][2]]}
    # wet sessions matter for tyre and style numbers
    wet = sum(1 for o in qout if o['cp'] in ('INTERMEDIATE', 'WET')) > len(qout) / 2
    dump(os.path.join(OUT, '%d-%d-q.json' % (y, r)), {**head, 'path': path, 'corn': cs, 'sl': [round(float(np.interp(v, *WW)), 4) if v else None for v in sl],
         'gl': [round(float(v), 1) for v in gl], 'gx': [round(float(v), 1) for v in gx], 'gc': gc, 'wet': wet, 'laps': qout})
    dump(os.path.join(STYLE, '%d-%d.json' % (y, r)), {**head, 'wet': wet, 'd': {c: {k: (round(v, 4) if isinstance(v, float) else {n2: {k3: round(v3, 1) for k3, v3 in e.items()} for n2, e in v.items()} if isinstance(v, dict) else v) for k, v in s.items()} for c, s in style.items()}})
    if QONLY:
        shutil.rmtree(dest, ignore_errors=True); return '%d-%d %s: %d quali laps' % (y, r, gp, len(qout))
    # ---- race: every car's progress, one sample a second
    info = rd(RC, 'session_info.json') or {}
    t0 = info.get('session_start_time')
    LT = {d['driver']: rd(RC, d['driver'], 'laptimes.json') for d in rdv}
    LT = {c: v for c, v in LT.items() if v and v.get('lap')}
    starts = [num(v['lST'])[0] for v in LT.values() if v['lap'][0] == 1 and np.isfinite(num(v['lST'])[0])]
    if not t0 or abs(t0 - np.median(starts)) > 30:
        t0 = float(np.median(starts))
    cars, sout, tmax, opening = [], [], 0, {}
    prs = []; nl = nolap = 0
    for d in rdv:
        c = d['driver']; Lp = LT.get(c)
        if not Lp or c not in mr:
            continue
        z = mr[c][2]
        lt, lst, ses = num(Lp['time']), num(Lp['lST']), num(Lp['sesT'])
        TT, PP = [], []
        ends = []
        for k, ln in enumerate(Lp['lap']):
            T = tel(RC, c, '%d_tel.json' % int(ln))
            b0 = lst[k] if np.isfinite(lst[k]) else (ends[-1] if ends else t0)
            if ln == 1:
                b0 = min(b0, t0) if abs(b0 - t0) < 5 else b0
            e0 = ses[k] if np.isfinite(ses[k]) else (b0 + lt[k] if np.isfinite(lt[k]) else (b0 + T['time'][-1] if T is not None else np.nan))
            if not np.isfinite(e0):
                continue
            done = k < len(Lp['lap']) - 1 or np.isfinite(lt[k])
            nl += 1
            if T is None and done:  # speed but no position (Melbourne 2018): use the distance covered instead
                G = rd(RC, c, '%d_tel.json' % int(ln)); G = G and G.get('tel')
                if G and G.get('rel_distance') and G.get('time'):
                    gr, gt = num(G['rel_distance']), num(G['time']); k_ = np.isfinite(gr) & np.isfinite(gt); gr, gt = gr[k_], gt[k_]
                    if len(gr) > 50 and gt[-1] > 20 and gr[-1] > .5:
                        off = (8. * (z[3] or 22) + 5) / L if ln == 1 else 0; gr = np.interp(np.maximum.accumulate((gr - gr[0]) / (gr[-1] - gr[0])), *WW)
                        TT += list(b0 + gt / gt[-1] * (e0 - b0)); PP += list(ln - 1 + gr * (1 + off) - off); ends.append(e0); continue
            if T is None:
                nolap += 1
                if done:  # no telemetry for this lap: borrow the shape of the driver's next or previous one
                    G = next((q for q in (tel(RC, c, '%d_tel.json' % int(ln + j)) for j in (1, 2, -1, 3, -2)) if q is not None), None)
                    off = (8. * (z[3] or 22) + 5) / L if ln == 1 else 0
                    if G is not None:
                        gp_ = np.maximum.accumulate(ref.project(*turn(G['x'], G['y']), G['rel_distance'], .07)); gp_ = (gp_ - gp_[0]) / (gp_[-1] - gp_[0]); gt = G['time'] / G['time'][-1]
                    else:
                        gp_ = gt = np.array([0., 1.])
                    TT += list(b0 + gt * (e0 - b0)); PP += list(ln - 1 + gp_ * (1 + off) - off)
                ends.append(e0); continue
            X, Y = turn(T['x'], T['y'])
            if ln == 1:
                opening[c] = np.interp(np.arange(31), b0 - t0 + T['time'], T['distance'] - T['distance'][0])
            if ln == 1:  # skip the made-up points between "no signal" and the first real position
                far = np.sqrt(((X[:200, None] - ref.x) ** 2 + (Y[:200, None] - ref.y) ** 2).min(1)) > 40
                cut = next((j for j in range(len(far) - 10) if not far[j:j + 10].any()), 0)
                if cut:
                    T = {k_: v_[cut:] for k_, v_ in T.items()}; X, Y = X[cut:], Y[cut:]
            rel = T['rel_distance']
            if ln == 1:
                rel = rel * 1.03 - .03
            if not done and rel[-1] > .98:  # stopped part-way: the source stretches the fraction over whatever was driven
                rel = (T['distance'] - T['distance'][0]) / L - (.03 if ln == 1 else 0)
            p = ref.project(X, Y, rel, .09 if ln == 1 or not done else .07)
            p = np.maximum.accumulate(p); tt = b0 + T['time']
            if done:
                e1 = p[-1] - 1
                if ln == 1:
                    p = p - np.linspace(0, 1, len(p)) ** 2 * e1
                else:
                    p = p - (p[0] + (e1 - p[0]) * np.linspace(0, 1, len(p)))
                if ln == 1 and T['time'][0] > .3:  # first position arrives late: run back to the grid at the measured speed
                    p = np.r_[p[0] - (T['distance'][0] - T['d0'][0]) / L, p]; tt = np.r_[b0, tt]
                else:
                    tt = b0 + (tt - tt[0]) * (e0 - b0) / max(tt[-1] - tt[0], 1)
                tt[-1] = e0
            elif ln > 1:
                p = p - p[0] * np.linspace(1, 0, len(p))
            TT += list(tt); PP += list(p + ln - 1); ends.append(e0 if done else tt[-1])
        if len(TT) < 5:
            continue
        TT, PP = np.array(TT) - t0, np.array(PP)
        o = np.argsort(TT, kind='stable'); TT, PP = TT[o], np.maximum.accumulate(PP[o])
        nlap = int(z[8] or 0)
        # stop the clock when the car has finished its last classified lap, or stopped
        last = np.searchsorted(PP, nlap - 1e-6) if nlap and PP[-1] >= nlap - 1e-3 else len(PP) - 1
        end = float(TT[min(last, len(TT) - 1)])
        fin = bool(re.match(r'^\d+$', str(z[5]))) and PP[-1] >= nlap - .02
        g = np.arange(0, int(end) + 2); pr = np.interp(g, TT, PP)
        if fin:
            pr = np.minimum(pr, nlap)
        prs.append(pr)
        pin, pout = num(Lp['pin']) - t0, num(Lp['pout']) - t0
        pits = []; pp = [v for v in pin if np.isfinite(v)]; po = [v for v in pout if np.isfinite(v)]
        for v in pp:
            nx = [w for w in po if w > v]; pits.append([round(v), round(min(nx)) if nx and min(nx) - v < 3600 else None])
        st, pl = [], 0
        for k, ln in enumerate(Lp['lap']):
            cp = (Lp['compound'][k] or '?')[:1] if Lp['compound'][k] not in (None, 'None') else '?'
            life = num([Lp['life'][k]])[0]
            if not st or st[-1][0] != cp or (np.isfinite(life) and life <= pl):
                st.append([cp, int(ln), int(life) if np.isfinite(life) else 1])
            pl = life if np.isfinite(life) else (pl if st else 0)
        cars.append({'c': c, 'id': mr[c][0], 'tm': mr[c][1], 'laps': nlap, 'fin': fin, 'end': round(end, 1),
                     'pit': pits, 'st': st, 'lt': [round(float(v - t0), 1) for v in ends[:max(nlap, 0)]], 'grid': z[3], 'pos': z[6], 'cls': z[5]})
        tmax = max(tmax, end)
        sout.append({'c': c, 'id': mr[c][0], 'tm': mr[c][1], 'pos': z[6], 'cls': z[5], 'grid': z[3], 't': [None if not np.isfinite(v) else round(float(v), 3) for v in lt],
                     'n': [int(v) for v in Lp['lap']], 'st': st, 'pin': [int(Lp['lap'][k]) for k in range(len(pin)) if np.isfinite(pin[k])],
                     'fl': ''.join(max(str(v) or '1') if v not in (None, 'None') else '1' for v in Lp['status']), 'wet': ''.join('1' if v is True else '0' for v in Lp.get('wR') or [])})
    # cars whose opening seconds don't fit the grid (8 m a slot) had no signal: run them from their slot at the measured speed
    ok_ = [(o['grid'], pr[0] * L) for o, pr in zip(cars, prs) if o['grid']]
    a0 = float(np.median([v + 8 * g_ for g_, v in ok_])) if ok_ else 0
    if ok_ and np.median([abs(v + 8 * g_ - a0) for g_, v in ok_]) > 25:
        a0 = 0.  # no usable grid at all
    for o, pr in zip(cars, prs):
        g_ = o['grid'] or len(cars) + 1; want = (a0 - 8 * g_) / L; q = opening.get(o['c'])
        if abs(pr[0] - want) * L > 45 and q is not None and len(pr) > 40 and q[30] > 200 and o['grid']:
            pr[:31] = want + (pr[30] - want) * q / q[30]
        cum = np.round((pr - pr[0]) * L / STEP).astype(int); carry = 0; s = []
        for v in np.diff(cum):
            v += carry; q = min(90, max(0, v)); carry = v - q; s.append(ALPHA[q])
        o['p0'] = round(float(pr[0]), 5); o['s'] = ''.join(s)
    trk = []
    ts = info.get('track_status') or {}
    for tt, s in zip(ts.get('Time') or [], ts.get('Status') or []):
        tt = round(tt - t0)
        if tt < 0:
            continue
        if tt < tmax + 30:
            trk.append([tt, str(s)])
    ot = []
    O = rd(RC, 'overtakes.json')
    if O:
        e = O['events']
        ot = [[round(e['t'][k] - t0), O['drivers'][e['a'][k]], O['drivers'][e['b'][k]], e['lap'][k]] for k in range(len(e['t'])) if e['x'][k] == 0 and e['s'][k] > 0]
    msg = []
    RM = rd(RC, 'rcm.json') or {}
    if info.get('t0_date') and RM.get('time'):
        from datetime import datetime
        z0 = datetime.fromisoformat(info['t0_date'][:19])
        for k, tm in enumerate(RM['time']):
            try:
                s = (datetime.fromisoformat(str(tm)[:19]) - z0).total_seconds() - t0
            except ValueError:
                continue
            txt = RM['msg'][k] or ''
            if -5 < s < tmax + 60 and re.search(r'PENALTY FOR|SAFETY CAR DEPLOYED|VSC DEPLOYED|RED FLAG|SAFETY CAR IN THIS LAP|DISQUALIF|BLACK AND WHITE|CHEQUERED', txt) and 'SERVED' not in txt:
                msg.append([round(s), txt.replace('FIA STEWARDS: ', '')])
    cars.sort(key=lambda o: o['pos'] or 99)
    tl = max([o['laps'] for o in cars] or [0])
    wx = rd(RC, 'weather.json') or {}
    rain = []
    for tt, v in zip(wx.get('wT') or [], wx.get('wR') or []):
        if tt - t0 > -60 and tt - t0 < tmax and (not rain or rain[-1][1] != int(bool(v))):
            rain.append([round(tt - t0), int(bool(v))])
    dump(os.path.join(OUT, '%d-%d-r.json' % (y, r)), {**head, 'step': STEP, 'laps': tl, 'T': int(tmax) + 5, **({'lo': 1} if nolap > nl * .5 else {}), 'path': path, 'cars': cars, 'trk': trk, 'ot': ot, 'msg': msg, 'rain': rain})
    dump(os.path.join(OUT, '%d-%d-s.json' % (y, r)), {**head, 'laps': tl, 'd': sout})
    shutil.rmtree(dest, ignore_errors=True)
    return '%d-%d %s: %d quali laps, %d cars, %d overtakes, %d%% of laps without telemetry%s' % (y, r, gp, len(qout), len(cars), len(ot), round(nolap / max(nl, 1) * 100), ', missing %d files' % len(lost) if lost else '')


def dump(p, o):
    with open(p, 'w', encoding='utf-8') as f:
        json.dump(o, f, separators=(',', ':'), ensure_ascii=False, default=lambda v: v.item())


def job(a):
    try:
        return build(*a)
    except Exception as e:
        import traceback
        return 'FAILED %s: %s' % (a[0], traceback.format_exc().splitlines()[-3:])


def index():
    ix = {}
    for f in os.listdir(OUT):
        mm = re.match(r'(\d+)-(\d+)-([qrs])\.json$', f)
        if mm:
            ix.setdefault(mm.group(1), {}).setdefault(int(mm.group(2)), []).append(mm.group(3))
    o = {y: [[r, ''.join(sorted(k))] for r, k in sorted(v.items())] for y, v in sorted(ix.items())}
    dump(os.path.join(OUT, 'index.json'), o)


if __name__ == '__main__':
    tree = os.path.join(WORK, 'tree%d' % YEAR)
    shutil.rmtree(tree, ignore_errors=True)
    if subprocess.run(['git', 'clone', '-q', '--filter=blob:none', '--no-checkout', '--depth', '1', 'https://github.com/TracingInsights/%d' % YEAR, tree]).returncode:
        print('no telemetry repository for', YEAR); index(); sys.exit(0)
    files = subprocess.run(['git', '-C', tree, 'ls-tree', '-r', '--name-only', '-z', 'HEAD'], capture_output=True).stdout.decode().split('\0')
    shutil.rmtree(tree, ignore_errors=True)
    by = {}
    for f in files:
        if '/Race/' in f or '/Qualifying/' in f:
            by.setdefault(f.split('/')[0], []).append(f)
    todo = []
    for gp, fs in sorted(by.items()):
        if gp + '/Race/drivers.json' not in fs or gp + '/Qualifying/drivers.json' not in fs:
            continue
        ip = [gp + '/Race/session_info.json']; tmp = os.path.join(WORK, 'info')
        if ip[0] in fs:
            dl(ip, tmp)
        i = race_round(gp, rd(tmp, ip[0]))
        if i is None or not core['res'][i]:
            print('no result yet for', gp); continue
        r = core['R'][i][1]
        if ONLY and r != ONLY:
            continue
        if not FORCE and all(os.path.exists(os.path.join(OUT, '%d-%d-%s.json' % (YEAR, r, k))) for k in 'qrs'):
            continue
        todo.append((gp, i, fs))
    if JOBS > 1 and len(todo) > 1:
        from multiprocessing import Pool
        with Pool(JOBS, maxtasksperchild=4) as p:
            for m_ in p.imap_unordered(job, todo):
                print(m_, flush=True)
    else:
        for t in todo:
            print(job(t), flush=True)
    index()
