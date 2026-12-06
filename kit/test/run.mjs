import http from 'http'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
import { jolpica, openf1 } from './mock.mjs';
const require = createRequire(import.meta.url); const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const dist = path.resolve('../../public'), shots = path.resolve('../../shots'); fs.mkdirSync(shots, { recursive: true });
const srv = http.createServer((q, s) => { const f = path.join(dist, decodeURIComponent(q.url.split('?')[0]) === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html' : f.endsWith('.json') ? 'application/json' : 'image/png' }); s.end(fs.readFileSync(f)); }).listen(8765);
const pages = (process.argv[2] || '/,/season,/season/2024,/race/2026/12,/race/2025/5,/drivers,/driver/norris,/teams,/team/mclaren,/tracks,/track/monza,/records,/glossary,/guide,/settings,/lights,/race/2026/24,/season/1965').split(',');
const widths = (process.argv[3] || '390,1280').split(',').map(Number);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
let problems = 0;
for (const W of widths) {
  const ctx = await browser.newContext({ viewport: { width: W, height: W < 600 ? 844 : 900 }, deviceScaleFactor: 1, colorScheme: process.env.DARK ? 'dark' : 'light' });
  await ctx.route('**/api.jolpi.ca/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(jolpica(r.request().url())) }));
  await ctx.route('**/api.openf1.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(openf1(r.request().url())) }));
  const page = await ctx.newPage(); const errs = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); }); page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await page.addInitScript(() => { try { localStorage.setItem('pw.seenSplash', 'true'); localStorage.setItem('pw.vib', 'false'); } catch (e) { } });
  await page.goto('http://localhost:8765/#/'); await page.waitForTimeout(1500);
  for (const p of pages) {
    errs.length = 0;
    await page.evaluate(h => location.hash = h, '#' + p);
    await page.waitForFunction(() => !document.querySelector('#main .loading') || document.querySelector('#recout'), null, { timeout: 60000 }).catch(() => errs.push('TIMEOUT loading'));
    if (p === '/records') await page.waitForSelector('#rectab table', { timeout: 120000 }).catch(() => errs.push('records timeout'));
    if (p.startsWith('/race/') && await page.$('#lblgo')) { await page.click('#lblgo'); await page.waitForSelector('#lchart svg', { timeout: 60000 }).catch(() => errs.push('laps timeout')); }
    if (await page.$('#tyrego')) { await page.click('#tyrego'); await page.waitForSelector('#tyrebox svg', { timeout: 30000 }).catch(() => errs.push('tyres timeout')); }
    for (const kv of (process.env.SEG || '').split(',').filter(Boolean)) { const [n, v] = kv.split('='); const b = await page.$('[data-seg="' + n + '"] [data-v="' + v + '"]'); if (b) await b.click(); }
    await page.waitForTimeout(700);
    const info = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, err: !!document.querySelector('#main .err'), h1: document.querySelector('h1')?.textContent, empty: [...document.querySelectorAll('.chartbox')].filter(b => !b.innerHTML).length, wide: [...document.querySelectorAll('#main *')].filter(e => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 && !e.closest('.tscroll,#chiplist,.rgrid,.yearbar,[style*="overflow-x"]'); }).slice(0, 4).map(e => e.tagName + '.' + e.className) }));
    const bad = info.sw > info.iw || info.err || errs.length || info.empty || info.wide.length;
    if (bad) problems++;
    console.log((bad ? 'XX ' : 'ok ') + W + ' ' + p + ' | ' + info.h1 + (info.sw > info.iw ? ' OVERFLOW ' + info.sw : '') + (info.err ? ' ERRBOX' : '') + (info.empty ? ' emptyCharts=' + info.empty : '') + (info.wide.length ? ' wide=' + info.wide.join(',') : '') + (errs.length ? ' ERR: ' + errs.slice(0, 3).join(' || ') : ''));
    await page.screenshot({ path: path.join(shots, W + '_' + (p.replace(/\//g, '_') || 'home') + (process.env.DARK ? '_dark' : '') + '.png'), fullPage: true });
  }
  await ctx.close();
}
await browser.close(); srv.close(); console.log('problems', problems);
