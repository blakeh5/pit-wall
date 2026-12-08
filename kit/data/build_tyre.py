"""Build public/tyre.json: Pirelli-style circuit ratings for the current calendar.

usage: python3 -I build_tyre.py <tracing_insights_root> <pirelli.json> <out.json>

From TracingInsights telemetry (median of up to ~36 race laps per circuit):
  braking, traction, lateral, tyre stress (combined load), downforce (share of the lap off full throttle),
  top speed, average speed, full-throttle share
From TracingInsights session lap times (2025 and 2026):
  track evolution = median gain from each driver's best first-practice lap to their best qualifying lap
From Pirelli (kit/data/pirelli.json, typed in from Pirelli's race previews):
  asphalt abrasion, asphalt grip, the three compounds nominated
Each telemetry metric is scored 1-5 against the other current circuits (lowest = 1, highest = 5).
"""
import glob, json, math, os, statistics, sys

ROOT, PIR, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
G = 9.81

# circuitId -> [(season, Grand Prix folder)], first with telemetry wins
# Hungaroring uses 2025: the 2026 race telemetry has degraded position data (cornering load reads about a third of normal)
SRC = {
    'albert_park': [('2026', 'Australian')], 'americas': [('2026', 'United States')], 'baku': [('2026', 'Azerbaijan')],
    'catalunya': [('2026', 'Barcelona')], 'hungaroring': [('2025', 'Hungarian')], 'interlagos': [('2026', 'São Paulo')],
    'losail': [('2026', 'Qatar')], 'madring': [('2026', 'Spanish')], 'marina_bay': [('2026', 'Singapore')],
    'miami': [('2026', 'Miami')], 'monaco': [('2026', 'Monaco')], 'monza': [('2026', 'Italian')],
    'red_bull_ring': [('2026', 'Austrian')], 'rodriguez': [('2026', 'Mexico City')], 'sepang': [('2026', 'Bahrain')],
    'shanghai': [('2026', 'Chinese')], 'silverstone': [('2026', 'British')], 'spa': [('2026', 'Belgian')],
    'suzuka': [('2026', 'Japanese')], 'vegas': [('2026', 'Las Vegas')], 'villeneuve': [('2026', 'Canadian')],
    'yas_marina': [('2026', 'Abu Dhabi'), ('2025', 'Abu Dhabi')], 'zandvoort': [('2026', 'Dutch')],
}
# same layout in both seasons, so both feed track evolution
EVO = {k: [(s, g) for s, g in v] + ([('2025', v[0][1])] if k not in ('madring', 'sepang', 'catalunya') and v[0][0] == '2026' else []) for k, v in SRC.items()}
EVO['catalunya'] = [('2026', 'Barcelona'), ('2025', 'Spanish')]


def smooth(a, k=2):
    n = len(a)
    return [sum(a[max(0, i - k):i + k + 1]) / len(a[max(0, i - k):i + k + 1]) for i in range(n)]


def lap_metrics(t):
    sp, d, thr = t['speed'], t['distance'], t['throttle']
    ax, ay = t.get('acc_x'), t.get('acc_y')
    if not ax or not ay or len(sp) < 100 or None in sp or None in d:
        return None
    num = lambda a: isinstance(a, (int, float))
    if sum(map(num, ay)) < .8 * len(ay) or sum(map(num, ax)) < .8 * len(ax):
        return None  # some laps were logged without position or acceleration data
    f = lambda a: a if num(a) else 0
    ax = smooth([f(a) for a in ax]); ay = smooth([f(a) for a in ay]); tm = t['time']
    L = d[-1] - d[0]
    if L < 2500:
        return None
    br = tr = lat = en = ft = 0.0
    T = [0.0, 0.0, 0.0, 0.0]  # estimated work per tyre: FL, FR, RL, RR
    # time-weighted: average load over the lap, so slow twisty circuits aren't undercounted
    for i in range(1, len(sp)):
        ds, dt = d[i] - d[i - 1], tm[i] - tm[i - 1]
        if ds <= 0 or ds > 200 or dt <= 0 or dt > 1:
            continue
        x, y = ax[i], ay[i]
        if x < -G:
            br += -x * dt
        if x > 0 and sp[i] < 200:
            tr += x * dt
        if abs(y) > G:
            lat += abs(y) * dt
        en += math.hypot(x, y) * dt
        # simple load model: braking mostly on the fronts, traction on the rears,
        # cornering on the outside pair (acc_y > 0 is a left-hand turn, so the right side is outside)
        if x < 0:
            T[0] += .4 * -x * dt; T[1] += .4 * -x * dt; T[2] += .1 * -x * dt; T[3] += .1 * -x * dt
        else:  # at high speed the push is limited by power and drag, not tyre grip
            w = .5 if sp[i] < 200 else .15
            T[2] += w * x * dt; T[3] += w * x * dt
        a = abs(y) * dt
        if y > 0:
            T[1] += .55 * .8 * a; T[3] += .45 * .8 * a; T[0] += .55 * .2 * a; T[2] += .45 * .2 * a
        else:
            T[0] += .55 * .8 * a; T[2] += .45 * .8 * a; T[1] += .55 * .2 * a; T[3] += .45 * .2 * a
        if (thr[i] or 0) >= 98:
            ft += ds
    t_lap = t['time'][-1]
    return {'fl': T[0] / t_lap, 'fr': T[1] / t_lap, 'rl': T[2] / t_lap, 'rr': T[3] / t_lap, 'brake': br / t_lap, 'traction': tr / t_lap, 'lateral': lat / t_lap, 'energy': en / t_lap, 'ft': ft / L,
            'top': max(sp), 'avg': L / t_lap * 3.6, 'lap': t_lap, 'pk_brake': sorted(-v for v in ax)[-max(1, len(ax) // 100)] / G,
            'pk_lat': sorted(abs(v) for v in ay)[-max(1, len(ay) // 100)] / G}


def circuit(cid):
    for season, gp in SRC[cid]:
        files = sorted(glob.glob(os.path.join(ROOT, 'ti' + season, gp + ' Grand Prix', 'Race', '*', '*_tel.json')))
        laps = []
        for f in files:
            try:
                m = lap_metrics(json.load(open(f, encoding='utf-8'))['tel'])
            except Exception:
                m = None
            if m:
                laps.append(m)
        if len(laps) >= 6:
            med_lap = statistics.median(m['lap'] for m in laps)
            laps = [m for m in laps if m['lap'] < med_lap * 1.05]  # drop safety-car and pit laps
            out = {k: statistics.median(m[k] for m in laps) for k in laps[0]}
            out['n'] = len(laps); out['src'] = season + ' ' + gp + ' GP'
            return out
    return None


def evolution(cid):
    gains = []
    for season, gp in EVO[cid]:
        base = os.path.join(ROOT, 'ti' + season, gp + ' Grand Prix')
        best = {}
        for sess in ('Practice 1', 'Qualifying'):
            p = os.path.join(base, sess, 'session_laptimes.json')
            if not os.path.exists(p):
                break
            s = json.load(open(p, encoding='utf-8'))
            b = {}
            for t, drv, pin, pout in zip(s['time'], s['drv'], s['pin'], s['pout']):
                if not isinstance(t, (int, float)) or pin not in ('None', None) or pout not in ('None', None):
                    continue
                if t < b.get(drv, 1e9):
                    b[drv] = t
            best[sess] = b
        if len(best) < 2:
            continue
        g = [(best['Practice 1'][d] - best['Qualifying'][d]) / best['Practice 1'][d] * 100
             for d in best['Practice 1'] if d in best['Qualifying']]
        g = [x for x in g if -1 < x < 8]
        if len(g) >= 8:
            gains.append(statistics.median(g))
    return round(statistics.mean(gains), 2) if gains else None


rows = {}
for cid in SRC:
    m = circuit(cid)
    if not m:
        print('no telemetry', cid); continue
    m['evo'] = evolution(cid)
    rows[cid] = m
    print(cid, m['n'], m['src'], {k: round(v, 2) for k, v in m.items() if isinstance(v, float)})


def score(key, invert=False):
    vals = [r[key] for r in rows.values() if r.get(key) is not None]
    lo, hi = min(vals), max(vals)
    for r in rows.values():
        if r.get(key) is None:
            continue
        f = (r[key] - lo) / (hi - lo) if hi > lo else .5
        r['s_' + key] = round(1 + 4 * ((1 - f) if invert else f), 1)


for k in ('brake', 'traction', 'lateral', 'energy', 'evo'):
    score(k)
score('ft', invert=True)  # less full throttle -> more downforce

pir = json.load(open(PIR, encoding='utf-8'))
out = {'note': pir.get('_note', ''), 'year': pir.get('year'), 'tracks': {}}
for cid, r in rows.items():
    p = pir.get('tracks', {}).get(cid, {})
    out['tracks'][cid] = {
        'src': r['src'], 'laps': r['n'],
        'score': {'braking': r['s_brake'], 'traction': r['s_traction'], 'lateral': r['s_lateral'], 'stress': r['s_energy'],
                  'downforce': r['s_ft'], 'evolution': r.get('s_evo'), 'abrasion': p.get('abrasion'), 'grip': p.get('grip')},
        'raw': {'braking': round(r['brake'], 2), 'traction': round(r['traction'], 2), 'lateral': round(r['lateral'], 2),
                'stress': round(r['energy'], 2), 'ft': round(r['ft'] * 100), 'top': round(r['top']), 'avg': round(r['avg']),
                'pkBrake': round(r['pk_brake'], 1), 'pkLat': round(r['pk_lat'], 1), 'evolution': r['evo']},
        'compounds': p.get('compounds'), 'note': p.get('note'),
        'tyres': [round(r[k], 2) for k in ('fl', 'fr', 'rl', 'rr')],
    }
with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
print('wrote', len(out['tracks']))
