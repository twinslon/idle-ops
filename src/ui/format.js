const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi'];

// Compact idle-game number formatting: 999, 1.00K, 12.5K, 134M, 2.00B, ...
export function formatNumber(n) {
  if (!isFinite(n)) return '∞';
  if (n < 1000) {
    return n < 10 ? String(Math.round(n * 10) / 10) : String(Math.floor(n));
  }
  let u = 0;
  while (n >= 1000 && u < UNITS.length - 1) { n /= 1000; u++; }
  const decimals = n < 10 ? 2 : n < 100 ? 1 : 0;
  return `${n.toFixed(decimals)}${UNITS[u]}`;
}

// "2h 13m", "4d 3h", "45s" — for the offline welcome-back modal.
export function formatDuration(ms) {
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m`;
  const d = Math.floor(h / 24);
  return `${d}d ${h % 24}h`;
}
