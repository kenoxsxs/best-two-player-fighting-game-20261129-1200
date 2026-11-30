// samurai.js — Karakter samurai TINTA DUEL: SUMI (ronin) dan AKA (samurai berzirah).
// Ditulis sendiri dari nol. Gaya sumi-e, palet krem/hitam/vermilion (+ sedikit emas
// untuk maedate/tsuba). Semua serangan memakai PEDANG — tidak ada pukulan.
// Rig: pelvis, torso, kepala, 2 lengan, 2 kaki, pedang di tangan. Sudut absolut:
// 0 = +x (kanan/maju), 90 = +y (bawah), -90 = atas. Ground y=0, karakter naik ke y negatif.
(function (global) {
  'use strict';
  var R = global.Rig;
  var Samurai = {};

  Samurai.PALETTE = {
    paper: '#f2e9d8',
    ink: '#1c1a17',
    inkSoft: '#3d3831',
    steel: '#2e2a24',
    vermilion: '#b83a26',
    vermilionDark: '#7e2415',
    vermilionLight: '#d95b3f',
    gold: '#a67c2e',
    ground: '#2b2620'
  };

  // ---------- definisi skeleton ----------
  // Panjang (px, tinggi total ~270) + lebar anggota (pangkal -> ujung).
  Samurai.DEFS = {
    sumi: {
      thigh: 70, shin: 66, torso: 84, neck: 20, headR: 23,
      upperArm: 52, forearm: 48, hand: 14, foot: 22,
      blade: 105, bladeW: 7, handle: 26,
      wThigh: [30, 20], wShin: [20, 13], wArmU: [22, 15], wArmF: [16, 11],
      shoulderW: 62, waistW: 30, hipW: 50, pelvisY: -136
    },
    aka: {
      thigh: 66, shin: 62, torso: 78, neck: 20, headR: 23,
      upperArm: 50, forearm: 46, hand: 14, foot: 22,
      blade: 125, bladeW: 11, handle: 32,
      wThigh: [42, 28], wShin: [28, 18], wArmU: [30, 20], wArmF: [22, 15],
      shoulderW: 88, waistW: 56, hipW: 66, pelvisY: -128
    }
  };

  // ---------- pose: bentuk ringkas -> bentuk penuh ----------
  // Ringkas: { ry, to, he, aF:[u,f], aB:[u,f], lF:[t,s], lB:[t,s], sw, gr, sh, sl, dr, wn, sc, dx }
  function norm(p) {
    return {
      rootX: p.dx || 0, rootY: p.ry,
      torso: p.to, head: p.he,
      armF: { u: p.aF[0], f: p.aF[1] },
      armB: { u: p.aB[0], f: p.aB[1] },
      legF: { t: p.lF[0], s: p.lF[1] },
      legB: { t: p.lB[0], s: p.lB[1] },
      sword: { ang: p.sw == null ? 0 : p.sw, grip: p.gr || 'F' },
      sheath: p.sh === true, sheathHalf: p.sh === 'half',
      slash: p.sl || null, swordDropped: p.dr || null, koEyes: p.ko === true,
      wind: p.wn || { x: -0.3, y: 0.1 },
      scale: p.sc || 1
    };
  }

  // ---------- pustaka pose ----------
  // SUMI — ronin ramping, iaido. AKA — samurai berzirah, odachi berat.
  Samurai.POSES = {
    sumi: {
      idle:    norm({ ry: -136, to: -92, he: -90, aF: [45, 70],  aB: [95, 108], lF: [82, 88],  lB: [98, 92],  sw: 0,  sh: true, wn: { x: -0.3, y: 0.1 } }),
      walkF:   norm({ ry: -134, to: -84, he: -86, aF: [60, 80],  aB: [85, 95],  lF: [55, 75],  lB: [115, 110], sw: 0,  sh: true, wn: { x: -0.8, y: 0.1 } }),
      walkB:   norm({ ry: -134, to: -96, he: -92, aF: [50, 75],  aB: [90, 100], lF: [100, 95], lB: [70, 80],  sw: 0,  sh: true, wn: { x: 0.6, y: 0.1 } }),
      jumpAnt: norm({ ry: -95,  to: -68, he: -72, aF: [130, 140], aB: [125, 135], lF: [35, 125], lB: [120, 140], sw: 0,  sh: true, wn: { x: -0.5, y: 0 } }),
      jumpPeak:norm({ ry: -142, to: -88, he: -86, aF: [-40, -20], aB: [-30, -10], lF: [48, 138], lB: [98, 150], sw: -35, sh: false, wn: { x: -1.2, y: 0.3 } }),
      crouch:  norm({ ry: -72,  to: -88, he: -85, aF: [60, 80],  aB: [100, 115], lF: [8, 98],   lB: [2, 92],   sw: 55, sh: false, wn: { x: -0.4, y: 0.1 } }),
      block:   norm({ ry: -132, to: -85, he: -88, aF: [10, -20], aB: [30, 0],   lF: [70, 85],  lB: [110, 100], sw: -50, gr: 'B', wn: { x: -0.3, y: 0.1 } }),
      light:   norm({ ry: -130, to: -75, he: -80, aF: [-5, 10],  aB: [80, 100], lF: [60, 80],  lB: [115, 105], sw: 15, gr: 'F', sl: { cx: 40, cy: -150, r: 110, a0: -45, a1: 45, th: 16 }, wn: { x: -1.0, y: 0 } }),
      heavy:   norm({ ry: -118, to: -100, he: -95, aF: [-105, -85], aB: [-90, -80], lF: [65, 80], lB: [120, 110], sw: -145, gr: 'B', wn: { x: -0.5, y: 0 } }),
      special: norm({ ry: -125, to: -70, he: -75, aF: [20, 40],  aB: [60, 80],  lF: [50, 70],  lB: [125, 115], sw: 5,  gr: 'F', sh: 'half', sl: { cx: 40, cy: -150, r: 110, a0: -30, a1: 50, th: 22 }, wn: { x: -1.5, y: 0 } }),
      hit:     norm({ ry: -128, to: -118, he: -135, aF: [60, 130], aB: [150, 160], lF: [100, 110], lB: [130, 115], sw: -50, gr: 'F', dx: -18, wn: { x: -1.2, y: 0 } }),
      ko:      norm({ ry: -28,  to: 178, he: 168, aF: [25, 0],  aB: [165, 10], lF: [14, 4],   lB: [15, 8],   sw: 0,  dr: { x: 170, y: -6, ang: -6 }, sc: 0.95, dx: 0, ko: true, wn: { x: 0, y: 0 } }),
      win:     norm({ ry: -136, to: -88, he: -82, aF: [30, 50],  aB: [70, 85],  lF: [80, 88],  lB: [100, 92],  sw: 60, gr: 'F', sl: { cx: 70, cy: -120, r: 85, a0: -20, a1: 60, th: 10, span: 20 }, wn: { x: -0.5, y: 0.1 } }),
      intro:   norm({ ry: -134, to: -85, he: -80, aF: [40, 60],  aB: [85, 95],  lF: [75, 85],  lB: [105, 95],  sw: 30, gr: 'F', wn: { x: -0.3, y: 0.1 } }),
      walkC1:  norm({ ry: -128, to: -80, he: -86, aF: [55, 75],  aB: [90, 100], lF: [42, 72],  lB: [132, 122], sw: 0,  sh: true, wn: { x: -0.8, y: 0.1 } }),
      walkC2:  norm({ ry: -146, to: -88, he: -87, aF: [45, 65],  aB: [95, 105], lF: [80, 92],  lB: [100, 88],  sw: 0,  sh: true, wn: { x: -0.8, y: 0.1 } }),
      walkC3:  norm({ ry: -128, to: -80, he: -86, aF: [90, 100], aB: [55, 75],  lF: [132, 122], lB: [42, 72],   sw: 0,  sh: true, wn: { x: -0.8, y: 0.1 } }),
      walkC4:  norm({ ry: -146, to: -88, he: -87, aF: [95, 105], aB: [45, 65],  lF: [100, 88],  lB: [80, 92],   sw: 0,  sh: true, wn: { x: -0.8, y: 0.1 } }),
      lowSlash:norm({ ry: -75,  to: -80, he: -80, aF: [20, 35],  aB: [70, 90],  lF: [8, 98],   lB: [2, 92],   sw: 5,  gr: 'F', sl: { cx: 60, cy: -60, r: 110, a0: -20, a1: 40, th: 16 }, wn: { x: -0.8, y: 0 } }),
      airSlash:norm({ ry: -145, to: -80, he: -82, aF: [30, 50],  aB: [-30, -10], lF: [45, 130], lB: [95, 145],  sw: 55, gr: 'F', sl: { cx: 40, cy: -140, r: 120, a0: -40, a1: 60, th: 14 }, wn: { x: -1.0, y: 0.2 } }),
      heavyStrike: norm({ ry: -128, to: -70, he: -78, aF: [-5, 15], aB: [60, 80], lF: [60, 80], lB: [115, 105], sw: 25, gr: 'F', sl: { cx: 60, cy: -140, r: 115, a0: -50, a1: 40, th: 20 }, wn: { x: -1.0, y: 0 } }),
      specialStrike: norm({ ry: -128, to: -60, he: -70, aF: [10, 25], aB: [50, 70], lF: [45, 65], lB: [120, 110], sw: 30, gr: 'F', sl: { cx: 70, cy: -150, r: 120, a0: -40, a1: 50, th: 24 }, wn: { x: -1.2, y: 0 } }),
      recover: norm({ ry: -126, to: -80, he: -78, aF: [30, 60],  aB: [70, 90],  lF: [60, 80],  lB: [115, 105], sw: 45, gr: 'F', wn: { x: -0.5, y: 0 } }),
      land:    norm({ ry: -76,  to: -70, he: -75, aF: [120, 140], aB: [60, 80],  lF: [10, 100], lB: [5, 95],    sw: -25, gr: 'F', wn: { x: -0.5, y: 0 } }),
      seiza:   norm({ ry: -50,  to: -82, he: -58, aF: [75, 95],  aB: [80, 100], lF: [25, 175], lB: [30, 180],  sw: 0,  dr: { x: -130, y: -4, ang: 186 }, wn: { x: -0.2, y: 0.1 } })
    },
    aka: {
      idle:    norm({ ry: -128, to: -90, he: -88, aF: [50, 70],  aB: [95, 105], lF: [80, 86],  lB: [100, 94],  sw: 55, gr: 'F', wn: { x: -0.3, y: 0.1 } }),
      walkF:   norm({ ry: -126, to: -82, he: -85, aF: [55, 75],  aB: [90, 100], lF: [58, 78],  lB: [112, 108], sw: 50, gr: 'F', wn: { x: -0.8, y: 0.1 } }),
      walkB:   norm({ ry: -126, to: -94, he: -90, aF: [50, 70],  aB: [90, 100], lF: [98, 92],  lB: [72, 82],  sw: 55, gr: 'F', wn: { x: 0.6, y: 0.1 } }),
      jumpAnt: norm({ ry: -90,  to: -66, he: -70, aF: [125, 135], aB: [120, 130], lF: [38, 122], lB: [118, 138], sw: 40, gr: 'F', wn: { x: -0.5, y: 0 } }),
      jumpPeak:norm({ ry: -138, to: -86, he: -84, aF: [-45, -25], aB: [-30, -10], lF: [50, 138], lB: [100, 150], sw: -35, gr: 'F', wn: { x: -1.2, y: 0.3 } }),
      crouch:  norm({ ry: -70,  to: -86, he: -83, aF: [55, 75],  aB: [95, 110], lF: [8, 98],   lB: [2, 92],   sw: 50, gr: 'F', wn: { x: -0.4, y: 0.1 } }),
      block:   norm({ ry: -124, to: -83, he: -86, aF: [15, -15], aB: [35, 5],   lF: [68, 82],  lB: [112, 102], sw: -50, gr: 'B', wn: { x: -0.3, y: 0.1 } }),
      light:   norm({ ry: -124, to: -72, he: -78, aF: [0, 15],   aB: [20, 35],  lF: [58, 78],  lB: [118, 108], sw: 12, gr: 'B', sl: { cx: 45, cy: -140, r: 105, a0: -40, a1: 40, th: 18 }, wn: { x: -1.0, y: 0 } }),
      heavy:   norm({ ry: -114, to: -102, he: -96, aF: [-108, -88], aB: [-92, -82], lF: [62, 78], lB: [122, 112], sw: -145, gr: 'B', wn: { x: -0.5, y: 0 } }),
      special: norm({ ry: -120, to: -78, he: -82, aF: [-110, -90], aB: [-90, -80], lF: [55, 75],  lB: [120, 110], sw: -95, gr: 'B', sl: { cx: 55, cy: -80, r: 100, a0: -90, a1: 10, th: 24 }, wn: { x: -1.2, y: 0 } }),
      hit:     norm({ ry: -120, to: -120, he: -138, aF: [65, 130], aB: [150, 160], lF: [98, 108], lB: [128, 112], sw: -50, gr: 'F', dx: -18, wn: { x: -1.2, y: 0 } }),
      ko:      norm({ ry: -28,  to: 178, he: 172, aF: [25, 0],  aB: [165, 10], lF: [14, 4],   lB: [15, 8],   sw: 0,  dr: { x: 170, y: -6, ang: -6 }, sc: 0.95, dx: 0, ko: true, wn: { x: 0, y: 0 } }),
      win:     norm({ ry: -128, to: -86, he: -80, aF: [25, 45],  aB: [65, 80],  lF: [78, 86],  lB: [102, 94],  sw: 55, gr: 'F', sl: { cx: 70, cy: -110, r: 85, a0: -15, a1: 55, th: 12, span: 20 }, wn: { x: -0.5, y: 0.1 } }),
      intro:   norm({ ry: -126, to: -83, he: -78, aF: [38, 58],  aB: [82, 92],  lF: [72, 82],  lB: [108, 96],  sw: 28, gr: 'F', wn: { x: -0.3, y: 0.1 } }),
      walkC1:  norm({ ry: -128, to: -80, he: -85, aF: [55, 75],  aB: [90, 100], lF: [42, 72],  lB: [132, 122], sw: 50, gr: 'F', wn: { x: -0.8, y: 0.1 } }),
      walkC2:  norm({ ry: -146, to: -88, he: -85, aF: [45, 65],  aB: [95, 105], lF: [80, 92],  lB: [100, 88],  sw: 50, gr: 'F', wn: { x: -0.8, y: 0.1 } }),
      walkC3:  norm({ ry: -128, to: -80, he: -85, aF: [90, 100], aB: [55, 75],  lF: [132, 122], lB: [42, 72],   sw: 50, gr: 'F', wn: { x: -0.8, y: 0.1 } }),
      walkC4:  norm({ ry: -146, to: -88, he: -85, aF: [95, 105], aB: [45, 65],  lF: [100, 88],  lB: [80, 92],   sw: 50, gr: 'F', wn: { x: -0.8, y: 0.1 } }),
      lowSlash:norm({ ry: -72,  to: -78, he: -80, aF: [20, 35],  aB: [70, 90],  lF: [8, 98],   lB: [2, 92],   sw: 5,  gr: 'F', sl: { cx: 60, cy: -60, r: 110, a0: -20, a1: 40, th: 16 }, wn: { x: -0.8, y: 0 } }),
      airSlash:norm({ ry: -140, to: -78, he: -80, aF: [30, 50],  aB: [-30, -10], lF: [45, 130], lB: [95, 145],  sw: 55, gr: 'F', sl: { cx: 40, cy: -140, r: 120, a0: -40, a1: 60, th: 14 }, wn: { x: -1.0, y: 0.2 } }),
      heavyStrike: norm({ ry: -122, to: -68, he: -76, aF: [-5, 15], aB: [60, 80], lF: [58, 78], lB: [118, 108], sw: 25, gr: 'B', sl: { cx: 60, cy: -140, r: 115, a0: -50, a1: 40, th: 20 }, wn: { x: -1.0, y: 0 } }),
      specialStrike: norm({ ry: -122, to: -65, he: -75, aF: [40, 60], aB: [70, 85], lF: [50, 70], lB: [120, 110], sw: 75, gr: 'B', sl: { cx: 80, cy: -100, r: 130, a0: -80, a1: 20, th: 26 }, wn: { x: -1.2, y: 0 } }),
      recover: norm({ ry: -120, to: -78, he: -76, aF: [35, 60],  aB: [70, 90],  lF: [58, 78],  lB: [112, 102], sw: 40, gr: 'F', wn: { x: -0.5, y: 0 } }),
      land:    norm({ ry: -74,  to: -68, he: -73, aF: [120, 140], aB: [60, 80],  lF: [10, 100], lB: [5, 95],    sw: -25, gr: 'F', wn: { x: -0.5, y: 0 } }),
      seiza:   norm({ ry: -50,  to: -82, he: -58, aF: [75, 95],  aB: [80, 100], lF: [25, 175], lB: [30, 180],  sw: 0,  dr: { x: -130, y: -4, ang: 186 }, wn: { x: -0.2, y: 0.1 } })
    }
  };

  Samurai.POSE_ORDER = ['idle', 'walkF', 'walkB', 'jumpAnt', 'jumpPeak', 'crouch', 'block', 'light', 'heavy', 'special', 'hit', 'ko', 'win', 'intro'];
  Samurai.SHEET_ORDER = ['idle', 'walkF', 'walkB', 'jumpAnt', 'jumpPeak', 'crouch', 'block', 'light', 'heavy', 'special', 'hit', 'ko', 'win', 'intro', 'walkC1', 'walkC2', 'walkC3', 'walkC4'];
  Samurai.POSE_LABELS = {
    idle: 'IDLE', walkF: 'JALAN MAJU', walkB: 'JALAN MUNDUR', jumpAnt: 'LOMPAT (AWAL)',
    jumpPeak: 'LOMPAT (PUNCAK)', crouch: 'JONGKOK', block: 'BLOK (MENANGKIS)',
    light: 'TEBAS RINGAN', heavy: 'TEBAS KUAT', special: 'JURUS SPESIAL',
    hit: 'KENA', ko: 'K.O.', win: 'MENANG (CHIBURI)', intro: 'PEMBUKA RONDE',
    walkC1: 'SIKLUS JALAN 1', walkC2: 'SIKLUS JALAN 2', walkC3: 'SIKLUS JALAN 3', walkC4: 'SIKLUS JALAN 4',
    lowSlash: 'TEBAS RENDAH', airSlash: 'TEBAS UDARA', heavyStrike: 'TEBAS KUAT (KENA)',
    recover: 'PULIH (SETELAH TEBAS)', land: 'MENDARAT (JONGKOK)', seiza: 'SEIZA (BERLUTUT)'
  };

  // ---------- helper gambar lokal ----------
  // Bentuk torso (kimono / do) di antara pelvis dan chest, DENGAN PINGGANG
  // yang menyempit (t=0.62) supaya badan terbaca sebagai manusia, bukan kotak.
  function torsoShape(ctx, pelvis, chest, wTop, wWaist, wBot, color, seed) {
    var dx = chest.x - pelvis.x, dy = chest.y - pelvis.y;
    var len = Math.hypot(dx, dy) || 1;
    var nx = -dy / len, ny = dx / len;
    function along(t) {
      return { x: R.lerp(chest.x, pelvis.x, t), y: R.lerp(chest.y, pelvis.y, t) };
    }
    function off(p, w, s) { return { x: p.x + nx * w / 2 * s, y: p.y + ny * w / 2 * s }; }
    var p0 = along(0), p1 = along(0.62), p2 = along(1);
    var wob = (R.hash01(seed || 'torso') - 0.5) * 5;
    var L0 = off(p0, wTop, 1), L1 = off(p1, wWaist, 1), L2 = off(p2, wBot, 1);
    var R0 = off(p0, wTop, -1), R1 = off(p1, wWaist, -1), R2 = off(p2, wBot, -1);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(L0.x, L0.y);
    ctx.quadraticCurveTo(L1.x + nx * wob, L1.y + ny * wob, L2.x, L2.y);
    ctx.lineTo(R2.x, R2.y);
    ctx.quadraticCurveTo(R1.x - nx * wob, R1.y - ny * wob, R0.x, R0.y);
    ctx.closePath();
    ctx.fill();
  }

  // Panel hakama: mengikuti segmen kaki (pelvis->lutut->pergelangan), melebar.
  function hakamaPanel(ctx, pelvis, knee, ankle, wTop, wMid, wBot, color, seed) {
    R.taperedLimb(ctx, pelvis.x, pelvis.y, knee.x, knee.y, wTop, wMid, color, seed + 'a');
    R.taperedLimb(ctx, knee.x, knee.y, ankle.x, ankle.y, wMid, wBot, color, seed + 'b');
  }

  // Kaki (tabi): bentuk kecil mengarah ke depan dari pergelangan.
  // Ujung kaki selalu mengarah ke depan (horizontal) saat betis tegak —
  // pergelangan menekuk supaya telapak menapak tanah, bukan mengikuti betis.
  function footShape(ctx, ankle, angDeg, len, w, color) {
    var toeAng = (angDeg > 40 && angDeg < 140) ? 10 : angDeg;
    var a = R.rad(toeAng);
    var tx = ankle.x + Math.cos(a) * len, ty = ankle.y + Math.sin(a) * len;
    R.taperedLimb(ctx, ankle.x, ankle.y, tx, ty, w, w * 0.45, color, 'foot');
  }

  // Pedang dari tangan sepanjang sudut. Mengembalikan posisi pommel + ujung.
  function drawSword(ctx, hand, angDeg, def, pal, seed) {
    var a = R.rad(angDeg);
    var dir = { x: Math.cos(a), y: Math.sin(a) };
    var perp = { x: -dir.y, y: dir.x };
    var curve = def.blade * 0.07;
    var mid = { x: hand.x + dir.x * def.blade * 0.55 + perp.x * curve * 0.45, y: hand.y + dir.y * def.blade * 0.55 + perp.y * curve * 0.45 };
    var tip = { x: hand.x + dir.x * def.blade + perp.x * curve, y: hand.y + dir.y * def.blade + perp.y * curve };
    // Bilah: baja gelap, meruncing, sedikit melengkung.
    R.brushStroke(ctx, [hand, mid, tip], def.bladeW, 2, pal.steel, seed + 'blade');
    // Garis tepi tajam (hamon): garis krem tipis di sisi potong.
    ctx.strokeStyle = pal.paper;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(hand.x + perp.x * (def.bladeW / 2 - 1), hand.y + perp.y * (def.bladeW / 2 - 1));
    ctx.quadraticCurveTo(mid.x + perp.x * 1.2, mid.y + perp.y * 1.2, tip.x, tip.y);
    ctx.stroke();
    // Tsuba: cakram kecil di tangan.
    ctx.save();
    ctx.translate(hand.x, hand.y);
    ctx.rotate(a);
    ctx.fillStyle = pal.ink;
    ctx.beginPath(); ctx.ellipse(0, 0, 7, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = pal.gold; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(0, 0, 7, 11, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    // Tsuka (gagang): dari tangan ke belakang sepanjang sudut.
    var pommel = { x: hand.x - dir.x * def.handle, y: hand.y - dir.y * def.handle };
    R.taperedLimb(ctx, hand.x, hand.y, pommel.x, pommel.y, 9, 7, pal.ink, seed + 'tsuka');
    // Lilitan gagang: 3 garis diagonal.
    ctx.strokeStyle = pal.inkSoft;
    ctx.lineWidth = 1.2;
    for (var i = 1; i <= 3; i++) {
      var t = i / 4;
      var px = R.lerp(hand.x, pommel.x, t), py = R.lerp(hand.y, pommel.y, t);
      ctx.beginPath();
      ctx.moveTo(px - perp.x * 4, py - perp.y * 4);
      ctx.lineTo(px + perp.x * 4, py + perp.y * 4);
      ctx.stroke();
    }
    return { pommel: pommel, tip: tip, mid: mid };
  }

  // Sarung (saya) di pinggul, mengarah ke belakang-bawah. Dibuat JELAS
  // sebagai sarung: badan lebar, mulut (koiguchi) berlapis vermilion,
  // dan tali sageo — bukan garis tipis yang bisa disangka goresan di kaki.
  function drawSaya(ctx, hip, angDeg, def, pal, seed) {
    var a = R.rad(angDeg);
    var dir = { x: Math.cos(a), y: Math.sin(a) };
    var perp = { x: -dir.y, y: dir.x };
    var len = def.blade * 0.98;
    var mid = { x: hip.x + dir.x * len * 0.5 + perp.x * len * 0.03, y: hip.y + dir.y * len * 0.5 + perp.y * len * 0.03 };
    var tip = { x: hip.x + dir.x * len + perp.x * len * 0.07, y: hip.y + dir.y * len + perp.y * len * 0.07 };
    R.brushStroke(ctx, [hip, mid, tip], 15, 7, pal.ink, seed + 'saya');
    // Koiguchi: mulut sarung berlapis vermilion gelap di ujung pinggul.
    var mouth = { x: hip.x + dir.x * 10, y: hip.y + dir.y * 10 };
    R.brushStroke(ctx, [hip, mouth], 17, 15, pal.vermilionDark, seed + 'koiguchi');
    // Sageo: tali merah yang melingkar di dekat mulut sarung.
    ctx.strokeStyle = pal.vermilion;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(hip.x + perp.x * 6, hip.y + perp.y * 6, 9, 0, Math.PI * 1.6);
    ctx.stroke();
    return { mouth: hip, tip: tip };
  }

  // ---------- kepala ----------
  function drawHeadSumi(ctx, J, pose, pal, def, seed) {
    var h = J.head;
    // Leher.
    R.taperedLimb(ctx, J.neck.x, J.neck.y, h.x, h.y, 15, 17, pal.ink, seed + 'neck');
    // Kepala: oval tinta.
    ctx.fillStyle = pal.ink;
    ctx.beginPath();
    ctx.ellipse(h.x, h.y, def.headR * 0.95, def.headR * 1.08, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wajah profil BESAR (krem pucat) di sisi depan (+x = arah hadap):
    // dahi, hidung, bibir, dagu — harus terbaca di 300 px.
    ctx.fillStyle = pal.paper;
    ctx.beginPath();
    ctx.moveTo(h.x + 4, h.y - 18);
    ctx.quadraticCurveTo(h.x + 22, h.y - 14, h.x + 24, h.y - 2);
    ctx.quadraticCurveTo(h.x + 25, h.y + 4, h.x + 20, h.y + 10);
    ctx.quadraticCurveTo(h.x + 14, h.y + 16, h.x + 6, h.y + 15);
    ctx.quadraticCurveTo(h.x + 2, h.y, h.x + 4, h.y - 18);
    ctx.fill();
    // Alis: goresan tebal di atas mata.
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(h.x + 11, h.y - 9);
    ctx.lineTo(h.x + 19, h.y - 8);
    ctx.stroke();
    // Mata: almond gelap + kilau kecil. K.O.: mata X.
    if (pose.koEyes) {
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(h.x + 11, h.y - 6); ctx.lineTo(h.x + 19, h.y + 2);
      ctx.moveTo(h.x + 19, h.y - 6); ctx.lineTo(h.x + 11, h.y + 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = pal.ink;
      ctx.beginPath();
      ctx.ellipse(h.x + 15, h.y - 2, 4.2, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.paper;
      ctx.beginPath();
      ctx.arc(h.x + 16, h.y - 3, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Hachimaki: pita merah tebal melintang di dahi + simpul + 2 ekor berkibar.
    ctx.strokeStyle = pal.vermilion;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(h.x - 20, h.y - 12);
    ctx.quadraticCurveTo(h.x, h.y - 15, h.x + 21, h.y - 13);
    ctx.stroke();
    var knot = { x: h.x - 21, y: h.y - 12 };
    ctx.fillStyle = pal.vermilion;
    ctx.beginPath();
    ctx.ellipse(knot.x, knot.y, 5, 4, 0.4, 0, Math.PI * 2);
    ctx.fill();
    var ch1 = new R.Chain(knot.x - 2, knot.y + 2, 5, 7, 0.5, pose.wind.x * 2.2, pose.wind.y * 0.5);
    ch1.step(26);
    ch1.draw(ctx, 6, 2, pal.vermilion);
    var ch2 = new R.Chain(knot.x + 1, knot.y + 4, 4, 7, 0.5, pose.wind.x * 1.8, pose.wind.y * 0.8);
    ch2.step(26);
    ch2.draw(ctx, 5, 2, pal.vermilionDark);
    // Chonmage: sanggul jelas di atas + ekor rambut (rantai verlet).
    var top = { x: h.x - 2, y: h.y - 23 };
    ctx.fillStyle = pal.ink;
    ctx.beginPath();
    ctx.ellipse(top.x, top.y, 13, 8, -0.4, 0, Math.PI * 2);
    ctx.fill();
    var chain = new R.Chain(top.x - 4, top.y + 2, 5, 7, 0.5, pose.wind.x * 2.2, pose.wind.y * 0.5);
    chain.step(26);
    chain.draw(ctx, 8, 2, pal.ink);
    return top;
  }

  function drawHeadAka(ctx, J, pose, pal, seed) {
    var h = J.head;
    // Leher (berzirah: leher gelap).
    R.taperedLimb(ctx, J.neck.x, J.neck.y, h.x, h.y, 17, 19, pal.ink, seed + 'neck');
    // Kabuto: mangkuk BULAT (hemisfer penuh) — bukan topi tricorn.
    ctx.fillStyle = pal.steel;
    ctx.beginPath();
    ctx.ellipse(h.x, h.y - 4, 30, 27, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    // Tehen: titik emas di puncak mangkuk.
    ctx.fillStyle = pal.gold;
    ctx.beginPath();
    ctx.arc(h.x, h.y - 31, 3, 0, Math.PI * 2);
    ctx.fill();
    // Trim vermilion di tepi mangkuk.
    ctx.strokeStyle = pal.vermilion;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(h.x, h.y - 4, 30, 27, 0, Math.PI * 1.02, Math.PI * 1.98);
    ctx.stroke();
    // Shikoro: 4 lempeng MELEBAR ke bawah-belakang (seperti rok pelindung).
    ctx.fillStyle = pal.steel;
    for (var i = 0; i < 4; i++) {
      var bx = h.x - 26 - i * 2, by = h.y - 6 + i * 9;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx - 18 - i * 2, by + 10, bx - 10 - i * 2, by + 22);
      ctx.quadraticCurveTo(bx + 8, by + 16, bx + 5, by + 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.vermilion;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(bx - 2, by + 4);
      ctx.quadraticCurveTo(bx - 12, by + 12, bx - 8, by + 20);
      ctx.stroke();
    }
    // Maedate: bulan sabit TIPIS menjulang dari dahi — LEBAR dan jelas
    // melengkung (bukan tanduk): radius 20, potongan dalam lebih dalam.
    var mx = h.x + 12, my = h.y - 38;
    ctx.fillStyle = pal.vermilion;
    ctx.beginPath();
    ctx.arc(mx, my, 20, Math.PI * 0.1, Math.PI * 1.4);
    ctx.arc(mx + 9, my - 3, 17, Math.PI * 1.35, Math.PI * 0.15, true);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = pal.gold;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(mx, my, 20, Math.PI * 0.1, Math.PI * 1.4);
    ctx.stroke();
    // Menpo: topeng wajah gelap + celah mata krem BESAR (K.O.: mata X).
    // Menpo 15x12 (bukan 13x11) + celah 12x4 supaya wajah terbaca di
    // 300 px — sebelumnya wajah tenggelam di helm gelap.
    ctx.fillStyle = pal.ink;
    ctx.beginPath();
    ctx.ellipse(h.x + 6, h.y + 10, 15, 12, 0.15, 0, Math.PI * 2);
    ctx.fill();
    if (pose.koEyes) {
      ctx.strokeStyle = pal.paper;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(h.x + 10, h.y + 2); ctx.lineTo(h.x + 18, h.y + 10);
      ctx.moveTo(h.x + 18, h.y + 2); ctx.lineTo(h.x + 10, h.y + 10);
      ctx.stroke();
    } else {
      ctx.fillStyle = pal.paper;
      ctx.fillRect(h.x + 6, h.y + 0, 12, 4);
      ctx.fillRect(h.x + 6, h.y + 6, 12, 4);
    }
    return h;
  }

  // ---------- gambar karakter ----------
  // ctx: canvas 2D. charId: 'sumi' | 'aka'. pose: pose penuh (hasil norm).
  // opts: { x, y, flip, scale, seed } — (x,y) = posisi ground di bawah pelvis.
  Samurai.draw = function (ctx, charId, pose, opts) {
    opts = opts || {};
    // Pertahanan: pose hasil lerp atau pose parsial mungkin kehilangan
    // field opsional (wind). Render TIDAK BOLEH membunuh game loop —
    // normalisasi di sini supaya draw tidak pernah throw karena field hilang.
    if (!pose.wind) pose = Object.assign({}, pose, { wind: { x: 0, y: 0 } });
    var pal = Samurai.PALETTE;
    var def = Samurai.DEFS[charId];
    var seed = (opts.seed || charId) + ':' + (opts.poseName || 'pose');
    var mainColor = charId === 'sumi' ? pal.ink : pal.vermilion;
    var darkColor = charId === 'sumi' ? pal.ink : pal.vermilionDark;

    ctx.save();
    ctx.translate(opts.x || 0, opts.y || 0);
    if (opts.flip) ctx.scale(-1, 1);
    var sc = (opts.scale || 1) * (pose.scale || 1);
    ctx.scale(sc, sc);

    var J = R.computeJoints(pose, def);

    // Bayangan lantai: SELALU menempel di lantai (y = airH dalam ruang
    // lokal, yaitu FIGHT.groundY di layar) — TIDAK PERNAH melayang
    // bersama petarung saat lompat. Mengecil + memudar seiring tinggi.
    var airH = opts.airH || 0;
    var heightF = R.clamp((airH - 40) / 140, 0, 1);
    var shW = 95 - heightF * 45, shA = 0.38 - heightF * 0.18;
    if (pose.torso > 150 || pose.torso < -150) { shW = 150; shA = 0.28; } // K.O.: bayangan panjang
    ctx.fillStyle = 'rgba(20,16,12,' + shA.toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(J.pelvis.x + 10, airH, shW, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Haori mengembang di belakang (pose K.O. saja): kain tergeletak
    // DATAR di tanah di belakang torso — pita rendah warna inkSoft yang
    // mengintip di bawah badan, bukan panel segitiga yang berdiri
    // seperti sayap.
    if (opts.poseName === 'ko') {
      ctx.fillStyle = pal.inkSoft;
      ctx.beginPath();
      ctx.ellipse(J.pelvis.x - 20, -5, 100, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // --- Kaki belakang ---
    var legB = J.legB, legF = J.legF;
    if (charId === 'sumi') {
      hakamaPanel(ctx, J.pelvis, legB.knee, legB.ankle, 32, 26, 20, pal.inkSoft, seed + 'hakB');
    } else {
      R.taperedLimb(ctx, J.pelvis.x, J.pelvis.y, legB.knee.x, legB.knee.y, def.wThigh[0], def.wThigh[1], pal.ink, seed + 'thB');
      R.taperedLimb(ctx, legB.knee.x, legB.knee.y, legB.ankle.x, legB.ankle.y, def.wShin[0] + 4, def.wShin[1] + 3, pal.vermilion, seed + 'shB');
    }
    footShape(ctx, legB.ankle, pose.legB.s, def.foot, 10, pal.ink);
    // --- Lengan belakang ---
    var armB = J.armB;
    if (charId === 'sumi') {
      R.taperedLimb(ctx, armB.shoulder.x, armB.shoulder.y, armB.elbow.x, armB.elbow.y, 26, 20, pal.ink, seed + 'slB');
    } else {
      R.taperedLimb(ctx, armB.shoulder.x, armB.shoulder.y, armB.elbow.x, armB.elbow.y, def.wArmU[0], def.wArmU[1], pal.vermilion, seed + 'armB');
    }
    R.taperedLimb(ctx, armB.elbow.x, armB.elbow.y, armB.hand.x, armB.hand.y, def.wArmF[0], def.wArmF[1], charId === 'sumi' ? pal.inkSoft : pal.ink, seed + 'foB');

    // --- Saya (pedang tersarung) ---
    if (pose.sheath || pose.sheathHalf) {
      var hipPt = { x: J.pelvis.x - 14, y: J.pelvis.y + 6 };
      drawSaya(ctx, hipPt, pose.sheathHalf ? -25 : -135, def, pal, seed);
    }

    // --- Kusazuri (AKA): lempeng gantung di pinggang, menutupi paha ---
    // Pelat vermilion (lak), trim gelap.
    if (charId === 'aka') {
      ctx.fillStyle = pal.vermilion;
      for (var k = 0; k < 4; k++) {
        var kx = J.pelvis.x - 26 + k * 17, ky = J.pelvis.y + 2;
        ctx.beginPath();
        ctx.moveTo(kx, ky);
        ctx.lineTo(kx + 15, ky + 2);
        ctx.lineTo(kx + 12, ky + 42 - k * 2);
        ctx.quadraticCurveTo(kx + 7, ky + 48 - k * 2, kx + 2, ky + 42 - k * 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(kx + 1, ky + 8);
        ctx.lineTo(kx + 14, ky + 10);
        ctx.stroke();
      }
    }

    // --- Torso ---
    if (charId === 'sumi') {
      torsoShape(ctx, J.pelvis, J.chest, def.shoulderW, def.waistW, def.hipW, pal.ink, seed + 'torso');
      // Panel depan kimono (lebih terang) supaya torso punya dua nada, bukan satu lempeng.
      (function () {
        var dx = J.chest.x - J.pelvis.x, dy = J.chest.y - J.pelvis.y;
        var len = Math.hypot(dx, dy) || 1;
        var nx = -dy / len, ny = dx / len;
        var top = { x: J.chest.x + nx * 8, y: J.chest.y + ny * 8 };
        var bot = { x: J.pelvis.x + nx * 6, y: J.pelvis.y + ny * 6 };
        R.taperedLimb(ctx, top.x, top.y, bot.x, bot.y, 22, 16, pal.inkSoft, seed + 'panel');
        ctx.strokeStyle = 'rgba(242,233,216,0.6)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(top.x + nx * 11, top.y + ny * 11);
        ctx.lineTo(bot.x + nx * 8, bot.y + ny * 8);
        ctx.stroke();
      })();
      // Kerah V kimono: dua lipatan + garis jubah dalam krem.
      ctx.fillStyle = pal.inkSoft;
      ctx.beginPath();
      ctx.moveTo(J.chest.x - 12, J.chest.y + 4);
      ctx.lineTo(J.chest.x + 14, J.chest.y - 2);
      ctx.lineTo(J.chest.x + 2, J.chest.y + 26);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.paper;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(J.chest.x - 10, J.chest.y + 6);
      ctx.lineTo(J.chest.x + 2, J.chest.y + 26);
      ctx.stroke();
      // Dry-brush: goresan terang di torso.
      ctx.strokeStyle = 'rgba(242,233,216,0.16)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(J.chest.x - 18, J.chest.y + 12);
      ctx.quadraticCurveTo(J.pelvis.x - 14, (J.chest.y + J.pelvis.y) / 2, J.pelvis.x - 10, J.pelvis.y - 6);
      ctx.stroke();
      // Obi + simpul + ujung sash (rantai).
      var obiY = (J.chest.y + J.pelvis.y) / 2 + 12;
      ctx.fillStyle = pal.inkSoft;
      ctx.fillRect(J.pelvis.x - 24, obiY - 6, 48, 13);
      ctx.fillStyle = pal.vermilion;
      ctx.fillRect(J.pelvis.x - 24, obiY - 6, 48, 2.5);
      // Simpul obi di belakang + 2 ujung sash berkibar.
      var knot = { x: J.pelvis.x - 26, y: obiY };
      ctx.fillStyle = pal.ink;
      ctx.beginPath();
      ctx.ellipse(knot.x, knot.y, 7, 5, 0.4, 0, Math.PI * 2);
      ctx.fill();
      var ch1 = new R.Chain(knot.x - 2, knot.y + 2, 5, 8, 0.5, pose.wind.x * 2.4, pose.wind.y * 0.6);
      ch1.step(26);
      ch1.draw(ctx, 7, 2, pal.ink);
      var ch2 = new R.Chain(knot.x + 2, knot.y + 4, 4, 8, 0.5, pose.wind.x * 1.8, pose.wind.y * 0.8);
      ch2.step(26);
      ch2.draw(ctx, 6, 2, pal.inkSoft);
      // Haori: 2 panel terbuka di depan torso, tepi compang-camping.
      // DILEWATI untuk pose K.O. dan seiza: saat tubuh rebah/berlutut,
      // panel ini berdiri seperti sayap (K.O.) atau papan di depan dada
      // (seiza) — siluet rebah/berlutut harus bersih tanpa panel itu.
      if (opts.poseName !== 'ko' && opts.poseName !== 'seiza') {
      var hTop = { x: J.chest.x - 4, y: J.chest.y + 6 };
      var hBot = { x: J.pelvis.x - 6, y: J.pelvis.y + 34 };
      ctx.fillStyle = pal.inkSoft;
      ctx.beginPath();
      ctx.moveTo(hTop.x - 20, hTop.y);
      ctx.lineTo(hTop.x + 6, hTop.y + 4);
      ctx.lineTo(hBot.x + 10, hBot.y);
      ctx.lineTo(hBot.x + 4, hBot.y + 9);
      ctx.lineTo(hBot.x - 2, hBot.y + 2);
      ctx.lineTo(hBot.x - 10, hBot.y + 8);
      ctx.lineTo(hBot.x - 16, hBot.y - 2);
      ctx.closePath();
      ctx.fill();
      // Tepi haori: garis krem tipis supaya panel terpisah dari torso.
      ctx.strokeStyle = 'rgba(242,233,216,0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(hTop.x + 6, hTop.y + 4);
      ctx.lineTo(hBot.x + 10, hBot.y);
      ctx.stroke();
      }
    } else {
      // Do (zirah dada): pelat VERMILION (lak) + lames + tali gelap.
      torsoShape(ctx, J.pelvis, J.chest, def.shoulderW, def.waistW, def.hipW, pal.vermilion, seed + 'torso');
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 2;
      for (var l = 1; l <= 3; l++) {
        var ty = R.lerp(J.chest.y + 14, J.pelvis.y - 4, l / 4);
        ctx.beginPath();
        ctx.moveTo(J.pelvis.x - 34, ty);
        ctx.quadraticCurveTo(J.pelvis.x, ty + 5, J.pelvis.x + 34, ty);
        ctx.stroke();
      }
      // Tali zirah vertikal (odoshi) — gelap.
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 1.6;
      for (var c = -1; c <= 1; c++) {
        ctx.beginPath();
        ctx.moveTo(J.pelvis.x + c * 16, J.chest.y + 10);
        ctx.lineTo(J.pelvis.x + c * 14, J.pelvis.y - 4);
        ctx.stroke();
      }
      // Tali zirah berkibar (rantai pendek).
      var chA = new R.Chain(J.pelvis.x + 20, J.pelvis.y - 10, 3, 7, 0.5, pose.wind.x * 2, pose.wind.y * 0.5);
      chA.step(22);
      chA.draw(ctx, 5, 2, pal.ink);
      // Sode: pelindung bahu besar (2 lempeng) — vermilion, trim gelap.
      ctx.fillStyle = pal.vermilion;
      ctx.beginPath();
      ctx.moveTo(J.shoulder.x - 8, J.shoulder.y - 16);
      ctx.quadraticCurveTo(J.shoulder.x + 34, J.shoulder.y - 22, J.shoulder.x + 40, J.shoulder.y + 6);
      ctx.quadraticCurveTo(J.shoulder.x + 30, J.shoulder.y + 22, J.shoulder.x - 2, J.shoulder.y + 14);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(J.shoulder.x - 6, J.shoulder.y - 12);
      ctx.quadraticCurveTo(J.shoulder.x + 30, J.shoulder.y - 18, J.shoulder.x + 36, J.shoulder.y + 4);
      ctx.stroke();
    }

    // --- Kepala ---
    if (charId === 'sumi') drawHeadSumi(ctx, J, pose, pal, def, seed);
    else drawHeadAka(ctx, J, pose, pal, seed);

    // --- Kaki depan ---
    if (charId === 'sumi') {
      hakamaPanel(ctx, J.pelvis, legF.knee, legF.ankle, 34, 27, 21, pal.ink, seed + 'hakF');
      // Lipatan hakama: 2 garis vertikal.
      ctx.strokeStyle = pal.inkSoft;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(J.pelvis.x + 6, J.pelvis.y + 2);
      ctx.lineTo(legF.knee.x + 4, legF.knee.y);
      ctx.lineTo(legF.ankle.x + 3, legF.ankle.y - 2);
      ctx.stroke();
      // Celah antar kaki: garis krem tipis supaya kedua kaki tidak menyatu.
      var midAnk = { x: (legF.ankle.x + legB.ankle.x) / 2, y: (legF.ankle.y + legB.ankle.y) / 2 };
      ctx.strokeStyle = 'rgba(242,233,216,0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(J.pelvis.x + 2, J.pelvis.y + 6);
      ctx.lineTo(midAnk.x, midAnk.y - 2);
      ctx.stroke();
    } else {
      R.taperedLimb(ctx, J.pelvis.x, J.pelvis.y, legF.knee.x, legF.knee.y, def.wThigh[0], def.wThigh[1], pal.ink, seed + 'thF');
      R.taperedLimb(ctx, legF.knee.x, legF.knee.y, legF.ankle.x, legF.ankle.y, def.wShin[0] + 4, def.wShin[1] + 3, pal.vermilion, seed + 'shF');
      // Suneate: garis tepi gelap di pelindung betis.
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(legF.knee.x + 8, legF.knee.y);
      ctx.lineTo(legF.ankle.x + 6, legF.ankle.y);
      ctx.stroke();
    }
    footShape(ctx, legF.ankle, pose.legF.s, def.foot, 10, pal.ink);

    // --- Jejak tebasan (bulan sabit) ---
    // Sabit DITAMBATKAN ke ujung bilah: radius = PANJANG BILAH (bukan
    // sl.r) dan busur berakhir di sudut UJUNG bilah — bukan di sudut
    // bilah (swA). Bilah melengkung (curve 7% dari panjang), jadi
    // ujungnya berada ~4° di depan swA; busur yang berakhir tepat di swA
    // hanya menyentuh ekor tipisnya dan tetap terbaca melayang. Busur
    // dilebihkan +6° melewati ujung supaya ujung pedang duduk DI DALAM
    // busur (tebal ~4 px di titik itu), dan membentang ke belakang
    // mengikuti lintasan bilah dari posisi ujung sebelumnya.
    // SPAN (seberapa jauh busur membentang ke belakang dari ujung):
    // default 48° (jejak sapuan panjang untuk tebasan aktif — strip
    // frame SMEAR). Pose 'win' memakai span 20°: busur PENDEK yang
    // menempel di ujung bilah; span 48° di pose menang menggantung
    // 125 px di kiri bilah dan terbaca seperti busur melayang yang
    // terpisah dari pedang (cacat K.O. polish-3).
    if (pose.slash) {
      var sl = pose.slash;
      var swA = pose.sword.ang;
      var tipAng = swA + Math.atan2(def.blade * 0.07, def.blade) * 180 / Math.PI;
      var span = sl.span || 48;
      R.crescentSlash(ctx, J.armF.hand.x, J.armF.hand.y, def.blade, tipAng - span, tipAng + 6, sl.th * 0.6, mainColor, seed + 'slash');
      R.crescentSlash(ctx, J.armF.hand.x, J.armF.hand.y, def.blade * 0.82, tipAng - span * 0.85, tipAng + 4, sl.th * 0.3, charId === 'sumi' ? pal.inkSoft : pal.vermilionLight, seed + 'slash2');
    }

    // --- Lengan depan + pedang ---
    var armF = J.armF;
    if (charId === 'sumi') {
      R.taperedLimb(ctx, armF.shoulder.x, armF.shoulder.y, armF.elbow.x, armF.elbow.y, 26, 20, pal.ink, seed + 'slF');
    } else {
      R.taperedLimb(ctx, armF.shoulder.x, armF.shoulder.y, armF.elbow.x, armF.elbow.y, def.wArmU[0], def.wArmU[1], pal.vermilion, seed + 'armF');
    }
    // Dua tangan: tangan belakang dijepit ke pangkal gagang.
    var swordInfo = null;
    var gripTwo = pose.sword.grip === 'B';
    if (!pose.sheath && !pose.swordDropped) {
      swordInfo = drawSword(ctx, armF.hand, pose.sword.ang, def, pal, seed);
    }
    if (gripTwo && swordInfo) {
      // Lengan bawah belakang digambar dari siku ke pommel (bukan ke tangan hasil FK).
      R.taperedLimb(ctx, armB.elbow.x, armB.elbow.y, swordInfo.pommel.x, swordInfo.pommel.y, def.wArmF[0], def.wArmF[1], charId === 'sumi' ? pal.inkSoft : pal.ink, seed + 'foB2');
      ctx.fillStyle = pal.ink;
      ctx.beginPath();
      ctx.arc(swordInfo.pommel.x, swordInfo.pommel.y, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Lengan bawah depan (digambar setelah pedang supaya tangan menutupi gagang).
    R.taperedLimb(ctx, armF.elbow.x, armF.elbow.y, armF.hand.x, armF.hand.y, def.wArmF[0], def.wArmF[1], charId === 'sumi' ? pal.inkSoft : pal.ink, seed + 'foF');
    ctx.fillStyle = pal.ink;
    ctx.beginPath();
    ctx.arc(armF.hand.x, armF.hand.y, 7, 0, Math.PI * 2);
    ctx.fill();
    if (!gripTwo) {
      ctx.fillStyle = pal.ink;
      ctx.beginPath();
      ctx.arc(armB.hand.x, armB.hand.y, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // --- Pedang terjatuh (K.O.) ---
    // Katana utuh yang tergeletak di tanah: gagang — tsuba tipis —
    // bilah. Tsuba digambar sebagai garis vertikal tipis (pelindung
    // dilihat dari sisi), BUKAN elips besar: elips + bilah terbaca
    // seperti tanda "+" kecil yang melayang di dekat badan.
    if (pose.swordDropped) {
      var dr = pose.swordDropped;
      ctx.save();
      ctx.translate(dr.x, dr.y);
      ctx.rotate(R.rad(dr.ang));
      // Gagang (tsuka) ke arah badan (sumbu -x): 26 px, gelap.
      R.taperedLimb(ctx, -2, 0, -28, -2, 8, 6, pal.ink, seed + 'dropTsuka');
      // Tsuba: garis vertikal tipis di (0,0) — pelindung dari sisi.
      ctx.fillStyle = pal.ink;
      ctx.fillRect(-2, -7, 4, 14);
      ctx.strokeStyle = pal.gold;
      ctx.lineWidth = 1;
      ctx.strokeRect(-2, -7, 4, 14);
      // Bilah tipis (5 -> 1.5 px) sepanjang 105 px, melengkung ringan.
      R.brushStroke(ctx, [{ x: 2, y: 0 }, { x: 55, y: 3 }, { x: 105, y: 10 }], 5, 1.5, pal.steel, seed + 'drop');
      // Hamon: garis krem tipis di sisi bilah.
      ctx.strokeStyle = pal.paper;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(4, 1.5);
      ctx.quadraticCurveTo(55, 4.5, 103, 10.5);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  };

  // Gambar satu pose (nama pose) — jalan pintas untuk pose sheet.
  Samurai.drawPose = function (ctx, charId, poseName, x, y, opts) {
    var pose = Samurai.POSES[charId][poseName];
    var o = Object.assign({}, opts || {}, { poseName: poseName });
    o.x = x; o.y = y;
    Samurai.draw(ctx, charId, pose, o);
  };

  // Tinggi total karakter (px, dari ground ke puncak kepala) — untuk skala
  // di game: skala = tinggi fighter game / HEIGHT.
  Samurai.HEIGHT = { sumi: 284, aka: 270 };

  // Posisi ujung pedang dalam ruang karakter (origin = ground di bawah
  // pelvis, +x = arah hadap). Dipakai game untuk hitbox yang jujur:
  // hitbox diambil dari ujung pedang selama frame aktif.
  // Mengembalikan null bila pedang tersarung / terjatuh.
  Samurai.swordTip = function (charId, pose) {
    if (!pose || pose.sheath || pose.swordDropped) return null;
    var def = Samurai.DEFS[charId];
    var J = R.computeJoints(pose, def);
    var hand = J.armF.hand;
    var a = R.rad(pose.sword.ang);
    var curve = def.blade * 0.07;
    var perp = { x: -Math.sin(a), y: Math.cos(a) };
    return {
      x: hand.x + Math.cos(a) * def.blade + perp.x * curve,
      y: hand.y + Math.sin(a) * def.blade + perp.y * curve,
      hand: hand
    };
  };

  global.Samurai = Samurai;
})(typeof window !== 'undefined' ? window : globalThis);
