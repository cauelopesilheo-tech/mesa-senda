/** Campo de digitação com foco dentro do painel? */
export function digitandoEm(el: { contains(x: unknown): boolean }): boolean {
  const a = (globalThis as any).document?.activeElement as { tagName?: string; type?: string } | null;
  if (!a || !el.contains(a)) return false;
  return a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || (a.tagName === 'INPUT' && a.type !== 'checkbox');
}

/**
 * Redesenho que espera: se alguém está digitando ou com um select aberto no painel,
 * o redesenho fica para quando o foco sair. Evita perder o cursor e o que foi digitado.
 */
export function criarRedesenho(el: { contains(x: unknown): boolean; addEventListener(ev: 'focusout', f: () => void): void }, render: () => void): () => void {
  let adiado = false;
  el.addEventListener('focusout', () => setTimeout(() => { if (adiado && !digitandoEm(el)) { adiado = false; render(); } }, 0));
  return () => {
    if (digitandoEm(el)) { adiado = true; return; }
    adiado = false;
    render();
  };
}
