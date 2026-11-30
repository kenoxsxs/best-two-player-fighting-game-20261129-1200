// TINTA DUEL — main: game loop, state machine, feel (hit-stop, slow-mo,
// screen shake, punch-zoom), rounds, timer, rematch, screenshot staging.
// Own design. The loop runs fixed 60 Hz logic steps. Hit-stop freezes both
// fighters for a few frames on a clean hit; a KO slows time to a quarter
// and shakes the screen; a heavy hit zooms the camera a touch. All of it
// is visible in a still screenshot too: the ink splash, the flash and the
// speed lines are drawn on the frozen frame.

import { FIGHT } from './moves.js';
import { Fighter, makeSumi, makeAka, STATE } from './fighter.js';
import { resolveBodies, resolveHit, boxesOverlap } from './physics.js';
import { Particles } from './particles.js';
import { drawStage } from './stage.js';
import { drawFighter, drawHUD, drawBanner, drawKOStamp } from './render.js';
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

// Titik terdekat antara dua segmen bilah (tangan->ujung) — titik adu
// pedang yang jujur. Dipakai parry/clash supaya percikan duduk tepat di
// tempat dua bilah bersilang membentuk X, bukan di dada atau di tebakan.
function bladeCrossPoint(f1, f2) {
  const t1 = f1._tip, t2 = f2._tip;
  if (!t1 || !t2) return null;
  const p1 = { x: t1.handX, y: t1.handY }, q1 = { x: t1.x, y: t1.y };
  const p2 = { x: t2.handX, y: t2.handY }, q2 = { x: t2.x, y: t2.y };
  const d1 = { x: q1.x - p1.x, y: q1.y - p1.y };
  const d2 = { x: q2.x - p2.x, y: q2.y - p2.y };
  const r = { x: p1.x - p2.x, y: p1.y - p2.y };
  const a = d1.x * d1.x + d1.y * d1.y;
  const e = d2.x * d2.x + d2.y * d2.y;
  const f = d2.x * r.x + d2.y * r.y;
  const c = d1.x * r.x + d1.y * r.y;
  const b = d1.x * d2.x + d1.y * d2.y;
  const den = a * e - b * b;
  let s = den > 1e-9 ? (b * f - c * e) / den : 0;
  s = Math.max(0, Math.min(1, s));
  let t = e > 1e-9 ? (b * s + f) / e : 0;
  t = Math.max(0, Math.min(1, t));
  const c1 = { x: p1.x + d1.x * s, y: p1.y + d1.y * s };
  const c2 = { x: p2.x + d2.x * t, y: p2.y + d2.y * t };
  return { x: (c1.x + c2.x) / 2, y: (c1.y + c2.y) / 2 };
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
    this.zoomCX = null; // pusat zoom (null = tengah petarung, y=400)
    this.zoomCY = null;
    this.banner = null; // { text, sub, color, big, until }
    this.vsT = 0;
    this.roundEndT = 0;
    this.roundWinner = null;
    this.matchWinner = null;
    this.lastRoundEnd = 'ko'; // 'ko' | 'timeout' — kanji stempel layar hasil
    this.paused = false;
    this.frozen = false; // test hook: when true the rAF loop stops stepping
    this.shotReady = false;
    this.rng = mulberry32(SEED);
    this.arena = 'senja'; // senja | bambu | salju — acak per ronde
    // Statistik pertandingan (untuk layar hasil): damage, parry, kombo.
    this.matchStats = {
      p1: { damage: 0, parries: 0, longestCombo: 0, clashes: 0 },
      p2: { damage: 0, parries: 0, longestCombo: 0, clashes: 0 },
    };
    this.combo = { p1: 0, p2: 0 }; // kombo berjalan per petarung
    this.comboTimer = { p1: 0, p2: 0 }; // frame tersisa sebelum kombo putus
    this.testHooks = {
      // Exposed for Playwright fuzz / determinism tests.
      state: () => this.screen,
      round: () => this.round,
      health: () => [this.p1.health, this.p2.health],
      roundsWon: () => [this.p1.roundsWon, this.p2.roundsWon],
      frame: () => this.frame,
      p1state: () => this.p1.state,
      p2state: () => this.p2.state,
      posture: () => [this.p1.posture, this.p2.posture],
      ki: () => [this.p1.ki, this.p2.ki],
      arena: () => this.arena,
      combo: () => [this.combo.p1, this.combo.p2],
      stats: () => JSON.parse(JSON.stringify(this.matchStats)),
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
    this.arena = 'senja';
    this.matchStats = {
      p1: { damage: 0, parries: 0, longestCombo: 0, clashes: 0 },
      p2: { damage: 0, parries: 0, longestCombo: 0, clashes: 0 },
    };
    this.combo = { p1: 0, p2: 0 };
    this.comboTimer = { p1: 0, p2: 0 };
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
    // Arena acak per ronde (seeded RNG — deterministik antar run).
    const arenas = ['senja', 'bambu', 'salju'];
    this.arena = arenas[Math.floor(this.rng() * arenas.length)];
    this.combo = { p1: 0, p2: 0 };
    this.comboTimer = { p1: 0, p2: 0 };
    this.banner = { text: `RONDE ${this.round}`, sub: '', color: '#1c1a17', big: 84, until: this.frame + 50 };
    this.screen = 'fight';
    this.audio.roundStart();
  }

  startMatch() {
    this.resetMatch();
    // Seed CPU dari RNG pertandingan (deterministik per pertandingan).
    this.cpu.setSeed(Math.floor(this.rng() * 0x7fffffff));
    this.screen = 'vs';
    this.vsT = 0;
    this.audio.ensure();
    this.audio.startMusic();
  }

  // ---- per-frame logic ----

  step() {
    this.frame++;
    this.timeMs += 1000 / 60;
    // Mute (M) dan volume (−/+) berlaku di semua layar.
    if (this.input.pressed.has('KeyM')) this.audio.toggleMute();
    if (this.input.pressed.has('Minus')) this.audio.adjustVolume(-0.1);
    if (this.input.pressed.has('Equal')) this.audio.adjustVolume(0.1);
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
      // CPU decides on simulation frames (not wall-clock time) with a
      // seeded RNG, so a match is reproducible from its seed.
      in2 = this.cpu.decide(this.p2, this.p1, this.frame);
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
    // Simpan ujung frame sebelumnya dulu: hitbox adalah swept arc
    // (gabungan segmen bilah dua frame), bukan kotak statis.
    this.p1._prevTip = this.p1._tip;
    this.p2._prevTip = this.p2._tip;
    this.p1._rig = poseForFighter(this.p1, this.frame);
    this.p2._rig = poseForFighter(this.p2, this.frame);
    this.p1._tip = swordTipWorld(this.p1, this.p1._rig.pose);
    this.p2._tip = swordTipWorld(this.p2, this.p2._rig.pose);
    // Bodies + arena.
    resolveBodies(this.p1, this.p2);
    // Kombo putus kalau jendela habis tanpa hit baru.
    for (const key of ['p1', 'p2']) {
      if (this.comboTimer[key] > 0) {
        this.comboTimer[key]--;
        if (this.comboTimer[key] === 0) this.combo[key] = 0;
      }
    }
    // Clash dulu: dua bilah aktif yang bertemu beradu sebelum kena badan.
    this.checkClash();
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
      this.particles.dust(f.x, FIGHT.groundY, 4); // debu pendaratan
    } else if (!f.onGround && f.vy < -4) {
      f.squash = 1.08;
    } else if (!f.onGround) {
      f.squash = 1.03;
    } else {
      f.squash += (1 - f.squash) * 0.2;
    }
    // Debu langkah sesekali saat berjalan di lantai.
    if (f.state === STATE.WALK && f.onGround && this.frame % 14 === 0) {
      this.particles.dust(f.x - f.facing * 20, FIGHT.groundY, 1);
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

  // Clash: dua serangan aktif yang bilahnya bertemu di tengah.
  // Pedang beradu — percikan logam, saling terdorong, kedua serangan
  // berakhir tanpa kena badan.
  checkClash() {
    const hb1 = this.p1.hitbox();
    const hb2 = this.p2.hitbox();
    if (!hb1 || !hb2) return;
    // Bilah yang bersilangan di ruang yang sama harus beradu meski
    // kotaknya hanya bersentuhan di tepi: longgarkan 12 px saat cek.
    // (Cek hit badan tetap memakai kotak asli, tanpa pelonggaran.)
    const INFL = 12;
    const a = { x: hb1.x - INFL, y: hb1.y - INFL, w: hb1.w + INFL * 2, h: hb1.h + INFL * 2 };
    const b = { x: hb2.x - INFL, y: hb2.y - INFL, w: hb2.w + INFL * 2, h: hb2.h + INFL * 2 };
    if (!boxesOverlap(a, b)) return;
    const ix = (Math.max(a.x, b.x) + Math.min(a.x + a.w, b.x + b.w)) / 2;
    const iy = (Math.max(a.y, b.y) + Math.min(a.y + a.h, b.y + b.h)) / 2;
    this.particles.metalSparks(ix, iy, 16);
    this.particles.flash(ix, iy, 40);
    this.hitStop = 4;
    this.shake = 6;
    // Saling terdorong + kedua serangan masuk recovery (tidak kena badan).
    this.p1.x -= this.p1.facing * 30;
    this.p2.x -= this.p2.facing * 30;
    this.p1.hasHit = true;
    this.p2.hasHit = true;
    this.matchStats.p1.clashes++;
    this.matchStats.p2.clashes++;
    for (const f of [this.p1, this.p2]) {
      const data = f.moves[f.move];
      f.moveFrame = data.startup + data.active; // sisa recovery saja
    }
    this.audio.clash();
  }

  checkHit(att, def) {
    const res = resolveHit(att, def);
    if (!res) return;
    const data = res.move;
    const impactX = def.x - def.facing * 10;
    const impactY = def.y - def.height * 0.55;
    const attKey = att === this.p1 ? 'p1' : 'p2';
    const defKey = def === this.p1 ? 'p1' : 'p2';
    if (res.parried) {
      // Parry tepat waktu: pedang beradu, percikan logam + cincin kejut,
      // penyerang terdorong + posture terkuras + terbuka untuk hukuman.
      // Percikan duduk di titik adu bilah (bukan di dada): dua bilah
      // bersilang membentuk X tepat di titik percikan.
      const cp = bladeCrossPoint(att, def);
      const px = cp ? cp.x : impactX;
      const py = cp ? cp.y : impactY;
      this.particles.metalSparks(px, py, 18);
      this.particles.flash(px, py, 42);
      this.hitStop = 6;
      this.shake = 8;
      att.x -= att.facing * 48;
      att.posture = Math.max(0, att.posture - FIGHT.parryPostureDmg);
      def.ki = Math.min(FIGHT.maxKi, def.ki + 6);
      this.matchStats[defKey].parries++;
      att.state = STATE.HIT;
      att.stunFrames = 12;
      att.stateFrames = 0;
      att.move = null;
      this.audio.parry();
      return;
    }
    if (res.blocked) {
      // Block: grey splash + burst + click, short hit-stop. Ki naik
      // sedikit untuk keduanya; kombo penyerang putus.
      this.particles.splash(impactX, impactY, '#5a5648', 16, 0.7);
      this.particles.burst(impactX, impactY, '#5a5648', 0.8);
      this.particles.flash(impactX, impactY, 30);
      this.hitStop = 2;
      att.ki = Math.min(FIGHT.maxKi, att.ki + FIGHT.kiOnBlock);
      def.ki = Math.min(FIGHT.maxKi, def.ki + FIGHT.kiOnBlock);
      this.combo[attKey] = 0;
      this.comboTimer[attKey] = 0;
      this.audio.block();
      return;
    }
    // Clean hit: ink burst in the attacker's colour, flash, speed lines.
    // Starburst KECIL (inti blot 0.8–1.1) supaya badan lawan tidak
    // tertutup — inti besar menutupi pose kena yang justru harus terbaca.
    // Ditambah garis tebas tinta tipis melintang di badan lawan (tanpa gore).
    const heavy = data.damage >= 12;
    const count = heavy ? 44 : 28;
    this.particles.splash(impactX, impactY, att.ink, count, heavy ? 1.5 : 1);
    this.particles.burst(impactX, impactY, att.ink, heavy ? 1.1 : 0.8);
    this.particles.slashLine(impactX, impactY, -25, att.ink, heavy ? 150 : 110);
    this.particles.speedLines(att.x, impactY, att.facing, att.ink, heavy ? 10 : 8);
    // Tight flash at the impact point only (heavy 36, light 30) — it must
    // never wash out the fighter who was hit.
    this.particles.flash(impactX, impactY, heavy ? 36 : 30);
    this.hitStop = data.hitstop;
    this.shake = heavy ? 12 : 7;
    // Ki: penyerang +8, yang kena +5. Kombo penyerang naik, kombo
    // lawan putus; kombo terpanjang tercatat di statistik.
    att.ki = Math.min(FIGHT.maxKi, att.ki + FIGHT.kiOnHitDealt);
    def.ki = Math.min(FIGHT.maxKi, def.ki + FIGHT.kiOnHitTaken);
    this.combo[attKey]++;
    this.comboTimer[attKey] = FIGHT.comboWindow;
    this.combo[defKey] = 0;
    this.comboTimer[defKey] = 0;
    const st = this.matchStats[attKey];
    st.damage += data.damage;
    if (this.combo[attKey] > st.longestCombo) st.longestCombo = this.combo[attKey];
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
    this.particles.burst(loser.x, loser.y - 60, loser.ink, 1.5);
    this.particles.flash(loser.x, loser.y - 60, 48);
    this.audio.ko();
    this.banner = { text: 'K.O.!', sub: `${winner.name} memenangkan ronde ${this.round}`, color: '#c8361b', big: 120, until: this.frame + 90 };
    this.screen = 'roundEnd';
    this.roundEndT = 0;
    this.lastRoundEnd = 'ko';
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
    this.lastRoundEnd = 'timeout';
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
        const zCX = this.zoomCX != null ? this.zoomCX : midX;
        const zCY = this.zoomCY != null ? this.zoomCY : 400;
        octx.translate(zCX, zCY);
        octx.scale(this.zoom, this.zoom);
        octx.translate(-zCX, -zCY);
      }
      drawStage(octx, W, H, 0, 0, camX, this.arena, this.frame);
      // Partikel DULU, petarung SETELAHNYA: burst/splash/cincin duduk DI
      // BELAKANG bilah — X bilah (parry/clash) dan pedang di tangan harus
      // selalu terbaca di lapisan depan, tidak tertutup batang percikan.
      // Flash juga di belakang: kilau mengelilingi titik kena, bukan
      // mencuci petarung jadi buram.
      this.particles.draw(octx);
      // Fighters (P1 first so P2 draws on top when overlapping).
      drawFighter(octx, this.p1, this.frame);
      drawFighter(octx, this.p2, this.frame);
      octx.restore();
      // HUD, banners and overlays: fixed, never zoomed or shaken.
      drawHUD(octx, this);
      if (this.screen === 'vs') {
        drawVS(octx, Math.min(1, this.vsT / 1.2));
      }
      if (this.banner && !globalThis.__stripMode) {
        drawBanner(octx, this.banner.text, this.banner.sub, this.banner.color, this.banner.big);
      }
      // Cap kanji merah di layar K.O. (斬) / waktu habis (一本).
      if (this.screen === 'roundEnd' && this.banner &&
        (this.banner.text === 'K.O.!' || this.banner.text === 'WAKTU HABIS')) {
        drawKOStamp(octx, this.banner.text === 'K.O.!' ? '斬' : '一本');
      }
      if (this.screen === 'matchEnd' && this.matchWinner) {
        const w = this.matchWinner;
        drawMatchEnd(octx, w.name, w.color, this.p1.roundsWon, this.p2.roundsWon, this.matchStats, this.lastRoundEnd === 'ko' ? '斬' : '一本');
      }
      if (this.paused) drawPause(octx, this.audio.muted);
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
      // Tebasan melompat: kedua petarung melompat saling berhadapan,
      // pedang bersilang di depan matahari — jejak bulan sabit melintasi
      // matahari. Beda total dari cover v4 (tebasan di tanah). Burst
      // HITAM (tinta SUMI) supaya terbaca di atas matahari vermilion.
      this.mode = '2p';
      this.screen = 'fight';
      this.round = 2;
      this.p1.roundsWon = 1;
      this.p2.roundsWon = 0;
      this.p1.health = 58;
      this.p2.health = 74;
      this.timer = 41;
      this.arena = 'senja';
      // Lompat RENDAH (-50): kepala JAUH di bawah HUD, kaki dekat ke
      // tanah, titik silang bilah jatuh jauh di bawah matahari. Pasangan
      // digeser ke kiri (360/640, titik tengah 500) supaya kepala AKA +
      // maedate tidak menimpa matahari di (640,185) — maedate harus
      // bersih dari halo matahari. Zoom 1.25 berpusat di titik tengah
      // petarung (500,430): petarung mengisi bingkai, pita tanah bawah
      // terpotong — tidak lagi ±25% kosong.
      this.p1.x = 360; this.p1.facing = 1;
      this.p2.x = 640; this.p2.facing = -1;
      this.p1.y = FIGHT.groundY - 50;
      this.p2.y = FIGHT.groundY - 50;
      this.p1.state = STATE.ATTACK;
      this.p1.move = 'air';
      this.p1.moveFrame = 6; // SUMI air: startup 5, aktif 5-8 — tengah jendela aktif: bilah horizontal, sabit melintasi matahari (komposisi cover). Lengan belakang aman karena jumpPeak.aB kini [-30,-10] (bukan [-70,-50] yang menggantung di helm AKA)
      this.p2.state = STATE.ATTACK;
      this.p2.move = 'air';
      this.p2.moveFrame = 7; // AKA air: startup 6, aktif 6-9 — tengah jendela aktif
      this.p1._rig = poseForFighter(this.p1, this.frame);
      this.p2._rig = poseForFighter(this.p2, this.frame);
      this.p1._tip = swordTipWorld(this.p1, this.p1._rig.pose);
      this.p2._tip = swordTipWorld(this.p2, this.p2._rig.pose);
      // Titik silang dua bilah (di depan matahari) — burst di sana.
      const cp = bladeCrossPoint(this.p1, this.p2);
      const ix = cp ? cp.x : 640;
      const iy = cp ? cp.y : 200;
      // Zoom 1.25 ke titik tengah petarung: bingkai terisi, tanah bawah
      // terpotong, kepala AKA jauh dari matahari.
      this.zoom = 1.25;
      this.zoomTarget = 1.25;
      this.zoomCX = 500;
      this.zoomCY = 430;
      // Matahari digeser ke kanan-bawah (dunia 780,310): setelah zoom 1.25
      // berpusat (500,430), disk (r 55 layar) + halo (r 80) jatuh di
      // x ~770..930 / y ~187..360 — bersih dari ring timer (610..670,
      // 31..91), label RONDE 2 (~600..680, ~105..120), dan kepala AKA
      // (maedate sampai x ~690). Posisi default (640,185) menimpa ketiganya
      // setelah zoom (klaim "bersih" ronde 1 salah).
      globalThis.__sunPos = { x: 780, y: 310 };
      // Burst KECIL (0.6) + garis tebas tinta di titik silang — duri
      // burst tidak lagi mencapai matahari.
      this.particles.burst(ix, iy, this.p1.ink, 0.6);
      this.particles.splash(ix, iy, this.p1.ink, 24, 1.4);
      this.particles.splash(ix, iy, '#c8361b', 12, 1.0);
      this.particles.slashLine(ix, iy, -25, this.p1.ink, 150);
      this.particles.speedLines(ix + 70, iy, -1, this.p1.ink, 10);
      this.particles.flash(ix, iy, 36);
      // Glow putih-emas SEDANG di belakang bilah (digambar sebelum
      // petarung, jadi bilah tetap di lapisan depan): benturan terbaca
      // di 300 px tanpa mencuci petarung.
      this.particles.glow(ix, iy, 95);
      // Hook uji smear: titik benturan yang jujur (persilangan bilah).
      window.__shotImpact = { x: ix, y: iy };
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
      // Hook uji smear: titik K.O. (badan yang rebah).
      window.__shotImpact = { x: 480, y: 540 };
      this.banner = { text: 'K.O.!', sub: 'AKA memenangkan ronde 2', color: '#c8361b', big: 120, until: 1e9 };
    } else if (SHOT === 'block') {
      // Block moment: SUMI's sword guard stops AKA's strong slash — a
      // grey guard burst at the point of contact, readable at 300 px.
      // AKA's strong tip reaches ~191 px; SUMI's guard sits ~90 px in
      // front of his centre, so at 281 px apart the blade meets the guard
      // (420+90 = 510, 701-191 = 510). The pair stands LEFT of centre so
      // SUMI's raised sword tip never lines up with the sun at (640,185).
      this.mode = '2p';
      this.screen = 'fight';
      this.round = 1;
      this.p1.health = 88;
      this.p2.health = 92;
      this.timer = 52;
      this.p1.x = 420; this.p1.facing = 1;
      this.p2.x = 701; this.p2.facing = -1;
      this.p1.state = STATE.BLOCK;
      this.p1.blocking = true;
      this.p1.crouching = false;
      this.p2.state = STATE.ATTACK;
      this.p2.move = 'strong';
      this.p2.moveFrame = 15; // frame aktif terakhir: sapuan hampir penuh,
      // ujung pedang AKA bertemu tameng SUMI (burst duduk di titik itu)
      this.p2.attackAnim = 0.6;
      // Pose rig + ujung pedang, jadi burst duduk di titik benturan yang
      // jujur (ujung pedang AKA di tameng SUMI).
      this.p1._rig = poseForFighter(this.p1, this.frame);
      this.p2._rig = poseForFighter(this.p2, this.frame);
      this.p2._tip = swordTipWorld(this.p2, this.p2._rig.pose);
      const ix = this.p2._tip ? this.p2._tip.x : 510;
      const iy = this.p2._tip ? this.p2._tip.y : 455;
      this.particles.burst(ix, iy, '#5a5648', 1.1);
      this.particles.splash(ix, iy, '#5a5648', 28, 1.1);
      this.particles.flash(ix, iy, 30);
      // Hook uji smear: ujung pedang AKA di tameng SUMI.
      window.__shotImpact = { x: ix, y: iy };
      this.particles.list.forEach((p) => { p.life = 0.9; });
    } else if (SHOT === 'parry') {
      // Parry di hujan bambu: AKA menyerang jongkok (Sune-giri), SUMI
      // menangkis jongkok tepat waktu — dua bilah bersilang membentuk X
      // tepat di titik percikan logam tajam + cincin kejut. Arena bambu
      // supaya variasi arena terlihat di set screenshot. TANPA burst
      // bulatan emas (itu yang membuat percikan tampak acak).
      this.mode = '2p';
      this.screen = 'fight';
      this.round = 1;
      this.arena = 'bambu';
      this.p1.roundsWon = 0;
      this.p2.roundsWon = 0;
      this.p1.health = 88;
      this.p2.health = 92;
      this.p1.posture = 100;
      this.p2.posture = 75; // terkuras 25 oleh parry
      this.p1.ki = 56;
      this.p2.ki = 20;
      this.timer = 52;
      this.p1.x = 610; this.p1.facing = -1; // SUMI di kanan, menghadap kiri
      this.p2.x = 470; this.p2.facing = 1; // AKA di kiri menyerang
      this.p1.state = STATE.BLOCK;
      this.p1.blocking = true;
      this.p1.crouching = true;
      this.p1.stateFrames = 2;
      this.p2.state = STATE.HIT; // AKA terpental setelah parry
      this.p2.stunFrames = 12;
      this.p2.stateFrames = 3;
      // AKA terlempar 80 px ke udara oleh tangkisan — bilah keduanya
      // bersilang membentuk X (tanpa ini ada celah 56 px vertikal dan
      // bilah hanya bertemu ujung-ke-tangan, bukan bersilang).
      this.p2.y = FIGHT.groundY - 80;
      this.p1._rig = poseForFighter(this.p1, this.frame);
      this.p2._rig = poseForFighter(this.p2, this.frame);
      this.p1._tip = swordTipWorld(this.p1, this.p1._rig.pose);
      this.p2._tip = swordTipWorld(this.p2, this.p2._rig.pose);
      // Titik adu: persilangan dua bilah (bukan tebakan) — percikan
      // logam tajam + cincin kejut di sana, tepat di titik silang X.
      const cp = bladeCrossPoint(this.p1, this.p2);
      const ix = cp ? cp.x : 540;
      const iy = cp ? cp.y : 470;
      // PUNCH-ZOOM ke titik silang (1.6x, BERPUSAT di titik silang):
      // X, percikan dan cincin jadi jauh lebih besar di layar dan
      // terbaca di 300 px. Pusat-Y DI TENGAH antara titik silang dan
      // lantai — kalau pusat di titik silang (y~330), lantai (600) jatuh
      // di luar frame (layar 762) dan bayangan tidak terlihat sama sekali.
      this.zoom = 1.6;
      this.zoomTarget = 1.6;
      this.zoomCX = ix;
      this.zoomCY = (iy + FIGHT.groundY) / 2;
      // Vignette TERANG putih-krem (bukan awan abu gelap): latar di
      // sekitar titik silang sedikit lebih terang supaya percikan +
      // badan AKA terbaca, tanpa noda. Lalu percikan TIPIS bertepi
      // tinta + cincin TIPIS — burst menonjol, bukan tenggelam.
      // 48 percikan skala 1.8 (bukan 1.6): garis sedikit lebih besar
      // dengan inti terang, tepi gelap tetap 2.2 px supaya tidak jadi
      // batang tebal yang menutupi X bilah.
      // Bilah kini digambar DI DEPAN burst (urutan render: partikel dulu,
      // petarung setelahnya), jadi pedang SUMI di tangannya terbaca.
      // Flash KECIL (60, bukan 120): flash besar mencuci petarung jadi buram/putih.
      this.particles.vignette(ix, iy, 170);
      this.particles.metalSparks(ix, iy, 48, 1.8);
      this.particles.flash(ix, iy, 60);
      this.particles.speedLines(ix - 60, iy, 1, '#c8361b', 12);
      this.particles.speedLines(ix + 60, iy, -1, '#1c1a17', 10);
      this.particles.slashLine(ix, iy, 30, '#c8361b', 130);
      this.particles.slashLine(ix, iy, -20, '#1c1a17', 110);
      // Hook uji smear: titik adu bilah (persilangan X).
      window.__shotImpact = { x: ix, y: iy };
      this.particles.list.forEach((p) => {
        if (p.kind === 'ring') p.life = 0.4;
        else if (p.kind === 'spark') p.life = 0.8;
        else p.life = 0.9;
      });
    } else if (SHOT === 'arena') {
      // K.O. di dataran salju: SUMI rebah, AKA dalam pose menang, stempel
      // 斬 besar di kanan atas, gerbang torii di kejauhan — arena ketiga
      // terlihat di set screenshot (senja/bambu/salju). Health 0 vs 46,
      // ronde 2.
      this.mode = '2p';
      this.screen = 'roundEnd';
      this.round = 2;
      this.arena = 'salju';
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
      // Hook uji smear: titik K.O. (badan yang rebah).
      window.__shotImpact = { x: 480, y: 540 };
      this.banner = { text: 'K.O.!', sub: 'AKA memenangkan ronde 2', color: '#c8361b', big: 120, until: 1e9 };
    } else if (SHOT === 'results') {
      // Layar hasil: AKA memenangkan pertandingan 2-0 (ronde terakhir
      // K.O. -> stempel 斬), tabel statistik lengkap (damage, tangkisan,
      // kombo terpanjang). Ini screenshot ke-4 untuk submission.
      this.mode = '2p';
      this.screen = 'matchEnd';
      this.p1.roundsWon = 0;
      this.p2.roundsWon = 2;
      this.matchWinner = this.p2;
      this.lastRoundEnd = 'ko';
      this.matchStats = {
        p1: { damage: 41, parries: 1, longestCombo: 3 },
        p2: { damage: 68, parries: 3, longestCombo: 5 },
      };
      this.p1.health = 0;
      this.p2.health = 34;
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
