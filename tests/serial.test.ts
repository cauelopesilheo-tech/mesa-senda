import { test } from 'node:test';
import assert from 'node:assert/strict';
import { umPorVez } from '../src/ficha/serial';

test('umPorVez: nunca roda duas vezes ao mesmo tempo e junta os pedidos do meio', async () => {
  let rodando = 0, maximo = 0, vezes = 0;
  const f = umPorVez(async () => { rodando++; vezes++; maximo = Math.max(maximo, rodando); await new Promise(r => setTimeout(r, 10)); rodando--; });
  await Promise.all([f(), f(), f(), f()]);
  assert.equal(maximo, 1);
  assert.equal(vezes, 2);
});
test('umPorVez: um erro não trava os próximos', async () => {
  let n = 0;
  const f = umPorVez(async () => { n++; if (n === 1) throw new Error('x'); });
  await f().catch(() => {});
  await f();
  assert.equal(n, 2);
});
