"""Features for the in-race win probability model: what is known at the end of each lap."""
import re
import numpy as np

NAMES = ['pos', 'lead', 'lead_f', 'gap', 'gap_f', 'gap_need', 'lapped', 'form', 'form_f', 'grid', 'grid_f', 'pace', 'pace_f', 'stops', 'stops_f', 'pos_f', 'ahead2', 'pole']
IDX_LEAD = 1


def secs(t):
    m = re.match(r'^(?:(\d+):)?(?:(\d+):)?(\d+(?:\.\d+)?)$', str(t))
    if not m:
        return None
    a, b, s = m.groups()
    return (int(a) * 3600 + int(b) * 60 if b else int(a) * 60 if a else 0) + float(s)


def form_table(c):
    """recent form before each race: smoothed share of cars beaten, carried across seasons, half car and half driver"""
    D, T, out = {}, {}, {}
    for i in range(len(c['R'])):
        res = c['res'][i]
        out[i] = {z[0]: .5 * D.get(z[0], .35) + .5 * T.get((z[1], c['R'][i][0]), T.get((z[1], c['R'][i][0] - 1), .35)) for z in res}
        n = len(res)
        if n < 5:
            continue
        ts = {}
        for z in res:
            st = c['SK'][z[15]]
            fin = z[5].isdigit()
            if not fin and not re.search('Accident|Collision|Spun', st):
                continue  # a car failure says little about pace
            q = max(0., 1 - (z[6] - 1) / (min(n, 20) - 1)) if fin else .1
            q = q ** 2
            D[z[0]] = D.get(z[0], .35) * .8 + q * .2
            ts.setdefault(z[1], []).append(q)
        for k, v in ts.items():
            key = (k, c['R'][i][0]); p = T.get(key, T.get((k, key[1] - 1), .35))
            T[key] = p * .8 + max(v) * .2
    return out


def race_rows(c, i, d, form):
    L = d['L']
    if len(L) < 10:
        return None
    drv = []
    for l in L:
        for t in l[1]:
            if t[0] not in drv:
                drv.append(t[0])
    ix = {k: j for j, k in enumerate(drv)}; m = len(drv)
    n = len(L); cum = np.zeros(m); T = np.full((n, m), np.nan); P = np.full((n, m), np.nan); lt = np.full((n, m), np.nan)
    ok = np.ones(m, bool); done = np.zeros(m, int)
    for k, (ln, ts) in enumerate(L):
        seen = np.zeros(m, bool)
        for a, p, t in ts:
            j = ix[a]; s = secs(t)
            if s is None:
                continue
            seen[j] = True; cum[j] += s; lt[k, j] = s; P[k, j] = p or 99; done[j] = k + 1; T[k, j] = cum[j]
        # a red flag closes the field up and scrambles the running totals: restart the gaps from the order on the road
        if k >= 1 and seen.sum() > 3:
            typ = np.nanmedian(lt[max(0, k - 12):k + 1]) if k > 3 else (np.nanmin(lt[1:k + 1]) if k > 1 else np.nanmedian(lt[k]))
            if np.nanmedian(lt[k, seen]) > 2.2 * typ or np.nanmax(lt[k, seen]) > 6 * typ:
                o = [j for j in np.argsort(np.where(seen, P[k], 1e9)) if seen[j]]; base = cum[o[0]]
                for q, j in enumerate(o):
                    cum[j] = base + 1.2 * q; T[k, j] = cum[j]
    keys = {c['DK'][z[0]]: z for z in c['res'][i]}
    grid = np.array([(keys[a][3] or 25) if a in keys else 25 for a in drv], float)
    fm = np.array([form[i].get(keys[a][0], .3) if a in keys else .3 for a in drv])
    stops = {}
    for p in d['P']:
        stops.setdefault(p[0], []).append(p[1])
    X, A, laps, G = [], [], [], []
    N = n
    med = np.nanmedian(lt[1:]) if n > 1 else 90
    for k in range(n - 1):
        lead_t = np.nanmin(np.where(P[k] == np.nanmin(P[k]), T[k], np.nan))
        # cars still running: set a time on this lap, or are lapped and will set one later
        alive = np.zeros(m, bool)
        pos = np.full(m, 30.); gap = np.full(m, 200.); lapped = np.zeros(m)
        for j in range(m):
            if np.isfinite(T[k, j]):
                alive[j] = True; pos[j] = P[k, j]; gap[j] = max(0, T[k, j] - lead_t); lapped[j] = gap[j] > med * .95
        if alive.sum() < 2:
            continue
        # pace over the last few laps against the median of the leading ten, ignoring slow laps
        a0 = max(1, k - 4); pc = np.zeros(m)
        if k >= 3:
            w = lt[a0:k + 1]; best = np.argsort(np.where(alive, pos, 99))[:10]
            ref = np.nanmedian(np.where(np.isfinite(w[:, best]), w[:, best], np.nan), axis=1, keepdims=True)
            dd = np.where(np.abs(w - ref) < med * .06, w - ref, np.nan)
            with np.errstate(all='ignore'):
                import warnings
                with warnings.catch_warnings():
                    warnings.simplefilter('ignore'); pc = np.nanmedian(dd, axis=0)
            pc = np.clip(np.nan_to_num(pc / med * 90), -2, 3)
        f = (k + 1) / N; left = N - k - 1
        st = np.array([sum(1 for q in stops.get(a, []) if q <= k + 1) for a in drv], float)
        if stops:
            top = np.argsort(np.where(alive, pos, 99))[:8]; st = np.clip(st - np.median(st[top]), -2, 2)
        else:
            st = np.zeros(m)
        lp = np.log(pos); g1 = np.log1p(gap)
        need = gap / (left + 1.5) * 90 / med
        x = np.stack([lp, (pos == np.nanmin(np.where(alive, pos, np.nan))) * 1., (pos == 1) * f, g1, g1 * f, np.minimum(need, 8), lapped, fm, fm * (1 - f), np.log(np.minimum(grid, 26)), np.log(np.minimum(grid, 26)) * (1 - f),
                      pc, pc * (1 - f), st, st * f, lp * f, np.maximum(0, pos - 3) ** .5, (grid == 1) * (1 - f)], 1)
        X.append(x); A.append(alive); laps.append(k + 1); G.append(gap)
    return {'drv': drv, 'x': X, 'alive': A, 'laps': laps, 'N': N, 'gap': G, 'pos': P}
