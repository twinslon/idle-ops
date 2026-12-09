import { SAVE_VERSION } from './state.js';

const STORAGE_KEY = 'idle-ops-save-v1';

export function serialize(state) {
  return JSON.stringify(state);
}

export function deserialize(json) {
  const state = JSON.parse(json);
  if (state.version !== SAVE_VERSION) {
    throw new Error(`unsupported save version: ${state.version}`);
  }
  state.owned ??= {};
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
