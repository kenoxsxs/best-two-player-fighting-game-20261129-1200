// TINTA DUEL — physics: pushboxes, arena bounds, corner behaviour and
// hit resolution. Own design. Two rules matter most:
//  1. Fighters can never overlap: their pushboxes shove each other apart.
//  2. A fighter in the corner cannot be pushed out of the arena; the
//     attacker is pushed back instead, so corner pressure stays fair and
//     nobody gets stuck inside a wall.

import { FIGHT } from './moves.js';
import { STATE } from './fighter.js';

// Keep both fighters inside the arena and apart from each other.
export function resolveBodies(a, b) {
  // Arena bounds first.
  for (const f of [a, b]) {
    const half = f.width / 2;
    if (f.x - half < FIGHT.arenaLeft) f.x = FIGHT.arenaLeft + half;
    if (f.x + half > FIGHT.arenaRight) f.x = FIGHT.arenaRight - half;
  }
  // Pushbox: if the bodies overlap, split the overlap. The fighter with
  // more room to move takes the bigger share; a fighter pinned against a
  // wall takes none and the other takes all of it.
  const aHalf = a.width / 2;
  const bHalf = b.width / 2;
  const overlap = (aHalf + bHalf) - Math.abs(a.x - b.x);
  if (overlap <= 0) return;
  const aRoomLeft = (a.x - aHalf) - FIGHT.arenaLeft;
  const aRoomRight = FIGHT.arenaRight - (a.x + aHalf);
  const bRoomLeft = (b.x - bHalf) - FIGHT.arenaLeft;
  const bRoomRight = FIGHT.arenaRight - (b.x + bHalf);
  const dir = a.x < b.x ? 1 : -1; // a is left of b: push a left, b right
  // How far each fighter can move in the push direction.
  const aRoom = dir === 1 ? aRoomLeft : aRoomRight;
  const bRoom = dir === 1 ? bRoomRight : bRoomLeft;
  const totalRoom = aRoom + bRoom;
  let aShare = 0.5;
  if (totalRoom <= 0.001) {
    aShare = 0.5;
  } else {
    aShare = aRoom / totalRoom;
  }
  const aPush = Math.min(overlap * aShare, aRoom);
  const bPush = Math.min(overlap - aPush, bRoom);
  const leftover = overlap - aPush - bPush;
  a.x -= dir * (aPush + leftover * 0.5);
  b.x += dir * (bPush + leftover * 0.5);
  // Clamp again after the push.
  for (const f of [a, b]) {
    const half = f.width / 2;
    if (f.x - half < FIGHT.arenaLeft) f.x = FIGHT.arenaLeft + half;
    if (f.x + half > FIGHT.arenaRight) f.x = FIGHT.arenaRight - half;
  }
}

// Axis-aligned box overlap test.
export function boxesOverlap(hb, hurt) {
  return hb.x < hurt.x + hurt.w && hb.x + hb.w > hurt.x &&
    hb.y < hurt.y + hurt.h && hb.y + hb.h > hurt.y;
}

// Resolve one attacker's active hitbox against the defender.
// Returns: null (no hit), or { blocked, parried, move }.
// Blocking rules: hold AWAY from the attacker. A low attack must be
// blocked crouching; a high attack (overhead) must be blocked standing.
// A fighter in hitstun, blockstun, down or KO cannot block.
// Parry: a block that BEGAN within the parry window (<=6 frames before
// the blade connects) is a perfect parry — the defender takes no chip,
// the attacker's posture is drained and the attacker is pushed back.
// A dashing fighter in i-frames cannot be hit at all.
export function resolveHit(attacker, defender) {
  const hb = attacker.hitbox();
  if (!hb || attacker.hasHit) return null;
  if (defender.state === STATE.KO || defender.state === STATE.DOWN) return null;
  if (defender.invulnFrames > 0) return null; // dash i-frames: bilah lewat
  const hurt = defender.hurtbox();
  if (!boxesOverlap(hb, hurt)) return null;
  attacker.hasHit = true;
  const data = hb.data;
  const canBlock = defender.state === STATE.BLOCK || defender.state === STATE.BLOCKSTUN ||
    defender.state === STATE.IDLE || defender.state === STATE.WALK || defender.state === STATE.CROUCH;
  let blocked = false;
  let parried = false;
  if (canBlock && defender.blocking) {
    // Low attacks slip past a standing block.
    const lowVsStanding = data.height === 'low' && !defender.crouching;
    // High attacks (overhead) slip past a crouching block.
    const highVsCrouching = data.height === 'high' && defender.crouching;
    blocked = !lowVsStanding && !highVsCrouching;
    // Parry: blok yang baru dimulai (<=6 frame) tepat saat bilah kena,
    // DAN blok itu dimulai setelah serangan dimulai (reaksi terhadap
    // serangan, bukan blok yang sudah ditahan lama). stateFrames =
    // frame sejak masuk BLOCK; moveFrame = frame sejak serangan mulai.
    // Blok dimulai setelah serangan ⟺ stateFrames < moveFrame.
    if (blocked && defender.state === STATE.BLOCK && defender.stateFrames <= 6 &&
      defender.stateFrames < attacker.moveFrame) {
      parried = true;
    }
  }
  if (parried) {
    return { blocked: true, parried: true, move: data };
  }
  if (blocked) {
    defender.takeBlock(data, attacker.facing);
    return { blocked: true, parried: false, move: data };
  }
  defender.takeHit(data, attacker.facing);
  return { blocked: false, parried: false, move: data };
}
