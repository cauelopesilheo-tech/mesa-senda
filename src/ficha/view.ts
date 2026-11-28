import { esc } from '../ui/esc';
import { maxes, parseDelta } from './calc';
import { toDiscord } from './discord';
import { ATRIBUTOS, DATABOOK, FAIXAS, type Atributo, type Ficha } from './types';
import type { Tec } from './tecnicas';
import type { Row, Store } from './store';

export type Aba = 'c' | 'j' | 's' | 'h' | 'p';
export type SheetOpts = {
  aba: Aba; podeEditar: boolean; avisoMax: { pv?: number; ch?: number };
  lista?: Tec[]; log?: string[]; usarRd?: boolean; rolavel?: boolean;
};
const ABAS: [Aba, string][] = [['c', 'Combate'], ['j', 'Jutsus'], ['s', 'Shinobi'], ['h', 'História'], ['p', 'Hip-Pouch']];
export const milhar = (n: number) => String(Math.trunc(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const pct = (a: number, b: number) => (b > 0 ? Math.round(Math.min(1, Math.max(0, a / b)) * 100) : 0);

/** HTML da ficha aberta. Sem efeitos: o painel liga os eventos pelos atributos data-*. */
export function sheetHtml(f: Ficha, o: SheetOpts): string {
  const ed = o.podeEditar;
  const n = (k: string, v: number, rot: string) => ed
    ? `<input class="in" type="number" step="1" data-k="${esc(k)}" value="${Math.trunc(Number(v)) || 0}" aria-label="${esc(rot)}">` : `<b>${milhar(Number(v))}</b>`;
  const t1 = (k: string, v: string, rot: string) => ed
    ? `<input class="in" data-k="${k}" data-t="s" value="${esc(v)}" aria-label="${esc(rot)}">` : `<div class="txt">${esc(v) || '—'}</div>`;
  const tx = (k: string, v: string, rot: string) => `<div class="card fl"><label>${rot}</label>${ed
    ? `<textarea class="in" data-k="${k}" data-t="s" aria-label="${esc(rot)}">${esc(v)}</textarea>` : `<div class="txt">${esc(v) || '—'}</div>`}</div>`;
  const pips = (k: string, v0: number, max0: number, rot: string) => {
    const max = Math.max(0, Math.min(10, Math.trunc(Number(max0)) || 0)), v = Math.trunc(Number(v0)) || 0;
    return `<span class="pips" aria-label="${esc(rot)}: ${v} de ${max}">${Array.from({ length: max }, (_, i) => ed
      ? `<button class="${i < v ? 'f' : ''}" data-pip="${esc(k)}" data-i="${i}" aria-label="${esc(rot)} ${i + 1}"></button>`
      : `<i class="${i < v ? 'f' : ''}"></i>`).join('')}</span>`;
  };
  const lin = (rot: string, val: string) => `<div class="card row"><span>${rot}</span><b>${val}</b></div>`;

  const vital = (k: 'pv' | 'ch', rot: string, cor: string) => {
    const a = Number(f[k][0]) || 0, b = Number(f[k][1]) || 0;
    const aviso = o.avisoMax[k];
    return `<div><div class="row sp"><span class="mu">${rot}</span><b data-vnum="${k}">${milhar(a)} / ${milhar(b)}</b></div>
<div class="bars"><i data-vbar="${k}" style="width:${pct(a, b)}%;background:${cor}"></i></div>${ed
      ? `<div class="mini"><input class="in" data-delta="${k}" inputmode="text" autocomplete="off" placeholder="-300" aria-label="Mudar ${rot}"><button class="btn sm" data-ap="${k}">Aplicar</button></div>` : ''}${
      aviso !== undefined ? `<div class="warnline">Fórmula dá ${milhar(aviso)}${ed ? ` <button class="btn sm" data-fix="${k}">usar</button>` : ''}</div>` : ''}</div>`;
  };

  const X = maxes(f);
  let corpo = '';
  if (o.aba === 'c') {
    const faixa = ed
      ? `<select class="in" data-k="faixa" data-t="s" aria-label="Faixa de chakra do clã">${Object.keys(FAIXAS).map(b => `<option${b === f.faixa ? ' selected' : ''}>${b}</option>`).join('')}</select>`
      : `<b>${esc(f.faixa)}</b>`;
    const extras = (alvo: 'pv' | 'ch') => X.extras.filter(e => e.alvo === alvo).map(e => ` + ${esc(e.label)} = ${milhar(e.valor)}`).join('');
    corpo = `<div class="sh">Atributos</div><div class="g3">${ATRIBUTOS.map(a => `<div class="card at"><div class="mu">${a}</div>${n('at.' + a, f.at[a], a)}${ed && o.rolavel ? `<button class="roll" data-rolar="${a}" aria-label="Rolar teste de ${a}">▶ rolar</button>` : ''}</div>`).join('')}</div>
<div class="sh">Databook</div>${DATABOOK.map(d => `<div class="card row"><span>${esc(d)}</span>${pips('db.' + d, f.db[d], 5, d)}</div>`).join('')}
<div class="sh">Defesas e mesa</div><div class="g2">${lin('Esquiva', `1d20 + ${milhar(Number(f.at.AGI))}`)}${lin('Bloqueio', `1d20 + ${milhar(Number(f.at.CON))}`)}${lin('Iniciativa', `1d20 + ${milhar(Number(f.at.AGI))}`)}${lin('Deslocamento', '8 q · 12 m')}${lin('Porte', 'Média · 1×1')}<div class="card row"><span>Clã</span>${faixa}</div></div>
<div class="sh">Naturezas</div><div class="g3"><div class="card fl"><label>Primária</label>${t1('nat.0', f.nat[0], 'Natureza primária')}<div class="mu">Maestria ${pips('maest', f.maest, 5, 'Maestria elemental')}</div></div><div class="card fl"><label>Secundária</label>${t1('nat.1', f.nat[1], 'Natureza secundária')}</div><div class="card fl"><label>Terciária</label>${t1('nat.2', f.nat[2], 'Natureza terciária')}</div></div>
<div class="sh">Outros bônus (equipamento, efeitos)</div><div class="g2"><div class="card fl"><label>PV máximo</label>${n('bonusPv', f.bonusPv, 'Outros bônus de PV')}</div><div class="card fl"><label>Chakra máximo</label>${n('bonusCh', f.bonusCh, 'Outros bônus de Chakra')}</div></div>
<div class="sh">Como os máximos são calculados</div><div class="card mu">PV: base pela CON ${milhar(Number(f.at.CON))} = ${milhar(X.basePv)}${extras('pv')} → <b>${milhar(X.pv)}</b><br>Chakra: base pelo ESP ${milhar(Number(f.at.ESP))} = ${milhar(X.baseCh)} + clã ${esc(f.faixa)} = ${milhar(X.cla)}${extras('ch')} → <b>${milhar(X.ch)}</b></div>`;
  } else if (o.aba === 'j') {
    const acha = (nome: string | null) => (nome && o.lista ? o.lista.find(t => t[0] === nome) : undefined);
    const ok = f.tecs.filter(t => t.m).length;
    corpo = `<div class="sh">Jutsus masterizados · ${f.masters.length} / ${milhar(Number(f.br) + 1)} (BR + 1)</div>${
      f.masters.map(m => `<div class="jr">${esc(m.n)}${m.tipo ? `<span class="tg">${esc(m.tipo)}</span>` : ''}</div>`).join('') || '<div class="mu">—</div>'}
<div class="sh">Técnicas aprendidas · ${ok} nos livros${f.tecs.length - ok ? `, ${f.tecs.length - ok} para conferir` : ''}</div>${f.tecs.map((t, i) => {
      if (t.m) { const d = acha(t.m); return `<div class="jr"><span class="okc">✓</span>${esc(t.m)}${d ? `<span class="r">Rank ${esc(d[2])} · ${esc(d[3])}</span>` : ''}</div>`; }
      return `<div class="jr warn"><span class="orc">!</span>${esc(t.n)}${ed ? `<select class="in" data-fixt="${i}" aria-label="Qual técnica é ${esc(t.n)}"><option value="">Escolher técnica</option>${t.c.map(c => `<option>${esc(c)}</option>`).join('')}<option value="__ignorar">Não é técnica (tirar)</option></select>` : ''}</div>`;
    }).join('') || '<div class="mu">—</div>'}
<div class="g2 gap">${tx('kekkei', f.kekkei, 'Kekkei Genkai e Doujutsu')}${tx('ninpo', f.ninpo, 'Ninpō (limite 2)')}${tx('estilos', f.estilos, 'Estilos de combate (limite 2)')}${tx('invoc', f.invoc, 'Invocações (limite 2 contratos)')}${tx('biju', f.biju, 'Bijū')}${tx('armas', f.armas, 'Armas e equipamentos')}</div>`;
  } else if (o.aba === 's') {
    corpo = `<div class="sh">Identidade</div><div class="g2">${([['nome', 'Nome'], ['cla', 'Clã / Linhagem'], ['vila', 'Vila / Patente'], ['idade', 'Idade / Gênero'], ['altura', 'Altura / Peso'], ['rank', 'Rank'], ['ideal', 'Ideal Herdado']] as const)
      .map(([k, r]) => `<div class="card fl"><label>${r}</label>${t1(k, f[k], r)}</div>`).join('')}<div class="card fl"><label>BR</label>${n('br', f.br, 'BR')}</div><div class="card fl"><label>Ryō</label>${n('ryo', f.ryo, 'Ryō')}</div></div>
<div class="g2 gap">${tx('talentos', f.talentos, 'Talentos')}${tx('txt.nindo', f.txt.nindo, 'Nindō')}</div>
<div class="sh">Missões concluídas</div><div class="g5">${(['D', 'C', 'B', 'A', 'S'] as const).map((r, i) => `<div class="card at"><div class="mu">Rank ${r}</div>${n('missoes.' + i, f.missoes[i], 'Missões rank ' + r)}</div>`).join('')}</div>`;
  } else if (o.aba === 'h') {
    corpo = `<div class="g2">${([['hist', 'História e aspectos'], ['pers', 'Personalidade e traços'], ['lig', 'Ligações'], ['comp', 'Complicações'], ['cur', 'Curiosidades']] as const)
      .map(([k, r]) => tx('txt.' + k, f.txt[k], r)).join('')}</div>`;
  } else {
    corpo = `<div class="sh">Hip-Pouch</div>${f.pouch.map(([nome, a, b], i) => `<div class="ct">${esc(nome)}<span class="q">${ed
      ? `<button data-pq="${i}" data-dl="-1" aria-label="Menos ${esc(nome)}">−</button><b>${milhar(Number(a))} / ${milhar(Number(b))}</b><button data-pq="${i}" data-dl="1" aria-label="Mais ${esc(nome)}">+</button><button class="x" data-pdel="${i}" aria-label="Tirar ${esc(nome)}">×</button>`
      : `<b>${milhar(Number(a))} / ${milhar(Number(b))}</b>`}</span></div>`).join('') || '<div class="mu">Nada na bolsa.</div>'}${ed
      ? `<div class="row gap"><input class="in" data-pnome placeholder="Kunai" aria-label="Item novo"><input class="in w70" type="number" data-pmax placeholder="10" aria-label="Quantidade máxima"><button class="btn sm" data-padd>Adicionar</button></div>` : ''}`;
  }

  return `<div class="sheet" aria-label="Ficha de ${esc(f.nome)}">
<div class="fh"><div class="av">忍</div><div class="fx"><p class="nm">${esc(f.nome) || 'Sem nome'}</p>
<div class="mu">Nível ${ed ? `<input class="in w60" type="number" min="1" step="1" data-k="nivel" value="${Math.trunc(Number(f.nivel)) || 1}" aria-label="Nível">` : milhar(Number(f.nivel))} · Rank ${esc(f.rank) || '—'} · BR ${milhar(Number(f.br))}</div>
<div class="mu">${esc([f.cla, f.vila, f.idade].filter(Boolean).join(' · '))}</div>
<div class="mu">Ideal: ${esc(f.ideal) || '—'} · Inspiração ${pips('insp.0', f.insp[0], Math.max(f.insp[1], 0), 'Inspiração')}</div></div></div>
<div class="vit">${vital('pv', 'PV', '#b9411f')}${vital('ch', 'Chakra', '#2f6f8f')}<div class="card at"><div class="mu">RD</div>${n('rd', f.rd, 'RD')}</div><div class="card at"><div class="mu">PT</div>${n('pt', f.pt, 'PT')}</div></div>
${ed ? `<label class="chk"><input type="checkbox" data-userd${o.usarRd === false ? '' : ' checked'}> descontar RD no dano de PV</label>` : ''}<div class="warnline" data-err></div>
${o.log?.length ? `<div class="mu">${o.log.slice(0, 3).map(esc).join(' · ')}</div>` : ''}
<div class="tabs" role="tablist">${ABAS.map(([k, v]) => `<button role="tab" aria-selected="${k === o.aba}" class="${k === o.aba ? 'on' : ''}" data-aba="${k}">${v}</button>`).join('')}</div>${corpo}
<div class="row end gap top"><span class="mu" data-cpmsg></span><button class="btn" data-copy>Copiar para o Discord</button></div><div data-cpbox></div></div>`;
}

// ---------- painel ----------

/** Junta a versão do banco com a local: chaves que eu editei e ainda não salvei ficam minhas; PV/Chakra atuais vêm sempre do banco. */
export function mergeRemoto(local: Ficha, remoto: Ficha, sujos: Set<string>): Ficha {
  const m: any = { ...remoto };
  for (const k of sujos) m[k] = (local as any)[k];
  m.pv = [remoto.pv[0], (sujos.has('pv') ? local : remoto).pv[1]];
  m.ch = [remoto.ch[0], (sujos.has('ch') ? local : remoto).ch[1]];
  return m as Ficha;
}

/** O que fazer na tela quando chega uma mudança ao vivo da ficha id. */
export function decidirRedesenho(o: { aberta: string | null; id: string; digitando: boolean }): 'nada' | 'vitais' | 'tudo' | 'adiar' {
  if (o.aberta) return o.aberta !== o.id ? 'nada' : o.digitando ? 'vitais' : 'tudo';
  return o.digitando ? 'adiar' : 'tudo';
}

type Ctx = { role: 'gm' | 'player'; userId: string; store: Store; lista?: Tec[] };

function setPath(obj: any, path: string, v: unknown): void {
  const ks = path.split('.');
  let o = obj;
  for (const k of ks.slice(0, -1)) o = o[k];
  o[ks[ks.length - 1]] = v;
}
const getPath = (obj: any, path: string): any => path.split('.').reduce((o, k) => o?.[k], obj);

/** Lista de fichas e ficha aberta. Devolve a função que desmonta (para a assinatura ao vivo). */
export type FichasExtra = {
  /** Recebe o espaço embaixo da lista (o importador entra aqui). */
  onList?: (slot: HTMLElement) => void;
  /** Resolve a técnica i com a escolha do select (nome, ou '__ignorar'). */
  onFixTec?: (f: Ficha, nomeOriginal: string, escolha: string) => Ficha;
  /** Rola o teste de um atributo da ficha aberta. */
  onRolar?: (f: Ficha, atributo: Atributo) => void;
};
export type FichasPanel = { destroy(): void; abrir(r: Row): void };

export function mountFichas(el: HTMLElement, ctx: Ctx, extra: FichasExtra = {}): FichasPanel {
  const rows = new Map<string, Row>();
  const logs = new Map<string, string[]>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const sujos = new Map<string, Set<string>>(), versao = new Map<string, number>();
  let vivo = true, apagando: string | null = null;
  const marcar = (id: string, path: string) => {
    if (!sujos.has(id)) sujos.set(id, new Set());
    sujos.get(id)!.add(path.split('.')[0]);
    versao.set(id, (versao.get(id) ?? 0) + 1);
  };
  let aberta: string | null = null, aba: Aba = 'c', usarRd = true, erro = '', carregando = true, adiado = false;

  const pode = (r: Row) => ctx.role === 'gm' || r.owner === ctx.userId;
  const digitando = () => {
    const a = document.activeElement as HTMLElement | null;
    return !!a && el.contains(a) && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && (a as HTMLInputElement).type !== 'checkbox'));
  };

  const item = (r: Row) => `<button class="card item" data-open="${esc(r.id)}"><span class="fx"><span class="cr">${esc(r.data.nome) || 'Sem nome'}</span>
<span class="mu">PV ${milhar(r.data.pv[0])} / ${milhar(r.data.pv[1])} · CH ${milhar(r.data.ch[0])} / ${milhar(r.data.ch[1])}</span></span>${
    r.is_npc ? '<span class="tg">NPC</span>' : ''}${!pode(r) ? '<span class="tg">só leitura</span>' : ''}</button>`;

  function listaHtml(): string {
    const todas = [...rows.values()].sort((a, b) => (a.data.nome || '').localeCompare(b.data.nome || ''));
    let h = '<h2>Fichas</h2>';
    if (erro) h += `<p class="warn">${esc(erro)}</p>`;
    if (carregando) h += '<p class="mu">Carregando…</p>';
    else if (ctx.role === 'gm') h += todas.map(item).join('') || '<p class="mu">Nenhuma ficha ainda.</p>';
    else {
      const minhas = todas.filter(r => r.owner === ctx.userId), outras = todas.filter(r => r.owner !== ctx.userId);
      h += '<div class="sh">Suas fichas</div>' + (minhas.map(item).join('') || '<p class="mu">Você ainda não tem ficha. Importe a do Discord abaixo.</p>');
      if (outras.length) h += '<div class="sh">Outros jogadores</div>' + outras.map(item).join('');
    }
    return h + '<div data-slot></div>';
  }

  function render(): void {
    if (!vivo) return;
    adiado = false;
    const r = aberta ? rows.get(aberta) : undefined;
    if (!r) {
      aberta = null;
      el.innerHTML = listaHtml();
      extra.onList?.(el.querySelector<HTMLElement>('[data-slot]')!);
      return;
    }
    const X = maxes(r.data), aviso: SheetOpts['avisoMax'] = {};
    if (r.data.pv[1] !== X.pv) aviso.pv = X.pv;
    if (r.data.ch[1] !== X.ch) aviso.ch = X.ch;
    el.innerHTML = `<div class="row sp"><button class="btn sm" data-voltar>← Fichas</button>${ctx.role === 'gm'
      ? `<button class="btn sm" data-apagar>${apagando === r.id ? 'Clique de novo para apagar' : 'Apagar ficha'}</button>` : ''}</div>` +
      sheetHtml(r.data, { aba, podeEditar: pode(r), avisoMax: aviso, lista: ctx.lista, log: logs.get(r.id), usarRd, rolavel: !!extra.onRolar });
    const e = el.querySelector('[data-err]');
    if (e) e.textContent = erro;
  }

  function patchVitais(r: Row): void {
    for (const k of ['pv', 'ch'] as const) {
      const [a, b] = r.data[k];
      const num = el.querySelector(`[data-vnum="${k}"]`), bar = el.querySelector<HTMLElement>(`[data-vbar="${k}"]`);
      if (num) num.textContent = `${milhar(a)} / ${milhar(b)}`;
      if (bar) bar.style.width = `${pct(a, b)}%`;
    }
  }

  function salvarDepois(id: string, ms = 600): void {
    clearTimeout(timers.get(id));
    timers.set(id, setTimeout(() => { void salvarAgora(id); }, ms));
  }
  async function salvarAgora(id: string): Promise<void> {
    clearTimeout(timers.get(id));
    timers.delete(id);
    const r = rows.get(id);
    if (!r) return;
    const v = versao.get(id);
    try {
      const volta = await ctx.store.save(r);
      if (versao.get(id) === v) sujos.delete(id);
      const local = rows.get(id);
      // O banco só muda os valores atuais de PV/Chakra; o resto local pode ser mais novo.
      if (local) { local.data.pv[0] = volta.data.pv[0]; local.data.ch[0] = volta.data.ch[0]; patchVitais(local); }
    } catch (e) { mostrarErro((e as Error).message); }
  }
  function mostrarErro(m: string): void {
    if (!vivo) return;
    erro = m;
    const e = el.querySelector('[data-err]');
    if (e) e.textContent = m; else render();
  }

  async function aplicar(k: 'pv' | 'ch'): Promise<void> {
    const r = aberta ? rows.get(aberta) : undefined;
    const inp = el.querySelector<HTMLInputElement>(`[data-delta="${k}"]`);
    if (!r || !inp) return;
    const d = parseDelta(inp.value);
    if (d === null) return mostrarErro('Use + ou − e um número, como -300');
    erro = '';
    try {
      if (timers.has(r.id)) await salvarAgora(r.id);
      const comRd = k === 'pv' && usarRd && d < 0;
      const v = await ctx.store.vital(r.id, k, d, comRd);
      r.data[k][0] = v.atual;
      const rot = k === 'pv' ? 'PV' : 'Chakra';
      const rd = comRd && v.aplicado !== d && v.atual > 0 ? ` (RD ${milhar(Math.min(r.data.rd, -d))})` : '';
      const l = logs.get(r.id) ?? [];
      l.unshift(`${rot} ${v.aplicado >= 0 ? '+' : '−'}${milhar(Math.abs(v.aplicado))}${rd}`);
      logs.set(r.id, l.slice(0, 3));
      render();
    } catch (e) { mostrarErro((e as Error).message); }
  }

  async function copiar(): Promise<void> {
    const r = aberta ? rows.get(aberta) : undefined;
    if (!r) return;
    const texto = toDiscord(r.data), msg = el.querySelector('[data-cpmsg]');
    try {
      await navigator.clipboard.writeText(texto);
      if (msg) msg.textContent = 'Copiado, é só colar no Discord';
    } catch {
      const box = el.querySelector('[data-cpbox]');
      if (!box) return;
      box.innerHTML = '<textarea class="in tall" readonly aria-label="Ficha no modelo do Discord"></textarea>';
      const ta = box.querySelector('textarea')!;
      ta.value = texto; ta.focus(); ta.select();
      if (msg) msg.textContent = 'Selecionado: aperte Ctrl+C';
    }
  }

  const onClick = (ev: Event) => {
    const t = (ev.target as HTMLElement).closest<HTMLElement>('button');
    if (!t || !el.contains(t)) return;
    const r = aberta ? rows.get(aberta) : undefined, ds = t.dataset;
    if (ds.open) { aberta = ds.open; aba = 'c'; erro = ''; apagando = null; render(); return; }
    if ('voltar' in ds) { aberta = null; erro = ''; apagando = null; render(); return; }
    if ('apagar' in ds && r && ctx.role === 'gm') {
      if (apagando !== r.id) { apagando = r.id; render(); return; }
      const id = r.id;
      apagando = null;
      clearTimeout(timers.get(id)); timers.delete(id);
      ctx.store.remove(id).then(() => { rows.delete(id); if (aberta === id) aberta = null; render(); })
        .catch(e => mostrarErro((e as Error).message));
      return;
    }
    if (ds.aba) { aba = ds.aba as Aba; render(); return; }
    if ('copy' in ds) { void copiar(); return; }
    if (!r || !pode(r)) return;
    if (ds.rolar) { extra.onRolar?.(r.data, ds.rolar as Atributo); return; }
    if (ds.ap) { void aplicar(ds.ap as 'pv' | 'ch'); return; }
    if (ds.fix) {
      const k = ds.fix as 'pv' | 'ch', m = maxes(r.data)[k];
      r.data[k] = [Math.min(r.data[k][0], m), m];
      marcar(r.id, k); render(); void salvarAgora(r.id); return;
    }
    if (ds.pip) {
      const i = Number(ds.i), v = Number(getPath(r.data, ds.pip)) || 0;
      setPath(r.data, ds.pip, v === i + 1 ? i : i + 1);
      marcar(r.id, ds.pip); render(); salvarDepois(r.id); return;
    }
    if (ds.pq) {
      const it = r.data.pouch[Number(ds.pq)];
      it[1] = Math.max(0, Math.min(it[2], it[1] + Number(ds.dl)));
      marcar(r.id, 'pouch'); render(); salvarDepois(r.id); return;
    }
    if (ds.pdel) { r.data.pouch.splice(Number(ds.pdel), 1); marcar(r.id, 'pouch'); render(); salvarDepois(r.id); return; }
    if ('padd' in ds) {
      const nome = el.querySelector<HTMLInputElement>('[data-pnome]')?.value.trim() ?? '';
      const max = Math.max(1, Number(el.querySelector<HTMLInputElement>('[data-pmax]')?.value) || 1);
      if (!nome) return mostrarErro('Escreva o nome do item');
      r.data.pouch.push([nome, max, max]); erro = '';
      marcar(r.id, 'pouch'); render(); salvarDepois(r.id);
    }
  };
  const onChange = (ev: Event) => {
    const t = ev.target as HTMLInputElement;
    const r = aberta ? rows.get(aberta) : undefined;
    if ('userd' in t.dataset) { usarRd = t.checked; return; }
    if (!r || !pode(r)) return;
    if (t.dataset.k && t.dataset.t !== 's') {
      let v = Math.trunc(Number(t.value)) || 0;
      if (t.dataset.k === 'nivel') v = Math.max(1, v);
      setPath(r.data, t.dataset.k, v);
      marcar(r.id, t.dataset.k); render(); salvarDepois(r.id); return;
    }
    if (t.dataset.k === 'faixa') { setPath(r.data, 'faixa', t.value); marcar(r.id, 'faixa'); render(); salvarDepois(r.id); return; }
    if (t.dataset.fixt !== undefined && extra.onFixTec && t.value) {
      const tec = r.data.tecs[Number(t.dataset.fixt)];
      if (tec) { r.data = extra.onFixTec(r.data, tec.n, t.value); marcar(r.id, 'tecs'); render(); salvarDepois(r.id); }
    }
  };
  const onInput = (ev: Event) => {
    const t = ev.target as HTMLInputElement;
    const r = aberta ? rows.get(aberta) : undefined;
    if (t.dataset.delta !== undefined) { const e = el.querySelector('[data-err]'); if (e) e.textContent = ''; erro = ''; return; }
    if (!r || !pode(r) || !t.dataset.k || t.dataset.t !== 's' || t.tagName === 'SELECT') return;
    setPath(r.data, t.dataset.k, t.value);
    marcar(r.id, t.dataset.k);
    salvarDepois(r.id, 900);
  };
  const onKey = (ev: KeyboardEvent) => {
    const t = ev.target as HTMLElement;
    if (ev.key === 'Enter' && t.dataset.delta) { ev.preventDefault(); void aplicar(t.dataset.delta as 'pv' | 'ch'); }
  };
  const onBlur = () => { setTimeout(() => { if (adiado && !digitando()) render(); }, 0); };

  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  el.addEventListener('input', onInput);
  el.addEventListener('keydown', onKey);
  el.addEventListener('focusout', onBlur);

  const parar = ctx.store.subscribe((r, removida) => {
    if (removida) { rows.delete(r.id); if (aberta === r.id) aberta = null; render(); return; }
    const local = rows.get(r.id), meus = sujos.get(r.id);
    rows.set(r.id, local && meus?.size ? { ...r, data: mergeRemoto(local.data, r.data, meus) } : r);
    const como = decidirRedesenho({ aberta, id: r.id, digitando: digitando() });
    if (como === 'vitais') { patchVitais(rows.get(r.id)!); adiado = true; }
    else if (como === 'adiar') adiado = true;
    else if (como === 'tudo') render();
  });
  ctx.store.list().then(lst => { for (const r of lst) rows.set(r.id, r); carregando = false; render(); })
    .catch(e => { carregando = false; erro = (e as Error).message; render(); });
  render();

  return {
    destroy() {
      vivo = false;
      parar();
      for (const id of [...timers.keys()]) void salvarAgora(id);
      el.removeEventListener('click', onClick); el.removeEventListener('change', onChange);
      el.removeEventListener('input', onInput); el.removeEventListener('keydown', onKey); el.removeEventListener('focusout', onBlur);
    },
    abrir(r: Row) { rows.set(r.id, r); aberta = r.id; aba = 'j'; erro = ''; render(); },
  };
}
