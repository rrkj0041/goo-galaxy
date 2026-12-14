// Checks that levels 1..N generate quickly, are solvable, and that
// replaying the solver's moves really ends in a win.
// Run: node tools/test-levels.js 60
'use strict';
const path = require('path');
const P = require(path.join(__dirname, '..', 'goo-galaxy', 'puzzle.js'));

const N = parseInt(process.argv[2] || '60', 10);
let failures = 0, slowest = 0, slowestLevel = 0;

for (let level = 1; level <= N; level++) {
  const t0 = Date.now();
  const jars = P.generateLevel(level);
  const ms = Date.now() - t0;
  if (ms > slowest) { slowest = ms; slowestLevel = level; }

  const again = JSON.stringify(P.generateLevel(level));
  const balls = jars.flat().length;
  const solution = P.solve(jars, 200000);
  let ok = Array.isArray(solution) && again === JSON.stringify(jars)
    && balls === P.colorsForLevel(level) * P.CAP;

  if (ok) {
    const play = jars.map((j) => j.slice());
    for (const [a, b] of solution) {
      if (!P.canMove(play, a, b)) { ok = false; break; }
      P.applyMove(play, a, b);
    }
    ok = ok && P.isSolved(play);
  }
  if (!ok) { failures++; console.log(`FAIL level ${level}`); }
  if (level === 1) console.log('Level 1 solution (jar indexes):', JSON.stringify(solution));
}

console.log(`Checked ${N} levels: ${failures} failed. Slowest generation: ${slowest} ms (level ${slowestLevel}).`);
process.exit(failures ? 1 : 0);
