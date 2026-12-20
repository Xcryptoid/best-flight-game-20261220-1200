// Keyboard and mouse controls. Keys are tracked as a set; the mouse steers
// by offset from screen centre while held or after a click (pointer steer).
import { clamp } from './random.js';

export class Input {
  constructor(canvas, onAction) {
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, active: false, down: false };
    this.onAction = onAction;
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) {
        if (k === 'p' || k === 'escape') onAction('pause');
        else if (k === 'h') onAction('help');
        else if (k === 'c') onAction('camera');
        else if (k === 'm') onAction('mute');
        else if (k === 'r') onAction('restart');
        else if (k === 'enter' || k === ' ') onAction('confirm');
      }
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
      this.mouse.y = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
      if (this.mouse.down) this.mouse.active = true;
    });
    canvas.addEventListener('pointerdown', () => {
      this.mouse.down = true;
      this.mouse.active = true;
      onAction('pointer');
    });
    window.addEventListener('pointerup', () => { this.mouse.down = false; });
  }

  // Normalised control vector for the physics step.
  controls() {
    const k = this.keys;
    let pitch = 0;
    let roll = 0;
    if (k.has('arrowup')) pitch += 1;
    if (k.has('arrowdown')) pitch -= 1;
    if (k.has('arrowleft') || k.has('a')) roll -= 1;
    if (k.has('arrowright') || k.has('d')) roll += 1;
    if (this.mouse.active && pitch === 0 && roll === 0) {
      // Mouse above centre climbs, below centre descends (stick-style pull).
      pitch = clamp(-this.mouse.y * 1.6, -1, 1);
      roll = clamp(this.mouse.x * 1.7, -1, 1);
      if (Math.abs(pitch) < 0.08) pitch = 0;
      if (Math.abs(roll) < 0.08) roll = 0;
    }
    let throttleDelta = 0;
    if (k.has('w') || k.has('shift')) throttleDelta += 0.55;
    if (k.has('s') || k.has('control')) throttleDelta -= 0.7;
    let rudder = 0;
    if (k.has('q')) rudder -= 1;
    if (k.has('e')) rudder += 1;
    return { pitch, roll, rudder, throttleDelta, brake: k.has('b') };
  }
}
