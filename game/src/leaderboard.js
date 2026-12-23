// Round-robin leaderboard: every pair of built-in bots plays a duel in both seat
// orders, on fixed seeds. League points: 3 per win, 1 per draw. Average score is
// the mean duel total across the duels a bot played.
import { playDuel } from './duelEngine.js';
import { BOTS } from './referenceBots.js';

export const LEAGUE_SEEDS = [424201, 424202, 424203, 424204, 424205, 424206];

/** Run the whole league. Returns rows sorted by league points, then avg score. */
export function runLeaderboard(bots = BOTS, seeds = LEAGUE_SEEDS) {
  const table = new Map(bots.map((b) => [b.id, {
    id: b.id, name: b.name, version: b.version, played: 0, wins: 0, draws: 0, losses: 0,
    points: 0, scored: 0, conceded: 0,
  }]));
  const duels = [];
  let seedIndex = 0;
  for (let i = 0; i < bots.length; i += 1) {
    for (let j = i + 1; j < bots.length; j += 1) {
      for (const swap of [false, true]) {
        const a = swap ? bots[j] : bots[i];
        const b = swap ? bots[i] : bots[j];
        const seed = seeds[seedIndex % seeds.length];
        seedIndex += 1;
        const duel = playDuel(a, b, seed);
        duels.push({ seed, botA: a.id, botB: b.id, totalA: duel.totalA, totalB: duel.totalB, winner: duel.winner, hash: duel.hash });
        const rowA = table.get(a.id);
        const rowB = table.get(b.id);
        rowA.played += 1; rowB.played += 1;
        rowA.scored += duel.totalA; rowA.conceded += duel.totalB;
        rowB.scored += duel.totalB; rowB.conceded += duel.totalA;
        if (duel.winner === null) { rowA.draws += 1; rowB.draws += 1; rowA.points += 1; rowB.points += 1; }
        else if (duel.winner === a.id) { rowA.wins += 1; rowB.losses += 1; rowA.points += 3; }
        else { rowB.wins += 1; rowA.losses += 1; rowB.points += 3; }
      }
    }
  }
  const rows = [...table.values()].map((r) => ({ ...r, avg: r.played ? r.scored / r.played : 0 }));
  rows.sort((x, y) => y.points - x.points || y.avg - x.avg || y.scored - x.scored);
  return { rows, duels, seeds: [...seeds] };
}
