// shots.js — deterministic scenes for the entry's screenshots. Each shot
// stages the same game code (never a mock render): a fixed seed, a fixed
// time of day and a fixed game state, so the pictures are real renders of
// the game and reproducible with ?shot=<name>&seed=1.
//
//   ?shot=start — title over a morning camp (cover)
//   ?shot=play  — day: chopping a tree, campfire and wall already built
//   ?shot=night — night: campfire lit, torches, wolves closing in
//   ?shot=end   — dawn victory after surviving 5 days
import { CONFIG } from './config.js';
import { placeBuildable } from './world.js';
import { createWolf } from './entities.js';

function centerCamera(state) {
  const p = state.player;
  state.camera.x = Math.max(0, Math.min(CONFIG.worldWidth - state.viewW, p.x - state.viewW / 2));
  state.camera.y = Math.max(0, Math.min(CONFIG.worldHeight - state.viewH, p.y - state.viewH / 2));
}

function buildCamp(state, withWalls) {
  const p = state.player;
  // Campfire just up-left of the player, walls around the camp.
  placeBuildable(state.world, 'campfire', p.x - 110, p.y - 80);
  if (withWalls) {
    placeBuildable(state.world, 'wall', p.x - 190, p.y - 40);
    placeBuildable(state.world, 'wall', p.x - 190, p.y + 60);
    placeBuildable(state.world, 'torch', p.x + 90, p.y - 110);
  }
  p.built.campfire = 1;
  p.built.wall = withWalls ? 2 : 0;
  p.built.torch = withWalls ? 1 : 0;
}

function stockInventory(state, inv) {
  Object.assign(state.player.inv, inv);
  state.player.gathered = (inv.wood ?? 0) + (inv.stone ?? 0) + (inv.berries ?? 0) + (inv.meat ?? 0) + (inv.fiber ?? 0);
}

export function stageShot(state, shot) {
  const p = state.player;
  state.toasts = [];
  state.floaters = [];
  state.particles = [];
  state.wolves = [];

  if (shot === 'start') {
    state.phase = 'title';
    state.day = 1;
    state.timeOfDay = 0.24; // bright morning
    stockInventory(state, { wood: 8, stone: 4, berries: 3, meat: 0, fiber: 2 });
    buildCamp(state, true);
    // Nudge the campfire out from behind the title text so the cover
    // shows something built, not just the title.
    if (state.world.campfires[0]) {
      state.world.campfires[0].x = p.x - 300;
      state.world.campfires[0].y = p.y + 60;
    }
    state.objective = 'Gather wood and stone — night is coming.';
  } else if (shot === 'play') {
    state.phase = 'play';
    state.day = 1;
    state.timeOfDay = 0.32; // midday
    stockInventory(state, { wood: 12, stone: 6, berries: 5, meat: 1, fiber: 4 });
    // Stand next to a tree, mid-swing, facing it — then build the camp
    // around the player so the fire, walls and torch are all in frame.
    const tree = state.world.trees.find((t) => Math.hypot(t.x - p.x, t.y - p.y) < 420);
    if (tree) {
      p.x = tree.x - 70;
      p.y = tree.y + 30;
      p.angle = Math.atan2(tree.y - p.y, tree.x - p.x);
      p.swing = 0.45;
      p.moving = true;
      p.walkPhase = 1.2;
    }
    buildCamp(state, true);
    // One wolf prowling at the edge of the clearing — the threat, even by day.
    state.wolves.push(createWolf(p.x + 330, p.y - 190, false, Math.random));
    state.objective = 'Click a tree to chop wood — gather before dark.';
  } else if (shot === 'night') {
    state.phase = 'play';
    state.day = 2;
    state.timeOfDay = 0.74; // deep night
    p.health = 82;
    p.hunger = 64;
    stockInventory(state, { wood: 18, stone: 9, berries: 6, meat: 2, fiber: 5 });
    buildCamp(state, true);
    placeBuildable(state.world, 'torch', p.x + 120, p.y + 90);
    p.built.torch = 2;
    // Wolves closing in from three sides, held back by the firelight.
    state.wolves.push(createWolf(p.x - 240, p.y - 110, false, Math.random));
    state.wolves.push(createWolf(p.x + 230, p.y - 50, false, Math.random));
    state.wolves.push(createWolf(p.x + 60, p.y + 190, true, Math.random));
    for (const w of state.wolves) {
      w.angle = Math.atan2(p.y - w.y, p.x - w.x);
      w.walkPhase = 2;
    }
    p.angle = Math.atan2(state.wolves[0].y - p.y, state.wolves[0].x - p.x);
    p.swing = 0.3;
    state.objective = 'Night is here — stay near the fire!';
  } else if (shot === 'end') {
    state.phase = 'won';
    state.won = true;
    state.day = 6; // after surviving 5 days
    state.timeOfDay = 0.04; // dawn
    p.health = 68;
    p.hunger = 55;
    stockInventory(state, { wood: 24, stone: 12, berries: 8, meat: 3, fiber: 6 });
    p.kills = 7;
    buildCamp(state, true);
    placeBuildable(state.world, 'torch', p.x + 120, p.y + 90);
    p.built.torch = 2;
    state.objective = 'You survived all 5 days in the Wildwood.';
  } else {
    // Unknown shot: just play at midday.
    state.phase = 'play';
    state.timeOfDay = 0.3;
  }
  centerCamera(state);
}
