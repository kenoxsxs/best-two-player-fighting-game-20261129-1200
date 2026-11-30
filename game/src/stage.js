// TINTA DUEL — stage: tiga arena sumi-e + cuaca deterministik. Own design.
// Arena: senja (matahari + pegunungan, sekarang), bambu (hutan bambu +
// hujan tinta), salju (dataran salju + gerbang torii). Arena acak per
// ronde; cuaca digerakkan frame counter (deterministik — posisi tiap
// tetes/kelopak/flake adalah fungsi hash dari (indeks, frame), jadi dua
// run menghasilkan gambar yang sama persis). Latar sengaja redup supaya
// tidak mengganggu keterbacaan karakter.

export const ARENAS = ['senja', 'bambu', 'salju'];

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

// Konfigurasi tiap arena: kertas, gunung, tanah, elemen latar, cuaca.
const ARENA_CFG = {
  senja: {
    paper: '#f0e7d3', ground: '#3a352c', groundLine: '#241f18',
    mountainFar: 'rgba(90, 86, 76, 0.20)', mountainNear: 'rgba(70, 66, 58, 0.32)',
    sun: true, weather: 'petals',
    grain: 'rgba(240,231,211,0.16)',
  },
  bambu: {
    paper: '#e7e4cd', ground: '#2e2b20', groundLine: '#1d1a12',
    mountainFar: 'rgba(70, 80, 60, 0.16)', mountainNear: 'rgba(58, 66, 50, 0.28)',
    sun: false, weather: 'rain',
    grain: 'rgba(240,231,211,0.16)',
  },
  salju: {
    paper: '#f4f1e6', ground: '#e3ddc8', groundLine: '#9aa1ab',
    mountainFar: 'rgba(110, 110, 105, 0.22)', mountainNear: 'rgba(88, 88, 82, 0.30)',
    sun: false, weather: 'snow',
    // Butir salju: bayangan biru-abu tipis di lantai pucat (bukan titik
    // krem yang hilang di salju).
    grain: 'rgba(110, 120, 135, 0.30)',
  },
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
// Batang bambu: posisi x + lebar + tinggi, seeded.
const BAMBOO = (() => {
  let s = 987654;
  const next = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const arr = [];
  for (let i = 0; i < 9; i++) {
    arr.push({ x: 30 + next() * 1220, w: 10 + next() * 8, h: 380 + next() * 180, tone: 0.10 + next() * 0.14 });
  }
  return arr;
})();
// Siluet pinus di arena salju.
const PINES = (() => {
  let s = 555111;
  const next = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const arr = [];
  for (let i = 0; i < 7; i++) {
    arr.push({ x: 60 + next() * 1160, h: 90 + next() * 110, w: 46 + next() * 30 });
  }
  return arr;
})();

export function drawStage(ctx, W, H, shakeX, shakeY, camX, arena = 'senja', frame = 0) {
  const cfg = ARENA_CFG[arena] || ARENA_CFG.senja;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  // Paper (dengan tekstur washi halus: sapuan kuas samar).
  ctx.fillStyle = cfg.paper;
  ctx.fillRect(-20, -20, W + 40, H + 40);
  ctx.strokeStyle = STAGE.stroke;
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const y = 60 + i * 78;
    ctx.beginPath();
    ctx.moveTo(40 + (i % 3) * 30, y);
    ctx.bezierCurveTo(300, y + 8, 700, y - 8, 1240 - (i % 2) * 40, y + 4);
    ctx.stroke();
  }
  if (cfg.sun && !globalThis.__stripMode) {
    // Vermilion sun. Posisi bisa di-override per shot (globalThis.__sunPos):
    // shot cover memakai matahari yang digeser ke kanan-bawah supaya disk
    // dan halo TIDAK menimpa ring timer, label RONDE, maupun kepala
    // petarung setelah punch-zoom (cek uji bbox matahari di harness).
    const sunPos = globalThis.__sunPos || null;
    const sunX = (sunPos ? sunPos.x : 640) - camX * 0.04;
    const sunY = sunPos ? sunPos.y : 185;
    // Hook uji: posisi dunia matahari (disk r 44 + halo r 64) — harness
    // mengubahnya ke koordinat layar dengan zoom kamera untuk uji bbox.
    globalThis.__sunWorld = { x: sunX, y: sunY, rDisk: 44, rHalo: 64 };
    ctx.fillStyle = STAGE.sunSoft;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 64, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = STAGE.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 44, 0, Math.PI * 2);
    ctx.fill();
    // A small brush-stroke highlight on the sun.
    ctx.strokeStyle = 'rgba(240,231,211,0.55)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 30, Math.PI * 1.15, Math.PI * 1.55);
    ctx.stroke();
  } else {
    globalThis.__sunWorld = null;
  }
  // Far mountains (slow parallax).
  drawRidge(ctx, FAR_RIDGE, -camX * 0.12, cfg.mountainFar, 640);
  // Near mountains.
  drawRidge(ctx, NEAR_RIDGE, -camX * 0.25, cfg.mountainNear, 640);
  // Elemen latar per arena.
  if (arena === 'bambu') drawBamboo(ctx, camX);
  if (arena === 'salju') {
    // Torii di KIRI (x=180), jauh dari teks tengah "K.O.!" + subtitle —
    // sebelumnya di tengah (640) dan menimpa teks.
    drawTorii(ctx, 180 - camX * 0.08, 470);
    drawPines(ctx, camX);
  }
  // Kabut berlapis bergerak pelan (semua arena): pita horizontal samar
  // yang melayang mengikuti frame — redup, tidak menutupi karakter.
  drawMist(ctx, frame);
  // Ground: a solid ink band with a rough top edge.
  ctx.fillStyle = cfg.ground;
  ctx.beginPath();
  ctx.moveTo(-20, 602);
  ctx.lineTo(W + 20, 602);
  ctx.lineTo(W + 20, H + 20);
  ctx.lineTo(-20, H + 20);
  ctx.closePath();
  ctx.fill();
  // Ground top line (dark ink stroke).
  ctx.strokeStyle = cfg.groundLine;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-20, 602);
  ctx.lineTo(W + 20, 602);
  ctx.stroke();
  // Sparse paper-grain dots on the ground band (warna per arena: titik
  // krem di tanah gelap, bayangan biru-abu di salju pucat).
  ctx.fillStyle = cfg.grain || 'rgba(240,231,211,0.16)';
  for (let i = 0; i < 26; i++) {
    const x = ((i * 173) % 1280) + 10;
    const y = 640 + ((i * 97) % 60);
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Cuaca (deterministik dari frame).
  drawWeather(ctx, cfg.weather, frame);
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

// Hutan bambu: batang vertikal gelap dengan ruas (node), parallax lambat.
function drawBamboo(ctx, camX) {
  for (const b of BAMBOO) {
    const x = b.x - camX * 0.18;
    ctx.fillStyle = `rgba(52, 62, 44, ${b.tone})`;
    ctx.fillRect(x - b.w / 2, 602 - b.h, b.w, b.h);
    // Ruas bambu: garis horizontal tiap ~70 px.
    ctx.strokeStyle = `rgba(40, 48, 34, ${b.tone + 0.08})`;
    ctx.lineWidth = 2;
    for (let y = 602 - 60; y > 602 - b.h; y -= 70) {
      ctx.beginPath();
      ctx.moveTo(x - b.w / 2 - 3, y);
      ctx.lineTo(x + b.w / 2 + 3, y);
      ctx.stroke();
    }
  }
}

// Gerbang torii vermilion di kejauhan (arena salju).
function drawTorii(ctx, cx, baseY) {
  ctx.save();
  ctx.fillStyle = 'rgba(200, 54, 27, 0.55)';
  // Dua pilar.
  ctx.fillRect(cx - 78, baseY - 130, 16, 130);
  ctx.fillRect(cx + 62, baseY - 130, 16, 130);
  // Balok atas (kasagi) melengkung + balok kedua (shimaki).
  ctx.beginPath();
  ctx.moveTo(cx - 110, baseY - 130);
  ctx.quadraticCurveTo(cx, baseY - 152, cx + 110, baseY - 130);
  ctx.lineTo(cx + 96, baseY - 116);
  ctx.quadraticCurveTo(cx, baseY - 134, cx - 96, baseY - 116);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(cx - 92, baseY - 102, 184, 10);
  ctx.restore();
}

// Siluet pinus di arena salju.
function drawPines(ctx, camX) {
  ctx.fillStyle = 'rgba(70, 74, 66, 0.30)';
  for (const p of PINES) {
    const x = p.x - camX * 0.2;
    const base = 602;
    ctx.beginPath();
    ctx.moveTo(x - p.w / 2, base);
    ctx.lineTo(x, base - p.h);
    ctx.lineTo(x + p.w / 2, base);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - p.w * 0.32, base - p.h * 0.45);
    ctx.lineTo(x, base - p.h * 1.05);
    ctx.lineTo(x + p.w * 0.32, base - p.h * 0.45);
    ctx.closePath();
    ctx.fill();
  }
}

// Kabut berlapis: dua pita horizontal samar yang melayang pelan.
function drawMist(ctx, frame) {
  const drift = (frame * 0.15) % 1280;
  ctx.fillStyle = 'rgba(240,231,211,0.10)';
  ctx.fillRect(-20 + drift * 0.3 - 200, 430, 700, 26);
  ctx.fillStyle = 'rgba(240,231,211,0.08)';
  ctx.fillRect(1280 - drift * 0.3 - 500, 500, 760, 30);
}

// Cuaca deterministik: posisi = fungsi (indeks, frame) — tanpa Math.random.
function drawWeather(ctx, kind, frame) {
  if (kind === 'rain') {
    // Hujan tinta: garis miring yang jatuh cepat. Garis PANJANG (30 px)
    // dan agak tebal supaya terbaca di screenshot 300 px — garis 18 px
    // menghilang saat diperkecil.
    ctx.strokeStyle = 'rgba(52, 54, 48, 0.45)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 90; i++) {
      const x = ((i * 137 + frame * 9) % 1360) - 40;
      const y = ((i * 251 + frame * 24) % 720);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 8, y + 30);
      ctx.stroke();
    }
  } else if (kind === 'snow') {
    // Salju: butiran putih yang melayang turun pelan.
    ctx.fillStyle = 'rgba(255,255,250,0.85)';
    for (let i = 0; i < 60; i++) {
      const wob = Math.sin((frame + i * 13) * 0.05) * 12;
      const x = ((i * 173 + frame * 2) % 1360) - 40 + wob;
      const y = ((i * 229 + frame * 5) % 720);
      ctx.beginPath();
      ctx.arc(x, y, 2 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Kelopak sakura (senja): kelopak merah muda yang melayang turun pelan.
    ctx.fillStyle = 'rgba(232, 150, 150, 0.55)';
    for (let i = 0; i < 24; i++) {
      const wob = Math.sin((frame + i * 29) * 0.04) * 16;
      const x = ((i * 211 + frame * 2) % 1360) - 40 + wob;
      const y = ((i * 167 + frame * 3) % 720);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin((frame + i * 7) * 0.03) * 0.8);
      ctx.beginPath();
      ctx.ellipse(0, 0, 6, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}
