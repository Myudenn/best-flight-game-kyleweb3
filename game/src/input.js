// Keyboard + mouse input. Arrow keys fly; W/S (or Shift/Ctrl) throttle.
// Mouse drag steers (roll + pitch) while held.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouse = { down: false, dx: 0, dy: 0 };
    this.pressed = new Set(); // edge-triggered, consumed by game
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.key);
      this.keys.add(e.key);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('mousedown', (e) => {
      this.mouse.down = true; this.mouse.dx = 0; this.mouse.dy = 0;
      this.mouse.lx = e.clientX; this.mouse.ly = e.clientY;
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.mouse.down) return;
      this.mouse.dx += e.clientX - (this.mouse.lx ?? e.clientX);
      this.mouse.dy += e.clientY - (this.mouse.ly ?? e.clientY);
      this.mouse.lx = e.clientX; this.mouse.ly = e.clientY;
    });
    window.addEventListener('mouseup', () => { this.mouse.down = false; });
  }

  consume(key) {
    if (this.pressed.has(key)) { this.pressed.delete(key); return true; }
    return false;
  }

  // Continuous control values in [-1, 1] (pitch +, roll +), throttle flags.
  read() {
    const k = this.keys;
    let pitch = 0, roll = 0;
    if (k.has('ArrowUp')) pitch += 1;
    if (k.has('ArrowDown')) pitch -= 1;
    if (k.has('ArrowLeft')) roll -= 1;
    if (k.has('ArrowRight')) roll += 1;
    if (this.mouse.down) {
      roll += Math.max(-1, Math.min(1, this.mouse.dx / 120));
      pitch -= Math.max(-1, Math.min(1, this.mouse.dy / 120));
      this.mouse.dx *= 0.85; this.mouse.dy *= 0.85;
    }
    return {
      pitch: Math.max(-1, Math.min(1, pitch)),
      roll: Math.max(-1, Math.min(1, roll)),
      throttleUp: k.has('w') || k.has('W') || k.has('Shift'),
      throttleDown: k.has('s') || k.has('S') || k.has('Control'),
    };
  }
}
