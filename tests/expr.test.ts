import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import lista from '../public/tecnicas.json';
import type { Tec } from '../src/ficha/tecnicas';
import { parseFichaDiscord } from '../src/ficha/parse';
import { parseExpr, formatExpr, autoRolagens, type Expr } from '../src/dados/expr';

const ok = (s: string) => { const r = parseExpr(s); assert.ok(!('erro' in r), `${s}: ${JSON.stringify(r)}`); return r as Expr; };
const ruim = (s: string) => { const r = parseExpr(s); assert.ok('erro' in r && r.erro.length > 3, s); };

test('2d6+4', () => assert.deepEqual(ok('2d6+4'), { termos: [{ n: 2, d: 6, sinal: 1 }], mod: 4 }));
test('espaços e dois termos', () => {
  const e = ok(' 1d20 + 3 - 1d4 ');
  assert.deepEqual(e.termos, [{ n: 1, d: 20, sinal: 1 }, { n: 1, d: 4, sinal: -1 }]);
  assert.equal(e.mod, 3);
});
test('d20 sem número vale 1d20', () => assert.deepEqual(ok('d20').termos, [{ n: 1, d: 20, sinal: 1 }]));
test('sinal de menos tipográfico', () => assert.equal(ok('1d20−2').mod, -2));
test('precisa de pelo menos um dado', () => ruim('5'));
test('expressões ruins são recusadas', () => {
  for (const s of ['', 'abc', '1d20+', '2d6++3', 'd0', '1d1', '1d1001', '101d6', '60d6+60d6', '1d20+1001',
    Array.from({ length: 11 }, () => '1d4').join('+')]) ruim(s);
});
test('formatExpr', () => assert.equal(formatExpr(ok('2d6-1d4+2')), '2d6 − 1d4 + 2'));
test('formatExpr sem modificador', () => assert.equal(formatExpr(ok('1d20')), '1d20'));

const itachi = parseFichaDiscord(readFileSync('tests/fixtures/itachi.txt', 'utf8'), lista as Tec[]);
test('autoRolagens do Itachi', () => {
  const r = autoRolagens(itachi);
  assert.deepEqual(r.map(x => x.rotulo), ['Iniciativa', 'Esquiva', 'Bloqueio', 'Teste de FOR', 'Teste de AGI', 'Teste de CON',
    'Teste de INT', 'Teste de PER', 'Teste de ESP', 'TR de AGI', 'TR de CON', 'TR de ESP']);
  assert.deepEqual(r[0].expr, { termos: [{ n: 1, d: 20, sinal: 1 }], mod: 12 });
  assert.equal(r[11].expr.mod, 19);
  assert.equal(r[2].expr.mod, 8);
});
