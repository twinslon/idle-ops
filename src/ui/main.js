import { GENERATORS, createInitialState } from '../core/state.js';
import { generatorCost } from '../core/cost.js';
import { advance, incomePerSecond, manualClick } from '../core/tick.js';
import { buyGenerator } from '../core/actions.js';
import { save, load } from '../core/save.js';
import { formatNumber } from './format.js';

const state = load() ?? createInitialState();

const counterEl = document.getElementById('cycles');
const rateEl = document.getElementById('rate');
const compileBtn = document.getElementById('compile');
const shopEl = document.getElementById('shop');

function buildShop() {
  shopEl.replaceChildren();
  for (const gen of GENERATORS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'buy';
    btn.dataset.id = gen.id;
    shopEl.appendChild(btn);
  }
}

function render() {
  counterEl.textContent = formatNumber(state.cycles);
  rateEl.textContent = `${formatNumber(incomePerSecond(state))}/s`;
  for (const btn of shopEl.querySelectorAll('.buy')) {
    const gen = GENERATORS.find((g) => g.id === btn.dataset.id);
    const owned = state.owned[gen.id] ?? 0;
    const price = generatorCost(gen, owned);
    btn.textContent = `${gen.name} · ${formatNumber(price)} cycles · owned ${owned} (+${formatNumber(gen.baseRate)}/s)`;
    btn.disabled = state.cycles < price;
  }
}

compileBtn.addEventListener('click', () => { manualClick(state); render(); });

shopEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.buy');
  if (!btn) return;
  if (buyGenerator(state, btn.dataset.id)) render();
});

// Fixed-timestep simulation: UI renders per animation frame, sim advances in
// fixed 0.1 s slices so behaviour is identical on 60 Hz and 144 Hz screens.
const STEP = 0.1;
let acc = 0;
let last = performance.now();

function frame(now) {
  acc += (now - last) / 1000;
  last = now;
  while (acc >= STEP) { advance(state, STEP); acc -= STEP; }
  render();
  requestAnimationFrame(frame);
}

buildShop();
render();
requestAnimationFrame(frame);

setInterval(() => save(state), 5000);
addEventListener('beforeunload', () => save(state));
