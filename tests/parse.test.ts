import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import lista from '../public/tecnicas.json';
import type { Tec } from '../src/ficha/tecnicas';
import { parseFichaDiscord } from '../src/ficha/parse';
import { emptyFicha } from '../src/ficha/types';

const raw = readFileSync('tests/fixtures/itachi.txt', 'utf8');
const f = parseFichaDiscord(raw, lista as Tec[]);

test('cabeçalho do Itachi', () => {
  assert.equal(f.nome, 'Itachi Uchiha');
  assert.equal(f.nivel, 18);
  assert.equal(f.rank, 'S');
  assert.equal(f.br, 5);
});
test('status vitais com ponto de milhar', () => {
  assert.deepEqual(f.pv, [1760, 1760]);
  assert.deepEqual(f.ch, [2850, 2850]);
});
test('atributos', () => assert.deepEqual(f.at, { FOR: 4, AGI: 12, CON: 8, INT: 11, PER: 12, ESP: 14 }));
test('databook e naturezas', () => {
  assert.equal(f.db.Genjutsu, 5);
  assert.equal(f.nat[0], 'Katon');
  assert.equal(f.nat[1], 'Suiton');
  assert.equal(f.maest, 2);
});
test('faixa de chakra pelo clã', () => assert.equal(f.faixa, 'Alto'));
test('jutsus masterizados', () => {
  assert.equal(f.masters.length, 6);
  assert.deepEqual(f.masters[0], { n: 'Tsukuyomi', tipo: 'Preciso' });
});
test('pelo menos 13 de 15 técnicas achadas nos livros', () => {
  assert.equal(f.tecs.length, 15);
  assert.ok(f.tecs.filter(t => t.m).length >= 13);
});
test('ligações', () => assert.ok(f.txt.lig.includes('Kisame Hoshigaki')));

const modeloVazio = raw.normalize("NFKC")
  .replace(/: Itachi Uchiha/, ': ').replace(/: 18 \/ S/, ': — / —').replace(/: 1\.760 \/ 1\.760/, ': 0 / 0')
  .replace(/\(FOR\) : 4/, '(FOR) : —');
test('modelo com — e 0 não quebra', () => {
  const v = parseFichaDiscord(modeloVazio, lista as Tec[]);
  assert.equal(v.nivel, 1);
  assert.equal(v.at.FOR, 0);
  assert.equal(v.nome, '');
});
test('texto sem campos dá a ficha vazia', () => assert.deepEqual(parseFichaDiscord('oi, tudo bem?', lista as Tec[]), emptyFicha()));
