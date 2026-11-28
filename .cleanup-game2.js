import { readFileSync, writeFileSync } from 'fs';

let t = readFileSync('game/src/game.js','utf8');

const NORMAL = '\r\n';

// 1. Repair any stray \r\r and \r\r\r runs first.
t = t.replace(/\r\r\r/g, NORMAL).replace(/\r\r/g, NORMAL);

// 2. Within the file body, reduce repeated blank lines to a single blank line.
//    We walk the CRLF-delimited lines explicitly so we never loop forever.
const parts = t.split(NORMAL);
const out = [];
let prevBlank = false;
for (let i = 0; i < parts.length; i++) {
  const p = parts[i];
  if (p === '') {
    if (!prevBlank) out.push(p);
    prevBlank = true;
    continue;
  }
  out.push(p);
  prevBlank = false;
}
t = out.join(NORMAL);

writeFileSync('game/src/game.js', t, 'utf8');

let lines = t.split('\r\n').length;
console.log('bytes', t.length, 'lines', lines);
