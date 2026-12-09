import test from 'node:test';
import assert from 'node:assert/strict';

import { parseCommand, COMMANDS } from '../src/ui/commands.js';

test('parseCommand: slash commands parse with args', () => {
  assert.deepEqual(parseCommand('/help'), { cmd: 'help', arg: '' });
  assert.deepEqual(parseCommand('  /fleet  '), { cmd: 'fleet', arg: '' });
  assert.deepEqual(parseCommand('/retrain now please'), { cmd: 'retrain', arg: 'now please' });
  assert.deepEqual(parseCommand('/CLEAR'), { cmd: 'clear', arg: '' });
});

test('parseCommand: everything else is a game prompt', () => {
  assert.equal(parseCommand('deploy redis'), null);
  assert.equal(parseCommand('help'), null);           // no slash → a prompt
  assert.equal(parseCommand(''), null);
  assert.deepEqual(parseCommand('/'), { cmd: '', arg: '' }); // slash alone: unknown command
});

test('COMMANDS list is stable', () => {
  assert.deepEqual(COMMANDS, ['help', 'fleet', 'upgrades', 'stats', 'retrain', 'clear']);
});
