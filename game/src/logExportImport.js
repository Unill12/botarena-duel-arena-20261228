// JSON export and import of a full duel log. Export writes the canonical log
// (seed, bots, rules, both playings, totals, hash). Import parses it back, checks
// the shape, and RECOMPUTES the hash from the log body: a log whose hash does not
// match its contents is rejected, so a tampered or truncated import cannot pass
// as a real replay.
import { duelLogHash } from './duelEngine.js';

/** Serialise a duel log for export (pretty JSON, stable key order). */
export function exportDuelLog(log) {
  return JSON.stringify(log, null, 2);
}

/** Parse and verify an imported duel log. Returns { ok, log } or { ok: false, error }. */
export function importDuelLog(text) {
  let log;
  try {
    log = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Not valid JSON.' };
  }
  if (!log || log.game !== 'BotArena duel' || !Array.isArray(log.playings) || log.playings.length !== 2) {
    return { ok: false, error: 'Not a BotArena duel log (missing playings).' };
  }
  for (const p of log.playings) {
    if (!Array.isArray(p.entries) || p.entries.length !== 30) {
      return { ok: false, error: `Playing ${p.playing ?? '?'} does not hold 30 orders.` };
    }
  }
  if (typeof log.seed !== 'number' || typeof log.hash !== 'string') {
    return { ok: false, error: 'Log is missing its seed or hash.' };
  }
  const recomputed = duelLogHash(log);
  if (recomputed !== log.hash) {
    return { ok: false, error: `Hash mismatch: log says #${log.hash}, recomputed #${recomputed}. The log was edited.` };
  }
  return { ok: true, log, note: `Verified: seed ${log.seed}, hash #${log.hash}, ${log.botA} vs ${log.botB}.` };
}
