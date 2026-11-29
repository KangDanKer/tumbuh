// The DOM layer above the canvas: the season goal with its bloom pips and the one step to take next,
// the season clock, the watering can, the ten-slot hotbar, the message and the aim prompt, the title
// screen, pause card and end card. It reads the game each frame and only touches the page when a
// value actually changes.

import { GOAL, ITEMS, SEEDS, WATER_CAP } from './config.js';
import { formatSeason, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

export function createHud(game, handlers = {}) {
  const $ = (id) => document.getElementById(id);
  const el = {
    hud: $('hud'),
    crosshair: $('crosshair'),
    pips: $('bloomPips'),
    bloomCount: $('bloomCount'),
    nextStep: $('nextStepText'),
    seasonClock: $('seasonClock'),
    seasonBar: $('seasonBar'),
    waterPips: $('waterPips'),
    blight: $('blight'),
    blightBar: $('blightBar'),
    blightText: $('blightText'),
    blightWarn: $('blightWarn'),
    message: $('message'),
    prompt: $('prompt'),
    hotbar: $('hotbar'),
    title: $('title'),
    pause: $('pause'),
    end: $('end'),
    endTitle: $('endTitle'),
    endBody: $('endBody'),
    endStats: $('endStats'),
  };
  const slots = ITEMS.map((item, index) => {
    const button = document.createElement('button');
    button.className = `slot ${item.kind}`;
    button.type = 'button';
    button.title = item.name;
    button.innerHTML = `<span class="key">${index === 9 ? '0' : index + 1}</span><span class="swatch" style="background:${item.color}"></span><span class="count">0</span>`;
    button.addEventListener('click', () => handlers.onSlot?.(index));
    el.hotbar.append(button);
    return { button, count: button.querySelector('.count') };
  });
  const bloomPips = [];
  for (let i = 0; i < GOAL; i += 1) {
    const pip = document.createElement('span');
    pip.className = 'pip';
    el.pips.append(pip);
    bloomPips.push(pip);
  }
  const waterPips = [];
  for (let i = 0; i < WATER_CAP; i += 1) {
    const pip = document.createElement('span');
    pip.className = 'pip water';
    el.waterPips.append(pip);
    waterPips.push(pip);
  }

  $('startButton').addEventListener('click', () => handlers.onStart?.());
  $('resumeButton').addEventListener('click', () => handlers.onResume?.());
  $('againButton').addEventListener('click', () => handlers.onRestart?.());
  el.pause.addEventListener('click', (event) => {
    if (event.target === el.pause) handlers.onResume?.();
  });

  const cache = {};
  const setText = (node, key, text) => {
    if (cache[key] === text) return;
    cache[key] = text;
    node.textContent = text;
  };
  const setShown = (node, key, shown) => {
    if (cache[key] === shown) return;
    cache[key] = shown;
    node.classList.toggle('hidden', !shown);
  };

  let lastMessage = '';
  function update() {
    const { run } = game;
    const playing = run.mode === MODE_PLAY;
    setShown(el.hud, 'hud', playing);
    setShown(el.crosshair, 'cross', playing);
    setShown(el.hotbar, 'hotbar', playing);
    setShown(el.title, 'title', run.mode === MODE_TITLE);
    setShown(el.pause, 'pause', run.mode === MODE_PAUSED);
    setShown(el.end, 'end', run.mode === MODE_WON || run.mode === MODE_LOST);
    if (run.mode === MODE_WON) {
      el.end.classList.add('won');
      el.end.classList.remove('lost');
      setText(el.endTitle, 'endTitle', 'The garden is in full bloom');
      setText(el.endBody, 'endBody', 'Six Crown Blooms opened before the season turned. The island is yours to keep growing.');
    } else if (run.mode === MODE_LOST) {
      el.end.classList.add('lost');
      el.end.classList.remove('won');
      setText(el.endTitle, 'endTitle', 'The season turned too soon');
      setText(el.endBody, 'endBody', `${run.blooms} of ${GOAL} Crown Blooms opened. Plant earlier, water in rounds, and keep the amberwood moving.`);
    }
    if (run.mode === MODE_WON || run.mode === MODE_LOST) {
      const placed = run.placedPoints ? `${run.placed} placed · ${run.placedPoints} placed points` : `${run.placed} placed`;
      setText(el.endStats, 'endStats', `${run.blooms} blooms · ${run.planted} planted · ${run.harvested} harvested · ${run.dug} blocks broken · ${placed}`);
    }

    setText(el.bloomCount, 'bloom', `${run.blooms} / ${GOAL}`);
    if (playing) setText(el.nextStep, 'nextStep', nextObjective());
    for (let i = 0; i < bloomPips.length; i += 1) {
      const on = i < run.blooms;
      if (cache[`bp${i}`] !== on) {
        cache[`bp${i}`] = on;
        bloomPips[i].classList.toggle('on', on);
      }
    }
    setText(el.seasonClock, 'season', formatSeason(run.season));
    const ratio = Math.max(0, Math.min(1, run.season / 180));
    const width = `${Math.round(ratio * 100)}%`;
    if (cache.bar !== width) {
      cache.bar = width;
      el.seasonBar.style.width = width;
      el.seasonBar.classList.toggle('low', run.season < 30);
    }
    const blight = Math.max(0, Math.min(1, run.blight ?? 0));
    const blightPct = Math.round(blight * 100);
    if (cache.blight !== blightPct) {
      cache.blight = blightPct;
      el.blightBar.style.width = `${blightPct}%`;
    }
    const blightWarn = blight > 0.3;
    if (cache.blightWarn !== blightWarn) {
      cache.blightWarn = blightWarn;
      el.blight.classList.toggle('warn', blightWarn);
    }
    setText(el.blightText, 'blightText', blight > 0.85 ? 'the blight is at the garden gate'
      : blight > 0.6 ? 'blight across the meadow'
        : blight > 0.3 ? 'blight in the meadow'
          : blight > 0.04 ? 'blight on the shore'
            : 'the shore is still green');
    const warnShown = blight > 0.05;
    if (cache['blightWarn'] !== warnShown) {
      cache['blightWarn'] = warnShown;
      el.blightWarn.style.display = warnShown ? '' : 'none';
    }
    for (let i = 0; i < waterPips.length; i += 1) {
      const on = i < run.water;
      if (cache[`wp${i}`] !== on) {
        cache[`wp${i}`] = on;
        waterPips[i].classList.toggle('on', on);
      }
    }
    for (let i = 0; i < ITEMS.length; i += 1) {
      const count = game.inv[ITEMS[i].key] ?? 0;
      if (cache[`count${i}`] !== count) {
        cache[`count${i}`] = count;
        slots[i].count.textContent = count;
      }
      const selected = i === run.slot;
      if (cache[`sel${i}`] !== selected) {
        cache[`sel${i}`] = selected;
        slots[i].button.classList.toggle('selected', selected);
        slots[i].button.classList.toggle('empty', count === 0);
      }
    }
    if (lastMessage !== run.message) {
      lastMessage = run.message;
      el.message.textContent = run.message;
      el.message.classList.toggle('on', Boolean(run.message));
    }
    if (playing) setText(el.prompt, 'prompt', promptText());
    else setText(el.prompt, 'prompt', '');
  }

  /**
   * The single thing standing between this garden and its next bloom, read from the real run: seeds
   * to find, a plot to plant, a watering, a harvest, or the pond when the can runs dry.
   */
  function nextObjective() {
    const seeds = ITEMS.filter((item) => item.kind === 'seed' && (game.inv[item.key] ?? 0) > 0);
    const plants = [...game.growth.plots.values()].filter((plot) => plot.plant);
    const thirsty = plants.find((plot) => !plot.plant.mature && !plot.plant.watered);
    const ripe = plants.find((plot) => plot.plant.mature);
    if (!seeds.length) return 'Break wild ferns and boulders for seeds';
    if (ripe) return 'Left-click the ripe plant to harvest its blocks';
    if (thirsty) return `Aim at a plant and press E to water it (${game.run.water} left in the can)`;
    if (game.run.water <= 0) return 'Step into the pond to refill the can';
    if (!plants.length) return `Right-click a soil plot to plant (${seeds[0].name} · key ${ITEMS.indexOf(seeds[0]) + 1})`;
    return `Water a plant to start its next stage, then harvest it for ${SEEDS[seeds[0].seed].yield ? 'blocks' : 'a tree'}`;
  }

  function promptText() {
    const t = game.currentTarget();
    const item = ITEMS[game.run.slot];
    if (t.type === 'plant') {
      const plant = t.plot.plant;
      if (!plant) return '';
      if (plant.mature) return 'Left click — harvest its blocks';
      if (plant.watered) return 'Growing… give it a moment';
      return 'Press E — water this plant';
    }
    if (t.type === 'block' && t.id === 4) {
      if (game.growth.plotAt(t.x, t.y, t.z)?.plant) return 'E waters it · left click harvests';
      if (item?.kind === 'seed') return 'Right click — plant this seed';
      return 'Choose a seed (1–5), then right click the plot';
    }
    if (item?.kind === 'block' && t.type === 'block') return `Right click — place ${item.name}`;
    if (game.run.water < WATER_CAP && game.world.waterNear(game.player.body.x, game.player.body.y, game.player.body.z, 2.6)) {
      return 'Standing in the pond — the can is refilling';
    }
    return 'Break wild ferns and boulders to find seeds';
  }

  return { update };
}
