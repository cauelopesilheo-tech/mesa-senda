import './ui/theme.css';
import { OBR } from './obr';
import { supabase } from './supabase';
import { mountBar, LABELS, type PanelId } from './ui/bar';
import { showLogin } from './auth/login-view';
import { ensureLinked, watchSession } from './auth/session';
import { renderDiag } from './diag/panel';
import { createStore, type DbLike } from './ficha/store';
import { mountFichas } from './ficha/view';
import { mountImport, resolveTec } from './ficha/import-view';
import { loadTecnicas, type Tec } from './ficha/tecnicas';
import { mountTokenLink, mountLigar } from './ficha/token';

export type Ctx = { role: 'gm' | 'player'; userId: string };

const store = createStore(supabase as unknown as DbLike);
let lista: Tec[] | undefined;
let desmontar: (() => void) | null = null;
let pararTokens: (() => void) | null = null;

function renderPanel(el: HTMLElement, p: PanelId | null, ctx: Ctx): void {
  desmontar?.();
  desmontar = null;
  if (p === 'diag') return renderDiag(el, ctx.role);
  if (p === 'fichas') {
    // O importador vive fora da lista: a lista redesenha a cada mudança ao vivo e não pode apagar o texto colado.
    const imp = document.createElement('div');
    const painel = mountFichas(el, { ...ctx, store, lista }, { onFixTec: resolveTec, onList: slot => slot.appendChild(imp) });
    mountImport(imp, { ...ctx, store, lista, onSalva: r => painel.abrir(r) });
    desmontar = () => painel.destroy();
    return;
  }
  el.innerHTML = p ? `<h2>${LABELS[p]}</h2><p class="mu">Em construção.</p>` : '<p class="mu">Escolha um painel na barra.</p>';
}

async function start(app: HTMLElement): Promise<void> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) await showLogin(app);
  let ctx: Ctx;
  try {
    const { role } = await ensureLinked((fn, args) => supabase.rpc(fn, args), OBR.player.id);
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) throw new Error('sessão expirada, entre de novo');
    ctx = { role, userId: u.user.id };
    lista = await loadTecnicas().catch(() => undefined);
  } catch (e) {
    app.innerHTML = `<main class="panel"><h2>Não deu para entrar na mesa</h2><p class="warn">${String((e as Error).message).replace(/[<>&]/g, '')}</p></main>`;
    return;
  }
  app.innerHTML = '';
  const panel = document.createElement('main');
  panel.className = 'panel';
  const bar = mountBar(app, p => renderPanel(panel, p, ctx));
  pararTokens?.();
  pararTokens = mountTokenLink({
    role: ctx.role, store,
    onPedirLigacao(tokenId, tokenNome) {
      desmontar?.();
      desmontar = () => { panel.onclick = null; };
      void OBR.action.open();
      mountLigar(panel, { store, tokenId, tokenNome, onFim: () => bar.abrir('fichas') });
    },
  });
  app.appendChild(panel);
  renderPanel(panel, null, ctx);
  app.dataset.role = ctx.role;
}

OBR.onReady(() => {
  const app = document.getElementById('app')!;
  watchSession(supabase.auth, () => { void start(app); });
  void start(app);
});
