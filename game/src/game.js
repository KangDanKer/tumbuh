// The rules of a TUMBUH run: the island, the gardener, the soil plots and their plants, the ten
// inventory slots, the watering can, the season clock and the six blooms that win. One fixed step
// moves the body, advances the watered plants, works out what the crosshair points at and carries
// out the break, place, plant or water the player asked for.
import {
  AIR, BEDROCK, BLIGHT, BLIGHT_CROWN, BLIGHT_TENDRIL, BLIGHT_VEIN, BLOCKS, BLOOM_NAME, DROPS,
  GLOWSHROOM, GOAL, ITEM_BY_KEY, ITEMS, LEAF, LEAF_SEED_CHANCE, MOSS, PLAYER, REFILL_TIME,
  SEASON, SEEDS, SOIL, STARTER, STONE, WATER, WATER_CAP, WOOD,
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
  const growth = createGrowth(world, { onMature, onTree, onPlant, onWater, onStage, onWilt });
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
    blight: 0,
    blightStage: 0,
    wiltClock: 0,
  };
  let target = { type: 'none' };

  function notify(text) {
    run.message = text;
    run.messageTime = 3.2;
  }
  const events = {};

  /** Throw a burst of particles out of a point, when a renderer is listening. */

  function puff(kind, x, y, z) {
    if (events.particles) events.particles(kind, x, y, z);
  }

  function give(key, amount) {
    inv[key] = (inv[key] ?? 0) + amount;
  }

  function onPlant(plot) {
    run.planted += 1;
    puff('plant', plot.x + 0.5, plot.y + 1.05, plot.z + 0.5);
  }

  function onWater(plot) {
    if (events.sound) events.sound('water');
    puff('water', plot.x + 0.5, plot.y + 1.5, plot.z + 0.5);
    puff('grow', plot.x + 0.5, plot.y + 1.35, plot.z + 0.5);
  }

  function onStage(plot) {
    if (events.sound) events.sound('grow');
    puff('grow', plot.x + 0.5, plot.y + 1.3, plot.z + 0.5);
  }

  function onTree(plot) {
    if (events.sound) events.sound('tree');
    puff('tree', plot.x + 0.5, plot.y + 1.6, plot.z + 0.5);
    notify('An amberwood tree climbs out of the soil');
  }

  function onWilt(plot) {
    if (events.sound) events.sound('wilt');
    puff('wilt', plot.x + 0.5, plot.y + 1.2, plot.z + 0.5);
    puff('blight', plot.x + 0.5, plot.y + 1.5, plot.z + 0.5);
    notify('The blight took a plant — cut the purple back before it spreads');
    run.blight += 1;
  }

  function onMature(plot, spec) {
    run.blooms += 1;
    puff('bloom', plot.x + 0.5, plot.y + 1.6, plot.z + 0.5);
    if (run.blooms >= GOAL) {
      notify('The garden is in full bloom');
    } else {
      notify(`${spec.name} bloomed  ${run.blooms}/${GOAL}`);
    }
    if (spec.name === BLOOM_NAME) notify('Crown Bloom bloomed!');
    if (events.sound) events.sound('bloom');
  }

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
      blight: 0,
      blightStage: 0,
      wiltClock: 0,
    });
    target = { type: 'none' };
  }

  function start() {
    if (run.mode !== MODE_TITLE) return;
    run.mode = MODE_PLAY;
    notify(`Grow ${GOAL} Crown Blooms before the season turns`);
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
    return drops.map(([key, n]) => `+${n} ${ITEM_BY_KEY[key]?.name ?? key}`).join('  ');
  }

  function collect(id) {
    const drops = DROPS[id] ? DROPS[id].map(([key, n]) => [key, n]) : [];
    if (id === LEAF && Math.random() < LEAF_SEED_CHANCE) drops.push(['amberwoodSeed', 1]);
    if (id === SOIL) drops.push(['dirt', 1]);
    for (const [key, n] of drops) give(key, n);
    if (drops.length && DROPS[id] && drops.some(([key, n]) => n === 1 && ITEMS.some((item) => item.kind === 'seed' && item.key === key))) {
      notify('Crown seed found!');
    }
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
        puff('harvest', plot.x + 0.5, plot.y + 1.5, plot.z + 0.5);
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
    if (id === BLIGHT || id === BLIGHT_VEIN || id === BLIGHT_CROWN) {
      world.dig(x, y, z);
      run.dug += 1;
      puff('clear', x + 0.5, y + 0.5, z + 0.5);
      if (events.sound) events.sound('clear');
      return;
    }
    if (id === BLIGHT_TENDRIL) {
      notify('Tendrils are part of the blight, not blocks you can break');
      return;
    }
    if (id === SOIL) growth.remove(growth.plotAt(x, y, z));
    world.dig(x, y, z);
    run.dug += 1;
    const drops = collect(id);
    if (drops.length) notify(dropText(drops));
    puff('break', x + 0.5, y + 0.5, z + 0.5);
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
      puff('grow', plot.x + 0.5, plot.y + 1.2, plot.z + 0.5);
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
      if (BLOCKS[item.block] && DROPS[item.block]) {
        if (BLOCKS[item.block] === LEAF || BLOCKS[item.block] === MOSS || BLOCKS[item.block] === GLOWSHROOM || BLOCKS[item.block] === WOOD || BLOCKS[item.block] === STONE) {
          run.placedPoints = (run.placedPoints ?? 0) + 1;
          if (events.sound) events.sound('placed');
        }
      }
      puff('place', cell.x + 0.5, cell.y + 0.5, cell.z + 0.5);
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
    if (result === 'watered' && events.sound) events.sound('water');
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

  /**
   * The blight creeps inward one ring at a time: each ring warns the player, throws up spores on the
   * frontier, and wilts any plant it reaches, so the garden has to be grown before it arrives.
   * Warns every six percent of the island lost and rains when the blight reaches the garden.
   */
  const RAIN_PERIOD = 120;
  const RAIN_RANGE = 16;
  let rainClock = 0;
  let rainTimer = 0;
  const rainStart = () => { run.rain = true; run.rainStarted = true; world.setRain(true); };
  const rainStop = () => { run.rain = false; run.rainStarted = false; world.setRain(false); };

  function rainStep(dt) {
    rainClock += dt;
    if (rainClock >= RAIN_PERIOD) {
      rainClock = 0;
      if (run.blightStage && run.rainStarted) rainStart();
    }
  }

  function rainUpdate(dt) {
    if (!world.rainActive()) {
      rainStop();
      return;
    }
    if (growth.anyWatered()) {
      if (!run.rainStarted) rainStart();
    } else if (growth.plantsMaturing().every((plot) => !plot.plant || plot.plant.watered)) {
      rainStop();
    }
  }

  function pushBlight(dt) {
    if (world.pushBlight(dt)) {
      const b = world.state.blight;
      const angle = Math.random() * Math.PI * 2;
      const r = b.radius + 1;
      const bx = world.state.motherTree.x + Math.cos(angle) * r;
      const bz = world.state.motherTree.z + Math.sin(angle) * r;
      puff('blight', bx, world.topAt(Math.floor(bx), Math.floor(bz)) + 1.4, bz);
    }
    run.blight = world.blightPercent();
    const stage = run.blight > 0.85 ? 4 : run.blight > 0.6 ? 3 : run.blight > 0.3 ? 2 : run.blight > 0.05 ? 1 : 0;
    if (stage > run.blightStage) {
      run.blightStage = stage;
      notify(stage === 1 ? 'Blight is coming! The island is turning purple'
        : stage === 2 ? 'The blight is creeping inward — grow before it reaches the garden'
          : stage === 3 ? 'Blight is in the meadow. Cut the purple back before it spreads'
            : 'The blight is at the garden gate!');
      if (events.sound) events.sound('blight');
    } else if (run.blightStage === 0 && run.blight > 0.02) {
      if (events.sound) events.sound('blight');
    }
    run.wiltClock += dt;
    if (run.wiltClock < 0.4) return;
    run.wiltClock = 0;
    for (const plot of growth.plots.values()) {
      if (!plot.plant) continue;
      if (!world.blightNear(plot.x, plot.y, plot.z, 1.6)) continue;
      growth.wilt(plot);
      break;
    }
    if (world.state.blight.radius <= world.state.blight.floor + 0.5) {
      run.mode = MODE_LOST;
      run.message = 'The blight reached the Mother Tree — the island is lost';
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
    pushBlight(dt);
    if (run.rain) {
      rainUpdate(dt);
      if (!world.rainActive()) rainStop();
    } else {
      rainStep(dt);
    }
    const wantsRain = (growth.plantsMaturing().some((plot) => plot.plant && !plot.plant.watered)
      && world.waterNear(player.x, player.y, player.z, RAIN_RANGE)
      && rainClock > RAIN_PERIOD - 0.5)
      || growth.plantsMaturing().some((plot) => plot.plant && plot.plant.watered);
    if (wantsRain) rainStart();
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
