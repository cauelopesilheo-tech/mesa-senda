import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeRemoto, decidirRedesenho, mountFichas } from '../src/ficha/view';
import { emptyFicha, type Ficha } from '../src/ficha/types';
import type { Row, Store } from '../src/ficha/store';

const fic = (o: Partial<Ficha>): Ficha => ({ ...emptyFicha(), ...o });

test('mergeRemoto: o que eu editei fica, o resto vem do banco, PV/Chakra atuais sempre do banco', () => {
  const local = fic({ nome: 'Kenji', rd: 5, txt: { ...emptyFicha().txt, hist: 'digitando…' }, pv: [100, 100] });
  const remoto = fic({ nome: 'Kenji', rd: 20, txt: { ...emptyFicha().txt, hist: 'velho' }, pv: [70, 100] });
  const m = mergeRemoto(local, remoto, new Set(['txt']));
  assert.equal(m.txt.hist, 'digitando…');
  assert.equal(m.rd, 20);
  assert.deepEqual(m.pv, [70, 100]);
});
test('decidirRedesenho', () => {
  assert.equal(decidirRedesenho({ aberta: 'a', id: 'b', digitando: false }), 'nada');
  assert.equal(decidirRedesenho({ aberta: 'a', id: 'a', digitando: true }), 'vitais');
  assert.equal(decidirRedesenho({ aberta: 'a', id: 'a', digitando: false }), 'tudo');
  assert.equal(decidirRedesenho({ aberta: null, id: 'b', digitando: true }), 'adiar');
  assert.equal(decidirRedesenho({ aberta: null, id: 'b', digitando: false }), 'tudo');
});

function fakeEl() {
  const el: any = { innerHTML: '', escritas: 0, querySelector: () => null, addEventListener() {}, removeEventListener() {}, contains: () => false };
  let html = '';
  Object.defineProperty(el, 'innerHTML', { get: () => html, set: v => { html = v; el.escritas++; } });
  return el;
}
test('depois de destroy, a lista que chega tarde não escreve no painel', async () => {
  (globalThis as any).document = { activeElement: null };
  let soltar!: (r: Row[]) => void;
  const store = {
    list: () => new Promise<Row[]>(r => { soltar = r; }), subscribe: () => () => {},
    save: async (r: Row) => r, vital: async () => ({ atual: 0, max: 0, aplicado: 0 }), setToken: async () => {}, remove: async () => {},
  } as unknown as Store;
  const el = fakeEl();
  const p = mountFichas(el, { role: 'gm', userId: 'u', store });
  const antes = el.escritas;
  p.destroy();
  soltar([{ id: 'f1', owner: 'u', is_npc: false, token_id: null, data: emptyFicha() }]);
  await new Promise(r => setTimeout(r, 0));
  assert.equal(el.escritas, antes);
});
