// Seasonwheel Conservatory — browser layer.
//
// Thin by design: src/engine.js owns every rule; this file renders state
// into the DOM and turns clicks and key presses into engine calls.
// Interaction is two-step — choose a card or a ready guardian, then choose
// its lane or target — and the prompt line always names the current step.
// Every interactive element is a real <button>, so Tab + Enter plays the
// whole game, and E ends the turn.
'use strict';

(() => {
  const E = window.Seasonwheel;
  const byId = (id) => document.getElementById(id);
  const el = {};
  [
    'rival-name', 'rival-title', 'rival-quote', 'enemy-life', 'enemy-life-bar',
    'enemy-mana', 'enemy-deck', 'enemy-hand', 'enemy-hand-cards', 'enemy-lanes',
    'player-lanes', 'wheel', 'turn-label', 'phase-label', 'seed-label', 'btn-end',
    'player-life', 'player-life-bar', 'player-mana', 'mana-pips', 'player-deck',
    'score', 'prompt', 'hand-count', 'hand-cards', 'log', 'overlay-title',
    'overlay-how', 'overlay-end', 'sel-difficulty', 'inp-seed', 'end-heading',
    'end-text', 'end-stats', 'boon-choice', 'end-actions', 'btn-sound',
  ].forEach((id) => { el[id] = byId(id); });

  const SEASON_CLASS = {
    Spring: 'season-spring', Summer: 'season-summer',
    Autumn: 'season-autumn', Winter: 'season-winter',
  };

  let game = null;         // engine state
  let mode = 'campaign';   // or 'quick'
  let campaign = null;     // { rivalIndex, boons, difficulty, seed }
  let selection = null;    // { kind:'card', handIndex } | { kind:'attacker', lane }
  let rivalThinking = false;
  let soundOn = true;
  let audio = null;

  // --- sound: tiny WebAudio blips, no files --------------------------------
  function tone(freq, secs, wave) {
    if (!soundOn) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = wave || 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.07, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + secs);
      osc.connect(gain).connect(audio.destination);
      osc.start();
      osc.stop(audio.currentTime + secs);
    } catch (ignore) { /* decoration only */ }
  }
  const sfx = {
    plant: () => tone(392, 0.12, 'triangle'),
    spell: () => tone(659, 0.16),
    hit: () => tone(165, 0.13, 'square'),
    turn: () => tone(523, 0.1, 'triangle'),
    win: () => { tone(523, 0.16); setTimeout(() => tone(784, 0.24), 130); },
    lose: () => tone(196, 0.32, 'sawtooth'),
  };

  // --- duel lifecycle --------------------------------------------------------
  const show = (node) => node.classList.remove('hidden');
  const hide = (node) => node.classList.add('hidden');
  const prompt = (text) => { el.prompt.textContent = text; };

  function seedFromForm() {
    return el['inp-seed'].value.trim() || `duel-${Math.floor(Math.random() * 1e9)}`;
  }

  function beginDuel() {
    game = E.createGame({
      seed: `${campaign.seed}-${campaign.rivalIndex}`,
      rivalIndex: campaign.rivalIndex,
      difficulty: campaign.difficulty,
      boons: campaign.boons,
    });
    selection = null;
    rivalThinking = false;
    hide(el['overlay-title']); hide(el['overlay-end']); hide(el['overlay-how']);
    prompt('Your move — plant a guardian, cast a spell, or send a glowing guardian to attack.');
    render();
  }

  function startCampaign() {
    mode = 'campaign';
    campaign = { rivalIndex: 0, boons: [], difficulty: el['sel-difficulty'].value, seed: seedFromForm() };
    beginDuel();
  }

  function startQuick() {
    mode = 'quick';
    campaign = {
      rivalIndex: Math.floor(Math.random() * E.RIVALS.length),
      boons: [], difficulty: el['sel-difficulty'].value, seed: seedFromForm(),
    };
    beginDuel();
  }

  // --- rendering ---------------------------------------------------------------
  const lifePct = (side) => Math.max(0, Math.min(100, (side.life / side.maxLife) * 100));

  function cardButton(card, attackShown, extraClasses) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `card ${SEASON_CLASS[card.season]} ${extraClasses || ''}`;
    const foot = card.type === 'guardian'
      ? `<span class="card-stats"><b>${attackShown}</b> ⚔ · <b>${card.curHp}</b> ♥</span>`
      : '<span class="card-stats">Spell</span>';
    const keyword = card.keyword
      ? ` · ${card.keyword[0].toUpperCase()}${card.keyword.slice(1)}` : '';
    button.innerHTML =
      `<span class="card-top"><span class="card-season">${E.SEASON_ICON[card.season]} ${card.season}</span>` +
      `<span class="card-cost" title="Sunlight cost">${card.cost}</span></span>` +
      `<span class="card-name">${card.name}</span>` +
      `<span class="card-kind">${card.type === 'guardian' ? 'Guardian' : 'Spell'}${keyword}</span>` +
      `<span class="card-text">${card.text || ''}</span>${foot}`;
    button.setAttribute('aria-label',
      `${card.name}, ${card.season} ${card.type}, cost ${card.cost}. ${card.text || ''}`);
    return button;
  }

  function selectedCard() {
    return selection && selection.kind === 'card' ? game.player.hand[selection.handIndex] : null;
  }
  function selectedTargetedSpell() {
    const card = selectedCard();
    return card && card.type === 'spell' && E.spellNeedsTarget(card) ? card : null;
  }

  function laneNode(side, lane, mine) {
    const guardian = side.board[lane];
    const wrap = document.createElement('div');
    wrap.className = 'lane';
    const label = document.createElement('span');
    label.className = 'lane-label';
    label.textContent = `${mine ? 'Your' : 'Rival'} lane ${lane + 1}`;
    wrap.appendChild(label);

    if (!guardian) {
      const empty = document.createElement('button');
      empty.type = 'button';
      empty.className = 'lane-empty';
      empty.textContent = 'empty lane';
      const card = selectedCard();
      const canPlant = Boolean(mine && card && card.type === 'guardian');
      if (canPlant) empty.classList.add('targetable');
      empty.disabled = !canPlant;
      empty.addEventListener('click', () => plantInto(lane));
      wrap.appendChild(empty);
      return wrap;
    }

    const ready = mine && !guardian.exhausted && !game.winner
      && game.active === 'player' && !rivalThinking;
    const attackTarget = !mine && selection && selection.kind === 'attacker'
      && E.legalAttackTargets(game, 'player').some((t) => t.kind === 'guardian' && t.lane === lane);
    const spell = selectedTargetedSpell();
    const spellTarget = Boolean(spell) && (spell.effect !== 'buff' || mine);
    const face = cardButton(guardian, E.effectiveAtk(game, guardian), [
      guardian.exhausted ? 'exhausted' : '',
      guardian.stunned ? 'stunned' : '',
      ready ? 'ready' : '',
      mine && selection && selection.kind === 'attacker' && selection.lane === lane ? 'selected' : '',
      attackTarget || spellTarget ? 'targetable' : '',
    ].join(' '));
    if (guardian.season === E.season(game)) {
      face.insertAdjacentHTML('beforeend', '<span class="card-flag bloom">Bloom +1 ⚔</span>');
    }
    if (guardian.stunned) {
      face.insertAdjacentHTML('beforeend', '<span class="card-flag">Stunned</span>');
    }
    face.addEventListener('click', () => guardianClicked(lane, mine));
    wrap.appendChild(face);
    return wrap;
  }

  function render() {
    if (!game) return;
    const rival = E.RIVALS[game.rivalIndex];
    el['rival-name'].textContent = rival.name;
    el['rival-title'].textContent = rival.title;
    el['rival-quote'].textContent = `“${rival.quote}”`;
    el['enemy-life'].textContent = `${Math.max(0, game.enemy.life)} / ${game.enemy.maxLife}`;
    el['enemy-life-bar'].style.width = `${lifePct(game.enemy)}%`;
    el['enemy-mana'].textContent = `${game.enemy.mana} / ${game.enemy.maxMana}`;
    el['enemy-deck'].textContent = game.enemy.deck.length;
    el['enemy-hand'].textContent = game.enemy.hand.length;
    el['enemy-hand-cards'].innerHTML =
      game.enemy.hand.map(() => '<span class="card-back" aria-hidden="true">✿</span>').join('');

    el['player-life'].textContent = `${Math.max(0, game.player.life)} / ${game.player.maxLife}`;
    el['player-life-bar'].style.width = `${lifePct(game.player)}%`;
    el['player-mana'].textContent = `${game.player.mana} / ${game.player.maxMana}`;
    el['mana-pips'].textContent = '☀'.repeat(Math.max(0, game.player.mana));
    el['player-deck'].textContent = game.player.deck.length;
    el.score.textContent = game.score;

    el['turn-label'].textContent = `Turn ${game.turn} · ${E.season(game)} ${E.SEASON_ICON[E.season(game)]}`;
    el['phase-label'].textContent = game.winner ? 'Duel over'
      : rivalThinking ? `${rival.name} is thinking…`
        : game.active === 'player' ? 'Your turn' : 'Rival turn';
    el['seed-label'].textContent = `seed: ${game.seed} · ${game.difficulty}`;
    el['btn-end'].disabled = Boolean(game.winner) || rivalThinking || game.active !== 'player';

    el.wheel.innerHTML = E.SEASONS.map((name) =>
      `<span class="wheel-step ${SEASON_CLASS[name]}${name === E.season(game) ? ' active' : ''}">` +
      `${E.SEASON_ICON[name]} ${name}</span>`,
    ).join('<span class="wheel-arrow" aria-hidden="true">→</span>');

    el['enemy-lanes'].replaceChildren(...game.enemy.board.map((_, lane) => laneNode(game.enemy, lane, false)));
    el['player-lanes'].replaceChildren(...game.player.board.map((_, lane) => laneNode(game.player, lane, true)));

    el['hand-count'].textContent = `(${game.player.hand.length} cards · ${game.player.mana} Sunlight)`;
    if (game.player.hand.length === 0) {
      el['hand-cards'].innerHTML = '<p class="hand-empty">No cards in hand — end the turn to draw.</p>';
    } else {
      el['hand-cards'].replaceChildren(...game.player.hand.map((card, index) => {
        const affordable = card.cost <= game.player.mana && !game.winner && !rivalThinking;
        const bloomAttack = card.atk + (card.season === E.season(game) ? 1 : 0);
        const face = cardButton(card, bloomAttack, [
          affordable ? 'playable' : 'unaffordable',
          selection && selection.kind === 'card' && selection.handIndex === index ? 'selected' : '',
        ].join(' '));
        face.disabled = !affordable;
        face.addEventListener('click', () => handCardClicked(index));
        return face;
      }));
    }

    el.log.replaceChildren(...game.log.slice(-40).map((line) => {
      const item = document.createElement('li');
      item.textContent = line;
      return item;
    }));
    el.log.scrollTop = el.log.scrollHeight;
  }

  // --- player input --------------------------------------------------------------
  function report(result) {
    if (result && !result.ok) prompt(result.error);
    return Boolean(result && result.ok);
  }
  function settle() {
    render();
    if (game.winner) showResult();
  }

  function handCardClicked(index) {
    if (!game || game.winner || rivalThinking) return;
    const card = game.player.hand[index];
    if (!card) return;
    if (selection && selection.kind === 'card' && selection.handIndex === index) {
      selection = null;
      prompt('Selection cleared.');
      render();
      return;
    }
    if (card.type === 'spell' && !E.spellNeedsTarget(card)) {
      if (report(E.playCard(game, 'player', index, null, null))) {
        sfx.spell();
        selection = null;
        prompt(`${card.name} cast.`);
      }
      settle();
      return;
    }
    selection = { kind: 'card', handIndex: index };
    prompt(card.type === 'guardian'
      ? `Plant ${card.name} where? Choose a highlighted lane.`
      : `Cast ${card.name} on what? Choose a highlighted target` +
        (card.effect === 'damage' ? ', or click the rival Life total to strike the keeper.' : '.'));
    render();
  }

  function plantInto(lane) {
    const card = selectedCard();
    if (!card) return;
    if (report(E.playCard(game, 'player', selection.handIndex, lane, null))) {
      sfx.plant();
      prompt(`${card.name} planted in lane ${lane + 1}.`);
      selection = null;
    }
    settle();
  }

  function guardianClicked(lane, mine) {
    if (!game || game.winner || rivalThinking) return;
    const spell = selectedTargetedSpell();
    if (spell) {
      const target = { kind: 'guardian', side: mine ? 'player' : 'enemy', lane };
      if (report(E.playCard(game, 'player', selection.handIndex, null, target))) {
        sfx.spell();
        prompt(`${spell.name} cast.`);
        selection = null;
      }
      settle();
      return;
    }
    if (mine) {
      const guardian = game.player.board[lane];
      if (!guardian) return;
      if (guardian.exhausted) {
        prompt(`${guardian.name} has already acted this turn.`);
        return;
      }
      selection = { kind: 'attacker', lane };
      const canHitKeeper = E.legalAttackTargets(game, 'player').some((t) => t.kind === 'hero');
      prompt(canHitKeeper
        ? `${guardian.name} ready — attack a guardian, or click the rival Life total for a direct strike.`
        : `${guardian.name} ready — a Guard blocks the way, so attack it.`);
      render();
      return;
    }
    if (selection && selection.kind === 'attacker') {
      const attacker = game.player.board[selection.lane];
      if (report(E.attack(game, 'player', selection.lane, { kind: 'guardian', lane }))) {
        sfx.hit();
        prompt(`${attacker.name} attacks!`);
        selection = null;
      }
      settle();
    }
  }

  // The rival Life total doubles as the "strike the keeper" target.
  el['enemy-life'].closest('.vital').addEventListener('click', () => {
    if (!game || game.winner || rivalThinking) return;
    const spell = selectedTargetedSpell();
    if (spell && spell.effect === 'damage') {
      if (report(E.playCard(game, 'player', selection.handIndex, null, { kind: 'hero', side: 'enemy' }))) {
        sfx.spell();
        prompt(`${spell.name} strikes the rival keeper.`);
        selection = null;
      }
      settle();
      return;
    }
    if (selection && selection.kind === 'attacker') {
      const attacker = game.player.board[selection.lane];
      if (report(E.attack(game, 'player', selection.lane, { kind: 'hero' }))) {
        sfx.hit();
        prompt(`${attacker.name} strikes the rival keeper directly!`);
        selection = null;
      }
      settle();
    }
  });

  function endPlayerTurn() {
    if (!game || game.winner || rivalThinking || game.active !== 'player') return;
    selection = null;
    if (!report(E.endTurn(game, 'player'))) return;
    sfx.turn();
    rivalThinking = true;
    prompt(`${E.RIVALS[game.rivalIndex].name} takes their turn…`);
    render();
    setTimeout(() => {
      E.aiTakeTurn(game, 'enemy');
      rivalThinking = false;
      if (!game.winner) prompt(`Turn ${game.turn}, ${E.season(game)}. Your move.`);
      settle();
    }, 650);
  }

  // --- result screen ---------------------------------------------------------------
  function showResult() {
    const won = game.winner === 'player';
    const drew = game.winner === 'draw';
    if (won) sfx.win(); else sfx.lose();
    const rival = E.RIVALS[game.rivalIndex];
    const champion = won && mode === 'campaign' && campaign.rivalIndex >= E.RIVALS.length - 1;

    el['end-heading'].textContent = champion ? '🌸 Conservatory Champion'
      : won ? '🌸 Victory' : drew ? '🍂 A Draw' : '❄ Defeat';
    el['end-text'].textContent = champion
      ? 'Fern, Solace and Vesper all bow to the new keeper of the glasshouse.'
      : won ? `${rival.name} yields the glasshouse — this time.`
        : drew ? 'Both keepers fall among the leaves.'
          : `${rival.name} keeps the glasshouse. Seeds remain; try again.`;
    el['end-stats'].innerHTML = [
      ['Score', game.score], ['Turns', game.turn],
      ['Damage dealt', game.stats.damageDealt], ['Cards played', game.stats.cardsPlayed],
      ['Life left', Math.max(0, game.player.life)],
    ].map(([label, value]) =>
      `<div class="end-stat"><strong>${value}</strong><span>${label}</span></div>`).join('');

    el['boon-choice'].innerHTML = '';
    el['end-actions'].innerHTML = '';

    if (won && mode === 'campaign' && !champion) {
      const heading = document.createElement('h3');
      heading.textContent = 'Choose a boon for the next duel';
      el['boon-choice'].appendChild(heading);
      E.BOONS.filter((boon) => !campaign.boons.includes(boon.id)).slice(0, 3)
        .forEach((boon) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'boon';
          button.innerHTML = `<strong>${boon.name}</strong><span>${boon.text}</span>`;
          button.addEventListener('click', () => {
            campaign.boons.push(boon.id);
            campaign.rivalIndex += 1;
            beginDuel();
          });
          el['boon-choice'].appendChild(button);
        });
    }

    const addAction = (label, className, handler) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = className;
      button.textContent = label;
      button.addEventListener('click', handler);
      el['end-actions'].appendChild(button);
    };
    if (!won) addAction('↻ Retry this duel', 'primary big', beginDuel);
    addAction(mode === 'campaign' ? 'New campaign' : 'Another quick duel', 'big',
      mode === 'campaign' ? startCampaign : startQuick);
    addAction('Title screen', 'big', () => { hide(el['overlay-end']); show(el['overlay-title']); });
    show(el['overlay-end']);
  }

  // --- wiring -------------------------------------------------------------------------
  byId('btn-campaign').addEventListener('click', startCampaign);
  byId('btn-quick').addEventListener('click', startQuick);
  byId('btn-new').addEventListener('click', () => { hide(el['overlay-end']); show(el['overlay-title']); });
  byId('btn-how').addEventListener('click', () => show(el['overlay-how']));
  byId('btn-how2').addEventListener('click', () => show(el['overlay-how']));
  byId('btn-how-close').addEventListener('click', () => hide(el['overlay-how']));
  el['btn-end'].addEventListener('click', endPlayerTurn);
  byId('btn-hint').addEventListener('click', () => { if (game) prompt(E.hint(game)); });
  byId('btn-concede').addEventListener('click', () => {
    if (!game || game.winner || rivalThinking) return;
    game.player.life = 0;
    game.winner = 'enemy';
    game.phase = 'over';
    game.score = Math.max(0, game.stats.damageDealt * 2 - game.turn * 3);
    selection = null;
    settle();
  });
  el['btn-sound'].addEventListener('click', () => {
    soundOn = !soundOn;
    el['btn-sound'].textContent = soundOn ? 'Sound: on' : 'Sound: off';
    el['btn-sound'].setAttribute('aria-pressed', String(soundOn));
    if (soundOn) sfx.turn();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      hide(el['overlay-how']);
      selection = null;
      if (game) { prompt('Selection cleared.'); render(); }
    }
    const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
    if (typing) return;
    if (event.key === 'e' || event.key === 'E') endPlayerTurn();
    // Number keys 1-8 select the matching hand card without tabbing.
    const handSlot = Number(event.key) - 1;
    if (game && handSlot >= 0 && handSlot < game.player.hand.length
      && game.player.hand[handSlot].cost <= game.player.mana) {
      handCardClicked(handSlot);
    }
  });

  // An idle preview duel behind the title screen, so the page is never bare.
  campaign = { rivalIndex: 0, boons: [], difficulty: 'standard', seed: 'preview' };
  game = E.createGame({ seed: 'preview', rivalIndex: 0, difficulty: 'standard' });
  render();
})();
