// TINTA DUEL — particles: ink splashes, speed lines and impact flashes.
// Own design. Every particle is a brush mark: a droplet, a streak or a
// blot. On a hit the attacker's ink bursts from the impact point; the
// droplets fly, fall with gravity and fade, leaving the canvas feeling
// like wet ink. Speed lines streak behind a moving limb. A flash is a
// short white bloom at the impact point.

export class Particles {
  constructor() {
    this.list = [];
    this.flashes = [];
    this.lines = [];
  }

  clear() {
    this.list.length = 0;
    this.flashes.length = 0;
    this.lines.length = 0;
  }

  // Burst of ink droplets + streaks at (x, y), in the attacker's colour.
  // count scales with the move's weight.
  splash(x, y, color, count, power = 1) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (1.2 + Math.random() * 3.4) * power;
      this.list.push({
        kind: Math.random() < 0.35 ? 'streak' : 'drop',
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.2,
        r: 1.5 + Math.random() * 4.5,
        life: 1,
        decay: 0.02 + Math.random() * 0.03,
        color,
        rot: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.3,
      });
    }
  }

  // A bold, static impact burst: central blot + radiating spikes + big
  // drops. Designed to read at 300 px — the impact must be the focal
  // point of a screenshot, not a faint glow. Used for staged cover/KO
  // shots and for heavy hits in real play.
  burst(x, y, color, scale = 1) {
    // Central ink blot.
    this.list.push({
      kind: 'blot', x, y, vx: 0, vy: 0,
      r: 26 * scale,
      life: 1, decay: 0.015, color, rot: 0, spin: 0,
    });
    // Radiating spikes (tapered ink strokes).
    const spikes = 10;
    for (let i = 0; i < spikes; i++) {
      const angle = (i / spikes) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      this.list.push({
        kind: 'spike', x, y, vx: 0, vy: 0,
        r: (55 + Math.random() * 55) * scale,
        life: 1, decay: 0.015, color,
        rot: angle, spin: 0,
        w: (5 + Math.random() * 5) * scale,
      });
    }
    // A few big droplets flung outward.
    for (let i = 0; i < 10; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = (40 + Math.random() * 70) * scale;
      this.list.push({
        kind: 'drop',
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist,
        vx: 0, vy: 0, r: 5 + Math.random() * 9,
        life: 1, decay: 0.015, color, rot: 0, spin: 0,
      });
    }
  }

  // A few long thin streaks behind a fast limb (motion lines).
  speedLines(x, y, dir, color, count = 4) {
    for (let i = 0; i < count; i++) {
      this.lines.push({
        x: x - dir * (10 + Math.random() * 50),
        y: y - 24 + Math.random() * 48,
        len: 26 + Math.random() * 42,
        dir,
        life: 1,
        decay: 0.12 + Math.random() * 0.08,
        color,
      });
    }
  }

  // A white bloom at the impact point (2–3 frames).
  flash(x, y, radius) {
    this.flashes.push({ x, y, radius, life: 1, decay: 0.34 });
  }

  // Garis tebas tinta tipis melintang di titik kena — tanpa gore: sebuah
  // goresan kuas diagonal yang menandai tebasan di badan lawan, bukan luka.
  slashLine(x, y, angleDeg, color, len = 130) {
    this.list.push({
      kind: 'slashline', x, y, vx: 0, vy: 0,
      r: len, life: 1, decay: 0.018, color,
      rot: (angleDeg * Math.PI) / 180, spin: 0, w: 5,
    });
  }

  // Percikan logam tajam untuk parry/clash: garis-garis terang yang
  // menyembur dari titik adu pedang, plus cincin kejut yang mengembang.
  // Garisnya TIPIS dan TAJAM (tepi tinta 2.2 px + inti 1.3 px, panjang
  // 4x r): batang tebal 4.5 px menutupi X bilah dan terbaca seperti
  // pukulan — percikan harus jadi garis logam halus di belakang bilah,
  // bukan balok. Warna campuran putih + emas + vermilion (bukan krem di
  // atas kertas krem). scale: pengali ukuran (parry staged memakai 1.6 —
  // 48 percikan, bukan 120 skala 2.5).
  metalSparks(x, y, count = 14, scale = 1) {
    const colors = ['#ffffff', '#ffd76a', '#ffffff', '#c8361b', '#fff8e0'];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (3 + Math.random() * 7) * scale;
      this.list.push({
        kind: 'spark', x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        r: (2 + Math.random() * 3) * scale,
        life: 1, decay: 0.06 + Math.random() * 0.05,
        color: colors[i % colors.length],
        rot: angle, spin: 0,
      });
    }
    // Cincin kejut: lingkaran yang mengembang dan memudar.
    this.list.push({
      kind: 'ring', x, y, vx: 0, vy: 0,
      r: 8 * scale, life: 1, decay: 0.09, color: '#c8361b', rot: 0, spin: 0,
      grow: 50 * scale,
    });
  }

  // Vignette gelap di sekitar titik silang: lingkaran radial yang
  // menggelapkan latar krem di sekeliling burst (bukan di tengahnya),
  // supaya burst putih/emas kontras — bukan tenggelam di kertas krem.
  vignette(x, y, radius = 170) {
    this.list.push({
      kind: 'vignette', x, y, vx: 0, vy: 0,
      r: radius, life: 1, decay: 0.015, color: '#1c1a17', rot: 0, spin: 0,
    });
  }

  // Debu lantai saat melangkah/mendarat: kepulan coklat-abu lembut yang
  // membesar lalu hilang — jejak tapak sesaat, bukan noda permanen.
  dust(x, y, count = 3) {
    for (let i = 0; i < count; i++) {
      this.list.push({
        kind: 'dust',
        x: x + (Math.random() - 0.5) * 26, y: y - 3,
        vx: (Math.random() - 0.5) * 0.7,
        vy: -0.4 - Math.random() * 0.5,
        r: 5 + Math.random() * 5,
        life: 1, decay: 0.03 + Math.random() * 0.02,
        color: 'rgba(90, 80, 66, 0.4)',
        rot: 0, spin: 0,
      });
    }
  }

  update() {
    for (const p of this.list) {
      p.x += p.vx;
      p.y += p.vy;
      // Garis tebas dan cincin kejut statis di titiknya — gravitasi tidak
      // boleh menyeret mereka turun (burst/blot boleh merembes ke bawah
      // seperti tinta).
      if (p.kind !== 'slashline' && p.kind !== 'ring') p.vy += 0.22;
      p.vx *= 0.985;
      p.rot += p.spin;
      p.life -= p.decay;
    }
    this.list = this.list.filter((p) => p.life > 0 && p.y < 760);
    for (const l of this.lines) l.life -= l.decay;
    this.lines = this.lines.filter((l) => l.life > 0);
    for (const f of this.flashes) f.life -= f.decay;
    this.flashes = this.flashes.filter((f) => f.life > 0);
  }

  draw(ctx) {
    // Speed lines first (behind the fighters).
    for (const l of this.lines) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, l.life) * 0.55;
      ctx.strokeStyle = l.color;
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(l.x + l.dir * l.len, l.y);
      ctx.stroke();
      ctx.restore();
    }
    // Ink droplets, streaks, blots and spikes.
    for (const p of this.list) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.fillStyle = p.color;
      if (p.kind === 'drop') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.4, p.r * p.life), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'blot') {
        // Big central blot with satellite blobs for an organic ink edge.
        const r = Math.max(0.4, p.r * p.life);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(p.x + r * 0.7, p.y - r * 0.35, r * 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(p.x - r * 0.6, p.y + r * 0.45, r * 0.35, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'spike') {
        // Tapered triangle radiating from the impact point.
        const len = Math.max(1, p.r * p.life);
        const w = Math.max(1, (p.w || 6) * p.life);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.beginPath();
        ctx.moveTo(0, -w / 2);
        ctx.lineTo(len, 0);
        ctx.lineTo(0, w / 2);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'spark') {
        // Percikan logam: garis TIPIS dan tajam — inti terang 1.3 px
        // bertepi tinta gelap 2.2 px, panjang 4x r. Tepi gelap membuat
        // percikan terbaca di atas kertas krem (inti putih saja tenggelam),
        // tapi garisnya harus tetap halus: batang 4.5 px menutupi bilah.
        const len = Math.max(2, p.r * 4 * p.life);
        const dx = Math.cos(p.rot) * len, dy = Math.sin(p.rot) * len;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#1c1a17';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - dx, p.y - dy);
        ctx.stroke();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - dx, p.y - dy);
        ctx.stroke();
      } else if (p.kind === 'vignette') {
        // Halo gelap di sekeliling titik silang: gelap di cincin tengah
        // (r 0.45..0.75), transparan di tengah (burst tetap putih) dan di
        // tepi — latar krem meredup, burst menonjol.
        const a = Math.max(0, Math.min(1, p.life)) * 0.20;
        const g = ctx.createRadialGradient(p.x, p.y, p.r * 0.2, p.x, p.y, p.r);
        g.addColorStop(0, 'rgba(28,26,23,0)');
        g.addColorStop(0.45, `rgba(28,26,23,${a * 0.5})`);
        g.addColorStop(0.7, `rgba(28,26,23,${a})`);
        g.addColorStop(1, 'rgba(28,26,23,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'slashline') {
        // Garis tebas: goresan kuas tipis melengkung (lens tipis) yang
        // meruncing di kedua ujung — tanda tebasan, bukan luka.
        const len = Math.max(2, p.r * p.life);
        const w = Math.max(0.8, (p.w || 5) * p.life);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(-len / 2, 0);
        ctx.quadraticCurveTo(0, -w * 1.4, len / 2, 0);
        ctx.quadraticCurveTo(0, w * 0.5, -len / 2, 0);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'ring') {
        // Cincin kejut yang mengembang: radius tumbuh saat life turun.
        // TIPIS dan kontras: garis vermilion 4 px + tepi tinta 2 px —
        // cincin tebal 9 px menutupi petarung di sekitar titik silang.
        const rr = p.r + (1 - p.life) * (p.grow || 90);
        const w = Math.max(1.5, 4 * p.life);
        ctx.strokeStyle = '#1c1a17';
        ctx.lineWidth = w + 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'dust') {
        // Debu lantai: kepulan lembut yang membesar dan memudar.
        const rr = p.r * (1 + (1 - p.life) * 1.6);
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life)) * 0.5;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.r * 1.6, -p.r * 0.5, p.r * 3.2, p.r * 1.1);
      }
      ctx.restore();
    }
    // Flashes last (on top, additive-ish). The gradient falls off steeply
    // so the flash stays a tight bloom at the impact point and never
    // washes out the fighter who was hit.
    for (const f of this.flashes) {
      const a = Math.max(0, f.life);
      const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius);
      grad.addColorStop(0, `rgba(255,255,246,${0.85 * a})`);
      grad.addColorStop(0.5, `rgba(255,255,246,${0.3 * a})`);
      grad.addColorStop(1, 'rgba(255,255,246,0)');
      ctx.save();
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}
