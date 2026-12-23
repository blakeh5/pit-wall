"""Driver ratings: one regression over every result since 1950 that splits each score into
driver + driver's form that year + car that year + how strong the field was that year."""
import numpy as np
from scipy.stats import norm
import scipy.sparse as sp
from scipy.sparse.linalg import splu
from scipy.linalg import cho_factor, cho_solve

LAM = {'D': 4., 'd': 30., 'T': 3., 'Y': 60.}


def observations(c, upto=None):
    O = []  # race idx, year, driver, team, score, kind (0 qualifying, 1 race)
    for i, r in enumerate(c['R']):
        if upto and r[0] >= upto:
            break
        if c['CIK'][r[2]] == 'indianapolis' and r[0] < 1961:
            continue
        res = c['res'][i]
        if len(res) < 6:
            continue
        q = [z for z in c['q'][i] if z[3]] if r[0] >= 1994 else []
        if len(q) >= 8:
            order = [(z[0], z[1]) for z in sorted(q, key=lambda z: z[3])]
        else:
            g = sorted([z for z in res if z[3]], key=lambda z: z[3]); order = [(z[0], z[1]) for z in g]
        for kind, od in ((0, order), (1, [(z[0], z[1]) for z in res if z[5].isdigit()])):
            seen, od2 = set(), []
            for a in od:
                if a[0] not in seen:
                    seen.add(a[0]); od2.append(a)
            n = len(od2)
            if n < (8 if kind == 0 else 5):
                continue
            for k, (a, b) in enumerate(od2):
                O.append((i, r[0], a, b, norm.ppf(1 - (k + .5) / n), kind))
    return O


def fit(O, var=False, lam=LAM):
    ks = {'D': {}, 'd': {}, 'T': {}, 'Y': {}}
    def ix(k, v):
        m = ks[k]; return m.setdefault(v, len(m))
    rows = [(ix('D', a), ix('d', (a, y)), ix('T', (b, y)), ix('Y', y)) for _, y, a, b, _, _ in O]
    n = {k: len(v) for k, v in ks.items()}; off = {'D': 0, 'd': n['D'], 'T': n['D'] + n['d'], 'Y': n['D'] + n['d'] + n['T']}
    N = sum(n.values()); R = np.array(rows); m = len(R)
    A = sp.csr_matrix((np.ones(4 * m), (np.repeat(np.arange(m), 4), (R + np.array([off['D'], off['d'], off['T'], off['Y']])).ravel())), (m, N))
    y = np.array([o[4] for o in O])
    # a car's two results in one weekend are not independent, so each counts for less than one
    w = np.full(m, .6)
    lamv = np.concatenate([np.full(n[k], lam[k]) for k in ('D', 'd', 'T', 'Y')])
    H = (A.T @ sp.diags(w) @ A + sp.diags(lamv)).toarray(); cf = cho_factor(H)
    b = cho_solve(cf, A.T @ (w * y))
    s2 = float((w * (y - A @ b) ** 2).sum() / w.sum())
    out = {'b': b, 'ks': ks, 'off': off, 's2': s2}
    if var:
        out['cov'] = cho_solve(cf, np.eye(N)) * s2
    return out


def driver_year(F, a, y):
    D, d = F['ks']['D'], F['ks']['d']
    if a not in D:
        return None
    v = F['b'][D[a]]
    return v + (F['b'][F['off']['d'] + d[(a, y)]] if (a, y) in d else 0)
