import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, type DbLike, type Row } from '../src/ficha/store';
import { emptyFicha } from '../src/ficha/types';

type Call = [string, ...unknown[]];
function fakeDb(result: { data?: unknown; error?: { message: string } | null } = {}) {
  const calls: Call[] = [];
  const res = { data: result.data ?? null, error: result.error ?? null };
  const builder = (): any => {
    const b: any = {};
    for (const m of ['select', 'insert', 'update', 'delete', 'eq', 'order', 'single']) b[m] = (...a: unknown[]) => { calls.push([m, ...a]); return b; };
    b.then = (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(res).then(ok, ko);
    return b;
  };
  let handler: ((p: unknown) => void) | null = null;
  const channel: any = {
    on: (...a: unknown[]) => { calls.push(['on', a[0], a[1]]); handler = a[2] as (p: unknown) => void; return channel; },
    subscribe: () => { calls.push(['subscribe']); return channel; },
    unsubscribe: () => { calls.push(['unsubscribe']); return Promise.resolve('ok'); },
  };
  const db: DbLike = {
    from: (t: string) => { calls.push(['from', t]); return builder(); },
    rpc: (fn: string, args: unknown) => { calls.push(['rpc', fn, args]); return builder(); },
    channel: (name: string) => { calls.push(['channel', name]); return channel; },
  } as unknown as DbLike;
  return { db, calls, emit: (p: unknown) => handler?.(p) };
}

const row = (o: Partial<Row> = {}): Omit<Row, 'id'> & { id?: string } =>
  ({ owner: 'u1', is_npc: false, token_id: null, data: emptyFicha(), ...o });

test('save sem id insere', async () => {
  const { db, calls } = fakeDb({ data: { id: 'f1', ...row() } });
  const r = await createStore(db).save(row());
  assert.equal(r.id, 'f1');
  assert.ok(calls.some(c => c[0] === 'insert'));
  assert.ok(!calls.some(c => c[0] === 'update'));
});
test('save com id atualiza só data', async () => {
  const { db, calls } = fakeDb({ data: { id: 'f1', ...row() } });
  await createStore(db).save(row({ id: 'f1', token_id: 't9', owner: 'outro', is_npc: true }));
  const up = calls.find(c => c[0] === 'update')!;
  assert.deepEqual(Object.keys(up[1] as object).sort(), ['data']);
  assert.deepEqual(calls.find(c => c[0] === 'eq'), ['eq', 'id', 'f1']);
});
test('vital chama apply_vital', async () => {
  const { db, calls } = fakeDb({ data: { atual: 70, max: 100, aplicado: -30 } });
  const r = await createStore(db).vital('f1', 'pv', -50, true);
  assert.deepEqual(r, { atual: 70, max: 100, aplicado: -30 });
  assert.deepEqual(calls.find(c => c[0] === 'rpc'), ['rpc', 'apply_vital', { p_id: 'f1', p_kind: 'pv', p_delta: -50, p_use_rd: true }]);
});
test('erro do banco vira exceção com a mensagem dele', async () => {
  const { db } = fakeDb({ error: { message: 'sem permissão para editar esta ficha' } });
  await assert.rejects(createStore(db).vital('f1', 'pv', -1, false), /sem permissão para editar esta ficha/);
  await assert.rejects(createStore(db).list(), /sem permissão/);
});
test('subscribe escuta public.fichas e cancela', () => {
  const { db, calls, emit } = fakeDb();
  const vistos: [string, boolean][] = [];
  const parar = createStore(db).subscribe((r, removida) => vistos.push([r.id, !!removida]));
  const on = calls.find(c => c[0] === 'on')!;
  assert.equal(on[1], 'postgres_changes');
  assert.deepEqual(on[2], { event: '*', schema: 'public', table: 'fichas' });
  emit({ eventType: 'UPDATE', new: { id: 'f1', ...row() }, old: {} });
  emit({ eventType: 'DELETE', new: {}, old: { id: 'f2' } });
  assert.deepEqual(vistos, [['f1', false], ['f2', true]]);
  parar();
  assert.ok(calls.some(c => c[0] === 'unsubscribe'));
});
test('duas assinaturas usam canais diferentes', () => {
  const { db, calls } = fakeDb();
  const s = createStore(db);
  s.subscribe(() => {}); s.subscribe(() => {});
  const nomes = calls.filter(c => c[0] === 'channel').map(c => c[1]);
  assert.equal(new Set(nomes).size, 2);
});
test('list normaliza ficha malformada vinda do banco', async () => {
  const { db } = fakeDb({ data: [{ id: 'f1', owner: 'u', is_npc: false, token_id: null, data: { pv: 'x' } }] });
  const [r] = await createStore(db).list();
  assert.deepEqual(r.data.pv, [0, 0]);
  assert.equal(r.data.nivel, 1);
});
test('subscribe normaliza também', () => {
  const { db, emit } = fakeDb();
  let visto: Row | null = null;
  createStore(db).subscribe(r => { visto = r; });
  emit({ eventType: 'INSERT', new: { id: 'f9', owner: null, is_npc: true, token_id: null, data: {} }, old: {} });
  assert.deepEqual(visto!.data, emptyFicha());
});
test('save com id não manda token_id (só o mestre liga token, por função)', async () => {
  const { db, calls } = fakeDb({ data: { id: 'f1', ...row() } });
  await createStore(db).save(row({ id: 'f1', token_id: 't9' }));
  assert.deepEqual(Object.keys(calls.find(c => c[0] === 'update')![1] as object), ['data']);
});
test('setToken chama set_ficha_token', async () => {
  const { db, calls } = fakeDb({ data: null });
  await createStore(db).setToken('f1', 'tk');
  assert.deepEqual(calls.find(c => c[0] === 'rpc'), ['rpc', 'set_ficha_token', { p_id: 'f1', p_token: 'tk' }]);
});
test('remove apaga pelo id', async () => {
  const { db, calls } = fakeDb({ data: null });
  await createStore(db).remove('f1');
  assert.ok(calls.some(c => c[0] === 'delete'));
  assert.deepEqual(calls.find(c => c[0] === 'eq'), ['eq', 'id', 'f1']);
});
