import test from 'node:test';
import assert from 'node:assert/strict';
import { clock } from '../src/ui/view-strategy.js';

test('Uhrzeit im Strategie-Diagramm: nie 60 Sekunden', () => {
  assert.equal(clock(0), '0:00');
  assert.equal(clock(59.4), '0:59');
  assert.equal(clock(59.6), '1:00');
  assert.equal(clock(119.7), '2:00');
  assert.equal(clock(125), '2:05');
});
