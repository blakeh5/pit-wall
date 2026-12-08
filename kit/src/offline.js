/* ===== Download everything (Settings): fills the on-device store slowly, one race at a time =====
   Lap charts and pit stops are the big files (about 24 MB in all). They load on demand anyway; this
   fetches them ahead of time, a few seconds apart, and picks up where it left off on later visits. */
const DL = {
  st: store.get('dl', 'off'), /* off | on | paused | done */
  total: 0, have: 0, todo: [], fails: 0, busy: false, msg: '', onchange: null, PACE: 3000,
  save(v) { this.st = v; store.set('dl', v); this.emit(); },
  emit() { try { this.onchange && this.onchange(); } catch (e) { } },
  async plan() {
    const c = await LOCAL.load(), keys = c.laps.map(i => c.R[i][0] + '-' + c.R[i][1]);
    const have = new Set((await Cache.keys()).filter(k => typeof k === 'string' && k.startsWith(LOCAL.LK)).map(k => k.slice(LOCAL.LK.length)));
    this.total = keys.length; this.todo = keys.filter(k => !have.has(k)).sort().reverse(); this.have = keys.length - this.todo.length;
    return this;
  },
  async start() {
    this.fails = 0; this.msg = ''; this.save('on');
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { }
    /* the small files that every page leans on */
    ['tracks.json?v=' + BUILD, 'tyre.json?v=' + BUILD, 'data/pits.json'].forEach(u => fetch(u).catch(() => { }));
    await this.plan().catch(() => { this.msg = 'Could not read the data list.'; this.save('paused'); });
    this.run();
  },
  pause(why) { this.msg = why || ''; this.save('paused'); },
  async run() {
    if (this.busy || this.st !== 'on') return; this.busy = true;
    while (this.st === 'on') {
      if (!this.todo.length) { await this.plan(); if (!this.todo.length) { this.busy = false; store.set('dl.at', Date.now()); this.save('done'); return; } }
      if (navigator.onLine === false) { this.msg = 'Waiting for a connection…'; this.emit(); await new Promise(r => setTimeout(r, 15000)); continue; }
      const k = this.todo[0];
      try {
        const d = await LOCAL.fetchLap(k);
        if (d) { if (!(await Cache.setQuiet(LOCAL.LK + k, { t: Date.now(), d }))) throw new Error('storage'); }
        this.todo.shift(); this.have++; this.fails = 0; this.msg = ''; this.emit();
      } catch (e) {
        this.fails++;
        if (this.fails >= 6) { this.busy = false; this.pause(e.message === 'storage' ? 'This browser wouldn’t store the data. Check free space.' : 'The connection kept failing. Tap Continue to try again.'); return; }
        await new Promise(r => setTimeout(r, Math.min(60000, 4000 * 2 ** this.fails))); continue;
      }
      await new Promise(r => setTimeout(r, this.PACE + Math.random() * 1500));
    }
    this.busy = false;
  },
  /* on later visits: carry on, or top up after new races, once the page has settled */
  boot() {
    if (this.st !== 'on' && this.st !== 'done') return;
    setTimeout(async () => {
      try { await this.plan(); } catch (e) { return; }
      if (this.st === 'on' || this.todo.length) { this.st = 'on'; store.set('dl', 'on'); this.run(); }
    }, 10000);
  }
};
