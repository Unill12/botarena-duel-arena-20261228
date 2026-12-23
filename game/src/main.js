// BotArena boot: state, tabs, controls, auto-play. The duel itself is computed by
// playDuel() in duelEngine.js — this file only wires the UI to it.
// ?shot=arena|replay|leaderboard|versions stages a fixed scene for screenshots and
// sets window.__shotReady once painted (see shots.js).
import { DEFAULT_SEED, playDuel } from './duelEngine.js';
import { botById } from './referenceBots.js';
import { renderView } from './views.js';
import { stageShot } from './shots.js';
import { exportDuelLog, importDuelLog } from './logExportImport.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);

const state = {
  view: 'arena',
  botAId: 'sprint',
  botBId: 'marge-v2',
  seed: Number.isInteger(seedParam) ? seedParam : DEFAULT_SEED,
  duel: null,
  step: 0,
  playing: false,
  replayBotAId: 'sprint',
  replayBotBId: 'marge-v2',
  replaySeed: DEFAULT_SEED,
  replayDuel: null,
  replayStep: 0,
  versionPair: 0,
  devLog: null,
  devMsg: '',
};

function newDuel() {
  state.duel = playDuel(botById(state.botAId), botById(state.botBId), state.seed);
  state.step = 0;
  state.playing = false;
}

function loadReplay() {
  state.replayDuel = playDuel(botById(state.replayBotAId), botById(state.replayBotBId), state.replaySeed);
  state.replayStep = 0;
}

const viewEl = document.getElementById('view');
const tabsEl = document.getElementById('tabs');
const seedChip = document.getElementById('seedChip');
const footHash = document.getElementById('footHash');

function render() {
  viewEl.innerHTML = renderView(state);
  tabsEl.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.view === state.view));
  const duel = state.view === 'replay' ? state.replayDuel : state.duel;
  seedChip.textContent = `SEED ${duel.seed} · LOG #${duel.hash}`;
  footHash.textContent = `duel log #${duel.hash} · seed ${duel.seed} · ${duel.botA} vs ${duel.botB}`;
}

let timer = null;
function setPlaying(on) {
  state.playing = on;
  if (timer) { clearInterval(timer); timer = null; }
  if (on) {
    timer = setInterval(() => {
      if (state.step >= 60) { setPlaying(false); render(); return; }
      state.step += 1;
      render();
    }, 650);
  }
}

tabsEl.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-view]');
  if (!b) return;
  state.view = b.dataset.view;
  setPlaying(false);
  render();
});

viewEl.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  if (action === 'new-duel') { newDuel(); state.step = 6; render(); }
  if (action === 'play-pause') { setPlaying(!state.playing); render(); }
  if (action === 'step-fwd' && state.step < 60) { state.step += 1; render(); }
  if (action === 'step-back' && state.step > 0) { state.step -= 1; render(); }
  if (action === 'load-replay') { loadReplay(); render(); }
  if (action === 'replay-fwd' && state.replayStep < 60) { state.replayStep += 1; render(); }
  if (action === 'replay-back' && state.replayStep > 0) { state.replayStep -= 1; render(); }
  if (action === 'export-log') {
    state.devLog = exportDuelLog(state.duel);
    state.devMsg = `Exported ${state.duel.botA} vs ${state.duel.botB}, seed ${state.duel.seed}, hash #${state.duel.hash}. Copy it, or paste a log below and Import.`;
    render();
  }
  if (action === 'import-log') {
    const text = document.getElementById('logBox').value;
    const res = importDuelLog(text);
    if (res.ok) {
      state.devMsg = `✓ Import OK — ${res.note} Loaded as the replay duel.`;
      state.replayDuel = res.log;
      state.replayBotAId = res.log.botA; state.replayBotBId = res.log.botB; state.replaySeed = res.log.seed;
      state.view = 'replay';
    } else {
      state.devMsg = `✗ Import rejected — ${res.error}`;
    }
    render();
  }
});

viewEl.addEventListener('change', (e) => {
  const field = e.target.dataset.field;
  if (!field) return;
  const value = e.target.value;
  if (field === 'botA') { state.botAId = value; newDuel(); state.step = 6; }
  if (field === 'botB') { state.botBId = value; newDuel(); state.step = 6; }
  if (field === 'seed') { state.seed = Number.parseInt(value, 10) || DEFAULT_SEED; newDuel(); state.step = 6; }
  if (field === 'replayBotA') state.replayBotAId = value;
  if (field === 'replayBotB') state.replayBotBId = value;
  if (field === 'replaySeed') state.replaySeed = Number.parseInt(value, 10) || DEFAULT_SEED;
  if (field === 'versionPair') state.versionPair = Number.parseInt(value, 10) || 0;
  render();
});

newDuel();
state.step = 6; // open mid-duel: order 6 of the first playing, both bots still in it
loadReplay();
state.replayStep = 10; // replay opens stepped to order 10

if (shot) {
  // Screenshot mode: stage the named scene, paint twice, then signal readiness.
  document.body.classList.add('shot');
  stageShot(shot, state);
  render();
  let painted = 0;
  (function paint() {
    requestAnimationFrame(() => {
      painted += 1;
      if (painted < 2) paint();
      else window.__shotReady = true;
    });
  })();
} else {
  render();
}
