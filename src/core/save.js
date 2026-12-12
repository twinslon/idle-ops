import { SAVE_VERSION } from './state.js';

const STORAGE_KEY = 'idle-ops-save-v1';

export function serialize(state) {
  return JSON.stringify(state);
}

// Migrate old save shapes forward. v1 (phase-0 skeleton) lacked upgrades,
// insight and per-run tracking.
function migrateV1(state) {
  return {
    ...state,
    version: 2,
    runEarned: state.totalEarned ?? 0,
    upgrades: {},
    insight: 0,
    reboots: 0,
    lastSavedAt: null,
  };
}

export function deserialize(json) {
  let state = JSON.parse(json);
  if (state.version === 1) state = migrateV1(state);
  if (state.version !== SAVE_VERSION) {
    throw new Error(`unsupported save version: ${state.version}`);
  }
  state.owned ??= {};
  state.upgrades ??= {};
  // retention-pack fields default in — v2 saves predate them, no version bump:
  state.certs ??= {};
  state.autoPrompts ??= 0;
  return state;
}

// `storage` is injectable so Node tests can pass a Map-backed fake
// (globalThis.localStorage is undefined in plain Node).
export function save(state, storage = globalThis.localStorage) {
  storage?.setItem(STORAGE_KEY, serialize(state));
}

export function load(storage = globalThis.localStorage) {
  const raw = storage?.getItem(STORAGE_KEY);
  return raw ? deserialize(raw) : null;
}
