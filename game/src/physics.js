// Arcade flight physics: throttle -> speed, pitch -> climb, roll -> turn.
import { PLANE } from './config.js';
import { clamp, lerp } from './rng.js';

export class Plane {
  constructor() { this.reset(); }

  reset() {
    this.x = PLANE.startX;
    this.y = PLANE.startY;
    this.z = PLANE.startZ;
    this.heading = 0; // 0 = +Z (north up the runway)
    this.pitch = 0;
    this.roll = 0;
    this.speed = 0;
    this.throttle = 0;
    this.distance = 0;
    this.airborne = false;
  }

  update(dt, input, ground = 0) {
    // Throttle: W / Shift up, S / Ctrl down.
    if (input.throttleUp) this.throttle = clamp(this.throttle + 0.55 * dt, 0, 1);
    if (input.throttleDown) this.throttle = clamp(this.throttle - 0.55 * dt, 0, 1);
    const targetSpeed = PLANE.minSpeed + this.throttle * (PLANE.maxSpeed - PLANE.minSpeed);
    const rate = this.speed < targetSpeed ? 55 : 70;
    this.speed += clamp(targetSpeed - this.speed, -rate * dt, rate * dt);

    // Pitch / roll ease toward the commanded values.
    const targetPitch = input.pitch * PLANE.pitchMax;
    const targetRoll = input.roll * PLANE.rollMax;
    this.pitch = lerp(this.pitch, targetPitch, Math.min(1, 5 * dt));
    this.roll = lerp(this.roll, targetRoll, Math.min(1, 5 * dt));

    // Bank turns the heading.
    this.heading += Math.sin(this.roll) * PLANE.turnRate * (0.35 + 0.65 * this.speed / PLANE.maxSpeed) * dt;

    // Climb / sink. Below ~110 u/s the wing stalls and the nose drops.
    let vy = this.speed * Math.sin(this.pitch);
    if (this.speed < 110) vy -= ((110 - this.speed) / 110) * 28;
    // Takeoff roll: below rotation speed the plane stays on the ground.
    if (!this.airborne && this.y <= ground + 2 && this.speed < 100) {
      this.y = ground + 2;
    } else {
      this.y += vy * dt;
      if (this.y > ground + 10) this.airborne = true;
    }
    if (this.y < 2) this.y = 2;

    const fwd = this.speed * Math.cos(this.pitch);
    const dx = Math.sin(this.heading) * fwd * dt;
    const dz = Math.cos(this.heading) * fwd * dt;
    this.x += dx;
    this.z += dz;
    this.distance += Math.hypot(dx, dz);
  }

  get knots() { return Math.round(this.speed * 0.85); }
  get headingDeg() { return Math.round(((this.heading * 180 / Math.PI) % 360 + 360) % 360); }
}
