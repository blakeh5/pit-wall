// quick check: node shot.mjs "<hash>[|js to run]" width [dark]  -> shots/<n>.png, prints errors
import http from 'http'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
import { openf1 } from './mock.mjs';
const require = createRequire(import.meta.url); const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const dist = path.resolve('../../public'), shots = process.env.SHOTS || path.resolve('../../shots'); fs.mkdirSync(shots, { recursive: true });
const srv = http.createServer((q, s) => { let f = path.join(dist, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html' : f.endsWith('.json') ? 'application/json' : 'image/png' }); s.end(fs.readFileSync(f)); }).listen(0);
const port = await new Promise(r => srv.on('listening', () => r(srv.address().port)));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); let bad = 0;
const list = process.argv[2].split(';;'), ws = (process.argv[3] || '390,1280').split(',').map(Number), dark = process.argv[4] === 'dark';
for (const W of ws) {
  const c = await b.newContext({ viewport: { width: W, height: W < 600 ? 844 : 900 }, colorScheme: dark ? 'dark' : 'light', hasTouch: W < 600 }); const p = await c.newPage(); const errs = [];
  await c.route('**/api.openf1.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(openf1(r.request().url())) })); await c.route(/jolpi|open-meteo/, r => r.fulfill({ status: 503, body: '', headers: { 'access-control-allow-origin': '*' } }));
  p.on('pageerror', e => errs.push('PAGEERROR ' + e.message + (e.stack || '').split('\n')[1])); p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/503|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.addInitScript(() => { try { localStorage.setItem('pw.seenSplash', 'true'); localStorage.setItem('pw.vib', 'false'); } catch (e) { } });
  await p.goto('http://localhost:' + port + '/#/settings'); await p.waitForTimeout(700);
  for (const it of list) { const [h, js, nm] = it.split('|'); errs.length = 0; await p.evaluate(h => location.hash = h, '#' + h); await p.waitForTimeout(400); await p.waitForFunction(() => !document.querySelector('#main .loading'), null, { timeout: 25000 }).catch(() => errs.push('STILL LOADING'));
    if (js) { try { const r = await p.evaluate(js); if (r !== undefined) console.log('   =', JSON.stringify(r)); } catch (e) { errs.push('JS ' + e.message); } } await p.waitForTimeout(+process.env.WAIT || 500);
    const i = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, err: document.querySelector('#main .err')?.innerText, wide: [...document.querySelectorAll('#main *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1 && !e.closest('.tscroll,.rgrid,.yearbar,.hscroll,[style*="overflow-x"],svg'); }).slice(0, 4).map(e => e.tagName + '.' + e.className) }));
    const f = path.join(shots, W + (dark ? 'd' : '') + '_' + (nm || h.replace(/[^\w]+/g, '_')) + '.png'); await p.screenshot({ path: f, fullPage: !process.env.VIEW }); const x = i.sw > i.iw || i.err || i.wide.length || errs.length; if (x) bad++;
    console.log((x ? 'XX ' : 'ok ') + W + ' ' + h + (i.sw > i.iw ? ' OVERFLOW ' + i.sw : '') + (i.err ? ' ERR ' + i.err : '') + (i.wide.length ? ' wide ' + i.wide : '') + (errs.length ? ' | ' + errs.slice(0, 3).join(' || ') : '')); }
  await c.close();
}
await b.close(); srv.close(); console.log('problems', bad);
