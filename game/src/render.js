// Pseudo-3D renderer: project the heightmap grid far-to-near, interleave the
// rings by depth, then draw the plane in screen space. Canvas 2D only.
import { WORLD, VIEW_DIST, FOV_DEG, RUNWAY } from './config.js';
import { clamp, lerp, sstep, hash2 } from './rng.js';

const W = 1280, H = 720;

function hexLerp(c1, c2, t) {
  // Returns hex so calls chain (slope shading, then fog) without NaN.
  const a = parseInt(c1.slice(1), 16), b = parseInt(c2.slice(1), 16);
  const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, t));
  const g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, t));
  const bl = Math.round(lerp(a & 255, b & 255, t));
  return '#' + ((r << 16) | (g << 8) | bl).toString(16).padStart(6, '0');
}

function cellColor(h, x, z, terrain, seed) {
  if (terrain.isWater(x, z)) return '#2f6fb4';
  if (terrain.isRunway(x, z)) {
    // Centre dashes.
    const along = Math.floor(z / 80) % 2 === 0 && Math.abs(x - RUNWAY.x) < 3;
    if (along) return '#e8e8e8';
    return '#3c3f45';
  }
  if (terrain.isRoad(x, z)) return '#b59a6a';
  const b = terrain.buildingAt(x, z);
  if (b >= 0) return b < 0.25 ? '#8a6f5c' : '#6e7f8c';
  if (terrain.isTown(x, z)) return '#9c9a8e';
  const v = hash2(Math.floor(x / 80), Math.floor(z / 80), seed + 5) * 0.10 - 0.05;
  let base;
  if (h < 40) base = '#5d9e4a';
  else if (h < 90) base = '#69a854';
  else if (h < 160) base = '#7fae56';
  else if (h < 260) base = '#8a8a52';
  else if (h < 380) base = '#8d6f4b';
  else base = '#8d8d92';
  // Slight per-cell variation. Returned as hex so hexLerp stays valid.
  const n = parseInt(base.slice(1), 16);
  const r = Math.round(clamp(((n >> 16) & 255) * (1 + v), 0, 255));
  const g = Math.round(clamp(((n >> 8) & 255) * (1 + v), 0, 255));
  const bl = Math.round(clamp((n & 255) * (1 + v), 0, 255));
  return '#' + ((r << 16) | (g << 8) | bl).toString(16).padStart(6, '0');
}

export class Renderer {
  constructor(canvas) {
    this.ctx = canvas.getContext('2d');
    this.focal = (H / 2) / Math.tan((FOV_DEG / 2) * Math.PI / 180);
    this.cx = W / 2;
  }

  // Camera-space coords (right, up, depth) of a world point.
  toCamera(cam, px, py, pz) {
    const vx = px - cam.x, vy = py - cam.y, vz = pz - cam.z;
    return {
      r: vx * cam.rx + vy * cam.ry + vz * cam.rz,
      u: vx * cam.ux + vy * cam.uy + vz * cam.uz,
      d: vx * cam.dx + vy * cam.dy + vz * cam.dz,
    };
  }

  // Project a camera-space point (depth >= NEAR guaranteed by clipNear).
  projectPoint(cam, p) {
    return {
      x: this.cx + (p.r / p.d) * this.focal,
      y: cam.horizon - (p.u / p.d) * this.focal,
      depth: p.d,
    };
  }

  // Sutherland–Hodgman clip of a polygon against the near plane d >= NEAR.
  // Keeps near-ground cells visible instead of dropping them (dropping
  // punches sky-coloured holes in the ground right in front of the camera).
  clipNear(poly, near = 12) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const aIn = a.d >= near, bIn = b.d >= near;
      if (aIn) out.push(a);
      if (aIn !== bIn) {
        const t = (near - a.d) / (b.d - a.d);
        out.push({ r: a.r + (b.r - a.r) * t, u: a.u + (b.u - a.u) * t, d: near });
      }
    }
    return out;
  }

  project(cam, px, py, pz) {
    const vx = px - cam.x, vy = py - cam.y, vz = pz - cam.z;
    const depth = vx * cam.dx + vy * cam.dy + vz * cam.dz;
    if (depth < 2) return null;
    const right = vx * cam.rx + vy * cam.ry + vz * cam.rz;
    const up = vx * cam.ux + vy * cam.uy + vz * cam.uz;
    return {
      x: this.cx + (right / depth) * this.focal,
      y: cam.horizon - (up / depth) * this.focal,
      depth,
    };
  }

  cameraFor(plane) {
    const fx = Math.sin(plane.heading), fz = Math.cos(plane.heading);
    const back = 30, lift = 9;
    const cxp = plane.x - fx * back, czp = plane.z - fz * back;
    const cyp = plane.y + lift;
    // Look at a point ahead of the plane, slightly below its nose.
    const lx = plane.x + fx * 70, lz = plane.z + fz * 70, ly = plane.y - 4;
    let dx = lx - cxp, dy = ly - cyp, dz = lz - czp;
    const dl = Math.hypot(dx, dy, dz);
    dx /= dl; dy /= dl; dz /= dl;
    // Right = D x worldUp (0,1,0) -> (dz, 0, -dx) normalized (D is mostly horizontal).
    let rx = dz, ry = 0, rz = -dx;
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx /= rl; ry /= rl; rz /= rl;
    // Up = D x R (true camera up; R x D points down and flips the image).
    const ux = dy * rz - dz * ry, uy = dz * rx - dx * rz, uz = dx * ry - dy * rx;
    return {
      x: cxp, y: cyp, z: czp,
      dx, dy, dz, rx, ry, rz, ux, uy, uz,
      horizon: H * 0.42 + dy * this.focal,
    };
  }

  drawSky(ctx, cam, time) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#2f6fb4');
    g.addColorStop(0.42, '#7fb2dd');
    g.addColorStop(0.55, '#cfe4f2');
    g.addColorStop(1, '#cfe4f2');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Sun.
    const sunX = W * 0.78, sunY = H * 0.16;
    const sg = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 90);
    sg.addColorStop(0, 'rgba(255,244,200,0.95)');
    sg.addColorStop(0.25, 'rgba(255,230,150,0.55)');
    sg.addColorStop(1, 'rgba(255,230,150,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sunX - 100, sunY - 100, 200, 200);
    // Drifting clouds (screen space, slow).
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 7; i++) {
      const bx = ((i * 197 + time * 6) % (W + 320)) - 160;
      const by = 40 + (i * 53) % 190;
      ctx.beginPath();
      ctx.ellipse(bx, by, 70 + (i % 3) * 22, 15 + (i % 2) * 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawTerrain(ctx, cam, terrain, rings) {
    const cell = WORLD.CELL, N = WORLD.N, half = WORLD.HALF;
    const seed = terrain.seed;
    // Rings sorted far -> near by depth from the camera.
    const ringList = rings.map((r) => {
      const p = this.project(cam, r.x, r.y, r.z);
      return { ...r, proj: p, depth: p ? p.depth : -1 };
    }).filter((r) => r.proj).sort((a, b) => b.depth - a.depth);
    let ringIdx = 0;

    const drawRing = (r) => {
      const p = r.proj;
      // Screen radius: project a point offset by r.r along camera-right.
      const edge = this.project(cam, r.x + cam.rx * r.r, r.y + cam.ry * r.r, r.z + cam.rz * r.r);
      if (!edge) return;
      const rad = Math.hypot(edge.x - p.x, edge.y - p.y);
      if (rad < 2) return;
      const pulse = 1 + 0.05 * Math.sin(performance.now() / 300 + r.z);
      ctx.save();
      ctx.globalAlpha = 0.95;
      ctx.lineWidth = Math.max(3, rad * 0.09);
      ctx.strokeStyle = r.passed ? '#39d353' : '#ffb000';
      ctx.shadowColor = r.passed ? '#39d353' : '#ff9d00';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = r.passed ? '#39d353' : '#ffb000';
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // Walk depth rows far -> near. A row is the set of cells whose centre depth
    // falls in [d, d + cell). Rows are naturally painter-ordered.
    const rowDepth = (d) => d;
    for (let d = VIEW_DIST; d > 0; d -= cell) {
      while (ringIdx < ringList.length && ringList[ringIdx].depth > rowDepth(d)) {
        drawRing(ringList[ringIdx]);
        ringIdx++;
      }
      // Cells in this depth band: sample the grid in camera space.
      // Walk across the band laterally.
      const bandNear = d - cell, bandFar = d;
      const mid = (bandNear + bandFar) / 2;
      // Lateral span at this depth. Sample at half-cell steps so no grid
      // cell is missed between samples (duplicates are harmless).
      const halfW = mid * Math.tan((FOV_DEG / 2) * Math.PI / 180) * (W / H) + cell;
      const steps = Math.ceil((halfW * 2) / (cell / 2));
      for (let s = 0; s <= steps; s++) {
        const lat = -halfW + (s * halfW * 2) / steps;
        // World point at (lat, depth mid) in camera space.
        const wx = cam.x + cam.rx * lat + cam.dx * mid;
        const wz = cam.z + cam.rz * lat + cam.dz * mid;
        if (Math.abs(wx) > half || Math.abs(wz) > half) continue;
        const ix = clamp(Math.floor((wx + half) / cell), 0, N - 2);
        const iz = clamp(Math.floor((wz + half) / cell), 0, N - 2);
        const x0 = -half + ix * cell, z0 = -half + iz * cell;
        const h00 = terrain.h[iz * N + ix], h10 = terrain.h[iz * N + ix + 1];
        const h01 = terrain.h[(iz + 1) * N + ix], h11 = terrain.h[(iz + 1) * N + ix + 1];
        const poly = this.clipNear([
          this.toCamera(cam, x0, h00, z0),
          this.toCamera(cam, x0 + cell, h10, z0),
          this.toCamera(cam, x0 + cell, h11, z0 + cell),
          this.toCamera(cam, x0, h01, z0 + cell),
        ]);
        if (poly.length < 3) continue;
        const pts = poly.map((p) => this.projectPoint(cam, p));
        const cxp = x0 + cell / 2, czp = z0 + cell / 2;
        const hAvg = (h00 + h10 + h01 + h11) / 4;
        let col = cellColor(hAvg, cxp, czp, terrain, seed);
        // Slope shading: darker when the north edge is higher.
        const slope = (h01 + h11 - h00 - h10) / 2;
        if (slope > 12) col = hexLerp(col, '#000000', Math.min(0.18, slope / 300));
        // Distance fog toward sky colour (gentle: the mid-ground must stay readable).
        const fog = sstep(900, VIEW_DIST, mid);
        col = hexLerp(col, '#cfe4f2', fog * 0.45);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.closePath();
        ctx.fill();
      }
    }
    while (ringIdx < ringList.length) { drawRing(ringList[ringIdx]); ringIdx++; }
  }

  drawPlaneShadow(ctx, cam, plane, terrain) {
    const g = terrain.heightAt(plane.x, plane.z);
    const p = this.project(cam, plane.x, g + 1, plane.z);
    if (!p) return;
    const hAbove = Math.max(0, plane.y - g);
    const alpha = clamp(0.4 - hAbove / 900, 0.05, 0.4);
    const rx = clamp(46 - hAbove / 22, 8, 46);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#101418';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx, rx * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawPlane(ctx, plane, time) {
    const px = W / 2, py = H * 0.56;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-plane.roll * 0.85);
    const s = 1.0;
    ctx.scale(s, s);
    // Engine glow.
    const glow = 0.5 + 0.5 * Math.sin(time * 9);
    ctx.fillStyle = `rgba(255,170,40,${0.55 + 0.35 * glow})`;
    ctx.beginPath();
    ctx.ellipse(-26, 52, 9, 16 + 8 * glow, 0, 0, Math.PI * 2);
    ctx.ellipse(26, 52, 9, 16 + 8 * glow, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wings.
    ctx.fillStyle = '#d8443c';
    ctx.beginPath();
    ctx.moveTo(-150, 18); ctx.lineTo(-28, -6); ctx.lineTo(-28, 26); ctx.lineTo(-150, 44);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(150, 18); ctx.lineTo(28, -6); ctx.lineTo(28, 26); ctx.lineTo(150, 44);
    ctx.closePath(); ctx.fill();
    // Wingtip lights.
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath(); ctx.arc(-150, 30, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#39ff6a';
    ctx.beginPath(); ctx.arc(150, 30, 5, 0, Math.PI * 2); ctx.fill();
    // Fuselage (rear view, nose pointing up away from camera).
    ctx.fillStyle = '#f2f4f6';
    ctx.beginPath();
    ctx.moveTo(0, -78);
    ctx.lineTo(16, -30); ctx.lineTo(20, 34); ctx.lineTo(12, 62);
    ctx.lineTo(-12, 62); ctx.lineTo(-20, 34); ctx.lineTo(-16, -30);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#9aa4ad';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Canopy.
    ctx.fillStyle = '#274b73';
    ctx.beginPath();
    ctx.ellipse(0, -34, 11, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tail fin.
    ctx.fillStyle = '#d8443c';
    ctx.beginPath();
    ctx.moveTo(0, -66); ctx.lineTo(13, -30); ctx.lineTo(-13, -30);
    ctx.closePath(); ctx.fill();
    // Tailplane.
    ctx.fillStyle = '#c23a33';
    ctx.fillRect(-42, 44, 84, 10);
    ctx.restore();
  }

  render(state, time) {
    const { ctx } = this;
    const { plane, terrain, rings } = state;
    const cam = this.cameraFor(plane);
    this.drawSky(ctx, cam, time);
    this.drawTerrain(ctx, cam, terrain, rings);
    this.drawPlaneShadow(ctx, cam, plane, terrain);
    this.drawPlane(ctx, plane, time);
  }
}
