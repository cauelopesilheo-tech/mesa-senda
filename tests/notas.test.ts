import { test } from 'node:test';
import assert from 'node:assert/strict';
import { notaHtml, normNota } from '../src/notas/view';
import { createNotas, type NotasDb } from '../src/notas/store';

const n = { id: 'n1', titulo: '<img src=x onerror=alert(1)>', corpo: '<script>x</script>', visivel: false, atualizada: '' };

test('notaHtml escapa título e texto', () => {
  for (const m of [true, false]) {
    const h = notaHtml(n, m);
    assert.ok(!h.includes('<img') && !h.includes('<script'), String(m));
  }
});
test('mestre tem a chave de mostrar e o jogador não', () => {
  assert.ok(notaHtml(n, true).includes('data-vis="n1"'));
  assert.ok(!notaHtml(n, false).includes('data-vis'));
  assert.ok(!notaHtml(n, false).includes('<textarea'));
});
test('normNota de lixo', () => assert.deepEqual(normNota({ id: 5 }), { id: '', titulo: '', corpo: '', visivel: false, atualizada: '' }));

test('salvar sem id insere e com id atualiza só os campos editáveis', async () => {
  const calls: unknown[][] = [];
  const b = (): any => {
    const o: any = {};
    for (const m of ['select', 'insert', 'update', 'delete', 'eq', 'order', 'single']) o[m] = (...a: unknown[]) => { calls.push([m, ...a]); return o; };
    o.then = (ok: any) => Promise.resolve({ data: { ...n, id: 'n9' }, error: null }).then(ok);
    return o;
  };
  const db = { from: () => b(), channel: () => ({}) } as unknown as NotasDb;
  const s = createNotas(db);
  await s.salvar({ titulo: 'A' });
  assert.ok(calls.some(c => c[0] === 'insert'));
  calls.length = 0;
  await s.salvar({ id: 'n1', titulo: 'A', corpo: 'B', visivel: true, atualizada: 'x' } as any);
  const up = calls.find(c => c[0] === 'update')!;
  assert.deepEqual(Object.keys(up[1] as object).sort(), ['corpo', 'titulo', 'visivel']);
});
