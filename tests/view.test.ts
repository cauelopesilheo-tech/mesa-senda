import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sheetHtml } from '../src/ficha/view';
import { esc } from '../src/ui/esc';
import { emptyFicha } from '../src/ficha/types';

const f = { ...emptyFicha(), nome: '<img src=x onerror=alert(1)>', nivel: 12, pv: [900, 1000] as [number, number] };
const html = (o: Partial<Parameters<typeof sheetHtml>[1]> = {}) =>
  sheetHtml(f, { aba: 'c', podeEditar: true, avisoMax: {}, ...o });

test('esc escapa os cinco caracteres', () => assert.equal(esc(`<a href="x">'&`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;'));
test('nome com HTML sai escapado', () => {
  const h = html();
  assert.ok(!h.includes('<img'));
  assert.ok(h.includes('&lt;img src=x onerror=alert(1)&gt;'));
});
test('só leitura não tem campos nem Aplicar', () => {
  for (const aba of ['c', 'j', 's', 'h', 'p'] as const) {
    const h = html({ aba, podeEditar: false });
    assert.ok(!/<input|<textarea|<select/.test(h), aba);
    assert.ok(!h.includes('Aplicar'), aba);
  }
});
test('abas na ordem certa', () => {
  const h = html();
  const pos = ['Combate', 'Jutsus', 'Shinobi', 'História', 'Hip-Pouch'].map(t => h.indexOf(`>${t}</button>`));
  assert.ok(pos.every(p => p > 0), String(pos));
  assert.deepEqual([...pos].sort((a, b) => a - b), pos);
});
test('aviso de máximo pela fórmula', () => assert.ok(html({ avisoMax: { pv: 1100 } }).includes('Fórmula dá 1.100')));
test('combate mostra deslocamento', () => assert.match(html(), /Deslocamento[\s\S]*?8 q · 12 m/));
