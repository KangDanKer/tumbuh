// The five screenshot scenes behind ?shot=start|play|tree|island|end: each starts a fresh island from
// the seed, tends the real garden with the game's own growth rules (sprouts, saplings, blooms and a
// fully grown amberwood tree), places a few blocks and sets the camera. Nothing is drawn by hand;
// the renderer paints these scenes exactly as it paints play.
import { MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { GLOW, GOAL, SEASON, STONE, WATER_CAP, WOOD } from './config.js';

function garden(game) {
  return game.world.state.garden;
}

function plotFor(game, dx, dz) {
  const g = garden(game);
  return game.growth.plotAt(g.x + dx, g.y, g.z + dz);
}

/** Plant a seed in a garden plot and set how far it has grown (2 is a bloom, and a tree for amberwood). */
function seed(game, dx, dz, kind, stage, watered = false) {
  const plot = plotFor(game, dx, dz);
  if (!plot) return null;
  if (!game.growth.plantAt(plot, kind)) return plot;
  if (stage >= 2) game.growth.setStage(plot, 2);
  else {
    plot.plant.stage = stage;
    plot.plant.watered = watered;
  }
  return plot;
}

function put(game, x, y, z, id) {
  if (game.world.get(x, y, z) === 0) game.world.set(x, y, z, id);
}

function camera(game, x, z, lift, yaw, pitch) {
  const top = game.world.topAt(Math.floor(x), Math.floor(z));
  game.player.teleport(x, top + 1 + lift, z);
  game.look.yaw = yaw;
  game.look.pitch = pitch;
}

/** Stand at an exact eye height, for a scene that looks down on the garden rather than along it. */
function eyeAt(game, x, y, z, yaw, pitch) {
  game.player.teleport(x, y, z);
  game.look.yaw = yaw;
  game.look.pitch = pitch;
}

function lookToward(game, fromX, fromZ, toX, toZ) {
  return Math.atan2(toX - fromX, -(toZ - fromZ));
}

/** A few stone and glow blocks so the scenes show placed building beside the grown blocks. */
function buildLamp(game, x, z) {
  const g = garden(game);
  put(game, x, g.y + 1, z, STONE);
  put(game, x, g.y + 2, z, STONE);
  put(game, x, g.y + 3, z, GLOW);
}

function stageStart(game) {
  game.reset();
  seed(game, -2, 0, 'fern', 2);
  seed(game, -1, 0, 'stonebud', 1, true);
  seed(game, 0, 0, 'glowcap', 2);
  seed(game, 1, 0, 'moss', 1);
  seed(game, -2, 1, 'moss', 2);
  seed(game, -1, 1, 'glowcap', 0);
  seed(game, 1, -1, 'amberwood', 2);
  const g = garden(game);
  buildLamp(game, g.x + 4, g.z + 3);
  game.run.season = SEASON;
  game.run.message = '';
  game.run.messageTime = 0;
  game.run.mode = MODE_TITLE;
  camera(game, g.x - 7.5, g.z + 8.5, 0, lookToward(game, g.x - 7.5, g.z + 8.5, g.x + 2, g.z), -0.24);
}

function stagePlay(game) {
  game.reset();
  seed(game, -2, 0, 'fern', 2);
  seed(game, -1, 0, 'stonebud', 1, true);
  seed(game, 0, 0, 'glowcap', 0);
  seed(game, 1, 0, 'moss', 2);
  seed(game, -2, 1, 'fern', 1);
  seed(game, 0, 1, 'glowcap', 2);
  seed(game, 1, 1, 'stonebud', 0);
  const g = garden(game);
  buildLamp(game, g.x + 4, g.z + 2);
  for (let i = 0; i < 3; i += 1) put(game, g.x + 2 + i, g.y + 1, g.z + 3, WOOD);
  game.run.season = 137;
  game.run.water = 4;
  game.run.message = 'Watered — it will grow if you give it a moment';
  game.run.messageTime = 3;
  game.run.mode = MODE_PLAY;
  camera(game, g.x - 0.5, g.z + 5.2, 0, 0.2, -0.3);
  game.refreshTarget();
}

function stageTree(game) {
  game.reset();
  seed(game, -1, 0, 'amberwood', 2);
  seed(game, 0, 0, 'fern', 2);
  seed(game, 1, 0, 'glowcap', 2);
  seed(game, -2, 0, 'moss', 2);
  seed(game, 1, 1, 'stonebud', 1, true);
  seed(game, -1, 1, 'fern', 0);
  const g = garden(game);
  buildLamp(game, g.x - 5, g.z + 4);
  for (let i = 0; i < 3; i += 1) put(game, g.x + 3 + i, g.y + 1, g.z + 5, WOOD);
  game.run.season = 96;
  game.run.water = WATER_CAP - 2;
  game.run.message = 'An amberwood tree climbs out of the soil';
  game.run.messageTime = 3;
  game.run.mode = MODE_PLAY;
  eyeAt(game, g.x + 6, g.y + 2.2, g.z + 6, lookToward(game, g.x + 6, g.z + 6, g.x - 1, g.z), 0.2);
  game.refreshTarget();
}

function stageIsland(game) {
  game.reset();
  seed(game, -1, 0, 'fern', 2);
  seed(game, 1, 0, 'moss', 2);
  seed(game, 0, 1, 'glowcap', 1, true);
  const g = garden(game);
  let best = { x: g.x - 16, z: g.z + 15, top: -1 };
  for (let z = 6; z < game.world.size - 6; z += 2) {
    for (let x = 6; x < game.world.size - 6; x += 2) {
      const top = game.world.topAt(x, z);
      if (game.world.get(x, top, z) !== 1) continue;
      const dist = Math.hypot(x - g.x, z - g.z);
      if (dist < 14 || dist > 26) continue;
      if (top > best.top) best = { x, z, top };
    }
  }
  game.run.season = 151;
  game.run.water = WATER_CAP;
  game.run.message = 'The island is wild — break ferns, boulders and glowshrooms for seeds';
  game.run.messageTime = 4;
  game.run.mode = MODE_PLAY;
  camera(game, best.x + 0.5, best.z + 0.5, 0, lookToward(game, best.x, best.z, g.x, g.z), -0.14);
  game.refreshTarget();
}

function stageEnd(game) {
  stageTree(game);
  const g = garden(game);
  seed(game, 2, 0, 'fern', 2);
  seed(game, 2, 1, 'moss', 2);
  seed(game, -2, 1, 'glowcap', 2);
  for (let i = 1; i <= 3; i += 1) put(game, g.x + 5, g.y + i, g.z + 1, i === 3 ? GLOW : STONE);
  game.run.blooms = GOAL;
  game.run.planted = 14;
  game.run.harvested = 9;
  game.run.dug = 22;
  game.run.placed = 31;
  game.run.season = 0;
  game.run.water = 1;
  game.run.message = 'Six Crown Blooms — the garden sings';
  game.run.messageTime = 3;
  game.run.mode = MODE_WON;
  game.refreshTarget();
}

/** Set `game` to the named screenshot scene; an unknown name stages the title scene. */
export function stageShot(name, game) {
  if (name === 'play') stagePlay(game);
  else if (name === 'tree') stageTree(game);
  else if (name === 'island') stageIsland(game);
  else if (name === 'end') stageEnd(game);
  else stageStart(game);
}
