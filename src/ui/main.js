import {
  GENERATORS, UPGRADES, AUTOMATION_UPGRADES, CERTS, REBOOT_MIN_RUN_EARNED,
  insightFromRun, insightMultiplier, modelVersion, createInitialState,
  awardCerts, certMultiplier, autoIntervalS, offlineRateFor,
} from '../core/state.js';
import { generatorCost, bulkCost, maxAffordable } from '../core/cost.js';
import { advance, incomePerSecond, manualClick, clickValue, genMultiplier, autoPrompt } from '../core/tick.js';
import { buyGenerator, buyUpgrade, applyOffline, reboot } from '../core/actions.js';
import { save, load } from '../core/save.js';
import { formatNumber, formatDuration } from './format.js';
import { ConsoleView } from './console.js';
import { buildResponse, buildAutoResponse, autoTask, seedFrom } from '../content/engine.js';
import { parseCommand } from './commands.js';

// ── state bootstrap ──────────────────────────────────────────────────────────
const state = load() ?? createInitialState();
if (state.startedAt == null) state.startedAt = Date.now();

// ── dom refs (before anything that can show a modal on load) ────────────────
const $ = (id) => document.getElementById(id);
const counterEl = $('cycles'), rateEl = $('rate'), promptValEl = $('promptVal');
const shopEl = $('shop'), upgradesEl = $('upgrades'), automationEl = $('automation');
const autoHeadEl = $('autoHead'), certLineEl = $('certLine');
const retrainBtn = $('retrain'), modelBadge = $('modelBadge'), statsEl = $('stats');
const promptForm = $('promptForm'), promptInput = $('promptInput');
const consoleView = new ConsoleView($('transcript'));
const drawer = $('drawer'), scrim = $('scrim');

// Offline earnings: the agent kept shipping while the tab was closed.
if (state.lastSavedAt != null) {
  const elapsed = Date.now() - state.lastSavedAt;
  const { gain } = applyOffline(state, elapsed);
  if (gain >= 1 && elapsed > 60_000) {
    const pct = Math.round(offlineRateFor(state) * 100);
    showModal({
      title: 'Welcome back',
      body: `The agent kept shipping for <b>${formatDuration(elapsed)}</b> at ${pct}% speed:<br>
             <b class="gain">+${formatNumber(gain)} cycles</b>`,
      actions: [{ label: 'Nice', primary: true }],
    });
  }
}

let buyMode = 1; // 1 | 10 | 'max'

// ── drawer ───────────────────────────────────────────────────────────────────
function openDrawer() { drawer.classList.add('open'); scrim.hidden = false; }
function closeDrawer() { drawer.classList.remove('open'); scrim.hidden = true; promptInput.focus(); }
$('drawerClose').addEventListener('click', closeDrawer);
scrim.addEventListener('click', closeDrawer);
document.querySelector('.footer .pill[data-cmd="fleet"]').addEventListener('click', openDrawer);

// ── commands ─────────────────────────────────────────────────────────────────
const HELP = [
  '/help — this list        /fleet — open the fleet panel',
  '/stats — run stats       /retrain — prestige (reset for tokens)',
  '/clear — wipe console    anything else — the agent deploys it',
];
function runCommand({ cmd }) {
  switch (cmd) {
    case 'help':
      consoleView.system([{ type: 'tool', cmd: 'help', lines: HELP, ok: true }]);
      return;
    case 'fleet':
    case 'upgrades':
      openDrawer();
      return;
    case 'stats':
      consoleView.system([{ type: 'tool', cmd: 'stats', lines: [
        `prompts: ${state.clicks}   retrains: ${state.reboots}   tokens: ${state.insight}`,
        `lifetime cycles: ${formatNumber(state.totalEarned)}   this run: ${formatNumber(state.runEarned)}`,
      ], ok: true }]);
      return;
    case 'retrain':
      retrainBtn.hidden ? consoleView.system([{ type: 'thinking', text: 'Not enough run earnings to retrain yet. The agent keeps shipping.' }]) : retrainBtn.click();
      return;
    case 'clear':
      $('transcript').replaceChildren();
      return;
    default:
      consoleView.system([{ type: 'tool', cmd: cmd, lines: [`unknown command: /${cmd} — try /help`], ok: false }]);
  }
}

// ── prompt handling — the console IS the clicker ────────────────────────────
promptForm.addEventListener('submit', (e) => {
  e.preventDefault();
  sendPrompt(promptInput.value);
  promptInput.value = '';
});

$('quick').addEventListener('click', () => sendPrompt(autoTask(seedFrom('auto' + Date.now()))));

function sendPrompt(text) {
  const trimmed = String(text).trim();
  const command = parseCommand(trimmed);
  if (command) {
    consoleView.push(trimmed, [{ type: 'result', ok: true, text: '· ok' }]); // echo
    runCommand(command);
    return;
  }
  const effective = trimmed || autoTask(seedFrom('auto' + Date.now()));
  const seed = seedFrom(`${effective}|${state.clicks}|${Date.now() % 1e6}`);
  const gained = clickValue(state);
  manualClick(state); // income applies immediately; the show streams after
  consoleView.push(effective, buildResponse(effective, formatNumber(gained), seed));
  render();
}

// ── fleet rendering ─────────────────────────────────────────────────────────
const revealed = (g) => state.totalEarned >= g.revealAt;
const teased = (g) => state.totalEarned >= g.revealAt / 2;
const seenReveals = new Set(GENERATORS.filter(revealed).map((g) => g.id));
const upgradeVisible = (u) => state.upgrades[u.id] || u.cost <= state.totalEarned * 4 + 50;

let shopSignature = '', upgradeSignature = '', automationSignature = '';

function buildShop() {
  shopEl.replaceChildren();
  for (const gen of GENERATORS) {
    if (!teased(gen)) continue;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'buy';
    btn.dataset.id = gen.id;
    shopEl.appendChild(btn);
  }
}

function buildUpgrades() {
  upgradesEl.replaceChildren();
  for (const u of UPGRADES) {
    if (!upgradeVisible(u)) continue;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'buy';
    btn.dataset.upgrade = u.id;
    upgradesEl.appendChild(btn);
  }
}

function refreshLists() {
  const sig = GENERATORS.filter(teased).map((g) => g.id).join(',');
  if (sig !== shopSignature) { shopSignature = sig; buildShop(); }
  const usig = UPGRADES.filter(upgradeVisible).map((u) => u.id).join(',');
  if (usig !== upgradeSignature) { upgradeSignature = usig; buildUpgrades(); }
  // automation section exists once the agent has been retrained at all
  const asig = state.reboots >= 1 ? AUTOMATION_UPGRADES.map((u) => u.id).join(',') : '';
  if (asig !== automationSignature) {
    automationSignature = asig;
    automationEl.replaceChildren();
    for (const u of AUTOMATION_UPGRADES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'buy';
      btn.dataset.upgrade = u.id;
      automationEl.appendChild(btn);
    }
  }
  autoHeadEl.hidden = automationEl.children.length === 0;
}

// Per-frame renders must never churn innerHTML: replacing a button's children
// between mousedown and mouseup eats the click. Update only when changed.
function setBtnHtml(btn, html) {
  if (btn.dataset.sig !== html) { btn.dataset.sig = html; btn.innerHTML = html; }
}

function render() {
  refreshLists();

  counterEl.textContent = formatNumber(state.cycles);
  rateEl.textContent = `${formatNumber(incomePerSecond(state))}/s`;
  promptValEl.textContent = `+${formatNumber(clickValue(state))}`;

  for (const btn of shopEl.querySelectorAll('.buy')) {
    const gen = GENERATORS.find((g) => g.id === btn.dataset.id);
    const owned = state.owned[gen.id] ?? 0;
    if (!revealed(gen)) {
      btn.classList.add('locked');
      btn.disabled = true;
      setBtnHtml(btn, `???<small>unlocks at ${formatNumber(gen.revealAt)} lifetime cycles</small>`);
      continue;
    }
    btn.classList.remove('locked');
    const n = buyMode === 'max' ? Math.max(maxAffordable(gen, owned, state.cycles), 1) : buyMode;
    const price = bulkCost(gen, owned, n);
    setBtnHtml(btn, `${gen.name} ×${n} · ${formatNumber(Math.ceil(price))}
      <small>owned ${owned} · +${formatNumber(gen.baseRate * genMultiplier(state, gen.id))}/s each</small>`);
    btn.disabled = state.cycles < (buyMode === 'max' ? generatorCost(gen, owned) : price);
  }

  for (const btn of upgradesEl.querySelectorAll('.buy')) {
    const u = UPGRADES.find((x) => x.id === btn.dataset.upgrade);
    if (state.upgrades[u.id]) {
      btn.classList.add('owned');
      btn.disabled = true;
      setBtnHtml(btn, `${u.name} ✓<small>${u.effect}</small>`);
    } else {
      btn.classList.remove('owned');
      btn.disabled = state.cycles < u.cost;
      setBtnHtml(btn, `${u.name} · ${formatNumber(u.cost)}<small>${u.effect}</small>`);
    }
  }

  for (const btn of automationEl.querySelectorAll('.buy')) {
    const u = AUTOMATION_UPGRADES.find((x) => x.id === btn.dataset.upgrade);
    if (state.upgrades[u.id]) {
      btn.classList.add('owned');
      btn.disabled = true;
      setBtnHtml(btn, `${u.name} ✓<small>${u.effect}</small>`);
    } else {
      btn.classList.remove('owned');
      btn.disabled = state.cycles < u.cost;
      setBtnHtml(btn, `${u.name} · ${formatNumber(u.cost)}<small>${u.effect}</small>`);
    }
  }

  const certCount = CERTS.reduce((n, c) => n + (state.certs[c.id] ? 1 : 0), 0);
  certLineEl.textContent = `🎓 ${certCount}/${CERTS.length} certifications · +${Math.round((certMultiplier(state) - 1) * 100)}% income`;

  const gain = insightFromRun(state.runEarned);
  retrainBtn.hidden = state.runEarned < REBOOT_MIN_RUN_EARNED;
  retrainBtn.textContent = `⟳ Retrain (+${gain} tok)`;
  modelBadge.textContent = `${modelVersion(state.reboots)}${state.insight ? ` · ×${insightMultiplier(state.insight).toFixed(2)}` : ''}`;

  const promptStat = state.autoPrompts > 0
    ? `${formatNumber(state.clicks)} prompts (${formatNumber(state.autoPrompts)} by the agent)`
    : `${formatNumber(state.clicks)} prompts`;
  statsEl.textContent = `${promptStat} · ${state.reboots} retrains`;
}

// ── fleet interactions ───────────────────────────────────────────────────────
shopEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.buy');
  if (!btn || btn.disabled) return;
  if (buyGenerator(state, btn.dataset.id, buyMode)) render();
});

upgradesEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.buy');
  if (!btn || btn.disabled) return;
  if (buyUpgrade(state, btn.dataset.upgrade)) {
    toast(`${btn.textContent.split('·')[0].trim()} installed`);
    render();
  }
});

automationEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.buy');
  if (!btn || btn.disabled) return;
  const u = AUTOMATION_UPGRADES.find((x) => x.id === btn.dataset.upgrade);
  if (buyUpgrade(state, u.id)) {
    toast(`🤖 ${u.name} online`);
    consoleView.system([{ type: 'thinking', text: `New capability: ${u.effect.toLowerCase()}. The agent nods to itself.` }]);
    render();
  }
});

document.querySelector('.buymode').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  buyMode = btn.dataset.mode === 'max' ? 'max' : Number(btn.dataset.mode);
  for (const b of e.currentTarget.querySelectorAll('button')) b.classList.toggle('on', b === btn);
  render();
});

retrainBtn.addEventListener('click', () => {
  const gain = insightFromRun(state.runEarned);
  const next = modelVersion(state.reboots + 1);
  showModal({
    title: 'Retrain the model?',
    body: `Wipe this run — cycles, fleet, upgrades — and convert it into
           <b>+${gain} training tokens</b> (permanent <b>+${gain * 5}%</b> to everything).
           The agent becomes <b>${next}</b>. Lifetime stats are kept.`,
    actions: [
      { label: 'Cancel' },
      {
        label: 'Retrain', primary: true,
        action: () => {
          reboot(state);
          toast(`model retrained → ${modelVersion(state.reboots)} (+${gain} tok)`);
          render();
        },
      },
    ],
  });
});

// ── toasts / modal ───────────────────────────────────────────────────────────
function toast(html) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span class="t">›</span> ${html}`;
  $('toasts').appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

function showModal({ title, body, actions }) {
  const overlay = $('overlay'), modal = $('modal');
  modal.innerHTML = `<h3>${title}</h3><p>${body}</p><div class="actions"></div>`;
  const row = modal.querySelector('.actions');
  for (const a of actions) {
    const btn = document.createElement('button');
    btn.textContent = a.label;
    if (a.primary) btn.className = 'primary';
    btn.addEventListener('click', () => {
      overlay.hidden = true;
      a.action?.();
    });
    row.appendChild(btn);
  }
  overlay.hidden = false;
}

// ── simulation loop ──────────────────────────────────────────────────────────
const STEP = 0.1;
let acc = 0;
let last = performance.now();
let autoTimer = 0;
let autoAnnounced = state.reboots >= 1 ? false : false; // announce on first activation this session

function frame(now) {
  const dt = (now - last) / 1000;
  acc += dt;
  last = now;
  while (acc >= STEP) { advance(state, STEP); acc -= STEP; }

  // agentic automation: the agent prompts itself (unlocks at 1 retrain)
  if (state.reboots >= 1) {
    if (!autoAnnounced) {
      autoAnnounced = true;
      const iv = autoIntervalS(state);
      consoleView.system([
        { type: 'thinking', text: 'The agent no longer waits for instructions. It deploys on its own now. (This is fine.)' },
        { type: 'tool', cmd: 'ops-agent ▸ autonomy', lines: [
          `initiative interval: every ${iv}s`,
          'buy automation upgrades in the fleet panel to make it worse/better',
        ], ok: true },
      ]);
    }
    autoTimer += dt;
    const iv = autoIntervalS(state);
    while (autoTimer >= iv) {
      autoTimer -= iv;
      const gained = autoPrompt(state);
      // the agent narrates about a third of its own deploys
      if (gained > 0 && Math.random() < 0.34) {
        consoleView.system(buildAutoResponse(seedFrom('auto' + Date.now() + autoTimer), formatNumber(gained)));
      }
    }
  } else {
    autoTimer = 0;
  }

  // certifications: award + ceremony the moment a milestone is met
  const awarded = awardCerts(state);
  for (const c of awarded) {
    toast(`🎓 certification: <b>${c.name}</b> (+2% income)`);
    consoleView.system([{ type: 'tool', cmd: 'opsctl certify', lines: [
      `🎓 ${c.name}`,
      `   ${c.desc}`,
      '   permanent +2% income — no exam, no expiry, no refunds',
    ], ok: true }]);
  }

  for (const gen of GENERATORS) {
    if (revealed(gen) && !seenReveals.has(gen.id)) {
      seenReveals.add(gen.id);
      toast(`fleet expanded — <b>${gen.name}</b> available`);
    }
  }

  render();
  requestAnimationFrame(frame);
}

// boot banner in the console
consoleView.system([
  { type: 'tool', cmd: 'opsctl --connect', lines: [
    `ops-agent connected · ${modelVersion(state.reboots)} · ${formatNumber(state.clicks)} prompts so far`,
    'type anything — it will be deployed. /help for commands.',
  ], ok: true },
]);

// in-fiction patch note for returning players hit by the token rebalance
if (state.insight > 1000) {
  consoleView.system([
    { type: 'thinking', text: 'Weights rebalanced overnight. Diminishing yields beyond 1,000 tokens. The spiral is closed.' },
    { type: 'tool', cmd: 'opsctl changelog', lines: [
      `training tokens held: ${formatNumber(state.insight)}`,
      `fleet multiplier: now ×${insightMultiplier(state.insight).toFixed(1)} (was ×${(1 + 0.05 * state.insight).toFixed(1)})`,
      'the fleet remembers what it earned. it will earn it again, slower.',
    ], ok: true },
  ]);
}

refreshLists();
render();
requestAnimationFrame(frame);
promptInput.focus();

setInterval(() => { state.lastSavedAt = Date.now(); save(state); }, 5000);
addEventListener('beforeunload', () => { state.lastSavedAt = Date.now(); save(state); });
