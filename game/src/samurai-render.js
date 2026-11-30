// TINTA DUEL — samurai-render: memetakan state fighter ke pose rig.
// Ditulis sendiri dari nol. Semua animasi digerakkan tick simulasi
// (frame counter), bukan jam nyata — deterministik, replay-identik.
// Rig (Rig/Samurai) dimuat sebagai script klasik di index.html sebelum
// modul ini, jadi tersedia di globalThis.
//
// Prinsip animasi: antisipasi -> strike -> follow-through -> kembali.
// Setiap serangan punya keyframe windup (ancang-ancang) dan strike
// (tebasan kena); slash bulan sabit hanya muncul selama frame aktif.

import { STATE } from './fighter.js';

const R = globalThis.Rig;
const S = globalThis.Samurai;

// Keyframe serangan: windup = ancang-ancang, strike = tebasan yang kena.
// 'slash' menunjuk pose yang membawa jejak bulan sabit.
const ATTACK_KEYS = {
  light: { wind: 'idle', strike: 'light', slash: 'light' },
  strong: { wind: 'heavy', strike: 'heavyStrike', slash: 'heavyStrike' },
  special: { wind: 'special', strike: 'specialStrike', slash: 'specialStrike' },
  low: { wind: 'crouch', strike: 'lowSlash', slash: 'lowSlash' },
  air: { wind: 'jumpPeak', strike: 'airSlash', slash: 'airSlash' },
};

const WALK_CYCLE = ['walkC1', 'walkC2', 'walkC3', 'walkC4'];

// Memetakan fighter game ke pose rig + nama pose (untuk seed deterministik).
// Mengembalikan { pose, charId, poseName }.
export function poseForFighter(f, frame) {
  const charId = f.name === 'SUMI' ? 'sumi' : 'aka';
  const P = S.POSES[charId];
  const st = f.state;

  if (st === STATE.ATTACK && f.move) {
    const data = f.moves[f.move];
    const total = data.startup + data.active + data.recovery;
    const t = Math.min(1, f.moveFrame / total);
    const keys = ATTACK_KEYS[f.move] || ATTACK_KEYS.light;
    const windPose = P[keys.wind];
    const strikePose = P[keys.strike];
    const activeStart = data.startup / total;
    const activeEnd = (data.startup + data.active) / total;
    let pose;
    let poseName;
    if (t < activeStart) {
      // Windup: TAHAN ancang-ancang (antisipasi) — pedang ditarik ke
      // belakang, belum menebas. Sapuan terjadi SELAMA frame aktif, jadi
      // hitbox mengikuti lintasan bilah yang nyata (swept arc), bukan
      // kotak statis di ujung sapuan.
      pose = windPose;
      poseName = keys.wind;
    } else if (t <= activeEnd) {
      // Active: sapuan windup -> strike. 'at' dihitung dari INDEKS frame
      // aktif (bukan dari t/total), supaya sapuan SELESAI tepat di frame
      // aktif terakhir — di frame itu bilah mencapai jangkauan penuhnya,
      // jadi jangkauan jurus selama frame aktif sama dengan jangkauan
      // desainnya (bukan 75-88% seperti bila dihitung dari t).
      const at = data.active > 0 ? (f.moveFrame - data.startup + 1) / data.active : 1;
      pose = R.lerpPose(windPose, strikePose, R.easeInOut(at));
      poseName = keys.strike;
    } else {
      // Recovery: kembali lewat pose 'pulih' yang jelas berbeda dari idle
      // (pedang diturunkan menyilang badan, satu kaki melangkah) — bukan
      // langsung lerp ke idle yang membuatnya tak terbaca di strip.
      const rt = (t - activeEnd) / (1 - activeEnd);
      if (rt < 0.55) {
        pose = R.lerpPose(strikePose, P.recover, R.easeInOut(rt / 0.55));
        poseName = 'recover';
      } else {
        pose = R.lerpPose(P.recover, P.idle, R.easeInOut((rt - 0.55) / 0.45));
        poseName = 'recover';
      }
    }
    // Slash hanya selama frame aktif — di luar itu jejak disembunyikan.
    const inActive = f.moveFrame >= data.startup && f.moveFrame < data.startup + data.active;
    if (!inActive) pose = Object.assign({}, pose, { slash: null });
    return { pose, charId, poseName };
  }

  if (st === STATE.WALK) {
    // Siklus jalan 4 frame dari walkPhase (0.18/frame -> ~6 frame per pose).
    const cyc = (f.walkPhase * 0.9) % 4;
    const i0 = Math.floor(cyc) % 4;
    const i1 = (i0 + 1) % 4;
    const frac = cyc - Math.floor(cyc);
    return {
      pose: R.lerpPose(P[WALK_CYCLE[i0]], P[WALK_CYCLE[i1]], R.easeInOut(frac)),
      charId,
      poseName: WALK_CYCLE[i0],
    };
  }

  if (st === STATE.JUMP) {
    // Naik: kaki terlipat (puncak); jatuh: kaki menjulur bersiap mendarat.
    const rise = f.vy < 0 ? Math.min(1, -f.vy / 18) : 0;
    const fall = f.vy > 0 ? Math.min(1, f.vy / 18) : 0;
    if (rise > 0.3) {
      return { pose: R.lerpPose(P.jumpAnt, P.jumpPeak, R.easeOut(rise)), charId, poseName: 'jumpPeak' };
    }
    if (fall > 0.3) {
      return { pose: R.lerpPose(P.jumpPeak, P.jumpAnt, R.easeIn(fall * 0.6)), charId, poseName: 'jumpAnt' };
    }
    return { pose: P.jumpPeak, charId, poseName: 'jumpPeak' };
  }

  if (st === STATE.CROUCH) return { pose: P.crouch, charId, poseName: 'crouch' };
  if (st === STATE.BLOCK || st === STATE.BLOCKSTUN) return { pose: P.block, charId, poseName: 'block' };
  if (st === STATE.HIT) return { pose: P.hit, charId, poseName: 'hit' };
  if (st === STATE.DOWN || st === STATE.KO) return { pose: P.ko, charId, poseName: 'ko' };
  if (st === STATE.WIN) return { pose: P.win, charId, poseName: 'win' };

  // IDLE: napas — torso naik-turun halus dari frame counter.
  const breathe = Math.sin(frame * 0.05 + (charId === 'sumi' ? 0 : 2)) * 1.5;
  const idle = P.idle;
  // Baru mendarat (squash < 0.97): jongkok mendarat yang jelas berbeda
  // dari idle — lutut menekuk, lengan terbuka menjaga keseimbangan.
  // Squash pulih ~0.2/frame, jadi pose ini terlihat ~7 frame setelah
  // mendarat, lalu mengalir kembali ke idle.
  if (f.squash != null && f.squash < 0.97) {
    const lt = Math.min(1, (0.97 - f.squash) / 0.11);
    const landPose = R.lerpPose(idle, P.land, R.easeOut(lt));
    return {
      pose: Object.assign({}, landPose, { torso: landPose.torso + breathe * 0.05, rootY: landPose.rootY - breathe * 0.2 }),
      charId,
      poseName: 'land',
    };
  }
  return {
    pose: Object.assign({}, idle, { torso: idle.torso + breathe * 0.1, rootY: idle.rootY - breathe * 0.4 }),
    charId,
    poseName: 'idle',
  };
}

// Ujung pedang + tangan dalam koordinat dunia (sudah termasuk skala tubuh
// dan arah hadap). Dipakai untuk hitbox yang jujur: hitbox adalah kotak
// pembatas (AABB) segmen bilah tangan->ujung selama frame aktif.
// Mengembalikan null bila pedang tersarung / terjatuh.
export function swordTipWorld(f, rigPose) {
  const charId = f.name === 'SUMI' ? 'sumi' : 'aka';
  const tip = S.swordTip(charId, rigPose);
  if (!tip) return null;
  const scale = f.height / S.HEIGHT[charId];
  return {
    x: f.x + f.facing * tip.x * scale,
    y: f.y + tip.y * scale,
    handX: f.x + f.facing * tip.hand.x * scale,
    handY: f.y + tip.hand.y * scale,
  };
}
