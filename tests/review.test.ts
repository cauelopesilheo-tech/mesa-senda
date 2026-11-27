import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeFicha, emptyFicha, DATABOOK } from '../src/ficha/types';
import { sheetHtml } from '../src/ficha/view';
import { parseDelta } from '../src/ficha/calc';

const X = '"><img src=x onerror=alert(1)>';
const mal: any = { ...emptyFicha(), nivel: X, br: X, rd: X, pt: X, ryo: X, maest: X, insp: [X, X], pv: [X, X], ch: [X, X],
  at: { FOR: X, AGI: X, CON: X, INT: X, PER: X, ESP: X }, db: { ...emptyFicha().db, [X]: 3, Ninjutsu: X },
  missoes: [X, X, X, X, X], pouch: [[X, X, X]], bonusPv: X, bonusCh: X };

test('XSS: nenhum valor da ficha vira HTML, em nenhuma aba, editando ou não', () => {
  for (const aba of ['c', 'j', 's', 'h', 'p'] as const) for (const podeEditar of [true, false]) {
    const h = sheetHtml(mal, { aba, podeEditar, avisoMax: { pv: 1 } });
    assert.ok(!h.includes('<img'), `${aba} ${podeEditar}`);
  }
});
test('databook só mostra as seis áreas fixas', () => {
  const h = sheetHtml(mal, { aba: 'c', podeEditar: true, avisoMax: {} });
  for (const d of DATABOOK) assert.ok(h.includes(`data-pip="db.${d}"`), d);
  assert.ok(!h.includes('onerror'));
});
test('normalizeFicha: objeto vazio vira a ficha vazia', () => assert.deepEqual(normalizeFicha({}), emptyFicha()));
test('normalizeFicha: lixo e null não quebram', () => {
  assert.deepEqual(normalizeFicha(null), emptyFicha());
  assert.deepEqual(normalizeFicha('x'), emptyFicha());
});
test('normalizeFicha: números viram números, chaves estranhas somem', () => {
  const f = normalizeFicha(mal);
  assert.equal(f.nivel, 1);
  assert.deepEqual(f.pv, [0, 0]);
  assert.equal(f.at.AGI, 0);
  assert.deepEqual(Object.keys(f.db), [...DATABOOK]);
  assert.equal(f.pouch[0][1], 0);
  assert.equal(typeof f.pouch[0][0], 'string');
});
test('normalizeFicha: inspiração e pips têm teto', () => {
  const f = normalizeFicha({ insp: [3, 1e9], maest: 99, db: { Ninjutsu: 40 } });
  assert.ok(f.insp[1] <= 10);
  assert.equal(f.maest, 5);
  assert.equal(f.db.Ninjutsu, 5);
});
test('normalizeFicha: números com fração viram inteiros', () => assert.equal(normalizeFicha({ rd: 2.7 }).rd, 2));
test('normalizeFicha: mantém uma ficha boa igual', () => {
  const b = { ...emptyFicha(), nome: 'Kenji', nivel: 4, pv: [10, 20] as [number, number], tecs: [{ n: 'a', m: 'b', c: [] }] };
  assert.deepEqual(normalizeFicha(JSON.parse(JSON.stringify(b))), b);
});
test('parseDelta aceita o sinal de menos tipográfico e o travessão', () => {
  assert.equal(parseDelta('−300'), -300);
  assert.equal(parseDelta('–40'), -40);
});
test('campo de dano não usa teclado só de números (sem "-" no iPhone)', () =>
  assert.ok(!sheetHtml(emptyFicha(), { aba: 'c', podeEditar: true, avisoMax: {} }).includes('inputmode="numeric"')));
test('aba Combate edita os outros bônus de PV e Chakra', () => {
  const h = sheetHtml(emptyFicha(), { aba: 'c', podeEditar: true, avisoMax: {} });
  assert.ok(h.includes('data-k="bonusPv"') && h.includes('data-k="bonusCh"'));
});
