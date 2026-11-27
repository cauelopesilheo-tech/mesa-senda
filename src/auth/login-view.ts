import { supabase } from '../supabase';
import { loginWithDiscordPopup, waitForSessionMessage } from './session';

const CALLBACK = new URL('auth-callback.html', location.href).href;

/** Mostra a tela de login e resolve quando há sessão. */
export function showLogin(root: HTMLElement): Promise<void> {
  return new Promise(resolve => {
    root.innerHTML = `<main class="panel">
      <h2>Entrar na Mesa Senda</h2>
      <p class="mu">Entre uma vez; o site lembra de você neste navegador.</p>
      <button class="btn pr" id="dc" style="width:100%">Entrar com o Discord</button>
      <p id="dcmsg" class="warn" role="status"></p>
      <details id="mail"><summary class="mu" style="margin:12px 0;cursor:pointer">Entrar com código por e-mail</summary>
        <input class="in" id="em" type="email" autocomplete="email" placeholder="voce@email.com" aria-label="E-mail">
        <button class="btn" id="send" style="width:100%;margin-top:6px">Mandar código</button>
        <input class="in" id="code" inputmode="numeric" autocomplete="one-time-code" placeholder="123456" aria-label="Código" style="margin-top:10px">
        <button class="btn pr" id="ok" style="width:100%;margin-top:6px">Entrar</button>
        <p id="mmsg" class="warn" role="status"></p>
      </details></main>`;
    const $ = (id: string) => root.querySelector<HTMLElement>('#' + id)!;
    const say = (id: string, t: string) => { $(id).textContent = t; };

    $('dc').onclick = async () => {
      say('dcmsg', '');
      try {
        const r = await loginWithDiscordPopup({
          oauthUrl: async () => {
            const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'discord', options: { redirectTo: CALLBACK, skipBrowserRedirect: true } });
            if (error || !data.url) throw new Error(error?.message ?? 'sem URL de login');
            return data.url;
          },
          open: url => window.open(url, 'senda-login', 'width=480,height=720'),
          waitForSession: win => waitForSessionMessage(win, location.origin),
          setSession: async s => { const { error } = await supabase.auth.setSession(s); if (error) throw error; },
        });
        if (r === 'ok') return resolve();
        if (r === 'popup-blocked') { say('dcmsg', 'O navegador bloqueou a janela. Entre com o código por e-mail.'); ($('mail') as HTMLDetailsElement).open = true; }
        if (r === 'cancelled') say('dcmsg', 'A janela fechou antes do login. Tente de novo.');
      } catch (e) { say('dcmsg', 'Não deu para entrar com o Discord: ' + (e as Error).message); }
    };

    $('send').onclick = async () => {
      const email = ($('em') as HTMLInputElement).value.trim();
      if (!/^\S+@\S+\.\S+$/.test(email)) return say('mmsg', 'Escreva um e-mail válido.');
      const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
      say('mmsg', error ? 'Não deu para mandar: ' + error.message : 'Código enviado. Confira o e-mail.');
    };
    $('ok').onclick = async () => {
      const email = ($('em') as HTMLInputElement).value.trim();
      const token = ($('code') as HTMLInputElement).value.trim();
      if (!email || !/^\d{6,10}$/.test(token)) return say('mmsg', 'Preencha o e-mail e o código que chegou.');
      const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
      if (error) return say('mmsg', 'Código não aceito: ' + error.message);
      resolve();
    };
  });
}
