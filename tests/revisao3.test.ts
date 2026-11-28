import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normLinha, type Linha, type Dados } from '../src/dados/store';
import { linhaHtml, mountDados } from '../src/dados/view';
import { aplicarGiro } from '../src/roleta/logic';
import { painelVisivel } from '../src/ui/bar';
import { createNotas, type NotasDb } from '../src/notas/store';
import { mountNotas } from '../src/notas/view';
import { mountAuto, criarEstadoAuto, resultadoTexto } from '../src/dados/auto-view';
import { criarRedesenho } from '../src/ui/redesenho';
import { emptyFicha } from '../src/ficha/types';
import type { Store } from '../src/ficha/store';

const espera = (ms = 0) => new Promise(r => setTimeout(r, ms));
function fakeEl(nos: Record<string, any> = {}) {
  let html = '';
  const el: any = { escritas: 0, addEventListener() {}, removeEventListener() {}, contains: (x: unknown) => x === el.foco, querySelector: (q: string) => nos[q] ?? null };
  Object.defineProperty(el, 'innerHTML', { get: () => html, set: v => { html = v; el.escritas++; } });
  return el;
}
(globalThis as any).document = { activeElement: null };
(globalThis as any).CSS = { escape: (s: string) => s };

const base: Linha = { id: 1, criado: '', autor: 'u2', autorNome: 'Mestre', autorMestre: false, modo: 'publica', revelada: false,
  rotulo: 'Dano', expr: '1d20', total: 12, detalhe: null };

test('autor_mestre vem do banco e só ele ganha o selo de mestre', () => {
  assert.equal(normLinha({ autor_mestre: true }).autorMestre, true);
  assert.equal(normLinha({}).autorMestre, false);
  assert.ok(!linhaHtml(base, { souMestre: false, meuId: 'u9' }).includes('selo-mestre'));
  assert.ok(linhaHtml({ ...base, autorMestre: true }, { souMestre: false, meuId: 'u9' }).includes('selo-mestre'));
  assert.ok(linhaHtml({ ...base, autorMestre: true, total: null }, { souMestre: false, meuId: 'u9' }).includes('selo-mestre'));
});

test('aplicarGiro força o navegador a calcular o estilo antes de girar', () => {
  const ordem: string[] = [];
  const svg: any = { style: {}, getBoundingClientRect: () => { ordem.push('reflow'); return {}; } };
  Object.defineProperty(svg.style, 'transform', { set: v => ordem.push('transform:' + v), get: () => '' });
  aplicarGiro(svg, 1500, 3400);
  assert.deepEqual(ordem, ['reflow', 'transform:rotate(1500deg)']);
  assert.match(svg.style.transition, /3400ms/);
});

test('painelVisivel exige o painel aberto no Owlbear', () => {
  assert.equal(painelVisivel('dados', true, 'dados'), true);
  assert.equal(painelVisivel('dados', false, 'dados'), false);
  assert.equal(painelVisivel('roleta', true, 'dados'), false);
});

test('notas: salvar e apagar avisam a mudança', async () => {
  let avisos = 0;
  const b = (): any => { const o: any = {}; for (const m of ['select', 'insert', 'update', 'delete', 'eq', 'order', 'single']) o[m] = () => o;
    o.then = (ok: any) => Promise.resolve({ data: { id: 'n1', titulo: 'a' }, error: null }).then(ok); return o; };
  const s = createNotas({ from: () => b(), channel: () => ({}) } as unknown as NotasDb, { aoMudar: () => { avisos++; } });
  await s.salvar({ titulo: 'a' });
  await s.apagar('n1');
  assert.equal(avisos, 2);
});
test('notas: o jogador relê a lista quando o mestre avisa', async () => {
  let listas = 0, ouvinte: (() => void) | null = null;
  const notas: any = { listar: async () => { listas++; return []; }, assinar: () => () => {}, salvar: async () => ({}), apagar: async () => {} };
  mountNotas(fakeEl(), { role: 'player', notas, ouvirMudanca: cb => { ouvinte = cb; return () => {}; } });
  await espera();
  const antes = listas;
  ouvinte!();
  await espera();
  assert.equal(listas, antes + 1);
});

test('rolagem automática guarda ficha, vantagem e modificador entre aberturas', async () => {
  const estado = criarEstadoAuto();
  estado.abertaId = 'z'; estado.vant = 'vantagem'; estado.extra = 2;
  const fichas = { list: async () => [{ id: 'z', owner: null, is_npc: true, token_id: null, data: { ...emptyFicha(), nome: 'Zabuza' } }],
    subscribe: () => () => {} } as unknown as Store;
  const el = fakeEl();
  mountAuto(el, { role: 'gm', userId: 'u1', fichas, rolar: async () => base }, estado);
  await espera();
  assert.match(el.innerHTML, /value="z" selected/);
  assert.match(el.innerHTML, /value="vantagem" selected/);
  assert.match(el.innerHTML, /data-extra value="2"/);
});
test('resultadoTexto', () => {
  assert.equal(resultadoTexto({ ...base, rotulo: 'Zabuza · Iniciativa', total: 17 }), 'Zabuza · Iniciativa: 17');
  assert.equal(resultadoTexto({ ...base, modo: 'mestre', total: 9 }), 'Dano: 9 🔒');
});

test('criarRedesenho adia enquanto alguém digita dentro do painel', () => {
  let renders = 0;
  const el: any = { contains: (x: unknown) => x === campo, addEventListener: (_: string, f: () => void) => { el.sair = f; } };
  const campo = { tagName: 'INPUT', type: 'text' };
  const pedir = criarRedesenho(el, () => renders++);
  (globalThis as any).document.activeElement = campo;
  pedir();
  assert.equal(renders, 0);
  (globalThis as any).document.activeElement = null;
  el.sair();
  return espera().then(() => assert.equal(renders, 1));
});

test('dados: rolagem nova só mexe no histórico, não no campo de expressão', async () => {
  (globalThis as any).document.activeElement = null;
  const hist: any = { innerHTML: '' };
  const el = fakeEl({ '[data-hist]': hist });
  let onLinha: ((l: Linha) => void) | null = null;
  const dados = { assinar: (f: (l: Linha) => void) => { onLinha = f; return () => {}; }, listar: async () => [], rolar: async () => base,
    revelar: async () => {}, limpar: async () => {} } as unknown as Dados;
  mountDados(el, { role: 'player', userId: 'u9', dados });
  await espera();
  const escritas = el.escritas;
  onLinha!({ ...base, id: 99, autorNome: 'Hana' });
  await espera(30);
  assert.equal(el.escritas, escritas);
  assert.match(hist.innerHTML, /Hana/);
});

test('botões de toque com pelo menos 32 px no celular', () => {
  const css = readFileSync('src/ui/theme.css', 'utf8');
  assert.match(css, /\.x\{[^}]*min-width:32px[^}]*min-height:32px/);
  assert.match(css, /\.at \.roll\{[^}]*min-height:32px/);
});
