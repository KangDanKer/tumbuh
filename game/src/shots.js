// The screenshot scenes behind ?shot=cover|start|play|tree|island|end: each starts a fresh island from the
// seed, tends the real garden with the game's own growth rules (sprouts, saplings, blooms and a
// fully grown amberwood tree), places a few blocks, pushes the blight in from the shore and sets the
// camera. Nothing is drawn by hand; the renderer paints these scenes exactly as it paints play.
import { MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import {
  AIR, DIRT, GLOW, GOAL, GRASS, LEAF, LEAF_DARK, SEASON, STONE, SUNFRUIT, WATER_CAP, WOOD,
  EMBERBLOOM, FERN, FLOWER_PALE, FLOWER_PINK, GLOWSHROOM, GRASS_TUFT, MOSS,
} from './config.js';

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

/** A deterministic roll from a cell, so the cover's garden is the same every render. */
function cellRoll(x, z, salt) {
  let h = (Math.imul(x + salt * 31, 73856093) ^ Math.imul(z - salt * 17, 19349663)) | 0;
  h = (Math.imul(h ^ (h >>> 13), 1274126177) + 1013904223) | 0;
  return ((h >>> 8) & 0xffffff) / 0x1000000;
}

/** Put a block only where the world holds air, so trees and flowers never eat the ground. */
function putAir(game, x, y, z, id) {
  if (game.world.get(x, y, z) === AIR) game.world.set(x, y, z, id);
}

/**
 * A broad amberwood tree for the cover's backdrop: a thick trunk and five courses of canopy that
 * widen then narrow, ragged at the rim and deep green underneath, with glow pods and sunfruit in the
 * crown. `radius` is the widest course, so a big tree shades a good part of the frame on its own.
 */
function denseTree(game, x, z, trunk, radius) {
  // The lawn under the tree, not the top of another tree's canopy: scan down past wood and leaves.
  let groundY = game.world.topAt(x, z);
  for (let y = groundY; y >= 0; y -= 1) {
    const id = game.world.get(x, y, z);
    if (id === GRASS || id === DIRT || id === STONE) {
      groundY = y;
      break;
    }
  }
  const baseY = groundY + 1;
  for (let dy = 0; dy < trunk; dy += 1) {
    for (let dx = 0; dx <= 1; dx += 1) for (let dz = 0; dz <= 1; dz += 1) putAir(game, x + dx, baseY + dy, z + dz, WOOD);
  }
  const crown = baseY + trunk - 1;
  const courses = [
    { y: crown - 1, r: radius },
    { y: crown, r: radius },
    { y: crown + 1, r: radius - 1 },
    { y: crown + 2, r: radius - 2 },
    { y: crown + 3, r: Math.max(1, radius - 3) },
  ];
  courses.forEach((course, ci) => {
    for (let dz = -course.r; dz <= course.r; dz += 1) {
      for (let dx = -course.r; dx <= course.r; dx += 1) {
        const d = Math.hypot(dx, dz);
        if (d > course.r + 0.35) continue;
        const rim = d > course.r - 0.9;
        if (rim && cellRoll(x + dx, z + dz, ci) < 0.34) continue;
        const dark = rim || (dx + dz + ci) % 3 === 0;
        putAir(game, x + dx, course.y, z + dz, dark ? LEAF_DARK : LEAF);
      }
    }
  });
  // A few hanging lights and one bright fruit, so the canopy reads as part of TUMBUH's island.
  for (let a = 0; a < 6; a += 1) {
    const angle = (a / 6) * Math.PI * 2 + 0.4;
    const gx = Math.round(x + Math.cos(angle) * (radius - 0.6));
    const gz = Math.round(z + Math.sin(angle) * (radius - 0.6));
    putAir(game, gx, crown - 2, gz, a % 2 === 0 ? GLOW : MOSS);
  }
  putAir(game, x + 1, crown + 4, z + 1, SUNFRUIT);
}

/** Flowers, ferns and tufts packed over the lawn behind the bed: a tended garden, not a lawn. */
function scatterGarden(game, gx, gz) {
  const blooms = [FLOWER_PINK, FLOWER_PALE, EMBERBLOOM, GRASS_TUFT, FERN, GLOWSHROOM];
  for (let z = gz - 3; z <= gz + 14; z += 1) {
    for (let x = gx - 11; x <= gx + 11; x += 1) {
      // The bed and its stone path stay clear; everything beyond is thick with plants.
      if (x >= gx - 3 && x <= gx + 2 && z >= gz - 3 && z <= gz + 2) continue;
      const top = game.world.topAt(x, z);
      if (game.world.get(x, top, z) !== GRASS) continue;
      if (game.world.get(x, top + 1, z) !== AIR) continue;
      const roll = cellRoll(x, z, 7);
      if (roll > 0.82) continue;
      const id = blooms[Math.floor(cellRoll(x, z, 3) * blooms.length)];
      game.world.set(x, top + 1, z, id);
    }
  }
}

/** The cover's backdrop: a wall of broad trees across the south, with an open edge for the blight. */
function gardenBackdrop(game, gx, gz) {
  // A wall of broad crowns from the left across to the middle; the right edge stays open so the
  // purple blight on the shore still shows beside the bed.
  denseTree(game, gx + 4, gz + 5, 5, 6);
  denseTree(game, gx, gz + 8, 6, 6);
  denseTree(game, gx + 8, gz + 4, 4, 5);
  denseTree(game, gx + 2, gz + 7, 5, 5);
  denseTree(game, gx - 5, gz + 10, 6, 5);
  denseTree(game, gx + 5, gz + 12, 5, 5);
  denseTree(game, gx - 3, gz + 13, 5, 5);
  denseTree(game, gx + 10, gz + 11, 5, 4);
  denseTree(game, gx + 7, gz + 9, 5, 5);
  denseTree(game, gx + 1, gz + 11, 5, 5);
  denseTree(game, gx - 8, gz + 12, 4, 4);
  denseTree(game, gx + 11, gz + 6, 6, 5);
  denseTree(game, gx + 4, gz + 9, 6, 5);
  // Right of centre too, but behind the blight's ring so the purple shore stays in front of them.
  denseTree(game, gx - 6, gz + 8, 5, 5);
  denseTree(game, gx - 4, gz + 6, 4, 4);
  denseTree(game, gx - 2, gz + 12, 7, 5);
  // Understory between the bed and the tall crowns, so the canopy comes down to the garden and no
  // strip of sky shows between the near and far trees. All of it stays left of the blight's edge.
  denseTree(game, gx + 8, gz + 7, 3, 4);
  denseTree(game, gx + 2, gz + 6, 3, 4);
  denseTree(game, gx + 5, gz + 9, 4, 4);
  denseTree(game, gx + 0, gz + 7, 3, 3);
  // One low tree on the left of the bed, for depth without blocking the three growth stages.
  denseTree(game, gx + 6, gz + 2, 3, 3);
  scatterGarden(game, gx, gz);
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
 * The cover: a close, low look south over the garden bed into a wall of grown trees. One fern's whole
 * climb stands in the front row, a sprout, a sapling and a bloom; the can's water is in the air over
 * the sapling, flowers crowd the lawn behind the bed, and the purple blight still shows along the
 * frame's right edge. The HUD keeps only the goal, the season clock and the cover's one line of words
 * (see the shot-cover rules in index.html).
 */
function stageCover(game, particles) {
  game.reset();
  // Bloom, sapling, sprout: the same fern at all three stages along the front row, biggest on the
  // frame's left (the camera looks south, so the world's +x is the frame's left).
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
  gardenBackdrop(game, g.x, g.z);
  blightTo(game, 18);
  game.run.season = 143;
  game.run.water = WATER_CAP - 1;
  game.run.blooms = 3;
  game.run.slot = 0;
  game.run.blightStage = 1;
  game.run.message = '';
  game.run.messageTime = 0;
  game.run.mode = MODE_PLAY;
  game.shotHeld = { key: 'can', kind: 'water' };
  // Low and close, north of the bed: the bed in the lower foreground, the tree wall filling the top.
  eyeAt(game, g.x - 0.6, g.y + 2, g.z - 4.4, Math.PI, -0.24);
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
