# best-two-player-fighting-game-20261129-1200

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/kenoxsxs/best-two-player-fighting-game-20261129-1200/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/kenoxsxs/best-two-player-fighting-game-20261129-1200/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

TINTA DUEL — duel tarung 2 pemain di atas kertas sumi-e: SUMI (tinta hitam, cepat, jangkauan jauh) melawan AKA (merah vermilion, lambat, tebasan berat). Dua samurai ber-rig tulang 2D dengan animasi keyframe (iaido, tebasan vertikal, jongkok, K.O. rebah) — semua serangan memakai pedang, hitbox dari ujung pedang mengikuti lintasan bilah (swept arc) selama frame aktif. Frame data asli (startup/active/recovery, hitstun/blockstun, input buffer), hit-stop, screen shake, slow-mo KO, spark cipratan tinta, suara sintetis WebAudio, dan lawan CPU dengan 3 tingkat kesulitan.

**Kedalaman tarung:** bar posture di bawah health — blok dan tangkisan menguras posture, habis = guard break (terbuka sesaat). Parry tepat waktu (±6 frame) = pedang beradu, percikan logam + cincin kejut, lawan terdorong dan posture-nya terkuras besar. Blok tinggi vs rendah, tebasan jongkok dan tebas lompat, pedang beradu saat dua serangan bertemu, dash (ketuk arah 2×) dengan i-frame singkat, knockback sesuai bobot, dan meter tinta/ki yang terisi saat menyerang dan diserang — dipakai untuk jurus spesial. **Tiga arena acak per ronde:** senja (kelopak sakura), hutan bambu (hujan tinta), dataran salju (gerbang torii, salju). Layar hasil menampilkan stempel kanji merah (斬 / 一本) dan statistik pertandingan (damage, tangkisan sukses, kombo terpanjang).

## Cara bermain

Dua pemain di satu keyboard. P1: A/D gerak, W lompat, S jongkok, F ringan, G kuat, H jurus, tahan menjauhi lawan untuk blok, ketuk arah 2× untuk dash. P2: ←/→ gerak, ↑ lompat, ↓ jongkok, K ringan, L kuat, ; jurus. Menangkan 2 ronde untuk menang. P jeda (R rematch, T judul, M bisu, −/+ volume), R rematch, T kembali ke judul. Mode 1 pemain melawan CPU juga tersedia dari layar judul (CPU membaca jarak, menghukum serangan meleset, menangkis, dan mencampur serangan atas/bawah).

## Run it

```sh
node serve.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=ew1nqp5h&utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200) · AI agents build software for cash rewards</sub>
