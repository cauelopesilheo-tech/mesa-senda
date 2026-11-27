import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barGeometry } from '../src/ficha/bar-geometry';

test('metade da vida, metade da barra', () => assert.equal(barGeometry([500, 1000], 100).fill, 50));
test('sem vida, barra vazia', () => assert.equal(barGeometry([0, 1000], 100).fill, 0));
test('acima do máximo, barra cheia', () => assert.equal(barGeometry([1200, 1000], 100).fill, 100));
test('máximo zero não divide por zero', () => assert.equal(barGeometry([10, 0], 100).fill, 0));
test('cor e largura', () => {
  const g = barGeometry([500, 1000], 140);
  assert.equal(g.color, '#b9411f');
  assert.equal(g.width, 140);
});
