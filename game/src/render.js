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
  f._rig = rig;
  const charId = rig.charId;
  const scale = f.height / S.HEIGHT[charId];
  // Tinggi di atas lantai (px dunia, diubah ke satuan lokal rig) —
  // bayangan digambar DI LANTAI, bukan di posisi petarung (bug lama:
  // bayangan melayang bersama petarung saat lompat).
  const airH = Math.max(0, FIGHT.groundY - f.y) / scale;
  f._shadowY = FIGHT.groundY; // hook uji: y bayangan = y lantai
  f._shadowAirH = airH;
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.scale(f.facing * scale, (f.squash || 1) * scale);
  // Rig menggambar bayangannya sendiri di lantai (di dalam Samurai.draw).
  S.draw(ctx, charId, rig.pose, { x: 0, y: 0, scale: 1, seed: charId, poseName: rig.poseName, airH });
  ctx.restore();
}

// ---- HUD ----

export function drawHUD(ctx, g) {
  // Mode strip: HUD disembunyikan SELURUHNYA — frame strip hanya
  // menampilkan petarung + arena (tanpa bar, timer, label, atau hanko).
  if (globalThis.__stripMode) return;
  const W = 1280;
  const { p1, p2, timer, round } = g;
  // Susunan HUD (atas ke bawah, tanpa tumpang tindih):
  //   baris nama + kanji (y ~14..36)
  //   health bar (y 44..70)
  //   bar posture (y 76..85, tinggi 9) + label KUDA
  //   bar ki (y 89..98, tinggi 9) + label KI
  //   cap hanko bulat (y ~114)
  // Label KUDA/KI duduk di UJUNG LUAR bar (kiri untuk P1, kanan untuk
  // P2) — bukan di ujung dalam yang menabrak ring timer. Bar digeser ke
  // dalam 92 px supaya ada ruang label di luarnya; ruang bebas di
  // sekitar timer >= 38 px (syarat >= 24 px).
  const barW = 440, barH = 26, y = 44;
  const x1 = 132, x2 = W - 132 - barW;
  // Baris nama + kanji DI ATAS health bar: kanji 墨/赤 menempel di nama.
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = '#1c1a17';
  ctx.fillText('墨', x1 - 2, 36);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('SUMI', x1 + 26, 36);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#c8361b';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('赤', x2 + barW + 2, 36);
  ctx.fillStyle = '#1c1a17';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('AKA', x2 + barW - 26, 36);
  // Health bars: P1 drains right-to-left from the left, P2 the mirror.
  drawHealthBar(ctx, x1, y, barW, barH, p1.health / FIGHT.maxHealth, '#1c1a17', false);
  drawHealthBar(ctx, x2, y, barW, barH, p2.health / FIGHT.maxHealth, '#c8361b', true);
  // Bar posture (tinggi 9) + label KUDA di ujung LUAR kiri/kanan.
  drawThinBar(ctx, x1, y + barH + 6, barW, 9, p1.posture / FIGHT.maxPosture, '#8a7a5a', false);
  drawThinBar(ctx, x2, y + barH + 6, barW, 9, p2.posture / FIGHT.maxPosture, '#8a7a5a', true);
  const labelBoxes = [];
  labelBoxes.push(drawBarLabel(ctx, 40, y + barH + 10, 'KUDA', '#3a352c', 'left', 'diamond'));
  labelBoxes.push(drawBarLabel(ctx, W - 40, y + barH + 10, 'KUDA', '#3a352c', 'right', 'diamond'));
  // Bar ki (tinggi 9) + label KI di ujung LUAR; saat penuh, label emas
  // (jurus siap) — TANPA karakter ✦ tambahan (satu ikon kecil per bar).
  drawThinBar(ctx, x1, y + barH + 19, barW, 9, p1.ki / FIGHT.maxKi, '#c8963c', false);
  drawThinBar(ctx, x2, y + barH + 19, barW, 9, p2.ki / FIGHT.maxKi, '#c8963c', true);
  labelBoxes.push(drawBarLabel(ctx, 40, y + barH + 24, 'KI',
    p1.ki >= FIGHT.specialKiCost ? '#8a6d1f' : '#3a352c', 'left', 'star'));
  labelBoxes.push(drawBarLabel(ctx, W - 40, y + barH + 24, 'KI',
    p2.ki >= FIGHT.specialKiCost ? '#8a6d1f' : '#3a352c', 'right', 'star'));
  // Round pips berbentuk cap hanko BULAT (bukan kotak — kotak kosong
  // terbaca seperti checkbox).
  for (let i = 0; i < FIGHT.roundsToWin; i++) {
    drawHanko(ctx, x1 + 16 + i * 30, y + barH + 46, i < p1.roundsWon);
    drawHanko(ctx, x2 + barW - 16 - i * 30, y + barH + 46, i < p2.roundsWon);
  }
  // Counter kombo bergaya tinta (muncul saat kombo >= 2).
  if (g.combo && g.combo.p1 >= 2) drawCombo(ctx, x1 + 90, 150, g.combo.p1, '#1c1a17');
  if (g.combo && g.combo.p2 >= 2) drawCombo(ctx, x2 + barW - 90, 150, g.combo.p2, '#c8361b');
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
  // Hook uji: kotak timer + kotak label (untuk uji jarak label-timer).
  globalThis.__hudLayout = {
    timer: { x0: cx - 30, y0: cy - 30, x1: cx + 30, y1: cy + 30 },
    labels: labelBoxes,
  };
  // Round label (disembunyikan dalam mode strip: frame strip tidak
  // butuh label ronde). Kotaknya dicatat di __hudLayout untuk uji bbox
  // matahari (matahari tidak boleh menimpa label ini).
  if (!globalThis.__stripMode) {
    ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = 'rgba(28,26,23,0.75)';
    const rText = `RONDE ${round}`;
    const rW = ctx.measureText(rText).width;
    ctx.fillText(rText, cx, cy + 52);
    globalThis.__hudLayout.roundLabel = {
      x0: Math.round(cx - rW / 2), y0: Math.round(cy + 52 - 8),
      x1: Math.round(cx + rW / 2), y1: Math.round(cy + 52 + 8),
    };
  }
  // No key map is drawn on the arena floor: the low-contrast text there
  // was unreadable. The key map lives on the title screen and in the
  // HTML hint line below the canvas.
}

// Bar tipis (posture/ki) di bawah health bar.
function drawThinBar(ctx, x, y, w, h, frac, color, mirror) {
  ctx.fillStyle = 'rgba(28,26,23,0.35)';
  ctx.fillRect(x, y, w, h);
  const fw = Math.max(0, w * frac);
  ctx.fillStyle = color;
  if (mirror) ctx.fillRect(x + w - fw, y, fw, h);
  else ctx.fillRect(x, y, fw, h);
}

// Label di ujung LUAR sebuah bar (KUDA / KI): font 12 px + SATU ikon
// kecil (wajik untuk KUDA, bintang 4-sisi untuk KI). Font 20 px dalam
// jarak baris ~13 px membuat KUDA dan KI saling menimpa — font 12 px
// dengan kotak +-6 px memberi jarak bersih antar label (tiap label
// sejajar dengan bar-nya: KUDA di tengah bar posture, KI di tengah bar
// ki). Mengembalikan kotak label {x0,y0,x1,y1} untuk uji jarak ke timer
// dan uji tumpang-tindih antar label (hook __hudLayout).
function drawBarLabel(ctx, x, y, text, color, align, icon) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  const dir = align === 'left' ? 1 : -1;
  const ix = x + dir * 5;
  const tx = x + dir * 14;
  const textW = ctx.measureText(text).width;
  ctx.beginPath();
  if (icon === 'star') {
    // Bintang 4-sisi KECIL (dua segitiga bersilang).
    ctx.moveTo(ix, y - 4);
    ctx.lineTo(ix + 1.8, y - 1.8); ctx.lineTo(ix + 4, y);
    ctx.lineTo(ix + 1.8, y + 1.8); ctx.lineTo(ix, y + 4);
    ctx.lineTo(ix - 1.8, y + 1.8); ctx.lineTo(ix - 4, y);
    ctx.lineTo(ix - 1.8, y - 1.8);
  } else {
    // Wajik KECIL.
    ctx.moveTo(ix, y - 4); ctx.lineTo(ix + 4, y); ctx.lineTo(ix, y + 4); ctx.lineTo(ix - 4, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillText(text, tx, y);
  ctx.restore();
  // Kotak label: ikon + teks (y +-6 untuk font 12 px).
  const x0 = align === 'left' ? ix - 4 : tx - textW;
  const x1 = align === 'left' ? tx + textW : ix + 4;
  return { text, x0: Math.round(x0), y0: Math.round(y - 6), x1: Math.round(x1), y1: Math.round(y + 6) };
}

// Cap hanko BULAT: lingkaran merah berisi 勝 bila ronde dimenangkan,
// lingkaran kosong (garis saja) bila belum. Lingkaran — bukan kotak —
// supaya tidak terbaca seperti checkbox.
function drawHanko(ctx, cx, cy, won) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.06);
  if (won) {
    ctx.fillStyle = '#c8361b';
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f0e7d3';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('勝', 0, 1);
  } else {
    ctx.strokeStyle = 'rgba(28,26,23,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// Counter kombo: angka besar + goresan tinta.
function drawCombo(ctx, x, y, n, color) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(`${n}`, x, y);
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('HIT', x, y + 26);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 26, y + 38);
  ctx.quadraticCurveTo(x, y + 42, x + 26, y + 38);
  ctx.stroke();
  ctx.restore();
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
// Halo di belakang teks memakai vignette radial lembut (bukan panel
// kotak berundak) — matahari tidak pernah terpotong panel.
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
  // Vignette radial lembut di belakang teks — digambar sebagai LINGKARAN,
  // bukan fillRect: tepi kotak dari fillRect sebelumnya tampak sebagai
  // area terang persegi di belakang teks.
  const R0 = tw * 0.75 + 90;
  const vg = ctx.createRadialGradient(W / 2, cy, 10, W / 2, cy, R0);
  vg.addColorStop(0, 'rgba(240,231,211,0.88)');
  vg.addColorStop(0.6, 'rgba(240,231,211,0.55)');
  vg.addColorStop(1, 'rgba(240,231,211,0)');
  ctx.fillStyle = vg;
  ctx.beginPath();
  ctx.arc(W / 2, cy, R0, 0, Math.PI * 2);
  ctx.fill();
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
    // Halo ELIPS lembut di belakang subtitle (bukan kotak keras):
    // gradien radial yang diskalakan horizontal, memudar ke tepi tanpa
    // garis lurus.
    ctx.font = 'bold 24px sans-serif';
    const sw = ctx.measureText(sub).width;
    const sy = cy + big * 0.55 + 36;
    ctx.save();
    ctx.translate(W / 2, sy);
    ctx.scale(1, 0.32);
    const sg = ctx.createRadialGradient(0, 0, 4, 0, 0, sw / 2 + 46);
    sg.addColorStop(0, 'rgba(240,231,211,0.85)');
    sg.addColorStop(0.7, 'rgba(240,231,211,0.55)');
    sg.addColorStop(1, 'rgba(240,231,211,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(0, 0, sw / 2 + 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#3a352c';
    ctx.fillText(sub, W / 2, sy);
  }
  ctx.restore();
}

// Cap kanji merah (stempel hanko besar) di layar K.O.: 斬 untuk K.O.,
// 一本 untuk menang karena waktu habis. Diposisikan di kanan atas,
// miring sedikit seperti stempel yang dicap tangan — tidak menutupi
// petarung yang menang di kanan bawah.
export function drawKOStamp(ctx, kanji) {
  ctx.save();
  ctx.translate(1050, 215);
  ctx.rotate(-0.1);
  // Kotak stempel merah dengan tepi kasar — TANPA isi persegi (isi rata
  // terbaca seperti kotak terang di belakang teks). Gantinya kilau radial
  // lembut yang memudar ke tepi, bukan kotak.
  var glow = ctx.createRadialGradient(0, 0, 8, 0, 0, 90);
  glow.addColorStop(0, 'rgba(200,54,27,0.16)');
  glow.addColorStop(1, 'rgba(200,54,27,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 90, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c8361b';
  ctx.lineWidth = 6;
  ctx.strokeRect(-52, -52, 104, 104);
  ctx.fillStyle = '#c8361b';
  ctx.font = 'bold 72px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(kanji, 0, 4);
  ctx.restore();
}
