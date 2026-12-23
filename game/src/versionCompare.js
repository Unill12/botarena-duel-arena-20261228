// Version comparison: run bot version X and version Y against the SAME three
// opponents on the SAME seeds, show the difference, and list the orders where the
// result changed. Everything is deterministic: same seed, same opponents, same
// order sequence — the only thing that differs is the bot version.
import { playDuel } from './duelEngine.js';
import { BOTS } from './referenceBots.js';

export const COMPARE_SEEDS = [777001, 777002, 777003];

/**
 * Compare `oldBot` vs `newBot` against three opponents. Returns per-opponent rows
 * plus the flat list of orders whose winner changed between the two versions.
 */
export function compareVersions(oldBot, newBot, opponents = BOTS.filter((b) => b.name !== oldBot.name), seeds = COMPARE_SEEDS) {
  const perOpponent = [];
  const changedOrders = [];
  for (const opp of opponents) {
    let winsOld = 0; let winsNew = 0; let drawsOld = 0; let drawsNew = 0;
    let scoreOld = 0; let scoreNew = 0;
    for (const seed of seeds) {
      const dOld = playDuel(oldBot, opp, seed);
      const dNew = playDuel(newBot, opp, seed);
      scoreOld += dOld.totalA; scoreNew += dNew.totalA;
      if (dOld.winner === null) drawsOld += 1; else if (dOld.winner === oldBot.id) winsOld += 1;
      if (dNew.winner === null) drawsNew += 1; else if (dNew.winner === newBot.id) winsNew += 1;
      // Which orders changed hands between the two versions?
      for (let p = 0; p < 2; p += 1) {
        const eOld = dOld.playings[p].entries;
        const eNew = dNew.playings[p].entries;
        for (let k = 0; k < eOld.length; k += 1) {
          const wOld = eOld[k].winner === 'A' ? oldBot.name : eOld[k].winner === 'B' ? opp.name : 'nobody';
          const wNew = eNew[k].winner === 'A' ? newBot.name : eNew[k].winner === 'B' ? opp.name : 'nobody';
          if (wOld !== wNew) {
            changedOrders.push({
              seed, opponent: opp.name, playing: p + 1, order: eOld[k].order,
              size: eOld[k].size, ceiling: eOld[k].ceiling,
              before: wOld, after: wNew,
              bidBefore: eOld[k].winner === 'A' ? eOld[k].bidA : eOld[k].bidB,
              bidAfter: eNew[k].winner === 'A' ? eNew[k].bidA : eNew[k].bidB,
            });
          }
        }
      }
    }
    perOpponent.push({
      opponent: opp.name, seeds: seeds.length,
      winsOld, drawsOld, lossesOld: seeds.length - winsOld - drawsOld,
      winsNew, drawsNew, lossesNew: seeds.length - winsNew - drawsNew,
      scoreOld, scoreNew, diff: scoreNew - scoreOld,
    });
  }
  const totalDiff = perOpponent.reduce((s, r) => s + r.diff, 0);
  return { oldBot, newBot, perOpponent, changedOrders, totalDiff };
}
