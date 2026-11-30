// TINTA DUEL — CPU opponent: a small state machine with a reaction
// delay and a difficulty setting. Own design. The CPU does not read the
// player's inputs directly; it reacts to the opponent's visible state
// (distance, whether they are attacking, whether they are blocking) after
// a delay, so it feels like a person with a reaction time, not a bot that
// knows the future.
//
// Tier B (i) — smarter CPU:
//   - Frame-based time (60 fps frames, not performance.now()) + seeded
//     RNG (mulberry32): the same seed + inputs give the same match, so
//     CPU-vs-CPU fuzz is reproducible and the KO replay stays honest.
//   - Punish: when the foe whiffs (attack in recovery, no hit landed)
//     and we are in range, attack immediately instead of waiting.
//   - Parry: when the foe's blade is about to connect, sometimes block
//     with fresh timing (inside the 6-frame parry window).
//   - Mix high/low: crouch slash when the foe blocks standing; standing
//     attack when the foe crouches (a crouch block can't stop a high hit).
//
// Difficulties:
//   easy   — 25-frame reactions, rarely blocks/parries/punishes.
//   normal — 16-frame reactions, blocks sometimes, mixes attacks.
//   hard   — 10-frame reactions, blocks often, punishes whiffs, parries.

import { STATE } from './fighter.js';

export const DIFFICULTY = {
  easy: { reactionFrames: 25, blockChance: 0.12, parryChance: 0.05, punishChance: 0.2, aggression: 0.35, name: 'MUDAH' },
  normal: { reactionFrames: 16, blockChance: 0.3, parryChance: 0.15, punishChance: 0.5, aggression: 0.55, name: 'NORMAL' },
  hard: { reactionFrames: 10, blockChance: 0.5, parryChance: 0.3, punishChance: 0.8, aggression: 0.75, name: 'SULIT' },
};

// Mulberry32 — tiny seeded PRNG (deterministic across runs).
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class CPU {
  constructor(difficulty = 'normal') {
    this.setDifficulty(difficulty);
    this.mode = 'approach'; // approach | retreat | attack | block | jump | idle
    this.modeUntil = 0;
    this.reactAt = 0; // frame when the next reaction is allowed
    this.heldBlock = false;
    this.seed = 1337;
    this.rand = mulberry32(this.seed);
  }

  setDifficulty(name) {
    this.diff = DIFFICULTY[name] || DIFFICULTY.normal;
    this.diffName = name;
  }

  setSeed(seed) {
    this.seed = seed >>> 0;
    this.rand = mulberry32(this.seed);
  }

  // Decide this frame's input for the CPU fighter.
  // me: the CPU fighter, foe: the human fighter, frame: simulation frame.
  decide(me, foe, frame) {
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
    if (frame < this.reactAt) {
      return this.holdInput(me, foe, input);
    }
    this.reactAt = frame + Math.round(this.diff.reactionFrames * (0.7 + this.rand() * 0.6));
    const dist = Math.abs(foe.x - me.x);
    const toward = foe.x > me.x ? 1 : -1;
    const foeAttacking = foe.state === STATE.ATTACK;
    const foeBlocking = foe.blocking;

    // PUNISH: the foe whiffed — their attack is in recovery (past the
    // active frames) and never connected. Step in and attack at once.
    if (foeAttacking && foe.move && foe.hasHit === false) {
      const activeEnd = foe.move.startup + foe.move.active;
      if (foe.moveFrame > activeEnd && dist < 240 && this.rand() < this.diff.punishChance) {
        this.mode = 'attack';
        this.modeUntil = frame + 12;
        return this.holdInput(me, foe, input);
      }
    }

    // PARRY: the foe's blade is about to connect (active frames, in
    // range). Block with fresh timing — if we started blocking within
    // 6 frames of the attack, the physics layer turns it into a parry.
    if (foeAttacking && foe.move && foe.moveFrame >= foe.move.startup &&
      foe.moveFrame < foe.move.startup + foe.move.active &&
      dist < 304 && this.rand() < this.diff.parryChance) {
      this.mode = 'block';
      this.modeUntil = frame + 20 + Math.floor(this.rand() * 20);
      this.heldBlock = true;
      return this.holdInput(me, foe, input);
    }

    // If the foe is attacking and we are close, sometimes block.
    if (foeAttacking && dist < 304 && this.rand() < this.diff.blockChance) {
      this.mode = 'block';
      this.modeUntil = frame + 21 + Math.floor(this.rand() * 21);
      this.heldBlock = true;
      return this.holdInput(me, foe, input);
    }
    this.heldBlock = false;

    // Pick a mode by distance and aggression.
    const r = this.rand();
    if (dist > 416) {
      this.mode = r < 0.75 ? 'approach' : (r < 0.85 ? 'jump' : 'idle');
    } else if (dist > 192) {
      this.mode = r < this.diff.aggression ? 'approach' : (r < 0.7 ? 'idle' : 'retreat');
    } else {
      // In range: attack, or occasionally retreat / block.
      if (r < this.diff.aggression) this.mode = 'attack';
      else if (r < this.diff.aggression + 0.15) this.mode = 'retreat';
      else this.mode = 'idle';
    }
    this.modeUntil = frame + 15 + Math.floor(this.rand() * 27);
    return this.holdInput(me, foe, input);
  }

  holdInput(me, foe, input) {
    const toward = foe.x > me.x ? 1 : -1;
    const dist = Math.abs(foe.x - me.x);
    if (this.mode === 'block' || this.heldBlock) {
      // Hold away from the foe. Crouch-block when the foe attacks low.
      if (foe.state === STATE.ATTACK && foe.move && foe.move.height === 'low') {
        input.crouch = true;
      }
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
      // Mix high/low: if the foe blocks standing, go low (a crouch
      // slash slips past a standing block is false — a low attack must
      // be blocked crouching, so crouching low hits a standing guard).
      // If the foe crouches, attack standing (a high hit slips past a
      // crouching block).
      if (foe.blocking && !foe.crouching && this.rand() < 0.4) {
        input.crouch = true;
        input.light = true;
        return input;
      }
      if (foe.crouching && this.rand() < 0.5) {
        input.strong = true; // high hit vs a crouching guard
        return input;
      }
      // Pick a move by distance: close = light/strong mix, mid = strong,
      // far = special (a lunge). Crouch-low sometimes when the foe blocks.
      if (foe.blocking && this.rand() < 0.4) {
        input.crouch = true;
        input.light = true;
        return input;
      }
      if (dist < 112) {
        input.light = this.rand() < 0.55;
        input.strong = !input.light;
      } else if (dist < 208) {
        input.strong = this.rand() < 0.6;
        input.light = !input.strong;
      } else {
        input.special = this.rand() < 0.6;
        input.strong = !input.special;
      }
      return input;
    }
    return input; // idle
  }
}
