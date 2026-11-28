import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linhaHtml, textoAviso } from '../src/dados/view';
import type { Linha } from '../src/dados/store';

const base: Linha = { id: 7, criado: '', autor: 'u2', autorNome: 'Kenji', modo: 'publica', revelada: false, rotulo: 'Iniciativa',
  expr: '1d20 + 12', total: 17, detalhe: { termos: [{ n: 1, d: 20, sinal: 1, dados: [5] }], mod: 12, vantagem: 'normal', d20: [5], natural: 5 } };
const l = (o: Partial<Linha>): Linha => ({ ...base, ...o });
const eu = { souMestre: false, meuId: 'u9' };

test('segredo sem resultado: só "rolou em segredo"', () => {
  const h = linhaHtml(l({ modo: 'mestre', rotulo: null, expr: null, total: null, detalhe: null, autorNome: 'Mestre' }), eu);
  assert.match(h, /Mestre<\/b> rolou em segredo/);
  assert.ok(!h.includes('Iniciativa'));
});
test('mestre vê o segredo com cadeado e botão revelar', () => {
  const h = linhaHtml(l({ modo: 'mestre' }), { souMestre: true, meuId: 'u1' });
  assert.ok(h.includes('17'));
  assert.ok(h.includes('🔒'));
  assert.ok(h.includes('data-revelar="7"'));
});
test('revelada não tem botão', () => assert.ok(!linhaHtml(l({ modo: 'mestre', revelada: true }), { souMestre: true, meuId: 'u1' }).includes('data-revelar')));
test('20 natural e 1 natural em destaque', () => {
  assert.ok(linhaHtml(l({ detalhe: { ...base.detalhe!, natural: 20, d20: [20] } }), eu).includes('class="crit"'));
  assert.ok(linhaHtml(l({ detalhe: { ...base.detalhe!, natural: 1, d20: [1] } }), eu).includes('class="falha"'));
  assert.ok(!linhaHtml(l({}), eu).includes('class="crit"'));
});
test('dados aparecem e o d20 descartado vem riscado', () => {
  assert.ok(linhaHtml(l({ detalhe: { termos: [{ n: 2, d: 6, sinal: 1, dados: [4, 6] }], mod: 0, vantagem: 'normal', d20: null, natural: null } }), eu).includes('[4, 6]'));
  const h = linhaHtml(l({ detalhe: { ...base.detalhe!, vantagem: 'vantagem', d20: [3, 17], natural: 17, termos: [{ n: 1, d: 20, sinal: 1, dados: [17] }] } }), eu);
  assert.ok(h.includes('<s>3</s>'));
  assert.ok(h.includes('vantagem'));
});
test('nome e rótulo com HTML saem escapados', () => {
  const h = linhaHtml(l({ autorNome: '<img src=x onerror=alert(1)>', rotulo: '<b>x</b>' }), eu);
  assert.ok(!h.includes('<img'));
  assert.ok(!h.includes('<b>x'));
});
test('textoAviso', () => {
  assert.equal(textoAviso(l({}), 'u9'), 'Kenji · Iniciativa: 17');
  assert.equal(textoAviso(l({ modo: 'mestre', total: null, rotulo: null }), 'u9'), 'Kenji rolou em segredo');
  assert.equal(textoAviso(l({}), 'u2'), '');
  assert.equal(textoAviso(l({ rotulo: null }), 'u9'), 'Kenji · 1d20 + 12: 17');
});
