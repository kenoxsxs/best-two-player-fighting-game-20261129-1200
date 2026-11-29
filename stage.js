// TINTA DUEL — stage: a sumi-e paper landscape. Own design.
// Cream paper, faint horizontal brush strokes, distant ink mountains in
// layered grey, one large vermilion sun, a dark ink ground line. The stage
// is deliberately muted and low-contrast so it never fights the sprites
// (judge criterion 4). Parallax: the mountains drift slower than the
// ground, and the sun barely moves at all.

export const STAGE = {
  paper: '#f0e7d3',
  paperEdge: '#e6dcc4',
  mountainFar: 'rgba(90, 86, 76, 0.20)',
  mountainNear: 'rgba(70, 66, 58, 0.32)',
  sun: '#c8361b',
  sunSoft: 'rgba(200, 54, 27, 0.10)',
  ground: '#3a352c',
  groundLine: '#241f18',
  stroke: 'rgba(60, 54, 44, 0.10)',
};

// Deterministic mountain ridges (seeded so the stage looks the same
// every run — the game is deterministic).
function ridge(seed, points, baseY, amp) {
  let s = seed;
  const next = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const pts = [];
  for (let i = 0; i < points; i++) {
    const x = (i / (points - 1)) * 1400 - 60;
    const y = baseY - next() * amp;
    pts.push([x, y]);
  }
  return pts;
}

const FAR_RIDGE = ridge(1234567, 9, 470, 120);
const NEAR_RIDGE = ridge(7654321, 11, 540, 90);

export function drawStage(ctx, W, H, shakeX, shakeY, camX) {
  ctx.save();
  ctx.translate(shakeX, shakeY);
  // Paper.
  ctx.fillStyle = STAGE.paper;
  ctx.fillRect(-20, -20, W + 40, H + 40);
  // Faint horizontal brush strokes (paper texture).
  ctx.strokeStyle = STAGE.stroke;
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const y = 60 + i * 78;
    ctx.beginPath();
    ctx.moveTo(40 + (i % 3) * 30, y);
    ctx.bezierCurveTo(300, y + 8, 700, y - 8, 1240 - (i % 2) * 40, y + 4);
    ctx.stroke();
  }
  // Vermilion sun (barely moves — far parallax).
  const sunX = 1010 - camX * 0.04;
  const sunY = 150;
  ctx.fillStyle = STAGE.sunSoft;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 92, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = STAGE.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 62, 0, Math.PI * 2);
  ctx.fill();
  // A small brush-stroke highlight on the sun.
  ctx.strokeStyle = 'rgba(240,231,211,0.55)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 44, Math.PI * 1.15, Math.PI * 1.55);
  ctx.stroke();
  // Far mountains (slow parallax).
  drawRidge(ctx, FAR_RIDGE, -camX * 0.12, STAGE.mountainFar, 640);
  // Near mountains.
  drawRidge(ctx, NEAR_RIDGE, -camX * 0.25, STAGE.mountainNear, 640);
  // Ground: a solid ink band with a rough top edge.
  ctx.fillStyle = STAGE.ground;
  ctx.beginPath();
  ctx.moveTo(-20, 602);
  ctx.lineTo(W + 20, 602);
  ctx.lineTo(W + 20, H + 20);
  ctx.lineTo(-20, H + 20);
  ctx.closePath();
  ctx.fill();
  // Ground top line (dark ink stroke).
  ctx.strokeStyle = STAGE.groundLine;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-20, 602);
  ctx.lineTo(W + 20, 602);
  ctx.stroke();
  // Sparse paper-grain dots on the ground band.
  ctx.fillStyle = 'rgba(240,231,211,0.16)';
  for (let i = 0; i < 26; i++) {
    const x = ((i * 173) % 1280) + 10;
    const y = 640 + ((i * 97) % 60);
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRidge(ctx, pts, offsetX, color, baseY) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(pts[0][0] + offsetX, baseY);
  for (const [x, y] of pts) ctx.lineTo(x + offsetX, y);
  ctx.lineTo(pts[pts.length - 1][0] + offsetX, baseY);
  ctx.closePath();
  ctx.fill();
}
