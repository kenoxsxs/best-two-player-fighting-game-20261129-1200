// TINTA DUEL — input: keyboard for two players on separate zones.
// Own design. P1 lives on the left of the keyboard (WASD + F/G/H), P2 on
// the right (arrows + K/L/;). The zones do not share rows, which keeps the
// two players' simultaneous presses off the same matrix lines and avoids
// ghosting on ordinary keyboards. Attacks go through a short input buffer
// so a press a few frames early still comes out.

import { FIGHT } from './moves.js';

// Key codes (event.code — layout-independent).
const P1_KEYS = {
  left: 'KeyA', right: 'KeyD', jump: 'KeyW', crouch: 'KeyS',
  light: 'KeyF', strong: 'KeyG', special: 'KeyH',
};
const P2_KEYS = {
  left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', crouch: 'ArrowDown',
  light: 'KeyK', strong: 'KeyL', special: 'Semicolon',
};

export class Input {
  constructor() {
    this.down = new Set();
    this.pressed = new Set(); // edge-triggered, consumed each frame
    this.buf1 = []; // buffered attack presses for P1: { key, frames }
    this.buf2 = [];
    this.anyKey = false;
  }

  attach() {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.down.add(e.code);
      this.pressed.add(e.code);
      this.anyKey = true;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => {
      this.down.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.down.clear();
    });
  }

  // Read the held state for one player and queue attack presses.
  // Returns { left, right, jump, crouch, light, strong, special } where the
  // attack fields are true only on the frame the key was pressed (buffered).
  // tapLeft/tapRight are true on the frame a direction key was PRESSED
  // (edge) — the fighter uses them for double-tap dash detection.
  poll(player) {
    const keys = player === 1 ? P1_KEYS : P2_KEYS;
    const buf = player === 1 ? this.buf1 : this.buf2;
    // Queue fresh attack presses into the buffer.
    for (const [name, code] of [['light', keys.light], ['strong', keys.strong], ['special', keys.special]]) {
      if (this.pressed.has(code)) buf.push({ key: name, frames: FIGHT.inputBufferFrames });
    }
    // Age the buffer; the oldest press wins.
    for (const b of buf) b.frames--;
    while (buf.length && buf[0].frames <= 0) buf.shift();
    const attack = buf.length ? buf[0].key : null;
    return {
      left: this.down.has(keys.left),
      right: this.down.has(keys.right),
      jump: this.down.has(keys.jump),
      crouch: this.down.has(keys.crouch),
      light: attack === 'light',
      strong: attack === 'strong',
      special: attack === 'special',
      tapLeft: this.pressed.has(keys.left),
      tapRight: this.pressed.has(keys.right),
      // The buffered press is consumed by the caller after use.
      consume() {
        if (buf.length) buf.shift();
      },
    };
  }

  // The jump key is edge-triggered (a held jump must not auto-jump).
  jumpPressed(player) {
    const keys = player === 1 ? P1_KEYS : P2_KEYS;
    return this.pressed.has(keys.jump);
  }

  endFrame() {
    this.pressed.clear();
    this.anyKey = false;
  }
}

// Human-readable key map, shown on the title screen and the HTML hint.
// Two rows only: P1 and P2 zones are fully separate (ghosting-safe), and
// dash is a double-tap of a direction key (no extra key to remember).
export const KEYMAP = [
  { label: 'P1 — SUMI', keys: 'A/D gerak · W lompat · S jongkok · F/G/H jurus · ketuk 2× arah = dash · tahan menjauhi = blok' },
  { label: 'P2 — AKA', keys: '←/→ gerak · ↑ lompat · ↓ jongkok · K/L/; jurus · ketuk 2× arah = dash · tahan menjauhi = blok' },
];
