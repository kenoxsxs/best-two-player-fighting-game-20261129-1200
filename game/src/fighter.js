// TINTA DUEL — Fighter: one combatant's state, movement and attacks.
// Own design. A fighter is a small state machine: idle, walk, jump, crouch,
// block, attack (startup/active/recovery), hitstun, blockstun, down, ko.
// The hitbox exists only during a move's active frames; the hurtbox is the
// body. Blocking is holding AWAY from the opponent. Low attacks must be
// blocked crouching; mid attacks are blocked standing or crouching.

import { FIGHT, SUMI_MOVES, AKA_MOVES } from './moves.js';

export const STATE = {
  IDLE: 'idle', WALK: 'walk', JUMP: 'jump', CROUCH: 'crouch',
  BLOCK: 'block', ATTACK: 'attack', HIT: 'hit', BLOCKSTUN: 'blockstun',
  DOWN: 'down', KO: 'ko', WIN: 'win',
  DASH: 'dash', GUARDBREAK: 'guardbreak',
};

export class Fighter {
  constructor(def) {
    // def: { name, color, ink, moves, walkSpeed, width, height, crouchHeight, facing }
    this.name = def.name;
    this.color = def.color; // main ink colour
    this.ink = def.ink; // particle colour
    this.moves = def.moves;
    this.walkSpeed = def.walkSpeed;
    this.width = def.width;
    this.height = def.height;
    this.crouchHeight = def.crouchHeight;
    this.x = def.x;
    this.y = FIGHT.groundY;
    this.vx = 0;
    this.vy = 0;
    this.facing = def.facing; // 1 = faces right, -1 = faces left
    this.health = FIGHT.maxHealth;
    this.state = STATE.IDLE;
    this.stateFrames = 0; // frames spent in the current state
    this.stunFrames = 0; // frames of hitstun/blockstun left (set on hit)
    this.move = null; // active move key
    this.moveFrame = 0; // frames since the move started
    this.hasHit = false; // this move already connected once
    this.onGround = true;
    this.blocking = false;
    this.crouching = false;
    this.roundsWon = 0;
    this.attackAnim = 0; // 0..1 progress of the attack pose (for rendering)
    this.hitFlash = 0; // frames of white flash left (rendering)
    this.walkPhase = 0; // walk cycle (rendering)
    this._rig = null; // pose rig saat ini (diisi game loop tiap step)
    this._tip = null; // ujung pedang dunia (diisi game loop tiap step)
    this.wasHitLow = false;
    this.justLanded = false; // set on the frame the fighter lands (squash)
    this.squash = 1; // vertical squash/stretch (1 = normal)
    // ---- Tier A: posture, ki, dash, bobot ----
    this.posture = FIGHT.maxPosture; // kuda-kuda; habis = guard break
    this.ki = 0; // meter tinta; jurus spesial butuh 50
    this.weightFactor = def.weightFactor ?? 1; // AKA berat: knockback lebih kecil
    this.invulnFrames = 0; // frame kebal (dash)
    this.dashDir = 0;
    this.tapDir = 0; // arah ketukan terakhir (untuk deteksi double-tap)
    this.tapAge = 999; // frame sejak ketukan terakhir
    this._prevTip = null; // ujung pedang frame sebelumnya (swept arc)
  }

  get front() {
    return this.facing === 1 ? this.x + this.width / 2 : this.x - this.width / 2;
  }

  // The hurtbox: the body. Crouching shrinks it vertically.
  hurtbox() {
    const h = this.crouching ? this.crouchHeight : this.height;
    const top = this.y - h;
    return { x: this.x - this.width / 2, y: top, w: this.width, h };
  }

  // The hitbox: only exists while a move is in its active frames.
  // Swept arc: gabungan AABB segmen bilah frame ini + frame sebelumnya,
  // jadi tebasan yang menyapu tidak "melompati" lawan di antara dua frame.
  // Jujur dari rig: kotak pembatas (AABB) segmen bilah tangan->ujung
  // pedang selama frame aktif (diisi game loop di f._tip). Tanpa _tip,
  // fallback ke jarak dari moves.js.
  hitbox() {
    if (this.state !== STATE.ATTACK || !this.move) return null;
    const data = this.moves[this.move];
    const activeStart = data.startup;
    const activeEnd = data.startup + data.active;
    if (this.moveFrame < activeStart || this.moveFrame >= activeEnd) return null;
    if (this._tip) {
      const m = 26; // margin di sekitar bilah
      let x1 = Math.min(this._tip.handX, this._tip.x);
      let y1 = Math.min(this._tip.handY, this._tip.y);
      let x2 = Math.max(this._tip.handX, this._tip.x);
      let y2 = Math.max(this._tip.handY, this._tip.y);
      // Swept arc: gabung dengan segmen bilah frame sebelumnya — TAPI
      // hanya bila frame sebelumnya JUGA aktif. Ujung dari frame windup
      // (pedang masih ditarik ke belakang) tidak boleh memperlebar
      // hitbox ke belakang petarung: sapuan hanya mencakup ruang yang
      // dilalui bilah SELAMA frame aktif.
      const p = this._prevTip;
      const prevActive = this.moveFrame - 1 >= activeStart && this.moveFrame - 1 < activeEnd;
      if (p && prevActive) {
        x1 = Math.min(x1, p.handX, p.x);
        y1 = Math.min(y1, p.handY, p.y);
        x2 = Math.max(x2, p.handX, p.x);
        y2 = Math.max(y2, p.handY, p.y);
      }
      return { x: x1 - m, y: y1 - m, w: x2 - x1 + m * 2, h: y2 - y1 + m * 2, move: this.move, data };
    }
    const reach = data.range;
    const front = this.front;
    const x = this.facing === 1 ? front : front - reach;
    // Low attacks hit low; everything else hits mid-height.
    // Heights scale with the fighter's real height (reference 132).
    const hs = this.height / 132;
    const y = data.height === 'low' ? this.y - 50 * hs : this.y - this.height + 38 * hs;
    const h = data.height === 'low' ? 50 * hs : 68 * hs;
    return { x, y, w: reach, h, move: this.move, data };
  }

  // Can this fighter start a new action right now?
  canAct() {
    return this.state === STATE.IDLE || this.state === STATE.WALK ||
      this.state === STATE.CROUCH || this.state === STATE.BLOCK;
  }

  // Can this fighter attack from the air?
  canAirAttack() {
    return this.state === STATE.JUMP && !this.move;
  }

  startMove(key) {
    if (!this.moves[key]) return false;
    if (this.state === STATE.JUMP) {
      if (key !== 'air') return false;
    } else if (!this.canAct()) return false;
    // Jurus spesial butuh ki 50; kalau kurang, tidak keluar (dan tidak
    // menghabiskan buffer input — pemanggil yang memutuskan).
    if (key === 'special' && this.ki < FIGHT.specialKiCost) return false;
    if (key === 'special') this.ki -= FIGHT.specialKiCost;
    this.move = key;
    this.moveFrame = 0;
    this.hasHit = false;
    this.state = STATE.ATTACK;
    this.stateFrames = 0;
    this.attackAnim = 0;
    return true;
  }

  // Called every frame with the opponent and the input for this fighter.
  // input: { left, right, jump, crouch, light, strong, special }
  // Returns an event string for the game loop ('hit' is handled by the loop).
  update(input, opponent) {
    this.stateFrames++;
    this.tapAge++;
    if (this.invulnFrames > 0) this.invulnFrames--;
    // Posture pulih pelan saat tidak sedang menahan serangan.
    if (!this.blocking && (this.state === STATE.IDLE || this.state === STATE.WALK)) {
      this.posture = Math.min(FIGHT.maxPosture, this.posture + 0.35);
    }
    // Face the opponent when grounded and not locked in an attack.
    if (this.onGround && this.state !== STATE.ATTACK && this.state !== STATE.HIT &&
      this.state !== STATE.BLOCKSTUN && this.state !== STATE.DOWN &&
      this.state !== STATE.DASH && this.state !== STATE.GUARDBREAK) {
      this.facing = opponent.x >= this.x ? 1 : -1;
    }
    const toward = this.facing; // +1 = toward opponent when facing them
    const away = -this.facing;

    switch (this.state) {
      case STATE.IDLE:
      case STATE.WALK: {
        this.crouching = false;
        // Dash: ketuk dua kali arah yang sama dalam jendela tap.
        const tapDir = input.tapLeft ? -1 : (input.tapRight ? 1 : 0);
        if (tapDir !== 0) {
          if (this.tapDir === tapDir && this.tapAge <= FIGHT.dashTapWindow) {
            this.state = STATE.DASH;
            this.stateFrames = 0;
            this.dashDir = tapDir;
            this.vx = tapDir * FIGHT.dashSpeed;
            this.invulnFrames = FIGHT.dashIframes;
            this.tapDir = 0;
            this.tapAge = 999;
            break;
          }
          this.tapDir = tapDir;
          this.tapAge = 0;
        }
        // Block: hold AWAY from the opponent.
        const holdingAway = (away === 1 && input.right) || (away === -1 && input.left);
        if (holdingAway) {
          this.state = STATE.BLOCK;
          this.stateFrames = 0;
          this.blocking = true;
          break;
        }
        this.blocking = false;
        if (input.crouch) {
          this.state = STATE.CROUCH;
          this.stateFrames = 0;
          this.crouching = true;
          break;
        }
        if (input.jump && this.onGround) {
          this.vy = FIGHT.jumpVelocity;
          this.onGround = false;
          this.state = STATE.JUMP;
          this.stateFrames = 0;
          break;
        }
        // Walk toward / away.
        let dir = 0;
        if (input.left) dir -= 1;
        if (input.right) dir += 1;
        if (dir !== 0) {
          this.state = STATE.WALK;
          this.walkPhase += 0.18;
          this.x += dir * this.walkSpeed;
        } else {
          this.state = STATE.IDLE;
        }
        break;
      }
      case STATE.CROUCH: {
        this.crouching = true;
        const holdingAway = (away === 1 && input.right) || (away === -1 && input.left);
        this.blocking = holdingAway;
        if (holdingAway) {
          this.state = STATE.BLOCK;
          this.stateFrames = 0;
          break;
        }
        if (!input.crouch) {
          this.state = STATE.IDLE;
          this.stateFrames = 0;
          this.crouching = false;
        }
        break;
      }
      case STATE.BLOCK: {
        const holdingAway = (away === 1 && input.right) || (away === -1 && input.left);
        this.blocking = holdingAway;
        this.crouching = input.crouch;
        if (!holdingAway) {
          this.state = input.crouch ? STATE.CROUCH : STATE.IDLE;
          this.stateFrames = 0;
          this.blocking = false;
        }
        break;
      }
      case STATE.JUMP: {
        // Air control: small horizontal drift.
        let dir = 0;
        if (input.left) dir -= 1;
        if (input.right) dir += 1;
        this.x += dir * this.walkSpeed * 0.55;
        break;
      }
      case STATE.ATTACK: {
        this.moveFrame++;
        const data = this.moves[this.move];
        const total = data.startup + data.active + data.recovery;
        this.attackAnim = Math.min(1, this.moveFrame / total);
        if (this.moveFrame >= total) {
          const wasAir = this.move === 'air';
          // Serangan meleset tetap memberi sedikit ki (usaha dihargai).
          if (!this.hasHit) this.ki = Math.min(FIGHT.maxKi, this.ki + FIGHT.kiOnWhiff);
          this.move = null;
          this.moveFrame = 0;
          this.state = wasAir && !this.onGround ? STATE.JUMP : STATE.IDLE;
          this.stateFrames = 0;
        }
        break;
      }
      case STATE.DASH: {
        // Momentum + gesekan lantai; kebal hanya di awal dash.
        this.x += this.vx;
        this.vx *= 0.88;
        if (this.stateFrames >= FIGHT.dashFrames) {
          this.state = STATE.IDLE;
          this.stateFrames = 0;
          this.vx = 0;
        }
        break;
      }
      case STATE.GUARDBREAK: {
        // Terbuka: tidak bisa blok, tidak bisa bergerak, lalu bangkit
        // dengan posture sebagian.
        if (this.stateFrames >= FIGHT.guardbreakFrames) {
          this.state = STATE.IDLE;
          this.stateFrames = 0;
          this.posture = FIGHT.guardbreakPosture;
        }
        break;
      }
      case STATE.HIT: {
        // Frozen in hitstun; the game loop counts it down via stateFrames
        // against the stored stun length.
        if (this.stateFrames >= this.stunFrames) {
          this.state = this.onGround ? STATE.IDLE : STATE.JUMP;
          this.stateFrames = 0;
        }
        break;
      }
      case STATE.BLOCKSTUN: {
        if (this.stateFrames >= this.stunFrames) {
          this.state = STATE.IDLE;
          this.stateFrames = 0;
          this.blocking = false;
        }
        break;
      }
      case STATE.DOWN: {
        if (this.stateFrames >= FIGHT.knockdownFrames) {
          this.state = STATE.IDLE;
          this.stateFrames = 0;
          this.y = FIGHT.groundY;
          this.vy = 0;
        }
        break;
      }
      case STATE.KO:
      case STATE.WIN:
        break;
      default:
        break;
    }

    // Gravity and landing.
    if (!this.onGround) {
      this.vy += FIGHT.gravity;
      this.y += this.vy;
      if (this.y >= FIGHT.groundY) {
        this.y = FIGHT.groundY;
        this.vy = 0;
        this.onGround = true;
        this.justLanded = true;
        if (this.state === STATE.JUMP) {
          this.state = STATE.IDLE;
          this.stateFrames = 0;
        }
      }
    }
    if (this.hitFlash > 0) this.hitFlash--;
  }

  // Apply a clean hit. Returns the move data (for feel/sound).
  takeHit(moveData, attackerFacing) {
    if (this.state === STATE.KO || this.state === STATE.DOWN) return null;
    this.health = Math.max(0, this.health - moveData.damage);
    this.hitFlash = 5;
    this.wasHitLow = moveData.height === 'low';
    // Knockback sesuai bobot: AKA yang berat terdorong lebih sedikit.
    this.x += attackerFacing * moveData.knockback * 0.28 * this.weightFactor;
    if (moveData.launch) {
      this.vy = moveData.launch;
      this.onGround = false;
    }
    if (this.health <= 0) {
      this.state = STATE.KO;
      this.stateFrames = 0;
      this.move = null;
      return moveData;
    }
    if (moveData.knockdown) {
      this.state = STATE.DOWN;
      this.stateFrames = 0;
      this.move = null;
      return moveData;
    }
    this.state = STATE.HIT;
    this.stunFrames = moveData.hitstun;
    this.stateFrames = 0;
    this.move = null;
    return moveData;
  }

  // Apply a blocked hit (chip damage + blockstun + posture drain, no knockdown).
  // Posture habis = guard break: karakter terbuka dan tidak bisa blok.
  takeBlock(moveData, attackerFacing) {
    this.health = Math.max(0, this.health - moveData.chip);
    this.x += attackerFacing * moveData.knockback * 0.12 * this.weightFactor;
    this.posture -= moveData.postureDmg || 10;
    if (this.health <= 0) {
      // Chip damage can finish a round.
      this.state = STATE.KO;
      this.stateFrames = 0;
      this.move = null;
      return moveData;
    }
    if (this.posture <= 0) {
      this.posture = 0;
      this.state = STATE.GUARDBREAK;
      this.stateFrames = 0;
      this.move = null;
      this.blocking = false;
      return moveData;
    }
    this.state = STATE.BLOCKSTUN;
    this.stunFrames = moveData.blockstun;
    this.stateFrames = 0;
    this.move = null;
    return moveData;
  }

  reset(x, facing) {
    this.x = x;
    this.y = FIGHT.groundY;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.health = FIGHT.maxHealth;
    this.state = STATE.IDLE;
    this.stateFrames = 0;
    this.move = null;
    this.moveFrame = 0;
    this.hasHit = false;
    this.onGround = true;
    this.blocking = false;
    this.crouching = false;
    this.hitFlash = 0;
    this.attackAnim = 0;
    this._rig = null;
    this._tip = null;
    this._prevTip = null;
    this.posture = FIGHT.maxPosture;
    this.ki = 0;
    this.invulnFrames = 0;
    this.dashDir = 0;
    this.tapDir = 0;
    this.tapAge = 999;
  }
}

// Character definitions: two silhouettes that read instantly at a glance.
// SUMI: tall, narrow, black ink — long reach, fast.
// AKA: short, wide, vermilion — short reach, heavy hits.
// Bodies are 1.6x the original size so they read at ~300 px.
export function makeSumi(x, facing) {
  return new Fighter({
    name: 'SUMI', color: '#1c1a17', ink: '#1c1a17',
    moves: SUMI_MOVES, walkSpeed: 7.4, width: 109, height: 317, crouchHeight: 202,
    weightFactor: 1.0, // ramping: terdorong penuh
    x, facing,
  });
}

export function makeAka(x, facing) {
  return new Fighter({
    name: 'AKA', color: '#c8361b', ink: '#c8361b',
    moves: AKA_MOVES, walkSpeed: 5.8, width: 141, height: 269, crouchHeight: 179,
    weightFactor: 0.7, // berzirah berat: knockback 30% lebih kecil
    x, facing,
  });
}
