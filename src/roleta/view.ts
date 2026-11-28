import { OBR } from '../obr';
import { esc } from '../ui/esc';
import { anguloFinal, aplicarGiro, CANAL, CORES, giroValido, lerRoleta, META, podeGirar, validarItem, type Roleta } from './logic';
import { criarRedesenho } from '../ui/redesenho';

const DURACAO = 3400;

function rodaSvg(itens: string[]): string {
  const n = itens.length, r = 48;
  const pt = (a: number) => { const rad = (a - 90) * Math.PI / 180; return [50 + r * Math.cos(rad), 50 + r * Math.sin(rad)]; };
  return itens.map((t, i) => {
    const a0 = (i / n) * 360, a1 = ((i + 1) / n) * 360, [x0, y0] = pt(a0), [x1, y1] = pt(a1);
    const meio = (a0 + a1) / 2, rad = (meio - 90) * Math.PI / 180, tx = 50 + 30 * Math.cos(rad), ty = 50 + 30 * Math.sin(rad);
    const rot = meio > 180 ? meio + 90 : meio - 90;
    const rotulo = t.length > 14 ? t.slice(0, 13) + '…' : t;
    return `<path d="M50 50 L${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z" fill="${CORES[i % CORES.length]}" stroke="#17211b" stroke-width=".6"/>` +
      `<text x="${tx.toFixed(2)}" y="${ty.toFixed(2)}" fill="#f2eadb" font-size="${n > 8 ? 4.2 : 5.2}" text-anchor="middle" dominant-baseline="middle" transform="rotate(${rot.toFixed(1)} ${tx.toFixed(2)} ${ty.toFixed(2)})">${esc(rotulo)}</text>`;
  }).join('') + '<circle cx="50" cy="50" r="5" fill="#17211b" stroke="#f2eadb" stroke-width=".8"/>';
}

/** Roleta da sala: itens e liberados na metadata, giro por broadcast. */
export function mountRoleta(el: HTMLElement, ctx: { role: 'gm' | 'player' }): { destroy(): void } {
  let estado: Roleta = lerRoleta(undefined), meuId = '', minhaConexao = '', jogadores: { id: string; connectionId: string; name: string; role: 'GM' | 'PLAYER' }[] = [];
  let angulo = 0, girando = false, resultado = '', erro = '', vivo = true, novo = '';
  const souMestre = ctx.role === 'gm';
  const posso = () => souMestre || estado.liberados.includes(meuId);

  function render(): void {
    if (!vivo) return;
    const pode = posso();
    el.innerHTML = `<h2>Roleta</h2>
<div class="roda"><div class="ponteiro"></div><svg data-roda viewBox="0 0 100 100" width="220" height="220" style="transform:rotate(${angulo}deg)" role="img" aria-label="Roleta com ${estado.itens.length} itens">${rodaSvg(estado.itens)}</svg></div>
<div class="res" data-res aria-live="polite">${esc(resultado)}</div>
${estado.itens.map((t, i) => `<div class="card row sp">${esc(t)}${pode && !girando ? `<button class="x" data-rm="${i}" aria-label="Tirar ${esc(t)}">×</button>` : ''}</div>`).join('')}
${pode ? `<div class="row gap"><input class="in" data-novo placeholder="Shuriken" maxlength="40" aria-label="Item novo" value="${esc(novo)}"><button class="btn" data-add>+</button></div>
<div class="warn" data-erro>${esc(erro)}</div><button class="btn pr wide top" data-girar${girando ? ' disabled' : ''}>Girar para todos</button>`
      : '<p class="mu">Só o mestre gira a roleta.</p>'}
${souMestre ? `<div class="sh">Quem pode girar</div>${jogadores.filter(j => j.role === 'PLAYER').map(j =>
        `<label class="chk"><input type="checkbox" data-lib="${esc(j.id)}"${estado.liberados.includes(j.id) ? ' checked' : ''}> ${esc(j.name)}</label>`).join('') || '<p class="mu">Nenhum jogador na sala.</p>'}` : ''}`;
  }
  const mostrarErro = (m: string) => { erro = m; const e = el.querySelector('[data-erro]'); if (e) e.textContent = m; };
  const salvar = (r: Roleta) => OBR.room.setMetadata({ [META]: r }).catch(e => mostrarErro(String((e as Error).message ?? e)));

  function animar(k: number, itens: string[], voltas: number): void {
    girando = true; resultado = ''; render();
    angulo = anguloFinal(k, itens.length, angulo, voltas);
    const svg = el.querySelector<SVGSVGElement>('[data-roda]');
    if (svg) aplicarGiro(svg, angulo, DURACAO);
    setTimeout(() => { girando = false; resultado = `Saiu: ${itens[k]}`; render(); }, DURACAO + 50);
  }

  const onClick = (ev: Event) => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b || !el.contains(b) || !posso()) return;
    if (b.dataset.rm) {
      if (estado.itens.length <= 2) return mostrarErro('A roleta precisa de pelo menos 2 itens');
      void salvar({ ...estado, itens: estado.itens.filter((_, i) => i !== Number(b.dataset.rm)) });
    } else if ('add' in b.dataset) {
      const e = validarItem(novo, estado.itens);
      if (e) return mostrarErro(e);
      void salvar({ ...estado, itens: [...estado.itens, novo.trim()] });
      novo = ''; erro = '';
    } else if ('girar' in b.dataset && !girando) {
      if (estado.itens.length < 2) return mostrarErro('A roleta precisa de pelo menos 2 itens');
      const sorteio = new Uint32Array(2);
      crypto.getRandomValues(sorteio);
      const msg = { k: sorteio[0] % estado.itens.length, itens: [...estado.itens], voltas: 3 + (sorteio[1] % 4) };
      OBR.broadcast.sendMessage(CANAL, msg, { destination: 'ALL' }).catch(e => mostrarErro(String((e as Error).message ?? e)));
    }
  };
  const onInput = (ev: Event) => {
    const t = ev.target as HTMLInputElement;
    if ('novo' in t.dataset) { novo = t.value; if (erro) mostrarErro(''); }
  };
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key === 'Enter' && 'novo' in (ev.target as HTMLElement).dataset) { ev.preventDefault(); el.querySelector<HTMLButtonElement>('[data-add]')?.click(); }
  };
  const onChange = (ev: Event) => {
    const t = ev.target as HTMLInputElement;
    if (!t.dataset.lib || !souMestre) return;
    const id = t.dataset.lib;
    void salvar({ ...estado, liberados: t.checked ? [...new Set([...estado.liberados, id])] : estado.liberados.filter(x => x !== id) });
  };
  el.addEventListener('click', onClick); el.addEventListener('input', onInput);
  el.addEventListener('keydown', onKey); el.addEventListener('change', onChange);

  const pedir = criarRedesenho(el, () => { if (!girando) render(); });
  const pararMeta = OBR.room.onMetadataChange(m => { estado = lerRoleta(m[META]); pedir(); });
  const pararParty = OBR.party.onChange(p => {
    // Só redesenha se mudou quem está na sala (seleção de token e afins não importam aqui).
    const chave = (l: { id: string; name: string; role: string }[]) => l.map(j => `${j.id}:${j.name}:${j.role}`).sort().join('|');
    const mudou = chave(p) !== chave(jogadores);
    jogadores = p;
    if (mudou) pedir();
  });
  const pararGiro = OBR.broadcast.onMessage(CANAL, ev => {
    if (!giroValido(ev.data, estado.itens)) return;
    const quem = ev.connectionId === minhaConexao ? { id: meuId, role: souMestre ? 'GM' as const : 'PLAYER' as const }
      : jogadores.find(j => j.connectionId === ev.connectionId);
    if (!quem || !podeGirar(quem.role, quem.id, estado.liberados) || girando) return;
    animar(ev.data.k, ev.data.itens, ev.data.voltas);
  });
  Promise.all([OBR.room.getMetadata(), OBR.party.getPlayers(), OBR.player.getConnectionId()])
    .then(([m, p, c]) => { estado = lerRoleta(m[META]); jogadores = p; minhaConexao = c; meuId = OBR.player.id; render(); })
    .catch(e => { erro = String((e as Error).message ?? e); render(); });
  render();
  return {
    destroy() {
      vivo = false; pararMeta(); pararParty(); pararGiro();
      el.removeEventListener('click', onClick); el.removeEventListener('input', onInput);
      el.removeEventListener('keydown', onKey); el.removeEventListener('change', onChange);
    },
  };
}
