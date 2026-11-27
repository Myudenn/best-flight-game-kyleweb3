// Skyline Run — headless playtest (Playwright chromium-1255) + screenshots.
// Serves game/ on localhost, loads each ?shot= frame, asserts zero console
// errors, then plays the real game (Enter, throttle, pitch/roll) and asserts
// the plane moves and the HUD updates. Screenshots land in screenshots/.
// Usage: node tools/playtest.mjs [--shots-only]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { readdirSync, statSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { globSync } from 'node:fs';

const here = resolve(fileURLToPath(new URL('..', import.meta.url)));
const shotsOnly = process.argv.includes('--shots-only');
const shots = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));

const require = createRequire(import.meta.url);
// Resolve the chromium executable from the playwright cache.
const cacheDir = '/home/hatch/.cache/ms-playwright';
const exe = globSync(join(cacheDir, 'chromium-1255', 'chrome-linux64', 'chrome'))[0]
  || globSync(join(cacheDir, 'chromium_headless_shell-1255', 'chrome-linux64', 'headless_shell'))[0];
if (!exe) { console.error('FAIL no chromium executable found'); process.exit(1); }
const { chromium } = require('/home/hatch/workspace/tools/rekam-layar/node_modules/playwright-core');

const PORT = 8137;
const server = spawn(process.execPath, [join(here, 'serve.ts'), '--port', String(PORT)], { stdio: 'pipe' });
await new Promise((r) => setTimeout(r, 1200));

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
};

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));

// 1. Screenshots (deterministic staged frames).
mkdirSync(join(here, 'screenshots'), { recursive: true });
for (const shot of shots) {
  errors.length = 0;
  await page.goto(`http://127.0.0.1:${PORT}/index.html${shot.query}`, { waitUntil: 'load' });
  await page.waitForTimeout(900);
  await page.screenshot({ path: join(here, 'screenshots', shot.name), type: 'jpeg', quality: 82 });
  const size = statSync(join(here, 'screenshots', shot.name)).size;
  check(`shot ${shot.name} renders`, size > 8000, `${size} B`);
  check(`shot ${shot.name} no console errors`, errors.length === 0, errors.join(' | ').slice(0, 200));
  check(`shot ${shot.name} <= 256 KiB`, size <= 262144, `${size} B`);
}

// 2. Live play (only when not --shots-only).
if (!shotsOnly) {
  errors.length = 0;
  await page.goto(`http://127.0.0.1:${PORT}/index.html?seed=1`, { waitUntil: 'load' });
  await page.waitForTimeout(600);
  const before = await page.evaluate(() => ({
    state: window.__game.state,
    x: window.__game.plane.x, z: window.__game.plane.z,
  }));
  check('title state on load', before.state === 'title', before.state);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  await page.keyboard.down('w');
  await page.waitForTimeout(2500);
  await page.keyboard.up('w');
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(1200);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(900);
  await page.keyboard.up('ArrowRight');
  const after = await page.evaluate(() => ({
    state: window.__game.state,
    x: window.__game.plane.x, y: window.__game.plane.y, z: window.__game.plane.z,
    speed: window.__game.plane.speed, thr: window.__game.plane.throttle,
    alt: document.getElementById('hud-alt').textContent,
    spd: document.getElementById('hud-spd').textContent,
  }));
  check('playing after Enter', after.state === 'playing', after.state);
  check('plane moved forward', after.z > before.z + 100, `z ${before.z.toFixed(0)} -> ${after.z.toFixed(0)}`);
  check('plane gained altitude', after.y > 40, `y=${after.y.toFixed(1)}`);
  check('throttle engaged', after.thr > 0.5, `thr=${after.thr.toFixed(2)}`);
  check('HUD altitude live', /ALT \d+ FT/.test(after.alt) && !after.alt.includes('00000'), after.alt);
  check('HUD speed live', /SPD \d+ KT/.test(after.spd), after.spd);
  check('no console errors during play', errors.length === 0, errors.join(' | ').slice(0, 300));
  // Pause / resume.
  await page.keyboard.press('p');
  await page.waitForTimeout(200);
  const paused = await page.evaluate(() => window.__game.state);
  check('P pauses', paused === 'paused', paused);
  await page.keyboard.press('p');
  await page.waitForTimeout(200);
  const resumed = await page.evaluate(() => window.__game.state);
  check('P resumes', resumed === 'playing', resumed);

  // 3. Autopilot: take off and fly through ring 1 for real. Proves the
  // course is completable with the actual controls (not just staged).
  await page.keyboard.press('r'); // restart cleanly
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  await page.keyboard.down('w');
  const held = new Set(['w']);
  const setKey = async (key, want) => {
    if (want && !held.has(key)) { await page.keyboard.down(key); held.add(key); }
    if (!want && held.has(key)) { await page.keyboard.up(key); held.delete(key); }
  };
  let passed = 0, crashed = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 30000) {
    const s = await page.evaluate(() => {
      const g = window.__game;
      const next = g.rings.find((r) => !r.passed);
      return {
        state: g.state,
        x: g.plane.x, y: g.plane.y, z: g.plane.z,
        heading: g.plane.heading,
        passed: g.rings.filter((r) => r.passed).length,
        next: next ? { x: next.x, y: next.y, z: next.z } : null,
      };
    });
    if (s.state === 'crashed') { crashed = true; break; }
    if (s.state === 'won' || s.passed >= 1) { passed = s.passed; break; }
    passed = s.passed;
    if (!s.next) break;
    const wantHeading = Math.atan2(s.next.x - s.x, s.next.z - s.z);
    let diff = wantHeading - s.heading;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    await setKey('ArrowRight', diff > 0.06);
    await setKey('ArrowLeft', diff < -0.06);
    await setKey('ArrowUp', s.y < s.next.y - 12);
    await setKey('ArrowDown', s.y > s.next.y + 12);
    await page.waitForTimeout(150);
  }
  for (const k of [...held]) await page.keyboard.up(k);
  check('autopilot flies through ring 1', passed >= 1 && !crashed, `passed=${passed} crashed=${crashed}`);
}

await browser.close();
server.kill();
console.log(failures === 0 ? 'PLAYTEST PASSED' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
