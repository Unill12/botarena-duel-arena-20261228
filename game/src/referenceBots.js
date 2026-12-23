// The bot interface and the built-in reference bots. Every bot is deterministic:
// the same visible state (and, for Zufall-fix, the same seeded RNG) always gives the
// same bid. A bot is a plain object { id, name, version, tagline, bid } where
//   bid(state, rng) -> integer bid, or null to pass
// state = { size, ceiling, capacityLeft, score, ordersLeft, playing, seat }
// rng   = a seeded random stream (mulberry32) derived from the duel seed — use it
//         instead of Math.random() so replays stay identical.
import { orderCost } from './duelEngine.js';

function clampBid(bid, state) {
  const cost = orderCost(state);
  if (bid === null || bid === undefined) return null;
  if (bid <= cost) return null; // below cost is never valid; pass instead of bidding bad
  if (bid > state.ceiling) return state.ceiling > cost ? state.ceiling : null;
  if (state.size > state.capacityLeft) return null;
  // Capacity pacing, shared by every bot: never spend the last quarter of the
  // capacity left on a single order, so a bot stays in the duel instead of
  // burning all 24 units on the first orders and leaving the rest to nobody.
  // The reserve shrinks as capacity drains, so the last units do get spent.
  if (state.capacityLeft - state.size < Math.floor(state.capacityLeft / 4)) return null;
  return Math.floor(bid);
}

/** Sprint — bids low to win volume: always the cheapest valid bid (cost + 1). */
export const Sprint = {
  id: 'sprint', name: 'Sprint', version: '1.0', tagline: 'Bids low to win volume',
  bid(state) { return clampBid(orderCost(state) + 1, state); },
};

/** Marge v1 — bids for margin: always one point under the ceiling. */
export const MargeV1 = {
  id: 'marge-v1', name: 'Marge', version: '1.0', tagline: 'Bids for margin (ceiling − 1)',
  bid(state) { return clampBid(state.ceiling - 1, state); },
};

/** Marge v2 — margin with a floor: never bids below cost + 4, so it skips
 *  thin orders instead of winning them for almost nothing. */
export const MargeV2 = {
  id: 'marge-v2', name: 'Marge', version: '2.0', tagline: 'Margin, but skips thin orders',
  bid(state) {
    const cost = orderCost(state);
    if (state.ceiling - cost < 4) return null; // too thin: pass
    return clampBid(state.ceiling - 1, state);
  },
};

/** Taktik v1 — adapts to remaining capacity and orders left: cheap when capacity
 *  is scarce, greedy when there is capacity to spare. */
export const TaktikV1 = {
  id: 'taktik-v1', name: 'Taktik', version: '1.0', tagline: 'Adapts to capacity & orders left',
  bid(state) {
    const cost = orderCost(state);
    const scarce = state.capacityLeft < state.ordersLeft * 2;
    return clampBid(cost + (scarce ? 1 : 6), state);
  },
};

/** Taktik v2 — like v1, but also passes on an order when winning it would leave
 *  too little capacity for the orders still to come. */
export const TaktikV2 = {
  id: 'taktik-v2', name: 'Taktik', version: '2.0', tagline: 'Adapts + guards future capacity',
  bid(state) {
    const cost = orderCost(state);
    const after = state.capacityLeft - state.size;
    if (after < state.ordersLeft - 1 && state.ceiling - cost < 6) return null;
    const scarce = state.capacityLeft < state.ordersLeft * 2;
    return clampBid(cost + (scarce ? 1 : 6), state);
  },
};

/** Sprint v2 — volume, but it learned to take a little margin: on rich orders
 *  (ceiling far above cost) it bids cost + 2 instead of cost + 1, earning twice
 *  as much per win while still usually being the lowest bid. */
export const SprintV2 = {
  id: 'sprint-v2', name: 'Sprint', version: '2.0', tagline: 'Volume, takes margin on rich orders',
  bid(state) {
    const cost = orderCost(state);
    const rich = state.ceiling - cost >= 10;
    return clampBid(cost + (rich ? 2 : 1), state);
  },
};

/** Zufall-fix — seeded pseudo-random: a random valid bid between cost + 1 and the
 *  ceiling. Same seed -> same bids, every time. */
export const ZufallFix = {
  id: 'zufall-fix', name: 'Zufall-fix', version: '1.0', tagline: 'Seeded pseudo-random bids',
  bid(state, rng) {
    const cost = orderCost(state);
    const room = state.ceiling - cost;
    if (room < 1) return null;
    const r = rng ? rng() : 0.5;
    return clampBid(cost + 1 + Math.floor(r * room), state);
  },
};

export const BOTS = [Sprint, MargeV2, TaktikV2, ZufallFix];
export const ALL_BOTS = [Sprint, SprintV2, MargeV1, MargeV2, TaktikV1, TaktikV2, ZufallFix];

/** Version pairs for the comparison screen: [older, newer] of the same bot. */
export const VERSION_PAIRS = [
  [MargeV1, MargeV2],
  [Sprint, SprintV2],
  [TaktikV1, TaktikV2],
];

export function botById(id) {
  return ALL_BOTS.find((b) => b.id === id) ?? null;
}
