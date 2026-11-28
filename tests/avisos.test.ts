import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deveAvisar, criarAvisador } from '../src/dados/view';
import type { Linha } from '../src/dados/store';

const l = (o: Partial<Linha>): Linha => ({ id: 1, criado: '', autor: 'u2', autorNome: 'Kenji', modo: 'publica', revelada: false,
  rotulo: 'Iniciativa', expr: '1d20', total: 17, detalhe: null, ...o });
const espera = (ms: number) => new Promise(r => setTimeout(r, ms));

test('deveAvisar', () => {
  assert.equal(deveAvisar(l({}), { meuId: 'u9', painelAberto: true }), false);
  assert.equal(deveAvisar(l({}), { meuId: 'u2', painelAberto: false }), false);
  assert.equal(deveAvisar(l({}), { meuId: 'u9', painelAberto: false }), true);
});
test('avisador: um aviso por rolagem', async () => {
  const vistos: string[] = [];
  const avisar = criarAvisador({ meuId: 'u9', painelAberto: () => false, mostrar: t => vistos.push(t), esperaMs: 15 });
  avisar(l({}));
  avisar(l({ revelada: true }));
  await espera(30);
  assert.deepEqual(vistos, ['Kenji · Iniciativa: 17']);
});
test('avisador: espera o segredo chegar antes de avisar', async () => {
  const vistos: string[] = [];
  const avisar = criarAvisador({ meuId: 'u1', painelAberto: () => false, mostrar: t => vistos.push(t), esperaMs: 15 });
  avisar(l({ id: 2, modo: 'mestre', total: null, rotulo: null }));
  avisar(l({ id: 2, modo: 'mestre', total: 9, rotulo: 'Percepção' }));
  await espera(30);
  assert.deepEqual(vistos, ['Kenji · Percepção: 9']);
});
test('avisador: segredo que não chega vira "rolou em segredo"', async () => {
  const vistos: string[] = [];
  const avisar = criarAvisador({ meuId: 'u3', painelAberto: () => false, mostrar: t => vistos.push(t), esperaMs: 15 });
  avisar(l({ id: 3, modo: 'mestre', total: null, rotulo: null }));
  await espera(30);
  assert.deepEqual(vistos, ['Kenji rolou em segredo']);
});
test('avisador: painel aberto ou rolagem minha não avisa', async () => {
  const vistos: string[] = [];
  let aberto = true;
  const avisar = criarAvisador({ meuId: 'u2', painelAberto: () => aberto, mostrar: t => vistos.push(t), esperaMs: 5 });
  avisar(l({ id: 4, autor: 'u7' }));
  aberto = false;
  avisar(l({ id: 5 }));
  await espera(20);
  assert.deepEqual(vistos, []);
});
