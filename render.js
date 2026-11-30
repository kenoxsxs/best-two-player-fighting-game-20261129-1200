// TINTA DUEL — render: petarung samurai dari rig, HUD, banner.
// Own design. Petarung digambar dari rig 2D bertulang (rig.js +
// samurai.js): SUMI ronin ramping vs AKA samurai berzirah vermilion.
// Semua serangan memakai PEDANG — hitbox diambil dari ujung pedang.
// Siluet keduanya beda total dan terbaca di ~300 px: SUMI hitam pekat
// dengan hachimaki merah, AKA zirah vermilion dengan kabuto bulan sabit.
// Animasi digerakkan tick simulasi (deterministik), bukan jam nyata.

import { FIGHT } from './moves.js';
import { poseForFighter } from './samurai-render.js';

const S = globalThis.Samurai;

// Gambar satu petarung dari rig. (f.x, f.y) = posisi ground di bawah pelvis.
// facing: 1 = kanan, -1 = kiri. time: frame counter global (napas idle).
// Squash-stretch diterapkan sebagai skala vertikal di luar rig.
export function drawFighter(ctx, f, time) {
  const rig = f._rig || poseForFighter(f, time);
  const charId = rig.charId;
  const scale = f.height / S.HEIGHT[charId];
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.scale(f.facing * scale, (f.squash || 1) * scale);
  // Rig menggambar bayangannya sendiri di lantai (di dalam Samurai.draw).
  S.draw(ctx, charId, rig.pose, { x: 0, y: 0, scale: 1, seed: charId, poseName: rig.poseName });
  ctx.restore();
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
  // No key map is drawn on the arena floor: the low-contrast text there
  // was unreadable. The key map lives on the title screen and in the
  // HTML hint line below the canvas.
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
  // Set the font BEFORE measuring: measuring with the previous font made
  // the halo far too narrow (a bright box in the middle of the text) and
  // the underline a tiny red dash.
  ctx.font = `bold ${big}px sans-serif`;
  const tw = ctx.measureText(text).width;
  ctx.fillStyle = 'rgba(240,231,211,0.82)';
  ctx.fillRect(W / 2 - tw / 2 - 60, cy - big * 0.75, tw + 120, big * 1.5);
  ctx.fillStyle = color;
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
