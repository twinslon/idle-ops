import { GENERATORS, UPGRADES, REBOOT_MIN_RUN_EARNED, insightFromRun, insightMultiplier, createInitialState } from '../core/state.js';
import { generatorCost, bulkCost, maxAffordable } from '../core/cost.js';
import { advance, incomePerSecond, manualClick, clickValue, genMultiplier } from '../core/tick.js';
import { buyGenerator, buyUpgrade, applyOffline, reboot } from '../core/actions.js';
import { save, load } from '../core/save.js';
import { formatNumber, formatDuration } from './format.js';

// ── state bootstrap ──────────────────────────────────────────────────────────
const state = load() ?? createInitialState();
if (state.startedAt == null) state.startedAt = Date.now();

// ── dom refs (must precede the offline-modal block below) ────────────────────
const $ = (id) => document.getElementById(id);
const counterEl = $('cycles'), rateEl = $('rate'), clickValEl = $('clickVal');
const compileBtn = $('compile'), shopEl = $('shop'), upgradesEl = $('upgrades');
const rebootBtn = $('reboot'), insightBadge = $('insightBadge'), statsEl = $('stats');

// Offline earnings for the time the tab was closed (50% rate, 12h cap — core).
if (state.lastSavedAt != null) {
  const elapsed = Date.now() - state.lastSavedAt;
  const { gain } = applyOffline(state, elapsed);
  if (gain >= 1 && elapsed > 60_000) {
    showModal({
      title: 'Welcome back',
      body: `Your fleet kept compiling for <b>${formatDuration(elapsed)}</b> at half speed:<br>
             <b class="gain">+${formatNumber(gain)} cycles</b>`,
      actions: [{ label: 'Nice', primary: true }],
    });
  }
}

let buyMode = 1; // 1 | 10 | 'max'

// ── reveal rules (session toasts only for freshly crossed thresholds) ────────
const revealed = (g) => state.totalEarned >= g.revealAt;
const teased = (g) => state.totalEarned >= g.revealAt / 2;
const seenReveals = new Set(GENERATORS.filter(revealed).map((g) => g.id));
const upgradeVisible = (u) => state.upgrades[u.id] || u.cost <= state.totalEarned * 4 + 50;

// Rebuild the shop/upgrade lists only when membership changes; per-frame
// updates just tweak text/disabled on the existing buttons.
let shopSignature = '', upgradeSignature = '';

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
}

// ── rendering ────────────────────────────────────────────────────────────────
function render() {
  refreshLists();

  counterEl.textContent = formatNumber(state.cycles);
  rateEl.textContent = `${formatNumber(incomePerSecond(state))}/s`;
  clickValEl.textContent = `+${formatNumber(clickValue(state))}`;

  for (const btn of shopEl.querySelectorAll('.buy')) {
    const gen = GENERATORS.find((g) => g.id === btn.dataset.id);
    const owned = state.owned[gen.id] ?? 0;
    if (!revealed(gen)) {
      btn.classList.add('locked');
      btn.disabled = true;
      btn.innerHTML = `???<small>unlocks at ${formatNumber(gen.revealAt)} lifetime cycles</small>`;
      continue;
    }
    btn.classList.remove('locked');
    const n = buyMode === 'max' ? Math.max(maxAffordable(gen, owned, state.cycles), 1) : buyMode;
    const price = bulkCost(gen, owned, n);
    btn.innerHTML = `${gen.name} ×${n} · ${formatNumber(Math.ceil(price))} cycles
      <small>owned ${owned} · +${formatNumber(gen.baseRate * genMultiplier(state, gen.id))}/s each</small>`;
    btn.disabled = state.cycles < (buyMode === 'max' ? generatorCost(gen, owned) : price);
  }

  for (const btn of upgradesEl.querySelectorAll('.buy')) {
    const u = UPGRADES.find((x) => x.id === btn.dataset.upgrade);
    if (state.upgrades[u.id]) {
      btn.classList.add('owned');
      btn.disabled = true;
      btn.innerHTML = `${u.name} ✓<small>${u.effect}</small>`;
    } else {
      btn.classList.remove('owned');
      btn.disabled = state.cycles < u.cost;
      btn.innerHTML = `${u.name} · ${formatNumber(u.cost)}<small>${u.effect}</small>`;
    }
  }

  // prestige
  const gain = insightFromRun(state.runEarned);
  rebootBtn.hidden = state.runEarned < REBOOT_MIN_RUN_EARNED;
  rebootBtn.textContent = `⟳ Reboot for +${gain} 🧠`;
  insightBadge.hidden = state.insight < 1;
  insightBadge.textContent = `🧠 ${state.insight} · ×${insightMultiplier(state.insight).toFixed(2)}`;

  statsEl.textContent = `${formatNumber(state.clicks)} compiles · ${state.reboots} reboots`;
}

// ── interactions ─────────────────────────────────────────────────────────────
compileBtn.addEventListener('click', () => {
  manualClick(state);
  const pop = document.createElement('span');
  pop.className = 'pop';
  pop.style.left = `${40 + Math.random() * 20}%`;
  pop.textContent = `+${formatNumber(clickValue(state))}`;
  compileBtn.parentElement.appendChild(pop);
  pop.addEventListener('animationend', () => pop.remove());
  render();
});

shopEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.buy');
  if (!btn || btn.disabled) return;
  if (buyGenerator(state, btn.dataset.id, buyMode)) render();
});

upgradesEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.buy');
  if (!btn || btn.disabled) return;
  if (buyUpgrade(state, btn.dataset.upgrade)) {
    toast(`${UPGRADES.find((u) => u.id === btn.dataset.upgrade).name} installed`);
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

rebootBtn.addEventListener('click', () => {
  const gain = insightFromRun(state.runEarned);
  showModal({
    title: 'Reboot the fleet?',
    body: `Wipe this run — cycles, generators, upgrades — and convert it into
           <b>+${gain} insight</b> (permanent <b>+${(gain * 5)}%</b> to everything).
           Lifetime stats are kept.`,
    actions: [
      { label: 'Cancel' },
      {
        label: 'Reboot', primary: true,
        action: () => {
          reboot(state);
          toast(`Reboot complete — +${gain} 🧠 insight`);
          render();
        },
      },
    ],
  });
});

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

function frame(now) {
  acc += (now - last) / 1000;
  last = now;
  while (acc >= STEP) { advance(state, STEP); acc -= STEP; }

  // reveal toasts for newly crossed thresholds
  for (const gen of GENERATORS) {
    if (revealed(gen) && !seenReveals.has(gen.id)) {
      seenReveals.add(gen.id);
      toast(`<b>${gen.name}</b> unlocked`);
    }
  }

  render();
  requestAnimationFrame(frame);
}

refreshLists();
render();
requestAnimationFrame(frame);

setInterval(() => { state.lastSavedAt = Date.now(); save(state); }, 5000);
addEventListener('beforeunload', () => { state.lastSavedAt = Date.now(); save(state); });
