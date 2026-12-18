// Seasonwheel Conservatory — game rules, written as a small pure module.
//
// The whole duel lives in one plain object ("state") and every rule is a
// function that mutates that object and appends human-readable lines to
// state.log.  Nothing here touches the DOM, timers or the network, so the
// identical file drives the browser UI and the Node test-suite.
//
// Duel sketch:
//   * Two keepers, three planting lanes each, a shared Season Wheel.
//   * Sunlight is mana: +1 maximum per own turn (cap 7), refilled each turn.
//   * Guardians stay planted and fight with Attack/Health; spells resolve
//     once and go to the discard pile.
//   * Bloom: a guardian whose season matches the Wheel hits for +1.
//   * Resonance: the second card of one season in a turn refunds 1 Sunlight.
//   * The Wheel advances after the rival's turn, so each full round is a
//     new season.  Empty decks cause escalating fatigue damage.
'use strict';

const SeasonwheelEngine = (() => {
  const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
  const SEASON_ICON = { Spring: '✿', Summer: '☀', Autumn: '🍂', Winter: '❄' };
  const LANE_COUNT = 3;
  const SUNLIGHT_CAP = 7;
  const HAND_CAP = 8;
  const DECK_SIZE = 30;

  // ---- card catalogue -----------------------------------------------------
  // Guardians: [id, name, season, cost, attack, health, keyword, rules text]
  const GUARDIAN_ROWS = [
    ['seedling-scout', 'Seedling Scout', 'Spring', 1, 2, 1, 'swift', 'Swift — may attack the turn it is planted.'],
    ['rain-barrel-imp', 'Rain-Barrel Imp', 'Spring', 1, 1, 3, 'sprout', 'Sprout — draw a card when planted.'],
    ['pollen-duelist', 'Pollen Duelist', 'Spring', 2, 3, 2, '', ''],
    ['mossback-tortoise', 'Mossback Tortoise', 'Spring', 2, 1, 5, 'guard', 'Guard — attackers must strike it first.'],
    ['tulip-lancer', 'Tulip Lancer', 'Spring', 3, 4, 3, 'swift', 'Swift — may attack the turn it is planted.'],
    ['greenhouse-warden', 'Greenhouse Warden', 'Spring', 4, 3, 6, 'guard', 'Guard — attackers must strike it first.'],
    ['first-bloom-keeper', 'First-Bloom Keeper', 'Spring', 5, 5, 6, 'mend', 'Mend — restore 3 Life to your keeper when planted.'],
    ['sunspite-bee', 'Sunspite Bee', 'Summer', 1, 2, 1, 'swift', 'Swift — may attack the turn it is planted.'],
    ['kiln-cat', 'Kiln Cat', 'Summer', 2, 3, 2, 'thorns', 'Thorns 1 — attackers take 1 extra damage.'],
    ['marigold-brute', 'Marigold Brute', 'Summer', 3, 4, 4, '', ''],
    ['drought-prophet', 'Drought Prophet', 'Summer', 3, 2, 4, 'sprout', 'Sprout — draw a card when planted.'],
    ['heat-haze-rider', 'Heat-Haze Rider', 'Summer', 4, 5, 3, 'swift', 'Swift — may attack the turn it is planted.'],
    ['solstice-giant', 'Solstice Giant', 'Summer', 6, 7, 7, '', ''],
    ['acorn-squire', 'Acorn Squire', 'Autumn', 1, 1, 2, 'guard', 'Guard — attackers must strike it first.'],
    ['cider-witch', 'Cider Witch', 'Autumn', 2, 2, 3, 'mend', 'Mend — restore 3 Life to your keeper when planted.'],
    ['harvest-reaper', 'Harvest Reaper', 'Autumn', 3, 4, 3, 'venom', 'Venom — +2 damage against guardians.'],
    ['pumpkin-sentinel', 'Pumpkin Sentinel', 'Autumn', 3, 2, 6, 'guard', 'Guard — attackers must strike it first.'],
    ['ember-fox', 'Ember Fox', 'Autumn', 4, 5, 4, 'thorns', 'Thorns 1 — attackers take 1 extra damage.'],
    ['orchard-titan', 'Orchard Titan', 'Autumn', 6, 6, 8, 'guard', 'Guard — attackers must strike it first.'],
    ['frost-moth', 'Frost Moth', 'Winter', 1, 2, 2, '', ''],
    ['icicle-archer', 'Icicle Archer', 'Winter', 2, 3, 2, 'venom', 'Venom — +2 damage against guardians.'],
    ['snowdrift-yak', 'Snowdrift Yak', 'Winter', 3, 3, 5, 'guard', 'Guard — attackers must strike it first.'],
    ['aurora-owl', 'Aurora Owl', 'Winter', 4, 4, 4, 'sprout', 'Sprout — draw a card when planted.'],
    ['glacier-knight', 'Glacier Knight', 'Winter', 5, 5, 6, 'guard', 'Guard — attackers must strike it first.'],
    ['long-night-queen', 'Long-Night Queen', 'Winter', 6, 6, 7, 'mend', 'Mend — restore 3 Life to your keeper when planted.'],
  ];
  // Spells: [id, name, season, cost, effect, amount, rules text]
  const SPELL_ROWS = [
    ['spring-rain', 'Spring Rain', 'Spring', 2, 'healAll', 2, 'Restore 2 Life to your keeper and each of your guardians.'],
    ['new-shoots', 'New Shoots', 'Spring', 1, 'draw', 2, 'Draw 2 cards.'],
    ['photosynthesis', 'Photosynthesis', 'Spring', 2, 'buff', 2, 'One of your guardians grows by +2/+2.'],
    ['sunbeam', 'Sunbeam', 'Summer', 2, 'damage', 3, 'Deal 3 damage to any target.'],
    ['heatwave', 'Heatwave', 'Summer', 4, 'damageAllEnemy', 2, 'Deal 2 damage to every rival guardian.'],
    ['second-sun', 'Second Sun', 'Summer', 1, 'mana', 2, 'Gain 2 Sunlight this turn.'],
    ['falling-leaves', 'Falling Leaves', 'Autumn', 2, 'damage', 2, 'Deal 2 damage to any target, then draw a card.'],
    ['harvest-feast', 'Harvest Feast', 'Autumn', 3, 'healHeroDraw', 4, 'Restore 4 Life to your keeper, then draw a card.'],
    ['compost', 'Compost', 'Autumn', 1, 'buff', 1, 'One of your guardians grows by +1/+3.'],
    ['frostbite', 'Frostbite', 'Winter', 2, 'stun', 2, 'Deal 2 damage to a guardian and Stun it.'],
    ['deep-sleep', 'Deep Sleep', 'Winter', 3, 'stunAll', 0, 'Stun every rival guardian.'],
    ['turn-the-wheel', 'Turn the Wheel', 'Winter', 1, 'season', 1, 'Advance the Season Wheel one step, then draw a card.'],
  ];

  const CARD_POOL = [
    ...GUARDIAN_ROWS.map(([id, name, seasonName, cost, atk, hp, keyword, text]) =>
      ({ id, name, season: seasonName, cost, atk, hp, keyword, text, type: 'guardian' })),
    ...SPELL_ROWS.map(([id, name, seasonName, cost, effect, amount, text]) =>
      ({ id, name, season: seasonName, cost, effect, amount, text, type: 'spell', atk: 0, hp: 0, keyword: '' })),
  ];
  const CARD_BY_ID = new Map(CARD_POOL.map((card) => [card.id, card]));

  const RIVALS = [
    {
      id: 'fern', name: 'Fern, the Apprentice', title: 'Keeper of the First Glasshouse',
      life: 18, favoured: 'Spring',
      quote: 'Mind the seedlings. They bite back, politely.',
      ability: 'Fern begins with an Acorn Squire already planted.',
    },
    {
      id: 'solace', name: 'Solace of the Long Noon', title: 'Keeper of the Sun Court',
      life: 21, favoured: 'Summer',
      quote: 'No shade here. Bring your own.',
      ability: 'Solace gains +1 Sunlight on her first two turns.',
    },
    {
      id: 'vesper', name: 'Vesper, the Frost Curator', title: 'Keeper of the Winter Wing',
      life: 22, favoured: 'Winter',
      quote: 'Everything in my wing is preserved. Including defeats.',
      ability: 'The Wheel starts on Winter and Vesper\'s deck leans Winter.',
    },
  ];

  const BOONS = [
    { id: 'deep-roots', name: 'Deep Roots', text: '+5 maximum Life in every later duel.' },
    { id: 'early-sun', name: 'Early Sun', text: 'Begin each duel with 1 extra Sunlight.' },
    { id: 'seed-vault', name: 'Seed Vault', text: 'Your deck gains a Solstice Giant and a Long-Night Queen.' },
    { id: 'wide-glass', name: 'Wide Glass', text: 'Draw one extra card at the start of each duel.' },
    { id: 'rich-soil', name: 'Rich Soil', text: 'Every guardian in your deck has +1 Health.' },
  ];

  // ---- deterministic randomness ------------------------------------------
  // A seed string is hashed (FNV-1a) and fed to mulberry32, so a duel is
  // fully reproducible from its seed — handy for the seed box on the title
  // screen and for balance simulations.
  function hashSeed(text) {
    let hash = 0x811c9dc5;
    const str = String(text);
    for (let i = 0; i < str.length; i += 1) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return hash >>> 0;
  }

  function makeRandom(seedNumber) {
    let state = seedNumber >>> 0;
    return function nextRandom() {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffled(items, random) {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      const tmp = copy[i]; copy[i] = copy[j]; copy[j] = tmp;
    }
    return copy;
  }

  // ---- deck building -------------------------------------------------------
  let nextUid = 1;
  function freshCopy(template) {
    const card = { ...template };
    card.uid = nextUid; nextUid += 1;
    card.curHp = card.hp;
    card.bonusAtk = 0;
    card.bonusHp = 0;
    card.exhausted = false;
    card.stunned = false;
    return card;
  }

  // Thirty cards, at most two copies of anything, weighted toward the
  // keeper's favoured season and with a sane cost curve (few 5+ cards).
  function buildDeck(random, favouredSeason, extraIds) {
    const weightedPool = [];
    for (const card of CARD_POOL) {
      const copies = card.season === favouredSeason ? 3 : 1;
      for (let i = 0; i < copies; i += 1) weightedPool.push(card);
    }
    const deck = [];
    const copyCount = new Map();
    let heavyCards = 0;
    let attempts = 0;
    while (deck.length < DECK_SIZE && attempts < 8000) {
      attempts += 1;
      const pick = weightedPool[Math.floor(random() * weightedPool.length)];
      if ((copyCount.get(pick.id) || 0) >= 2) continue;
      if (pick.cost >= 5 && heavyCards >= 6) continue;
      copyCount.set(pick.id, (copyCount.get(pick.id) || 0) + 1);
      if (pick.cost >= 5) heavyCards += 1;
      deck.push(freshCopy(pick));
    }
    for (const id of extraIds || []) {
      const template = CARD_BY_ID.get(id);
      if (template) deck.push(freshCopy(template));
    }
    return shuffled(deck, random);
  }

  // ---- state helpers -------------------------------------------------------
  function note(state, line) {
    state.log.push(line);
    if (state.log.length > 240) state.log.splice(0, state.log.length - 240);
  }
  const keeper = (state, who) => (who === 'player' ? state.player : state.enemy);
  const opponentOf = (who) => (who === 'player' ? 'enemy' : 'player');
  const currentSeason = (state) => SEASONS[state.seasonIndex];

  function newKeeper(name, life, deck) {
    return {
      name, life, maxLife: life, deck, hand: [], discard: [],
      board: [null, null, null], mana: 0, maxMana: 0, fatigue: 0,
    };
  }

  function createGame(options) {
    const opts = options || {};
    const seed = opts.seed == null ? 'seasonwheel' : String(opts.seed);
    const rivalIndex = Math.max(0, Math.min(RIVALS.length - 1, opts.rivalIndex || 0));
    const difficulty = opts.difficulty || 'standard';
    const boons = (opts.boons || []).slice();
    const rival = RIVALS[rivalIndex];
    const random = makeRandom(hashSeed(`${seed}|${rivalIndex}|${difficulty}`));

    const vaultCards = boons.includes('seed-vault') ? ['solstice-giant', 'long-night-queen'] : [];
    const playerDeck = buildDeck(random, 'Spring', vaultCards);
    if (boons.includes('rich-soil')) {
      for (const card of playerDeck) {
        if (card.type === 'guardian') { card.hp += 1; card.curHp += 1; }
      }
    }
    const rivalDeck = buildDeck(random, rival.favoured, []);
    const lifeShift = difficulty === 'story' ? -3 : difficulty === 'expert' ? 3 : 0;

    const state = {
      seed, rivalIndex, difficulty, boons,
      seasonIndex: rival.id === 'vesper' ? 3 : 0,
      turn: 1, active: 'player', phase: 'play', winner: null,
      player: newKeeper('You', 20 + (boons.includes('deep-roots') ? 5 : 0), playerDeck),
      enemy: newKeeper(rival.name, Math.max(12, rival.life + lifeShift), rivalDeck),
      log: [], playedThisTurn: [], score: 0,
      stats: { cardsPlayed: 0, damageDealt: 0, guardiansLost: 0 },
    };

    drawCards(state, 'player', 5 + (boons.includes('wide-glass') ? 1 : 0));
    drawCards(state, 'enemy', 5);
    if (rival.id === 'fern') {
      const squire = freshCopy(CARD_BY_ID.get('acorn-squire'));
      squire.exhausted = true; // planted before the duel; cannot strike yet
      state.enemy.board[1] = squire;
    }
    beginTurn(state, 'player', true);
    note(state, `Duel against ${rival.name}. ${rival.ability}`);
    note(state, `The Wheel rests on ${currentSeason(state)} — ${currentSeason(state)} guardians Bloom for +1 Attack.`);
    return state;
  }

  function drawCards(state, who, count) {
    const side = keeper(state, who);
    for (let i = 0; i < count; i += 1) {
      if (side.deck.length === 0) {
        side.fatigue += 1;
        side.life -= side.fatigue;
        note(state, `${side.name} reaches for a card that is not there — fatigue ${side.fatigue}.`);
        settleWinner(state);
        continue;
      }
      const card = side.deck.pop();
      if (side.hand.length >= HAND_CAP) {
        side.discard.push(card);
        note(state, `${side.name}'s hand is full, so ${card.name} is composted.`);
      } else {
        side.hand.push(card);
      }
    }
  }

  function beginTurn(state, who, isOpeningTurn) {
    const side = keeper(state, who);
    state.active = who;
    state.playedThisTurn = [];
    if (!isOpeningTurn) drawCards(state, who, 1);
    side.maxMana = Math.min(SUNLIGHT_CAP, side.maxMana + 1);
    side.mana = side.maxMana;
    if (who === 'player' && state.turn === 1 && state.boons.includes('early-sun')) side.mana += 1;
    if (who === 'enemy' && RIVALS[state.rivalIndex].id === 'solace' && state.turn <= 2) side.mana += 1;
    for (const guardian of side.board) {
      if (!guardian) continue;
      if (guardian.stunned) {
        guardian.stunned = false;
        guardian.exhausted = true;
        note(state, `${guardian.name} shakes off its Stun but cannot attack this turn.`);
      } else {
        guardian.exhausted = false;
      }
    }
  }

  // Attack after buffs and the Bloom bonus for matching the Wheel.
  function effectiveAtk(state, guardian) {
    const bloom = guardian.season === currentSeason(state) ? 1 : 0;
    return guardian.atk + guardian.bonusAtk + bloom;
  }

  function settleWinner(state) {
    if (state.winner) return state.winner;
    const playerDown = state.player.life <= 0;
    const enemyDown = state.enemy.life <= 0;
    if (!playerDown && !enemyDown) return null;
    state.winner = playerDown && enemyDown ? 'draw' : enemyDown ? 'player' : 'enemy';
    state.phase = 'over';
    state.score = Math.max(0,
      state.player.life * 10
      + state.stats.damageDealt * 2
      - state.turn * 3
      + (state.winner === 'player' ? 100 : 0));
    note(state, state.winner === 'player'
      ? 'Victory — the conservatory blooms for you.'
      : state.winner === 'draw'
        ? 'A draw: both keepers fall among the leaves.'
        : 'Defeat. The glasshouse dims, but seeds remain.');
    return state.winner;
  }

  function sweepFallen(state) {
    for (const who of ['player', 'enemy']) {
      const side = keeper(state, who);
      side.board.forEach((guardian, lane) => {
        if (guardian && guardian.curHp <= 0) {
          side.board[lane] = null;
          side.discard.push(guardian);
          if (who === 'player') state.stats.guardiansLost += 1;
          note(state, `${guardian.name} is composted.`);
        }
      });
    }
    settleWinner(state);
  }

  function hurtKeeper(state, who, amount, sourceName) {
    const side = keeper(state, who);
    side.life -= amount;
    if (who === 'enemy') state.stats.damageDealt += amount;
    note(state, `${sourceName} deals ${amount} to ${side.name} (${Math.max(0, side.life)} Life left).`);
    settleWinner(state);
  }

  // ---- playing cards -------------------------------------------------------
  const TARGETED_EFFECTS = new Set(['damage', 'buff', 'stun']);
  const spellNeedsTarget = (card) => TARGETED_EFFECTS.has(card.effect);

  function fail(error) { return { ok: false, error }; }

  function playCard(state, who, handIndex, lane, target) {
    if (state.winner) return fail('The duel is already over.');
    if (state.active !== who) return fail('It is not your turn.');
    const side = keeper(state, who);
    const card = side.hand[handIndex];
    if (!card) return fail('That card is not in your hand.');
    if (card.cost > side.mana) return fail(`${card.name} needs ${card.cost} Sunlight; you have ${side.mana}.`);

    if (card.type === 'guardian') {
      if (lane == null || lane < 0 || lane >= LANE_COUNT) return fail('Choose a lane to plant in.');
      if (side.board[lane]) return fail('That lane is already planted.');
    } else if (spellNeedsTarget(card)) {
      if (!target) return fail('Choose a target first.');
      const targetSide = target.side ? keeper(state, target.side) : null;
      if (card.effect === 'buff'
        && !(target.kind === 'guardian' && target.side === who && side.board[target.lane])) {
        return fail('Growth spells only work on your own guardians.');
      }
      if (card.effect === 'stun'
        && !(target.kind === 'guardian' && targetSide && targetSide.board[target.lane])) {
        return fail('Frostbite needs a guardian to bite.');
      }
      if (card.effect === 'damage' && target.kind === 'guardian'
        && !(targetSide && targetSide.board[target.lane])) {
        return fail('There is no guardian there.');
      }
    }

    side.mana -= card.cost;
    side.hand.splice(handIndex, 1);
    if (who === 'player') state.stats.cardsPlayed += 1;

    // Resonance rewards planning a same-season pair in one turn.
    if (state.playedThisTurn.includes(card.season)) {
      side.mana += 1;
      note(state, `Resonance — a second ${card.season} card refunds 1 Sunlight.`);
    }
    state.playedThisTurn.push(card.season);

    if (card.type === 'guardian') {
      card.curHp = card.hp + card.bonusHp;
      card.exhausted = card.keyword !== 'swift';
      side.board[lane] = card;
      note(state, `${side.name} plants ${card.name} (${effectiveAtk(state, card)}/${card.curHp}) in lane ${lane + 1}.`);
      if (card.keyword === 'sprout') drawCards(state, who, 1);
      if (card.keyword === 'mend') {
        side.life = Math.min(side.maxLife, side.life + 3);
        note(state, `${card.name} mends ${side.name} for 3 Life.`);
      }
    } else {
      side.discard.push(card);
      note(state, `${side.name} casts ${card.name}.`);
      resolveSpell(state, who, card, target);
    }
    sweepFallen(state);
    return { ok: true };
  }

  function resolveSpell(state, who, card, target) {
    const side = keeper(state, who);
    const foeWho = opponentOf(who);
    const foe = keeper(state, foeWho);
    switch (card.effect) {
      case 'damage': {
        if (target.kind === 'hero') {
          hurtKeeper(state, target.side, card.amount, card.name);
        } else {
          const victim = keeper(state, target.side).board[target.lane];
          if (victim) {
            victim.curHp -= card.amount;
            note(state, `${card.name} deals ${card.amount} to ${victim.name}.`);
          }
        }
        if (card.id === 'falling-leaves') drawCards(state, who, 1);
        break;
      }
      case 'damageAllEnemy':
        for (const guardian of foe.board) if (guardian) guardian.curHp -= card.amount;
        note(state, `${card.name} scorches every rival guardian for ${card.amount}.`);
        break;
      case 'healAll':
        side.life = Math.min(side.maxLife, side.life + card.amount);
        for (const guardian of side.board) {
          if (guardian) guardian.curHp = Math.min(guardian.hp + guardian.bonusHp, guardian.curHp + card.amount);
        }
        note(state, `${card.name} restores ${card.amount} Life across your side.`);
        break;
      case 'healHeroDraw':
        side.life = Math.min(side.maxLife, side.life + card.amount);
        drawCards(state, who, 1);
        break;
      case 'draw':
        drawCards(state, who, card.amount);
        break;
      case 'mana':
        side.mana += card.amount;
        note(state, `${card.name} grants ${card.amount} extra Sunlight.`);
        break;
      case 'buff': {
        const guardian = side.board[target.lane];
        if (guardian) {
          const healthGain = card.id === 'compost' ? 3 : card.amount;
          guardian.bonusAtk += card.amount;
          guardian.bonusHp += healthGain;
          guardian.curHp += healthGain;
          note(state, `${guardian.name} grows to ${effectiveAtk(state, guardian)}/${guardian.curHp}.`);
        }
        break;
      }
      case 'stun': {
        const victim = keeper(state, target.side).board[target.lane];
        if (victim) {
          victim.curHp -= card.amount;
          victim.stunned = true;
          note(state, `${victim.name} is frostbitten and Stunned.`);
        }
        break;
      }
      case 'stunAll':
        for (const guardian of foe.board) if (guardian) guardian.stunned = true;
        note(state, 'Deep Sleep stills every rival guardian.');
        break;
      case 'season':
        state.seasonIndex = (state.seasonIndex + 1) % SEASONS.length;
        note(state, `The Season Wheel turns to ${currentSeason(state)}.`);
        drawCards(state, who, 1);
        break;
      default:
        break;
    }
  }

  // ---- combat --------------------------------------------------------------
  // Guard guardians soak every attack: while one stands, nothing else —
  // neither the keeper nor other guardians — may be targeted.
  function legalAttackTargets(state, who) {
    const foe = keeper(state, opponentOf(who));
    const guardLanes = [];
    foe.board.forEach((guardian, lane) => {
      if (guardian && guardian.keyword === 'guard') guardLanes.push(lane);
    });
    if (guardLanes.length > 0) return guardLanes.map((lane) => ({ kind: 'guardian', lane }));
    const targets = [];
    foe.board.forEach((guardian, lane) => {
      if (guardian) targets.push({ kind: 'guardian', lane });
    });
    targets.push({ kind: 'hero' });
    return targets;
  }

  function attack(state, who, lane, target) {
    if (state.winner) return fail('The duel is already over.');
    if (state.active !== who) return fail('It is not your turn.');
    const side = keeper(state, who);
    const foeWho = opponentOf(who);
    const foe = keeper(state, foeWho);
    const attacker = side.board[lane];
    if (!attacker) return fail('No guardian stands in that lane.');
    if (attacker.exhausted) return fail(`${attacker.name} has already acted this turn.`);
    const legal = legalAttackTargets(state, who);
    const allowed = legal.some((option) => option.kind === target.kind
      && (option.kind === 'hero' || option.lane === target.lane));
    if (!allowed) return fail('A Guard guardian must be attacked first.');

    attacker.exhausted = true;
    if (target.kind === 'hero') {
      hurtKeeper(state, foeWho, effectiveAtk(state, attacker), attacker.name);
    } else {
      const defender = foe.board[target.lane];
      const venomBonus = attacker.keyword === 'venom' ? 2 : 0;
      const dealt = effectiveAtk(state, attacker) + venomBonus;
      defender.curHp -= dealt;
      note(state, `${attacker.name} strikes ${defender.name} for ${dealt}${venomBonus ? ' (Venom)' : ''}.`);
      const struckBack = effectiveAtk(state, defender);
      attacker.curHp -= struckBack;
      note(state, `${defender.name} strikes back for ${struckBack}.`);
      if (defender.keyword === 'thorns') {
        attacker.curHp -= 1;
        note(state, `Thorns prick ${attacker.name} for 1.`);
      }
      if (attacker.keyword === 'thorns' && defender.curHp > 0) defender.curHp -= 1;
    }
    sweepFallen(state);
    return { ok: true };
  }

  function endTurn(state, who) {
    if (state.winner) return fail('The duel is already over.');
    if (state.active !== who) return fail('It is not your turn.');
    if (who === 'player') {
      beginTurn(state, 'enemy', false);
    } else {
      state.turn += 1;
      state.seasonIndex = (state.seasonIndex + 1) % SEASONS.length;
      note(state, `— Turn ${state.turn}: the Wheel turns to ${currentSeason(state)} ${SEASON_ICON[currentSeason(state)]} —`);
      beginTurn(state, 'player', false);
    }
    settleWinner(state);
    return { ok: true };
  }

  // ---- rival AI --------------------------------------------------------------
  // Greedy heuristic: play the best-value affordable cards (spells get simple
  // target sense), then attack — preferring favourable kills, taking lethal
  // on Expert, and dithering a little on Story so new players can learn.
  function cardValue(state, card) {
    if (card.type === 'guardian') {
      return card.atk + card.hp + (card.season === currentSeason(state) ? 1 : 0) + (card.keyword ? 1 : 0);
    }
    return card.cost * 2 + 1;
  }

  function aiSpellTarget(state, who, card) {
    const side = keeper(state, who);
    const foeWho = opponentOf(who);
    const foe = keeper(state, foeWho);
    if (card.effect === 'damage') {
      const finishable = foe.board.findIndex((g) => g && g.curHp <= card.amount);
      if (finishable >= 0) return { kind: 'guardian', side: foeWho, lane: finishable };
      if (foe.life <= card.amount) return { kind: 'hero', side: foeWho };
      if (state.difficulty === 'expert') {
        const anyLane = foe.board.findIndex(Boolean);
        if (anyLane >= 0) return { kind: 'guardian', side: foeWho, lane: anyLane };
      }
      return { kind: 'hero', side: foeWho };
    }
    if (card.effect === 'buff') {
      const lane = side.board.findIndex(Boolean);
      return lane >= 0 ? { kind: 'guardian', side: who, lane } : null;
    }
    if (card.effect === 'stun') {
      const lane = foe.board.findIndex(Boolean);
      return lane >= 0 ? { kind: 'guardian', side: foeWho, lane } : null;
    }
    if (card.effect === 'damageAllEnemy' || card.effect === 'stunAll') {
      return foe.board.some(Boolean) ? {} : null; // untargeted, but pointless on an empty board
    }
    if (card.effect === 'healAll' && side.life > side.maxLife - 3) return null;
    return {};
  }

  function aiTakeTurn(state, who, random) {
    const rand = random || makeRandom(hashSeed(`${state.seed}|ai|${state.turn}|${who}`));
    const side = keeper(state, who);
    const foe = keeper(state, opponentOf(who));
    const actions = [];

    // Playing phase: keep spending Sunlight while something useful is held.
    let guardRail = 0;
    while (!state.winner && guardRail < 24) {
      guardRail += 1;
      const affordable = side.hand
        .map((card, index) => ({ card, index }))
        .filter(({ card }) => card.cost <= side.mana)
        .sort((a, b) => cardValue(state, b.card) - cardValue(state, a.card));
      if (affordable.length === 0) break;
      if (state.difficulty === 'story' && rand() < 0.25) break;

      let acted = false;
      for (const { card, index } of affordable) {
        if (card.type === 'guardian') {
          const lane = side.board.findIndex((slot) => !slot);
          if (lane === -1) continue;
          if (playCard(state, who, index, lane, null).ok) {
            actions.push(`play:${card.name}`);
            acted = true;
          }
        } else {
          const target = aiSpellTarget(state, who, card);
          if (target === null) continue;
          if (playCard(state, who, index, null, spellNeedsTarget(card) ? target : null).ok) {
            actions.push(`spell:${card.name}`);
            acted = true;
          }
        }
        if (acted) break;
      }
      if (!acted) break;
    }

    // Attack phase.
    for (let lane = 0; lane < LANE_COUNT && !state.winner; lane += 1) {
      const guardian = side.board[lane];
      if (!guardian || guardian.exhausted) continue;
      const targets = legalAttackTargets(state, who);
      const power = effectiveAtk(state, guardian) + (guardian.keyword === 'venom' ? 2 : 0);
      let chosen = targets[targets.length - 1]; // default: face, or last legal
      const killable = targets.filter(
        (t) => t.kind === 'guardian' && foe.board[t.lane].curHp <= power,
      );
      if (state.difficulty === 'expert'
        && targets.some((t) => t.kind === 'hero')
        && foe.life <= effectiveAtk(state, guardian)) {
        chosen = { kind: 'hero' }; // take the win
      } else if (state.difficulty !== 'story' && killable.length > 0) {
        killable.sort((a, b) =>
          effectiveAtk(state, foe.board[b.lane]) - effectiveAtk(state, foe.board[a.lane]));
        chosen = killable[0]; // trade up into the scariest guardian we can finish
      } else if (state.difficulty === 'story' && targets.length > 1 && rand() < 0.5) {
        chosen = targets[Math.floor(rand() * targets.length)];
      }
      if (attack(state, who, lane, chosen).ok) actions.push(`attack:${guardian.name}`);
    }

    if (!state.winner) endTurn(state, who);
    return actions;
  }

  // One friendly sentence for the Hint button.
  function hint(state) {
    if (state.winner) return 'The duel is settled — start another from the title screen.';
    const side = state.player;
    for (let lane = 0; lane < LANE_COUNT; lane += 1) {
      const guardian = side.board[lane];
      if (!guardian || guardian.exhausted) continue;
      const canReachKeeper = legalAttackTargets(state, 'player').some((t) => t.kind === 'hero');
      if (canReachKeeper && state.enemy.life <= effectiveAtk(state, guardian)) {
        return `${guardian.name} can end it now — send it straight at the rival keeper.`;
      }
    }
    const affordable = side.hand.filter((card) => card.cost <= side.mana);
    const blooming = affordable.find((card) => card.season === currentSeason(state));
    if (blooming) {
      return `It is ${currentSeason(state)}: ${blooming.name} Blooms now, and a second ${currentSeason(state)} card would Resonate.`;
    }
    if (affordable.length > 0) return `You can afford ${affordable[0].name}. Plant before you attack.`;
    const ready = side.board.find((g) => g && !g.exhausted);
    if (ready) return `${ready.name} is ready — select it, then pick a target.`;
    return 'Nothing more to play. End the turn and let the Wheel move.';
  }

  // Whole AI-vs-AI duel, used for balance checks.
  function simulate(seed, rivalIndex, difficulty, maxTurns) {
    const state = createGame({
      seed, rivalIndex: rivalIndex || 0, difficulty: difficulty || 'standard',
    });
    const turnCap = maxTurns || 60;
    let guardRail = 0;
    while (!state.winner && state.turn <= turnCap && guardRail < 600) {
      guardRail += 1;
      aiTakeTurn(state, state.active);
    }
    return {
      winner: state.winner || 'draw',
      turns: state.turn,
      playerLife: state.player.life,
      enemyLife: state.enemy.life,
    };
  }

  return {
    SEASONS, SEASON_ICON, LANES: LANE_COUNT, CARD_POOL, RIVALS, BOONS,
    createGame, playCard, attack, endTurn, aiTakeTurn, hint, simulate,
    legalAttackTargets, effectiveAtk, season: currentSeason, spellNeedsTarget, hashSeed,
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SeasonwheelEngine;
}
if (typeof self !== 'undefined') {
  self.Seasonwheel = SeasonwheelEngine;
}
