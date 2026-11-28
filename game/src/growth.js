// The twist: a planted seed lives in a soil plot and climbs three visible stages, sprout then
// sapling then mature, but only a watering starts each climb. A mature plant can be harvested for
// the blocks it grew; an amberwood seed spends its maturity growing a real tree of wood and leaves
// into the world instead, with spiral steps so the player can climb it. The module keeps the plots
// and their plants; the world only knows the soil blocks underneath.
import { AIR, GROW_TIME, LEAF, SEEDS, SOIL, STONE, WOOD } from './config.js';

export function createGrowth(world, events = {}) {
  const plots = new Map();
  const at = (x, y, z) => `${x},${y},${z}`;

  /** The soil plot at a cell, or null. Plants sit in the air cell directly above their plot. */
  function plotAt(x, y, z) {
    return plots.get(at(x, y, z)) ?? null;
  }

  function plantAt(plot, seed) {
    if (!plot || plot.plant) return false;
    if (world.get(plot.x, plot.y, plot.z) !== SOIL) return false;
    if (world.get(plot.x, plot.y + 1, plot.z) !== AIR) return false;
    plot.plant = { seed, stage: 0, watered: false, progress: 0, mature: false };
    if (events.onPlant) events.onPlant(plot);
    return true;
  }

  /** Create a plot record for a soil cell (the garden makes these; a broken plot leaves it). */
  function addPlot(x, y, z) {
    const plot = { x, y, z, plant: null };
    plots.set(at(x, y, z), plot);
    return plot;
  }

  function water(plot) {
    if (!plot || !plot.plant) return 'empty';
    if (plot.plant.stage >= 2) return 'mature';
    if (plot.plant.watered) return 'already';
    plot.plant.watered = true;
    plot.plant.progress = 0;
    if (events.onWater) events.onWater(plot);
    return 'watered';
  }

  /** Force a plant to a stage; maturity is handled here, tree growth included. Used by scenes. */
  function setStage(plot, stage) {
    if (!plot || !plot.plant) return;
    plot.plant.stage = Math.min(2, stage);
    plot.plant.progress = 0;
    plot.plant.watered = false;
    if (plot.plant.stage === 2) mature(plot);
  }

  function mature(plot) {
    if (plot.plant.mature) return;
    plot.plant.mature = true;
    plot.plant.stage = 2;
    const spec = SEEDS[plot.plant.seed];
    if (spec.tree) {
      growTree(plot);
      plot.plant = null;
    }
    if (events.onMature) events.onMature(plot, spec);
  }

  /** Grow an amberwood seed into a climbable tree in the world, then free the plot. */
  function growTree(plot) {
    const { x, z } = plot;
    const base = plot.y + 1;
    const trunk = 4 + ((x * 3 + z) % 2);
    for (let i = 0; i < trunk; i += 1) if (world.get(x, base + i, z) === AIR) world.set(x, base + i, z, WOOD);
    // Spiral steps: alternate sides, one block higher each time, so the player can jump up.
    for (let i = 1; i <= 4; i += 1) {
      const sx = x + (i % 2 === 0 ? -1 : 1);
      if (world.get(sx, base + i, z) === AIR) world.set(sx, base + i, z, WOOD);
    }
    const crown = base + trunk;
    for (let dy = -1; dy <= 2; dy += 1) {
      const r = dy >= 2 ? 1 : 2;
      for (let dz = -r; dz <= r; dz += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (dx === 0 && dz === 0 && dy < 2) continue;
          if (Math.abs(dx) === r && Math.abs(dz) === r) continue;
          const lx = x + dx;
          const lz = z + dz;
          const ly = crown + dy;
          if (world.get(lx, ly, lz) === AIR) world.set(lx, ly, lz, LEAF);
        }
      }
    }
    if (events.onTree) events.onTree(plot);
  }

  /** Take a mature plant's blocks; the soil plot stays ready for the next seed. */
  function harvest(plot) {
    if (!plot || !plot.plant || !plot.plant.mature) return null;
    const yieldBlocks = { ...SEEDS[plot.plant.seed].yield };
    plot.plant = null;
    return yieldBlocks;
  }

  function remove(plot) {
    if (plot) plot.plant = null;
    plots.delete(at(plot.x, plot.y, plot.z));
  }

  function update(dt) {
    for (const plot of plots.values()) {
      const plant = plot.plant;
      if (!plant || plant.stage >= 2 || !plant.watered) continue;
      plant.progress += dt;
      if (plant.progress >= GROW_TIME) {
        plant.progress = 0;
        plant.stage += 1;
        plant.watered = false;
        if (plant.stage >= 2) mature(plot);
        else if (events.onStage) events.onStage(plot);
      }
    }
  }

  function clear() {
    plots.clear();
  }

  return { plots, plotAt, addPlot, plantAt, water, setStage, harvest, remove, update, clear };
}

/** Small helper so the game can name a plant's block without importing the seed table. */
export function seedGrownBlock(seed) {
  return SEEDS[seed]?.grown ?? 'plant';
}
