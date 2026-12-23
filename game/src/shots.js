// Screenshot scenes behind ?shot=arena|replay|leaderboard|versions. Each one stages
// the real app at a fixed, deterministic state — the same seed always gives the same
// frame — so the screenshots are true renders of the running game, not mock-ups.
import { playDuel } from './duelEngine.js';
import { botById } from './referenceBots.js';

export const SHOT_SEED = 20261228;

/** Set `state` to the named scene (arena, replay, leaderboard or versions). */
export function stageShot(name, state) {
  if (name === 'replay') {
    state.view = 'replay';
    state.replayBotAId = 'sprint';
    state.replayBotBId = 'marge-v2';
    state.replaySeed = SHOT_SEED;
    state.replayDuel = playDuel(botById('sprint'), botById('marge-v2'), SHOT_SEED);
    state.replayStep = 10; // stepped to order 10 of playing 1
    return;
  }
  if (name === 'leaderboard') {
    state.view = 'leaderboard';
    return;
  }
  if (name === 'versions') {
    state.view = 'versions';
    state.versionPair = 0; // Marge v1 -> v2
    return;
  }
  // Default: the live duel, mid-flight.
  state.view = 'arena';
  state.botAId = 'sprint';
  state.botBId = 'marge-v2';
  state.seed = SHOT_SEED;
  state.duel = playDuel(botById('sprint'), botById('marge-v2'), SHOT_SEED);
  state.step = 6; // order 6 of playing 1, bids and scores on screen
  state.playing = false;
}
