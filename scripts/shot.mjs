// Oyun ekranını ikinci oyuncuyla başlatıp belirtilen viewport'ta tahtanın görüntüsünü alır.
// Kullanım: node scripts/shot.mjs <out.png> [desktop|mobile] [--url=http://host:port]
import { chromium } from 'playwright';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';

const args = process.argv.slice(2);
const out = args.find((a) => !a.startsWith('--') && a !== 'desktop' && a !== 'mobile') ?? 'screenshots/board.png';
const kind = args.includes('mobile') ? 'mobile' : 'desktop';
const urlArg = args.find((a) => a.startsWith('--url='));
const base = urlArg ? urlArg.slice('--url='.length) : 'http://localhost:5173';
const viewport = kind === 'mobile' ? { width: 390, height: 844 } : { width: 1600, height: 900 };
const dpr = kind === 'mobile' ? 2 : 2;

fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });

const browser = await chromium.launch();
const token = `tok-${randomUUID()}`;
const token2 = `tok-${randomUUID()}`;

async function enter(ctx, { name, token, code }) {
  const page = await ctx.newPage();
  // persist token BEFORE any script runs
  await page.addInitScript((t) => {
    try { localStorage.setItem('monopoly:token', t); } catch {}
  }, token);
  await page.addInitScript((n) => {
    try { localStorage.setItem('monopoly:name', n); } catch {}
  }, name);
  await page.goto(code ? `${base}/?oda=${code}` : base, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('input', { timeout: 15000 });
  const inputs = await page.$$('input');
  // Reset and set name field explicitly
  await inputs[0].fill(name);
  if (code) await inputs[1].fill(code);
  await page.getByRole('button', { name: code ? /Odaya katıl/i : /Oda kur/i }).click();
  // Wait until lobby appears
  await page.waitForSelector('.lobby, .game', { timeout: 15000 });
  return page;
}

async function clickAutoReady(page) {
  const btn = await page.waitForSelector('button.ready-btn, .ready-btn', { timeout: 10000 });
  await btn.click();
}

// Host context
const hostCtx = await browser.newContext({ viewport, deviceScaleFactor: dpr });
const hostPage = await enter(hostCtx, { name: 'Kaan', token, code: null });

// Discover room code from URL / title
await hostPage.waitForFunction(() => !!document.querySelector('.lobby h1'), null, { timeout: 15000 });
const code = await hostPage.evaluate(() => {
  const h = document.querySelector('.lobby h1');
  return h ? h.textContent.replace(/^Oda\s+/, '').trim() : null;
});
if (!code) throw new Error('Oda kodu bulunamadı');
console.log('room:', code);

// Second player context
const guestCtx = await browser.newContext({ viewport, deviceScaleFactor: dpr });
const guestPage = await enter(guestCtx, { name: 'Mert', token: token2, code });

// Both ready → game starts
await clickAutoReady(hostPage);
await clickAutoReady(guestPage);

// Wait for board on host
const board = await hostPage.waitForSelector('.board.rb', { timeout: 20000 });
// Give animations a beat
await hostPage.waitForTimeout(1500);

// Full viewport first
await hostPage.screenshot({ path: path.resolve(out), fullPage: false });
console.log('wrote:', out);
// Also a tight crop of just the board
const boardOnly = out.replace(/(\.\w+)$/, '-board$1');
await board.screenshot({ path: path.resolve(boardOnly) });
console.log('wrote:', boardOnly);

// Also measure if any name/price overflows its tile
const overflows = await hostPage.evaluate(() => {
  const out = [];
  const tiles = document.querySelectorAll('.board.rb .sq');
  for (const t of tiles) {
    const tr = t.getBoundingClientRect();
    const name = t.querySelector('.sq-name');
    const price = t.querySelector('.price');
    const label = (t.getAttribute('aria-label') || '').split(',')[0];
    const side = t.className.match(/side-\w+|corner/)?.[0] || '';
    for (const [el, kind] of [[name, 'name'], [price, 'price']]) {
      if (!el) continue;
      const r = el.getBoundingClientRect();
      // The face is rotated for left/right sides, so use scrollWidth comparison for better test
      const padX = Math.min(r.left - tr.left, tr.right - r.right);
      const padY = Math.min(r.top - tr.top, tr.bottom - r.bottom);
      if (padX < -1 || padY < -1 || (el.scrollWidth - el.clientWidth) > 1) {
        out.push({ label, side, kind, padX: Math.round(padX), padY: Math.round(padY), ov: el.scrollWidth - el.clientWidth });
      }
    }
  }
  return out;
});
if (overflows.length) {
  console.log('OVERFLOW count:', overflows.length);
  // Print only distinct issues (dedupe by label+kind+side)
  const seen = new Set();
  const dedup = overflows.filter((o) => {
    const k = `${o.side}|${o.kind}|${o.padX}|${o.padY}|${o.ov}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  console.log('OVERFLOW (distinct):', JSON.stringify(dedup, null, 2));
} else {
  console.log('no overflow detected');
}

// Edge close-ups for each side (one representative tile per side)
const sides = ['side-bottom', 'side-top', 'side-left', 'side-right'];
for (const side of sides) {
  const el = await hostPage.$(`.board.rb .sq.${side}:not(.corner)`);
  if (!el) continue;
  const cropOut = out.replace(/(\.\w+)$/, `-${side}$1`);
  await el.screenshot({ path: path.resolve(cropOut) });
  console.log('wrote crop:', cropOut);
}

// Specific tricky tiles by aria-label
const tricky = ['Haydarpaşa Garı', 'Basmane Garı', 'Gaziantep', 'Kahramanmaraş', 'Elektrik İdaresi', 'Su İdaresi', 'Şans', 'Kasa', 'Ücretsiz Otopark', 'Alsancak Garı', 'Lüks Vergisi', 'Gelir Vergisi'];
for (const label of tricky) {
  const el = await hostPage.$(`.board.rb .sq[aria-label^="${label}"]`);
  if (!el) continue;
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const cropOut = out.replace(/(\.\w+)$/, `-${slug}$1`);
  await el.screenshot({ path: path.resolve(cropOut) });
  console.log('wrote crop:', cropOut);
}

await browser.close();
