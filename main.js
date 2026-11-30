// TINTA DUEL — main: game loop, state machine, feel (hit-stop, slow-mo,
// screen shake, punch-zoom), rounds, timer, rematch, screenshot staging.
// Own design. The loop runs fixed 60 Hz logic steps. Hit-stop freezes both
// fighters for a few frames on a clean hit; a KO slows time to a quarter
// and shakes the screen; a heavy hit zooms the camera a touch. All of it
// is visible in a still screenshot too: the ink splash, the flash and the
// speed lines are drawn on the frozen frame.

import { FIGHT } from './moves.js';
import { Fighter, makeSumi, makeAka, STATE } from './fighter.js';
import { resolveBodies, resolveHit } from './physics.js';
import { Particles } from './particles.js';
import { drawStage } from './stage.js';
import { drawFighter, drawHUD, drawBanner } from './render.js';
import { poseForFighter, swordTipWorld } from './samurai-render.js';
import { Input } from './input.js';
import { CPU } from './cpu.js';
import { AudioEngine } from './audio.js';
import { drawTitle, drawVS, drawPause, drawMatchEnd } from './ui.js';

const W = 1280;
const H = 720;
const SS = 2; // supersample factor: render at 2x, downscale once (smooth edges)

// Seeded RNG (deterministic staging + fuzz replay).
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || null;
const SEED = parseInt(params.get('seed') || '7', 10);

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    this.off = document.createElement('canvas');
    this.off.width = W * SS;
    this.off.height = H * SS;
    this.octx = this.off.getContext('2d');
    this.input = new Input();
    this.input.attach();
    this.audio = new AudioEngine();
    this.particles = new Particles();
    this.cpu = new CPU('normal');
    this.mode = '2p'; // '2p' | 'cpu'
    this.screen = 'title';
    this.titleSel = 0;
    this.diffName = 'normal';
    this.p1 = makeSumi(420, 1);
    this.p2 = makeAka(860, -1);
    this.round = 1;
    this.timer = FIGHT.roundTime;
    this.frame = 0;
    this.timeMs = 0;
    this.hitStop = 0;
    this.slowMo = 0; // frames of slow motion left
    this.shake = 0; // shake magnitude
    this.zoom = 1; // camera zoom (punch-zoom)
    this.zoomTarget = 1;
    this.banner = null; // { text, sub, color, big, until }
    this.vsT = 0;
    this.roundEndT = 0;
    this.roundWinner = null;
    this.matchWinner = null;
    this.paused = false;
    this.frozen = false; // test hook: when true the rAF loop stops stepping
    this.shotReady = false;
    this.rng = mulberry32(SEED);
    this.testHooks = {
      // Exposed for Playwright fuzz / determinism tests.
      state: () => this.screen,
      round: () => this.round,
      health: () => [this.p1.health, this.p2.health],
      roundsWon: () => [this.p1.roundsWon, this.p2.roundsWon],
      frame: () => this.frame,
      p1state: () => this.p1.state,
      p2state: () => this.p2.state,
    };
    window.__game = this;
    window.__shotReady = false;
  }

  resetMatch() {
    this.p1 = makeSumi(420, 1);
    this.p2 = makeAka(860, -1);
    this.round = 1;
    this.timer = FIGHT.roundTime;
    this.frame = 0;
    this.hitStop = 0;
    this.slowMo = 0;
    this.shake = 0;
    this.zoom = 1;
    this.zoomTarget = 1;
    this.banner = null;
    this.roundWinner = null;
    this.matchWinner = null;
    this.particles.clear();
  }

  startRound() {
    this.p1.reset(420, 1);
    this.p2.reset(860, -1);
    this.timer = FIGHT.roundTime;
    this.frame = 0;
    this.hitStop = 0;
    this.slowMo = 0;
    this.shake = 0;
    this.zoom = 1;
    this.zoomTarget = 1;
    this.particles.clear();
    this.banner = { text: `RONDE ${this.round}`, sub: '', color: '#1c1a17', big: 84, until: this.frame + 50 };
    this.screen = 'fight';
    this.audio.roundStart();
  }

  startMatch() {
    this.resetMatch();
    this.screen = 'vs';
    this.vsT = 0;
    this.audio.ensure();
    this.audio.startMusic();
  }

  // ---- per-frame logic ----

  step() {
    this.frame++;
    this.timeMs += 1000 / 60;
    // Banner expiry.
    if (this.banner && this.frame > this.banner.until) this.banner = null;
    // Hit-stop freezes the whole simulation (both fighters + particles).
    if (this.hitStop > 0) {
      this.hitStop--;
      this.particles.update();
      return;
    }
    const slow = this.slowMo > 0;
    if (slow) this.slowMo--;
    const dt = slow ? 0.25 : 1;

    if (this.screen === 'title') {
      this.stepTitle();
    } else if (this.screen === 'vs') {
      this.vsT += dt / 60;
      if (this.vsT > 1.4) this.startRound();
    } else if (this.screen === 'fight') {
      this.stepFight(dt);
    } else if (this.screen === 'roundEnd') {
      this.roundEndT += dt;
      this.particles.update();
      if (this.roundEndT > FIGHT.roundEndPause) {
        if (this.matchWinner) {
          this.screen = 'matchEnd';
        } else {
          this.round++;
          this.startRound();
        }
      }
    } else if (this.screen === 'matchEnd') {
      this.particles.update();
      this.stepMatchEnd();
    }
    // Camera zoom eases toward its target.
    this.zoom += (this.zoomTarget - this.zoom) * 0.12;
    if (Math.abs(this.zoomTarget - 1) < 0.001 && Math.abs(this.zoom - 1) < 0.01) this.zoom = 1;
    if (this.shake > 0) this.shake *= 0.86;
    if (this.shake < 0.3) this.shake = 0;
  }

  stepTitle() {
    // Menu navigation: Up/Down (or W/S) to choose, Enter to start,
    // D to cycle CPU difficulty.
    if (this.input.pressed.has('ArrowUp') || this.input.pressed.has('KeyW')) {
      this.titleSel = (this.titleSel + 1) % 2;
    }
    if (this.input.pressed.has('ArrowDown') || this.input.pressed.has('KeyS')) {
      this.titleSel = (this.titleSel + 1) % 2;
    }
    if (this.input.pressed.has('KeyD')) {
      const order = ['easy', 'normal', 'hard'];
      const i = order.indexOf(this.diffName);
      this.diffName = order[(i + 1) % order.length];
      this.cpu.setDifficulty(this.diffName);
    }
    if (this.input.pressed.has('Enter') || this.input.pressed.has('Space')) {
      this.mode = this.titleSel === 0 ? '2p' : 'cpu';
      this.startMatch();
    }
    // Click to start as well (mouse support).
    if (this.input.pressed.has('MouseClick')) {
      this.mode = this.titleSel === 0 ? '2p' : 'cpu';
      this.startMatch();
    }
  }

  stepMatchEnd() {
    if (this.input.pressed.has('KeyR')) {
      this.startMatch();
    }
    if (this.input.pressed.has('KeyT')) {
      this.screen = 'title';
      this.resetMatch();
    }
  }

  stepFight(dt) {
    // Pause / rematch / title shortcuts.
    if (this.input.pressed.has('KeyP')) {
      this.paused = !this.paused;
    }
    if (this.paused) return;
    if (this.input.pressed.has('KeyR')) {
      this.startMatch();
      return;
    }
    if (this.input.pressed.has('KeyT')) {
      this.screen = 'title';
      this.resetMatch();
      return;
    }
    // Timer.
    this.timer -= dt / 60;
    if (this.timer <= 0) {
      this.timer = 0;
      this.endRoundByTimeout();
      return;
    }
    // Inputs.
    const in1 = this.input.poll(1);
    let in2;
    if (this.mode === 'cpu') {
      in2 = this.cpu.decide(this.p2, this.p1, performance.now());
      in2.consume = () => {};
    } else {
      in2 = this.input.poll(2);
    }
    // Jump is edge-triggered: replace the held jump with the pressed edge.
    in1.jump = this.input.jumpPressed(1);
    in2.jump = this.mode === 'cpu' ? in2.jump : this.input.jumpPressed(2);
    // Attack presses: consume the buffered press once the move starts.
    this.tryAttack(this.p1, in1);
    this.tryAttack(this.p2, in2);
    // Update fighters.
    this.p1.update(in1, this.p2);
    this.p2.update(in2, this.p1);
    // Squash on landing (set in update via a flag we track here).
    this.applySquash(this.p1);
    this.applySquash(this.p2);
    // Pose rig + ujung pedang (untuk render dan hitbox yang jujur).
    this.p1._rig = poseForFighter(this.p1, this.frame);
    this.p2._rig = poseForFighter(this.p2, this.frame);
    this.p1._tip = swordTipWorld(this.p1, this.p1._rig.pose);
    this.p2._tip = swordTipWorld(this.p2, this.p2._rig.pose);
    // Bodies + arena.
    resolveBodies(this.p1, this.p2);
    // Hits (each direction).
    this.checkHit(this.p1, this.p2);
    this.checkHit(this.p2, this.p1);
    this.particles.update();
    // KO check.
    if (this.p1.state === STATE.KO || this.p2.state === STATE.KO) {
      this.endRoundByKO();
    }
  }

  applySquash(f) {
    // Stretch while rising, squash on landing, then ease back to normal.
    if (f.justLanded) {
      f.squash = 0.86;
      f.justLanded = false;
    } else if (!f.onGround && f.vy < -4) {
      f.squash = 1.08;
    } else if (!f.onGround) {
      f.squash = 1.03;
    } else {
      f.squash += (1 - f.squash) * 0.2;
    }
  }

  tryAttack(f, input) {
    if (f.state === STATE.JUMP) {
      if (input.light || input.strong || input.special) {
        if (f.startMove('air')) input.consume();
      }
      return;
    }
    if (!f.canAct()) return;
    let key = null;
    if (input.light) key = input.crouch ? 'low' : 'light';
    else if (input.strong) key = 'strong';
    else if (input.special) key = 'special';
    if (key && f.startMove(key)) {
      input.consume();
      this.audio.whiff();
    }
  }

  checkHit(att, def) {
    const res = resolveHit(att, def);
    if (!res) return;
    const data = res.move;
    const impactX = def.x - def.facing * 10;
    const impactY = def.y - def.height * 0.55;
    if (res.blocked) {
      // Block: grey splash + burst + click, short hit-stop.
      this.particles.splash(impactX, impactY, '#5a5648', 16, 0.7);
      this.particles.burst(impactX, impactY, '#5a5648', 0.8);
      this.particles.flash(impactX, impactY, 30);
      this.hitStop = 2;
      this.audio.block();
      return;
    }
    // Clean hit: ink burst in the attacker's colour, flash, speed lines.
    // Efek 2-3x LEBIH BESAR dari v2 — starburst harus dominan di cover.
    const heavy = data.damage >= 12;
    const count = heavy ? 44 : 28;
    this.particles.splash(impactX, impactY, att.ink, count, heavy ? 1.5 : 1);
    this.particles.burst(impactX, impactY, att.ink, heavy ? 1.8 : 1.2);
    this.particles.speedLines(att.x, impactY, att.facing, att.ink, heavy ? 10 : 8);
    // Tight flash at the impact point only (heavy 54, light 42) — it must
    // never wash out the fighter who was hit.
    this.particles.flash(impactX, impactY, heavy ? 54 : 42);
    this.hitStop = data.hitstop;
    this.shake = heavy ? 12 : 7;
    // Punch-zoom: a real zoom-in toward the fighters on a clean hit.
    if (heavy) this.zoomTarget = 1.15;
    else this.zoomTarget = 1.08;
    setTimeout(() => { this.zoomTarget = 1; }, 120);
    this.audio.hit(heavy);
  }

  endRoundByKO() {
    const winner = this.p1.state === STATE.KO ? this.p2 : this.p1;
    const loser = winner === this.p1 ? this.p2 : this.p1;
    winner.roundsWon++;
    winner.state = STATE.WIN;
    winner.stateFrames = 0;
    this.roundWinner = winner;
    // Slow-mo + big shake + ink explosion at the loser + punch-zoom.
    this.slowMo = 70;
    this.shake = 14;
    this.zoomTarget = 1.15;
    setTimeout(() => { this.zoomTarget = 1; }, 500);
    this.particles.splash(loser.x, loser.y - 60, loser.ink, 68, 2);
    this.particles.burst(loser.x, loser.y - 60, loser.ink, 2.2);
    this.particles.flash(loser.x, loser.y - 60, 72);
    this.audio.ko();
    this.banner = { text: 'K.O.!', sub: `${winner.name} memenangkan ronde ${this.round}`, color: '#c8361b', big: 120, until: this.frame + 90 };
    this.screen = 'roundEnd';
    this.roundEndT = 0;
    if (winner.roundsWon >= FIGHT.roundsToWin) {
      this.matchWinner = winner;
    }
  }

  endRoundByTimeout() {
    let winner = null;
    if (this.p1.health > this.p2.health) winner = this.p1;
    else if (this.p2.health > this.p1.health) winner = this.p2;
    if (!winner) {
      // Draw: replay the round, no pip.
      this.banner = { text: 'SERI!', sub: 'ronde diulang', color: '#1c1a17', big: 92, until: this.frame + 80 };
      this.screen = 'roundEnd';
      this.roundEndT = 0;
      this.roundWinner = null;
      this.matchWinner = null;
      return;
    }
    winner.roundsWon++;
    winner.state = STATE.WIN;
    winner.stateFrames = 0;
    this.roundWinner = winner;
    this.banner = { text: 'WAKTU HABIS', sub: `${winner.name} memenangkan ronde ${this.round}`, color: '#1c1a17', big: 84, until: this.frame + 80 };
    this.screen = 'roundEnd';
    this.roundEndT = 0;
    if (winner.roundsWon >= FIGHT.roundsToWin) {
      this.matchWinner = winner;
    }
  }

  // ---- rendering ----

  render() {
    const octx = this.octx;
    octx.save();
    octx.scale(SS, SS);
    // Camera: shake + punch-zoom around the fighters' midpoint.
    // (Shake uses Math.random — it is purely visual and never touches the
    // game state, so replays stay deterministic.)
    // The zoom and shake apply to the WORLD only (stage, fighters,
    // particles): the HUD and banners stay fixed, so a punch-zoom never
    // pushes the health bars off-screen.
    const shX = this.shake ? (Math.random() - 0.5) * this.shake : 0;
    const shY = this.shake ? (Math.random() - 0.5) * this.shake * 0.7 : 0;
    const camX = ((this.p1.x + this.p2.x) / 2 - W / 2) * 0.06;
    const midX = (this.p1.x + this.p2.x) / 2;
    if (this.screen === 'title') {
      drawTitle(octx, this.titleSel, this.diffName, this.frame);
    } else {
      octx.save();
      octx.translate(shX, shY);
      if (this.zoom !== 1) {
        octx.translate(midX, 400);
        octx.scale(this.zoom, this.zoom);
        octx.translate(-midX, -400);
      }
      drawStage(octx, W, H, 0, 0, camX);
      // Fighters (P1 first so P2 draws on top when overlapping).
      drawFighter(octx, this.p1, this.frame);
      drawFighter(octx, this.p2, this.frame);
      this.particles.draw(octx);
      octx.restore();
      // HUD, banners and overlays: fixed, never zoomed or shaken.
      drawHUD(octx, this);
      if (this.screen === 'vs') {
        drawVS(octx, Math.min(1, this.vsT / 1.2));
      }
      if (this.banner) {
        drawBanner(octx, this.banner.text, this.banner.sub, this.banner.color, this.banner.big);
      }
      if (this.screen === 'matchEnd' && this.matchWinner) {
        const w = this.matchWinner;
        drawMatchEnd(octx, w.name, w.color, this.p1.roundsWon, this.p2.roundsWon);
      }
      if (this.paused) drawPause(octx);
    }
    octx.restore();
    // Downscale the supersampled frame onto the display canvas.
    this.ctx.clearRect(0, 0, W, H);
    this.ctx.drawImage(this.off, 0, 0, W, H);
  }

  // ---- screenshot staging (?shot=...) ----
  // Stages a deterministic scene, then sets window.__shotReady.
  stageShot() {
    if (!SHOT) return;
    const rng = mulberry32(SEED);
    if (SHOT === 'title') {
      this.screen = 'title';
      this.titleSel = 0;
    } else if (SHOT === 'cover') {
      // Mid-fight: AKA's strong slash connects on SUMI — big ink burst,
      // both health bars showing damage, round 2. P1 is in hitstun
      // (recoil), P2 in the strong's active frame, splash frozen mid-burst.
      this.mode = '2p';
      this.screen = 'fight';
      this.round = 2;
      this.p1.roundsWon = 1;
      this.p2.roundsWon = 0;
      this.p1.health = 58;
      this.p2.health = 74;
      this.timer = 41;
      // AKA strong tip reaches ~191 px forward at chest height; SUMI's
      // front edge is 54 px from his centre, so at 245 px apart the
      // blade tip lands on SUMI's chest (540+54 = 594, 785-191 = 594).
      this.p1.x = 540; this.p1.facing = 1;
      this.p2.x = 785; this.p2.facing = -1;
      this.p1.state = STATE.HIT;
      this.p1.stunFrames = 24;
      this.p1.stateFrames = 4;
      this.p1.hitFlash = 4;
      this.p2.state = STATE.ATTACK;
      this.p2.move = 'strong';
      this.p2.moveFrame = 13;
      this.p2.attackAnim = 0.6;
      // Pose rig + ujung pedang, jadi burst duduk di titik benturan yang
      // jujur (bukan koordinat yang ditebak).
      this.p1._rig = poseForFighter(this.p1, this.frame);
      this.p2._rig = poseForFighter(this.p2, this.frame);
      this.p2._tip = swordTipWorld(this.p2, this.p2._rig.pose);
      const ix = this.p2._tip ? this.p2._tip.x : 594;
      const iy = this.p2._tip ? this.p2._tip.y : 455;
      // Punch-zoom for the cover shot: the camera pushes in on the hit.
      this.zoom = 1.1;
      this.zoomTarget = 1.1;
      // A frozen ink burst at the impact point (2x v2, so it reads at 300 px).
      this.particles.burst(ix, iy, this.p2.ink, 2.0);
      this.particles.splash(ix, iy, this.p2.ink, 48, 1.6);
      this.particles.splash(ix, iy, '#1c1a17', 20, 1.0);
      this.particles.speedLines(ix + 70, iy, -1, this.p2.ink, 12);
      this.particles.flash(ix, iy, 54);
      // Freeze the particles (do not update them) so the burst stays.
      this.particles.list.forEach((p) => { p.life = 0.9; });
    } else if (SHOT === 'ko') {
      // KO moment: SUMI down, AKA in victory pose, big K.O. banner.
      this.mode = '2p';
      this.screen = 'roundEnd';
      this.round = 2;
      this.p1.roundsWon = 0;
      this.p2.roundsWon = 1;
      this.p1.health = 0;
      this.p2.health = 46;
      this.timer = 33;
      this.p1.state = STATE.KO;
      this.p1.x = 480;
      this.p2.state = STATE.WIN;
      // Winner far right so the centred "memenangkan ronde" subtitle is
      // never hidden behind the winner's head (was x=780, overlapped).
      this.p2.x = 1020;
      this.particles.splash(480, 540, this.p1.ink, 60, 2.0);
      this.particles.list.forEach((p) => { p.life = 0.85; });
      this.banner = { text: 'K.O.!', sub: 'AKA memenangkan ronde 2', color: '#c8361b', big: 120, until: 1e9 };
    } else if (SHOT === 'block') {
      // Block moment: SUMI's sword guard stops AKA's strong slash — a
      // grey guard burst at the point of contact, readable at 300 px.
      // AKA's strong tip reaches ~191 px; SUMI's guard sits ~90 px in
      // front of his centre, so at 281 px apart the blade meets the guard
      // (500+90 = 590, 781-191 = 590).
      this.mode = '2p';
      this.screen = 'fight';
      this.round = 1;
      this.p1.health = 88;
      this.p2.health = 92;
      this.timer = 52;
      this.p1.x = 500; this.p1.facing = 1;
      this.p2.x = 781; this.p2.facing = -1;
      this.p1.state = STATE.BLOCK;
      this.p1.blocking = true;
      this.p1.crouching = false;
      this.p2.state = STATE.ATTACK;
      this.p2.move = 'strong';
      this.p2.moveFrame = 13;
      this.p2.attackAnim = 0.6;
      // Pose rig + ujung pedang, jadi burst duduk di titik benturan yang
      // jujur (ujung pedang AKA di tameng SUMI).
      this.p1._rig = poseForFighter(this.p1, this.frame);
      this.p2._rig = poseForFighter(this.p2, this.frame);
      this.p2._tip = swordTipWorld(this.p2, this.p2._rig.pose);
      const ix = this.p2._tip ? this.p2._tip.x : 590;
      const iy = this.p2._tip ? this.p2._tip.y : 455;
      this.particles.burst(ix, iy, '#5a5648', 1.1);
      this.particles.splash(ix, iy, '#5a5648', 28, 1.1);
      this.particles.flash(ix, iy, 30);
      this.particles.list.forEach((p) => { p.life = 0.9; });
    }
    this.render();
    window.__shotReady = true;
  }

  loop = () => {
    if (SHOT) {
      // Staged screenshot: render once and stop.
      if (!this.shotReady) {
        this.stageShot();
        this.shotReady = true;
      }
      return;
    }
    if (!this.frozen) {
      this.step();
      this.render();
      this.input.endFrame();
    }
    requestAnimationFrame(this.loop);
  };

  start() {
    // Mouse click support for the title screen.
    this.canvas.addEventListener('mousedown', () => {
      this.input.pressed.add('MouseClick');
    });
    if (SHOT) {
      requestAnimationFrame(this.loop);
    } else {
      requestAnimationFrame(this.loop);
    }
  }
}

const game = new Game();
game.start();
