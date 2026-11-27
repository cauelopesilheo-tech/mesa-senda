import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyFicha, type Ficha } from '../src/ficha/types';
import { maxes, parseDelta } from '../src/ficha/calc';

const ficha = (o: Partial<Ficha>): Ficha => ({ ...emptyFicha(), ...o });
const itachi = ficha({ nivel: 18, faixa: 'Alto', talentos: 'Selos de Mão · Reserva Ampla', at: { FOR: 4, AGI: 12, CON: 8, INT: 11, PER: 12, ESP: 14 } });

test('Itachi: PV 1.760 e Chakra 2.850', () => { const m = maxes(itachi); assert.equal(m.pv, 1760); assert.equal(m.ch, 2850); });
test('nível 12, CON 7, Comum, sem talentos: PV 1.100', () =>
  assert.equal(maxes(ficha({ nivel: 12, at: { ...emptyFicha().at, CON: 7 } })).pv, 1100));
test('Corpo de Ferro soma 20 por nível no PV', () => {
  const base = ficha({ nivel: 5, at: { ...emptyFicha().at, CON: 6 } });
  assert.equal(maxes({ ...base, talentos: 'Corpo de Ferro' }).pv - maxes(base).pv, 100);
});
test('bônus de chakra à mão soma', () => {
  const base = ficha({ nivel: 3 });
  assert.equal(maxes({ ...base, bonusCh: 50 }).ch - maxes(base).ch, 50);
});
test('parseDelta aceita sinal e ponto de milhar', () => {
  assert.equal(parseDelta('-300'), -300);
  assert.equal(parseDelta('+1.200'), 1200);
  assert.equal(parseDelta(' - 5 '), -5);
});
test('parseDelta recusa sem sinal, texto e vazio', () => {
  assert.equal(parseDelta('300'), null);
  assert.equal(parseDelta('abc'), null);
  assert.equal(parseDelta(''), null);
});
