import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveTec, podeImportar } from '../src/ficha/import-view';
import { emptyFicha, type Ficha } from '../src/ficha/types';

const base = (): Ficha => ({ ...emptyFicha(), tecs: [
  { n: 'Bola Fogo', m: null, c: ['Grande Bola de Fogo', 'Bola de Fogo da Fênix'] },
  { n: 'Fundamentos', m: null, c: [] },
] });

test('escolher uma candidata grava m', () => {
  const f = resolveTec(base(), 'Bola Fogo', 'Grande Bola de Fogo');
  assert.equal(f.tecs[0].m, 'Grande Bola de Fogo');
  assert.equal(f.tecs.length, 2);
});
test('__ignorar tira a técnica da lista', () => {
  const f = resolveTec(base(), 'Fundamentos', '__ignorar');
  assert.deepEqual(f.tecs.map(t => t.n), ['Bola Fogo']);
});
test('nome que não está na ficha não muda nada', () => {
  const b = base();
  assert.deepEqual(resolveTec(b, 'Rasengan', 'Rasengan'), b);
});
test('não muda a ficha original', () => {
  const b = base();
  resolveTec(b, 'Bola Fogo', 'Grande Bola de Fogo');
  assert.equal(b.tecs[0].m, null);
});
test('texto sem o campo Nome não importa', () => {
  assert.equal(podeImportar(''), false);
  assert.equal(podeImportar('oi tudo bem'), false);
  assert.equal(podeImportar('⟨ 忍 ⟩ 𝖭𝗈𝗆𝖾 : Itachi'), true);
});
