// entities.js — the player, the wolves, pickups and particles. Pure state
// and per-frame updates; render.js draws them.
import { CONFIG } from './config.js';
import { range } from './random.js';

export function createPlayer(x, y) {
  return {
    x, y,
    r: CONFIG.playerRadius,
    angle: -Math.PI / 2, // facing up
    health: CONFIG.playerMaxHealth,
    hunger: CONFIG.playerMaxHunger,
    axeCooldown: 0,
    swing: 0, // 0..1 progress of the current axe swing, 0 = idle
    swingAngle: 0,
    walkPhase: 0,
    moving: false,
    hurtFlash: 0,
    inv: { wood: 0, stone: 0, berries: 0, meat: 0, fiber: 0 },
    built: { campfire: 0, wall: 0, torch: 0 },
    gathered: 0, // total resources gathered, for the score
    kills: 0,
  };
}

export function createWolf(x, y, alpha, rng) {
  return {
    x, y,
    r: alpha ? 24 : 16,
    alpha,
    health: alpha ? CONFIG.alphaHealth : CONFIG.wolfHealth,
    maxHealth: alpha ? CONFIG.alphaHealth : CONFIG.wolfHealth,
    speed: (alpha ? CONFIG.alphaSpeed : CONFIG.wolfSpeed) * range(rng, 0.9, 1.1),
    attackCooldown: 0,
    angle: 0,
    walkPhase: rng() * 10,
    hurtFlash: 0,
    howl: range(rng, 0, 4),
  };
}

export function createParticles() {
  return [];
}

export function spawnParticles(list, x, y, opts) {
  const count = opts.count ?? 10;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = (opts.speed ?? 90) * (0.4 + Math.random() * 0.8);
    list.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - (opts.up ?? 20),
      life: (opts.life ?? 0.6) * (0.6 + Math.random() * 0.7),
      maxLife: opts.life ?? 0.6,
      size: (opts.size ?? 4) * (0.6 + Math.random() * 0.8),
      color: opts.color ?? '#ffd27a',
      gravity: opts.gravity ?? 160,
    });
  }
}

export function updateParticles(list, dt) {
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.life -= dt;
    if (p.life <= 0) { list.splice(i, 1); continue; }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}

// A floating "+3 Wood" label that rises and fades.
export function createFloaters() {
  return [];
}

export function spawnFloater(list, x, y, text, color) {
  list.push({ x, y, text, color: color ?? '#fff', life: 1.1, maxLife: 1.1 });
}

export function updateFloaters(list, dt) {
  for (let i = list.length - 1; i >= 0; i--) {
    const f = list[i];
    f.life -= dt;
    f.y -= 34 * dt;
    if (f.life <= 0) list.splice(i, 1);
  }
}
