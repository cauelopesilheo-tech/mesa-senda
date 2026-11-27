import './ui/theme.css';
import { OBR } from './obr';
import { supabase } from './supabase';
import { mountBar, LABELS, type PanelId } from './ui/bar';
import { showLogin } from './auth/login-view';
import { ensureLinked, watchSession } from './auth/session';
import { renderDiag } from './diag/panel';

export type Ctx = { role: 'gm' | 'player' };

function renderPanel(el: HTMLElement, p: PanelId | null, ctx: Ctx): void {
  if (p === 'diag') return renderDiag(el, ctx.role);
  el.innerHTML = p ? `<h2>${LABELS[p]}</h2><p class="mu">Em construção.</p>` : '<p class="mu">Escolha um painel na barra.</p>';
}

async function start(app: HTMLElement): Promise<void> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) await showLogin(app);
  let ctx: Ctx;
  try {
    ctx = await ensureLinked((fn, args) => supabase.rpc(fn, args), OBR.player.id);
  } catch (e) {
    app.innerHTML = `<main class="panel"><h2>Não deu para entrar na mesa</h2><p class="warn">${String((e as Error).message).replace(/[<>&]/g, '')}</p></main>`;
    return;
  }
  app.innerHTML = '';
  const panel = document.createElement('main');
  panel.className = 'panel';
  mountBar(app, p => renderPanel(panel, p, ctx));
  app.appendChild(panel);
  renderPanel(panel, null, ctx);
  app.dataset.role = ctx.role;
}

OBR.onReady(() => {
  const app = document.getElementById('app')!;
  watchSession(supabase.auth, () => { void start(app); });
  void start(app);
});
