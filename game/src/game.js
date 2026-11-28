// The rules of a TUMBUH run: the island, the gardener, the soil plots and their plants, the ten
// inventory slots, the watering can, the season clock and the six blooms that win. One fixed step
// moves the body, advances the watered plants, works out what the crosshair points at and carries
// out the break, place, plant or water the player asked for.
import {
  AIR, BEDROCK, BLOCKS, DROPS, GOAL, ITEM_BY_KEY, ITEMS, LEAF, LEAF_SEED_CHANCE, PLAYER, SEASON, SEEDS,
  SOIL, STARTER, WATER, WATER_CAP, REFILL_TIME,
} from './config.js';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';
import { createGrowth } from './growth.js';
import { cameraForward } from './math.js';
import { rayBox, raycastWorld } from './raycast.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

export function formatSeason(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createGame(random) {
  const world = createWorld(random);
  const player = createPlayer(world);
  const growth = createGrowth(world, { onMature, onTree, onPlant, onWater, onStage });
  const look = { yaw: 0, pitch: -0.16 };
  const inv = {};
  const run = {
    mode: MODE_TITLE,
    season: SEASON,
    blooms: 0,
    harvested: 0,
    planted: 0,
    placed: 0,
    dug: 0,
    slot: 0,
    water: WATER_CAP,
    message: '',
    messageTime: 0,
    refillClock: 0,
    seed: 0,
  };
  let target = { type: 'none' };

  function notify(text) {
    run.message = text;
    run.messageTime = 3.2;
  }

  function give(key, amount) {
    inv[key] = (inv[key] ?? 0) + amount;
  }

  function onPlant() {
    run.planted += 1;
  }

  function onWater() {
    if (events.sound) events.sound('water');
  }

  function onStage() {
    if (events.sound) events.sound('grow');
  }

  function onTree() {
    if (events.sound) events.sound('grow');
    notify('An amberwood tree climbs out of the soil');
  }

  function onMature(plot, spec) {
    run.blooms += 1;
    if (run.blooms >= GOAL) {
      notify('The garden is in full bloom');
    } else {
      notify(`${spec.name} reached full bloom  ${run.blooms}/${GOAL}`);
    }
    if (events.sound) events.sound('bloom');
  }

  const events = {};

  function reset() {
    world.generate();
    growth.clear();
    for (const plot of world.state.garden.plots) growth.addPlot(plot.x, plot.y, plot.z);
    for (const key of Object.keys(inv)) delete inv[key];
    Object.assign(inv, STARTER);
    const { x, z } = world.state.spawn;
    player.spawn(x, z);
    look.yaw = 0;
    look.pitch = -0.2;
    Object.assign(run, {
      mode: MODE_TITLE,
      season: SEASON,
      blooms: 0,
      harvested: 0,
      planted: 0,
      placed: 0,
      dug: 0,
      slot: 0,
      water: WATER_CAP,
      message: '',
      messageTime: 0,
      refillClock: 0,
    });
    target = { type: 'none' };
  }

  function start() {
    if (run.mode === MODE_TITLE) run.mode = MODE_PLAY;
  }

  /** Work out the cell or plant under the crosshair, within arm's reach. */
  function aim() {
    const eye = player.eye();
    const dir = cameraForward(look.yaw, look.pitch);
    const hit = raycastWorld(world, eye, dir, PLAYER.reach);
    let worldDistance = Infinity;
    if (hit) {
      worldDistance = rayBox(eye, dir, [hit.x, hit.y, hit.z], [hit.x + 1, hit.y + 1, hit.z + 1], PLAYER.reach);
      if (!player.reaches(hit.x, hit.y, hit.z)) worldDistance = Infinity;
    }
    let plantPlot = null;
    let plantDistance = Infinity;
    for (const plot of growth.plots.values()) {
      if (!plot.plant) continue;
      const distance = rayBox(eye, dir, [plot.x, plot.y + 1, plot.z], [plot.x + 1, plot.y + 2, plot.z + 1], PLAYER.reach);
      if (distance < plantDistance) {
        plantDistance = distance;
        plantPlot = plot;
      }
    }
    if (plantPlot && plantDistance <= worldDistance) {
      return { type: 'plant', plot: plantPlot, x: plantPlot.x, y: plantPlot.y + 1, z: plantPlot.z };
    }
    if (hit && worldDistance !== Infinity) return { type: 'block', x: hit.x, y: hit.y, z: hit.z, id: hit.id, normal: hit.normal };
    return { type: 'none' };
  }

  function dropText(drops) {
    return drops.map(([key, n]) => `+${n} ${ITEM_BY_KEY[key].name}`).join('  ');
  }

  function collect(id) {
    const drops = DROPS[id] ? DROPS[id].map(([key, n]) => [key, n]) : [];
    if (id === LEAF && Math.random() < LEAF_SEED_CHANCE) drops.push(['amberwoodSeed', 1]);
    if (id === SOIL) drops.push(['dirt', 1]);
    for (const [key, n] of drops) give(key, n);
    return drops;
  }

  function breakAction() {
    if (target.type === 'plant') {
      const plot = target.plot;
      if (!plot.plant || !plot.plant.mature) {
        notify('That plant is still growing — water it with E');
        return;
      }
      const loot = growth.harvest(plot);
      if (loot) {
        const drops = Object.entries(loot);
        for (const [key, n] of drops) give(key, n);
        run.harvested += 1;
        notify(`Harvested ${dropText(drops)}`);
        if (events.sound) events.sound('harvest');
      }
      return;
    }
    if (target.type !== 'block') return;
    const { x, y, z, id } = target;
    if (id === WATER) {
      notify('The pond stays where it is');
      return;
    }
    if (id === BEDROCK) {
      notify('The deep stone holds the island together');
      return;
    }
    if (id === SOIL) growth.remove(growth.plotAt(x, y, z));
    world.dig(x, y, z);
    run.dug += 1;
    const drops = collect(id);
    if (drops.length) notify(dropText(drops));
    if (events.sound) events.sound('break');
  }

  function placeAction() {
    const item = ITEMS[run.slot];
    if (!item || (inv[item.key] ?? 0) <= 0) {
      notify('Nothing left in that slot');
      return;
    }
    if (item.kind === 'seed') {
      if (target.type !== 'block' || target.id !== SOIL) {
        notify('Seeds need an empty soil plot');
        return;
      }
      const plot = growth.plotAt(target.x, target.y, target.z) ?? growth.addPlot(target.x, target.y, target.z);
      if (!growth.plantAt(plot, item.seed)) {
        notify('That plot already holds a plant');
        return;
      }
      inv[item.key] -= 1;
      notify(`${SEEDS[item.seed].name} planted — aim at it and press E to water`);
      if (events.sound) events.sound('plant');
      return;
    }
    if (target.type !== 'block') return;
    const cell = { x: target.x + target.normal[0], y: target.y + target.normal[1], z: target.z + target.normal[2] };
    if (cell.y < 0 || cell.y >= world.height) return;
    if (!world.inside(cell.x, cell.z)) return;
    if (world.get(cell.x, cell.y, cell.z) !== AIR) return;
    if (growth.plotAt(cell.x, cell.y - 1, cell.z)) {
      notify('Soil plots are for seeds, not blocks');
      return;
    }
    if (!player.reaches(cell.x, cell.y, cell.z)) return;
    if (player.overlaps(cell.x, cell.y, cell.z)) {
      notify('You are standing there');
      return;
    }
    const def = BLOCKS[item.block];
    if (!def) return;
    if (world.place(cell.x, cell.y, cell.z, item.block)) {
      inv[item.key] -= 1;
      run.placed += 1;
      if (events.sound) events.sound('place');
    }
  }

  function waterAction() {
    const plot = target.type === 'plant'
      ? target.plot
      : target.type === 'block' && target.id === SOIL ? growth.plotAt(target.x, target.y, target.z) : null;
    if (!plot) {
      notify('Aim at a planted soil plot to water it');
      return;
    }
    if (!plot.plant) {
      notify('That plot is empty — plant a seed first');
      return;
    }
    if (run.water <= 0) {
      notify('The can is dry — step into the pond to refill');
      return;
    }
    const result = growth.water(plot);
    if (result === 'watered') {
      run.water -= 1;
      notify('Watered — it will grow if you give it a moment');
    } else if (result === 'mature') {
      notify('This one is fully grown — harvest it with left click');
    } else if (result === 'already') {
      notify('Already watered — let it grow');
    } else {
      notify('Nothing to water there');
    }
  }

  function refill(dt) {
    if (run.water >= WATER_CAP) {
      run.refillClock = 0;
      return;
    }
    const b = player.body;
    if (!world.waterNear(b.x, b.y, b.z, 2.6)) {
      run.refillClock = 0;
      return;
    }
    run.refillClock += dt;
    if (run.refillClock >= REFILL_TIME) {
      run.refillClock = 0;
      run.water = Math.min(WATER_CAP, run.water + 1);
      if (events.sound) events.sound('refill');
    }
  }

  /** One step of play; `controls` carries the keys the loop read this frame. */
  function step(dt, controls) {
    if (run.mode !== MODE_PLAY) return;
    run.season = Math.max(0, run.season - dt);
    if (run.messageTime > 0) {
      run.messageTime = Math.max(0, run.messageTime - dt);
      if (run.messageTime === 0) run.message = '';
    }
    growth.update(dt);
    player.update(dt, { yaw: look.yaw, ...controls });
    if (controls.slot >= 0) run.slot = Math.max(0, Math.min(ITEMS.length - 1, controls.slot));
    target = aim();
    if (controls.waterPressed) waterAction();
    if (controls.breakPressed) breakAction();
    if (controls.placePressed) placeAction();
    refill(dt);
    if (run.mode === MODE_PLAY && run.blooms >= GOAL) {
      run.mode = MODE_WON;
      run.message = 'Six Crown Blooms — the garden sings';
    } else if (run.mode === MODE_PLAY && run.season <= 0) {
      run.mode = MODE_LOST;
      run.message = 'The season turned before the garden bloomed';
    }
  }

  function currentTarget() {
    return target;
  }

  /** Re-aim after the camera is moved by a scene rather than by the loop. */
  function refreshTarget() {
    target = aim();
    return target;
  }

  reset();
  return { world, player, growth, look, inv, run, step, start, reset, aim, refreshTarget, currentTarget, give, notify, events };
}
