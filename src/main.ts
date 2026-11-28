import './ui/theme.css';
import { OBR } from './obr';
import { supabase } from './supabase';
import { mountBar, LABELS, painelVisivel, type PanelId } from './ui/bar';
import { showLogin } from './auth/login-view';
import { ensureLinked, watchSession } from './auth/session';
import { renderDiag } from './diag/panel';
import { createStore, type DbLike } from './ficha/store';
import { mountFichas } from './ficha/view';
import { mountImport, resolveTec } from './ficha/import-view';
import { loadTecnicas, type Tec } from './ficha/tecnicas';
import { mountTokenLink, mountLigar } from './ficha/token';
import { createDados, type DadosDb } from './dados/store';
import { criarAvisador, mountDados } from './dados/view';
import type { Linha } from './dados/store';
import { criarEstadoAuto, mountAuto, primeiroNome, resultadoTexto } from './dados/auto-view';
import type { Expr, Vantagem } from './dados/expr';
import { mountRoleta } from './roleta/view';
import { createNotas, type NotasDb } from './notas/store';
import { mountNotas } from './notas/view';

export type Ctx = { role: 'gm' | 'player'; userId: string };

const store = createStore(supabase as unknown as DbLike);
const dados = createDados(supabase as unknown as DadosDb);
const CANAL_NOTAS = 'senda/notas-mudou';
// O mestre avisa (sem conteúdo) que uma nota mudou; os jogadores releem a lista.
const notas = createNotas(supabase as unknown as NotasDb, {
  aoMudar: () => { void OBR.broadcast.sendMessage(CANAL_NOTAS, {}, { destination: 'REMOTE' }).catch(() => {}); },
});
const estadoAuto = criarEstadoAuto();
let janelaAberta = false;
let lista: Tec[] | undefined;
let desmontar: (() => void) | null = null;
let pararTokens: (() => void) | null = null;
let pararAvisos: (() => void) | null = null;
let painelAtual: PanelId | null = null;

/** Rolagem vinda da ficha ou da rolagem automática: o mestre rola em segredo por padrão. */
function rolarDaFicha(ctx: Ctx, rotulo: string, expr: Expr, vantagem?: Vantagem): Promise<Linha> {
  return dados.rolar(expr, { rotulo, modo: ctx.role === 'gm' ? 'mestre' : 'publica', vantagem });
}

function renderPanel(el: HTMLElement, p: PanelId | null, ctx: Ctx): void {
  desmontar?.();
  desmontar = null;
  painelAtual = p;
  if (p === 'diag') return renderDiag(el, ctx.role);
  if (p === 'dados') { const d = mountDados(el, { ...ctx, dados }); desmontar = () => d.destroy(); return; }
  if (p === 'auto') {
    const a = mountAuto(el, { ...ctx, fichas: store, rolar: (r, e, v) => rolarDaFicha(ctx, r, e, v) }, estadoAuto);
    desmontar = () => a.destroy();
    return;
  }
  if (p === 'roleta') { const r = mountRoleta(el, ctx); desmontar = () => r.destroy(); return; }
  if (p === 'notas') {
    const n = mountNotas(el, { role: ctx.role, notas, ouvirMudanca: cb => OBR.broadcast.onMessage(CANAL_NOTAS, () => cb()) });
    desmontar = () => n.destroy();
    return;
  }
  if (p === 'fichas') {
    // O importador vive fora da lista: a lista redesenha a cada mudança ao vivo e não pode apagar o texto colado.
    const imp = document.createElement('div');
    const painel = mountFichas(el, { ...ctx, store, lista }, {
      onFixTec: resolveTec,
      onList: slot => slot.appendChild(imp),
      onRolar: (f, atr) => {
        rolarDaFicha(ctx, `${primeiroNome(f.nome)} · Teste de ${atr}`, { termos: [{ n: 1, d: 20, sinal: 1 }], mod: Number(f.at[atr]) || 0 })
          .then(l => { void OBR.notification.show(resultadoTexto(l).slice(0, 80), 'SUCCESS'); })
          .catch(e => { void OBR.notification.show(String((e as Error).message).slice(0, 80), 'ERROR'); });
      },
    });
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
  pararAvisos?.();
  const avisar = criarAvisador({
    meuId: ctx.userId, painelAberto: () => painelVisivel(painelAtual, janelaAberta, 'dados'),
    mostrar: t => { void OBR.notification.show(t); },
  });
  pararAvisos = dados.assinar(avisar, () => {});
  void OBR.action.isOpen().then(v => { janelaAberta = v; }).catch(() => {});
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
  OBR.action.onOpenChange(v => { janelaAberta = v; });
  watchSession(supabase.auth, () => { void start(app); });
  void start(app);
});
