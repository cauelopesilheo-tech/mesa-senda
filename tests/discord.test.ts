import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import lista from '../public/tecnicas.json';
import type { Tec } from '../src/ficha/tecnicas';
import { parseFichaDiscord } from '../src/ficha/parse';
import { toDiscord } from '../src/ficha/discord';

const L = lista as Tec[];
const itachi = parseFichaDiscord(readFileSync('tests/fixtures/itachi.txt', 'utf8'), L);
const texto = toDiscord(itachi);

test('primeira linha é o título do modelo', () =>
  assert.equal(texto.split('\n')[0], '# 🍥 𝑺𝒆𝒏𝒅𝒂 𝑺𝒉𝒊𝒏𝒐𝒃𝒊 ── 𝗙𝗶𝗰𝗵𝗮 𝗱𝗲 𝗣𝗲𝗿𝘀𝗼𝗻𝗮𝗴𝗲𝗺 🍥'));
test('ida e volta mantém os campos principais', () => {
  const v = parseFichaDiscord(texto, L);
  for (const k of ['nome', 'nivel', 'pv', 'ch', 'at', 'db', 'nat', 'masters'] as const) assert.deepEqual(v[k], itachi[k], k);
  assert.deepEqual(v.tecs.map(t => t.m ?? t.n), itachi.tecs.map(t => t.m ?? t.n));
});
test('acentos continuam legíveis', () => assert.ok(texto.includes('𝖢𝗅ã')));
