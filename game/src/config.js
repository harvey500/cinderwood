// config.js — every tunable number for Cinderwood lives here, so balance
// changes never touch the game logic.
export const CONFIG = {
  // World
  worldWidth: 2560,
  worldHeight: 1920,
  tileSize: 64,
  // Day / night: one full day is 150 seconds of play.
  dayLengthSec: 150,
  nightStart: 0.58, // fraction of the day when dusk begins
  nightEnd: 0.97, // fraction when dawn breaks
  winDays: 5, // survive this many dawns to be rescued
  // Player
  playerRadius: 18,
  playerSpeed: 205,
  playerMaxHealth: 100,
  playerMaxHunger: 100,
  hungerDrainPerSec: 0.55,
  starveDamagePerSec: 2.5,
  axeDamage: 34,
  axeRange: 62,
  axeArc: 1.9, // radians of the swing arc
  axeCooldownSec: 0.38,
  // Gathering
  treeHits: 3,
  treeWood: 3,
  rockHits: 4,
  rockStone: 3,
  bushBerries: 4,
  berryFood: 22,
  meatFood: 34,
  // Building (costs)
  costCampfire: { wood: 5, stone: 3 },
  costWall: { wood: 4 },
  costTorch: { wood: 2, fiber: 2 },
  campfireHealPerSec: 3.5,
  campfireLightRadius: 260,
  torchLightRadius: 170,
  wallHealth: 120,
  // Wolves
  wolfHealth: 46,
  wolfSpeed: 132,
  wolfDamage: 9,
  wolfAttackCooldownSec: 0.9,
  alphaHealth: 150,
  alphaSpeed: 108,
  alphaDamage: 16,
  wolvesPerNight: [2, 3, 4, 5, 6], // by night number (index = day - 1)
  wolfFearOfFire: 150, // wolves will not step closer than this to a lit campfire
  // Camera / view
  viewWidth: 1280,
  viewHeight: 720,
};
