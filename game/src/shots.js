// The screenshot scenes behind ?shot=cover|start|play|tree|island|end: each starts a fresh island from the
// seed, tends the real garden with the game's own growth rules (sprouts, saplings, blooms and a
// fully grown amberwood tree), places a few blocks, pushes the blight in from the shore and sets the
// camera. Nothing is drawn by hand; the renderer paints these scenes exactly as it paints play.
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

/** Creep the blight in to a given radius, so a scene shows the purple eating the shore. */
function blightTo(game, radius) {
  for (let guard = 0; guard < 40 && game.world.state.blight.radius > radius; guard += 1) {
    game.world.pushBlight(10);
  }
}

/** A garden full of grown plants: blooms, saplings and a mature amberwood standing in its plot. */
function seedGarden(game) {
  seed(game, -2, 0, 'fern', 2);
  seed(game, -1, 0, 'stonebud', 1, true);
  seed(game, 0, 0, 'glowcap', 2);
  seed(game, 1, 0, 'moss', 2);
  seed(game, -2, 1, 'moss', 2);
  seed(game, -1, 1, 'glowcap', 0);
  seed(game, 0, 1, 'fern', 1);
  seed(game, 1, 1, 'stonebud', 2);
  seed(game, -2, -1, 'glowcap', 1);
  seed(game, -1, -1, 'fern', 2);
  seed(game, 1, -1, 'amberwood', 2);
  seed(game, 0, -1, 'moss', 1);
}

/**
 * The title screen's view: the camera hangs high to the south-east and looks down at about fifty
 * degrees, so the whole island is in frame while the trunks, canopies, terraces, waterfall and pond
 * still show their sides. The island sits right of centre, where the title's dark gradient does not
 * reach, so the text on the left stays readable.
 */
export function titleView(game) {
  const { motherTree } = game.world.state;
  // Eye over the south-east water; aim a little west of the island so it lands right of frame centre.
  game.player.teleport(motherTree.x + 18, 70, motherTree.z + 41);
  game.look.yaw = -0.74;
  game.look.pitch = -0.84;
}

function stageStart(game) {
  game.reset();
  seedGarden(game);
  const g = garden(game);
  buildLamp(game, g.x + 4, g.z + 3);
  // The cover: the whole island from above, the blight already biting the shore.
  blightTo(game, 24);
  game.run.season = SEASON;
  game.run.message = '';
  game.run.messageTime = 0;
  game.run.mode = MODE_TITLE;
  titleView(game);
}

function stagePlay(game) {
  game.reset();
  seedGarden(game);
  const g = garden(game);
  buildLamp(game, g.x + 4, g.z + 2);
  // A little amberwood wall you built across the path, with a glow block for a lantern.
  for (let i = 0; i < 3; i += 1) {
    put(game, g.x + 4 + i, g.y + 1, g.z - 4, WOOD);
    put(game, g.x + 4 + i, g.y + 2, g.z - 4, i === 2 ? GLOW : WOOD);
  }
  blightTo(game, 27);
  game.run.season = 137;
  game.run.water = 4;
  game.run.blooms = 2;
  game.run.slot = 0;
  game.run.blightStage = 1;
  game.run.message = 'Watered — it will grow if you give it a moment';
  game.run.messageTime = 3;
  game.run.mode = MODE_PLAY;
  camera(game, g.x - 0.5, g.z + 6.2, 0, 0.12, -0.08);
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
  for (let i = 0; i < 3; i += 1) put(game, g.x + 3 + i, g.y + 1, g.z - 5, WOOD);
  blightTo(game, 30);
  game.run.season = 96;
  game.run.water = WATER_CAP - 2;
  game.run.blooms = 3;
  game.run.slot = 7;
  game.run.blightStage = 1;
  game.run.message = 'An amberwood tree climbs out of the soil';
  game.run.messageTime = 3;
  game.run.mode = MODE_PLAY;
  eyeAt(game, g.x + 7.5, g.y + 1.6, g.z + 10.5, lookToward(game, g.x + 7.5, g.z + 10.5, g.x - 1, g.z - 1), 0.3);
  game.refreshTarget();
}

function stageIsland(game) {
  game.reset();
  seedGarden(game);
  const g = garden(game);
  blightTo(game, 22);
  game.run.season = 151;
  game.run.water = WATER_CAP;
  game.run.blightStage = 2;
  game.run.message = 'Blight is creeping in from the shore';
  game.run.messageTime = 4;
  game.run.mode = MODE_PLAY;
  eyeAt(game, g.x + 16, g.y + 12, g.z + 16, lookToward(game, g.x + 16, g.z + 16, g.x, g.z - 4), -0.22);
  game.refreshTarget();
}

/** A can's worth of water thrown over one plot and frozen mid-arc, for a still that shows the tending. */
function spray(game, particles, dx, dz) {
  if (!particles) return;
  const plot = plotFor(game, dx, dz);
  if (!plot) return;
  for (let i = 0; i < 5; i += 1) {
    particles.burst('water', plot.x + 0.5, plot.y + 2.35 - i * 0.09, plot.z + 0.8);
    particles.update(0.05);
  }
}

/**
 * The cover: a wide, pulled-back look south across the garden bed. One fern's whole climb stands in
 * the front row, a sprout, a sapling and a bloom; the can's water is in the air over the sapling,
 * and the purple blight is eating the island's far shore behind them. The HUD keeps only the goal,
 * the season clock and the cover's one line of words (see the shot-cover rules in index.html).
 */
function stageCover(game, particles) {
  game.reset();
  // Bloom, sapling, sprout: the same fern at all three stages along the front row, biggest on the
  // frame's left (the camera looks south, so the world's +x is the frame's left). The bed right
  // behind them is left bare, so each stage stands clear against the lawn instead of in a thicket.
  seed(game, 1, -2, 'fern', 2);
  seed(game, 0, -2, 'fern', 1, true);
  seed(game, -1, -2, 'fern', 0);
  // A full, colourful back of the bed, so it reads as a tended garden and not three specimens.
  seed(game, 1, 0, 'glowcap', 2);
  seed(game, 0, 0, 'stonebud', 2);
  seed(game, -1, 0, 'moss', 2);
  seed(game, -2, 0, 'glowcap', 1);
  seed(game, 1, 1, 'moss', 2);
  seed(game, 0, 1, 'glowcap', 2);
  seed(game, -1, 1, 'fern', 2);
  seed(game, -2, 1, 'stonebud', 2);
  const g = garden(game);
  blightTo(game, 20);
  game.run.season = 143;
  game.run.water = WATER_CAP - 1;
  game.run.blooms = 3;
  game.run.slot = 0;
  game.run.blightStage = 1;
  game.run.message = '';
  game.run.messageTime = 0;
  game.run.mode = MODE_PLAY;
  game.shotHeld = { key: 'can', kind: 'water' };
  // North of the bed and a little above it, looking south down the garden to the blight on the shore.
  eyeAt(game, g.x + 0.5, g.y + 3.2, g.z - 6, Math.PI, -0.33);
  spray(game, particles, 0, -2);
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
export function stageShot(name, game, particles = null) {
  if (name === 'cover') stageCover(game, particles);
  else if (name === 'play') stagePlay(game);
  else if (name === 'tree') stageTree(game);
  else if (name === 'island') stageIsland(game);
  else if (name === 'end') stageEnd(game);
  else stageStart(game);
}
