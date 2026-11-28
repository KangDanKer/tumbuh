import { readFileSync, writeFileSync } from 'fs';

let t = readFileSync('game/src/game.js','utf8');

// normalize all broken run endings
t = t.replace(/\r\r\r/g, '\r\n').replace(/\r\r/g, '\r\n');

// Collapse any run of blank lines to a single blank line.
// We want at most one \n between non-empty lines and never more than one \r\n between paragraphs.
// First, trim a leading block of blank lines down to a single blank line.
t = t.trimStart();
{
  let r = 0;
  while (true) {
    const idx = t.indexOf('\r\n\r\n\r\n', r);
    if (idx < 0) break;
    // remove the third blank line
    t = t.slice(0, idx + 2) + '\r\n' + t.slice(idx + 4);
    // do not advance r — re-scan; the replaced part may still form longer runs
    r = Math.max(0, idx - 8);
  }
}

writeFileSync('game/src/game.js', t, 'utf8');

let lines = t.split('\n').length;
console.log('lines', lines);
