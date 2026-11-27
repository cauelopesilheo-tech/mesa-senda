import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hiddenItemsSeen } from '../src/diag/leak';

test('lista só os ocultos', () =>
  assert.deepEqual(hiddenItemsSeen([{ id: '1', visible: true, name: 'Itachi' }, { id: '2', visible: false, name: 'Haku' }]), ['Haku']));
test('sem nome usa o id', () => assert.deepEqual(hiddenItemsSeen([{ id: 'x9', visible: false }]), ['x9']));
test('nome vazio usa o id', () => assert.deepEqual(hiddenItemsSeen([{ id: 'x9', visible: false, name: '' }]), ['x9']));
test('cena vazia', () => assert.deepEqual(hiddenItemsSeen([]), []));
