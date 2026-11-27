// Game state machine + HUD + ring detection + screenshot staging hooks.
import { RINGS, PLANE } from './config.js';
import { Plane } from './physics.js';
import { clamp } from './rng.js';

export class Game {
  constructor(terrain, renderer, input, audio) {
    this.terrain = terrain;
    this.renderer = renderer;
    this.input = input;
    this.audio = audio;
    this.plane = new Plane();
    this.state = 'title'; // title | playing | paused | crashed | won
    this.frozen = false;
    this.score = 0;
    this.time = 0;
    this.msg = '';
    this.msgUntil = 0;
    this.warn = '';
    this.rings = RINGS.map((r, i) => {
      const gy = terrain.heightAt(r.x, r.z);
      const prev = i === 0 ? { x: 0, z: 0 } : RINGS[i - 1];
      const dx = r.x - prev.x, dz = r.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      return {
        x: r.x, y: gy + r.agl, z: r.z, r: r.r,
        nx: dx / len, nz: dz / len, // ring plane normal (course direction)
        passed: false,
      };
    });
    this.el = {};
    for (const id of ['alt', 'spd', 'hdg', 'thr', 'score', 'rings', 'time', 'msg', 'warn']) {
      this.el[id] = document.getElementById('hud-' + id);
    }
    this.overlays = {
      title: document.getElementById('overlay-title'),
      crash: document.getElementById('overlay-crash'),
      win: document.getElementById('overlay-win'),
    };
    this.showOverlay('title');
  }

  reset() {
    this.plane.reset();
    this.rings.forEach((r) => { r.passed = false; });
    this.score = 0;
    this.time = 0;
    this.msg = '';
    this.warn = '';
    this.state = 'title';
    this.showOverlay('title');
  }

  showOverlay(name) {
    for (const [k, el] of Object.entries(this.overlays)) {
      if (el) el.style.display = k === name ? 'flex' : 'none';
    }
  }

  flash(text, dur = 2.2) {
    this.msg = text;
    this.msgUntil = this.time + dur;
  }

  start() {
    this.audio.ensure();
    this.reset();
    this.state = 'playing';
    this.plane.throttle = PLANE.cruiseThrottle;
    this.showOverlay(null);
    this.flash('LEPAS LANDAS — TERBANG LEWATI 6 CINCIN!');
  }

  update(dt) {
    // Edge-triggered keys.
    if (this.input.consume('Enter') || this.input.consume(' ')) {
      if (this.state === 'title' || this.state === 'won' || this.state === 'crashed') this.start();
    }
    if (this.input.consume('r') || this.input.consume('R')) {
      if (this.state !== 'title') this.start();
    }
    if (this.input.consume('p') || this.input.consume('P')) {
      if (this.state === 'playing') { this.state = 'paused'; this.showOverlay(null); this.flash('JEDA — TEKAN P UNTUK LANJUT'); }
      else if (this.state === 'paused') { this.state = 'playing'; this.flash(''); }
    }
    if (this.input.consume('m') || this.input.consume('M')) {
      this.audio.setMuted(!this.audio.muted);
    }
    if (this.state !== 'playing' || this.frozen) return;

    this.time += dt;
    const prev = { x: this.plane.x, y: this.plane.y, z: this.plane.z };
    const groundBefore = this.terrain.heightAt(prev.x, prev.z);
    this.plane.update(dt, this.input.read(), groundBefore);
    const p = this.plane;
    const ground = this.terrain.heightAt(p.x, p.z);

    // Soft boundary: steer back toward the course area.
    const out = Math.abs(p.x) > 3700 || p.z > 3900 || p.z < -700;
    if (out) {
      this.warn = '⚠ BATAS ARENA — PUTAR BALIK';
      const want = Math.atan2(0 - p.x, 2000 - p.z);
      let diff = want - p.heading;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      p.heading += clamp(diff, -0.9 * dt, 0.9 * dt);
    } else this.warn = '';

    // Ring crossings.
    for (const r of this.rings) {
      if (r.passed) continue;
      const dPrev = (prev.x - r.x) * r.nx + (prev.z - r.z) * r.nz;
      const dNow = (p.x - r.x) * r.nx + (p.z - r.z) * r.nz;
      if (dPrev < 0 && dNow >= 0) {
        const lat = Math.hypot(
          (p.x - r.x) - ((p.x - r.x) * r.nx + (p.z - r.z) * r.nz) * r.nx,
          (p.z - r.z) - ((p.x - r.x) * r.nx + (p.z - r.z) * r.nz) * r.nz,
        );
        const vert = Math.abs(p.y - r.y);
        if (Math.hypot(lat, vert) < r.r * 0.95) {
          r.passed = true;
          this.score += 100;
          this.audio.ring();
          const n = this.rings.filter((q) => q.passed).length;
          this.flash(n === this.rings.length ? 'CINCIN TERAKHIR!' : `CINCIN ${n}/6 — +100`);
          if (n === this.rings.length) this.win();
        }
      }
    }

    // Terrain collision (only once airborne — rolling on the runway is safe).
    if (p.airborne && p.y <= ground + 2) {
      this.crash('Pesawat menghantam tanah.');
      return;
    }
    // Stall crash: too slow near the ground.
    if (p.airborne && p.speed < 35 && p.y - ground < 25) {
      this.crash('Kecepatan terlalu rendah — pesawat jatuh.');
      return;
    }
    this.audio.setThrottle(p.throttle, p.speed);
    this.updateHud(ground);
  }

  crash(reason) {
    this.state = 'crashed';
    this.audio.crash();
    this.audio.setThrottle(0, 0);
    const el = document.getElementById('crash-reason');
    if (el) el.textContent = reason;
    this.showOverlay('crash');
    this.updateHud(this.terrain.heightAt(this.plane.x, this.plane.z));
  }

  win() {
    this.state = 'won';
    this.audio.setThrottle(0, 0);
    const bonus = Math.max(0, 600 - Math.round(this.time) * 2);
    this.score += bonus;
    const s = document.getElementById('win-score');
    if (s) s.textContent = `Skor ${this.score} (bonus waktu +${bonus})`;
    const t = document.getElementById('win-time');
    if (t) t.textContent = `Waktu ${this.time.toFixed(1)} dtk — 6/6 cincin`;
    this.showOverlay('win');
  }

  updateHud(ground) {
    const p = this.plane;
    const aglFt = Math.max(0, Math.round((p.y - ground) * 10));
    const set = (id, v) => { const el = this.el[id]; if (el) el.textContent = v; };
    set('alt', `ALT ${String(aglFt).padStart(5, '0')} FT`);
    set('spd', `SPD ${String(p.knots).padStart(3, '0')} KT`);
    set('hdg', `HDG ${String(p.headingDeg).padStart(3, '0')}°`);
    set('thr', `THR ${Math.round(p.throttle * 100)}%`);
    set('score', `SKOR ${this.score}`);
    set('rings', `CINCIN ${this.rings.filter((r) => r.passed).length}/6`);
    set('time', `WAKTU ${this.time.toFixed(1)}`);
    if (this.el.msg) {
      this.el.msg.textContent = this.time < this.msgUntil ? this.msg : '';
    }
    if (this.el.warn) this.el.warn.textContent = this.warn;
    if (p.speed < 110 && this.state === 'playing' && !this.warn) {
      if (this.el.warn) this.el.warn.textContent = '⚠ STALL — TAMBAH THROTTLE (W)';
    }
  }

  render(time) {
    this.renderer.render(
      { plane: this.plane, terrain: this.terrain, rings: this.rings },
      time,
    );
    if (this.state !== 'playing') {
      this.updateHud(this.terrain.heightAt(this.plane.x, this.plane.z));
    }
  }
}
