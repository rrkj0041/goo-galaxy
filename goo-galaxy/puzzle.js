// Pure puzzle rules for Goo Galaxy (no drawing, no SDK).
// Kept separate so it can be tested with Node: node tools/test-levels.js
'use strict';

const Puzzle = (() => {
  const CAP = 4;          // jellies per jar
  const EMPTY_JARS = 2;   // empty jars at the start of each level
  const MAX_COLORS = 10;

  function colorsForLevel(level) {
    return Math.min(3 + Math.floor((level - 1) / 3), MAX_COLORS);
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const top = (j) => j[j.length - 1];

  function topRun(j) {
    if (!j.length) return 0;
    let n = 0;
    for (let i = j.length - 1; i >= 0 && j[i] === top(j); i--) n++;
    return n;
  }

  function canMove(jars, a, b) {
    if (a === b) return false;
    const A = jars[a], B = jars[b];
    if (!A.length || B.length >= CAP) return false;
    return !B.length || top(B) === top(A);
  }

  // Moves as many matching top jellies as fit. Returns how many moved.
  function applyMove(jars, a, b) {
    const n = Math.min(topRun(jars[a]), CAP - jars[b].length);
    for (let i = 0; i < n; i++) jars[b].push(jars[a].pop());
    return n;
  }

  const isUniformFull = (j) => j.length === CAP && j.every((c) => c === j[0]);
  const isSolved = (jars) => jars.every((j) => j.length === 0 || isUniformFull(j));

  // Pouring a single-color stack into an empty jar changes nothing.
  function isUseful(jars, a, b) {
    return canMove(jars, a, b) && !(jars[b].length === 0 && topRun(jars[a]) === jars[a].length);
  }

  function hasUsefulMove(jars) {
    for (let a = 0; a < jars.length; a++)
      for (let b = 0; b < jars.length; b++)
        if (isUseful(jars, a, b)) return true;
    return false;
  }

  // Depth-first search. Returns a list of [from, to] moves, false if
  // unsolvable, or null if it gave up after `limit` positions.
  function solve(start, limit = 60000) {
    const key = (js) => js.map((j) => j.join(',')).sort().join('|');
    const seen = new Set([key(start)]);
    const stack = [{ s: start.map((j) => j.slice()), path: [] }];
    let nodes = 0;
    while (stack.length) {
      const { s, path } = stack.pop();
      if (isSolved(s)) return path;
      if (++nodes > limit) return null;
      for (let a = 0; a < s.length; a++) {
        for (let b = 0; b < s.length; b++) {
          if (!isUseful(s, a, b)) continue;
          const n = s.map((j) => j.slice());
          applyMove(n, a, b);
          const k = key(n);
          if (!seen.has(k)) { seen.add(k); stack.push({ s: n, path: path.concat([[a, b]]) }); }
        }
      }
    }
    return false;
  }

  // The same level number always produces the same, solvable puzzle.
  function generateLevel(level) {
    const n = colorsForLevel(level);
    const rnd = mulberry32(level * 7919 + 13);
    let fallback = null;
    for (let attempt = 0; attempt < 40; attempt++) {
      const balls = [];
      for (let c = 0; c < n; c++) for (let k = 0; k < CAP; k++) balls.push(c);
      for (let i = balls.length - 1; i > 0; i--) {
        const r = Math.floor(rnd() * (i + 1));
        [balls[i], balls[r]] = [balls[r], balls[i]];
      }
      const jars = [];
      for (let c = 0; c < n; c++) jars.push(balls.slice(c * CAP, c * CAP + CAP));
      for (let e = 0; e < EMPTY_JARS; e++) jars.push([]);
      if (jars.some(isUniformFull)) continue;
      const result = solve(jars);
      if (result) return jars;
      if (result === null && !fallback) fallback = jars;
    }
    return fallback || [[0, 1, 0, 1], [1, 0, 1, 0], [], []];
  }

  return {
    CAP, MAX_COLORS, colorsForLevel, topRun, canMove, applyMove,
    isUniformFull, isSolved, hasUsefulMove, solve, generateLevel,
  };
})();

if (typeof module !== 'undefined') module.exports = Puzzle;
