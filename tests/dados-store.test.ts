import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDados, normLinha, type DadosDb, type Linha } from '../src/dados/store';

type Call = [string, ...unknown[]];
function fakeDb(res: Record<string, { data?: unknown; error?: { message: string } | null }> = {}) {
  const calls: Call[] = [];
  const handlers: Record<string, (p: unknown) => void> = {};
  const builder = (alvo: string): any => {
    const b: any = {};
    for (const m of ['select', 'order', 'limit', 'eq']) b[m] = (...a: unknown[]) => { calls.push([m, alvo, ...a]); return b; };
    b.then = (ok: any, ko?: any) => Promise.resolve({ data: res[alvo]?.data ?? null, error: res[alvo]?.error ?? null }).then(ok, ko);
    return b;
  };
  const db = {
    from: (t: string) => { calls.push(['from', t]); return builder(t); },
    rpc: (fn: string, args: unknown) => { calls.push(['rpc', fn, args]); return builder('rpc:' + fn); },
    channel: (nome: string) => {
      calls.push(['channel', nome]);
      const ch: any = {
        on: (_ev: string, f: { table: string }, cb: (p: unknown) => void) => { handlers[f.table] = cb; calls.push(['on', f.table]); return ch; },
        subscribe: () => ch, unsubscribe: () => { calls.push(['unsubscribe', nome]); return Promise.resolve('ok'); },
      };
      return ch;
    },
  } as unknown as DadosDb;
  return { db, calls, emit: (t: string, p: unknown) => handlers[t]?.(p) };
}

const pub = { id: 7, criado: '2026-11-27T20:00:00Z', autor: 'u2', autor_nome: 'Kenji', modo: 'publica', revelada: false,
  rotulo: 'Iniciativa', expr: '1d20 + 12', total: 25,
  detalhe: { termos: [{ n: 1, d: 20, sinal: 1, dados: [13] }], mod: 12, vantagem: 'normal', d20: [13], natural: 13 } };
const sec = { id: 8, criado: '2026-11-27T20:01:00Z', autor: 'u1', autor_nome: 'Mestre', modo: 'mestre', revelada: false,
  rotulo: null, expr: null, total: null, detalhe: null };
const segredo = { id: 8, autor: 'u1', rotulo: 'Furtividade', expr: '1d20 + 3', total: 9,
  detalhe: { termos: [{ n: 1, d: 20, sinal: 1, dados: [6] }], mod: 3, vantagem: 'normal', d20: [6], natural: 6 } };

test('rolar chama a função com os parâmetros do banco', async () => {
  const { db, calls } = fakeDb({ 'rpc:rolar': { data: { id: 9, autor_nome: 'Kenji', modo: 'publica', rotulo: null, expr: '2d6 + 4', total: 11, detalhe: pub.detalhe } } });
  const l = await createDados(db).rolar({ termos: [{ n: 2, d: 6, sinal: 1 }], mod: 4 }, { modo: 'publica' });
  assert.deepEqual(calls.find(c => c[0] === 'rpc'), ['rpc', 'rolar',
    { p_termos: [{ n: 2, d: 6, sinal: 1 }], p_mod: 4, p_vantagem: 'normal', p_rotulo: null, p_modo: 'publica' }]);
  assert.equal(l.total, 11);
});
test('listar junta o segredo na linha de mesmo id, mais nova primeiro', async () => {
  const { db } = fakeDb({ rolagens: { data: [sec, pub] }, rolagens_segredo: { data: [segredo] } });
  const ls = await createDados(db).listar();
  assert.deepEqual(ls.map(l => l.id), [8, 7]);
  assert.equal(ls[0].total, 9);
  assert.equal(ls[0].rotulo, 'Furtividade');
  assert.equal(ls[0].modo, 'mestre');
});
test('normLinha de lixo vira linha válida', () => {
  const l = normLinha({});
  assert.equal(l.id, 0);
  assert.equal(l.total, null);
  assert.equal(l.detalhe, null);
  assert.equal(l.modo, 'publica');
  assert.equal(normLinha({ ...pub, detalhe: { termos: [], d20: ['<b>'] } }).detalhe!.d20, null);
  assert.equal(normLinha({ ...pub, detalhe: { termos: 'x' } }).detalhe, null);
});
test('erro da função vira exceção com a mensagem', async () => {
  const { db } = fakeDb({ 'rpc:rolar': { error: { message: 'no máximo 100 dados' } } });
  await assert.rejects(createDados(db).rolar({ termos: [{ n: 1, d: 6, sinal: 1 }], mod: 0 }, { modo: 'publica' }), /no máximo 100 dados/);
});
test('assinar junta linha e segredo que chegam separados, e avisa remoção', () => {
  const { db, calls, emit } = fakeDb();
  const vistas: Linha[] = [], removidas: number[] = [];
  const parar = createDados(db).assinar(l => vistas.push(l), id => removidas.push(id));
  const nomes = calls.filter(c => c[0] === 'channel').map(c => c[1]);
  assert.equal(new Set(nomes).size, 2);
  emit('rolagens', { eventType: 'INSERT', new: sec, old: {} });
  emit('rolagens_segredo', { eventType: 'INSERT', new: segredo, old: {} });
  assert.equal(vistas.at(-1)!.total, 9);
  assert.equal(vistas.at(-1)!.id, 8);
  emit('rolagens', { eventType: 'DELETE', new: {}, old: { id: 7 } });
  assert.deepEqual(removidas, [7]);
  parar();
  assert.equal(calls.filter(c => c[0] === 'unsubscribe').length, 2);
});
