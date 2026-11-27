import { OBR, buildShape } from '../obr';
import { esc } from '../ui/esc';
import { barGeometry } from './bar-geometry';
import { umPorVez } from './serial';
import type { Row, Store } from './store';
import { milhar } from './view';

export { barGeometry };

const MENU = 'senda/ligar-ficha';
const TAG = 'senda/barra-pv';
const ALTURA = 10;

type Ctx = { role: 'gm' | 'player'; store: Store; onPedirLigacao: (tokenId: string, tokenNome: string) => void };

/**
 * Menu "Ligar à ficha" (só o mestre) e barras de PV como itens locais.
 * Cada navegador desenha só as barras das fichas que consegue ler: o jogador não vê barra de NPC.
 * O vínculo fica em fichas.token_id, nunca na metadata do item.
 */
export function mountTokenLink(ctx: Ctx): () => void {
  const rows = new Map<string, Row>();
  let fila: ReturnType<typeof setTimeout> | null = null;
  const desenharDepois = () => { if (fila) clearTimeout(fila); fila = setTimeout(() => { desenharUmPorVez().catch(() => { /* tenta de novo na próxima mudança */ }); }, 120); };

  if (ctx.role === 'gm') {
    void OBR.contextMenu.create({
      id: MENU,
      icons: [{
        icon: '/mesa-senda/icon.svg', label: 'Ligar à ficha',
        filter: { roles: ['GM'], min: 1, max: 1, every: [{ key: 'layer', value: 'CHARACTER' }] },
      }],
      onClick(context) {
        const it = context.items[0];
        if (it) ctx.onPedirLigacao(it.id, it.name || 'token');
      },
    });
  }

  const desenharUmPorVez = umPorVez(desenhar);

  async function desenhar(): Promise<void> {
    if (!(await OBR.scene.isReady())) return;
    const velhas = await OBR.scene.local.getItems(i => i.metadata[TAG] === true);
    const ligadas = [...rows.values()].filter(r => r.token_id);
    const tokens = ligadas.length ? await OBR.scene.items.getItems(ligadas.map(r => r.token_id!)) : [];
    const novas = [];
    for (const tk of tokens) {
      const r = ligadas.find(x => x.token_id === tk.id);
      if (!r) continue;
      const caixa = await OBR.scene.items.getItemBounds([tk.id]);
      const g = barGeometry(r.data.pv, caixa.width);
      const pos = { x: caixa.min.x, y: caixa.max.y + 4 };
      const visivel = ctx.role === 'gm' || tk.visible;
      const base = (id: string, w: number, cor: string, z: number) => buildShape()
        .id(id).shapeType('RECTANGLE').width(w).height(ALTURA).position(pos)
        .fillColor(cor).fillOpacity(1).strokeWidth(0).strokeOpacity(0)
        .attachedTo(tk.id).layer('ATTACHMENT').zIndex(z).locked(true).disableHit(true).visible(visivel)
        .disableAttachmentBehavior(['SCALE', 'ROTATION'])
        .name(`PV ${milhar(r.data.pv[0])} / ${milhar(r.data.pv[1])}`)
        .metadata({ [TAG]: true }).build();
      novas.push(base(`senda-pv-fundo-${tk.id}`, g.width, '#17211b', 1));
      if (g.fill > 0) novas.push(base(`senda-pv-${tk.id}`, (g.width * g.fill) / 100, g.color, 2));
    }
    if (velhas.length) await OBR.scene.local.deleteItems(velhas.map(i => i.id));
    if (novas.length) await OBR.scene.local.addItems(novas);
  }

  const pararFichas = ctx.store.subscribe((r, removida) => {
    if (removida) rows.delete(r.id); else rows.set(r.id, r);
    desenharDepois();
  });
  const pararItens = OBR.scene.items.onChange(desenharDepois);
  const pararCena = OBR.scene.onReadyChange(pronta => { if (pronta) desenharDepois(); });
  ctx.store.list().then(l => { for (const r of l) rows.set(r.id, r); desenharDepois(); }).catch(() => { /* sem fichas, sem barras */ });

  return () => {
    pararFichas(); pararItens(); pararCena();
    if (ctx.role === 'gm') void OBR.contextMenu.remove(MENU);
  };
}

/** Tela "Ligar o token a qual ficha?". Liga a escolhida e solta qualquer outra ligada ao mesmo token. */
export function mountLigar(el: HTMLElement, o: { store: Store; tokenId: string; tokenNome: string; onFim: () => void }): void {
  let erro = '', rows: Row[] = [];
  const render = () => {
    const atual = rows.find(r => r.token_id === o.tokenId);
    el.innerHTML = `<h2>Ligar «${esc(o.tokenNome)}» a qual ficha?</h2>${erro ? `<p class="warn">${esc(erro)}</p>` : ''}
${rows.map(r => `<button class="card item" data-ligar="${esc(r.id)}"><span class="fx"><span class="cr">${esc(r.data.nome) || 'Sem nome'}</span><span class="mu">PV ${milhar(r.data.pv[0])} / ${milhar(r.data.pv[1])}</span></span>${r.is_npc ? '<span class="tg">NPC</span>' : ''}${r.token_id === o.tokenId ? '<span class="tg">ligada</span>' : ''}</button>`).join('') || '<p class="mu">Nenhuma ficha ainda. Importe uma no painel Fichas.</p>'}
<div class="row gap end">${atual ? '<button class="btn" data-soltar>Soltar deste token</button>' : ''}<button class="btn" data-fim>Cancelar</button></div>`;
  };
  const gravar = async (escolhida: string | null) => {
    try {
      if (escolhida) await o.store.setToken(escolhida, o.tokenId);
      else for (const r of rows.filter(x => x.token_id === o.tokenId)) await o.store.setToken(r.id, null);
      o.onFim();
    } catch (e) { erro = (e as Error).message; render(); }
  };
  el.onclick = ev => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b) return;
    if (b.dataset.ligar) void gravar(b.dataset.ligar);
    else if ('soltar' in b.dataset) void gravar(null);
    else if ('fim' in b.dataset) o.onFim();
  };
  el.innerHTML = '<p class="mu">Carregando fichas…</p>';
  o.store.list().then(l => { rows = l; render(); }).catch(e => { erro = (e as Error).message; render(); });
}
