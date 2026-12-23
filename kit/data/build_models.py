"""Everything the site's estimates need, worked out ahead of time from public/data.
usage: python3 build_models.py <public dir>      (needs numpy and scipy)
Writes data/wp/*.json, data/wp.json, data/ratings.json, data/odds.json, data/alt.json, data/strat.json, data/style.json
"""
import json, os, re, sys, glob, itertools
import numpy as np
from scipy.stats import norm
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
import wp_features as WF, ratings as RT, season_odds as SO
np.seterr(all='ignore')
PUB = sys.argv[1]; DATA = os.path.join(PUB, 'data')
c = json.load(open(os.path.join(DATA, 'core.json'), encoding='utf-8'))
DK, CK = c['DK'], c['CK']
CRASH = re.compile('Accident|Collision|Spun', re.I)
NOSTART = re.compile('Did not|Withdrew|Excluded|Disqual|Injury|Injured|Illness|Physical|Eye|Driver unwell', re.I)


def dump(name, o):
    p = os.path.join(DATA, name); os.makedirs(os.path.dirname(p), exist_ok=True)
    s = json.dumps(o, separators=(',', ':'), ensure_ascii=False, default=lambda v: v.item())
    if not os.path.exists(p) or open(p, encoding='utf-8').read() != s:
        open(p, 'w', encoding='utf-8').write(s)


def win_prob():
    M = json.load(open(os.path.join(H, 'wp_model.json'))); b = np.array(M['b']); form = WF.form_table(c)
    rows = []
    for i in c['laps']:
        r = c['R'][i]; res = c['res'][i]
        if not res:
            continue
        d = json.load(open(os.path.join(DATA, 'laps', '%d-%d.json' % (r[0], r[1])))); R = WF.race_rows(c, i, d, form)
        if R is None:
            continue
        win = DK[res[0][0]]; m = len(R['drv'])
        if win not in R['drv']:
            continue
        P = []
        for x, al in zip(R['x'], R['alive']):
            u = np.where(al, x @ b, -1e9); e = np.exp(u - u.max()); P.append(e / e.sum())
        P = np.array(P); w = R['drv'].index(win); last = np.zeros(m); last[w] = 1; P = np.vstack([P, last]); laps = R['laps'] + [R['N']]
        keep = [j for j in np.argsort(-P.max(0)) if P[:, j].max() >= .04 or j == w][:9]
        if w not in keep:
            keep[-1] = w
        dump('wp/%d-%d.json' % (r[0], r[1]), {'l': laps, 'd': [R['drv'][j] for j in keep], 'p': [[int(round(v * 1000)) for v in P[:, j]] for j in keep]})
        dP = np.abs(np.diff(P[:-1], axis=0)); half = P[:-1]
        lo = int(half[:, w].argmin()); lose = np.delete(np.arange(m), w); hi = np.unravel_index(half[:, lose].argmax(), (len(half), len(lose)))
        k, j = np.unravel_index(dP.argmax(), dP.shape)
        rows.append([r[0], r[1], r[3], win, round(float(half[lo, w]), 4), laps[lo], R['drv'][lose[hi[1]]], round(float(half[hi[0], lose[hi[1]]]), 3), laps[hi[0]],
                     R['drv'][j], round(float(P[k + 1, j] - P[k, j]), 3), laps[k + 1], round(float(np.abs(np.diff(P, axis=0)).sum() / 2), 2), R['N'], round(float(half[0, w]), 3)])
    dump('wp.json', {'races': rows, 'cal': M['cal'], 'stages': M['stages'], 'fav': M['fav'], 'lead': M['lead'], 'n': M['races']})
    print('win probability for', len(rows), 'races')


OBS = RT.observations(c); LAM = dict(D=4, d=15, T=1, Y=20)
nrace = {}
for o in OBS:
    if o[5] == 1:
        nrace[(o[2], o[1])] = nrace.get((o[2], o[1]), 0) + 1


def battles(y, kinds=(0, 1)):
    q, w = {}, {}
    for i, yy, a, b, s, k in OBS:
        if yy == y and k in kinds:
            q.setdefault((i, k, b), []).append((s, a))
    for v in q.values():
        for (s1, a1), (s2, a2) in itertools.combinations(v, 2):
            key = (min(a1, a2), max(a1, a2)); w.setdefault(key, []).append((a1 if s1 > s2 else a2) == key[0])
    return w


def ratings_and_odds():
    ymax = max(r[0] for i, r in enumerate(c['R']) if c['res'][i])
    full = RT.fit(OBS, True, LAM); Dk, dk = full['ks']['D'], full['ks']['d']; off = full['off']['d']; cov = full['cov']
    # ---- back-test: each season's teammate battles from earlier seasons only
    hit, X, M_, fits = [], [], [], {}
    for y in range(1985, ymax + 2):
        fits[y] = RT.fit([o for o in OBS if o[1] < y], lam=LAM)
    lastd = lambda f, a, y: next((RT.driver_year(f, a, q) for q in (y - 1, y - 2, y - 3) if (a, q) in f['ks']['d']), None)
    for y in range(1985, ymax + 1):
        for (a, b), v in battles(y).items():
            ra, rb = lastd(fits[y], a, y), lastd(fits[y], b, y)
            if len(v) < 10 or ra is None or rb is None:
                continue
            m = np.mean(v); X.append(ra - rb); M_.append(m)
            if abs(m - .5) >= .02:
                hit.append((ra > rb) == (m > .5))
    X, M_ = np.array(X), np.array(M_); slope = float((X * norm.ppf(np.clip(M_, .05, .95))).sum() / (X * X).sum())
    rows = []
    starts = {}
    for a in c['res']:
        for z in a:
            if not re.search('Did not|Withdrew', c['SK'][z[15]]):
                starts[z[0]] = starts.get(z[0], 0) + 1
    for a, ia in Dk.items():
        ys = sorted(y for (q, y) in dk if q == a)
        cur = [(y, float(full['b'][ia] + full['b'][off + dk[(a, y)]]), nrace.get((a, y), 0)) for y in ys]
        good = [z for z in cur if z[2] >= 4]
        if len(good) < 3 or starts.get(a, 0) < 25:
            continue
        w = [np.mean([z[1] for z in good[k:k + 3]]) for k in range(len(good) - 2)]; k = int(np.argmax(w))
        idx = [ia] + []; v = np.zeros(len(full['b'])); v[ia] = 1
        for z in good[k:k + 3]:
            v[off + dk[(a, z[0])]] = 1 / 3
        car = sum(z[1] * z[2] for z in cur) / max(1, sum(z[2] for z in cur))
        rows.append({'id': DK[a], 'n': starts[a], 'peak': round(float(w[k]), 3), 'py': [good[k][0], good[k + 2][0]], 'se': round(float(np.sqrt(v @ cov @ v)), 3), 'car': round(float(car), 3),
                     'y': [[z[0], round(z[1], 2)] for z in cur if z[2] >= 3 or z[0] == ymax]})
    rows.sort(key=lambda z: -z['peak'])
    cars = []
    ot = full['off']['T']
    for (t, y), k in full['ks']['T'].items():
        cars.append([CK[t], y, round(float(full['b'][ot + k]), 2)])
    cars.sort(key=lambda z: -z[2])
    dump('ratings.json', {'d': rows, 'cars': cars[:60], 'slope': round(slope, 2), 'hit': round(float(np.mean(hit)), 3), 'nb': len(hit)})
    print('rated', len(rows), 'drivers; teammate battles called', round(np.mean(hit), 3), 'of', len(hit), 'slope', slope)
    # ---- title odds, season by season
    by = {}
    for i, y, a, b, s, k in OBS:
        by.setdefault(i, []).append((a, b, s, k))
    tm = lambda f, t, y: f['b'][f['off']['T'] + f['ks']['T'][(t, y - 1)]] if (t, y - 1) in f['ks']['T'] else None
    seasons, cal, stage = {}, [], {}
    def dnf_rate(y):
        n = m = 0
        for i, r in enumerate(c['R']):
            if y - 2 <= r[0] < y:
                for z in c['res'][i]:
                    n += 1; m += not z[5].isdigit()
        return min(.35, max(.06, m / max(n, 1)))
    for y in range(1991, ymax + 1):
        ids = [i for i, r in enumerate(c['R']) if r[0] == y]; N = len(ids); done = sum(1 for i in ids if c['res'][i]); champ = c['DS'][str(y)][1][0][0] if done == N else None
        O = []; df = dnf_rate(y)
        for kk in range(0, done + (1 if done < N else 0)):
            seen, pts = {}, {}
            for z in c['res'][ids[min(kk, done - 1)]]:
                seen.setdefault(z[0], z[1])
            lastteam = {}
            for i in ids[:kk]:
                for tab in (c['res'][i], c['spr'][i]):
                    for z in tab:
                        pts[z[0]] = pts.get(z[0], 0) + (z[7] or 0); lastteam[z[0]] = z[1]
            for a in sorted(pts, key=lambda a: -pts[a])[:6]:
                seen.setdefault(a, lastteam[a])
            dr = list(seen); tk = sorted(set(seen.values())); team = [tk.index(seen[a]) for a in dr]
            mu = np.array([SO.prior(lastd(fits[y], a, y), tm(fits[y], seen[a], y)) for a in dr]); obs = {}
            for g, i in enumerate(ids[:kk]):
                for a, b, s, kd in by.get(i, []):
                    if a in seen:
                        obs.setdefault(dr.index(a), []).append((s, (SO.SD['race'] if kd else SO.SD['qual']) * (1 + (kk - 1 - g) * .04)))
            m, C = SO.posterior(mu, team, obs)
            w, mp, _, _ = SO.simulate(m, C, team, [pts.get(a, 0) for a in dr], [bool(c['spr'][i]) for i in ids[kk:]], y, df, 4000, seed=y, last_double=y == 2014)
            p = {DK[a]: float(v) for a, v in zip(dr, w)}; O.append(p)
            if champ is not None:
                f = kk / N; st = 0 if kk == 0 else 1 if f <= .25 else 2 if f <= .5 else 3 if f <= .75 else 4
                stage.setdefault(st, []).append(max(p, key=p.get) == DK[champ]); cal += [(v, a == DK[champ]) for a, v in p.items() if v > .02]
        if champ is not None:
            O.append({DK[champ]: 1.})
        top = sorted({a for p in O for a, v in p.items() if v >= .05}, key=lambda a: -max(p.get(a, 0) for p in O))[:8]
        seasons[y] = {'d': top, 'p': [[int(round(p.get(a, 0) * 1000)) for p in O] for a in top], 'done': done == N}
    cb = []
    for a, b in ((.02, .1), (.1, .25), (.25, .45), (.45, .65), (.65, .85), (.85, 1.01)):
        v = [z for z in cal if a <= z[0] < b]; cb.append([round(float(np.mean([z[0] for z in v])), 3), round(float(np.mean([z[1] for z in v])), 3), len(v)])
    out = {'s': seasons, 'cal': cb, 'stages': [[k, round(float(np.mean(v)), 3), len(v)] for k, v in sorted(stage.items())]}
    # ---- the season ahead
    nx = json.load(open(os.path.join(H, 'next_season.json'), encoding='utf-8')); y = nx['season']
    ids = [i for i, r in enumerate(c['R']) if r[0] == y and c['res'][i]]
    if y in (ymax, ymax + 1):
        f = fits.get(y) or RT.fit([o for o in OBS if o[1] < y], lam=LAM); dix = {k: i for i, k in enumerate(DK)}; tix = {k: i for i, k in enumerate(CK)}
        dr = [d for t in nx['teams'] for d in t[1]]; team = [k for k, t in enumerate(nx['teams']) for d in t[1]]
        mu = np.array([SO.prior(lastd(f, dix.get(d, -1), y), tm(f, tix[nx['teams'][t][0]], y)) for d, t in zip(dr, team)])
        parts = [[lastd(f, dix.get(d, -1), y), tm(f, tix[nx['teams'][t][0]], y)] for d, t in zip(dr, team)]
        obs, pts = {}, {}
        for g, i in enumerate(ids):
            for a, b, s, kd in by.get(i, []):
                if DK[a] in dr:
                    obs.setdefault(dr.index(DK[a]), []).append((s, (SO.SD['race'] if kd else SO.SD['qual']) * (1 + (len(ids) - 1 - g) * .04)))
            for tab in (c['res'][i], c['spr'][i]):
                for z in tab:
                    pts[DK[z[0]]] = pts.get(DK[z[0]], 0) + (z[7] or 0)
        m, C = SO.posterior(mu, team, obs)
        out['next'] = {'y': y, 'teams': nx['teams'], 'new': nx.get('new', {}), 'cal': nx['cal'], 'done': len(ids), 'mu': [round(float(v), 3) for v in m],
                       'L': [[round(float(v), 4) for v in r] for r in np.linalg.cholesky(C + np.eye(len(m)) * 1e-9)], 'pts': [pts.get(d, 0) for d in dr],
                       'parts': [[None if v is None else round(float(v), 2) for v in p] for p in parts], 'race': SO.SD['race'], 'drift': SO.SD['drift'], 'dnf': round(dnf_rate(y), 3)}
        w, mp, _, _ = SO.simulate(m, C, team, [pts.get(d, 0) for d in dr], [bool(z[2]) for z in nx['cal'][len(ids):]], y, dnf_rate(y), 20000)
        print('next season:', sorted([(round(float(v), 3), d) for v, d in zip(w, dr)], reverse=True)[:8])
    dump('odds.json', out); print('title odds stages', out['stages'], cb)


def alt():
    o = {}
    for i, r in enumerate(c['R']):
        res = c['res'][i]; x = []
        L = None
        if i in LAPS:
            L = json.load(open(os.path.join(DATA, 'laps', '%d-%d.json' % (r[0], r[1]))))['L']
        for z in res:
            st = c['SK'][z[15]]
            if z[5].isdigit() or NOSTART.search(st) or z[5] in ('D', 'E', 'F', 'W'):
                continue
            pos = None
            if L and z[8]:
                k = min(int(z[8]), len(L)) - 1
                pos = next((t[1] for t in L[k][1] if t[0] == DK[z[0]]), None)
            kind = 'a' if CRASH.search(st) or st in ('Damage', 'Debris') else 'r' if st in ('Retired', 'Not classified', 'Finished') or re.match(r'\+\d', st) else 'm'
            x.append([z[0], pos or z[3] or None, kind, int(z[8] or 0)])
        if x:
            o[i] = x
    dump('alt.json', o); print('retirements listed for', len(o), 'races')


def strat_and_style():
    # ---- tyre model for each dry race
    out, wear = {}, {}
    pits = json.load(open(os.path.join(DATA, 'pits.json')))
    for p in sorted(glob.glob(os.path.join(DATA, 'tel', '*-s.json'))):
        S = json.load(open(p)); y, rd = S['y'], S['r']; key = '%d-%d' % (y, rd)
        rows = []
        inter = sum(1 for d in S['d'] for s in d['st'] if s[0] in 'IW'); allst = sum(len(d['st']) for d in S['d'])
        rec = {'n': S['name'], 'cir': S['cir'], 'laps': S['laps'], 'wet': bool(inter > .12 * allst)}
        for di, d in enumerate(S['d']):
            pin = set(d['pin']); st = d['st']
            for k, ln in enumerate(d['n']):
                t = d['t'][k]
                if t is None or ln < 3 or ln in pin or ln - 1 in pin or d['fl'][k] != '1' or (k and d['fl'][k - 1] != '1'):
                    continue
                s = [q for q in st if q[1] <= ln][-1]
                if s[0] not in 'SMHUX' + 'C':
                    continue
                rows.append((di, ln, s[0], s[2] + ln - s[1], t))
        if rec['wet'] or len(rows) < 200:
            out[key] = rec; continue
        t = np.array([r[4] for r in rows]); base = np.median(t); ok = np.abs(t / base - 1) < .05; rows = [r for r, o in zip(rows, ok) if o]
        def design(rows, comps, n):
            X = np.zeros((len(rows), n + 1 + 2 * len(comps)))
            for k, (di, ln, cp, age, _) in enumerate(rows):
                X[k, di] = 1; X[k, n] = ln - S['laps'] / 2; j = comps.index(cp); X[k, n + 1 + 2 * j] = 1; X[k, n + 2 + 2 * j] = age
            return X
        cnt = {}
        for r in rows:
            cnt[r[2]] = cnt.get(r[2], 0) + 1
        comps = sorted(k for k, v in cnt.items() if v >= 40); rows = [r for r in rows if r[2] in comps]; n = len(S['d'])
        sc = base / 90
        pri = np.zeros(n + 1 + 2 * len(comps)); lam = np.zeros_like(pri); lam[:n] = 1e-3; pri[n] = -.055 * sc; lam[n] = 60000
        for j, cp in enumerate(comps):
            pri[n + 1 + 2 * j] = {'S': -.35, 'M': 0, 'H': .3}.get(cp, 0) * sc; lam[n + 1 + 2 * j] = 60; pri[n + 2 + 2 * j] = {'S': .09, 'M': .06, 'H': .04}.get(cp, .06) * sc; lam[n + 2 + 2 * j] = 6000
        def solve(rows, it=6):
            X = design(rows, comps, n); yv = np.array([r[4] for r in rows]); w = np.ones(len(yv)); pr = pri.copy(); pr[:n] = np.median(yv)
            for _ in range(it):
                A = X.T @ (w[:, None] * X) + np.diag(lam); b = np.linalg.solve(A, X.T @ (w * yv) + lam * pr); e = yv - X @ b; s = np.median(np.abs(e)) * 1.48 + .05; w = 1 / np.maximum(1, np.abs(e) / (1.5 * s))
            return b, e
        # held-out check: whole stints left out, driver level kept from the rest of the race
        grp = np.array([(r[0] * 7 + r[1] // 10) % 5 for r in rows]); err = []
        for g in range(5):
            tr = [r for r, q in zip(rows, grp) if q != g]; te = [r for r, q in zip(rows, grp) if q == g]
            if te and tr:
                b, _ = solve(tr); err += list(np.abs(np.array([r[4] for r in te]) - design(te, comps, n) @ b))
        b, e = solve(rows)
        pc = pits.get(S['cir'], {}); me = [z for z in pc.get('races', []) if z['y'] == y and z['rd'] == rd]
        rec.update({'fuel': round(b[n], 4), 'cp': {cp: [round(b[n + 1 + 2 * j], 3), round(max(0, b[n + 2 + 2 * j]), 4)] for j, cp in enumerate(comps)}, 'drv': [round(v, 3) for v in b[:n]], 'mae': round(float(np.median(err)), 3),
                    'pit': (me and me[0]['normal']) or pc.get('normal') or 22, 'scpit': pc.get('scLoss') or 11})
        rec['sc'] = sorted({d['n'][k] for d in S['d'][:12] for k in range(len(d['n'])) if d['fl'][k] in '4567'})
        out[key] = rec
        for di, d in enumerate(S['d']):
            k = [q for q, r in enumerate(rows) if r[0] == di]
            if len(k) >= 25:
                a = np.array([rows[q][3] for q in k], float); wear[(key, d['c'])] = (float(np.polyfit(a - a.mean(), e[k], 1)[0] / sc), d['id'], d['tm'], y)
    dump('strat.json', out); ma = [v['mae'] for v in out.values() if 'mae' in v]; print('tyre models', len(ma), 'median held-out miss', np.median(ma))
    # ---- driving styles: how far each driver sits from the field at each corner, with the car taken out
    MET = ['brake', 'slow', 'med', 'fast', 'throttle', 'full', 'coast', 'wear']
    raw = []
    for p in sorted(glob.glob(os.path.join(H, 'style', '*.json'))):
        S = json.load(open(p)); key = '%d-%d' % (S['y'], S['r'])
        if S['wet']:
            continue
        D = S['d']; corners = sorted({k for d in D.values() for k in d['c']}); acc = {a: {m: [] for m in MET} for a in D}
        for k in corners:
            vs = {a: D[a]['c'][k] for a in D if k in D[a]['c']}
            if len(vs) < 8:
                continue
            mv = np.median([e['v'] for e in vs.values()]); mt = 'slow' if mv < 130 else 'med' if mv < 200 else 'fast'
            for a, e in vs.items():
                acc[a][mt].append(np.clip(e['v'] - mv, -25, 25))
            for q, m_ in (('b', 'brake'), ('t', 'throttle')):
                h = {a: e[q] for a, e in vs.items() if q in e}
                if len(h) >= 8:
                    mb = np.median(list(h.values()))
                    for a, v in h.items():
                        acc[a][m_].append(np.clip(v - mb, -40, 40))
        for m_ in ('full', 'coast'):
            md = np.median([d[m_] for d in D.values()])
            for a, d in D.items():
                acc[a][m_].append((d[m_] - md) * 100)
        for a in D:
            if (key, a) in wear:
                acc[a]['wear'].append(wear[(key, a)][0] * 1000)
            if D[a].get('id'):
                raw.append((D[a]['id'], D[a]['tm'], S['y'], {m: float(np.mean(v)) for m, v in acc[a].items() if v}))
    ids = sorted({r[0] for r in raw}); tms = sorted({(r[1], r[2]) for r in raw}); nr = {a: sum(r[0] == a for r in raw) for a in ids}
    eff, rw, rel = {a: {} for a in ids}, {a: {} for a in ids}, {}
    for m in MET:
        R = [r for r in raw if m in r[3]]
        X = np.zeros((len(R), len(ids) + len(tms))); y = np.array([r[3][m] for r in R])
        for k, r in enumerate(R):
            X[k, ids.index(r[0])] = 1; X[k, len(ids) + tms.index((r[1], r[2]))] = 1
        s = y.std(); lam = np.r_[np.full(len(ids), 8.), np.full(len(tms), 4.)]
        b = np.linalg.solve(X.T @ X + np.diag(lam), X.T @ y)
        for k, a in enumerate(ids):
            eff[a][m] = b[k]; v = [r[3][m] for r in R if r[0] == a]; rw[a][m] = float(np.mean(v)) if v else 0
        # does the trait repeat? fit odd and even races separately and compare
        bb = []
        for h in (0, 1):
            q = np.arange(len(R)) % 2 == h; bb.append(np.linalg.solve(X[q].T @ X[q] + np.diag(lam), X[q].T @ y[q]))
        g = [k for k, a in enumerate(ids) if nr[a] >= 20]; rel[m] = round(float(np.corrcoef(bb[0][g], bb[1][g])[0, 1]), 2)
    good = [a for a in ids if nr[a] >= 20]; Z = np.array([[eff[a][m] for m in MET] for a in good]); mu, sd = Z.mean(0), Z.std(0); Z = (Z - mu) / sd
    ZR = np.array([[rw[a][m] for m in MET] for a in good]); ZR = (ZR - ZR.mean(0)) / ZR.std(0)
    wt = np.array([max(0, rel[m]) for m in MET]); U, sv, Vt = np.linalg.svd(Z * wt, full_matrices=False); XY = U[:, :2] * sv[:2]
    d = []
    for k, a in enumerate(good):
        dist = np.sqrt((((Z - Z[k]) * wt) ** 2).sum(1)); o = np.argsort(dist)[1:4]
        d.append({'id': a, 'n': nr[a], 'z': [round(float(v), 2) for v in Z[k]], 'raw': [round(float(v), 2) for v in ZR[k]], 'v': [round(float(eff[a][m]), 2) for m in MET], 'xy': [round(float(v), 2) for v in XY[k]], 'near': [[good[j], round(float(dist[j]), 2)] for j in o],
                  'far': good[int(np.argmax(dist))], 'tm': [r[1] for r in raw if r[0] == a][-1], 'y': [min(r[2] for r in raw if r[0] == a), max(r[2] for r in raw if r[0] == a)]})
    dump('style.json', {'m': MET, 'rel': rel, 'd': d, 'laps': len(raw), 'ax': [[round(float(v), 2) for v in Vt[0]], [round(float(v), 2) for v in Vt[1]]]}); print('styles for', len(d), 'drivers; repeatability', rel)


LAPS = set(c['laps'])
if __name__ == '__main__':
    only = sys.argv[2:] or ['wp', 'odds', 'alt', 'strat']
    if 'wp' in only: win_prob()
    if 'odds' in only: ratings_and_odds()
    if 'alt' in only: alt()
    if 'strat' in only: strat_and_style()
