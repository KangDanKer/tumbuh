import { readFileSync } from 'fs';

const game = readFileSync('game/src/game.js','utf8');
const world = readFileSync('game/src/world.js','utf8');
const growth = readFileSync('game/src/growth.js','utf8');

function ids(text) {
  const s = new Set();
  for (const m of text.matchAll(/\b([a-zA-Z_$][\w$]*)\s*\(|\b([a-zA-Z_$][\w$]*)\./g)) {
    s.add(m[1] || m[2]);
  }
  return s;
}

const gameIds = ids(game);
const worldIds = ids(world);
const growthIds = ids(growth);

const worldNeed = ['rainActive', 'waterNear', 'blightPercent', 'blightNear', 'pushBlight'];
const growthNeed = ['plantsMaturing', 'anyWatered', 'water', 'wilt', 'addPlot', 'plotAt', 'clear'];

const wOK = worldNeed.filter(n => worldIds.has(n));
const wMiss = worldNeed.filter(n => !worldIds.has(n));
const gOK = growthNeed.filter(n => growthIds.has(n));
const gMiss = growthNeed.filter(n => !growthIds.has(n));

console.log('world present:', wOK.join(', '));
console.log('world missing:', wMiss.join(', '));
console.log('growth present:', gOK.join(', '));
console.log('growth missing:', gMiss.join(', '));
