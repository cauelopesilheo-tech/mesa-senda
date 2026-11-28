import { esc } from '../ui/esc';
import { autoRolagens, formatExpr, type Expr, type Vantagem } from './expr';
import type { Row, Store } from '../ficha/store';
import type { Linha } from './store';
import { criarRedesenho } from '../ui/redesenho';

/** Ficha usada na rolagem automática: a do jogador, ou a escolhida pelo mestre. */
export function escolherFicha(rows: Row[], o: { role: 'gm' | 'player'; userId: string; abertaId?: string | null }): Row | null {
  if (o.abertaId) {
    const r = rows.find(x => x.id === o.abertaId);
    if (r && (o.role === 'gm' || r.owner === o.userId)) return r;
  }
  if (o.role === 'gm') return null;
  return rows.find(r => r.owner === o.userId) ?? null;
}

export const primeiroNome = (nome: string) => (nome || 'Ficha').trim().split(/\s+/)[0];

/** Resultado curto da última rolagem, mostrado no próprio painel. */
export function resultadoTexto(l: Linha): string {
  const nome = l.rotulo || l.expr || 'Rolagem';
  if (l.total === null) return `${nome}: rolou em segredo`;
  return `${nome}: ${l.total}${l.modo === 'mestre' && !l.revelada ? ' 🔒' : ''}`;
}

/** Escolhas do painel que sobrevivem a fechar e abrir o painel. */
export type EstadoAuto = { abertaId: string | null; vant: Vantagem; extra: number; ultimo: string };
export const criarEstadoAuto = (): EstadoAuto => ({ abertaId: null, vant: 'normal', extra: 0, ultimo: '' });

type Ctx = {
  role: 'gm' | 'player'; userId: string; fichas: Store;
  rolar: (rotulo: string, expr: Expr, v?: Vantagem) => Promise<Linha>;
};

export function mountAuto(el: HTMLElement, ctx: Ctx, estado: EstadoAuto = criarEstadoAuto()): { destroy(): void } {
  let rows: Row[] = [], msg = '', vivo = true, carregando = true;
  const e = estado;
  const opcoes = () => rows.filter(r => ctx.role === 'gm' || r.owner === ctx.userId);

  function render(): void {
    if (!vivo) return;
    const f = escolherFicha(rows, { role: ctx.role, userId: ctx.userId, abertaId: e.abertaId });
    const ops = opcoes();
    const seletor = ops.length > 1 || ctx.role === 'gm'
      ? `<select class="in" data-ficha aria-label="Ficha"><option value="">Escolha a ficha</option>${ops.map(r =>
        `<option value="${esc(r.id)}"${f?.id === r.id ? ' selected' : ''}>${esc(r.data.nome) || 'Sem nome'}${r.is_npc ? ' (NPC)' : ''}</option>`).join('')}</select>` : '';
    let corpo = '';
    if (carregando) corpo = '<p class="mu">Carregando…</p>';
    else if (!f) corpo = `<p class="mu">${ctx.role === 'gm' ? 'Escolha uma ficha acima.' : 'Importe a sua ficha no painel Fichas.'}</p>`;
    else corpo = `<div class="mu">Ficha: ${esc(f.data.nome) || 'Sem nome'}</div>` + autoRolagens(f.data).map((x, i) =>
      `<button class="jr item" data-i="${i}"><span class="fx">${esc(x.rotulo)}</span><span class="r">${esc(formatExpr({ ...x.expr, mod: x.expr.mod + e.extra }))}</span><span class="orc">▶</span></button>`).join('');
    el.innerHTML = `<h2>Rolagem automática</h2>${seletor}
<div class="row gap"><select class="in" data-vant aria-label="Vantagem">${(['normal', 'vantagem', 'desvantagem'] as const)
      .map(v => `<option value="${v}"${v === e.vant ? ' selected' : ''}>${v === 'normal' ? 'Normal' : v === 'vantagem' ? 'Vantagem' : 'Desvantagem'}</option>`).join('')}</select>
<input class="in w70" type="number" step="1" data-extra value="${e.extra}" aria-label="Modificador extra" title="Modificador extra"></div>
${e.ultimo ? `<div class="card ultimo" aria-live="polite">${esc(e.ultimo)}</div>` : ''}<div class="warn" data-msg>${esc(msg)}</div>${corpo}`;
  }

  const onClick = (ev: Event) => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-i]');
    if (!b || !el.contains(b)) return;
    const f = escolherFicha(rows, { role: ctx.role, userId: ctx.userId, abertaId: e.abertaId });
    const x = f && autoRolagens(f.data)[Number(b.dataset.i)];
    if (!f || !x) return;
    ctx.rolar(`${primeiroNome(f.data.nome)} · ${x.rotulo}`, { ...x.expr, mod: x.expr.mod + e.extra }, e.vant)
      .then(l => { msg = ''; e.ultimo = resultadoTexto(l); render(); })
      .catch(e => { msg = (e as Error).message; render(); });
  };
  const onChange = (ev: Event) => {
    const t = ev.target as HTMLInputElement;
    if ('ficha' in t.dataset) e.abertaId = t.value || null;
    else if ('vant' in t.dataset) e.vant = t.value as Vantagem;
    else if ('extra' in t.dataset) e.extra = Math.max(-1000, Math.min(1000, Math.trunc(Number(t.value)) || 0));
    else return;
    render();
  };
  el.addEventListener('click', onClick); el.addEventListener('change', onChange);
  const pedir = criarRedesenho(el, render);
  const parar = ctx.fichas.subscribe((r, removida) => {
    rows = removida ? rows.filter(x => x.id !== r.id) : [...rows.filter(x => x.id !== r.id), r];
    pedir();
  });
  ctx.fichas.list().then(l => { rows = l; carregando = false; render(); }).catch(e => { carregando = false; msg = (e as Error).message; render(); });
  render();
  return {
    destroy() { vivo = false; parar(); el.removeEventListener('click', onClick); el.removeEventListener('change', onChange); },
  };
}
