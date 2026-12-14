import assert from 'node:assert/strict';
import test from 'node:test';
import type { Move } from '../src/game/rules.ts';
import { cueForMove } from '../src/ui/session.ts';

test('normal movement, standard capture, private Quarry capture and Regalia claims have distinct cues', () => {
  const move: Move = { pawn: 'Priestess', from: 'innerN', to: 'innerNE', tile: 'Priestess', capture: null };
  assert.equal(cueForMove(move, 'Priestess'), 'move');
  assert.equal(cueForMove({ ...move, capture: 'Archer' }, 'Priestess'), 'quarry');
  assert.equal(cueForMove({ ...move, capture: 'Archer' }, null), 'capture');
  assert.equal(cueForMove({ ...move, capture: 'King' }, 'Priestess'), 'capture');
  assert.equal(cueForMove({ ...move, to: 'regalia' }, 'Priestess'), 'regalia');
});
