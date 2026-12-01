// main.js — the game loop and rules: movement, gathering, building, the
// day/night cycle, wolves, hunger and winning or losing.
import { CONFIG } from './config.js';
import { createWorld, nearestGatherable, placeBuildable, blockedAt } from './world.js';
import { createInput } from './input.js';
import { createPlayer, createWolf, createParticles, spawnParticles, updateParticles, createFloaters, spawnFloater, updateFloaters } from './entities.js';
import { createGround, drawGame } from './render.js';
import { sfx, unlockAudio, toggleMute } from './audio.js';
import { hashSeed } from './random.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const seed = seedParam ? (Number.isFinite(+seedParam) ? +seedParam : hashSeed(seedParam)) : 1;
const shot = params.get('shot');

const world = createWorld(seed);
const ground = createGround(world);
const input = createInput(canvas);

const state = {
  world,
  player: createPlayer(CONFIG.worldWidth / 2, CONFIG.worldHeight / 2),
  wolves: [],
  particles: createParticles(),
  floaters: createFloaters(),
  toasts: [],
  camera: { x: 0, y: 0 },
  mouseWorld: { x: 0, y: 0 },
  phase: 'title', // title | play | over | won
  day: 1,
  timeOfDay: 0.22, // 0 = dawn, 0.58 = dusk, 0.75 = night
  time: 0,
  won: false,
  buildMode: null, // 'campfire' | 'wall' | 'torch' | null
  buildOk: false,
  buildError: null,
  canAfford: { campfire: false, wall: false, torch: false },
  objective: 'Gather wood and stone — night is coming.',
  nightSpawned: false,
  frozen: false, // screenshot mode: no game logic advances
  viewW: 1280,
  viewH: 720,
};

function toast(text, color) {
  state.toasts.push({ text, color: color ?? '#ffe9a8', life: 3.2 });
  if (state.toasts.length > 3) state.toasts.shift();
}

function updateCanAfford() {
  const inv = state.player.inv;
  state.canAfford.campfire = inv.wood >= CONFIG.costCampfire.wood && inv.stone >= CONFIG.costCampfire.stone;
  state.canAfford.wall = inv.wood >= CONFIG.costWall.wood;
  state.canAfford.torch = inv.wood >= CONFIG.costTorch.wood && inv.fiber >= CONFIG.costTorch.fiber;
}

function payCost(cost) {
  const inv = state.player.inv;
  for (const [k, v] of Object.entries(cost)) inv[k] -= v;
}

function tryBuild(kind) {
  const p = state.player;
  const cost = kind === 'campfire' ? CONFIG.costCampfire : kind === 'wall' ? CONFIG.costWall : CONFIG.costTorch;
  const afford = kind === 'campfire' ? state.canAfford.campfire : kind === 'wall' ? state.canAfford.wall : state.canAfford.torch;
  if (!afford) {
    const need = Object.entries(cost).map(([k, v]) => `${v} ${k}`).join(' + ');
    toast(`Need ${need} to build a ${kind}.`, '#ff9a8a');
    return;
  }
  const err = placeBuildable(world, kind, state.mouseWorld.x, state.mouseWorld.y);
  if (err) {
    state.buildError = err;
    toast(err, '#ff9a8a');
    return;
  }
  payCost(cost);
  p.built[kind]++;
  sfx.build();
  spawnParticles(state.particles, state.mouseWorld.x, state.mouseWorld.y, { count: 14, color: '#c9a35a', speed: 70 });
  toast(`${kind === 'campfire' ? 'Campfire' : kind === 'wall' ? 'Wall' : 'Torch'} built!`, '#9fe08a');
  state.buildMode = null;
}

function eat() {
  const p = state.player;
  if (p.inv.berries > 0) {
    p.inv.berries--;
    p.hunger = Math.min(CONFIG.playerMaxHunger, p.hunger + CONFIG.berryFood);
    sfx.eat();
    spawnFloater(state.floaters, p.x, p.y - 26, `+${CONFIG.berryFood} food`, '#9fe08a');
    return;
  }
  if (p.inv.meat > 0) {
    p.inv.meat--;
    p.hunger = Math.min(CONFIG.playerMaxHunger, p.hunger + CONFIG.meatFood);
    p.health = Math.max(1, p.health - 4); // raw meat: filling, but rough on the stomach
    sfx.eat();
    spawnFloater(state.floaters, p.x, p.y - 26, `+${CONFIG.meatFood} food, -4 health (raw)`, '#ffb13d');
    return;
  }
  toast('Nothing to eat — pick berries from a bush.', '#ff9a8a');
}

function swingAxe() {
  const p = state.player;
  if (p.axeCooldown > 0 || state.phase !== 'play') return;
  p.axeCooldown = CONFIG.axeCooldownSec;
  p.swing = 0.001;
  p.swingAngle = p.angle;
  sfx.chop();
  // What did the swing hit? Nearest gatherable or wolf inside the arc.
  const reach = CONFIG.axeRange + 30;
  const target = nearestGatherable(world, p.x + Math.cos(p.angle) * 30, p.y + Math.sin(p.angle) * 30, reach);
  let hitWolf = null;
  let bestD = reach;
  for (const w of state.wolves) {
    const d = Math.hypot(w.x - p.x, w.y - p.y) - w.r;
    const ang = Math.abs(((Math.atan2(w.y - p.y, w.x - p.x) - p.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (d < bestD && ang < CONFIG.axeArc) { bestD = d; hitWolf = w; }
  }
  if (hitWolf) {
    hitWolf.health -= CONFIG.axeDamage;
    hitWolf.hurtFlash = 0.18;
    hitWolf.x += Math.cos(p.angle) * 14;
    hitWolf.y += Math.sin(p.angle) * 14;
    sfx.wolfHit();
    spawnParticles(state.particles, hitWolf.x, hitWolf.y, { count: 8, color: '#ff6a5a', speed: 110 });
    if (hitWolf.health <= 0) {
      state.wolves.splice(state.wolves.indexOf(hitWolf), 1);
      p.kills++;
      p.inv.meat += 1;
      p.inv.fiber += 1;
      sfx.wolfDie();
      spawnFloater(state.floaters, hitWolf.x, hitWolf.y - 20, '+1 meat · +1 fiber', '#ffe9a8');
      spawnParticles(state.particles, hitWolf.x, hitWolf.y, { count: 18, color: '#8a8a99', speed: 130 });
    }
    return;
  }
  if (!target) return;
  const { kind, item } = target;
  const ang = Math.abs(((Math.atan2(item.y - p.y, item.x - p.x) - p.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
  if (ang > CONFIG.axeArc) return;
  if (kind === 'tree') {
    item.hits--;
    spawnParticles(state.particles, item.x, item.y, { count: 7, color: '#a9713f', speed: 90 });
    if (item.hits <= 0) {
      world.trees.splice(world.trees.indexOf(item), 1);
      world.stumps.push({ x: item.x, y: item.y });
      p.inv.wood += CONFIG.treeWood;
      p.inv.fiber += 1;
      p.gathered += CONFIG.treeWood + 1;
      spawnFloater(state.floaters, item.x, item.y - 24, `+${CONFIG.treeWood} wood · +1 fiber`, '#ffe9a8');
      sfx.pickup();
    }
  } else if (kind === 'rock') {
    item.hits--;
    spawnParticles(state.particles, item.x, item.y, { count: 7, color: '#9aa0a8', speed: 90 });
    if (item.hits <= 0) {
      world.rocks.splice(world.rocks.indexOf(item), 1);
      p.inv.stone += CONFIG.rockStone;
      p.gathered += CONFIG.rockStone;
      spawnFloater(state.floaters, item.x, item.y - 24, `+${CONFIG.rockStone} stone`, '#ffe9a8');
      sfx.pickup();
    }
  } else if (kind === 'bush') {
    if (item.berries > 0) {
      const got = item.berries;
      item.berries = 0;
      p.inv.berries += got;
      p.gathered += got;
      spawnFloater(state.floaters, item.x, item.y - 24, `+${got} berries`, '#ff8aa5');
      spawnParticles(state.particles, item.x, item.y, { count: 8, color: '#d23b5e', speed: 70 });
      sfx.pickup();
    } else {
      toast('This bush has no berries left — they grow back at dawn.', '#ffe9a8');
    }
  }
}

function spawnNightWolves() {
  const p = state.player;
  const nightIndex = Math.min(state.day - 1, CONFIG.wolvesPerNight.length - 1);
  const count = CONFIG.wolvesPerNight[nightIndex];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.8;
    const d = 620 + Math.random() * 160;
    const x = Math.max(60, Math.min(CONFIG.worldWidth - 60, p.x + Math.cos(a) * d));
    const y = Math.max(60, Math.min(CONFIG.worldHeight - 60, p.y + Math.sin(a) * d));
    state.wolves.push(createWolf(x, y, false, Math.random));
  }
  if (state.day >= 3) {
    const a = Math.random() * Math.PI * 2;
    state.wolves.push(createWolf(
      Math.max(60, Math.min(CONFIG.worldWidth - 60, p.x + Math.cos(a) * 700)),
      Math.max(60, Math.min(CONFIG.worldHeight - 60, p.y + Math.sin(a) * 700)),
      true, Math.random,
    ));
    toast('Something bigger is out there tonight…', '#ff9a8a');
  }
  sfx.wolfHowl();
  toast(`Night ${state.day}: ${count} wolves are closing in!`, '#ff9a8a');
}

function updateWolves(dt) {
  const p = state.player;
  for (let i = state.wolves.length - 1; i >= 0; i--) {
    const w = state.wolves[i];
    w.attackCooldown -= dt;
    w.hurtFlash -= dt;
    w.walkPhase += dt * 9;
    const dx = p.x - w.x;
    const dy = p.y - w.y;
    const d = Math.hypot(dx, dy) || 1;
    w.angle = Math.atan2(dy, dx);
    // Wolves fear lit campfires: keep their distance.
    let fearX = 0, fearY = 0;
    for (const f of world.campfires) {
      const fd = Math.hypot(w.x - f.x, w.y - f.y);
      if (fd < CONFIG.wolfFearOfFire) {
        fearX += ((w.x - f.x) / (fd || 1)) * (CONFIG.wolfFearOfFire - fd);
        fearY += ((w.y - f.y) / (fd || 1)) * (CONFIG.wolfFearOfFire - fd);
      }
    }
    let mx = (dx / d) * w.speed + fearX * 3;
    let my = (dy / d) * w.speed + fearY * 3;
    const ml = Math.hypot(mx, my) || 1;
    const step = Math.min(w.speed, ml);
    const nx = w.x + (mx / ml) * step * dt;
    const ny = w.y + (my / ml) * step * dt;
    // Walls and trees block wolves; slide along them.
    if (!blockedAt(world, nx, w.y, w.r)) w.x = nx;
    if (!blockedAt(world, w.x, ny, w.r)) w.y = ny;
    // Attack the player.
    if (d < w.r + p.r + 6 && w.attackCooldown <= 0) {
      w.attackCooldown = CONFIG.wolfAttackCooldownSec;
      const dmg = w.alpha ? CONFIG.alphaDamage : CONFIG.wolfDamage;
      p.health -= dmg;
      p.hurtFlash = 0.3;
      p.x += (dx / d) * -14;
      p.y += (dy / d) * -14;
      sfx.hurt();
      spawnParticles(state.particles, p.x, p.y, { count: 8, color: '#ff6a5a', speed: 110 });
      if (p.health <= 0) {
        p.health = 0;
        endGame(false);
      }
    }
  }
}

function endGame(won) {
  state.phase = won ? 'won' : 'over';
  state.won = won;
  state.buildMode = null;
  if (won) sfx.win();
  else sfx.gameOver();
}

function dawn() {
  state.day++;
  state.nightSpawned = false;
  state.wolves = [];
  // Berries grow back.
  for (const b of world.bushes) b.berries = b.maxBerries;
  state.player.health = Math.min(CONFIG.playerMaxHealth, state.player.health + 12);
  sfx.dawn();
  if (state.day > CONFIG.winDays) {
    endGame(true);
    return;
  }
  state.objective = `Day ${state.day} — gather, build, and be ready for night.`;
  toast(`Dawn of day ${state.day}. The rescue comes after day ${CONFIG.winDays}.`, '#9fe08a');
}

function update(dt) {
  const p = state.player;
  state.time += dt;
  if (state.phase !== 'play') return;

  // Day/night clock.
  const prevTod = state.timeOfDay;
  state.timeOfDay += dt / CONFIG.dayLengthSec;
  if (state.timeOfDay >= 1) {
    state.timeOfDay -= 1;
    dawn();
    if (state.phase !== 'play') return;
  }
  if (prevTod < CONFIG.nightStart && state.timeOfDay >= CONFIG.nightStart) {
    sfx.dusk();
    state.objective = 'Night is here — stay near the fire!';
    toast('Dusk falls. The wolves are coming.', '#ff9a8a');
  }
  if (!state.nightSpawned && state.timeOfDay >= CONFIG.nightStart + 0.04) {
    state.nightSpawned = true;
    spawnNightWolves();
  }
  const isNight = state.timeOfDay >= CONFIG.nightStart && state.timeOfDay < CONFIG.nightEnd;

  // Hunger.
  p.hunger -= CONFIG.hungerDrainPerSec * dt * (isNight ? 1.25 : 1);
  if (p.hunger <= 0) {
    p.hunger = 0;
    p.health -= CONFIG.starveDamagePerSec * dt;
    if (p.health <= 0) { p.health = 0; endGame(false); return; }
  }
  // Campfire warmth heals.
  for (const f of world.campfires) {
    if (Math.hypot(p.x - f.x, p.y - f.y) < 150) {
      p.health = Math.min(CONFIG.playerMaxHealth, p.health + CONFIG.campfireHealPerSec * dt);
    }
  }
  p.hurtFlash = Math.max(0, p.hurtFlash - dt);
  p.axeCooldown = Math.max(0, p.axeCooldown - dt);
  if (p.swing > 0) {
    p.swing += dt / 0.28;
    if (p.swing >= 1) p.swing = 0;
  }

  // Movement.
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const ml = Math.hypot(mx, my);
  p.moving = ml > 0;
  if (ml > 0) {
    mx /= ml; my /= ml;
    p.walkPhase += dt * 11;
    const nx = p.x + mx * CONFIG.playerSpeed * dt;
    const ny = p.y + my * CONFIG.playerSpeed * dt;
    if (!blockedAt(world, nx, p.y, p.r)) p.x = nx;
    if (!blockedAt(world, p.x, ny, p.r)) p.y = ny;
    p.x = Math.max(p.r, Math.min(CONFIG.worldWidth - p.r, p.x));
    p.y = Math.max(p.r, Math.min(CONFIG.worldHeight - p.r, p.y));
  }

  // Face the mouse.
  const wx = state.mouseWorld.x;
  const wy = state.mouseWorld.y;
  p.angle = Math.atan2(wy - p.y, wx - p.x);

  // Keys.
  if (input.wasPressed('KeyE')) eat();
  if (input.wasPressed('KeyM')) toast(toggleMute() ? 'Sound off.' : 'Sound on.');
  if (input.wasPressed('Digit1')) state.buildMode = state.buildMode === 'campfire' ? null : 'campfire';
  if (input.wasPressed('Digit2')) state.buildMode = state.buildMode === 'wall' ? null : 'wall';
  if (input.wasPressed('Digit3')) state.buildMode = state.buildMode === 'torch' ? null : 'torch';
  if (input.wasPressed('Escape')) state.buildMode = null;
  if (input.wasPressed('Space')) swingAxe();

  // Mouse click: build, or swing.
  if (input.consumeClick()) {
    unlockAudio();
    if (state.buildMode) tryBuild(state.buildMode);
    else swingAxe();
  }

  // Build ghost validity.
  if (state.buildMode) {
    const err = (() => {
      const m = state.mouseWorld;
      if (m.x < 70 || m.y < 70 || m.x > CONFIG.worldWidth - 70 || m.y > CONFIG.worldHeight - 70) return 'Too close to the edge.';
      for (const t of world.trees) if (Math.hypot(m.x - t.x, m.y - t.y) < t.r + 34) return 'A tree is in the way.';
      for (const r of world.rocks) if (Math.hypot(m.x - r.x, m.y - r.y) < r.r + 34) return 'A rock is in the way.';
      return null;
    })();
    state.buildError = err;
    state.buildOk = !err;
  }

  updateCanAfford();
  updateWolves(dt);
  updateParticles(state.particles, dt);
  updateFloaters(state.floaters, dt);
  for (const t of state.toasts) t.life -= dt;
  state.toasts = state.toasts.filter((t) => t.life > 0);

  // Camera follows the player.
  const vw = state.viewW;
  const vh = state.viewH;
  state.camera.x = Math.max(0, Math.min(CONFIG.worldWidth - vw, p.x - vw / 2));
  state.camera.y = Math.max(0, Math.min(CONFIG.worldHeight - vh, p.y - vh / 2));

  // Objective hint.
  if (!isNight && state.day === 1 && p.gathered === 0) {
    state.objective = 'Click a tree to chop wood — gather before dark.';
  }
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  state.viewW = w;
  state.viewH = h;
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  // Mouse in world coordinates.
  state.mouseWorld.x = state.camera.x + input.mouseX;
  state.mouseWorld.y = state.camera.y + input.mouseY;
  if (!state.frozen) update(dt);
  else state.time += dt; // flames still flicker in screenshots
  drawGame(ctx, state, ground, state.viewW, state.viewH);
  input.endFrame();
  // Screen-reader status, throttled.
  if (state.phase === 'play' && (frame.statusAt ?? 0) + 1000 < now) {
    frame.statusAt = now;
    statusEl.textContent = `Day ${state.day}, health ${Math.ceil(state.player.health)}, hunger ${Math.ceil(state.player.hunger)}, wood ${state.player.inv.wood}, stone ${state.player.inv.stone}.`;
  }
}

function startGame() {
  state.phase = 'play';
  unlockAudio();
  toast('Gather wood and stone. Build before nightfall!', '#ffe9a8');
}

window.addEventListener('keydown', (e) => {
  if (state.phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) startGame();
  if ((state.phase === 'over' || state.phase === 'won') && e.code === 'KeyR') location.reload();
});
canvas.addEventListener('mousedown', () => {
  if (state.phase === 'title') startGame();
});

resize();
window.addEventListener('resize', resize);
// Camera starts centred on the player.
state.camera.x = Math.max(0, Math.min(CONFIG.worldWidth - state.viewW, state.player.x - state.viewW / 2));
state.camera.y = Math.max(0, Math.min(CONFIG.worldHeight - state.viewH, state.player.y - state.viewH / 2));

if (shot) {
  stageShot(state, shot, seed);
  state.frozen = true;
}
// Debug handle for play-testing (read-only from the console).
window.__cinderwood = state;
updateCanAfford();
requestAnimationFrame(frame);
