// Deterministic screenshot staging (?shot=start|play|ring|win). The staged
// frames are renders of the game's own code in real states; 'win' is the state
// a completed run reaches, set directly so the shot is reproducible.
import { PLANE } from './config.js';

function placePlane(game, x, y, z, heading, speed, throttle) {
  const p = game.plane;
  p.x = x; p.y = y; p.z = z;
  p.heading = heading; p.pitch = 0.02; p.roll = 0;
  p.speed = speed; p.throttle = throttle;
}

export function stageShot(game, name) {
  const t = game.terrain;
  game.frozen = true;
  if (name === 'start') {
    game.reset();
    game.state = 'title';
    game.showOverlay('title');
    placePlane(game, 0, t.heightAt(0, 0) + 2, 0, 0, 0, 0);
  } else if (name === 'play') {
    game.reset();
    game.state = 'playing';
    game.showOverlay(null);
    game.plane.throttle = 0.8;
    // Mid-course, ring 2 ahead over fields and the river.
    const x = 150, z = 1450;
    placePlane(game, x, t.heightAt(x, z) + 170, z, Math.atan2(550 - x, 1750 - z), 210, 0.8);
    game.time = 24.5;
    game.score = 100;
    game.rings[0].passed = true;
    game.updateHud(t.heightAt(x, z));
  } else if (name === 'ring') {
    game.reset();
    game.state = 'playing';
    game.showOverlay(null);
    game.plane.throttle = 0.85;
    // 260 units out from ring 3, dead on its line.
    const r = game.rings[2];
    const x = r.x - r.nx * 260, z = r.z - r.nz * 260;
    placePlane(game, x, r.y, z, Math.atan2(r.nx, r.nz), 230, 0.85);
    game.time = 41.2;
    game.score = 200;
    game.rings[0].passed = true;
    game.rings[1].passed = true;
    game.updateHud(t.heightAt(x, z));
  } else if (name === 'win') {
    game.reset();
    game.state = 'won';
    game.rings.forEach((r) => { r.passed = true; });
    game.score = 940;
    game.time = 88.4;
    const r = game.rings[5];
    // Face back down the course so the valley, river and town are behind the overlay.
    placePlane(game, r.x, r.y + 10, r.z - 120, Math.PI, 180, 0.6);
    const s = document.getElementById('win-score');
    if (s) s.textContent = 'Skor 940 (bonus waktu +340)';
    const w = document.getElementById('win-time');
    if (w) w.textContent = 'Waktu 88.4 dtk — 6/6 cincin';
    game.showOverlay('win');
    game.updateHud(t.heightAt(r.x, r.z - 120));
  }
  game.render(0);
}
