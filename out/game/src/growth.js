// The twist: a planted seed lives in a soil plot and climbs three visible stages, sprout then
// sapling then mature, but only a watering starts each climb. A mature plant can be harvested for
// the blocks it grew; an amberwood seed spends its maturity growing a real tree of wood and leaves
// into the world instead, with spiral steps so the player can climb it. The module keeps the plots
// and their plants; the world only knows the soil blocks underneath.
import { AIR, GROW_TIME, SEEDS, SOIL } from './config.js';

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

  /** A small seeded roll, so the same plot always grows the same tree. */
  function plotRoll(x, z) {
    let h = (Math.imul(x, 73856093) ^ Math.imul(z, 19349663)) | 0;
    return () => {
      h = (Math.imul(h, 1103515245) + 12345) | 0;
      return ((h >>> 8) & 0xffffff) / 0x1000000;
    };
  }

  /** Grow an amberwood seed into a climbable tree in the world, then free the plot. */
  function growTree(plot) {
    world.growTree(plot.x, plot.y + 1, plot.z, { steps: true, random: plotRoll(plot.x, plot.z) });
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

  /** The blight takes a plant: it shrivels where it stands and the plot is left bare. */
  function wilt(plot) {
    if (!plot || !plot.plant) return false;
    const seed = plot.plant.seed;
    plot.plant = null;
    if (events.onWilt) events.onWilt(plot, seed);
    return true;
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

  function plantsMaturing() {
    const out = [];
    for (const plot of plots.values()) {
      if (!plot || !plot.plant) continue;
      if (plot.plant.stage < 2) out.push(plot);
    }
    return out;
  }

  function anyWatered() {
    for (const plot of plots.values()) {
      if (!plot || !plot.plant) continue;
      if (plot.plant.watered) return true;
    }
    return false;
  }

  return { plots, plotAt, addPlot, plantAt, water, setStage, harvest, remove, wilt, update, clear, plantsMaturing, anyWatered };
}

/** Small helper so the game can name a plant's block without importing the seed table. */
export function seedGrownBlock(seed) {
  return SEEDS[seed]?.grown ?? 'plant';
}
