import { test } from 'node:test';
import assert from 'node:assert/strict';
import lista from '../public/tecnicas.json';
import { matchTec, type Tec } from '../src/ficha/tecnicas';

const L = lista as Tec[];
const ok = (raw: string) => { const r = matchTec(raw, L); return r.ok ? r.tec[0] : null; };

test('a lista tem as 550 técnicas', () => assert.equal(L.length, 550));
test('nome exato', () => assert.equal(ok('Amaterasu'), 'Amaterasu'));
test('ignora o parêntese do masterizado', () => assert.equal(ok('Grande Bola de Fogo (Potente)'), 'Grande Bola de Fogo'));
test('tira o prefixo de grupo', () => assert.equal(ok('Katon: Grande Bola de Fogo'), 'Grande Bola de Fogo'));
test('grupo não é técnica', () => assert.equal(matchTec('Fundamentos', L).ok, false));
test('vazio não acha nada', () => {
  const r = matchTec('', L);
  assert.equal(r.ok, false);
  assert.deepEqual(r.ok ? [] : r.candidatas, []);
});
test('no máximo 6 candidatas', () => {
  const r = matchTec('Jutsu', L);
  assert.ok(!r.ok && r.candidatas.length <= 6);
});
