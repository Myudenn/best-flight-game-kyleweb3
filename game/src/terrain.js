// Procedural terrain: heightmap + features (river, runway, town, roads, mountains).
// All deterministic from the seed.
import { WORLD, RUNWAY } from './config.js';
import { fbm2, noise2, hash2, clamp, sstep, lerp } from './rng.js';

export function riverX(z) {
  return 800 * Math.sin(z * 0.0006) + 400 * Math.sin(z * 0.0013 + 1.7) - 300;
}

export class Terrain {
  constructor(seed) {
    this.seed = seed;
    this.N = WORLD.N;
    this.cell = WORLD.CELL;
    this.half = WORLD.HALF;
    this.h = new Float32Array(this.N * this.N);
    for (let j = 0; j < this.N; j++) {
      for (let i = 0; i < this.N; i++) {
        const x = -this.half + (i + 0.5) * this.cell;
        const z = -this.half + (j + 0.5) * this.cell;
        this.h[j * this.N + i] = this.baseHeight(x, z);
      }
    }
  }

  baseHeight(x, z) {
    const s = this.seed;
    // Rolling fields.
    let h = 28 + fbm2(x, z, s) * 130;
    // Mountain mask: high where a second noise is strong.
    const m = noise2(x + 5000, z - 3000, 1500, s + 31);
    const mask = sstep(0.52, 0.78, m);
    h += mask * (90 + fbm2(x, z, s + 51) * 220);
    // Keep the flight corridor (the ring course) flyable: soften mountains there.
    const corridor = sstep(1400, 700, Math.abs(x)) * sstep(4300, 3600, z) * (z > -300 ? 1 : 0);
    h = lerp(h, Math.min(h, 150), corridor * 0.85);
    // River carve.
    const dRiver = Math.abs(x - riverX(z));
    const riverBlend = 1 - sstep(70, 130, dRiver);
    h = lerp(h, 12, riverBlend);
    // Runway flatten.
    const dRun = Math.abs(x - RUNWAY.x);
    const inRun = (z > RUNWAY.z0 - 80 && z < RUNWAY.z1 + 80) ? 1 - sstep(60, 110, dRun) : 0;
    h = lerp(h, RUNWAY.h, inRun);
    // Town flatten.
    const inTown = sstep(880, 960, x) * (1 - sstep(1480, 1560, x))
      * sstep(1480, 1560, z) * (1 - sstep(2080, 2160, z));
    h = lerp(h, 42, inTown * 0.9);
    // Main road flatten.
    const dRoad = Math.abs(x - 700);
    const onRoad = (z > -500 && z < 4000) ? 1 - sstep(10, 26, dRoad) : 0;
    h = lerp(h, 36, onRoad * 0.7);
    return Math.max(h, 8);
  }

  heightAt(x, z) {
    const gx = clamp((x + this.half) / this.cell - 0.5, 0, this.N - 1.001);
    const gz = clamp((z + this.half) / this.cell - 0.5, 0, this.N - 1.001);
    const ix = Math.floor(gx), iz = Math.floor(gz);
    const tx = gx - ix, tz = gz - iz;
    const a = this.h[iz * this.N + ix], b = this.h[iz * this.N + ix + 1];
    const c = this.h[(iz + 1) * this.N + ix], d = this.h[(iz + 1) * this.N + ix + 1];
    return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
  }

  isWater(x, z) {
    return Math.abs(x - riverX(z)) < 95 && this.heightAt(x, z) < 18;
  }

  isRunway(x, z) {
    return Math.abs(x - RUNWAY.x) < RUNWAY.width / 2 && z > RUNWAY.z0 && z < RUNWAY.z1;
  }

  isRoad(x, z) {
    return (Math.abs(x - 700) < 13 && z > -500 && z < 4000)
      || (Math.abs(z - 1200) < 13 && x > -2000 && x < 2600);
  }

  isTown(x, z) {
    return x > 920 && x < 1520 && z > 1520 && z < 2120;
  }

  buildingAt(x, z) {
    if (!this.isTown(x, z)) return -1;
    const ix = Math.floor(x / 40), iz = Math.floor(z / 40);
    const v = hash2(ix, iz, this.seed + 77);
    return v < 0.5 ? v : -1; // -1 = street, else building shade 0..0.5
  }
}
