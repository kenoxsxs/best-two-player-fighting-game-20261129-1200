// TINTA DUEL — render: vector ink fighters, HUD, banners, key map.
// Own design. Fighters are drawn as brush strokes: thick tapered limbs
// with round caps, a torso, a head, and one held brush (SUMI) or big fists
// (AKA). Each character has a silhouette that reads at a glance even when
// shrunk to ~300 px: SUMI tall and narrow with a long brush arm, AKA short
// and wide with huge fists. Poses are parameterised by fighter state so an
// attack, a block and a hit all read in a still image.
//
// Scale: fighters are drawn at a reference height of 132 px and scaled by
// S = height / 132, so a taller fighter renders proportionally larger
// without the drawing code carrying two sets of numbers.

import { STATE } from './fighter.js';
import { FIGHT } from './moves.js';

const REF_H = 132; // reference height the drawing code is written against

// A brush stroke: a tapered line with round caps. Width varies along the
// stroke so it reads as ink, not a vector tube.
function stroke(ctx, x1, y1, x2, y2, w1, w2, color) {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = w1;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(mx, my, x2, y2);
  ctx.stroke();
  ctx.lineWidth = w2;
  ctx.beginPath();
  ctx.moveTo(mx, my);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

// Draw one fighter. (x, y) is the fighter's centre at ground level.
// facing: 1 = right, -1 = left. time: global frame counter (idle sway).
export function drawFighter(ctx, f, time) {
  const dir = f.facing;
  const S = f.height / REF_H; // scale to the fighter's real height
  const h = f.crouching ? (f.crouchHeight / f.height) * REF_H : REF_H;
  const squash = f.squash || 1; // 1 = normal, <1 squashed, >1 stretched
  const color = f.color;
  const isSumi = f.name === 'SUMI';
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.scale(dir * S, squash * S);
  if (f.hitFlash > 0) {
    // White flash on the body while the hit flash lasts.
    ctx.globalAlpha = 0.55;
  }
  const bob = f.state === STATE.IDLE ? Math.sin(time * 0.06 + (isSumi ? 0 : 2)) * 2 : 0;
  const top = -h + bob;
  const hipY = -h * 0.52 + bob;
  const shoulderY = -h * 0.82 + bob;
  const headY = -h * 0.94 + bob;
  const headR = isSumi ? 15 : 17;

  // Legs.
  const legSwing = f.state === STATE.WALK ? Math.sin(f.walkPhase) * 14 : 0;
  if (f.state === STATE.DOWN || f.state === STATE.KO) {
    drawDown(ctx, f, color, isSumi);
    ctx.restore();
    return;
  }
  if (f.state === STATE.JUMP) {
    // Tucked legs.
    stroke(ctx, 0, hipY, -12, -22, 11, 8, color);
    stroke(ctx, 0, hipY, 12, -18, 11, 8, color);
  } else if (f.crouching) {
    // Deep crouch: knees bent wide.
    stroke(ctx, 0, hipY, -20, -6, 12, 9, color);
    stroke(ctx, 0, hipY, 20, -6, 12, 9, color);
  } else {
    stroke(ctx, 0, hipY, -10 + legSwing, 0, 12, 9, color);
    stroke(ctx, 0, hipY, 10 - legSwing, 0, 12, 9, color);
  }

  // Torso: a tapered ink stroke, wider at the shoulders for AKA.
  const torsoW = isSumi ? 15 : 21;
  stroke(ctx, 0, hipY, 0, shoulderY, torsoW, torsoW * 0.8, color);
  // Belt / sash (a thin vermilion band for SUMI, black for AKA).
  ctx.strokeStyle = isSumi ? '#c8361b' : '#1c1a17';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-torsoW * 0.6, hipY - 4);
  ctx.lineTo(torsoW * 0.6, hipY - 4);
  ctx.stroke();
  // Red seal stamp (hanko) on the chest.
  ctx.fillStyle = '#c8361b';
  ctx.fillRect(-5, shoulderY + 12, 10, 10);
  ctx.fillStyle = '#f0e7d3';
  ctx.font = 'bold 8px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isSumi ? '墨' : '赤', 0, shoulderY + 17);

  // Head.
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, headY, headR, 0, Math.PI * 2);
  ctx.fill();
  // Headband: SUMI wears a thin vermilion band; AKA a thick black one.
  ctx.strokeStyle = isSumi ? '#c8361b' : '#1c1a17';
  ctx.lineWidth = isSumi ? 4 : 7;
  ctx.beginPath();
  ctx.moveTo(-headR, headY - 4);
  ctx.lineTo(headR, headY - 4);
  ctx.stroke();
  // Topknot for SUMI, flat top for AKA.
  if (isSumi) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, headY - headR - 3, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Eye (a single white dot that reads at small size).
  ctx.fillStyle = '#f0e7d3';
  ctx.beginPath();
  ctx.arc(6, headY - 2, 2.6, 0, Math.PI * 2);
  ctx.fill();
  if (f.state === STATE.KO) {
    ctx.strokeStyle = '#f0e7d3';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(2, headY - 6);
    ctx.lineTo(10, headY + 2);
    ctx.moveTo(10, headY - 6);
    ctx.lineTo(2, headY + 2);
    ctx.stroke();
  }

  // Arms — pose depends on state.
  drawArms(ctx, f, shoulderY, headY, color, isSumi, time);
  ctx.restore();
}

function drawArms(ctx, f, shoulderY, headY, color, isSumi, time) {
  const reach = f.width * 0.9 * (REF_H / f.height); // reach in reference units
  const st = f.state;
  // Attack poses: the limb extends toward the opponent, with the brush
  // (SUMI) or a huge fist (AKA) at the end.
  if (st === STATE.ATTACK && f.move) {
    const p = f.attackAnim;
    const ext = reach * (0.4 + 0.6 * Math.sin(Math.min(1, p * 1.4) * Math.PI * 0.5));
    if (f.move === 'light') {
      // Quick jab: one arm snaps out straight.
      stroke(ctx, 0, shoulderY, ext, shoulderY + 2, 11, 8, color);
      drawFist(ctx, ext, shoulderY + 2, color, isSumi, false);
    } else if (f.move === 'strong') {
      // Wide sweep: arm arcs across at shoulder height.
      const ay = shoulderY - 6 + Math.sin(p * Math.PI) * -14;
      stroke(ctx, 0, shoulderY, ext * 0.95, ay, 13, 9, color);
      drawFist(ctx, ext * 0.95, ay, color, isSumi, false);
    } else if (f.move === 'special') {
      // Big overhead slash: arm sweeps down from above.
      const ay = shoulderY - 44 + p * 62;
      stroke(ctx, 0, shoulderY - 20, ext * 0.85, ay, 14, 10, color);
      drawFist(ctx, ext * 0.85, ay, color, isSumi, true);
    } else if (f.move === 'low') {
      // Low sweep: leg extends along the ground instead of an arm.
      stroke(ctx, 0, -f.height * 0.52 * (REF_H / f.height), ext * 1.05, -8, 12, 8, color);
    } else if (f.move === 'air') {
      // Diving kick: leg kicks down-forward.
      stroke(ctx, 0, -f.height * 0.52 * (REF_H / f.height), ext * 0.8, -2, 13, 9, color);
    }
    // Rear arm stays back.
    stroke(ctx, 0, shoulderY, -14, shoulderY + 16, 10, 8, color);
    return;
  }
  if (st === STATE.BLOCK || st === STATE.BLOCKSTUN) {
    // Guard: both forearms crossed in front of the face/chest, plus a
    // bold ink arc (the guard "shield") so the block reads at a glance
    // even in a still image.
    stroke(ctx, 0, shoulderY, 26, shoulderY - 14, 13, 10, color);
    stroke(ctx, 0, shoulderY, 28, shoulderY + 16, 13, 10, color);
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(22, shoulderY - 26);
    ctx.quadraticCurveTo(36, shoulderY, 22, shoulderY + 28);
    ctx.stroke();
    return;
  }
  if (st === STATE.HIT) {
    // Recoil: arms flail back.
    stroke(ctx, 0, shoulderY, -18, shoulderY - 16, 10, 8, color);
    stroke(ctx, 0, shoulderY, -14, shoulderY + 18, 10, 8, color);
    return;
  }
  if (st === STATE.WIN) {
    // Victory: one arm raised high with the brush/fist up.
    stroke(ctx, 0, shoulderY, 10, shoulderY - 46, 11, 8, color);
    drawFist(ctx, 10, shoulderY - 46, color, isSumi, true);
    stroke(ctx, 0, shoulderY, -16, shoulderY + 14, 10, 8, color);
    return;
  }
  if (st === STATE.JUMP) {
    stroke(ctx, 0, shoulderY, 16, shoulderY - 18, 10, 8, color);
    stroke(ctx, 0, shoulderY, -16, shoulderY - 10, 10, 8, color);
    return;
  }
  // Idle / walk / crouch: arms relaxed at the sides, brush in the front hand.
  // Sway uses the game's frame counter (deterministic), never wall-clock time.
  const sway = Math.sin(time * 0.05) * 2;
  stroke(ctx, 0, shoulderY, 12, shoulderY + 30 + sway, 10, 8, color);
  stroke(ctx, 0, shoulderY, -12, shoulderY + 26 - sway, 10, 8, color);
  if (isSumi) {
    // The brush: a thin handle with a soft ink tip, held low.
    const bx = 12, by = shoulderY + 30 + sway;
    ctx.strokeStyle = '#5a4632';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, by - 6);
    ctx.lineTo(bx + 4, by + 22);
    ctx.stroke();
    ctx.fillStyle = '#1c1a17';
    ctx.beginPath();
    ctx.ellipse(bx + 5, by + 26, 4, 8, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

// A fist (AKA's huge round fist) or a brush tip (SUMI's striking hand).
function drawFist(ctx, x, y, color, isSumi, big) {
  if (isSumi) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x + 6, y, big ? 12 : 8, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x + 4, y, big ? 15 : 12, 0, Math.PI * 2);
  ctx.fill();
  // Knuckle lines.
  ctx.strokeStyle = 'rgba(240,231,211,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 2, y - 6);
  ctx.lineTo(x + 8, y - 6);
  ctx.stroke();
}

function drawDown(ctx, f, color, isSumi) {
  // Lying flat on the ground, head to the left (facing away).
  // Drawn in reference units (the caller's scale already applies).
  const len = REF_H * 0.85;
  stroke(ctx, -len / 2, 0, len / 2, -4, 16, 12, color);
  // Head.
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(-len / 2 - 10, -6, 14, 0, Math.PI * 2);
  ctx.fill();
  // X eyes.
  ctx.strokeStyle = '#f0e7d3';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-len / 2 - 16, -12);
  ctx.lineTo(-len / 2 - 4, 0);
  ctx.moveTo(-len / 2 - 4, -12);
  ctx.lineTo(-len / 2 - 16, 0);
  ctx.stroke();
  // Limbs sprawled.
  stroke(ctx, 0, -4, 22, -18, 9, 7, color);
  stroke(ctx, 0, -4, -18, -16, 9, 7, color);
}

// ---- HUD ----

export function drawHUD(ctx, g) {
  const W = 1280;
  const { p1, p2, timer, round } = g;
  // Health bars: P1 drains right-to-left from the left, P2 the mirror.
  const barW = 480, barH = 26, y = 26;
  const x1 = 40, x2 = W - 40 - barW;
  drawHealthBar(ctx, x1, y, barW, barH, p1.health / FIGHT.maxHealth, '#1c1a17', false);
  drawHealthBar(ctx, x2, y, barW, barH, p2.health / FIGHT.maxHealth, '#c8361b', true);
  // Names + round pips.
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#1c1a17';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('SUMI', x1, y + barH + 26);
  ctx.textAlign = 'right';
  ctx.fillText('AKA', x2 + barW, y + barH + 26);
  // Round pips (filled = won).
  for (let i = 0; i < FIGHT.roundsToWin; i++) {
    ctx.fillStyle = i < p1.roundsWon ? '#c8361b' : 'rgba(28,26,23,0.25)';
    ctx.beginPath();
    ctx.arc(x1 + 14 + i * 26, y + barH + 44, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = i < p2.roundsWon ? '#c8361b' : 'rgba(28,26,23,0.25)';
    ctx.beginPath();
    ctx.arc(x2 + barW - 14 - i * 26, y + barH + 44, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  // Timer in an enso circle.
  const cx = W / 2, cy = y + barH / 2 + 4;
  ctx.strokeStyle = '#1c1a17';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, 30, Math.PI * 0.15, Math.PI * 1.95);
  ctx.stroke();
  ctx.fillStyle = '#1c1a17';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(Math.max(0, Math.ceil(timer))), cx, cy + 1);
  // Round label.
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = 'rgba(28,26,23,0.75)';
  ctx.fillText(`RONDE ${round}`, cx, cy + 52);
  // Key map footer (small, always visible during a fight).
  ctx.font = '13px sans-serif';
  ctx.fillStyle = 'rgba(28,26,23,0.62)';
  ctx.textAlign = 'left';
  ctx.fillText('P1: A/D gerak · W lompat · S jongkok · F ringan · G kuat · H jurus', 40, 706);
  ctx.textAlign = 'right';
  ctx.fillText('P2: ←/→ gerak · ↑ lompat · ↓ jongkok · K ringan · L kuat · ; jurus', W - 40, 706);
}

function drawHealthBar(ctx, x, y, w, h, frac, color, mirror) {
  // Frame.
  ctx.fillStyle = 'rgba(28,26,23,0.85)';
  ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
  ctx.fillStyle = '#f0e7d3';
  ctx.fillRect(x, y, w, h);
  // Fill (drains toward the centre).
  const fw = Math.max(0, w * frac);
  ctx.fillStyle = color;
  if (mirror) ctx.fillRect(x + w - fw, y, fw, h);
  else ctx.fillRect(x, y, fw, h);
  // Low-health pulse: a vermilion edge when under 30%.
  if (frac < 0.3 && frac > 0) {
    ctx.strokeStyle = '#c8361b';
    ctx.lineWidth = 3;
    ctx.strokeRect(x - 3, y - 3, w + 6, h + 6);
  }
}

// Big centre banner text with a brush-stroke underline.
export function drawBanner(ctx, text, sub, color = '#1c1a17', big = 92) {
  const W = 1280, cy = 300;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Soft paper halo so the text reads over any background.
  ctx.fillStyle = 'rgba(240,231,211,0.82)';
  const tw = ctx.measureText(text).width;
  ctx.fillRect(W / 2 - tw / 2 - 60, cy - big * 0.75, tw + 120, big * 1.5);
  ctx.fillStyle = color;
  ctx.font = `bold ${big}px sans-serif`;
  ctx.fillText(text, W / 2, cy);
  // Brush underline.
  ctx.strokeStyle = '#c8361b';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(W / 2 - tw * 0.32, cy + big * 0.55);
  ctx.quadraticCurveTo(W / 2, cy + big * 0.55 + 10, W / 2 + tw * 0.32, cy + big * 0.55);
  ctx.stroke();
  if (sub) {
    // Paper halo behind the subtitle too, so it stays readable even if a
    // fighter stands behind it.
    ctx.font = 'bold 24px sans-serif';
    const sw = ctx.measureText(sub).width;
    const sy = cy + big * 0.55 + 36;
    ctx.fillStyle = 'rgba(240,231,211,0.82)';
    ctx.fillRect(W / 2 - sw / 2 - 18, sy - 20, sw + 36, 40);
    ctx.fillStyle = '#3a352c';
    ctx.fillText(sub, W / 2, sy);
  }
  ctx.restore();
}
