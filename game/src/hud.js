// The DOM layer above the canvas: the bloom count, season clock and watering can, the ten-slot
// hotbar, the message and the aim prompt, the title screen, pause card and end card. It reads the
// game each frame and only touches the page when a value actually changes.

import { GOAL, ITEMS, WATER_CAP } from './config.js';
import { formatSeason, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

export function createHud(game, handlers = {}) {
  const $ = (id) => document.getElementById(id);
  const el = {
    hud: $('hud'),
    crosshair: $('crosshair'),
    pips: $('bloomPips'),
    bloomCount: $('bloomCount'),
    seasonClock: $('seasonClock'),
    seasonBar: $('seasonBar'),
    waterPips: $('waterPips'),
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
      setText(el.endStats, 'endStats', `${run.blooms} blooms · ${run.planted} planted · ${run.harvested} harvested · ${run.dug} blocks broken · ${run.placed} placed`);
    }

    setText(el.bloomCount, 'bloom', `${run.blooms} / ${GOAL}`);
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
