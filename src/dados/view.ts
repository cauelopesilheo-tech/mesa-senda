import { esc } from '../ui/esc';
import { milhar } from '../ficha/view';
import { parseExpr, type Expr, type Vantagem } from './expr';
import type { Dados, Detalhe, Linha } from './store';

const FACES = [2, 4, 6, 8, 10, 12, 20, 100];

function dadosHtml(d: Detalhe): string {
  return d.termos.map((t, i) => {
    let lista = t.dados.map(String);
    const ehD20Escolhido = t.d === 20 && t.n === 1 && d.d20 && d.d20.length === 2 && i === d.termos.findIndex(x => x.d === 20);
    if (ehD20Escolhido) {
      const [a, b] = d.d20!;
      const fica = d.natural ?? a, sai = fica === a ? b : a;
      lista = [String(fica), `<s>${milhar(sai)}</s>`];
    }
    return `${t.sinal < 0 ? '−' : ''}[${lista.join(', ')}]`;
  }).join(' ') + (d.mod ? ` ${d.mod < 0 ? '−' : '+'} ${milhar(Math.abs(d.mod))}` : '');
}

/** Uma linha do histórico. */
export function linhaHtml(l: Linha, o: { souMestre: boolean; meuId: string }): string {
  const nome = `${l.autorMestre ? '<span class="selo-mestre" title="Mestre da mesa">忍</span> ' : ''}<b>${esc(l.autorNome)}</b>`;
  if (l.total === null) return `<div class="rl sec">${nome} rolou em segredo</div>`;
  const d = l.detalhe;
  const nat = d?.natural === 20 ? ' <span class="crit">20 natural</span>' : d?.natural === 1 ? ' <span class="falha">1 natural</span>' : '';
  const cad = l.modo === 'mestre' && !l.revelada ? ' <span title="Só o mestre e quem rolou veem">🔒</span>' : '';
  const rev = o.souMestre && l.modo === 'mestre' && !l.revelada ? ` <button class="btn sm" data-revelar="${Number(l.id)}">Revelar</button>` : '';
  const vant = d && d.vantagem !== 'normal' ? ` <span class="mu">(${d.vantagem})</span>` : '';
  return `<div class="rl"><div class="row sp"><span>${nome}${l.rotulo ? ` · ${esc(l.rotulo)}` : ''}${cad}</span><b class="tot">${milhar(Number(l.total))}</b></div>` +
    `<div class="mu">${esc(l.expr ?? '')}${vant}${d ? ` · ${dadosHtml(d)}` : ''}${nat}${rev}</div></div>`;
}

/** Texto curto para o aviso do Owlbear ('' = não avisar). */
export function textoAviso(l: Linha, meuId: string): string {
  if (l.autor === meuId) return '';
  if (l.total === null) return `${l.autorNome} rolou em segredo`.slice(0, 80);
  return `${l.autorNome} · ${l.rotulo || l.expr || 'rolagem'}: ${l.total}`.slice(0, 80);
}

/** Avisa quando chega rolagem de outra pessoa e o painel Dados está fechado. */
export function deveAvisar(l: Linha, o: { meuId: string; painelAberto: boolean }): boolean {
  return !o.painelAberto && l.autor !== o.meuId;
}

/**
 * Um aviso do Owlbear por rolagem. Uma linha secreta sem resultado espera um instante pelo segredo
 * (que só chega para o mestre e o autor) antes de avisar "rolou em segredo".
 */
export function criarAvisador(o: { meuId: string; painelAberto: () => boolean; mostrar: (texto: string) => void; esperaMs?: number }) {
  const avisadas = new Set<number>(), esperando = new Map<number, ReturnType<typeof setTimeout>>();
  const emitir = (l: Linha) => {
    if (avisadas.has(l.id)) return;
    avisadas.add(l.id);
    if (avisadas.size > 500) avisadas.delete(avisadas.values().next().value as number);
    if (!deveAvisar(l, { meuId: o.meuId, painelAberto: o.painelAberto() })) return;
    const t = textoAviso(l, o.meuId);
    if (t) o.mostrar(t);
  };
  return (l: Linha): void => {
    if (avisadas.has(l.id)) return;
    if (l.total === null) {
      if (!esperando.has(l.id)) esperando.set(l.id, setTimeout(() => { esperando.delete(l.id); emitir(l); }, o.esperaMs ?? 700));
      return;
    }
    clearTimeout(esperando.get(l.id)); esperando.delete(l.id);
    emitir(l);
  };
}

type Ctx = { role: 'gm' | 'player'; userId: string; dados: Dados };
export type PainelDados = {
  destroy(): void;
  rolarRapido(rotulo: string, expr: Expr, vantagem?: Vantagem): Promise<void>;
};

export function mountDados(el: HTMLElement, ctx: Ctx): PainelDados {
  const linhas = new Map<number, Linha>();
  let vivo = true, segredo = ctx.role === 'gm', vant: Vantagem = 'normal', erro = '', carregando = true, limpando = false, texto = '';

  const historico = () => [...linhas.values()].sort((a, b) => b.id - a.id).slice(0, 50)
    .map(l => linhaHtml(l, { souMestre: ctx.role === 'gm', meuId: ctx.userId })).join('');

  const histHtml = () => (carregando ? '<p class="mu">Carregando…</p>' : historico() || '<p class="mu">Nenhuma rolagem ainda.</p>');
  /** Rolagem nova só troca o histórico: o campo de expressão e o cursor ficam como estão. */
  function renderHist(): void {
    if (!vivo) return;
    const h = el.querySelector<HTMLElement>('[data-hist]');
    if (h) h.innerHTML = histHtml(); else render();
  }
  function render(): void {
    if (!vivo) return;
    const foco = document.activeElement === el.querySelector('[data-expr]');
    el.innerHTML = `<h2>Dados</h2>
<div class="faces">${FACES.map(f => `<button class="btn" data-face="${f}">d${f}</button>`).join('')}</div>
<div class="row gap"><input class="in" data-expr placeholder="2d6 + 4" aria-label="Expressão de dados" value="${esc(texto)}"><button class="btn pr" data-rolar>Rolar</button></div>
<div class="row gap"><select class="in" data-vant aria-label="Vantagem">${(['normal', 'vantagem', 'desvantagem'] as const)
      .map(v => `<option value="${v}"${v === vant ? ' selected' : ''}>${v === 'normal' ? 'Normal' : v === 'vantagem' ? 'Vantagem' : 'Desvantagem'}</option>`).join('')}</select>
<label class="chk"><input type="checkbox" data-segredo${segredo ? ' checked' : ''}> só para o mestre</label></div>
<div class="warn" data-erro>${esc(erro)}</div>
<div class="row sp top"><div class="sh">Histórico</div>${ctx.role === 'gm' ? `<button class="btn sm" data-limpar>${limpando ? 'Clique de novo para limpar' : 'Limpar histórico'}</button>` : ''}</div>
<div class="hist" data-hist>${histHtml()}</div>`;
    if (foco) el.querySelector<HTMLInputElement>('[data-expr]')?.focus();
  }
  const mostrarErro = (m: string) => { erro = m; const e = el.querySelector('[data-erro]'); if (e) e.textContent = m; };

  async function rolar(expr: Expr, rotulo?: string, v: Vantagem = vant): Promise<void> {
    mostrarErro('');
    try {
      const l = await ctx.dados.rolar(expr, { rotulo, modo: segredo ? 'mestre' : 'publica', vantagem: v });
      const nova: Linha = { ...l, criado: new Date().toISOString(), autor: ctx.userId };
      linhas.set(nova.id, { ...(linhas.get(nova.id) ?? {}), ...nova } as Linha);
      renderHist();
    } catch (e) { mostrarErro((e as Error).message); }
  }

  const onClick = (ev: Event) => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b || !el.contains(b)) return;
    if (b.dataset.face) { void rolar({ termos: [{ n: 1, d: Number(b.dataset.face), sinal: 1 }], mod: 0 }); return; }
    if ('rolar' in b.dataset) {
      const r = parseExpr(texto);
      if ('erro' in r) return mostrarErro(r.erro);
      void rolar(r);
      return;
    }
    if (b.dataset.revelar) { ctx.dados.revelar(Number(b.dataset.revelar)).catch(e => mostrarErro((e as Error).message)); return; }
    if ('limpar' in b.dataset) {
      if (!limpando) { limpando = true; render(); return; }
      limpando = false;
      ctx.dados.limpar().then(() => { linhas.clear(); renderHist(); }).catch(e => mostrarErro((e as Error).message));
    }
  };
  const onInput = (ev: Event) => {
    const t = ev.target as HTMLInputElement;
    if ('expr' in t.dataset) { texto = t.value; if (erro) mostrarErro(''); }
  };
  const onChange = (ev: Event) => {
    const t = ev.target as HTMLInputElement;
    if ('segredo' in t.dataset) segredo = t.checked;
    if ('vant' in t.dataset) vant = t.value as Vantagem;
  };
  const onKey = (ev: KeyboardEvent) => {
    const t = ev.target as HTMLElement;
    if (ev.key === 'Enter' && 'expr' in t.dataset) { ev.preventDefault(); el.querySelector<HTMLButtonElement>('[data-rolar]')?.click(); }
  };
  el.addEventListener('click', onClick); el.addEventListener('input', onInput);
  el.addEventListener('change', onChange); el.addEventListener('keydown', onKey);

  // A linha secreta chega antes do segredo: quem já sabe o resultado (quem rolou) não perde o que viu.
  const parar = ctx.dados.assinar(l => {
    const antes = linhas.get(l.id);
    linhas.set(l.id, l.total === null && antes && antes.total !== null ? { ...antes, revelada: l.revelada } : l);
    renderHist();
  }, id => { linhas.delete(id); renderHist(); });
  ctx.dados.listar().then(ls => { for (const l of ls) if (!linhas.has(l.id)) linhas.set(l.id, l); carregando = false; render(); })
    .catch(e => { carregando = false; erro = (e as Error).message; render(); });
  render();

  return {
    destroy() {
      vivo = false; parar();
      el.removeEventListener('click', onClick); el.removeEventListener('input', onInput);
      el.removeEventListener('change', onChange); el.removeEventListener('keydown', onKey);
    },
    rolarRapido: (rotulo, expr, v) => rolar(expr, rotulo, v ?? vant),
  };
}

