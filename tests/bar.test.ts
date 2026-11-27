import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toggle, PANELS } from '../src/ui/bar';

test('clicar no painel aberto fecha', () => assert.equal(toggle('dados', 'dados'), null));
test('clicar em outro troca', () => assert.equal(toggle('dados', 'roleta'), 'roleta'));
test('com nada aberto, abre o clicado', () => assert.equal(toggle(null, 'fichas'), 'fichas'));
test('ordem da barra', () => assert.deepEqual([...PANELS], ['fichas', 'notas', 'auto', 'roleta', 'dados', 'recursos', 'diag']));
