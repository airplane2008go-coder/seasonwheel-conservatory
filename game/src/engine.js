'use strict';
/* Seasonwheel Conservatory — pure game engine.
   Runs unchanged in Node (tests / simulation) and in the browser (global Seasonwheel). */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Seasonwheel = api;
})(typeof self !== 'undefined' ? self : this, function () {

  const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
  const SEASON_ICON = { Spring: '✿', Summer: '☀', Autumn: '🍂', Winter: '❄' };
  const LANES = 3;
  const MAX_MANA = 7;
  const HAND_LIMIT = 8;

  // id, name, season, cost, atk, hp, keyword, text  (guardians)
  const G = [
    ['seedling-scout','Seedling Scout','Spring',1,2,1,'swift','Swift.'],
    ['rain-barrel-imp','Rain-Barrel Imp','Spring',1,1,3,'sprout','On play: draw a card.'],
    ['pollen-duelist','Pollen Duelist','Spring',2,3,2,'',''],
    ['mossback-tortoise','Mossback Tortoise','Spring',2,1,5,'guard','Guard.'],
    ['tulip-lancer','Tulip Lancer','Spring',3,4,3,'swift','Swift.'],
    ['greenhouse-warden','Greenhouse Warden','Spring',4,3,6,'guard','Guard.'],
    ['first-bloom-keeper','First-Bloom Keeper','Spring',5,5,6,'mend','On play: heal your hero 3.'],
    ['sunspite-bee','Sunspite Bee','Summer',1,2,1,'swift','Swift.'],
    ['kiln-cat','Kiln Cat','Summer',2,3,2,'thorns','Thorns 1.'],
    ['marigold-brute','Marigold Brute','Summer',3,4,4,'',''],
    ['drought-prophet','Drought Prophet','Summer',3,2,4,'sprout','On play: draw a card.'],
    ['heat-haze-rider','Heat-Haze Rider','Summer',4,5,3,'swift','Swift.'],
    ['solstice-giant','Solstice Giant','Summer',6,7,7,'',''],
    ['acorn-squire','Acorn Squire','Autumn',1,1,2,'guard','Guard.'],
    ['cider-witch','Cider Witch','Autumn',2,2,3,'mend','On play: heal your hero 3.'],
    ['harvest-reaper','Harvest Reaper','Autumn',3,4,3,'venom','Venom: +2 damage to guardians.'],
    ['pumpkin-sentinel','Pumpkin Sentinel','Autumn',3,2,6,'guard','Guard.'],
    ['ember-fox','Ember Fox','Autumn',4,5,4,'thorns','Thorns 1.'],
    ['orchard-titan','Orchard Titan','Autumn',6,6,8,'guard','Guard.'],
    ['frost-moth','Frost Moth','Winter',1,2,2,'',''],
    ['icicle-archer','Icicle Archer','Winter',2,3,2,'venom','Venom: +2 damage to guardians.'],
    ['snowdrift-yak','Snowdrift Yak','Winter',3,3,5,'guard','Guard.'],
    ['aurora-owl','Aurora Owl','Winter',4,4,4,'sprout','On play: draw a card.'],
    ['glacier-knight','Glacier Knight','Winter',5,5,6,'guard','Guard.'],
    ['long-night-queen','Long-Night Queen','Winter',6,6,7,'mend','On play: heal your hero 3.'],
  ].map(([id,name,season,cost,atk,hp,keyword,text]) =>
    ({ id, name, season, cost, atk, hp, keyword, text, type:'guardian' }));

  // id, name, season, cost, effect, amount, text  (spells)
  const S = [
    ['spring-rain','Spring Rain','Spring',2,'healAll',2,'Heal your hero and guardians 2.'],
    ['new-shoots','New Shoots','Spring',1,'draw',2,'Draw 2 cards.'],
    ['photosynthesis','Photosynthesis','Spring',2,'buff',2,'Give a guardian +2/+2.'],
    ['sunbeam','Sunbeam','Summer',2,'damage',3,'Deal 3 damage to any target.'],
    ['heatwave','Heatwave','Summer',4,'damageAllEnemy',2,'Deal 2 damage to all enemy guardians.'],
    ['second-sun','Second Sun','Summer',1,'mana',2,'Gain 2 Sunlight this turn.'],
    ['falling-leaves','Falling Leaves','Autumn',2,'damage',2,'Deal 2 damage to any target. Draw a card.'],
    ['harvest-feast','Harvest Feast','Autumn',3,'healHeroDraw',4,'Heal your hero 4. Draw a card.'],
    ['compost','Compost','Autumn',1,'buff',1,'Give a guardian +1/+3.'],
    ['frostbite','Frostbite','Winter',2,'stun',2,'Deal 2 damage to a guardian and Stun it.'],
    ['deep-sleep','Deep Sleep','Winter',3,'stunAll',0,'Stun all enemy guardians.'],
    ['turn-the-wheel','Turn the Wheel','Winter',1,'season',1,'Advance the Season Wheel. Draw a card.'],
  ].map(([id,name,season,cost,effect,amount,text]) =>
    ({ id, name, season, cost, effect, amount, text, type:'spell', atk:0, hp:0, keyword:'' }));

  const CARD_POOL = [...G, ...S];

  const RIVALS = [
    { id:'fern', name:'Fern, the Apprentice', title:'Keeper of the First Glasshouse',
      life:18, favoured:'Spring', quote:'Mind the seedlings. They bite back, politely.',
      ability:'Starts with an Acorn Squire already planted.' },
    { id:'solace', name:'Solace of the Long Noon', title:'Keeper of the Sun Court',
      life:21, favoured:'Summer', quote:'No shade here. Bring your own.',
      ability:'Gains +1 Sunlight on her first two turns.' },
    { id:'vesper', name:'Vesper, the Frost Curator', title:'Keeper of the Winter Wing',
      life:22, favoured:'Winter', quote:'Everything in my wing is preserved. Including defeats.',
      ability:'The Wheel starts on Winter, and her deck is Winter-heavy.' },
  ];

  const BOONS = [
    { id:'deep-roots', name:'Deep Roots', text:'+5 maximum Life, and heal 5.' },
    { id:'early-sun', name:'Early Sun', text:'Start each duel with +1 Sunlight.' },
    { id:'seed-vault', name:'Seed Vault', text:'Add a Solstice Giant and a Long-Night Queen to your deck.' },
    { id:'wide-glass', name:'Wide Glass', text:'Draw an extra card at the start of each duel.' },
    { id:'rich-soil', name:'Rich Soil', text:'Your guardians have +1 Health.' },
  ];

  // --- deterministic RNG (mulberry32) ---
  function hashSeed(str) {
    let h = 2166136261;
    for (let i = 0; i < String(str).length; i++) { h ^= String(str).charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seedNum) {
    let a = seedNum >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rand) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  let uidCounter = 1;
  function instantiate(card) { return { ...card, uid: uidCounter++, curHp: card.hp, exhausted: false, stunned: false, bonusAtk: 0, bonusHp: 0 }; }

  function buildDeck(rand, favoured, extraIds) {
    // 30 cards: weighted toward the favoured season, curve-aware, max 2 copies.
    const picks = [];
    const counts = {};
    const weighted = [];
    for (const c of CARD_POOL) {
      const w = c.season === favoured ? 3 : 1;
      for (let i = 0; i < w; i++) weighted.push(c);
    }
    let guard = 0;
    while (picks.length < 30 && guard++ < 5000) {
      const c = weighted[Math.floor(rand() * weighted.length)];
      if ((counts[c.id] || 0) >= 2) continue;
      // keep the curve playable: at most 6 cards costing 5+
      if (c.cost >= 5 && picks.filter(p => p.cost >= 5).length >= 6) continue;
      counts[c.id] = (counts[c.id] || 0) + 1;
      picks.push(instantiate(c));
    }
    for (const id of extraIds || []) {
      const c = CARD_POOL.find(x => x.id === id);
      if (c) picks.push(instantiate(c));
    }
    return shuffle(picks, rand);
  }

  function makeSide(name, life, deck) {
    return { name, life, maxLife: life, deck, hand: [], discard: [],
             board: [null, null, null], mana: 0, maxMana: 0, fatigue: 0 };
  }

  function createGame(opts = {}) {
    const seed = opts.seed != null ? String(opts.seed) : 'seasonwheel';
    const rivalIndex = Math.min(Math.max(opts.rivalIndex || 0, 0), RIVALS.length - 1);
    const difficulty = opts.difficulty || 'standard'; // story | standard | expert
    const boons = opts.boons || [];
    const rival = RIVALS[rivalIndex];
    const rand = rng(hashSeed(seed + '|' + rivalIndex + '|' + difficulty));

    const extra = boons.includes('seed-vault') ? ['solstice-giant', 'long-night-queen'] : [];
    const playerDeck = buildDeck(rand, 'Spring', extra);
    const rivalDeck = buildDeck(rand, rival.favoured, []);
    if (boons.includes('rich-soil')) for (const c of playerDeck) if (c.type === 'guardian') { c.hp += 1; c.curHp += 1; }

    const lifeBonus = difficulty === 'story' ? -3 : difficulty === 'expert' ? 3 : 0;
    const player = makeSide('You', 20 + (boons.includes('deep-roots') ? 5 : 0), playerDeck);
    const enemy = makeSide(rival.name, Math.max(12, rival.life + lifeBonus), rivalDeck);

    const state = {
      seed, rivalIndex, difficulty, boons: boons.slice(),
      seasonIndex: rival.id === 'vesper' ? 3 : 0,
      turn: 1, active: 'player', phase: 'play', winner: null,
      player, enemy, log: [], playedThisTurn: [], score: 0,
      stats: { cardsPlayed: 0, damageDealt: 0, guardiansLost: 0 },
    };
    drawCards(state, 'player', 5 + (boons.includes('wide-glass') ? 1 : 0));
    drawCards(state, 'enemy', 5);
    if (rival.id === 'fern') {
      const squire = instantiate(CARD_POOL.find(c => c.id === 'acorn-squire'));
      squire.exhausted = true;
      enemy.board[1] = squire;
    }
    startTurn(state, 'player', true);
    log(state, `Duel vs ${rival.name}. ${rival.ability}`);
    log(state, `The Season Wheel rests on ${SEASONS[state.seasonIndex]}: ${SEASONS[state.seasonIndex]} guardians get +1 Attack (Bloom).`);
    return state;
  }

  function log(state, msg) { state.log.push(msg); if (state.log.length > 200) state.log.shift(); }
  function sideOf(state, who) { return who === 'player' ? state.player : state.enemy; }
  function foeOf(who) { return who === 'player' ? 'enemy' : 'player'; }
  function season(state) { return SEASONS[state.seasonIndex]; }

  function drawCards(state, who, n) {
    const s = sideOf(state, who);
    for (let i = 0; i < n; i++) {
      if (s.deck.length === 0) {
        s.fatigue += 1; s.life -= s.fatigue;
        log(state, `${s.name} has no cards left — fatigue ${s.fatigue}.`);
        checkWinner(state);
        continue;
      }
      const c = s.deck.pop();
      if (s.hand.length >= HAND_LIMIT) { s.discard.push(c); log(state, `${s.name}'s hand is full; ${c.name} is composted.`); }
      else s.hand.push(c);
    }
  }

  function startTurn(state, who, first) {
    const s = sideOf(state, who);
    state.active = who;
    state.playedThisTurn = [];
    if (!first) drawCards(state, who, 1);
    s.maxMana = Math.min(MAX_MANA, s.maxMana + 1);
    s.mana = s.maxMana;
    if (who === 'player' && state.boons.includes('early-sun') && state.turn === 1) s.mana += 1;
    if (who === 'enemy' && RIVALS[state.rivalIndex].id === 'solace' && state.turn <= 2) s.mana += 1;
    for (const g of s.board) {
      if (!g) continue;
      if (g.stunned) { g.stunned = false; g.exhausted = true; log(state, `${g.name} is Stunned and cannot attack.`); }
      else g.exhausted = false;
    }
  }

  function effectiveAtk(state, g) {
    return g.atk + g.bonusAtk + (g.season === season(state) ? 1 : 0);
  }

  function checkWinner(state) {
    if (state.winner) return state.winner;
    if (state.enemy.life <= 0 && state.player.life <= 0) state.winner = 'draw';
    else if (state.enemy.life <= 0) state.winner = 'player';
    else if (state.player.life <= 0) state.winner = 'enemy';
    if (state.winner) {
      state.phase = 'over';
      state.score = Math.max(0, state.player.life * 10 + state.stats.damageDealt * 2 - state.turn * 3 + (state.winner === 'player' ? 100 : 0));
      log(state, state.winner === 'player' ? 'Victory! The conservatory blooms for you.'
        : state.winner === 'draw' ? 'A draw — both keepers fall among the leaves.'
        : 'Defeat. The glasshouse dims… but seeds remain.');
    }
    return state.winner;
  }

  function cleanupDead(state) {
    for (const who of ['player', 'enemy']) {
      const s = sideOf(state, who);
      for (let i = 0; i < LANES; i++) {
        const g = s.board[i];
        if (g && g.curHp <= 0) {
          s.board[i] = null; s.discard.push(g);
          if (who === 'player') state.stats.guardiansLost += 1;
          log(state, `${g.name} is composted.`);
        }
      }
    }
    checkWinner(state);
  }

  function damageHero(state, who, amount, sourceName) {
    const s = sideOf(state, who);
    s.life -= amount;
    if (who === 'enemy') state.stats.damageDealt += amount;
    log(state, `${sourceName} deals ${amount} to ${s.name} (${Math.max(0, s.life)} Life left).`);
    checkWinner(state);
  }

  // target: {kind:'hero'} | {kind:'guardian', lane} | null (untargeted spells)
  function spellNeedsTarget(card) {
    return ['damage', 'buff', 'stun'].includes(card.effect);
  }

  function playCard(state, who, handIndex, lane, target) {
    if (state.winner) return { ok: false, error: 'The duel is over.' };
    if (state.active !== who) return { ok: false, error: 'Not your turn.' };
    const s = sideOf(state, who);
    const card = s.hand[handIndex];
    if (!card) return { ok: false, error: 'No such card.' };
    if (card.cost > s.mana) return { ok: false, error: `Needs ${card.cost} Sunlight; you have ${s.mana}.` };

    if (card.type === 'guardian') {
      if (lane == null || lane < 0 || lane >= LANES) return { ok: false, error: 'Choose a lane to plant this guardian.' };
      if (s.board[lane]) return { ok: false, error: 'That lane is already planted.' };
    } else if (spellNeedsTarget(card)) {
      if (!target) return { ok: false, error: 'Choose a target.' };
      if (card.effect === 'buff' && !(target.kind === 'guardian' && target.side === who && s.board[target.lane]))
        return { ok: false, error: 'Buff one of your own guardians.' };
      if (card.effect === 'stun' && !(target.kind === 'guardian' && sideOf(state, target.side).board[target.lane]))
        return { ok: false, error: 'Stun needs a guardian target.' };
      if (card.effect === 'damage' && target.kind === 'guardian' && !sideOf(state, target.side).board[target.lane])
        return { ok: false, error: 'No guardian there.' };
    }

    s.mana -= card.cost;
    s.hand.splice(handIndex, 1);
    if (who === 'player') state.stats.cardsPlayed += 1;

    // Resonance: second card of the same season this turn refunds 1 Sunlight.
    const resonance = state.playedThisTurn.includes(card.season);
    state.playedThisTurn.push(card.season);
    if (resonance) { s.mana += 1; log(state, `Resonance! A second ${card.season} card refunds 1 Sunlight.`); }

    if (card.type === 'guardian') {
      card.exhausted = card.keyword !== 'swift';
      card.curHp = card.hp + card.bonusHp;
      s.board[lane] = card;
      log(state, `${s.name} plants ${card.name} (${effectiveAtk(state, card)}/${card.curHp}) in lane ${lane + 1}.`);
      if (card.keyword === 'sprout') drawCards(state, who, 1);
      if (card.keyword === 'mend') { s.life = Math.min(s.maxLife, s.life + 3); log(state, `${card.name} mends ${s.name} for 3.`); }
    } else {
      s.discard.push(card);
      log(state, `${s.name} casts ${card.name}.`);
      resolveSpell(state, who, card, target);
    }
    cleanupDead(state);
    return { ok: true };
  }

  function resolveSpell(state, who, card, target) {
    const s = sideOf(state, who), foe = sideOf(state, foeOf(who));
    switch (card.effect) {
      case 'damage': {
        if (target.kind === 'hero') damageHero(state, target.side, card.amount, card.name);
        else { const g = sideOf(state, target.side).board[target.lane]; if (g) { g.curHp -= card.amount; log(state, `${card.name} deals ${card.amount} to ${g.name}.`); } }
        if (card.id === 'falling-leaves') drawCards(state, who, 1);
        break;
      }
      case 'damageAllEnemy':
        for (const g of foe.board) if (g) g.curHp -= card.amount;
        log(state, `${card.name} scorches every enemy guardian for ${card.amount}.`);
        break;
      case 'healAll':
        s.life = Math.min(s.maxLife, s.life + card.amount);
        for (const g of s.board) if (g) g.curHp = Math.min(g.hp + g.bonusHp, g.curHp + card.amount);
        break;
      case 'healHeroDraw':
        s.life = Math.min(s.maxLife, s.life + card.amount); drawCards(state, who, 1);
        break;
      case 'draw': drawCards(state, who, card.amount); break;
      case 'mana': s.mana += card.amount; break;
      case 'buff': {
        const g = s.board[target.lane];
        if (g) { g.bonusAtk += card.amount; g.bonusHp += card.id === 'compost' ? 3 : card.amount; g.curHp += card.id === 'compost' ? 3 : card.amount;
                 log(state, `${g.name} grows to ${effectiveAtk(state, g)}/${g.curHp}.`); }
        break;
      }
      case 'stun': {
        const g = sideOf(state, target.side).board[target.lane];
        if (g) { g.curHp -= card.amount; g.stunned = true; log(state, `${g.name} is frostbitten and Stunned.`); }
        break;
      }
      case 'stunAll':
        for (const g of foe.board) if (g) g.stunned = true;
        log(state, 'Deep Sleep stills every enemy guardian.');
        break;
      case 'season':
        state.seasonIndex = (state.seasonIndex + 1) % 4;
        log(state, `The Season Wheel turns to ${season(state)}.`);
        drawCards(state, who, 1);
        break;
    }
  }

  function legalAttackTargets(state, who, lane) {
    const foe = sideOf(state, foeOf(who));
    const guards = [];
    foe.board.forEach((g, i) => { if (g && g.keyword === 'guard') guards.push(i); });
    if (guards.length) return guards.map(i => ({ kind: 'guardian', lane: i }));
    const targets = [];
    foe.board.forEach((g, i) => { if (g) targets.push({ kind: 'guardian', lane: i }); });
    targets.push({ kind: 'hero' });
    return targets;
  }

  function attack(state, who, lane, target) {
    if (state.winner) return { ok: false, error: 'The duel is over.' };
    if (state.active !== who) return { ok: false, error: 'Not your turn.' };
    const s = sideOf(state, who), foeWho = foeOf(who), foe = sideOf(state, foeWho);
    const g = s.board[lane];
    if (!g) return { ok: false, error: 'No guardian in that lane.' };
    if (g.exhausted) return { ok: false, error: `${g.name} is exhausted this turn.` };
    const legal = legalAttackTargets(state, who, lane);
    const isLegal = legal.some(t => t.kind === target.kind && (t.kind === 'hero' || t.lane === target.lane));
    if (!isLegal) return { ok: false, error: 'A Guard must be attacked first.' };

    g.exhausted = true;
    const atk = effectiveAtk(state, g);
    if (target.kind === 'hero') {
      damageHero(state, foeWho, atk, g.name);
    } else {
      const d = foe.board[target.lane];
      const dmg = atk + (g.keyword === 'venom' ? 2 : 0);
      d.curHp -= dmg;
      log(state, `${g.name} strikes ${d.name} for ${dmg}${g.keyword === 'venom' ? ' (Venom)' : ''}.`);
      // defender strikes back
      const back = effectiveAtk(state, d);
      g.curHp -= back;
      log(state, `${d.name} strikes back for ${back}.`);
      if (d.keyword === 'thorns') { g.curHp -= 1; log(state, `Thorns prick ${g.name} for 1.`); }
      if (g.keyword === 'thorns' && d.curHp > 0) { d.curHp -= 1; }
    }
    cleanupDead(state);
    return { ok: true };
  }

  function endTurn(state, who) {
    if (state.winner) return { ok: false, error: 'The duel is over.' };
    if (state.active !== who) return { ok: false, error: 'Not your turn.' };
    if (who === 'enemy') {
      state.turn += 1;
      state.seasonIndex = (state.seasonIndex + 1) % 4;
      log(state, `— Turn ${state.turn}. The Season Wheel turns to ${season(state)} ${SEASON_ICON[season(state)]} —`);
      startTurn(state, 'player', false);
    } else {
      startTurn(state, 'enemy', false);
    }
    checkWinner(state);
    return { ok: true };
  }

  // --- AI: heuristic, difficulty-scaled ---
  function aiTakeTurn(state, who, rand) {
    rand = rand || rng(hashSeed(state.seed + '|ai|' + state.turn + '|' + who));
    const s = sideOf(state, who), foeWho = foeOf(who), foe = sideOf(state, foeWho);
    const difficulty = state.difficulty;
    const actions = [];
    let safety = 0;

    // 1) Play cards greedily (best value first; story mode sometimes passes).
    while (!state.winner && safety++ < 20) {
      const playable = s.hand.map((c, i) => ({ c, i })).filter(({ c }) => c.cost <= s.mana);
      if (!playable.length) break;
      if (difficulty === 'story' && rand() < 0.25) break;
      playable.sort((a, b) => cardValue(state, b.c) - cardValue(state, a.c));
      const { c, i } = playable[0];
      let lane = null, target = null;
      if (c.type === 'guardian') {
        lane = s.board.findIndex(x => !x);
        if (lane === -1) {
          // board full: try a spell instead
          const spell = playable.find(({ c: x }) => x.type === 'spell');
          if (!spell) break;
          if (!tryPlaySpell(state, who, spell.i, rand)) break;
          actions.push('spell:' + spell.c.name);
          continue;
        }
      } else {
        if (!tryPlaySpell(state, who, i, rand)) {
          // unplayable spell right now (e.g. buff with empty board): mark by breaking if nothing else
          const other = playable.find(({ c: x, i: j }) => j !== i && x.type === 'guardian' && s.board.some(b => !b));
          if (!other) break;
          lane = s.board.findIndex(x => !x);
          const r = playCard(state, who, other.i, lane, null);
          if (!r.ok) break;
          actions.push('play:' + other.c.name);
          continue;
        }
        actions.push('spell:' + c.name);
        continue;
      }
      const r = playCard(state, who, i, lane, target);
      if (!r.ok) break;
      actions.push('play:' + c.name);
    }

    // 2) Attack with every ready guardian.
    for (let lane = 0; lane < LANES && !state.winner; lane++) {
      const g = s.board[lane];
      if (!g || g.exhausted) continue;
      const targets = legalAttackTargets(state, who, lane);
      let chosen = targets[targets.length - 1];
      const atk = effectiveAtk(state, g) + (g.keyword === 'venom' ? 2 : 0);
      const killable = targets.filter(t => t.kind === 'guardian' && foe.board[t.lane].curHp <= atk);
      if (difficulty !== 'story' && killable.length) {
        // trade up: kill the biggest threat we can finish, prefer surviving
        killable.sort((a, b) => effectiveAtk(state, foe.board[b.lane]) - effectiveAtk(state, foe.board[a.lane]));
        chosen = killable[0];
      } else if (difficulty === 'expert' && targets.some(t => t.kind === 'hero') && foe.life <= atk) {
        chosen = { kind: 'hero' }; // lethal
      } else if (difficulty === 'story' && targets.length > 1 && rand() < 0.5) {
        chosen = targets[Math.floor(rand() * targets.length)];
      }
      const r = attack(state, who, lane, chosen);
      if (r.ok) actions.push('attack:' + g.name);
    }

    if (!state.winner) endTurn(state, who);
    return actions;
  }

  function cardValue(state, c) {
    if (c.type === 'guardian') return c.atk + c.hp + (c.season === season(state) ? 1 : 0) + (c.keyword ? 1 : 0);
    return c.cost * 2 + 1;
  }

  function tryPlaySpell(state, who, handIndex, rand) {
    const s = sideOf(state, who), foeWho = foeOf(who), foe = sideOf(state, foeWho);
    const c = s.hand[handIndex];
    if (!c || c.type !== 'spell') return false;
    let target = null;
    if (c.effect === 'damage') {
      const killable = foe.board.map((g, i) => ({ g, i })).filter(({ g }) => g && g.curHp <= c.amount);
      if (killable.length) target = { kind: 'guardian', side: foeWho, lane: killable[0].i };
      else if (foe.life <= c.amount) target = { kind: 'hero', side: foeWho };
      else if (foe.board.some(Boolean) && state.difficulty === 'expert') {
        const i = foe.board.findIndex(Boolean); target = { kind: 'guardian', side: foeWho, lane: i };
      } else target = { kind: 'hero', side: foeWho };
    } else if (c.effect === 'buff') {
      const i = s.board.findIndex(Boolean);
      if (i === -1) return false;
      target = { kind: 'guardian', side: who, lane: i };
    } else if (c.effect === 'stun') {
      const i = foe.board.findIndex(Boolean);
      if (i === -1) return false;
      target = { kind: 'guardian', side: foeWho, lane: i };
    } else if (c.effect === 'damageAllEnemy' || c.effect === 'stunAll') {
      if (!foe.board.some(Boolean)) return false;
    } else if (c.effect === 'healAll' || c.effect === 'healHeroDraw') {
      if (s.life > s.maxLife - 3 && c.effect === 'healAll') return false;
    }
    return playCard(state, who, handIndex, null, target).ok;
  }

  // A one-line hint for the human player.
  function hint(state) {
    if (state.winner) return 'The duel is over — start a new one.';
    const s = state.player;
    const ready = s.board.map((g, i) => ({ g, i })).filter(({ g }) => g && !g.exhausted);
    for (const { g, i } of ready) {
      const targets = legalAttackTargets(state, 'player', i);
      if (targets.some(t => t.kind === 'hero') && state.enemy.life <= effectiveAtk(state, g))
        return `${g.name} can finish the duel — attack the rival directly!`;
    }
    const playable = s.hand.filter(c => c.cost <= s.mana);
    const bloom = playable.find(c => c.season === season(state));
    if (bloom) return `It is ${season(state)}: ${bloom.name} Blooms (+1 Attack / Resonance). Play it.`;
    if (playable.length) return `You can afford ${playable[0].name}. Plant guardians before attacking.`;
    if (ready.length) return `${ready[0].g.name} is ready — click it, then choose a target.`;
    return 'Nothing left to play — end your turn and let the Wheel turn.';
  }

  // Full AI-vs-AI game for balance simulation.
  function simulate(seed, rivalIndex = 0, difficulty = 'standard', maxTurns = 60) {
    const state = createGame({ seed, rivalIndex, difficulty });
    let guard = 0;
    while (!state.winner && state.turn <= maxTurns && guard++ < 500) {
      if (state.active === 'player') aiTakeTurn(state, 'player');
      else aiTakeTurn(state, 'enemy');
    }
    return { winner: state.winner || 'draw', turns: state.turn,
             playerLife: state.player.life, enemyLife: state.enemy.life };
  }

  return { SEASONS, SEASON_ICON, LANES, CARD_POOL, RIVALS, BOONS,
           createGame, playCard, attack, endTurn, aiTakeTurn, hint, simulate,
           legalAttackTargets, effectiveAtk, season, spellNeedsTarget, hashSeed };
});
