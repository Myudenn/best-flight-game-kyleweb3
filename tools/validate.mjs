// Skyline Run — Node validation (no browser): terrain determinism, ring
// clearance, runway flatness, no network references, file/size caps, and
// dossier determinism (main.ts run twice -> identical dossier.json sha256).
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const here = resolve(fileURLToPath(new URL('..', import.meta.url)));
const gameDir = join(here, 'game');
let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
}

// 1. No network references anywhere in game/.
function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}
const gameFiles = walk(gameDir);
let httpRefs = [];
for (const f of gameFiles) {
  const txt = readFileSync(f, 'utf8');
  if (/https?:\/\//.test(txt)) httpRefs.push(f);
}
check('no http/https references in game/', httpRefs.length === 0, httpRefs.join(', '));

// 2. File caps (same shape as the best-game gate).
let totalBytes = 0;
for (const f of gameFiles) totalBytes += statSync(f).size;
check('game/ file count <= 993', gameFiles.length <= 993, `${gameFiles.length} files`);
check('game/ total bytes <= 48 MiB', totalBytes <= 50331648, `${totalBytes} B`);

// 3. Terrain + rings, via the game's own modules (node can import the ES modules).
const { Terrain } = await import(join(gameDir, 'src/terrain.js'));
const { RINGS, RUNWAY, WORLD } = await import(join(gameDir, 'src/config.js'));
const t1 = new Terrain(1);
const t2 = new Terrain(1);
let det = true;
for (let i = 0; i < t1.h.length; i += 997) if (t1.h[i] !== t2.h[i]) det = false;
check('terrain deterministic (seed 1)', det);
const t3 = new Terrain(2);
check('terrain differs by seed', t1.h[12345] !== t3.h[12345]);

// Runway flat: height variation along the strip must be ~0 (it is lerped to RUNWAY.h).
let runMin = 1e9, runMax = -1e9;
for (let z = RUNWAY.z0; z <= RUNWAY.z1; z += 20) {
  for (let x = -RUNWAY.width / 2 + 4; x <= RUNWAY.width / 2 - 4; x += 8) {
    const h = t1.heightAt(x, z);
    runMin = Math.min(runMin, h); runMax = Math.max(runMax, h);
  }
}
check('runway flat', runMax - runMin < 0.5, `range ${runMin.toFixed(1)}..${runMax.toFixed(1)}`);

// Ring clearance: each ring bottom must clear the terrain by >= 20 units.
let ringOk = true, ringDetail = [];
for (const r of RINGS) {
  const g = t1.heightAt(r.x, r.z);
  const clearance = (g + r.agl - r.r) - g;
  const ok = clearance >= 20 && r.agl - r.r >= 20;
  if (!ok) ringOk = false;
  ringDetail.push(`ring(${r.x},${r.z}) ground=${g.toFixed(0)} clearance=${(r.agl - r.r).toFixed(0)}`);
}
check('all rings clear terrain by >= 20', ringOk, ringDetail.join('; '));

// Rings inside the world.
check('rings inside world', RINGS.every((r) => Math.abs(r.x) < WORLD.HALF && Math.abs(r.z) < WORLD.HALF));

// 4. main.ts dossier determinism: run twice to different dirs, compare sha256.
function runMain(outDir) {
  try {
    execFileSync(process.execPath, [join(here, 'main.ts')], {
      env: { ...process.env, MAKEFUN_OUTPUT_DIR: outDir },
      stdio: 'pipe',
    });
  } catch (e) {
    const err = String(e.stderr || e.message || e).split('\n').slice(-6).join('\n');
    throw new Error('main.ts failed:\n' + err);
  }
  return createHash('sha256').update(readFileSync(join(outDir, 'dossier.json'))).digest('hex');
}
const outA = '/tmp/skyline-out-a', outB = '/tmp/skyline-out-b';
execFileSync('rm', ['-rf', outA, outB]);
const shaA = runMain(outA);
const shaB = runMain(outB);
check('dossier.json deterministic', shaA === shaB, `${shaA.slice(0, 16)}…`);

// 5. Dossier carries the game + screenshots.
const dossier = JSON.parse(readFileSync(join(outA, 'dossier.json'), 'utf8'));
check('dossier has game files', JSON.stringify(dossier).includes('game/index.html'));
check('screenshots present in repo', existsSync(join(here, 'screenshots/1-start.jpg')));

console.log(failures === 0 ? 'ALL VALIDATION PASSED' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
