"""Build Pit Wall's self-hosted history files from the TracingInsights RaceData CSVs
(Ergast-schema mirror, https://github.com/TracingInsights/RaceData).

usage: python3 -I build_hist.py <csv dir> <public dir>

Writes:
  data/core.json            every race, result, qualifying, sprint and final standings (compact)
  data/laps/<year>-<rd>.json lap-by-lap positions and pit stops for one race
"""
import csv, hashlib, json, os, sys

src, pub = sys.argv[1], sys.argv[2]
N = '\\N'


def rows(name):
    with open(os.path.join(src, name), newline='', encoding='utf-8') as f:
        return list(csv.DictReader(f))


def v(x):
    return None if x in (N, '', None) else x


def num(x):
    x = v(x)
    if x is None:
        return None
    try:
        f = float(x)
        return int(f) if f == int(f) else f
    except ValueError:
        return x


drivers = {d['driverId']: d for d in rows('drivers.csv')}
cons = {c['constructorId']: c for c in rows('constructors.csv')}
circs = {c['circuitId']: c for c in rows('circuits.csv')}
status = {s['statusId']: s['status'] for s in rows('status.csv')}
races = sorted(rows('races.csv'), key=lambda r: (int(r['year']), int(r['round'])))
ridx = {r['raceId']: i for i, r in enumerate(races)}

D = {d['driverRef']: [v(d['number']), v(d['code']), d['forename'], d['surname'], v(d['dob']), d['nationality'], v(d['url'])]
     for d in drivers.values()}
C = {c['constructorRef']: [c['name'], c['nationality'], v(c['url'])] for c in cons.values()}
CI = {c['circuitRef']: [c['name'], c['location'], c['country'], v(c['lat']), v(c['lng']), v(c['url'])] for c in circs.values()}

SESS = [('fp1', 'FirstPractice'), ('fp2', 'SecondPractice'), ('fp3', 'ThirdPractice'), ('quali', 'Qualifying'), ('sprint', 'Sprint')]
R = []
for r in races:
    s = {}
    for k, name in SESS:
        d = v(r.get(k + '_date'))
        if d:
            s[name] = [d, v(r.get(k + '_time'))]
    R.append([int(r['year']), int(r['round']), circs[r['circuitId']]['circuitRef'], r['name'], r['date'], v(r['time']), v(r['url']), s])

dref = lambda i: drivers[i]['driverRef']
cref = lambda i: cons[i]['constructorRef']

res = [[] for _ in races]
for x in rows('results.csv'):
    res[ridx[x['raceId']]].append([
        dref(x['driverId']), cref(x['constructorId']), v(x['number']), num(x['grid']), num(x['position']), x['positionText'],
        num(x['positionOrder']), num(x['points']), num(x['laps']), v(x['time']), num(x['milliseconds']),
        num(x['fastestLap']), num(x['rank']), v(x['fastestLapTime']), v(x['fastestLapSpeed']), status.get(x['statusId'], '')])
for a in res:
    a.sort(key=lambda z: z[6] or 999)

spr = [[] for _ in races]
for x in rows('sprint_results.csv'):
    spr[ridx[x['raceId']]].append([
        dref(x['driverId']), cref(x['constructorId']), v(x['number']), num(x['grid']), num(x['position']), x['positionText'],
        num(x['positionOrder']), num(x['points']), num(x['laps']), v(x['time']), num(x['milliseconds']),
        num(x['fastestLap']), num(x.get('rank')), v(x['fastestLapTime']), None, status.get(x['statusId'], '')])
for a in spr:
    a.sort(key=lambda z: z[6] or 999)

qual = [[] for _ in races]
for x in rows('qualifying.csv'):
    qual[ridx[x['raceId']]].append([dref(x['driverId']), cref(x['constructorId']), v(x['number']), num(x['position']),
                                    v(x['q1']), v(x['q2']), v(x['q3'])])
for a in qual:
    a.sort(key=lambda z: z[3] or 999)


def final_standings(fname, key, refn):
    by_race = {}
    for x in rows(fname):
        by_race.setdefault(ridx[x['raceId']], []).append(x)
    out = {}
    for i in sorted(by_race):
        y = R[i][0]
        out[y] = (R[i][1], by_race[i])  # later rounds overwrite earlier ones
    final = {}
    for y, (rd, lst) in out.items():
        lst.sort(key=lambda z: int(z['position']) if v(z['position']) else 999)
        final[y] = [rd, [[refn(z[key]), num(z['points']), num(z['position']), z['positionText'], num(z['wins'])] for z in lst]]
    return final


DS = final_standings('driver_standings.csv', 'driverId', dref)
CS = final_standings('constructor_standings.csv', 'constructorId', cref)

# lap-by-lap and pit stops, one file per race
laps = {}
for x in rows('lap_times.csv'):
    laps.setdefault(ridx[x['raceId']], []).append(x)
pits = {}
for x in rows('pit_stops.csv'):
    pits.setdefault(ridx[x['raceId']], []).append(x)
os.makedirs(os.path.join(pub, 'data', 'laps'), exist_ok=True)
has = []
for i in sorted(set(laps) | set(pits)):
    lp = {}
    for x in laps.get(i, []):
        lp.setdefault(int(x['lap']), []).append([dref(x['driverId']), num(x['position']), x['time']])
    L = [[n, sorted(t, key=lambda z: z[1] or 999)] for n, t in sorted(lp.items())]
    P = sorted([[dref(x['driverId']), int(x['lap']), int(x['stop']), x['time'], x['duration']] for x in pits.get(i, [])],
               key=lambda z: (z[1], z[2]))
    with open(os.path.join(pub, 'data', 'laps', '%d-%d.json' % (R[i][0], R[i][1])), 'w') as f:
        json.dump({'L': L, 'P': P}, f, separators=(',', ':'))
    has.append(i)

# refs become list indexes to keep the file small; the site maps them back
DK, CK, CIK = sorted(D), sorted(C), sorted(CI)
di, ci_, ki = {k: i for i, k in enumerate(DK)}, {k: i for i, k in enumerate(CK)}, {k: i for i, k in enumerate(CIK)}


def trim(a):
    while a and a[-1] is None:
        a.pop()
    return a


for r in R:
    r[2] = ki[r[2]]
SK = sorted(set(z[15] for tab in (res, spr) for a in tab for z in a))
si = {k: i for i, k in enumerate(SK)}
for tab in (res, spr):
    for a in tab:
        for z in a:
            z[15] = si[z[15]]
for tab in (res, spr, qual):
    for a in tab:
        for z in a:
            z[0], z[1] = di[z[0]], ci_[z[1]]
            trim(z)
for S, m in ((DS, di), (CS, ci_)):
    for y in S:
        for z in S[y][1]:
            z[0] = m[z[0]]
core = {'DK': DK, 'D': [D[k] for k in DK], 'CK': CK, 'C': [C[k] for k in CK],
        'CIK': CIK, 'CI': [CI[k] for k in CIK], 'R': R, 'res': res, 'spr': spr, 'q': qual,
        'SK': SK, 'DS': DS, 'CS': CS, 'laps': has}
# version = content hash, so an unchanged rebuild writes identical files
core['v'] = hashlib.sha1(json.dumps(core, separators=(',', ':'), ensure_ascii=False).encode()).hexdigest()[:12]
with open(os.path.join(pub, 'data', 'core.json'), 'w') as f:
    json.dump(core, f, separators=(',', ':'), ensure_ascii=False)
last = max((R[i][4], R[i][3]) for i, a in enumerate(res) if a)
print('races', len(R), 'with laps', len(has), 'latest result', last)
with open(os.path.join(pub, 'data', 'version.json'), 'w') as f:
    json.dump({'v': core['v'], 'latest': last[0]}, f)

# ---------- pit-stop time loss and safety-car history per circuit ----------
# A lap is neutralised (safety car, virtual safety car or red flag) when the field's median time for it is
# 20% or more above the race's median racing lap. Lap 1 is skipped (standing start).
# Pit loss = in-lap + out-lap minus two reference laps: the driver's own median racing lap for a normal stop,
# or the field's median for those laps when the stop came during a neutralisation.
import statistics as ST
lapms = {}
for i, rowsx in laps.items():
    d = {}
    for x in rowsx:
        if v(x['milliseconds']):
            d.setdefault(x['driverId'], {})[int(x['lap'])] = int(x['milliseconds'])
    lapms[i] = d
circ_stats = {}
for i, d in lapms.items():
    if R[i][0] < 2011 or i not in pits:
        continue
    bylap = {}
    for dl in d.values():
        for n, ms in dl.items():
            bylap.setdefault(n, []).append(ms)
    if len(bylap) < 20:
        continue
    fm = {n: ST.median(a) for n, a in bylap.items() if len(a) >= 5}
    base = ST.median(fm.values())
    neut = {n for n, m in fm.items() if n > 1 and m > base * 1.2}
    pitlaps = {}
    for x in pits[i]:
        pitlaps.setdefault(x['driverId'], set()).add(int(x['lap']))
    normal, sc = [], []
    for x in pits[i]:
        dl, n = d.get(x['driverId'], {}), int(x['lap'])
        if n < 2 or n not in dl or n + 1 not in dl:
            continue
        own = [ms for k, ms in dl.items() if k > 1 and k not in neut and k not in pitlaps[x['driverId']] and k - 1 not in pitlaps[x['driverId']]]
        if len(own) < 5:
            continue
        if n in neut or n + 1 in neut:
            if n in fm and n + 1 in fm:
                loss = (dl[n] + dl[n + 1] - fm[n] - fm[n + 1]) / 1000
                if 3 < loss < 40:
                    sc.append(loss)
        else:
            loss = (dl[n] + dl[n + 1] - 2 * ST.median(own)) / 1000
            if 8 < loss < 45:
                normal.append(loss)
    c = CIK[R[i][2]] if isinstance(R[i][2], int) else R[i][2]
    e = circ_stats.setdefault(c, [])
    runs, prev = [], None
    for n in sorted(neut):
        if prev is not None and n == prev + 1:
            runs[-1][1] = n
        else:
            runs.append([n, n])
        prev = n
    e.append({'y': R[i][0], 'rd': R[i][1], 'n': len(fm), 'sc': len(runs), 'scLaps': len(neut),
              'normal': round(ST.median(normal), 1) if len(normal) >= 3 else None,
              'scLoss': round(ST.median(sc), 1) if sc else None, 'stops': len(normal) + len(sc)})
out = {}
for c, lst in circ_stats.items():
    lst.sort(key=lambda z: z['y'])
    recent = lst[-5:]
    nm = [z['normal'] for z in recent if z['normal'] is not None]
    sl = [z['scLoss'] for z in lst[-8:] if z['scLoss'] is not None]
    out[c] = {'races': lst, 'normal': round(ST.median(nm), 1) if nm else None,
              'scLoss': round(ST.median(sl), 1) if sl else None,
              'scRate': round(sum(1 for z in lst[-10:] if z['sc']) / len(lst[-10:]) * 100),
              'scN': len(lst[-10:])}
with open(os.path.join(pub, 'data', 'pits.json'), 'w') as f:
    json.dump(out, f, separators=(',', ':'))
print('pit stats for', len(out), 'circuits')
