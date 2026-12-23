"""Title odds: simulate the rest of a season from what was known at the time."""
import re
import numpy as np

COEF = {'c': -0.11, 'd': 1.0, 'T': .73, 'noD': -.275, 'noT': -.43}
SD = {'team': .34, 'drv': .27, 'race': .58, 'qual': .75, 'drift': .16}
FAIL = re.compile('Accident|Collision|Spun|Did not|Withdrew|Disqual|Excluded|Finished|Lap', re.I)


def points(y):
    return ([25, 18, 15, 12, 10, 8, 6, 4, 2, 1] if y >= 2010 else [10, 8, 6, 5, 4, 3, 2, 1] if y >= 2003 else [10, 6, 4, 3, 2, 1] if y >= 1991 else [9, 6, 4, 3, 2, 1])


def sprint_points(y):
    return [3, 2, 1] if y == 2021 else [8, 7, 6, 5, 4, 3, 2, 1] if y >= 2022 else []


def prior(d, T):
    """mean strength from last year's driver rating and car rating (None = newcomer)"""
    k = COEF
    return k['c'] + (k['d'] * d if d is not None else k['noD']) + (k['T'] * T if T is not None else k['noT'])


def posterior(mu, team, obs, sd=SD):
    """obs: {j: [(score, sd)]} -> mean and covariance after what has been seen this season"""
    n = len(mu); t = np.array(team)
    C = (t[:, None] == t[None]) * sd['team'] ** 2 + np.eye(n) * sd['drv'] ** 2
    js = [j for j in obs if obs[j]]
    if js:
        w = np.array([sum(1 / s ** 2 for _, s in obs[j]) for j in js]); y = np.array([sum(v / s ** 2 for v, s in obs[j]) for j in js]) / w
        K = C[:, js] @ np.linalg.inv(C[np.ix_(js, js)] + np.diag(1 / w))
        m = mu + K @ (y - mu[js]); C = C - K @ C[js]
    else:
        m = mu.copy()
    return m, C


def simulate(m, C, team, base, sched, y, dnf, sims=4000, seed=1, sd=SD, last_double=False):
    """base: points already scored; sched: list of has-sprint flags for the races left. Returns title share and mean points"""
    rng = np.random.default_rng(seed); n = len(m); t = np.array(team)
    L = np.linalg.cholesky(C + np.eye(n) * 1e-9)
    S = m + rng.standard_normal((sims, n)) @ L.T
    frac = min(1., len(sched) / 12)
    td = rng.standard_normal((sims, t.max() + 1)) * sd['drift'] * frac ** .5
    S = S + td[:, t]
    P = np.zeros((sims, n)) + np.array(base, float); W = np.zeros((sims, n))
    pt = np.zeros(n); q = points(y); pt[:min(n, len(q))] = q[:n]
    sp = np.zeros(n); q = sprint_points(y); sp[:min(n, len(q))] = q[:n]
    for k, spr in enumerate(sched):
        x = S + rng.standard_normal((sims, n)) * sd['race']
        x = np.where(rng.random((sims, n)) < dnf, -99 + x, x)
        o = np.argsort(-x, 1); r = np.empty_like(o); np.put_along_axis(r, o, np.arange(n)[None].repeat(sims, 0), 1)
        g = pt[r] * (x > -50); P += g * (2 if last_double and k == len(sched) - 1 else 1); W += r == 0
        if spr:
            x = S + rng.standard_normal((sims, n)) * sd['race']; o = np.argsort(-x, 1); np.put_along_axis(r, o, np.arange(n)[None].repeat(sims, 0), 1); P += sp[r]
    b = (P + W * 1e-3 + rng.random((sims, n)) * 1e-5).argmax(1)
    return np.bincount(b, minlength=n) / sims, P.mean(0), P, W
