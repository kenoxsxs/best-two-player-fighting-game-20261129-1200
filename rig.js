// rig.js — Rig 2D bertulang untuk TINTA DUEL (samurai sumi-e).
// Ditulis sendiri dari nol untuk bounty best-two-player-fighting-game-20261129-1200.
// Sistem koordinat: karakter menghadap +x (kanan). Sudut absolut dalam derajat,
// 0 = +x (kanan), 90 = +y (bawah), -90 = atas. Ground di y=0, karakter naik ke y negatif.
// Semua animasi digerakkan tick simulasi (deterministik) — tidak ada jam nyata,
// tidak ada Math.random di path render (wobble memakai hash deterministik).
(function (global) {
  'use strict';

  var Rig = {};

  // ---------- matematika dasar ----------
  Rig.D2R = Math.PI / 180;
  Rig.R2D = 180 / Math.PI;

  Rig.rad = function (deg) { return deg * Rig.D2R; };
  Rig.deg = function (rad) { return rad * Rig.R2D; };

  Rig.clamp = function (v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); };
  Rig.lerp = function (a, b, t) { return a + (b - a) * t; };

  // Lerp sudut lewat jalur terpendek (mis. 170 -> -170 lewat 180, bukan lewat 0).
  Rig.lerpAngle = function (a, b, t) {
    var d = ((b - a + 540) % 360) - 180;
    return a + d * t;
  };

  Rig.easeInOut = function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; };
  Rig.easeOut = function (t) { return 1 - Math.pow(1 - t, 3); };
  Rig.easeIn = function (t) { return t * t * t; };
  Rig.easeOutBack = function (t) { var c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

  // Hash deterministik string -> [0,1). Dipakai untuk wobble goresan kuas.
  Rig.hash01 = function (s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
    return ((h >>> 0) % 10000) / 10000;
  };

  // ---------- pose ----------
  // Pose = objek datar: { rootX, rootY, torso, head, armF:{u,f}, armB:{u,f},
  //   legF:{t,s}, legB:{t,s}, sword:{ang, grip}, extra... }
  // Semua sudut absolut (derajat). rootY = tinggi pelvis di atas ground (negatif = naik).
  Rig.lerpPose = function (pa, pb, t, easeFn) {
    var e = easeFn ? easeFn(Rig.clamp(t, 0, 1)) : Rig.clamp(t, 0, 1);
    function num(a, b) { return Rig.lerp(a == null ? 0 : a, b == null ? 0 : b, e); }
    function ang(a, b) { return Rig.lerpAngle(a == null ? 0 : a, b == null ? 0 : b, e); }
    function pair(a, b, k1, k2) {
      return { u: ang(a ? a[k1] : 0, b ? b[k1] : 0), f: ang(a ? a[k2] : 0, b ? b[k2] : 0) };
    }
    function legPair(a, b) {
      return { t: ang(a ? a.t : 0, b ? b.t : 0), s: ang(a ? a.s : 0, b ? b.s : 0) };
    }
    var out = {
      rootX: num(pa.rootX, pb.rootX),
      rootY: num(pa.rootY, pb.rootY),
      torso: ang(pa.torso, pb.torso),
      head: ang(pa.head, pb.head),
      armF: pair(pa.armF, pb.armF, 'u', 'f'),
      armB: pair(pa.armB, pb.armB, 'u', 'f'),
      legF: legPair(pa.legF, pb.legF),
      legB: legPair(pa.legB, pb.legB),
      sword: { ang: ang(pa.sword ? pa.sword.ang : 0, pb.sword ? pb.sword.ang : 0), grip: (pb.sword && pb.sword.grip) || (pa.sword && pa.sword.grip) || 'F' },
      sheath: pb.sheath != null ? pb.sheath : pa.sheath,
      sheathHalf: pb.sheathHalf != null ? pb.sheathHalf : pa.sheathHalf,
      swordDropped: pb.swordDropped || pa.swordDropped || null,
      koEyes: (pb && pb.koEyes) || (pa && pa.koEyes) || false,
      slash: pb.slash || pa.slash || null,
      // Angin untuk rantai verlet (sash/haori/ekor rambut/tali zirah) —
      // WAJIB dibawa: Samurai.draw membaca pose.wind di 12 tempat dan
      // crash bila hilang (lerp tanpa wind = game loop mati).
      wind: { x: num(pa.wind ? pa.wind.x : 0, pb.wind ? pb.wind.x : 0), y: num(pa.wind ? pa.wind.y : 0, pb.wind ? pb.wind.y : 0) },
      scale: num(pa.scale == null ? 1 : pa.scale, pb.scale == null ? 1 : pb.scale),
      lean: num(pa.lean, pb.lean)
    };
    return out;
  };

  // ---------- forward kinematics ----------
  // def = { thigh, shin, torso, neck, headR, upperArm, forearm, hand }
  // Mengembalikan posisi semua sendi dalam ruang karakter (origin = ground di bawah pelvis).
  Rig.computeJoints = function (pose, def) {
    function pt(x, y, angDeg, len) {
      var a = Rig.rad(angDeg);
      return { x: x + Math.cos(a) * len, y: y + Math.sin(a) * len };
    }
    var px = pose.rootX || 0, py = pose.rootY || 0;
    var chest = pt(px, py, pose.torso, def.torso);
    var neck = pt(chest.x, chest.y, pose.torso, def.neck * 0.6);
    var headC = pt(neck.x, neck.y, pose.head, def.neck + def.headR * 0.4);
    // Bahu: sedikit di bawah dada, di sepanjang sumbu torso.
    var shoulder = pt(chest.x, chest.y, pose.torso, def.torso * 0.12);
    // Siku + tangan: lengan depan (F) sedikit ke depan, lengan belakang (B) ke belakang.
    function arm(sh, angU, angF, fwd) {
      var base = { x: sh.x + (fwd ? 4 : -4), y: sh.y + (fwd ? 2 : -2) };
      var el = pt(base.x, base.y, angU, def.upperArm);
      var ha = pt(el.x, el.y, angF, def.forearm);
      var tip = pt(ha.x, ha.y, angF, def.hand);
      return { shoulder: base, elbow: el, hand: ha, tip: tip };
    }
    function leg(hip, angT, angS, fwd) {
      var base = { x: hip.x + (fwd ? 3 : -3), y: hip.y };
      var kn = pt(base.x, base.y, angT, def.thigh);
      var an = pt(kn.x, kn.y, angS, def.shin);
      var toe = pt(an.x, an.y, angS > 60 && angS < 120 ? 8 : angS, def.foot);
      return { hip: base, knee: kn, ankle: an, toe: toe };
    }
    var armF = arm(shoulder, pose.armF.u, pose.armF.f, true);
    var armB = arm(shoulder, pose.armB.u, pose.armB.f, false);
    var legF = leg({ x: px, y: py }, pose.legF.t, pose.legF.s, true);
    var legB = leg({ x: px, y: py }, pose.legB.t, pose.legB.s, false);
    return {
      pelvis: { x: px, y: py }, chest: chest, neck: neck, head: headC,
      shoulder: shoulder, armF: armF, armB: armB, legF: legF, legB: legB
    };
  };

  // ---------- helper gambar ----------
  // Anggota tubuh meruncing: dari (x1,y1) lebar w1 ke (x2,y2) lebar w2.
  // Tepi sedikit melengkung (bezier) + wobble deterministik untuk rasa kuas.
  Rig.taperedLimb = function (ctx, x1, y1, x2, y2, w1, w2, color, seed) {
    var dx = x2 - x1, dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var nx = -dy / len, ny = dx / len; // normal
    var wob = seed != null ? (Rig.hash01(seed) - 0.5) * len * 0.10 : 0;
    var mx = (x1 + x2) / 2 + nx * wob, my = (y1 + y2) / 2 + ny * wob;
    var mx2 = (x1 + x2) / 2 - nx * wob * 0.6, my2 = (y1 + y2) / 2 - ny * wob * 0.6;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1 + nx * w1 / 2, y1 + ny * w1 / 2);
    ctx.quadraticCurveTo(mx + nx * w2 / 4, my + ny * w2 / 4, x2 + nx * w2 / 2, y2 + ny * w2 / 2);
    ctx.quadraticCurveTo(x2, y2, x2 - nx * w2 / 2, y2 - ny * w2 / 2);
    ctx.quadraticCurveTo(mx2 - nx * w1 / 4, my2 - ny * w1 / 4, x1 - nx * w1 / 2, y1 - ny * w1 / 2);
    ctx.quadraticCurveTo(x1, y1, x1 + nx * w1 / 2, y1 + ny * w1 / 2);
    ctx.fill();
    // Ujung membulat di sendi pangkal (menutupi sambungan).
    ctx.beginPath();
    ctx.arc(x1, y1, w1 / 2, 0, Math.PI * 2);
    ctx.fill();
  };

  // Goresan kuas tipis sepanjang polyline, lebar bervariasi (tebal-tipis).
  Rig.brushStroke = function (ctx, pts, w0, w1, color, seed) {
    if (pts.length < 2) return;
    ctx.fillStyle = color;
    for (var i = 0; i < pts.length - 1; i++) {
      var t = i / (pts.length - 1);
      var w = Rig.lerp(w0, w1, t);
      var x1 = pts[i].x, y1 = pts[i].y, x2 = pts[i + 1].x, y2 = pts[i + 1].y;
      var dx = x2 - x1, dy = y2 - y1;
      var len = Math.sqrt(dx * dx + dy * dy) || 1;
      var nx = -dy / len, ny = dx / len;
      ctx.beginPath();
      ctx.moveTo(x1 + nx * w / 2, y1 + ny * w / 2);
      ctx.lineTo(x2 + nx * w / 2, y2 + ny * w / 2);
      ctx.lineTo(x2 - nx * w / 2, y2 - ny * w / 2);
      ctx.lineTo(x1 - nx * w / 2, y1 - ny * w / 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, w0 / 2, 0, Math.PI * 2);
    ctx.fill();
  };

  // Jejak tebasan: bulan sabit tinta (annular sector dengan ujung meruncing).
  // a0..a1 dalam derajat (sudut busur), r = radius luar, thick = ketebalan maksimal.
  Rig.crescentSlash = function (ctx, cx, cy, r, a0, a1, thick, color, seed) {
    var am = (a0 + a1) / 2;
    var wob = seed != null ? (Rig.hash01(seed) - 0.5) * 0.3 : 0;
    var steps = 24;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var a = Rig.rad(Rig.lerp(a0, a1, t));
      // Ketebalan: tipis di ujung, tebal di tengah (profil bulan sabit).
      var th = thick * Math.sin(Math.PI * Rig.clamp(t, 0.02, 0.98)) * (1 + wob * Math.sin(t * 9));
      var rr = r + th / 2;
      var x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (var j = steps; j >= 0; j--) {
      var t2 = j / steps;
      var a2 = Rig.rad(Rig.lerp(a0, a1, t2));
      var th2 = thick * Math.sin(Math.PI * Rig.clamp(t2, 0.02, 0.98)) * (1 + wob * Math.sin(t2 * 9));
      var rr2 = r - th2 / 2;
      ctx.lineTo(cx + Math.cos(a2) * rr2, cy + Math.sin(a2) * rr2);
    }
    ctx.closePath();
    ctx.fill();
    // Ujung sabit: titik tinta kecil yang terlepas (cipratan).
    var tipA = Rig.rad(a1);
    ctx.beginPath();
    ctx.arc(cx + Math.cos(tipA) * (r + thick * 0.3), cy + Math.sin(tipA) * (r + thick * 0.3), thick * 0.22, 0, Math.PI * 2);
    ctx.fill();
  };

  // ---------- rantai verlet (kain: sash, haori, rambut, tali zirah) ----------
  // Deterministik: kondisi awal tetap, jumlah langkah tetap, tanpa Math.random.
  Rig.Chain = function (ax, ay, n, segLen, gravity, windX, windY) {
    this.n = n;
    this.seg = segLen;
    this.g = gravity;
    this.wx = windX || 0;
    this.wy = windY || 0;
    this.pts = [];
    for (var i = 0; i < n; i++) {
      this.pts.push({ x: ax + i * segLen * 0.9, y: ay + i * segLen * 0.35, ox: ax + i * segLen * 0.9, oy: ay + i * segLen * 0.35 });
    }
    this.anchor = { x: ax, y: ay };
  };
  Rig.Chain.prototype.step = function (steps) {
    for (var s = 0; s < steps; s++) {
      for (var i = 1; i < this.n; i++) {
        var p = this.pts[i];
        var vx = (p.x - p.ox) * 0.985, vy = (p.y - p.oy) * 0.985;
        p.ox = p.x; p.oy = p.y;
        p.x += vx + this.wx; p.y += vy + this.g + this.wy;
      }
      // Kendala jarak (3 iterasi per langkah).
      for (var k = 0; k < 3; k++) {
        this.pts[0].x = this.anchor.x; this.pts[0].y = this.anchor.y;
        this.pts[0].ox = this.anchor.x; this.pts[0].oy = this.anchor.y;
        for (var j = 0; j < this.n - 1; j++) {
          var a = this.pts[j], b = this.pts[j + 1];
          var dx = b.x - a.x, dy = b.y - a.y;
          var d = Math.sqrt(dx * dx + dy * dy) || 0.001;
          var diff = (d - this.seg) / d;
          var w1 = j === 0 ? 0 : 0.5, w2 = j === 0 ? 1 : 0.5;
          a.x += dx * diff * w1; a.y += dy * diff * w1;
          b.x -= dx * diff * w2; b.y -= dy * diff * w2;
        }
      }
    }
    return this.pts;
  };
  Rig.Chain.prototype.draw = function (ctx, w0, w1, color) {
    Rig.brushStroke(ctx, this.pts, w0, w1, color, null);
  };

  global.Rig = Rig;
})(typeof window !== 'undefined' ? window : globalThis);
