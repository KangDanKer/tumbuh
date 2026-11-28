import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const here = dirname(fileURLToPath(import.meta.url));
const src = (n) => resolve(here, 'game/src', n + '.js');

function has(text, token) {
  // treat as identifier search, not quote search
  const re = new RegExp('\\\\b' + token + '\\\\b');
  return re.test(text);
}

function main() {
  let t = readFileSync(src('game'), 'utf8');
  try {
    new Function(t);
    console.log('game.js parses: OK');
  } catch (e) {
    console.log('game.js parses: FAIL', e && e.message);
    return;
  }

  const world = readFileSync(src('world'), 'utf8');
  const growth = readFileSync(src('growth'), 'utf8');

  const worldNeed = ['rainActive', 'waterNear', 'blightPercent', 'blightNear', 'pushBlight'];
  const growthNeed = ['plantsMaturing', 'anyWatered', 'water', 'wilt', 'addPlot', 'plotAt', 'clear'];

  const wg = worldNeed.filter(n => has(world, n));
  const wm = worldNeed.filter(n => !has(world, n));
  const gg = growthNeed.filter(n => has(growth, n));
  const gm = growthNeed.filter(n => !has(growth, n));

  console.log('world present:', wg.join(', '));
  console.log('world missing:', wm.join(', '));
  console.log('growth present:', gg.join(', '));
  console.log('growth missing:', gm.join(', '));
}

main();
