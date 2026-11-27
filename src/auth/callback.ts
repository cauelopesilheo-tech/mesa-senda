// Página de retorno do Discord: pega a sessão e devolve ao iframe que abriu o pop-up.
import { supabase } from '../supabase';

(async () => {
  const out = document.getElementById('msg')!;
  const { data } = await supabase.auth.getSession();
  const s = data.session;
  if (!s) { out.textContent = 'Não veio sessão do Discord. Feche esta janela e tente de novo.'; return; }
  if (!window.opener) { out.textContent = 'Volte para o Owlbear e use o código por e-mail.'; return; }
  window.opener.postMessage({ type: 'senda-session', access_token: s.access_token, refresh_token: s.refresh_token }, location.origin);
  // não chama signOut: isso revogaria a sessão que acabou de ir para o iframe
  try { Object.keys(localStorage).filter(k => k.startsWith('sb-')).forEach(k => localStorage.removeItem(k)); } catch { /* sem storage */ }
  out.textContent = 'Pronto. Pode fechar esta janela.';
  setTimeout(() => window.close(), 600);
})();
