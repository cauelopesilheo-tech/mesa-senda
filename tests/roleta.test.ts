import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarItem, anguloFinal, podeGirar, giroValido, lerRoleta, CORES } from '../src/roleta/logic';

test('validarItem', () => {
  assert.equal(validarItem('', []), 'Escreva um item primeiro');
  assert.equal(validarItem('   ', ['a']), 'Escreva um item primeiro');
  assert.equal(validarItem('x', Array.from({ length: 12 }, (_, i) => String(i))), 'Máximo de 12 itens');
  assert.equal(validarItem('a'.repeat(41), []), 'Até 40 caracteres');
  assert.equal(validarItem('Kunai', ['Faca']), null);
});
test('anguloFinal para a fatia k embaixo do ponteiro', () => {
  assert.equal(anguloFinal(0, 4, 0, 4) % 360, 315);
  assert.equal(anguloFinal(2, 4, 0, 4) % 360, 135);
  for (const atual of [0, 100, 725, 3000]) {
    const a = anguloFinal(1, 3, atual, 3);
    assert.ok(a > atual + 3 * 360 - 1, `${a} > ${atual}`);
    assert.equal(((a % 360) + 360) % 360, 360 - (1.5 / 3) * 360);
  }
});
test('podeGirar', () => {
  assert.equal(podeGirar('GM', 'p1', []), true);
  assert.equal(podeGirar('PLAYER', 'p1', ['p1']), true);
  assert.equal(podeGirar('PLAYER', 'p2', ['p1']), false);
});
test('giroValido', () => {
  const itens = ['Faca', 'Avião', 'Bomba'];
  assert.equal(giroValido({ k: 1, itens, voltas: 4 }, itens), true);
  assert.equal(giroValido({ k: 3, itens, voltas: 4 }, itens), false);
  assert.equal(giroValido({ k: -1, itens, voltas: 4 }, itens), false);
  assert.equal(giroValido({ k: 1.5, itens, voltas: 4 }, itens), false);
  assert.equal(giroValido({ k: 1, itens: ['Faca', 'Avião', 'Outra'], voltas: 4 }, itens), false);
  assert.equal(giroValido({ k: 1, itens, voltas: 2 }, itens), false);
  assert.equal(giroValido({ k: 1, itens, voltas: 9 }, itens), false);
  assert.equal(giroValido('oi', itens), false);
  assert.equal(giroValido(null, itens), false);
});
test('lerRoleta: metadata ruim vira o padrão', () => {
  assert.deepEqual(lerRoleta(undefined), { itens: ['Faca', 'Avião de papel', 'Papel-bomba'], liberados: [] });
  assert.deepEqual(lerRoleta({ itens: ['a', 5, 'b'], liberados: 'x' }), { itens: ['a', 'b'], liberados: [] });
  assert.equal(lerRoleta({ itens: Array.from({ length: 20 }, (_, i) => 'i' + i), liberados: [] }).itens.length, 12);
  assert.ok(CORES.length >= 6);
});
