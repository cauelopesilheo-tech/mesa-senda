export type PanelId = 'fichas' | 'notas' | 'auto' | 'roleta' | 'dados' | 'recursos' | 'diag';

export const PANELS: readonly PanelId[] = ['fichas', 'notas', 'auto', 'roleta', 'dados', 'recursos', 'diag'];

export const LABELS: Record<PanelId, string> = {
  fichas: 'Fichas', notas: 'Anotações', auto: 'Rolagem automática', roleta: 'Roleta',
  dados: 'Dados', recursos: 'Recursos', diag: 'Diagnóstico',
};

const ICONS: Record<PanelId, string> = {
  fichas: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="11" r="2.5"/><path d="M5.5 17c.7-2 2-3 3.5-3s2.8 1 3.5 3M14 9h4M14 13h4"/>',
  notas: '<path d="M6 3h11a2 2 0 012 2v14a2 2 0 01-2 2H6z"/><path d="M6 3v18M10 8h6M10 12h6"/>',
  auto: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  roleta: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 3v6M21 12h-6M5.6 18.4l4.3-4.3"/>',
  dados: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
  recursos: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  diag: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
};

/** O painel alvo está na tela? (escolhido na barra e com a janela da extensão aberta no Owlbear) */
export const painelVisivel = (atual: PanelId | null, janelaAberta: boolean, alvo: PanelId) => janelaAberta && atual === alvo;

/** Clicar no painel aberto fecha; clicar em outro troca. */
export function toggle(current: PanelId | null, clicked: PanelId): PanelId | null {
  return current === clicked ? null : clicked;
}

export function mountBar(root: HTMLElement, onChange: (p: PanelId | null) => void): { abrir(p: PanelId): void } {
  let open: PanelId | null = null;
  const nav = document.createElement('nav');
  nav.className = 'bar';
  nav.setAttribute('aria-label', 'Painéis do Senda');
  const render = () => {
    nav.innerHTML = PANELS.map(p =>
      `<button class="ib${p === open ? ' on' : ''}" data-p="${p}" aria-label="${LABELS[p]}" aria-pressed="${p === open}" title="${LABELS[p]}">` +
      `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[p]}</svg></button>`
    ).join('');
    nav.querySelectorAll<HTMLButtonElement>('[data-p]').forEach(b => {
      b.onclick = () => { open = toggle(open, b.dataset.p as PanelId); render(); onChange(open); };
    });
  };
  render();
  root.appendChild(nav);
  return { abrir(p) { open = p; render(); onChange(open); } };
}
