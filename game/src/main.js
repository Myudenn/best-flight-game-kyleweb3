// Skyline Run — bootstrap. ?seed=N picks the terrain seed (default 1).
// ?shot=start|play|ring|win stages a deterministic frame for screenshots.
import { Terrain } from './terrain.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { Game } from './game.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || '1') || 1;
const shot = params.get('shot');

const canvas = document.getElementById('game');
const terrain = new Terrain(seed);
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const audio = new AudioEngine();
const game = new Game(terrain, renderer, input, audio);

window.__game = game;
window.__terrain = terrain;

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!game.frozen) game.update(dt);
  game.render(now / 1000);
  requestAnimationFrame(frame);
}

if (shot) {
  stageShot(game, shot);
  // Keep rendering (ring pulse, clouds) but never advance physics.
  requestAnimationFrame(function loop(now) {
    game.render(now / 1000);
    requestAnimationFrame(loop);
  });
} else {
  requestAnimationFrame(frame);
}
