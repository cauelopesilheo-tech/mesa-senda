import { test } from 'node:test';
import assert from 'node:assert/strict';
import m from '../public/manifest.json';

test('manifest tem o que o Owlbear exige', () => {
  assert.equal(m.name, 'Mesa Senda');
  assert.equal(m.manifest_version, 1);
  assert.equal(m.action.popover, '/mesa-senda/index.html');
  assert.ok(m.action.height <= 700);
  assert.equal(m.icon, '/mesa-senda/icon.svg');
});
