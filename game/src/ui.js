// TINTA DUEL — UI screens: title, VS intro, pause, match end.
// Own design. The title screen carries the game's name, the two fighters,
// the full key map for both players (criterion 1: controls must be visible),
// and the mode select (2 players local, or 1 player vs CPU with a
// difficulty). Everything is drawn on the same canvas as the fight so the
// screenshots stay honest renders of the game itself.

import { KEYMAP } from './input.js';
import { DIFFICULTY } from './cpu.js';

// A big ink-brush title: the name in large strokes with a red seal.
export function drawTitle(ctx, sel, diffName, time) {
  const W = 1280, H = 720;
  // Paper background (reuse the stage's paper colour).
  ctx.fillStyle = '#f0e7d3';
  ctx.fillRect(0, 0, W, H);
  // A large enso circle as a halo ABOVE the title — it never touches the
  // title or the VS (the old layout drew it straight through both).
  ctx.strokeStyle = 'rgba(28,26,23,0.9)';
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(W / 2, 128, 82, Math.PI * 0.2, Math.PI * 1.75);
  ctx.stroke();
  // A red sun dot in the enso.
  ctx.fillStyle = '#c8361b';
  ctx.beginPath();
  ctx.arc(W / 2 + 56, 92, 20, 0, Math.PI * 2);
  ctx.fill();
  // Title (clear of the enso: the circle bottom is 210, the title top ~234).
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1c1a17';
  ctx.font = 'bold 96px sans-serif';
  ctx.fillText('TINTA DUEL', W / 2, 282);
  ctx.fillStyle = '#c8361b';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('— duel kuas tinta —', W / 2, 348);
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
    const y = 502 + i * 44;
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
  ctx.fillText(`Kesulitan CPU: ${DIFFICULTY[diffName].name}  (tekan D untuk ganti)`, W / 2, 592);
  // Key map.
  ctx.fillStyle = 'rgba(28,26,23,0.7)';
  ctx.font = '15px sans-serif';
  KEYMAP.forEach((row, i) => {
    ctx.fillText(`${row.label}: ${row.keys}`, W / 2, 620 + i * 19);
  });
  ctx.fillStyle = '#1c1a17';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('Enter / klik untuk mulai · ↑↓ pilih mode', W / 2, 706);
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

// Pause overlay.
export function drawPause(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(28,26,23,0.55)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.fillStyle = '#f0e7d3';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('JEDA', 640, 320);
  ctx.font = '20px sans-serif';
  ctx.fillText('P untuk lanjut · T kembali ke judul · R rematch', 640, 380);
  ctx.restore();
}

// Match end: the winner's name, the score, rematch / title prompts.
export function drawMatchEnd(ctx, winnerName, winnerColor, p1Rounds, p2Rounds) {
  const W = 1280;
  ctx.save();
  ctx.fillStyle = 'rgba(240,231,211,0.88)';
  ctx.fillRect(0, 0, W, 720);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = winnerColor;
  ctx.font = 'bold 84px sans-serif';
  ctx.fillText(`${winnerName} MENANG`, W / 2, 280);
  ctx.fillStyle = '#1c1a17';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`Ronde: ${p1Rounds} — ${p2Rounds}`, W / 2, 360);
  ctx.fillStyle = '#3a352c';
  ctx.font = '20px sans-serif';
  ctx.fillText('R — rematch langsung · T — kembali ke judul', W / 2, 430);
  ctx.restore();
}
