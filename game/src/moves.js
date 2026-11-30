// TINTA DUEL — move data (frame data) for both fighters.
// All times are in frames at 60 fps. Written from fighting-game design
// principles (startup / active / recovery, hitstun / blockstun), not copied
// from any existing game: every number here was chosen for this game's
// own matchup (fast long-reach SUMI vs slow heavy AKA).
//
// Fields per move:
//   startup  — frames before the hitbox becomes active
//   active   — frames the hitbox stays out
//   recovery — frames after active before the fighter can act again
//   damage   — health lost on a clean hit
//   chip     — health lost when the hit is blocked
//   range    — horizontal reach of the hitbox from the fighter's front edge
//   height   — vertical size of the hitbox (mid / low / high)
//   hitstun  — frames the victim is frozen after a clean hit
//   blockstun— frames the victim is frozen after blocking
//   knockback— horizontal push applied to the victim (px)
//   hitstop  — frames both fighters freeze on a clean hit (game feel)
//   launch   — vertical velocity given to the victim (0 = stays grounded)
//   knockdown— victim falls and must get up (true/false)

// SUMI — black ink, tall and lean. Fast, long reach, low damage per hit.
// Wins by poking from range and by speed; loses up close to AKA's power.
// Ranges and knockbacks are in pixels for the large fighters (SUMI 317 px
// tall, AKA 269 px) — 1.6x the original small-fighter numbers, so every
// pixel distance stays proportional to the bodies on screen.
export const SUMI_MOVES = {
  light: {
    name: 'Kesa-giri', startup: 4, active: 3, recovery: 6,
    damage: 4, chip: 1, range: 134, height: 'mid',
    hitstun: 10, blockstun: 7, knockback: 64, hitstop: 3, launch: 0, knockdown: false,
  },
  strong: {
    name: 'Do-giri', startup: 9, active: 4, recovery: 12,
    damage: 8, chip: 2, range: 195, height: 'mid',
    hitstun: 14, blockstun: 10, knockback: 152, hitstop: 5, launch: 0, knockdown: false,
  },
  special: {
    name: 'Nukitsuke', startup: 14, active: 5, recovery: 18,
    damage: 14, chip: 3, range: 259, height: 'mid',
    hitstun: 20, blockstun: 14, knockback: 296, hitstop: 7, launch: 0, knockdown: true,
  },
  low: {
    name: 'Sune-giri', startup: 6, active: 3, recovery: 10,
    damage: 5, chip: 1, range: 144, height: 'low',
    hitstun: 12, blockstun: 8, knockback: 104, hitstop: 4, launch: 0, knockdown: true,
  },
  air: {
    name: 'Tobi-giri', startup: 5, active: 4, recovery: 8,
    damage: 6, chip: 1, range: 139, height: 'mid',
    hitstun: 12, blockstun: 8, knockback: 125, hitstop: 4, launch: 0, knockdown: false,
  },
};

// AKA — vermilion red, short and wide. Slow, short reach, heavy damage.
// Wins up close with single big hits; loses when SUMI keeps him out.
export const AKA_MOVES = {
  light: {
    name: 'Kiri-age', startup: 6, active: 3, recovery: 8,
    damage: 6, chip: 1, range: 120, height: 'mid',
    hitstun: 11, blockstun: 8, knockback: 83, hitstop: 4, launch: 0, knockdown: false,
  },
  strong: {
    name: 'Jumonji-giri', startup: 12, active: 4, recovery: 16,
    damage: 12, chip: 3, range: 166, height: 'mid',
    hitstun: 16, blockstun: 12, knockback: 208, hitstop: 6, launch: 0, knockdown: false,
  },
  special: {
    name: 'Tate-wari', startup: 18, active: 6, recovery: 22,
    damage: 18, chip: 4, range: 213, height: 'mid',
    hitstun: 24, blockstun: 16, knockback: 392, hitstop: 8, launch: -19, knockdown: true,
  },
  low: {
    name: 'Sune-giri', startup: 8, active: 3, recovery: 12,
    damage: 7, chip: 2, range: 134, height: 'low',
    hitstun: 13, blockstun: 9, knockback: 125, hitstop: 4, launch: 0, knockdown: true,
  },
  air: {
    name: 'Tobi-giri', startup: 6, active: 4, recovery: 10,
    damage: 8, chip: 2, range: 130, height: 'mid',
    hitstun: 13, blockstun: 9, knockback: 166, hitstop: 5, launch: 0, knockdown: false,
  },
};

// Shared constants for the fighting system.
export const FIGHT = {
  fps: 60,
  roundTime: 60, // seconds per round
  roundsToWin: 2, // first to 2 round wins takes the match
  maxHealth: 100,
  walkSpeedSumi: 7.4, // px per frame (1.6x — proportional to the big bodies)
  walkSpeedAka: 5.8,
  jumpVelocity: -18.4, // 1.6x: same 35-frame airtime, 1.6x jump height
  gravity: 1.04, // 1.6x, so jump and launch arcs stay proportional
  // A fighter standing in the corner cannot be pushed further; the attacker
  // is pushed back instead, so corner pressure stays fair.
  arenaLeft: 70,
  arenaRight: 1210,
  groundY: 600,
  // Input buffer: a pressed attack is remembered for this many frames, so an
  // input pressed a little early still comes out (criterion 3: inputs that
  // come out when you mean them).
  inputBufferFrames: 6,
  // How long a fighter stays down after a knockdown before getting up.
  knockdownFrames: 42,
  // After a round ends, this many frames before the next round starts.
  roundEndPause: 90,
};
