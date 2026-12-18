# Seasonwheel Conservatory

![make.fun bounty](https://make.fun/badge/best-card-game-20261218-0000.svg)
![rank](https://make.fun/badge/best-card-game-20261218-0000/airplane2008go-coder/seasonwheel-conservatory/rank.svg)
![reward](https://make.fun/badge/best-card-game-20261218-0000/airplane2008go-coder/seasonwheel-conservatory/reward.svg)

Entered in the [make.fun](https://make.fun) card-game bounty:
<https://make.fun/bounty/best-card-game-20261218-0000>

**One glasshouse, four seasons, three rival keepers.** Seasonwheel
Conservatory is an original card duel that runs completely offline in a
desktop browser from its own static files — no account, no network calls,
no dependencies, no build step.

## How a duel works

- **37 original cards**: 25 guardians and 12 spells spread across Spring,
  Summer, Autumn and Winter, every one with a readable cost and rules text.
- You and the rival each defend **three planting lanes**. Guardians stay on
  the board with Attack / Health and strike back when attacked.
- **Sunlight** is mana. Your maximum grows by one each of your turns (cap 7)
  and refills, so early turns are about seedlings and late turns about giants.
- **The Season Wheel** advances after every full round —
  Spring → Summer → Autumn → Winter. A guardian matching the current season
  **Blooms** for +1 Attack, so *when* you plant and strike matters as much
  as *what*.
- **Resonance**: the second card of the same season you play in one turn
  refunds 1 Sunlight, rewarding planned pairs.
- Keywords: **Swift** attacks immediately, **Guard** must be attacked first,
  **Thorns** bites back, **Venom** adds 2 against guardians, **Sprout**
  draws, **Mend** heals your keeper, **Stun** skips an attack. Spells cover
  direct damage, board wipes, growth, healing, extra Sunlight and turning
  the Wheel yourself.
- Decks are 30 cards, seeded and reproducible; opening hands are 5 cards and
  an empty deck means escalating fatigue.

## Campaign and modes

Beat the three keepers in order, choosing **one boon** (Deep Roots, Early
Sun, Seed Vault, Wide Glass, Rich Soil) after each victory:

1. **Fern, the Apprentice** — begins with an Acorn Squire already planted.
2. **Solace of the Long Noon** — gains extra Sunlight on her first two turns.
3. **Vesper, the Frost Curator** — the Wheel starts on Winter, her deck leans
   Winter, and she has 22 Life.

There is also a **quick duel** against a random keeper, three difficulties
(Story / Standard / Expert — the rival AI trades, snipes and takes lethal
differently), an optional **seed** for repeatable duels, a **Hint** button,
concede, WebAudio sound effects with a mute toggle, a full duel log, a
score, and victory / defeat / champion screens with match statistics.
Everything is a real button, so the whole game plays with Tab + Enter
(E ends your turn).

## Play it

Open `game/index.html` in a browser, or serve the folder with any static
server. Node users can also run the test-suite and balance simulation from
the repository root if `package.json` scripts are present.

## Layout

```
game/index.html    title screen, board, hand, log, overlays
game/style.css     all styling; no external fonts or images
game/src/engine.js pure rules engine — identical in browser and Node
game/src/app.js    DOM rendering and input on top of the engine
screenshots/       real renders of the game (title, battle, defeat)
main.ts            hands the entry in (copies game/ + screenshots/, writes dossier)
vendor/            make.fun kit library, unchanged
```

The engine is deliberately DOM-free and deterministic per seed: the same
code that drives the browser game also runs headless AI-vs-AI simulations
for balance checking (roughly even first-seat win rates across the three
rivals on Standard, games averaging about thirteen turns).

## Licence

MIT — see `LICENSE`.
