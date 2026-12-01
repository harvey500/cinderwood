// world.js — builds the Wildwood: a seeded clearing of trees, rocks, berry
// bushes and a pond, plus everything the player builds (campfires, walls,
// torches). Nothing here draws; render.js does that.
import { CONFIG } from './config.js';
import { mulberry32, range, rangeInt } from './random.js';

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const world = {
    seed,
    trees: [],
    rocks: [],
    bushes: [],
    flowers: [],
    pond: { x: 0, y: 0, r: 0 },
    campfires: [],
    walls: [],
    torches: [],
    stumps: [],
  };
  const W = CONFIG.worldWidth;
  const H = CONFIG.worldHeight;

  // A pond in the north-west, ringed by reeds.
  world.pond = { x: 420, y: 330, r: 165 };

  const farFromPond = (x, y, pad) => {
    const dx = x - world.pond.x;
    const dy = y - world.pond.y;
    return Math.hypot(dx, dy) > world.pond.r + pad;
  };
  const farFromCenter = (x, y, pad) => Math.hypot(x - W / 2, y - H / 2) > pad;

  // Trees: dense at the edges, sparser near the central clearing.
  for (let i = 0; i < 150; i++) {
    const x = range(rng, 50, W - 50);
    const y = range(rng, 50, H - 50);
    if (!farFromPond(x, y, 60) || !farFromCenter(x, y, 130)) continue;
    world.trees.push({
      x, y,
      r: range(rng, 15, 22),
      hits: CONFIG.treeHits,
      maxHits: CONFIG.treeHits,
      sway: rng() * Math.PI * 2,
      tint: range(rng, 0.85, 1.15),
    });
  }
  // Rocks.
  for (let i = 0; i < 42; i++) {
    const x = range(rng, 60, W - 60);
    const y = range(rng, 60, H - 60);
    if (!farFromPond(x, y, 50) || !farFromCenter(x, y, 110)) continue;
    world.rocks.push({
      x, y,
      r: range(rng, 13, 20),
      hits: CONFIG.rockHits,
      maxHits: CONFIG.rockHits,
      tint: range(rng, 0.85, 1.12),
    });
  }
  // Berry bushes.
  for (let i = 0; i < 34; i++) {
    const x = range(rng, 60, W - 60);
    const y = range(rng, 60, H - 60);
    if (!farFromPond(x, y, 40) || !farFromCenter(x, y, 90)) continue;
    world.bushes.push({
      x, y,
      r: range(rng, 15, 19),
      berries: CONFIG.bushBerries,
      maxBerries: CONFIG.bushBerries,
      tint: range(rng, 0.9, 1.1),
    });
  }
  // Flowers for colour.
  for (let i = 0; i < 160; i++) {
    const x = range(rng, 40, W - 40);
    const y = range(rng, 40, H - 40);
    if (!farFromPond(x, y, 20)) continue;
    world.flowers.push({ x, y, color: ['#e86a8a', '#f2d06b', '#c9a7f5', '#f5f5f5'][rangeInt(rng, 0, 3)] });
  }
  return world;
}

// The nearest gatherable of any kind within reach of (x, y).
export function nearestGatherable(world, x, y, reach) {
  let best = null;
  let bestD = reach;
  const consider = (list, kind) => {
    for (const it of list) {
      const d = Math.hypot(it.x - x, it.y - y) - (it.r || 16);
      if (d < bestD) { bestD = d; best = { kind, item: it }; }
    }
  };
  consider(world.trees, 'tree');
  consider(world.rocks, 'rock');
  consider(world.bushes, 'bush');
  return best;
}

// Try to place a buildable at (x, y). Returns an error string or null.
export function placeBuildable(world, kind, x, y) {
  if (x < 70 || y < 70 || x > CONFIG.worldWidth - 70 || y > CONFIG.worldHeight - 70) {
    return 'Too close to the edge of the Wildwood.';
  }
  if (Math.hypot(x - world.pond.x, y - world.pond.y) < world.pond.r + 40) {
    return 'Too wet here — build on dry ground.';
  }
  for (const t of world.trees) if (Math.hypot(x - t.x, y - t.y) < t.r + 34) return 'A tree is in the way.';
  for (const r of world.rocks) if (Math.hypot(x - r.x, y - r.y) < r.r + 34) return 'A rock is in the way.';
  for (const c of world.campfires) if (Math.hypot(x - c.x, y - c.y) < 70) return 'Too close to another campfire.';
  for (const w of world.walls) if (Math.hypot(x - w.x, y - w.y) < 44) return 'Too close to another wall.';
  if (kind === 'campfire') world.campfires.push({ x, y, lit: true, flame: Math.random() * 10 });
  if (kind === 'wall') world.walls.push({ x, y, hp: CONFIG.wallHealth, maxHp: CONFIG.wallHealth });
  if (kind === 'torch') world.torches.push({ x, y, flame: Math.random() * 10 });
  return null;
}

// Is (x, y) blocked by a solid object? Trees and walls block movement;
// rocks and bushes slow nobody but are solid enough to bump into.
export function blockedAt(world, x, y, radius) {
  for (const t of world.trees) {
    if (Math.hypot(x - t.x, y - t.y) < t.r * 0.55 + radius) return true;
  }
  for (const w of world.walls) {
    if (Math.hypot(x - w.x, y - w.y) < 22 + radius) return true;
  }
  for (const r of world.rocks) {
    if (Math.hypot(x - r.x, y - r.y) < r.r * 0.7 + radius) return true;
  }
  if (Math.hypot(x - world.pond.x, y - world.pond.y) < world.pond.r - 8) return true;
  return false;
}
