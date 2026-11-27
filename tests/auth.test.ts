import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSessionMessage, loginWithDiscordPopup, watchSession, ensureLinked } from '../src/auth/session';

const ok = { type: 'senda-session', access_token: 'a', refresh_token: 'r' };
const ORIGIN = 'https://exemplo.github.io';
const msg = (data: unknown, origin: string) => new MessageEvent('message', { data, origin });

test('aceita sessão da própria origem', () => assert.equal(isSessionMessage(msg(ok, ORIGIN), ORIGIN), true));
test('recusa outra origem', () => assert.equal(isSessionMessage(msg(ok, 'https://owlbear.rodeo'), ORIGIN), false));
test('recusa mensagem sem tokens', () => assert.equal(isSessionMessage(msg({ type: 'senda-session' }, ORIGIN), ORIGIN), false));
test('recusa tipo errado', () => assert.equal(isSessionMessage(msg({ ...ok, type: 'x' }, ORIGIN), ORIGIN), false));
test('recusa tokens vazios', () => assert.equal(isSessionMessage(msg({ ...ok, access_token: '' }, ORIGIN), ORIGIN), false));

test('pop-up bloqueado devolve popup-blocked', async () => {
  const r = await loginWithDiscordPopup({
    oauthUrl: async () => 'https://discord.com/oauth2/x',
    open: () => null,
    waitForSession: async () => { throw new Error('não deveria esperar'); },
    setSession: async () => {},
  });
  assert.equal(r, 'popup-blocked');
});

test('sessão recebida do pop-up é aplicada', async () => {
  let applied: unknown = null;
  const r = await loginWithDiscordPopup({
    oauthUrl: async () => 'https://discord.com/oauth2/x',
    open: () => ({ closed: false }) as Window,
    waitForSession: async () => ({ access_token: 'a', refresh_token: 'r' }),
    setSession: async s => { applied = s; },
  });
  assert.equal(r, 'ok');
  assert.deepEqual(applied, { access_token: 'a', refresh_token: 'r' });
});

test('janela fechada sem sessão devolve cancelled', async () => {
  const r = await loginWithDiscordPopup({
    oauthUrl: async () => 'https://discord.com/oauth2/x',
    open: () => ({ closed: true }) as Window,
    waitForSession: async () => null,
    setSession: async () => { throw new Error('não deveria aplicar'); },
  });
  assert.equal(r, 'cancelled');
});

test('sessão perdida chama onSessionLost', () => {
  let cb: ((ev: string) => void) | null = null;
  let lost = 0;
  const auth = { onAuthStateChange: (f: (ev: string) => void) => { cb = f; return { data: { subscription: { unsubscribe() {} } } }; } };
  watchSession(auth, () => { lost++; });
  cb!('TOKEN_REFRESHED');
  cb!('SIGNED_OUT');
  assert.equal(lost, 1);
});

test('ensureLinked devolve o papel vindo do banco', async () => {
  let called: unknown[] = [];
  const role = await ensureLinked(async (fn, args) => { called = [fn, args]; return { data: { role: 'gm' }, error: null }; }, 'obr-9');
  assert.deepEqual(called, ['link_obr_player', { p_obr_id: 'obr-9' }]);
  assert.deepEqual(role, { role: 'gm' });
});

test('ensureLinked propaga erro do banco', async () => {
  await assert.rejects(ensureLinked(async () => ({ data: null, error: { message: 'duplicate key' } }), 'obr-9'), /duplicate key/);
});
