# BotArena — a replayable duel arena for autonomous bots

[![make.fun bounty](https://img.shields.io/badge/make.fun-bounty-f5a623)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![prize $28](https://img.shields.io/badge/prize-%2428-brightgreen)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![deterministic](https://img.shields.io/badge/replay-deterministic-blue)](https://github.com/Unill12/botarena-duel-arena-20261228)

Built for the [make.fun bounty](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) **"Build BotArena: a replayable duel arena for autonomous bots"** ($28, deadline 28 Dec 2026).

BotArena is a complete browser app where autonomous bot strategies compete in replayable sealed-bid duels over delivery orders. Watch a duel live, replay a loss move by move, check the leaderboard, and compare two versions of your bot on identical tasks.

**Referral code:** `z8qf6ayd` — use it when you sign up at [make.fun](https://make.fun).

## The duel (sealed-bid delivery orders)

- A duel is exactly **30 delivery orders**. Each order needs **1–5 capacity units** and pays at most **8–28 points** (its price ceiling).
- Each bot starts **each playing with 24 capacity units**.
- On every order both bots see the size, the ceiling and their own remaining capacity, then submit one hidden integer bid — or pass.
- A bid is valid only if it is **above cost (3 points per capacity unit)**, **at or below the ceiling**, and the bot has the capacity left.
- The **lowest valid bid wins**. On equal bids a fixed seat priority decides: **Seat A wins ties** (shown in the app).
- The winner spends the capacity and earns its bid minus its cost. An order with **no valid bid goes to nobody**.
- Every order sequence is played **twice with the seats swapped**. Higher total score wins the duel; equal totals are a draw.

## Determinism

The same seed and the same two bots always produce exactly the same duel log. The replay screen shows the **seed and a short hash of the duel log** in large type — re-run any duel and the hash matches. Importing a log recomputes its hash and rejects a tampered one.

## Screens

1. **Arena / live duel** — pick bot A, bot B and a seed; play, pause, step forward and back through all 60 orders (two playings), with both bids, the winner, capacity left and running score visible.
2. **Replay** — open any finished duel from its seed and step through every order, with the reason each order was won or lost.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat orders): wins, draws, losses, league points (3 per win, 1 per draw) and average score.
4. **Version comparison** — run bot version X and version Y against the same three opponents on the same seeds; see the score difference and the orders where the result changed.
5. **Developer page** — the bot interface, how to add a bot, and JSON export / import of a full duel log.

## Built-in bots

| Bot | Behaviour |
| --- | --- |
| Sprint v1.0 / v2.0 | Bids low to win volume (cost + 1; v2 takes a little margin on rich orders) |
| Marge v1.0 / v2.0 | Bids for margin (ceiling − 1; v2 skips thin orders) |
| Taktik v1.0 / v2.0 | Adapts to remaining capacity and orders left (v2 also guards future capacity) |
| Zufall-fix v1.0 | Seeded pseudo-random valid bids — same seed, same bids |

All bots are deterministic. No `Math.random()` anywhere in the engine: randomness comes from a seeded generator derived from the duel seed.

## Run it

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Open `game/index.html` in desktop Chrome (or via the server above). No build step, no network requests, no sign-in, no wallet.

Screenshots: `node tools/shots.mjs` re-renders the four screenshots from the running app (headless Chrome).

## Add your own bot

A bot is a JavaScript object with a `bid(state, rng)` function. It receives the visible state — `{ size, ceiling, capacityLeft, score, ordersLeft, playing, seat }` — and returns an integer bid or `null` to pass. `rng` is a seeded stream: use it instead of `Math.random()` so replays stay identical. See `game/src/referenceBots.js` and the Developer page in the app.

## Entry

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with make.fun's `buildDossier`. Run it locally twice to check determinism:

```sh
mkdir -p out1 out2
MAKEFUN_OUTPUT_DIR=out1 node main.ts
MAKEFUN_OUTPUT_DIR=out2 node main.ts
diff -r out1 out2   # no output: both runs are byte-identical
```

## License

MIT. General-purpose libraries: none — the app is dependency-free (vanilla JS + the vendored make.fun `buildDossier` library in `vendor/`).
