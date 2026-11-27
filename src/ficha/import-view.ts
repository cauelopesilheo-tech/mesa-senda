import { esc } from '../ui/esc';
import { maxes } from './calc';
import { parseFichaDiscord } from './parse';
import { loadTecnicas, type Tec } from './tecnicas';
import type { Ficha } from './types';
import type { Row, Store } from './store';
import { milhar } from './view';

const SEM_NOME = 'Não achei o campo Nome. Cole a ficha inteira do Discord.';

/** O texto parece uma ficha do modelo (tem o campo Nome)? */
export const podeImportar = (raw: string) => /Nome\s*:/.test((raw || '').normalize('NFKC'));

/** Resolve uma técnica não achada: grava a escolha, ou tira da lista com '__ignorar'. Não muda a ficha recebida. */
export function resolveTec(f: Ficha, nomeOriginal: string, escolha: string | '__ignorar'): Ficha {
  const i = f.tecs.findIndex(t => t.n === nomeOriginal);
  if (i < 0) return f;
  const tecs = f.tecs.map(t => ({ ...t, c: [...t.c] }));
  if (escolha === '__ignorar') tecs.splice(i, 1);
  else tecs[i] = { ...tecs[i], m: escolha, c: [] };
  return { ...f, tecs };
}

type Ctx = { role: 'gm' | 'player'; userId: string; store: Store; lista?: Tec[]; onSalva: (r: Row) => void };

/** Colar → Importar → conferência das técnicas → Salvar. */
export function mountImport(el: HTMLElement, ctx: Ctx): void {
  let f: Ficha | null = null, npc = false, erro = '', salvando = false, texto = '';

  const render = () => {
    if (!f) {
      el.innerHTML = `<div class="sh">Importar do Discord</div>
<textarea class="in tall" data-imp aria-label="Ficha do Discord" placeholder="Cole aqui a ficha do Discord">${esc(texto)}</textarea>
<div class="warn" data-ierr>${esc(erro)}</div><div class="row gap"><button class="btn pr" data-importar>Importar</button></div>`;
      return;
    }
    const falta = f.tecs.filter(t => !t.m).length;
    el.innerHTML = `<div class="sh">Conferir antes de salvar</div>
<div class="card"><b>${esc(f.nome) || 'Sem nome'}</b><div class="mu">Nível ${f.nivel} · PV ${milhar(f.pv[1])} · Chakra ${milhar(f.ch[1])} · ${f.tecs.length} técnicas</div></div>
${falta ? `<p class="mu">${falta} ${falta === 1 ? 'técnica não foi achada' : 'técnicas não foram achadas'} nos livros. Escolha qual é, ou tire da lista.</p>` : '<p class="mu">Todas as técnicas foram achadas nos livros.</p>'}
${f.tecs.map((t, i) => t.m
      ? `<div class="jr"><span class="okc">✓</span>${esc(t.m)}</div>`
      : `<div class="jr warn"><span class="orc">!</span>${esc(t.n)}<select class="in" data-tec="${i}" aria-label="Qual técnica é ${esc(t.n)}"><option value="">Escolher técnica</option>${t.c.map(c => `<option>${esc(c)}</option>`).join('')}<option value="__ignorar">Não é técnica (tirar)</option></select></div>`).join('')}
${ctx.role === 'gm' ? `<label class="chk"><input type="checkbox" data-npc${npc ? ' checked' : ''}> é NPC (só o mestre vê)</label>` : ''}
<div class="warn" data-ierr>${esc(erro)}</div>
<div class="row gap end"><button class="btn" data-cancelar>Cancelar</button><button class="btn pr" data-salvar${salvando ? ' disabled' : ''}>${salvando ? 'Salvando…' : 'Salvar ficha'}</button></div>`;
  };

  el.addEventListener('input', ev => {
    const t = ev.target as HTMLElement;
    if ('imp' in t.dataset) { texto = (t as HTMLTextAreaElement).value; erro = ''; const e = el.querySelector('[data-ierr]'); if (e) e.textContent = ''; }
  });
  el.addEventListener('change', ev => {
    const t = ev.target as HTMLInputElement;
    if ('npc' in t.dataset) { npc = t.checked; return; }
    if (t.dataset.tec !== undefined && f && t.value) { f = resolveTec(f, f.tecs[Number(t.dataset.tec)].n, t.value); render(); }
  });
  el.addEventListener('click', async ev => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b || !el.contains(b)) return;
    if ('importar' in b.dataset) {
      if (!podeImportar(texto)) { erro = SEM_NOME; render(); return; }
      try {
        const lista = ctx.lista ?? await loadTecnicas();
        const novo = parseFichaDiscord(texto, lista);
        const X = maxes(novo);
        if (!novo.pv[1]) novo.pv = [X.pv, X.pv];
        if (!novo.ch[1]) novo.ch = [X.ch, X.ch];
        f = novo; erro = ''; npc = false;
      } catch (e) { erro = (e as Error).message; }
      render();
    } else if ('cancelar' in b.dataset) {
      f = null; erro = ''; render();
    } else if ('salvar' in b.dataset && f && !salvando) {
      salvando = true; erro = ''; render();
      try {
        const row = await ctx.store.save({ owner: npc ? null : ctx.userId, is_npc: npc, token_id: null, data: f });
        f = null; texto = ''; salvando = false;
        ctx.onSalva(row);
      } catch (e) { salvando = false; erro = (e as Error).message; render(); }
    }
  });
  render();
}
