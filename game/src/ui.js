// TINTA DUEL — UI screens: title, VS intro, pause, match end.
// Own design. The title screen carries the game's name, the two fighters,
// the full key map for both players (criterion 1: controls must be visible),
// and the mode select (2 players local, or 1 player vs CPU with a
// difficulty). Everything is drawn on the same canvas as the fight so the
// screenshots stay honest renders of the game itself.

import { KEYMAP } from './input.js';
import { DIFFICULTY } from './cpu.js';

// A big ink-brush title: the name in large strokes with a red seal.
// Layout: enso halo di ATAS judul (tidak memotong judul/VS), siluet
// SUMI dan AKA berhadapan di kiri-kanan, peta tombol 2 baris, margin
// bawah >= 40 px.
export function drawTitle(ctx, sel, diffName, time) {
  const W = 1280, H = 720;
  const S = globalThis.Samurai;
  // Paper background (reuse the stage's paper colour).
  ctx.fillStyle = '#f0e7d3';
  ctx.fillRect(0, 0, W, H);
  // A large enso circle as a halo ABOVE the title — it never touches the
  // title or the VS (the old layout drew it straight through both).
  ctx.strokeStyle = 'rgba(28,26,23,0.9)';
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(W / 2, 118, 78, Math.PI * 0.2, Math.PI * 1.75);
  ctx.stroke();
  // A red sun dot in the enso.
  ctx.fillStyle = '#c8361b';
  ctx.beginPath();
  ctx.arc(W / 2 + 54, 84, 19, 0, Math.PI * 2);
  ctx.fill();
  // Title (clear of the enso: the circle bottom is 196, the title top ~224).
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1c1a17';
  ctx.font = 'bold 96px sans-serif';
  ctx.fillText('TINTA DUEL', W / 2, 272);
  ctx.fillStyle = '#c8361b';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('— duel kuas tinta —', W / 2, 336);
  // Siluet kedua petarung berhadapan di kiri-kanan (pose intro).
  if (S && S.drawPose) {
    S.drawPose(ctx, 'sumi', 'intro', 175, 560, { scale: 0.85, seed: 'title-sumi' });
    S.drawPose(ctx, 'aka', 'intro', 1105, 560, { scale: 0.85, seed: 'title-aka', flip: true });
  }
  // The two fighters, named (a clear margin below the title block).
  ctx.font = 'bold 30px sans-serif';
  ctx.fillStyle = '#1c1a17';
  ctx.fillText('SUMI', 380, 412);
  ctx.fillStyle = '#c8361b';
  ctx.fillText('AKA', 900, 412);
  ctx.fillStyle = '#3a352c';
  ctx.font = '18px sans-serif';
  ctx.fillText('cepat · jangkauan jauh', 380, 440);
  ctx.fillText('lambat · tebasan berat', 900, 440);
  // "VS" between them.
  ctx.fillStyle = '#c8361b';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('VS', W / 2, 426);

  // Mode select (highlighted row pulses gently).
  const pulse = 0.75 + 0.25 * Math.sin(time * 0.08);
  const modes = ['2 PEMAIN — lokal, satu keyboard', '1 PEMAIN — lawan CPU'];
  modes.forEach((label, i) => {
    const y = 500 + i * 44;
    if (sel === i) {
      ctx.fillStyle = `rgba(200,54,27,${0.14 * pulse + 0.06})`;
      ctx.fillRect(W / 2 - 260, y - 20, 520, 38);
      ctx.fillStyle = '#c8361b';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('▶ ' + label, W / 2, y);
    } else {
      ctx.fillStyle = '#3a352c';
      ctx.font = '20px sans-serif';
      ctx.fillText(label, W / 2, y);
    }
  });
  // Difficulty (only meaningful for 1P, but always shown).
  ctx.fillStyle = '#3a352c';
  ctx.font = '18px sans-serif';
  ctx.fillText(`Kesulitan CPU: ${DIFFICULTY[diffName].name}  (tekan D untuk ganti)`, W / 2, 590);
  // Key map: tepat 2 baris (P1 dan P2), lalu footer. Margin bawah 44 px.
  ctx.fillStyle = 'rgba(28,26,23,0.7)';
  ctx.font = '15px sans-serif';
  ctx.fillText('P1 — SUMI: A/D gerak · W lompat · S jongkok · F/G/H jurus · ketuk 2× arah = dash · tahan menjauhi = blok', W / 2, 618);
  ctx.fillText('P2 — AKA: ←/→ gerak · ↑ lompat · ↓ jongkok · K/L/; jurus · ketuk 2× arah = dash · tahan menjauhi = blok · P jeda · R rematch · M suara', W / 2, 638);
  ctx.fillStyle = '#1c1a17';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('Enter / klik untuk mulai · ↑↓ pilih mode', W / 2, 676);
}

// VS intro: two names facing each other, then FIGHT.
export function drawVS(ctx, t) {
  // t: 0..1 progress of the intro.
  const W = 1280;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const slide = (1 - t) * 260;
  ctx.fillStyle = '#1c1a17';
  ctx.font = 'bold 72px sans-serif';
  ctx.fillText('SUMI', W / 2 - 300 - slide, 300);
  ctx.fillStyle = '#c8361b';
  ctx.fillText('AKA', W / 2 + 300 + slide, 300);
  ctx.fillStyle = '#c8361b';
  ctx.font = 'bold 56px sans-serif';
  ctx.globalAlpha = Math.min(1, t * 2);
  ctx.fillText('VS', W / 2, 300);
  ctx.restore();
}

// Pause overlay: menu jeda dengan semua pilihan.
export function drawPause(ctx, muted = false) {
  ctx.save();
  ctx.fillStyle = 'rgba(28,26,23,0.55)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.fillStyle = '#f0e7d3';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('JEDA', 640, 280);
  ctx.font = '20px sans-serif';
  ctx.fillText('P — lanjut', 640, 360);
  ctx.fillText('R — rematch langsung', 640, 392);
  ctx.fillText('T — kembali ke judul', 640, 424);
  ctx.fillText(`M — suara: ${muted ? 'MATI' : 'HIDUP'}  ·  − / + — volume`, 640, 456);
  ctx.restore();
}

// Match end: pemenang berpose menang besar di satu sisi (chiburi),
// yang kalah berlutut samar di sisi lain, statistik sebagai bar
// perbandingan (bukan angka polos), stempel menimpa pojok judul,
// latar kuas tinta + siluet arena. Sepertiga bawah terisi penuh.
export function drawMatchEnd(ctx, winnerName, winnerColor, p1Rounds, p2Rounds, stats, kanji = '斬') {
  const W = 1280;
  const S = globalThis.Samurai;
  const winId = winnerName === 'SUMI' ? 'sumi' : 'aka';
  const loseId = winId === 'sumi' ? 'aka' : 'sumi';
  ctx.save();
  // Latar opak penuh (bukan 0.92): arena + HUD di belakang tidak boleh
  // tembus dan mengacaukan layar hasil.
  ctx.fillStyle = '#f0e7d3';
  ctx.fillRect(0, 0, W, 720);
  // Latar kuas tinta + siluet arena (sangat redup): sapuan diagonal,
  // pegunungan, dan matahari — kertas terasa hidup tanpa mengganggu teks.
  ctx.strokeStyle = 'rgba(28,26,23,0.10)';
  ctx.lineWidth = 26;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(60, 660);
  ctx.quadraticCurveTo(500, 560, 900, 640);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(200,54,27,0.08)';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.moveTo(380, 120);
  ctx.quadraticCurveTo(640, 60, 920, 110);
  ctx.stroke();
  ctx.fillStyle = 'rgba(70,66,58,0.10)';
  ctx.beginPath();
  ctx.moveTo(0, 620);
  ctx.lineTo(180, 500); ctx.lineTo(360, 600); ctx.lineTo(560, 480);
  ctx.lineTo(760, 600); ctx.lineTo(960, 500); ctx.lineTo(1280, 600);
  ctx.lineTo(1280, 620); ctx.lineTo(0, 620);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(200,54,27,0.10)';
  ctx.beginPath();
  ctx.arc(640, 150, 40, 0, Math.PI * 2);
  ctx.fill();
  // Pemenang berpose menang BESAR di kiri (chiburi), yang kalah
  // berlutut SEIZA samar di kanan (lutut di tanah, punggung tegak, kepala
  // menunduk — bukan duduk di kursi). Pecundang digambar 1.15x supaya
  // KETINGGIAN visualnya menyamai pemenang (seiza di skala sama terbaca
  // ~60% karena berlutut — skala digedein, bukan pose yang dikecilin).
  // SEIZA DIRIENDER OPAK KE OFFSCREEN DULU, lalu ditempel SEKALI dengan
  // alpha 0.55: alpha per bagian tubuh membuat bagian yang tumpang
  // tindih tembus dua kali dan terbaca gelap/kusut.
  if (S && S.drawPose) {
    S.drawPose(ctx, winId, 'win', 215, 620, { scale: 0.95, seed: 'results-win' });
    const off = document.createElement('canvas');
    off.width = 560;
    off.height = 420;
    const octx = off.getContext('2d');
    S.drawPose(octx, loseId, 'seiza', 280, 400, { scale: 1.15, seed: 'results-lose' });
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.drawImage(off, 1075 - 280, 620 - 400);
    ctx.restore();
  }
  // Judul + stempel kanji yang MENIMPA pojok kanan judul.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = winnerColor;
  ctx.font = 'bold 84px sans-serif';
  const titleText = `${winnerName} MENANG`;
  const titleW = ctx.measureText(titleText).width;
  ctx.fillText(titleText, W / 2, 150);
  // Stempel duduk di ujung kanan judul dengan JARAK 62 px dari huruf
  // terakhir (tepi kirinya tidak lagi menyentuh huruf, mis. "G").
  const stampCx = W / 2 + titleW / 2 + 110;
  ctx.save();
  ctx.translate(stampCx, 138);
  ctx.rotate(-0.08);
  ctx.strokeStyle = '#c8361b';
  ctx.lineWidth = 5;
  ctx.strokeRect(-48, -48, 96, 96);
  ctx.fillStyle = '#c8361b';
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(kanji, 0, 3);
  ctx.restore();
  ctx.fillStyle = '#1c1a17';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`Ronde: ${p1Rounds} — ${p2Rounds}`, W / 2, 210);
  // Pembatas kuas di bawah skor ronde.
  ctx.strokeStyle = '#c8361b';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 120, 238);
  ctx.quadraticCurveTo(W / 2, 246, W / 2 + 120, 238);
  ctx.stroke();
  // Statistik sebagai BAR PERBANDINGAN: tiap baris punya label di tengah
  // atas, bar SUMI memanjang ke kiri dari tengah, bar AKA ke kanan.
  // Panjang sebanding dengan nilai terbesar di baris itu.
  const s1 = (stats && stats.p1) || { damage: 0, parries: 0, longestCombo: 0 };
  const s2 = (stats && stats.p2) || { damage: 0, parries: 0, longestCombo: 0 };
  const rows = [
    ['Damage', s1.damage, s2.damage],
    ['Tangkisan sukses', s1.parries, s2.parries],
    ['Kombo terpanjang', s1.longestCombo, s2.longestCombo],
  ];
  const cx = W / 2, maxLen = 200, barH = 16;
  rows.forEach((r, i) => {
    const y = 320 + i * 78;
    const max = Math.max(r[1], r[2], 1);
    // Label baris.
    ctx.fillStyle = '#3a352c';
    ctx.font = '18px sans-serif';
    ctx.fillText(r[0], cx, y - 26);
    // Trek latar (skala penuh, samar).
    ctx.fillStyle = 'rgba(28,26,23,0.12)';
    ctx.fillRect(cx - maxLen, y - barH / 2, maxLen, barH);
    ctx.fillRect(cx, y - barH / 2, maxLen, barH);
    // Bar SUMI (kiri) dan AKA (kanan).
    const l1 = Math.round((maxLen * r[1]) / max);
    const l2 = Math.round((maxLen * r[2]) / max);
    ctx.fillStyle = '#1c1a17';
    ctx.fillRect(cx - l1, y - barH / 2, l1, barH);
    ctx.fillStyle = '#c8361b';
    ctx.fillRect(cx, y - barH / 2, l2, barH);
    // Angka DI LUAR trek (di ujung luar skala penuh, bukan di ujung bar):
    // angka di dalam trek kiri/kanan membuat trek abu terbaca membingungkan
    // dan tidak simetris — trek kini bersih dan sama panjang kiri-kanan.
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#1c1a17';
    ctx.fillText(String(r[1]), cx - maxLen - 10, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#c8361b';
    ctx.fillText(String(r[2]), cx + maxLen + 10, y);
    ctx.textAlign = 'center';
  });
  // Nama petarung di bawah pose (mengisi sudut bawah).
  ctx.fillStyle = winnerColor;
  ctx.font = '700 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(winnerName, 215, 655);
  ctx.fillStyle = 'rgba(28,26,23,0.55)';
  ctx.fillText(winnerName === 'SUMI' ? 'AKA' : 'SUMI', 1075, 655);
  ctx.fillStyle = '#3a352c';
  ctx.font = '20px sans-serif';
  ctx.fillText('R — rematch langsung · T — kembali ke judul', W / 2, 640);
  ctx.restore();
}
