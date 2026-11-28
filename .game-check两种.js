import { readFileSync } from 'fs';

const game = readFileSync('game/src/game.js','utf8');
const world = readFileSync('game/src/world.js','utf8');
const growth = readFileSync('game/src/growth.js','utf8');

function scan(text) {
  // find identifiers like foo( or foo. that look like calls / property reads
  const ids = new Set();
  for (const m of text.matchAll(/\b([a-zA-Z_$][\w$]*)\s*\(|\b([a-zA-Z_$][\w$]*)\./g)) {
    ids.add(m[1] || m[2]);
  }
  return ids;
}

const gameIds = scan(game);
const worldIds = scan(world);
const growthIds = scan(growth);

const worldNeed = ['rainActive', 'waterNear', 'blightPercent', 'blightNear', 'pushBlight'];
const growthNeed = ['plantsMaturing', 'anyWatered', 'water', 'wilt', 'addPlot', 'plotAt', 'clear'];

console.log('world needed by game:', worldNeed.filter(n => worldIds.has(n)));
console.log('world still missing:', worldNeed.filter(n => !worldIds.has(n)));
console.log('growth needed by game:', growthNeed.filter(n => growthIds.has(n)));
console.log('growth still missing:', growthNeed.filter(n => !growthIds.has(n)));
