// Pit Wall build: node build.mjs [--site https://f1.kvpv.com.au] -> ../dist
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const here = path.dirname(new URL(import.meta.url).pathname), src = p => fs.readFileSync(path.join(here, 'src', p), 'utf8');
const args = process.argv.slice(2), site = (args[args.indexOf('--site') + 1] && args.includes('--site')) ? args[args.indexOf('--site') + 1] : 'https://f1.kvpv.com.au';
const out = path.join(here, '..', 'public'); fs.mkdirSync(out, { recursive: true });
const d = new Date(), build = d.toISOString().slice(0, 10).replace(/-/g, '') + '.' + String(d.getUTCHours()).padStart(2, '0') + String(d.getUTCMinutes()).padStart(2, '0');
const js = ['core.js', 'local.js', 'offline.js', 'world.js', 'charts.js', 'look.js', 'features.js', 'tyre.js', 'pages-a.js', 'pages-b.js', 'pages-c.js', 'pages-d.js', 'stats.js', 'lab.js', 'ghost.js', 'replay.js', 'track3d.js', 'models.js', 'whatif.js', 'stories.js', 'games.js'].map(src).join('\n');
const fav = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 30"><rect width="30" height="30" rx="7" fill="#1B1E24"/><g transform="skewX(-14) translate(5 0)"><rect x="6" y="5" width="20" height="20" rx="3" fill="#D7192B"/><rect x="10" y="9.5" width="12" height="2.6" rx="1.3" fill="#fff"/><rect x="13" y="14" width="9" height="2.6" rx="1.3" fill="#fff"/><rect x="16" y="18.5" width="6" height="2.6" rx="1.3" fill="#fff"/></g></svg>';
let html = src('template.html')
  .replace('__CSS__', () => src('styles.css'))
  .replace('__JS__', () => js)
  .replaceAll('__BUILD__', build).replaceAll('__SITE__', site)
  .replace('__FAVICON__', encodeURIComponent(fav));
fs.writeFileSync(path.join(out, 'index.html'), html);
if (fs.existsSync(path.join(here, 'data', 'tracks.json'))) fs.copyFileSync(path.join(here, 'data', 'tracks.json'), path.join(out, 'tracks.json'));
fs.writeFileSync(path.join(out, 'version.json'), JSON.stringify({ build }));
fs.writeFileSync(path.join(out, '_headers'), '/index.html\n  Cache-Control: no-cache\n/\n  Cache-Control: no-cache\n/version.json\n  Cache-Control: no-store\n');
// Evergreen link-preview image + touch icon
let sharp; try { sharp = require('sharp'); } catch (e) { sharp = require('/opt/npm-tools/node_modules/sharp'); }
const logo = (s) => `<g transform="translate(${s.x} ${s.y}) scale(${s.k})"><g transform="skewX(-14)"><rect x="18" y="8" width="54" height="48" rx="6" fill="#D7192B"/><rect x="28" y="19" width="34" height="5" rx="2.5" fill="#fff"/><rect x="34" y="29.5" width="28" height="5" rx="2.5" fill="#fff" opacity=".85"/><rect x="40" y="40" width="22" height="5" rx="2.5" fill="#fff" opacity=".7"/></g><text x="82" y="45" font-family="DejaVu Sans, Arial, sans-serif" font-size="38" font-weight="900" font-style="italic" letter-spacing="-1" fill="#fff">PIT<tspan fill="#D7192B" dx="7">WALL</tspan></text></g>`;
let stripes = ''; for (let i = 0; i < 14; i++) stripes += `<rect x="${760 + i * 40}" y="-50" width="18" height="760" fill="#fff" opacity=".035" transform="skewX(-25)"/>`;
const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1B1E24"/><stop offset=".7" stop-color="#2A2E37"/><stop offset="1" stop-color="#3A1418"/></linearGradient></defs><rect width="1200" height="630" fill="url(#g)"/>${stripes}<rect x="0" y="600" width="1200" height="30" fill="#D7192B"/>${logo({ x: 90, y: 170, k: 3.2 })}<text x="100" y="440" font-family="DejaVu Sans, Arial, sans-serif" font-size="40" fill="#C9CDD3">Formula One stats, records and history</text><text x="100" y="500" font-family="DejaVu Sans, Arial, sans-serif" font-size="30" fill="#8A8F98">Drivers · Teams · Tracks · Lap records · Since 1950</text></svg>`;
await sharp(Buffer.from(og)).png().toFile(path.join(out, 'og.png'));
const touch = fav.replace('viewBox="0 0 30 30"', 'viewBox="0 0 30 30" width="180" height="180"').replace('rx="7"', 'rx="0"');
await sharp(Buffer.from(touch)).png().toFile(path.join(out, 'apple-touch-icon.png'));
console.log('built', build, (html.length / 1024).toFixed(0) + ' KB');
