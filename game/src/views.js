// The five screens, rendered from the real duel engine — no hard-coded results.
// Every number on screen comes from playDuel / runLeaderboard / compareVersions.
import { ORDER_COUNT, START_CAPACITY, TIE_PRIORITY, explainEntry } from './duelEngine.js';
import { BOTS, ALL_BOTS, VERSION_PAIRS, botById } from './referenceBots.js';
import { runLeaderboard } from './leaderboard.js';
import { compareVersions } from './versionCompare.js';
import { exportDuelLog } from './logExportImport.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** How a bid reads: "pass", the number, or the number with why it was invalid. */
function bidText(bid, valid, reason) {
  if (bid === null || bid === undefined) return 'pass';
  if (valid) return String(bid);
  return `${bid} ✗ (${esc(reason)})`;
}

function botOptions(selectedId) {
  return ALL_BOTS.map((b) => `<option value="${b.id}" ${b.id === selectedId ? 'selected' : ''}>${b.name} v${b.version} — ${b.tagline}</option>`).join('');
}

/** Cumulative duel totals after `step` revealed orders (step 0..60, both playings). */
export function totalsAfterStep(duel, step) {
  let totalA = 0; let totalB = 0;
  let capA = START_CAPACITY; let capB = START_CAPACITY;
  let scoreA = 0; let scoreB = 0; // current playing, seat-based
  let playing = 1; let orderInPlaying = 0;
  let revealed = 0;
  for (let p = 0; p < 2 && revealed < step; p += 1) {
    playing = p + 1;
    const entries = duel.playings[p].entries;
    scoreA = 0; scoreB = 0; capA = START_CAPACITY; capB = START_CAPACITY;
    for (let k = 0; k < entries.length && revealed < step; k += 1) {
      const e = entries[k];
      scoreA = e.scoreAAfter; scoreB = e.scoreBAfter; capA = e.capAAfter; capB = e.capBAfter;
      orderInPlaying = k + 1;
      revealed += 1;
    }
    if (p === 0) { totalA += scoreA; totalB += scoreB; }
    else { totalA += scoreB; totalB += scoreA; } // seats swapped in playing 2
  }
  return { totalA, totalB, capA, capB, scoreA, scoreB, playing, orderInPlaying, revealed };
}

function scoreboardHTML(duel, t, botA, botB) {
  const seatAName = t.playing === 1 ? botA.name : botB.name;
  const seatBName = t.playing === 1 ? botB.name : botA.name;
  const cap = (c) => `<div class="capbar ${c <= 6 ? 'low' : ''}"><i style="width:${(c / START_CAPACITY) * 100}%"></i></div><div class="muted">${c} / ${START_CAPACITY} capacity left</div>`;
  return `<div class="grid3">
    <div class="panel"><h3>Seat A · ${esc(seatAName)}</h3><div class="score">${t.scoreA}</div>${cap(t.capA)}</div>
    <div class="panel ordercard"><h3>Playing ${t.playing} / 2 · Order ${Math.max(t.orderInPlaying, 1)} / ${ORDER_COUNT}</h3>
      <div class="muted">Duel total — ${esc(botA.name)} <b>${t.totalA}</b> : <b>${t.totalB}</b> ${esc(botB.name)}</div>
      <div class="muted" style="margin-top:6px">Tie rule: <b>${TIE_PRIORITY}</b></div></div>
    <div class="panel"><h3>Seat B · ${esc(seatBName)}</h3><div class="score">${t.scoreB}</div>${cap(t.capB)}</div>
  </div>`;
}

function orderTableHTML(duel, t, botA, botB) {
  const entries = duel.playings[t.playing - 1].entries.slice(0, Math.max(t.orderInPlaying, 1));
  const rows = entries.map((e) => {
    const nameA = t.playing === 1 ? botA.name : botB.name;
    const nameB = t.playing === 1 ? botB.name : botA.name;
    const w = e.winner === 'A' ? nameA : e.winner === 'B' ? nameB : '— nobody';
    const cls = e.order === t.orderInPlaying ? ' class="now"' : '';
    return `<tr${cls}><td>#${e.order}</td><td class="num">${e.size}</td><td class="num">${e.ceiling}</td><td class="num">${e.cost}</td>
      <td class="num">${bidText(e.bidA, e.validA, e.reasonA)}</td><td class="num">${bidText(e.bidB, e.validB, e.reasonB)}</td>
      <td class="${e.winner ? 'winner' : ''}">${esc(w)}${e.winner ? ` (+${e.earned})` : ''}</td></tr>`;
  }).join('');
  return `<div class="panel"><h3>Orders — playing ${t.playing} (lowest valid bid wins)</h3>
    <div class="scroll"><table><tr><th>Order</th><th class="num">Size</th><th class="num">Ceiling</th><th class="num">Cost</th><th class="num">Bid A</th><th class="num">Bid B</th><th>Winner</th></tr>${rows}</table></div></div>`;
}

/** Arena / live duel: pick bots + seed, play / pause / step through the duel. */
export function renderArena(state) {
  const duel = state.duel;
  const t = totalsAfterStep(duel, state.step);
  const botA = botById(state.botAId); const botB = botById(state.botBId);
  const current = duel.playings[t.playing - 1].entries[Math.max(t.orderInPlaying, 1) - 1];
  const done = state.step >= 60;
  const result = done
    ? (duel.winner ? `<span class="badge">${esc(botById(duel.winner).name)} WINS THE DUEL ${duel.totalA}–${duel.totalB}</span>`
      : `<span class="badge draw">DRAW ${duel.totalA}–${duel.totalB}</span>`)
    : `<span class="badge">LIVE — order ${t.revealed + 1} of 60</span>`;
  return `<div class="controls">
      <label>Bot A <select data-field="botA">${botOptions(state.botAId)}</select></label>
      <label>Bot B <select data-field="botB">${botOptions(state.botBId)}</select></label>
      <label>Seed <input type="number" data-field="seed" value="${state.seed}" style="width:130px"></label>
      <button class="btn" data-action="new-duel">▶ New duel</button>
      <button class="btn ghost" data-action="play-pause">${state.playing ? '⏸ Pause' : '▶ Play'}</button>
      <button class="btn ghost" data-action="step-back" ${state.step === 0 ? 'disabled' : ''}>◀ Step back</button>
      <button class="btn ghost" data-action="step-fwd" ${done ? 'disabled' : ''}>Step ▶</button>
      ${result}
    </div>
    ${scoreboardHTML(duel, t, botA, botB)}
    <div class="grid2" style="margin-top:12px">
      <div class="panel ordercard"><h3>Now: order #${current.order} — size ${current.size}, ceiling ${current.ceiling}, cost ${current.cost}</h3>
        <div class="size">${current.size} units · ≤ ${current.ceiling} pts</div>
        <div class="bidline">Seat A bids <b>${bidText(current.bidA, current.validA, current.reasonA)}</b> &nbsp;·&nbsp; Seat B bids <b>${bidText(current.bidB, current.validB, current.reasonB)}</b></div>
        <div class="why">${esc(explainEntry(current, t.playing === 1 ? botA.name : botB.name, t.playing === 1 ? botB.name : botA.name))}</div>
      </div>
      ${orderTableHTML(duel, t, botA, botB)}
    </div>`;
}

/** Replay: open any finished duel from its seed and step through every order,
 *  with the seed and the duel-log hash in large type, and the reason each order
 *  was won or lost. */
export function renderReplay(state) {
  const duel = state.replayDuel;
  const t = totalsAfterStep(duel, state.replayStep);
  const botA = botById(state.replayBotAId); const botB = botById(state.replayBotBId);
  const current = duel.playings[t.playing - 1].entries[Math.max(t.orderInPlaying, 1) - 1];
  return `<div class="controls">
      <label>Bot A <select data-field="replayBotA">${botOptions(state.replayBotAId)}</select></label>
      <label>Bot B <select data-field="replayBotB">${botOptions(state.replayBotBId)}</select></label>
      <label>Seed <input type="number" data-field="replaySeed" value="${state.replaySeed}" style="width:130px"></label>
      <button class="btn" data-action="load-replay">↻ Load replay</button>
      <button class="btn ghost" data-action="replay-back" ${state.replayStep === 0 ? 'disabled' : ''}>◀ Back</button>
      <button class="btn ghost" data-action="replay-fwd" ${state.replayStep >= 60 ? 'disabled' : ''}>Forward ▶</button>
      <span class="muted">Step ${state.replayStep} / 60 · playing ${t.playing}, order ${t.orderInPlaying} / 30</span>
    </div>
    <div class="panel" style="text-align:center">
      <div class="hashline">SEED ${duel.seed} &nbsp;·&nbsp; LOG #${duel.hash}</div>
      <div><small class="muted">Same seed + same bots = same log, same hash. Re-run it any time: the hash will match.</small></div>
    </div>
    <div style="margin-top:12px">${scoreboardHTML(duel, t, botA, botB)}</div>
    <div class="grid2" style="margin-top:12px">
      <div class="panel"><h3>Why order #${current.order} went that way</h3>
        <div class="bidline">Size ${current.size} · ceiling ${current.ceiling} · cost ${current.cost}</div>
        <div class="bidline">Seat A bid <b>${bidText(current.bidA, current.validA, current.reasonA)}</b> · Seat B bid <b>${bidText(current.bidB, current.validB, current.reasonB)}</b></div>
        <div class="why">${esc(explainEntry(current, t.playing === 1 ? botA.name : botB.name, t.playing === 1 ? botB.name : botA.name))} Winner earns bid − cost = +${current.earned} pts and spends ${current.size} capacity.</div>
      </div>
      ${orderTableHTML(duel, t, botA, botB)}
    </div>`;
}

/** Leaderboard: round-robin of all built-in bots, both seat orders. */
export function renderLeaderboard() {
  const { rows, duels } = runLeaderboard();
  const body = rows.map((r, i) => `<tr${i === 0 ? ' class="now"' : ''}><td>${i + 1}</td><td><b>${esc(r.name)}</b> v${r.version}</td>
    <td class="num">${r.played}</td><td class="num">${r.wins}</td><td class="num">${r.draws}</td><td class="num">${r.losses}</td>
    <td class="num"><b>${r.points}</b></td><td class="num">${r.avg.toFixed(1)}</td><td class="num">${r.scored}–${r.conceded}</td></tr>`).join('');
  const duelRows = duels.slice(0, 6).map((d) => `<tr><td>seed ${d.seed}</td><td>${esc(botById(d.botA).name)} vs ${esc(botById(d.botB).name)}</td>
    <td class="num">${d.totalA}–${d.totalB}</td><td>${d.winner ? esc(botById(d.winner).name) + ' wins' : 'draw'}</td><td class="muted">#${d.hash}</td></tr>`).join('');
  return `<div class="grid2">
    <div class="panel"><h2>🏆 Leaderboard — round-robin, both seat orders</h2>
      <div class="muted">12 duels · 3 pts per win, 1 per draw · avg = mean duel total</div>
      <table style="margin-top:8px"><tr><th>#</th><th>Bot</th><th class="num">P</th><th class="num">W</th><th class="num">D</th><th class="num">L</th><th class="num">Pts</th><th class="num">Avg</th><th class="num">For–Against</th></tr>${body}</table></div>
    <div class="panel"><h3>Duels behind the table (first 6 of 12)</h3>
      <table><tr><th>Seed</th><th>Duel</th><th class="num">Score</th><th>Result</th><th>Log</th></tr>${duelRows}</table>
      <p class="muted" style="margin-top:10px">Every duel is reproducible: re-run any seed with the same two bots and the same log hash comes back. The league above is computed live by <b>runLeaderboard()</b> in <b>src/leaderboard.js</b> — no hard-coded table.</p></div>
  </div>`;
}

/** Version comparison: X vs Y against the same three opponents, same seeds. */
export function renderVersions(state) {
  const [oldBot, newBot] = VERSION_PAIRS[state.versionPair];
  const cmp = compareVersions(oldBot, newBot);
  const opts = VERSION_PAIRS.map(([o, n], i) => `<option value="${i}" ${i === state.versionPair ? 'selected' : ''}>${o.name} v${o.version} → v${n.version}</option>`).join('');
  const rows = cmp.perOpponent.map((r) => `<tr><td><b>${esc(r.opponent)}</b></td>
    <td class="num">${r.winsOld}–${r.drawsOld}–${r.lossesOld}</td><td class="num">${r.scoreOld}</td>
    <td class="num">${r.winsNew}–${r.drawsNew}–${r.lossesNew}</td><td class="num">${r.scoreNew}</td>
    <td class="num ${r.diff > 0 ? 'winner' : r.diff < 0 ? 'loser' : ''}">${r.diff > 0 ? '+' : ''}${r.diff}</td></tr>`).join('');
  const changed = cmp.changedOrders.slice(0, 8).map((c) => `<tr class="changed"><td>seed ${c.seed}</td><td>vs ${esc(c.opponent)} · P${c.playing} · order #${c.order} (size ${c.size}, ceiling ${c.ceiling})</td>
    <td>${esc(c.before)} → <b>${esc(c.after)}</b></td></tr>`).join('');
  const verdict = cmp.totalDiff > 0 ? `v${newBot.version} is +${cmp.totalDiff} pts better overall`
    : cmp.totalDiff < 0 ? `v${newBot.version} is ${cmp.totalDiff} pts worse overall` : 'No overall difference';
  return `<div class="controls"><label>Compare <select data-field="versionPair">${opts}</select></label>
    <span class="badge ${cmp.totalDiff > 0 ? '' : cmp.totalDiff < 0 ? 'lose' : 'draw'}">${verdict}</span>
    <span class="muted">Same 3 opponents · same seeds ${[777001, 777002, 777003].join(', ')} · 9 duels per version</span></div>
  <div class="grid2">
    <div class="panel"><h2>⚖ ${esc(oldBot.name)} v${oldBot.version} vs v${newBot.version}</h2>
      <table><tr><th>Opponent</th><th class="num">v${oldBot.version} W–D–L</th><th class="num">Score</th><th class="num">v${newBot.version} W–D–L</th><th class="num">Score</th><th class="num">Δ</th></tr>${rows}</table>
      <p class="muted" style="margin-top:8px">Computed live by <b>compareVersions()</b> in <b>src/versionCompare.js</b>. Change a bot, re-run, and the table moves — nothing here is typed in by hand.</p></div>
    <div class="panel"><h3>Orders where the result changed (${cmp.changedOrders.length} in all)</h3>
      <table><tr><th>Seed</th><th>Order</th><th>Winner before → after</th></tr>${changed}</table>
      ${cmp.changedOrders.length > 8 ? `<p class="muted">…and ${cmp.changedOrders.length - 8} more.</p>` : ''}</div>
  </div>`;
}

/** Developer page: the bot interface, how to add a bot, JSON log export/import. */
export function renderDeveloper(state) {
  const sample = exportDuelLog(state.duel).slice(0, 420) + '\n  … (full log: 2 playings × 30 orders, totals, hash)';
  return `<div class="grid2">
    <div class="panel"><h2>🛠 Developer — add your own bot</h2>
      <p class="muted">A bot is a JavaScript object with a <b>bid(state, rng)</b> function. It sees the order size, the ceiling and its own remaining capacity — never the opponent's bid.</p>
      <pre class="code">// myBot.js — drop it in game/src/bots/ and list it in referenceBots.js
export const MyBot = {
  id: 'my-bot', name: 'MyBot', version: '1.0',
  tagline: 'What it does, in one line',
  bid(state, rng) {
    const cost = 3 * state.size;          // 3 pts per capacity unit
    if (state.ceiling - cost < 2) return null; // pass: too thin
    return cost + 2;                       // integer bid, or null to pass
  },
};</pre>
      <p class="muted"><b>Rules your bid must respect:</b> integer, above cost (3 × size), at or below the ceiling, and you must have the capacity left. An invalid bid loses the order. Lowest valid bid wins; a tie goes to Seat A (fixed). No valid bid → nobody gets the order. Use the seeded <b>rng()</b> for randomness — never Math.random() — or replays will diverge.</p>
      <p class="muted"><b>Run it:</b> serve <b>game/</b> with any static server (<b>node serve.ts</b> → localhost:8080) and open it in desktop Chrome. No build step, no network.</p></div>
    <div class="panel"><h2>📋 Duel log — export / import</h2>
      <p class="muted">Export the full log of the current duel as JSON, or paste a log back in: import recomputes the hash and rejects a log that was edited.</p>
      <div class="controls"><button class="btn" data-action="export-log">⬇ Export current duel log</button>
      <button class="btn ghost" data-action="import-log">⬆ Import pasted log</button></div>
      <textarea id="logBox" spellcheck="false">${esc(state.devLog ?? sample)}</textarea>
      <div class="muted" id="devMsg">${esc(state.devMsg ?? 'Export writes the canonical log: seed, bots, rules, both playings, totals, hash.')}</div></div>
  </div>`;
}

export function renderView(state) {
  if (state.view === 'replay') return renderReplay(state);
  if (state.view === 'leaderboard') return renderLeaderboard();
  if (state.view === 'versions') return renderVersions(state);
  if (state.view === 'developer') return renderDeveloper(state);
  return renderArena(state);
}
