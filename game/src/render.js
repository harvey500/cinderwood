// render.js — draws everything: the Wildwood, the player, the wolves, the
// day/night light and the HUD. All art is drawn with canvas shapes, so the
// game needs no image files.
import { CONFIG } from './config.js';
import { mulberry32, range } from './random.js';

const TAU = Math.PI * 2;

// Pre-render the ground once per world: grass tiles, speckles and dirt.
export function createGround(world) {
  const g = document.createElement('canvas');
  g.width = CONFIG.worldWidth;
  g.height = CONFIG.worldHeight;
  const c = g.getContext('2d');
  const rng = mulberry32(world.seed ^ 0x9e3779b9);
  const T = CONFIG.tileSize;
  for (let ty = 0; ty < CONFIG.worldHeight / T; ty++) {
    for (let tx = 0; tx < CONFIG.worldWidth / T; tx++) {
      const v = rng();
      c.fillStyle = v < 0.5 ? '#5d8a43' : v < 0.8 ? '#557f3e' : '#648f49';
      c.fillRect(tx * T, ty * T, T, T);
    }
  }
  // Dirt clearing in the middle where the player starts.
  c.fillStyle = '#8a6f4d';
  c.beginPath();
  c.ellipse(CONFIG.worldWidth / 2, CONFIG.worldHeight / 2, 150, 110, 0, 0, TAU);
  c.fill();
  c.fillStyle = '#93795a';
  c.beginPath();
  c.ellipse(CONFIG.worldWidth / 2, CONFIG.worldHeight / 2, 120, 86, 0, 0, TAU);
  c.fill();
  // Grass speckles and pebbles.
  for (let i = 0; i < 5200; i++) {
    const x = rng() * CONFIG.worldWidth;
    const y = rng() * CONFIG.worldHeight;
    c.fillStyle = rng() < 0.6 ? 'rgba(40,70,30,0.35)' : 'rgba(140,180,90,0.3)';
    c.fillRect(x, y, 3, 5);
  }
  return g;
}

function nightFactor(timeOfDay) {
  // 0 = full day, 1 = full night, smooth at the edges.
  const { nightStart, nightEnd } = CONFIG;
  if (timeOfDay < nightStart) return 0;
  if (timeOfDay < nightStart + 0.06) return (timeOfDay - nightStart) / 0.06;
  if (timeOfDay < nightEnd - 0.05) return 1;
  if (timeOfDay < nightEnd) return 1 - (timeOfDay - (nightEnd - 0.05)) / 0.05;
  return 0;
}

function skyTint(timeOfDay) {
  // Warm gold at dusk, deep blue at night.
  const n = nightFactor(timeOfDay);
  const dusk = timeOfDay > CONFIG.nightStart - 0.08 && timeOfDay < CONFIG.nightStart + 0.08
    ? 1 - Math.abs(timeOfDay - CONFIG.nightStart) / 0.08 : 0;
  return { n, dusk };
}

function drawTree(c, t, time) {
  const sway = Math.sin(time * 1.1 + t.sway) * 2;
  // Trunk.
  c.fillStyle = '#6b4a2f';
  c.fillRect(t.x - 5, t.y - 6, 10, 16);
  // Canopy: three layered blobs, darker underneath.
  const s = t.tint;
  c.fillStyle = `rgb(${34 * s | 0},${92 * s | 0},${48 * s | 0})`;
  c.beginPath(); c.arc(t.x + sway * 0.5, t.y - 18, t.r + 6, 0, TAU); c.fill();
  c.fillStyle = `rgb(${46 * s | 0},${122 * s | 0},${62 * s | 0})`;
  c.beginPath(); c.arc(t.x + sway, t.y - 26, t.r + 2, 0, TAU); c.fill();
  c.fillStyle = `rgb(${74 * s | 0},${150 * s | 0},${84 * s | 0})`;
  c.beginPath(); c.arc(t.x + sway * 1.2 - 4, t.y - 32, t.r * 0.55, 0, TAU); c.fill();
  // Damage cracks when chopped.
  if (t.hits < t.maxHits) {
    c.strokeStyle = 'rgba(255,255,255,0.75)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(t.x - 6, t.y - 30); c.lineTo(t.x + 2, t.y - 18); c.lineTo(t.x - 3, t.y - 8);
    c.stroke();
  }
}

function drawRock(c, r) {
  const s = r.tint;
  c.fillStyle = `rgb(${110 * s | 0},${112 * s | 0},${118 * s | 0})`;
  c.beginPath();
  c.ellipse(r.x, r.y, r.r, r.r * 0.78, -0.3, 0, TAU);
  c.fill();
  c.fillStyle = `rgb(${140 * s | 0},${142 * s | 0},${148 * s | 0})`;
  c.beginPath();
  c.ellipse(r.x - r.r * 0.25, r.y - r.r * 0.3, r.r * 0.55, r.r * 0.4, -0.3, 0, TAU);
  c.fill();
  if (r.hits < r.maxHits) {
    c.strokeStyle = 'rgba(255,255,255,0.7)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(r.x - 6, r.y - 8); c.lineTo(r.x + 4, r.y + 2); c.lineTo(r.x - 2, r.y + 8);
    c.stroke();
  }
}

function drawBush(c, b, time) {
  const s = b.tint;
  c.fillStyle = `rgb(${30 * s | 0},${96 * s | 0},${46 * s | 0})`;
  c.beginPath(); c.arc(b.x - 7, b.y, 11, 0, TAU); c.fill();
  c.beginPath(); c.arc(b.x + 7, b.y, 11, 0, TAU); c.fill();
  c.beginPath(); c.arc(b.x, b.y - 7, 12, 0, TAU); c.fill();
  if (b.berries > 0) {
    for (let i = 0; i < b.berries; i++) {
      const a = (i / b.maxBerries) * TAU + b.x;
      const bx = b.x + Math.cos(a) * 9;
      const by = b.y + Math.sin(a) * 6 - 2;
      c.fillStyle = '#d23b5e';
      c.beginPath(); c.arc(bx, by, 3.4, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.6)';
      c.beginPath(); c.arc(bx - 1, by - 1, 1.2, 0, TAU); c.fill();
    }
  }
}

function drawFlame(c, x, y, size, time, seed) {
  const flick = Math.sin(time * 9 + seed) * 0.25 + Math.sin(time * 15 + seed * 2) * 0.15;
  const h = size * (1 + flick * 0.4);
  // Outer flame.
  c.fillStyle = '#e8762a';
  c.beginPath();
  c.moveTo(x - size * 0.55, y);
  c.quadraticCurveTo(x - size * 0.7, y - h * 0.6, x, y - h);
  c.quadraticCurveTo(x + size * 0.7, y - h * 0.6, x + size * 0.55, y);
  c.closePath(); c.fill();
  // Inner flame.
  c.fillStyle = '#ffd23e';
  c.beginPath();
  c.moveTo(x - size * 0.3, y);
  c.quadraticCurveTo(x - size * 0.35, y - h * 0.45, x, y - h * 0.72);
  c.quadraticCurveTo(x + size * 0.35, y - h * 0.45, x + size * 0.3, y);
  c.closePath(); c.fill();
  // Core.
  c.fillStyle = '#fff3b0';
  c.beginPath(); c.ellipse(x, y - h * 0.22, size * 0.14, size * 0.2, 0, 0, TAU); c.fill();
}

function drawCampfire(c, f, time) {
  // Stone ring.
  c.fillStyle = '#8d8d94';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    c.beginPath();
    c.arc(f.x + Math.cos(a) * 20, f.y + Math.sin(a) * 14, 5, 0, TAU);
    c.fill();
  }
  // Logs.
  c.strokeStyle = '#6b4a2f';
  c.lineWidth = 5;
  c.beginPath(); c.moveTo(f.x - 12, f.y + 4); c.lineTo(f.x + 12, f.y - 4); c.stroke();
  c.beginPath(); c.moveTo(f.x + 12, f.y + 4); c.lineTo(f.x - 12, f.y - 4); c.stroke();
  drawFlame(c, f.x, f.y + 2, 13, time, f.flame);
}

function drawWall(c, w) {
  c.fillStyle = '#8a6a42';
  c.fillRect(w.x - 22, w.y - 12, 44, 24);
  c.fillStyle = '#a37c4e';
  c.fillRect(w.x - 22, w.y - 12, 44, 7);
  c.strokeStyle = '#5d4023';
  c.lineWidth = 2;
  for (let i = -1; i <= 1; i++) {
    c.beginPath(); c.moveTo(w.x + i * 15, w.y - 12); c.lineTo(w.x + i * 15, w.y + 12); c.stroke();
  }
  // Damage.
  if (w.hp < w.maxHp) {
    c.fillStyle = `rgba(0,0,0,${0.25 * (1 - w.hp / w.maxHp) + 0.1})`;
    c.fillRect(w.x - 22, w.y - 12, 44, 24);
  }
}

function drawTorch(c, t, time) {
  c.fillStyle = '#6b4a2f';
  c.fillRect(t.x - 3, t.y - 2, 6, 16);
  drawFlame(c, t.x, t.y - 2, 8, time, t.flame);
}

function drawPlayer(c, p, time) {
  c.save();
  c.translate(p.x, p.y);
  const bob = p.moving ? Math.sin(p.walkPhase) * 2 : 0;
  // Shadow.
  c.fillStyle = 'rgba(0,0,0,0.3)';
  c.beginPath(); c.ellipse(0, 14, 15, 6, 0, 0, TAU); c.fill();
  c.rotate(p.angle + Math.PI / 2);
  // Hurt flash.
  const flash = p.hurtFlash > 0 ? 0.55 : 0;
  // Body: green tunic.
  c.fillStyle = flash ? '#ff8a7a' : '#3f7a44';
  c.beginPath(); c.ellipse(0, 2 + bob * 0.3, 13, 15, 0, 0, TAU); c.fill();
  // Belt.
  c.fillStyle = '#5d4023';
  c.fillRect(-11, 4, 22, 4);
  // Head: skin + hood.
  c.fillStyle = flash ? '#ff8a7a' : '#e8b98a';
  c.beginPath(); c.arc(0, -12, 10, 0, TAU); c.fill();
  c.fillStyle = flash ? '#ff8a7a' : '#2e6b34';
  c.beginPath(); c.arc(0, -14, 10.5, Math.PI * 1.05, Math.PI * 1.95); c.fill();
  c.fillRect(-10.5, -16, 21, 5);
  // Axe: held to the side, swings with the attack.
  const swing = p.swing > 0 ? Math.sin(p.swing * Math.PI) * 1.5 : 0;
  c.save();
  c.translate(12, 2);
  c.rotate(0.6 + swing);
  c.strokeStyle = '#7a5230';
  c.lineWidth = 4;
  c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -20); c.stroke();
  c.fillStyle = '#c8ccd4';
  c.beginPath(); c.moveTo(0, -26); c.lineTo(12, -20); c.lineTo(0, -14); c.closePath(); c.fill();
  c.restore();
  // Swing arc flash.
  if (p.swing > 0) {
    c.strokeStyle = `rgba(255,255,255,${0.6 * (1 - p.swing)})`;
    c.lineWidth = 4;
    c.beginPath(); c.arc(0, 0, 46, -0.9 + swing * 0.4, 0.9 + swing * 0.4); c.stroke();
  }
  c.restore();
}

function drawWolf(c, w, time, night) {
  c.save();
  c.translate(w.x, w.y);
  c.fillStyle = 'rgba(0,0,0,0.3)';
  c.beginPath(); c.ellipse(0, 12, 14, 5, 0, 0, TAU); c.fill();
  c.rotate(w.angle + Math.PI / 2);
  const bob = Math.sin(w.walkPhase) * 1.5;
  const body = w.alpha ? '#4a4a58' : '#6f6f7d';
  const flash = w.hurtFlash > 0;
  // Body.
  c.fillStyle = flash ? '#ff9a8a' : body;
  c.beginPath(); c.ellipse(0, 0, 12, 17, 0, 0, TAU); c.fill();
  // Head + snout.
  c.beginPath(); c.arc(0, -16, 9, 0, TAU); c.fill();
  c.fillStyle = flash ? '#ff9a8a' : '#565664';
  c.beginPath(); c.ellipse(0, -24, 5, 7, 0, 0, TAU); c.fill();
  // Ears.
  c.beginPath(); c.moveTo(-8, -20); c.lineTo(-11, -30); c.lineTo(-3, -24); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(8, -20); c.lineTo(11, -30); c.lineTo(3, -24); c.closePath(); c.fill();
  // Tail.
  c.strokeStyle = flash ? '#ff9a8a' : body;
  c.lineWidth = 5;
  c.beginPath(); c.moveTo(0, 15); c.quadraticCurveTo(6, 22 + bob, 2, 26 + bob); c.stroke();
  // Glowing eyes.
  c.fillStyle = night > 0.4 ? '#ffdf4d' : '#ffb13d';
  c.beginPath(); c.arc(-3.5, -18, 1.8, 0, TAU); c.fill();
  c.beginPath(); c.arc(3.5, -18, 1.8, 0, TAU); c.fill();
  c.restore();
  // Health bar for hurt wolves.
  if (w.health < w.maxHealth) {
    c.fillStyle = 'rgba(0,0,0,0.55)';
    c.fillRect(w.x - 18, w.y - 36, 36, 5);
    c.fillStyle = '#e84a3a';
    c.fillRect(w.x - 17, w.y - 35, 34 * (w.health / w.maxHealth), 3);
  }
  // Alpha marker.
  if (w.alpha) {
    c.fillStyle = '#ffb13d';
    c.font = 'bold 13px sans-serif';
    c.textAlign = 'center';
    c.fillText('ALPHA', w.x, w.y - 42);
  }
}

// ---- HUD ----

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function drawBar(c, x, y, w, h, frac, fill, label, icon) {
  c.fillStyle = 'rgba(10,16,12,0.72)';
  roundRect(c, x, y, w, h, 7);
  c.fill();
  c.fillStyle = fill;
  const inner = Math.max(0, Math.min(1, frac));
  if (inner > 0) {
    roundRect(c, x + 3, y + 3, (w - 6) * inner, h - 6, 5);
    c.fill();
  }
  c.fillStyle = '#fff';
  c.font = 'bold 13px sans-serif';
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.fillText(icon, x + 9, y + h / 2 + 0.5);
  c.textAlign = 'right';
  c.fillText(label, x + w - 8, y + h / 2 + 0.5);
  c.strokeStyle = 'rgba(255,255,255,0.35)';
  c.lineWidth = 1.5;
  roundRect(c, x, y, w, h, 7);
  c.stroke();
}

function drawHud(c, state, viewW, viewH) {
  const p = state.player;
  const day = state.day;
  const tod = state.timeOfDay;
  // Top-left: day + clock.
  c.fillStyle = 'rgba(10,16,12,0.72)';
  roundRect(c, 14, 12, 218, 58, 10);
  c.fill();
  c.fillStyle = '#ffe9a8';
  c.font = 'bold 21px sans-serif';
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.fillText(`DAY ${day} / ${CONFIG.winDays}`, 26, 31);
  // Clock dial.
  const cx = 208, cy = 41, cr = 20;
  c.fillStyle = '#1d2b33';
  c.beginPath(); c.arc(cx, cy, cr, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.4)';
  c.lineWidth = 2;
  c.beginPath(); c.arc(cx, cy, cr, 0, TAU); c.stroke();
  const a = -Math.PI / 2 + tod * TAU;
  const isNight = tod >= CONFIG.nightStart && tod < CONFIG.nightEnd;
  c.fillStyle = isNight ? '#cdd8ff' : '#ffd23e';
  c.beginPath();
  c.arc(cx + Math.cos(a) * 12, cy + Math.sin(a) * 12, isNight ? 6 : 7, 0, TAU);
  c.fill();
  c.fillStyle = '#fff';
  c.font = '12px sans-serif';
  c.textAlign = 'left';
  c.fillText(isNight ? 'NIGHT' : tod > CONFIG.nightStart - 0.08 ? 'DUSK' : 'DAY', 26, 56);
  // Health + hunger.
  drawBar(c, 14, 78, 218, 24, p.health / CONFIG.playerMaxHealth, '#d84a3a', `${Math.ceil(p.health)}`, '♥');
  drawBar(c, 14, 108, 218, 24, p.hunger / CONFIG.playerMaxHunger, '#e8a13a', `${Math.ceil(p.hunger)}`, '●');
  // Objective line under the bars.
  c.fillStyle = 'rgba(10,16,12,0.6)';
  roundRect(c, 14, 140, 320, 26, 8);
  c.fill();
  c.fillStyle = '#ffe9a8';
  c.font = '13px sans-serif';
  c.textAlign = 'left';
  c.fillText(state.objective, 24, 153);
  // Hotbar (bottom centre).
  const items = [
    { key: 'Wood', count: p.inv.wood, color: '#a9713f', glyph: '▬' },
    { key: 'Stone', count: p.inv.stone, color: '#9aa0a8', glyph: '◆' },
    { key: 'Berry', count: p.inv.berries, color: '#d23b5e', glyph: '●' },
    { key: 'Meat', count: p.inv.meat, color: '#c96a4a', glyph: '▲' },
    { key: 'Fiber', count: p.inv.fiber, color: '#c9b458', glyph: '≋' },
  ];
  const slot = 62, gap = 8;
  const totalW = items.length * slot + (items.length - 1) * gap;
  const x0 = (viewW - totalW) / 2;
  const y0 = viewH - 78;
  items.forEach((it, i) => {
    const x = x0 + i * (slot + gap);
    c.fillStyle = 'rgba(10,16,12,0.72)';
    roundRect(c, x, y0, slot, slot, 9);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.35)';
    c.lineWidth = 1.5;
    roundRect(c, x, y0, slot, slot, 9);
    c.stroke();
    c.fillStyle = it.color;
    c.font = 'bold 20px sans-serif';
    c.textAlign = 'center';
    c.fillText(it.glyph, x + slot / 2, y0 + 26);
    c.fillStyle = '#fff';
    c.font = 'bold 15px sans-serif';
    c.fillText(`${it.count}`, x + slot / 2, y0 + 48);
    c.fillStyle = 'rgba(255,255,255,0.65)';
    c.font = '10px sans-serif';
    c.fillText(it.key, x + slot / 2, y0 + 58);
  });
  // Build menu (bottom right): 1 campfire, 2 wall, 3 torch.
  const builds = [
    { key: '1', name: 'Campfire', cost: '5 wood · 3 stone', ok: state.canAfford.campfire, built: p.built.campfire },
    { key: '2', name: 'Wall', cost: '4 wood', ok: state.canAfford.wall, built: p.built.wall },
    { key: '3', name: 'Torch', cost: '2 wood · 2 fiber', ok: state.canAfford.torch, built: p.built.torch },
  ];
  const bw = 196, bh = 40;
  builds.forEach((b, i) => {
    const x = viewW - bw - 14;
    const y = viewH - 14 - (builds.length - i) * (bh + 8);
    c.fillStyle = b.ok ? 'rgba(30,52,32,0.85)' : 'rgba(10,16,12,0.72)';
    roundRect(c, x, y, bw, bh, 8);
    c.fill();
    c.strokeStyle = b.ok ? '#7ec850' : 'rgba(255,255,255,0.25)';
    c.lineWidth = 1.5;
    roundRect(c, x, y, bw, bh, 8);
    c.stroke();
    c.fillStyle = '#fff';
    c.font = 'bold 13px sans-serif';
    c.textAlign = 'left';
    c.fillText(`[${b.key}] ${b.name}  ×${b.built}`, x + 10, y + 15);
    c.fillStyle = 'rgba(255,255,255,0.7)';
    c.font = '11px sans-serif';
    c.fillText(b.cost, x + 10, y + 31);
  });
  // Controls hint (bottom left).
  c.fillStyle = 'rgba(10,16,12,0.55)';
  roundRect(c, 14, viewH - 40, 330, 26, 8);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.85)';
  c.font = '12px sans-serif';
  c.textAlign = 'left';
  c.fillText('WASD move · Click / Space chop & fight · E eat · M mute', 24, viewH - 27);
  // Toasts (top centre).
  state.toasts.forEach((t, i) => {
    const alpha = Math.min(1, t.life / 0.5);
    c.globalAlpha = alpha;
    c.font = 'bold 15px sans-serif';
    const w = c.measureText(t.text).width + 28;
    c.fillStyle = 'rgba(10,16,12,0.78)';
    roundRect(c, (viewW - w) / 2, 14 + i * 34, w, 28, 8);
    c.fill();
    c.fillStyle = t.color ?? '#ffe9a8';
    c.textAlign = 'center';
    c.fillText(t.text, viewW / 2, 14 + i * 34 + 14.5);
    c.globalAlpha = 1;
  });
}

function drawTitle(c, state, viewW, viewH) {
  c.fillStyle = 'rgba(6,12,9,0.55)';
  c.fillRect(0, 0, viewW, viewH);
  c.textAlign = 'center';
  c.fillStyle = '#ffd23e';
  c.font = 'bold 64px Georgia, serif';
  c.fillText('CINDERWOOD', viewW / 2, viewH / 2 - 96);
  c.fillStyle = '#fff';
  c.font = '24px Georgia, serif';
  c.fillText('Keep the fire alive.', viewW / 2, viewH / 2 - 58);
  c.font = '16px sans-serif';
  c.fillStyle = 'rgba(255,255,255,0.9)';
  c.fillText('Gather wood and stone by day. Build a campfire, raise walls.', viewW / 2, viewH / 2 - 8);
  c.fillText('When night falls the wolves come. Survive 5 dawns to be rescued.', viewW / 2, viewH / 2 + 18);
  c.fillStyle = '#ffe9a8';
  c.font = 'bold 20px sans-serif';
  c.fillText('Click or press Enter to play', viewW / 2, viewH / 2 + 66);
  c.fillStyle = 'rgba(255,255,255,0.65)';
  c.font = '14px sans-serif';
  c.fillText('WASD move · Click / Space chop & fight · 1/2/3 build · E eat', viewW / 2, viewH / 2 + 96);
}

function drawEndScreen(c, state, viewW, viewH) {
  c.fillStyle = state.won ? 'rgba(20,40,24,0.62)' : 'rgba(20,8,8,0.62)';
  c.fillRect(0, 0, viewW, viewH);
  c.textAlign = 'center';
  c.fillStyle = state.won ? '#ffd23e' : '#ff7a6a';
  c.font = 'bold 52px Georgia, serif';
  c.fillText(state.won ? 'RESCUED AT DAWN' : 'THE FIRE WENT OUT', viewW / 2, viewH / 2 - 70);
  c.fillStyle = '#fff';
  c.font = '20px sans-serif';
  c.fillText(
    state.won
      ? `You survived all ${CONFIG.winDays} days in the Wildwood.`
      : `You survived ${state.day - 1} day${state.day - 1 === 1 ? '' : 's'} — the wolves feast tonight.`,
    viewW / 2, viewH / 2 - 28,
  );
  c.font = '16px sans-serif';
  c.fillStyle = 'rgba(255,255,255,0.9)';
  c.fillText(
    `Days: ${state.day - 1} · Gathered: ${state.player.gathered} · Wolves beaten: ${state.player.kills} · Built: ${state.player.built.campfire} campfires, ${state.player.built.wall} walls`,
    viewW / 2, viewH / 2 + 8,
  );
  c.fillStyle = '#ffe9a8';
  c.font = 'bold 18px sans-serif';
  c.fillText('Press R to play again', viewW / 2, viewH / 2 + 52);
}

// ---- main draw ----

export function drawGame(ctx, state, ground, viewW, viewH) {
  const c = ctx;
  const { world, player, camera, time } = state;
  const tod = state.timeOfDay;
  const { n: night, dusk } = skyTint(tod);

  c.save();
  // Camera.
  c.translate(-camera.x, -camera.y);
  // Ground.
  c.drawImage(ground, 0, 0);
  // Pond.
  c.fillStyle = '#3f7fa8';
  c.beginPath(); c.ellipse(world.pond.x, world.pond.y, world.pond.r, world.pond.r * 0.78, 0, 0, TAU); c.fill();
  c.fillStyle = '#5a9cc4';
  c.beginPath(); c.ellipse(world.pond.x - 20, world.pond.y - 14, world.pond.r * 0.7, world.pond.r * 0.5, 0, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.35)';
  c.lineWidth = 3;
  c.beginPath(); c.ellipse(world.pond.x, world.pond.y, world.pond.r, world.pond.r * 0.78, 0, 0, TAU); c.stroke();
  // Flowers.
  for (const f of world.flowers) {
    c.fillStyle = f.color;
    c.beginPath(); c.arc(f.x, f.y, 3, 0, TAU); c.fill();
  }
  // Stumps where trees fell.
  for (const s of world.stumps) {
    c.fillStyle = '#7a5230';
    c.beginPath(); c.arc(s.x, s.y, 10, 0, TAU); c.fill();
    c.fillStyle = '#a97a4e';
    c.beginPath(); c.arc(s.x, s.y, 7, 0, TAU); c.fill();
  }
  // Bushes, rocks, walls, campfires, torches (sorted by y with the player).
  const drawables = [];
  for (const b of world.bushes) drawables.push({ y: b.y, fn: () => drawBush(c, b, time) });
  for (const r of world.rocks) drawables.push({ y: r.y, fn: () => drawRock(c, r) });
  for (const w of world.walls) drawables.push({ y: w.y, fn: () => drawWall(c, w) });
  for (const f of world.campfires) drawables.push({ y: f.y, fn: () => drawCampfire(c, f, time) });
  for (const t of world.torches) drawables.push({ y: t.y, fn: () => drawTorch(c, t, time) });
  for (const t of world.trees) drawables.push({ y: t.y, fn: () => drawTree(c, t, time) });
  for (const w of state.wolves) drawables.push({ y: w.y, fn: () => drawWolf(c, w, time, night) });
  drawables.push({ y: player.y, fn: () => drawPlayer(c, player, time) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();
  // Particles.
  for (const p of state.particles) {
    c.globalAlpha = Math.max(0, p.life / p.maxLife);
    c.fillStyle = p.color;
    c.beginPath(); c.arc(p.x, p.y, p.size, 0, TAU); c.fill();
  }
  c.globalAlpha = 1;
  // Floaters.
  c.font = 'bold 15px sans-serif';
  c.textAlign = 'center';
  for (const f of state.floaters) {
    c.globalAlpha = Math.max(0, f.life / f.maxLife);
    c.fillStyle = f.color;
    c.fillText(f.text, f.x, f.y);
  }
  c.globalAlpha = 1;
  // Build ghost: where the selected building would go.
  if (state.buildMode) {
    const m = state.mouseWorld;
    c.globalAlpha = 0.55;
    c.strokeStyle = state.buildOk ? '#7ec850' : '#e84a3a';
    c.lineWidth = 2;
    c.beginPath(); c.arc(m.x, m.y, 30, 0, TAU); c.stroke();
    c.globalAlpha = 1;
    c.fillStyle = '#fff';
    c.font = '13px sans-serif';
    c.textAlign = 'center';
    c.fillText(state.buildError ?? `Click to place — ${state.buildMode}`, m.x, m.y - 38);
  }
  // Aim indicator: faint line from player toward the mouse when fighting range.
  if (state.phase === 'play' && !state.buildMode) {
    c.strokeStyle = 'rgba(255,255,255,0.18)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(player.x, player.y);
    c.lineTo(player.x + Math.cos(player.angle) * 52, player.y + Math.sin(player.angle) * 52);
    c.stroke();
  }
  c.restore();

  // ---- light & sky ----
  // Dusk warmth, then night darkness with holes cut around every light.
  if (dusk > 0.05) {
    c.fillStyle = `rgba(232,120,42,${0.12 * dusk * (1 - night)})`;
    c.fillRect(0, 0, viewW, viewH);
  }
  if (night > 0.02) {
    const dark = document.createElement('canvas');
    dark.width = viewW;
    dark.height = viewH;
    const dc = dark.getContext('2d');
    dc.fillStyle = `rgba(8,12,42,${0.62 * night})`;
    dc.fillRect(0, 0, viewW, viewH);
    dc.globalCompositeOperation = 'destination-out';
    const hole = (wx, wy, r, strength) => {
      const sx = wx - camera.x;
      const sy = wy - camera.y;
      if (sx < -r || sy < -r || sx > viewW + r || sy > viewH + r) return;
      const g2 = dc.createRadialGradient(sx, sy, 10, sx, sy, r);
      g2.addColorStop(0, `rgba(0,0,0,${strength})`);
      g2.addColorStop(1, 'rgba(0,0,0,0)');
      dc.fillStyle = g2;
      dc.beginPath(); dc.arc(sx, sy, r, 0, TAU); dc.fill();
    };
    hole(player.x, player.y, 130, 0.75);
    for (const f of world.campfires) hole(f.x, f.y - 8, CONFIG.campfireLightRadius, 0.95);
    for (const t of world.torches) hole(t.x, t.y - 6, CONFIG.torchLightRadius, 0.9);
    c.drawImage(dark, 0, 0);
    // Warm glow on top of the darkness around fires.
    c.globalCompositeOperation = 'lighter';
    const glow = (wx, wy, r, alpha) => {
      const sx = wx - camera.x;
      const sy = wy - camera.y;
      if (sx < -r || sy < -r || sx > viewW + r || sy > viewH + r) return;
      const g2 = c.createRadialGradient(sx, sy, 8, sx, sy, r);
      g2.addColorStop(0, `rgba(255,170,60,${alpha})`);
      g2.addColorStop(1, 'rgba(255,170,60,0)');
      c.fillStyle = g2;
      c.beginPath(); c.arc(sx, sy, r, 0, TAU); c.fill();
    };
    for (const f of world.campfires) glow(f.x, f.y - 8, 190, 0.22 * night + 0.05);
    for (const t of world.torches) glow(t.x, t.y - 6, 120, 0.2 * night + 0.04);
    c.globalCompositeOperation = 'source-over';
  }

  // Vignette.
  const vg = c.createRadialGradient(viewW / 2, viewH / 2, viewH * 0.45, viewW / 2, viewH / 2, viewH * 0.85);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.28)');
  c.fillStyle = vg;
  c.fillRect(0, 0, viewW, viewH);

  // HUD + screens.
  if (state.phase === 'title') {
    drawHud(c, state, viewW, viewH);
    drawTitle(c, state, viewW, viewH);
  } else if (state.phase === 'play') {
    drawHud(c, state, viewW, viewH);
  } else {
    drawHud(c, state, viewW, viewH);
    drawEndScreen(c, state, viewW, viewH);
  }
}
