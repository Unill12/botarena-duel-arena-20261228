// The sealed-bid duel engine. One file, no I/O, fully deterministic: the same seed and
// the same two bots always produce exactly the same duel log.
//
// Rules (the brief, word for word in spirit):
//  - A duel is exactly 30 delivery orders. Each order needs 1-5 capacity units and pays at
//    most 8-28 points (its price ceiling).
//  - Each bot starts EACH playing with 24 capacity units.
//  - On every order both bots see the order size, the price ceiling and their own remaining
//    capacity, then submit one hidden integer bid, or pass.
//  - A bid is valid only if it is above the bot's cost (3 points per capacity unit) and not
//    above the price ceiling, and the bot has enough capacity left.
//  - The lowest valid bid wins the order. On equal bids a FIXED seat priority decides:
//    Seat A (the bot listed first in that playing) wins the tie. Shown in the UI.
//  - The winner spends the capacity and earns its own bid minus its cost.
//  - An order on which NO valid bid is made goes to NOBODY.
//  - Every order sequence is played TWICE with the seats swapped. The higher total score
//    wins the duel; equal totals are a draw.
import { createRandom, fnv1aHex } from './random.js';

export const ORDER_COUNT = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const TIE_PRIORITY = 'Seat A wins ties (fixed)';
export const DEFAULT_SEED = 20261228;

/** The 30-order sequence for a seed: size 1-5, ceiling 8-28. */
export function generateOrders(seed) {
  const rng = createRandom(seed);
  const orders = [];
  for (let i = 0; i < ORDER_COUNT; i += 1) {
    orders.push({
      index: i + 1,
      size: 1 + Math.floor(rng() * 5),
      ceiling: 8 + Math.floor(rng() * 21),
    });
  }
  return orders;
}

export function orderCost(order) {
  return COST_PER_UNIT * order.size;
}

/** Why a bid is invalid, or null when it is valid. */
export function bidInvalidReason(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return 'pass';
  if (!Number.isInteger(bid)) return 'not an integer';
  if (bid <= orderCost(order)) return `bid ${bid} ≤ cost ${orderCost(order)}`;
  if (bid > order.ceiling) return `bid ${bid} > ceiling ${order.ceiling}`;
  if (order.size > capacityLeft) return `needs ${order.size} capacity, has ${capacityLeft}`;
  return null;
}

/**
 * Play one order. `seatA`/`seatB` are { bot, capacity, score }. Returns the log entry.
 * `botRng` is a seeded RNG handed to bots that need randomness (Zufall-fix): it is
 * derived from the duel seed, so the duel stays deterministic.
 */
export function playOrder(order, seatA, seatB, botRng, playing) {
  const stateA = { size: order.size, ceiling: order.ceiling, capacityLeft: seatA.capacity, score: seatA.score, ordersLeft: ORDER_COUNT - order.index + 1, playing, seat: 'A' };
  const stateB = { size: order.size, ceiling: order.ceiling, capacityLeft: seatB.capacity, score: seatB.score, ordersLeft: ORDER_COUNT - order.index + 1, playing, seat: 'B' };
  let bidA = null;
  let bidB = null;
  try { bidA = seatA.bot.bid(stateA, botRng); } catch { bidA = null; }
  try { bidB = seatB.bot.bid(stateB, botRng); } catch { bidB = null; }
  const reasonA = bidInvalidReason(bidA, order, seatA.capacity);
  const reasonB = bidInvalidReason(bidB, order, seatB.capacity);
  const validA = reasonA === null;
  const validB = reasonB === null;
  let winner = null; // 'A' | 'B' | null (nobody)
  let why = '';
  if (validA && validB) {
    if (bidA < bidB) { winner = 'A'; why = `lowest valid bid ${bidA} beats ${bidB}`; }
    else if (bidB < bidA) { winner = 'B'; why = `lowest valid bid ${bidB} beats ${bidA}`; }
    else { winner = 'A'; why = `tie at ${bidA} — ${TIE_PRIORITY}`; }
  } else if (validA) { winner = 'A'; why = `only valid bid (${bidA}); B invalid: ${reasonB}`; }
  else if (validB) { winner = 'B'; why = `only valid bid (${bidB}); A invalid: ${reasonA}`; }
  else { winner = null; why = `no valid bid — A: ${reasonA ?? '—'}, B: ${reasonB ?? '—'} → nobody`; }
  const cost = orderCost(order);
  let earned = 0;
  if (winner === 'A') { seatA.capacity -= order.size; earned = bidA - cost; seatA.score += earned; }
  if (winner === 'B') { seatB.capacity -= order.size; earned = bidB - cost; seatB.score += earned; }
  return {
    order: order.index, size: order.size, ceiling: order.ceiling, cost,
    bidA, bidB, validA, validB, reasonA, reasonB,
    winner, why, earned,
    capAAfter: seatA.capacity, capBAfter: seatB.capacity,
    scoreAAfter: seatA.score, scoreBAfter: seatB.score,
  };
}

/** Play one full 30-order playing. `botA` sits in Seat A, `botB` in Seat B. */
export function playPlaying(botA, botB, seed, playing) {
  const orders = generateOrders(seed);
  const seatA = { bot: botA, capacity: START_CAPACITY, score: 0 };
  const seatB = { bot: botB, capacity: START_CAPACITY, score: 0 };
  const botRng = createRandom((seed ^ (playing * 2654435761)) >>> 0);
  const entries = orders.map((order) => playOrder(order, seatA, seatB, botRng, playing));
  return {
    playing, seatA: botA.id, seatB: botB.id,
    scoreA: seatA.score, scoreB: seatB.score,
    capA: seatA.capacity, capB: seatB.capacity,
    entries,
  };
}

/**
 * Play a whole duel: the same order sequence twice, seats swapped. Totals decide the
 * winner; equal totals are a draw. Returns the full duel log (JSON-serialisable).
 */
export function playDuel(botA, botB, seed) {
  const p1 = playPlaying(botA, botB, seed, 1);
  const p2 = playPlaying(botB, botA, seed, 2); // seats swapped
  const totalA = p1.scoreA + p2.scoreB; // botA: seat A in playing 1, seat B in playing 2
  const totalB = p1.scoreB + p2.scoreA;
  const log = {
    game: 'BotArena duel', version: 1, seed,
    botA: botA.id, botB: botB.id,
    rules: { orders: ORDER_COUNT, capacity: START_CAPACITY, costPerUnit: COST_PER_UNIT, tie: TIE_PRIORITY },
    playings: [p1, p2],
    totalA, totalB,
    winner: totalA > totalB ? botA.id : totalB > totalA ? botB.id : null, // null = draw
  };
  log.hash = duelLogHash(log);
  return log;
}

/** Short hash of the canonical duel log (everything except the hash itself). */
export function duelLogHash(log) {
  const { hash, ...rest } = log;
  return fnv1aHex(JSON.stringify(rest));
}

/** Human reason an order was won or lost, for the replay screen. */
export function explainEntry(entry, nameA, nameB) {
  const who = entry.winner === 'A' ? nameA : entry.winner === 'B' ? nameB : 'Nobody';
  return `${who} takes order #${entry.order}: ${entry.why}.`;
}
