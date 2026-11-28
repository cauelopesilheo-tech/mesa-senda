import { esc } from '../ui/esc';
import { normNota, type Nota, type Notas } from './store';

export { normNota };

/** Uma nota: o mestre edita e mostra/esconde; o jogador só lê. */
export function notaHtml(n: Nota, souMestre: boolean): string {
  const id = esc(n.id);
  if (!souMestre) return `<div class="card nota"><b>${esc(n.titulo) || 'Sem título'}</b><div class="txt">${esc(n.corpo)}</div></div>`;
  return `<div class="card nota" data-nota="${id}">
<input class="in" data-titulo="${id}" maxlength="80" value="${esc(n.titulo)}" aria-label="Título da nota">
<textarea class="in" data-corpo="${id}" maxlength="4000" aria-label="Texto da nota">${esc(n.corpo)}</textarea>
<div class="row sp"><label class="chk"><input type="checkbox" data-vis="${id}"${n.visivel ? ' checked' : ''}> mostrar aos jogadores</label>
<button class="btn sm" data-apagar="${id}">Apagar</button></div></div>`;
}

/**
 * ouvirMudanca: aviso do mestre (broadcast sem conteúdo) de que alguma nota mudou. Esconder uma nota não chega
 * ao jogador pelo tempo real (a RLS filtra a linha), então o jogador relê a lista quando ouve o aviso.
 */
export function mountNotas(el: HTMLElement, ctx: { role: 'gm' | 'player'; notas: Notas; ouvirMudanca?: (cb: () => void) => () => void }): { destroy(): void } {
  const souMestre = ctx.role === 'gm';
  let notas: Nota[] = [], vivo = true, erro = '', carregando = true, apagando: string | null = null, adiado = false;
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const digitando = () => { const a = document.activeElement; return !!a && el.contains(a) && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT'); };

  function render(): void {
    if (!vivo) return;
    adiado = false;
    el.innerHTML = `<h2>Anotações</h2>${erro ? `<p class="warn">${esc(erro)}</p>` : ''}
${souMestre ? '<button class="btn pr wide" data-nova>Nova nota</button>' : ''}
${carregando ? '<p class="mu">Carregando…</p>' : notas.map(n => notaHtml(n, souMestre)).join('') ||
      `<p class="mu">${souMestre ? 'Nenhuma nota ainda.' : 'O mestre ainda não mostrou nenhuma nota.'}</p>`}`;
    if (apagando) { const b = el.querySelector(`[data-apagar="${CSS.escape(apagando)}"]`); if (b) b.textContent = 'Clique de novo para apagar'; }
  }
  const recarregar = () => ctx.notas.listar().then(l => {
    // Notas sendo digitadas aqui não são trocadas pela versão do banco.
    notas = l.map(n => (timers.has(n.id) ? notas.find(x => x.id === n.id) ?? n : n));
    carregando = false;
    if (digitando()) adiado = true; else render();
  }).catch(e => { carregando = false; erro = (e as Error).message; render(); });
  const salvarDepois = (id: string) => {
    clearTimeout(timers.get(id));
    timers.set(id, setTimeout(() => {
      timers.delete(id);
      const n = notas.find(x => x.id === id);
      if (n) ctx.notas.salvar(n).catch(e => { erro = (e as Error).message; render(); });
    }, 800));
  };

  const onClick = (ev: Event) => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b || !el.contains(b) || !souMestre) return;
    if ('nova' in b.dataset) {
      ctx.notas.salvar({ titulo: 'Nota nova', corpo: '' }).then(n => { notas = [n, ...notas]; render(); })
        .catch(e => { erro = (e as Error).message; render(); });
    } else if (b.dataset.apagar) {
      const id = b.dataset.apagar;
      if (apagando !== id) { apagando = id; render(); return; }
      apagando = null;
      clearTimeout(timers.get(id)); timers.delete(id);
      ctx.notas.apagar(id).then(() => { notas = notas.filter(n => n.id !== id); render(); })
        .catch(e => { erro = (e as Error).message; render(); });
    }
  };
  const onInput = (ev: Event) => {
    const t = ev.target as HTMLInputElement;
    const id = t.dataset.titulo ?? t.dataset.corpo;
    const n = id ? notas.find(x => x.id === id) : undefined;
    if (!n || !souMestre) return;
    if (t.dataset.titulo !== undefined) n.titulo = t.value.slice(0, 80); else n.corpo = t.value.slice(0, 4000);
    salvarDepois(n.id);
  };
  const onChange = (ev: Event) => {
    const t = ev.target as HTMLInputElement;
    const n = t.dataset.vis ? notas.find(x => x.id === t.dataset.vis) : undefined;
    if (!n || !souMestre) return;
    n.visivel = t.checked;
    clearTimeout(timers.get(n.id)); timers.delete(n.id);
    ctx.notas.salvar(n).catch(e => { erro = (e as Error).message; render(); });
  };
  const onBlur = () => setTimeout(() => { if (adiado && !digitando()) render(); }, 0);
  el.addEventListener('click', onClick); el.addEventListener('input', onInput);
  el.addEventListener('change', onChange); el.addEventListener('focusout', onBlur);
  const parar = ctx.notas.assinar(() => { void recarregar(); });
  const pararAviso = ctx.ouvirMudanca?.(() => { void recarregar(); }) ?? (() => {});
  void recarregar();
  render();
  return {
    destroy() {
      vivo = false; parar(); pararAviso();
      for (const [id, t] of timers) { clearTimeout(t); const n = notas.find(x => x.id === id); if (n) void ctx.notas.salvar(n).catch(() => {}); }
      el.removeEventListener('click', onClick); el.removeEventListener('input', onInput);
      el.removeEventListener('change', onChange); el.removeEventListener('focusout', onBlur);
    },
  };
}
