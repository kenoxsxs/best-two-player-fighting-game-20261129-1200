// TINTA DUEL — CPU opponent: a small state machine with a reaction
// delay and a difficulty setting. Own design. The CPU does not read the
// player's inputs directly; it reacts to the opponent's visible state
// (distance, whether they are attacking, whether they are blocking) after
// a delay, so it feels like a person with a reaction time, not a bot that
// knows the future.
//
// Difficulties:
//   easy   — slow reactions (420 ms), rarely blocks, walks into range.
//   normal — 260 ms reactions, blocks sometimes, mixes attacks.
//   hard   — 160 ms reactions, blocks often, punishes whiffed moves.

import { STATE } from './fighter.js';

export const DIFFICULTY = {
  easy: { reactionMs: 420, blockChance: 0.12, aggression: 0.35, name: 'MUDAH' },
  normal: { reactionMs: 260, blockChance: 0.3, aggression: 0.55, name: 'NORMAL' },
  hard: { reactionMs: 160, blockChance: 0.5, aggression: 0.75, name: 'SULIT' },
};

export class CPU {
  constructor(difficulty = 'normal') {
    this.setDifficulty(difficulty);
    this.mode = 'approach'; // approach | retreat | attack | block | jump | idle
    this.modeUntil = 0;
    this.reactAt = 0; // time (ms) when the next reaction is allowed
    this.heldBlock = false;
    this.rng = Math.random;
  }

  setDifficulty(name) {
    this.diff = DIFFICULTY[name] || DIFFICULTY.normal;
    this.diffName = name;
  }

  // Decide this frame's input for the CPU fighter.
  // me: the CPU fighter, foe: the human fighter, now: performance.now().
  decide(me, foe, now) {
    const input = {
      left: false, right: false, jump: false, crouch: false,
      light: false, strong: false, special: false, consume() {},
    };
    if (me.state === STATE.KO || me.state === STATE.DOWN ||
      me.state === STATE.HIT || me.state === STATE.BLOCKSTUN ||
      me.state === STATE.ATTACK) {
      return input; // locked in a state: no new decisions.
    }
    // Reaction delay: only re-decide after the delay has passed.
    if (now < this.reactAt) {
      return this.holdInput(me, foe, input);
    }
    this.reactAt = now + this.diff.reactionMs * (0.7 + this.rng() * 0.6);
    const dist = Math.abs(foe.x - me.x);
    const toward = foe.x > me.x ? 1 : -1;
    const foeAttacking = foe.state === STATE.ATTACK;
    const foeBlocking = foe.blocking;

    // If the foe is attacking and we are close, sometimes block.
    if (foeAttacking && dist < 190 && this.rng() < this.diff.blockChance) {
      this.mode = 'block';
      this.modeUntil = now + 350 + this.rng() * 350;
      this.heldBlock = true;
      return this.holdInput(me, foe, input);
    }
    this.heldBlock = false;

    // Pick a mode by distance and aggression.
    const r = this.rng();
    if (dist > 260) {
      this.mode = r < 0.75 ? 'approach' : (r < 0.85 ? 'jump' : 'idle');
    } else if (dist > 120) {
      this.mode = r < this.diff.aggression ? 'approach' : (r < 0.7 ? 'idle' : 'retreat');
    } else {
      // In range: attack, or occasionally retreat / block.
      if (r < this.diff.aggression) this.mode = 'attack';
      else if (r < this.diff.aggression + 0.15) this.mode = 'retreat';
      else this.mode = 'idle';
    }
    this.modeUntil = now + 250 + this.rng() * 450;
    return this.holdInput(me, foe, input);
  }

  holdInput(me, foe, input) {
    const toward = foe.x > me.x ? 1 : -1;
    const dist = Math.abs(foe.x - me.x);
    if (this.mode === 'block' || this.heldBlock) {
      // Hold away from the foe.
      if (toward === 1) input.left = true;
      else input.right = true;
      return input;
    }
    if (this.mode === 'approach') {
      if (toward === 1) input.right = true;
      else input.left = true;
      return input;
    }
    if (this.mode === 'retreat') {
      if (toward === 1) input.left = true;
      else input.right = true;
      return input;
    }
    if (this.mode === 'jump') {
      input.jump = true;
      if (toward === 1) input.right = true;
      else input.left = true;
      return input;
    }
    if (this.mode === 'attack') {
      // Pick a move by distance: close = light/strong mix, mid = strong,
      // far = special (a lunge). Crouch-low sometimes when the foe blocks.
      if (foe.blocking && this.rng() < 0.4) {
        input.crouch = true;
        input.light = true;
        return input;
      }
      if (dist < 70) {
        input.light = this.rng() < 0.55;
        input.strong = !input.light;
      } else if (dist < 130) {
        input.strong = this.rng() < 0.6;
        input.light = !input.strong;
      } else {
        input.special = this.rng() < 0.6;
        input.strong = !input.special;
      }
      return input;
    }
    return input; // idle
  }
}
