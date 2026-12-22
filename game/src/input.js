// Keyboard + mouse input. Keys drive the kart; the mouse clicks menu
// buttons and can hold either side of the road to steer.

import { buttons } from './hud.js';
import { VIEW_W } from './config.js';

export class Input {
  constructor(canvas, onAction) {
    this.keys = new Set();
    this.mouseSteer = 0;
    this.onAction = onAction;
    this.useItemQueued = false;
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(k);
      if (k === 'e' || k === 'f') this.useItemQueued = true;
      if (k === 'p' || k === 'escape') onAction('pauseToggle');
      if (k === 'h') onAction('helpToggle');
      if (k === 'm') onAction('muteToggle');
      if (k === 'r') onAction('restart');
      if (k === 'enter') onAction('confirm');
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('pointerdown', (e) => {
      const { x, y } = this.toGame(canvas, e);
      for (const b of buttons) {
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
          onAction('button', b.id);
          return;
        }
      }
      this.mouseSteer = x < VIEW_W / 2 ? -1 : 1;
      onAction('canvasPress');
    });
    window.addEventListener('pointerup', () => { this.mouseSteer = 0; });
  }

  toGame(canvas, e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width * canvas.width,
      y: (e.clientY - rect.top) / rect.height * canvas.height,
    };
  }

  // Current driving controls for the player kart.
  controls() {
    const k = this.keys;
    const up = k.has('w') || k.has('arrowup');
    const down = k.has('s') || k.has('arrowdown');
    const left = k.has('a') || k.has('arrowleft');
    const right = k.has('d') || k.has('arrowright');
    let steer = (right ? 1 : 0) - (left ? 1 : 0);
    if (steer === 0) steer = this.mouseSteer;
    const useItem = this.useItemQueued;
    this.useItemQueued = false;
    return {
      throttle: up ? 1 : down ? -1 : 0,
      steer,
      drift: k.has(' ') || k.has('shift'),
      useItem,
    };
  }
}
