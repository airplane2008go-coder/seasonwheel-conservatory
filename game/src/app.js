'use strict';
/* Seasonwheel Conservatory — browser UI. Engine lives in engine.js (shared with Node tests). */
(function () {
  const E = window.Seasonwheel;
  const $ = id => document.getElementById(id);
  const ART = { Spring: '🌱', Summer: '🌻', Autumn: '🍁', Winter: '🌨' };
  const SPELL_ART = { damage: '✦', draw: '🃏', buff: '🌿', stun: '🧊', healAll: '🌧', healHeroDraw: '🍎', mana: '☀', damageAllEnemy: '🔥', stunAll: '💤', season: '🎡' };

  let state = null;
  let campaign = null; // {rivalIndex, boons, difficulty, seedBase}
  let selected = null; // {type:'hand', index} | {type:'attacker', lane}
  let busy = false;
  let soundOn = true;
  let audioCtx = null;

  function beep(freq, dur) {
    if (!soundOn) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = freq; o.type = 'sine';
      g.gain.setValueAtTime(0.08, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (dur || 0.15));
      o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + (dur || 0.15));
    } catch (e) { /* audio is optional */ }
  }

  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  function startDuel(rivalIndex, boons, difficulty, seed) {
    state = E.createGame({ seed, rivalIndex, difficulty, boons });
    selected = null; busy = false;
    $('overlay-title').classList.add('hidden');
    $('overlay-end').classList.add('hidden');
    render();
    setPrompt(campaign
      ? `Campaign duel ${rivalIndex + 1} of 3 — ${E.RIVALS[rivalIndex].name}. Plant a guardian to begin.`
      : 'Plant a guardian to begin. In-season cards Bloom!');
  }

  function setPrompt(msg) { $('prompt').textContent = msg; }

  function cardHTML(card, opts) {
    opts = opts || {};
    const bloom = card.season === E.season(state);
    const atk = opts.onBoard ? E.effectiveAtk(state, card) : card.atk;
    const badges = [];
    if (opts.onBoard && bloom) badges.push('✿ Bloom +1');
    if (card.stunned) badges.push('Stunned');
    if (opts.onBoard && card.exhausted && !state.winner) badges.push('Exhausted');
    if (opts.onBoard && !card.exhausted && opts.mine && !state.winner) badges.push('Ready — click to attack');
    return `<span class="cost" title="Sunlight cost">${card.cost}</span>
      <span class="season-tag season ${card.season}">${E.SEASON_ICON[card.season]} ${card.season}</span>
      <span class="name">${esc(card.name)}</span>
      <span class="kind">${card.type === 'guardian' ? 'Guardian' : 'Spell'}${card.keyword ? ' · ' + esc(card.keyword) : ''}</span>
      <span class="art" aria-hidden="true">${card.type === 'spell' ? (SPELL_ART[card.effect] || '✦') : ART[card.season]}</span>
      <span class="text">${esc(card.text || (card.type === 'guardian' ? 'A steady guardian of the ' + card.season + ' wing.' : ''))}</span>
      ${card.type === 'guardian' ? `<span class="ah"><span class="atk">⚔ ${atk}</span><span class="hp">♥ ${opts.onBoard ? card.curHp : card.hp}</span></span>` : ''}
      ${badges.length ? `<span class="badges">${badges.join(' · ')}</span>` : ''}`;
  }

  function render() {
    if (!state) return;
    const rival = E.RIVALS[state.rivalIndex];
    $('rival-name').textContent = rival.name;
    $('rival-title').textContent = rival.title + ' — ' + rival.ability;
    $('rival-quote').textContent = '“' + rival.quote + '”';
    $('enemy-life').textContent = Math.max(0, state.enemy.life) + ' / ' + state.enemy.maxLife;
    $('player-life').textContent = Math.max(0, state.player.life) + ' / ' + state.player.maxLife;
    $('enemy-life-bar').style.width = Math.max(0, state.enemy.life / state.enemy.maxLife * 100) + '%';
    $('player-life-bar').style.width = Math.max(0, state.player.life / state.player.maxLife * 100) + '%';
    $('enemy-mana').textContent = state.enemy.mana + ' / ' + state.enemy.maxMana;
    $('player-mana').textContent = state.player.mana + ' / ' + state.player.maxMana;
    $('mana-pips').textContent = '☀'.repeat(Math.min(state.player.mana, 10));
    $('enemy-deck').textContent = state.enemy.deck.length;
    $('player-deck').textContent = state.player.deck.length;
    $('enemy-hand').textContent = state.enemy.hand.length;
    $('score').textContent = state.winner ? state.score
      : Math.max(0, state.player.life * 10 + state.stats.damageDealt * 2 - state.turn * 3);
    $('turn-label').textContent = 'Turn ' + state.turn + ' · ' + E.season(state) + ' ' + E.SEASON_ICON[E.season(state)];
    $('phase-label').textContent = state.winner ? 'Duel over'
      : state.active === 'player' ? 'Your turn' : rival.name + ' is thinking…';
    $('seed-label').textContent = 'seed: ' + state.seed + ' · ' + state.difficulty;
    $('btn-end').disabled = busy || !!state.winner || state.active !== 'player';
    $('enemy-hand-cards').innerHTML = state.enemy.hand.map(() => '<div class="card-back"></div>').join('');

    $('wheel').innerHTML = E.SEASONS.map(s =>
      `<span class="season ${s}${s === E.season(state) ? ' current' : ''}">${E.SEASON_ICON[s]} ${s}</span>`).join('<span aria-hidden="true">→</span>');

    renderLanes('enemy');
    renderLanes('player');
    renderHand();

    $('log').innerHTML = state.log.slice(-40).map(m => `<li>${esc(m)}</li>`).join('');
    $('log').scrollTop = $('log').scrollHeight;
  }

  function laneTargetClass(who, lane) {
    if (!selected || state.winner || busy) return '';
    if (selected.type === 'hand') {
      const card = state.player.hand[selected.index];
      if (!card) return '';
      if (card.type === 'guardian') return who === 'player' && !state.player.board[lane] ? 'targetable' : '';
      if (card.effect === 'buff') return who === 'player' && state.player.board[lane] ? 'targetable' : '';
      if (card.effect === 'stun') return state[who].board[lane] ? 'attackable' : '';
      if (card.effect === 'damage') return state[who].board[lane] ? 'attackable' : '';
      return '';
    }
    if (selected.type === 'attacker' && who === 'enemy') {
      const legal = E.legalAttackTargets(state, 'player', selected.lane);
      return legal.some(t => t.kind === 'guardian' && t.lane === lane) ? 'attackable' : '';
    }
    return '';
  }

  function renderLanes(who) {
    const el = $(who + '-lanes');
    el.innerHTML = '';
    state[who].board.forEach((g, lane) => {
      const div = document.createElement('div');
      div.className = 'lane ' + laneTargetClass(who, lane);
      div.dataset.label = (who === 'enemy' ? 'Rival' : 'Your') + ' lane ' + (lane + 1);
      if (g) {
        const c = document.createElement('button');
        c.type = 'button';
        c.className = 'card guardian-card ' + g.season
          + (who === 'player' && !g.exhausted && state.active === 'player' && !state.winner ? ' ready' : '')
          + (g.exhausted ? ' exhausted' : '')
          + (g.season === E.season(state) ? ' bloom' : '');
        c.innerHTML = cardHTML(g, { onBoard: true, mine: who === 'player' });
        c.setAttribute('aria-label', `${g.name}, attack ${E.effectiveAtk(state, g)}, health ${g.curHp}`);
        c.addEventListener('click', ev => { ev.stopPropagation(); onGuardianClick(who, lane); });
        div.appendChild(c);
      } else {
        div.innerHTML = '<span style="color:#b3ab8d;font-style:italic">empty lane</span>';
      }
      div.addEventListener('click', () => onLaneClick(who, lane));
      el.appendChild(div);
    });
  }

  function renderHand() {
    const el = $('hand-cards');
    el.innerHTML = '';
    $('hand-count').textContent = `(${state.player.hand.length} cards · ${state.player.mana} Sunlight)`;
    state.player.hand.forEach((card, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'card ' + card.season
        + (selected && selected.type === 'hand' && selected.index === i ? ' selected' : '')
        + (card.cost > state.player.mana ? ' unaffordable' : '')
        + (card.season === E.season(state) ? ' bloom' : '');
      b.innerHTML = cardHTML(card, {});
      b.setAttribute('aria-label', `${card.name}, cost ${card.cost}, ${card.text}`);
      b.addEventListener('click', () => onHandClick(i));
      el.appendChild(b);
    });
    if (!state.player.hand.length) el.innerHTML = '<p style="font-style:italic">Your hand is empty — end your turn to draw.</p>';
  }

  function afterAction(msg) {
    selected = null;
    render();
    if (state.winner) { showEnd(); return; }
    if (msg) setPrompt(msg);
  }

  function onHandClick(i) {
    if (busy || state.winner || state.active !== 'player') return;
    const card = state.player.hand[i];
    if (card.cost > state.player.mana) { setPrompt(`${card.name} needs ${card.cost} Sunlight — you have ${state.player.mana}.`); beep(160); return; }
    if (card.type === 'spell' && !E.spellNeedsTarget(card)) {
      const r = E.playCard(state, 'player', i, null, null);
      beep(r.ok ? 660 : 160);
      afterAction(r.ok ? `Cast ${card.name}.` : r.error);
      return;
    }
    selected = { type: 'hand', index: i };
    beep(520);
    render();
    setPrompt(card.type === 'guardian'
      ? `Plant ${card.name} in a glowing lane.`
      : card.effect === 'buff' ? `Choose one of your guardians to grow.`
      : `Choose a target for ${card.name} — or click the rival's Life total via “Attack rival” below.`);
    if (card.effect === 'damage') showHeroTarget(card);
  }

  function showHeroTarget(card) {
    // Offer direct-to-hero spell targeting without cluttering the board.
    const p = $('prompt');
    const btn = document.createElement('button');
    btn.type = 'button'; btn.textContent = `🎯 Hit rival hero with ${card.name}`;
    btn.style.marginLeft = '10px';
    btn.addEventListener('click', () => {
      const idx = state.player.hand.indexOf(card);
      if (idx === -1) return;
      const r = E.playCard(state, 'player', idx, null, { kind: 'hero', side: 'enemy' });
      beep(r.ok ? 740 : 160);
      afterAction(r.ok ? `${card.name} hits the rival directly!` : r.error);
    });
    p.appendChild(btn);
  }

  function onLaneClick(who, lane) {
    if (busy || state.winner || state.active !== 'player' || !selected) return;
    if (selected.type === 'hand') {
      const card = state.player.hand[selected.index];
      if (!card) return;
      let r;
      if (card.type === 'guardian') {
        if (who !== 'player') return;
        r = E.playCard(state, 'player', selected.index, lane, null);
      } else {
        r = E.playCard(state, 'player', selected.index, null, { kind: 'guardian', side: who, lane });
      }
      beep(r.ok ? 600 : 160);
      afterAction(r.ok ? `${card.name} ${card.type === 'guardian' ? 'planted' : 'cast'}!` : r.error);
    } else if (selected.type === 'attacker' && who === 'enemy') {
      const r = E.attack(state, 'player', selected.lane, { kind: 'guardian', lane });
      beep(r.ok ? 300 : 160);
      afterAction(r.ok ? 'A solid strike. Guardians strike back — watch your Health.' : r.error);
    }
  }

  function onGuardianClick(who, lane) {
    if (busy || state.winner || state.active !== 'player') return;
    if (selected && selected.type === 'hand') { onLaneClick(who, lane); return; }
    if (selected && selected.type === 'attacker' && who === 'enemy') { onLaneClick(who, lane); return; }
    if (who === 'player') {
      const g = state.player.board[lane];
      if (!g) return;
      if (g.exhausted) { setPrompt(`${g.name} is exhausted — it can attack next turn.`); return; }
      selected = { type: 'attacker', lane };
      beep(520); render();
      const legal = E.legalAttackTargets(state, 'player', lane);
      const canHero = legal.some(t => t.kind === 'hero');
      setPrompt(canHero
        ? `${g.name} ready. Click an enemy guardian — or strike the rival directly:`
        : `A Guard blocks the way. Click the glowing Guard to attack it.`);
      if (canHero) {
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'primary';
        btn.textContent = `⚔ Attack rival hero for ${E.effectiveAtk(state, g)}`;
        btn.style.marginLeft = '10px';
        btn.addEventListener('click', () => {
          const r = E.attack(state, 'player', lane, { kind: 'hero' });
          beep(r.ok ? 280 : 160);
          afterAction(r.ok ? 'Direct hit!' : r.error);
        });
        $('prompt').appendChild(btn);
      }
    }
  }

  function endPlayerTurn() {
    if (busy || state.winner || state.active !== 'player') return;
    selected = null;
    E.endTurn(state, 'player');
    busy = true; render();
    setPrompt(E.RIVALS[state.rivalIndex].name + ' is taking their turn…');
    setTimeout(() => {
      E.aiTakeTurn(state, 'enemy');
      busy = false;
      beep(state.winner === 'player' ? 880 : state.winner ? 200 : 440, 0.25);
      render();
      if (state.winner) showEnd();
      else setPrompt(`Turn ${state.turn} — ${E.season(state)} ${E.SEASON_ICON[E.season(state)]}. ${E.season(state)} guardians Bloom. Your move.`);
    }, 650);
  }

  function showEnd() {
    const won = state.winner === 'player';
    const rival = E.RIVALS[state.rivalIndex];
    $('end-h').textContent = won ? '🌸 Victory!' : state.winner === 'draw' ? '🍂 A Draw' : '❄ Defeat';
    $('end-text').textContent = won
      ? `You out-bloomed ${rival.name} in ${state.turn} turns.`
      : state.winner === 'draw' ? 'Both keepers fall among the leaves.'
      : `${rival.name} keeps the glasshouse… this time. Seeds remain — try again.`;
    $('end-stats').innerHTML =
      `<div><strong>${state.score}</strong>Score</div>
       <div><strong>${state.turn}</strong>Turns</div>
       <div><strong>${state.stats.damageDealt}</strong>Damage dealt</div>
       <div><strong>${state.stats.cardsPlayed}</strong>Cards played</div>
       <div><strong>${Math.max(0, state.player.life)}</strong>Life left</div>`;
    const boonBox = $('boon-choice'); boonBox.innerHTML = '';
    const actions = $('end-actions'); actions.innerHTML = '';

    function addBtn(label, cls, fn) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = cls; b.textContent = label;
      b.addEventListener('click', fn); actions.appendChild(b); return b;
    }

    if (campaign && won && state.rivalIndex < E.RIVALS.length - 1) {
      const choices = E.BOONS.filter(b => !campaign.boons.includes(b.id)).slice(0, 3);
      boonBox.innerHTML = '<h3>Choose a boon for the next duel</h3>';
      const wrap = document.createElement('div'); wrap.className = 'boons';
      choices.forEach(boon => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'boon';
        b.innerHTML = `<strong>🌿 ${esc(boon.name)}</strong>${esc(boon.text)}`;
        b.addEventListener('click', () => {
          campaign.boons.push(boon.id);
          campaign.rivalIndex += 1;
          startDuel(campaign.rivalIndex, campaign.boons, campaign.difficulty,
                    campaign.seedBase + '-r' + campaign.rivalIndex);
        });
        wrap.appendChild(b);
      });
      boonBox.appendChild(wrap);
    } else if (campaign && won) {
      $('end-text').textContent += ' 🏆 Campaign complete — the whole conservatory blooms for you!';
      addBtn('▶ Play campaign again', 'primary big', () => startCampaign());
      addBtn('Quick duel', 'big', () => { campaign = null; startDuel(0, [], difficulty(), seedValue()); });
    } else {
      addBtn(won ? '▶ Play again' : '↻ Try again', 'primary big', () => {
        if (campaign) startDuel(campaign.rivalIndex, campaign.boons, campaign.difficulty,
                                 campaign.seedBase + '-retry' + Date.now() % 100000);
        else startDuel(state.rivalIndex, [], state.difficulty, state.seed + '-again' + Date.now() % 100000);
      });
      addBtn('Change rival / title', 'big', () => { campaign = null; $('overlay-end').classList.add('hidden'); $('overlay-title').classList.remove('hidden'); });
    }
    $('overlay-end').classList.remove('hidden');
  }

  function difficulty() { return $('sel-difficulty').value; }
  function seedValue() { return $('inp-seed').value.trim() || ('duel-' + Math.floor(Math.random() * 1e9)); }

  function startCampaign() {
    campaign = { rivalIndex: 0, boons: [], difficulty: difficulty(), seedBase: seedValue() };
    startDuel(0, [], campaign.difficulty, campaign.seedBase + '-r0');
  }

  $('btn-campaign').addEventListener('click', startCampaign);
  $('btn-quick').addEventListener('click', () => {
    campaign = null;
    startDuel(Math.floor(Math.random() * E.RIVALS.length), [], difficulty(), seedValue());
  });
  $('btn-how').addEventListener('click', () => $('overlay-how').classList.remove('hidden'));
  $('btn-how2').addEventListener('click', () => $('overlay-how').classList.remove('hidden'));
  $('btn-how-close').addEventListener('click', () => $('overlay-how').classList.add('hidden'));
  $('btn-new').addEventListener('click', () => { campaign = null; $('overlay-title').classList.remove('hidden'); });
  $('btn-end').addEventListener('click', endPlayerTurn);
  $('btn-hint').addEventListener('click', () => { if (state) setPrompt('💡 ' + E.hint(state)); });
  $('btn-concede').addEventListener('click', () => {
    if (!state || state.winner) return;
    state.winner = 'enemy'; state.phase = 'over';
    state.score = Math.max(0, state.stats.damageDealt * 2);
    render(); showEnd();
  });
  $('btn-sound').addEventListener('click', () => {
    soundOn = !soundOn;
    $('btn-sound').textContent = 'Sound: ' + (soundOn ? 'on' : 'off');
    $('btn-sound').setAttribute('aria-pressed', String(soundOn));
  });

  // A live board behind the title screen, so the game is visible at a glance.
  state = E.createGame({ seed: 'welcome', rivalIndex: 0, difficulty: 'standard' });
  render();
})();
