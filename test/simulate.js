'use strict';
/* Balance check: node test/simulate.js [games] */
const E = require('../src/engine.js');
const n = Number(process.argv[2] || 300);
for (const rivalIndex of [0, 1, 2]) {
  let wins = 0, draws = 0, turns = 0;
  for (let i = 0; i < n; i++) {
    const r = E.simulate(`balance-${rivalIndex}-${i}`, rivalIndex, 'standard');
    if (r.winner === 'player') wins++; else if (r.winner === 'draw') draws++;
    turns += r.turns;
  }
  console.log(`${E.RIVALS[rivalIndex].name}: player-seat win ${(wins / n * 100).toFixed(1)}%  draws ${draws}  avg turns ${(turns / n).toFixed(1)}  (n=${n})`);
}
