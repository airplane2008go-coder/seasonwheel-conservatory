# Seasonwheel Conservatory

**A card duel of four seasons.** Plant guardians in three lanes, turn the Season
Wheel, and out-bloom three rival keepers of a magical glasshouse.

An original, complete card game that plays **fully offline in a desktop browser
from its own files** — no account, no network, no downloads, no dependencies.

## Play

Either open `index.html` directly in a browser, or serve it with Node:

```bash
npm start          # zero-dependency static server
# open http://localhost:8080
```

## Test & balance-check

```bash
npm test           # 12 engine tests (node:test, no dependencies)
npm run simulate   # 900 AI-vs-AI duels, win-rate / game-length report
```

Requires Node.js 18+ for the server/tests; the game itself is plain HTML/CSS/JS.

## The game

- **37 original cards** — 25 guardians and 12 spells across Spring, Summer,
  Autumn and Winter, each with cost, Attack/Health and readable rules text.
- **The Season Wheel** turns after every full round
  (Spring → Summer → Autumn → Winter). Guardians of the current season
  **Bloom**: +1 Attack. Timing a plant or an attack around the Wheel is the
  core decision.
- **Resonance:** the second card you play of the same season in one turn
  refunds 1 Sunlight, rewarding planned pairs.
- **Sunlight** mana grows 1 per turn (max 7) and refills; 30-card seeded decks,
  5-card opening hands, fatigue when a deck runs out.
- **Keywords:** Swift (attacks immediately), Guard (must be attacked first),
  Thorns, Venom (+2 vs guardians), Stun, plus draw / heal / buff / board-wipe
  spells. Guardians persist on the board and strike back when attacked.
- **3-rival campaign:** Fern the Apprentice (starts with a planted Guard),
  Solace of the Long Noon (early extra Sunlight), and Vesper the Frost Curator
  (the Wheel starts on Winter, Winter-heavy deck, 22 Life). Choose 1 of 3
  **boons** after each win (Deep Roots, Early Sun, Seed Vault, …).
- **Quick duel** mode, three difficulties (Story / Standard / Expert — the AI
  trades, snipes and takes lethal differently), optional **seed** for
  repeatable duels, a **Hint** button, concede, sound toggle (WebAudio, no
  audio files), full duel log, score, and victory/defeat/campaign-complete
  screens with stats.
- **Accessible:** real buttons throughout (Tab + Enter), aria-live duel log,
  visible focus, responsive down to phone widths.

## Balance (measured, AI vs AI, Standard)

| Rival | First-seat win rate | Avg. turns |
|---|---|---|
| Fern, the Apprentice | 52.3% | 14.0 |
| Solace of the Long Noon | 51.3% | 12.6 |
| Vesper, the Frost Curator | 48.7% | 14.8 |

(n = 300 duels each, `npm run simulate`; campaign boons shift later duels
toward the player.)

## Layout

```
index.html        title / board / hand / log / overlays
style.css         all styling (no external fonts or images)
src/engine.js     pure game engine — runs in Node and the browser unchanged
src/app.js        browser UI on top of the engine
server.js         zero-dependency Node static server
test/engine.test.js   12 tests: rules, Bloom, Resonance, Guard, AI, simulation
test/simulate.js      balance report
```

The engine is deliberately DOM-free and deterministic per seed, so every rule
is unit-tested in Node and the same code drives the browser game.

## Licence

MIT — see `LICENSE`.
