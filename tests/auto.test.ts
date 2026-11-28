import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escolherFicha } from '../src/dados/auto-view';
import { sheetHtml } from '../src/ficha/view';
import { emptyFicha } from '../src/ficha/types';
import type { Row } from '../src/ficha/store';

const row = (id: string, owner: string | null, nome = id): Row => ({ id, owner, is_npc: owner === null, token_id: null, data: { ...emptyFicha(), nome } });
const rows = [row('a', 'u1'), row('b', 'u2', 'Kenji'), row('c', 'u2', 'Kenji 2'), row('z', null, 'Zabuza')];

test('jogador: a primeira ficha dele', () => assert.equal(escolherFicha(rows, { role: 'player', userId: 'u2' })?.id, 'b'));
test('jogador sem ficha: null', () => assert.equal(escolherFicha(rows, { role: 'player', userId: 'u9' }), null));
test('mestre com ficha aberta: a aberta', () => assert.equal(escolherFicha(rows, { role: 'gm', userId: 'u0', abertaId: 'z' })?.id, 'z'));
test('mestre sem escolha: null', () => assert.equal(escolherFicha(rows, { role: 'gm', userId: 'u0' }), null));
test('ficha rolável tem ▶ nos atributos', () =>
  assert.ok(sheetHtml(emptyFicha(), { aba: 'c', podeEditar: true, rolavel: true, avisoMax: {} }).includes('data-rolar="AGI"')));
test('só leitura não rola', () =>
  assert.ok(!sheetHtml(emptyFicha(), { aba: 'c', podeEditar: false, rolavel: true, avisoMax: {} }).includes('data-rolar')));
