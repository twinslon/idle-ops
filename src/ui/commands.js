// Slash-command parsing for the terminal UI. Pure — unit-tested.
// Returns { cmd, arg } for "/cmd arg…" or null when the text is a game prompt.

export const COMMANDS = ['help', 'fleet', 'upgrades', 'stats', 'retrain', 'clear'];

export function parseCommand(text) {
  const trimmed = String(text).trim();
  if (!trimmed.startsWith('/')) return null;
  const [cmd, ...rest] = trimmed.slice(1).split(/\s+/);
  return { cmd: cmd.toLowerCase(), arg: rest.join(' ') };
}
