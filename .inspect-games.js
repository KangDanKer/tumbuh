import { readFileSync } from 'fs';

function source(name) {
  return readFileSync(`game/src/${name}.js`, 'utf8');
}

const world = source('world');
const growth = source('growth');

// Look for these identifiers as exported or defined names, not just text.
function defined(text, name) {
  // matches: 'function name(', 'const name =', 'const name=', 'export function name', 'export const name'
  const pats = [
    new RegExp('function\\s+' + name + '\\s*\\('),
    new RegExp('const\\s+' + name + '\\s*=\\s*function'),
    new RegExp('const\\s+' + name + '\\s*='),
    new RegExp('export\\s+function\\s+' + name),
    new RegExp('export\\s+const\\s+' + name),
  ];
  return pats.some(p => p.test(text));
}

const worldNeed = ['rainActive', 'waterNear', 'blightPercent', 'blightNear', 'pushBlight'];
const growthNeed = ['plantsMaturing', 'anyWatered', 'water', 'wilt', 'addPlot', 'plotAt', 'clear'];

console.log('world defined:', worldNeed.filter(n => defined(world, n)));
console.log('world missing:', worldNeed.filter(n => !defined(world, n)));
console.log('growth defined:', growthNeed.filter(n => defined(growth, n)));
console.log('growth missing:', growthNeed.filter(n => !defined(growth, n)));
