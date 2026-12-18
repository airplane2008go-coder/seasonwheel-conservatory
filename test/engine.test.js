'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../src/engine.js');

test('card pool: 37 original cards, all four seasons, guardians and spells', () => {
  assert.equal(E.CARD_POOL.length, 37);
  for (const s of E.SEASONS) assert.ok(E.CARD_POOL.some(c => c.season === s), s);
  assert.equal(E.CARD_POOL.filter(c => c.type === 'guardian').length, 25);
  assert.equal(E.CARD_POOL.filter(c => c.type === 'spell').length, 12);
  assert.equal(new Set(E.CARD_POOL.map(c => c.id)).size, 37);
});

test('createGame: hands, decks, life, season, first turn', () => {
  const st = E.createGame({ seed: 't1', rivalIndex: 0 });
  assert.equal(st.player.hand.length, 5);
  assert.equal(st.enemy.hand.length, 5);
  assert.equal(st.player.deck.length, 25);
  assert.equal(st.player.life, 20);
  assert.equal(st.enemy.life, 18);
  assert.equal(E.season(st), 'Spring');
  assert.equal(st.active, 'player');
  assert.equal(st.player.mana, 1);
  assert.ok(st.enemy.board[1], 'Fern starts with a planted squire');
});

test('seeded decks are deterministic', () => {
  const a = E.createGame({ seed: 'same', rivalIndex: 1 });
  const b = E.createGame({ seed: 'same', rivalIndex: 1 });
  assert.deepEqual(a.player.hand.map(c => c.id), b.player.hand.map(c => c.id));
  assert.deepEqual(a.enemy.deck.map(c => c.id), b.enemy.deck.map(c => c.id));
});

test('playing a guardian costs Sunlight, occupies a lane, respects rules', () => {
  const st = E.createGame({ seed: 't2', rivalIndex: 1 });
  st.player.mana = 7;
  const idx = st.player.hand.findIndex(c => c.type === 'guardian');
  assert.ok(idx >= 0);
  const cost = st.player.hand[idx].cost;
  const r = E.playCard(st, 'player', idx, 0, null);
  assert.equal(r.ok, true);
  assert.equal(st.player.mana, 7 - cost);
  assert.ok(st.player.board[0]);
  // occupied lane rejected
  const idx2 = st.player.hand.findIndex(c => c.type === 'guardian');
  if (idx2 >= 0) assert.equal(E.playCard(st, 'player', idx2, 0, null).ok, false);
  // cannot afford
  st.player.mana = 0;
  const idx3 = st.player.hand.findIndex(c => c.cost > 0);
  if (idx3 >= 0) assert.equal(E.playCard(st, 'player', idx3, 1, null).ok, false);
});

test('Bloom: in-season guardians get +1 Attack', () => {
  const st = E.createGame({ seed: 't3', rivalIndex: 1 });
  const spring = { ...E.CARD_POOL.find(c => c.season === 'Spring' && c.type === 'guardian'), bonusAtk: 0 };
  assert.equal(E.effectiveAtk(st, spring), spring.atk + 1); // Spring is current
  st.seasonIndex = 1;
  assert.equal(E.effectiveAtk(st, spring), spring.atk);
});

test('attack: hero damage, Guard must be attacked first, strike-back', () => {
  const st = E.createGame({ seed: 't4', rivalIndex: 0 }); // Fern has Guard squire
  st.player.mana = 7;
  const idx = st.player.hand.findIndex(c => c.type === 'guardian' && c.keyword === 'swift');
  if (idx === -1) { // force one in
    st.player.hand[0] = { ...E.CARD_POOL.find(c => c.id === 'tulip-lancer'), uid: 99901, curHp: 3, exhausted: false, stunned: false, bonusAtk: 0, bonusHp: 0 };
  }
  const i = idx === -1 ? 0 : idx;
  assert.equal(E.playCard(st, 'player', i, 0, null).ok, true);
  // Guard blocks hero attack
  assert.equal(E.attack(st, 'player', 0, { kind: 'hero' }).ok, false);
  const hpBefore = st.player.board[0].curHp;
  const r = E.attack(st, 'player', 0, { kind: 'guardian', lane: 1 });
  assert.equal(r.ok, true);
  assert.ok(!st.enemy.board[1] || st.enemy.board[1].curHp < st.enemy.board[1].hp);
  assert.ok(st.player.board[0] === null || st.player.board[0].curHp <= hpBefore);
});

test('spells resolve: damage to hero and draw', () => {
  const st = E.createGame({ seed: 't5', rivalIndex: 1 });
  st.player.mana = 7;
  st.player.hand[0] = { ...E.CARD_POOL.find(c => c.id === 'sunbeam'), uid: 99902, curHp: 0, exhausted: false, stunned: false, bonusAtk: 0, bonusHp: 0 };
  const life = st.enemy.life;
  assert.equal(E.playCard(st, 'player', 0, null, { kind: 'hero', side: 'enemy' }).ok, true);
  assert.equal(st.enemy.life, life - 3);
});

test('Resonance refunds 1 Sunlight on second same-season card', () => {
  const st = E.createGame({ seed: 't6', rivalIndex: 1 });
  st.player.mana = 7;
  const mk = (id, uid) => ({ ...E.CARD_POOL.find(c => c.id === id), uid, curHp: 9, exhausted: false, stunned: false, bonusAtk: 0, bonusHp: 0 });
  st.player.hand = [mk('new-shoots', 99903), mk('spring-rain', 99904)];
  assert.equal(E.playCard(st, 'player', 0, null, null).ok, true); // cost1, draws 2 -> hand grows
  const manaAfterFirst = st.player.mana;
  const idx = st.player.hand.findIndex(c => c.id === 'spring-rain');
  assert.equal(E.playCard(st, 'player', idx, null, null).ok, true); // cost2, +1 resonance
  assert.equal(st.player.mana, manaAfterFirst - 2 + 1);
});

test('turn flow: end turn -> AI turn -> season wheel turns', () => {
  const st = E.createGame({ seed: 't7', rivalIndex: 1 });
  assert.equal(E.endTurn(st, 'player').ok, true);
  assert.equal(st.active, 'enemy');
  E.aiTakeTurn(st, 'enemy');
  assert.equal(st.active, 'player');
  assert.equal(st.turn, 2);
  assert.equal(E.season(st), 'Summer');
  assert.equal(st.player.maxMana, 2);
});

test('win detection and score', () => {
  const st = E.createGame({ seed: 't8', rivalIndex: 1 });
  st.enemy.life = 2; st.player.mana = 7;
  st.player.hand[0] = { ...E.CARD_POOL.find(c => c.id === 'sunbeam'), uid: 99905, curHp: 0, exhausted: false, stunned: false, bonusAtk: 0, bonusHp: 0 };
  E.playCard(st, 'player', 0, null, { kind: 'hero', side: 'enemy' });
  assert.equal(st.winner, 'player');
  assert.ok(st.score > 0);
});

test('hint always returns guidance', () => {
  const st = E.createGame({ seed: 't9', rivalIndex: 2 });
  assert.ok(E.hint(st).length > 10);
  assert.equal(E.season(st), 'Winter'); // Vesper starts the Wheel on Winter
});

test('simulation: 120 AI-vs-AI duels all terminate with sane lengths', () => {
  let wins = 0, totalTurns = 0;
  for (let i = 0; i < 120; i++) {
    const r = E.simulate('sim-' + i, i % 3, 'standard');
    assert.ok(['player', 'enemy', 'draw'].includes(r.winner));
    assert.ok(r.turns >= 3 && r.turns <= 60, 'turns=' + r.turns);
    if (r.winner === 'player') wins++;
    totalTurns += r.turns;
  }
  // first-player seat should be competitive but not degenerate
  assert.ok(wins > 25 && wins < 105, 'player-seat wins=' + wins + '/120');
  console.log(`sim: player-seat wins ${wins}/120, avg turns ${(totalTurns / 120).toFixed(1)}`);
});
