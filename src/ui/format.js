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
