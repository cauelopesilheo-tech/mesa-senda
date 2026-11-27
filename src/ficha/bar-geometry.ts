export const COR_PV = '#b9411f';

/** Barra de PV embaixo do token: largura do token e quanto (0–100) está cheio. */
export function barGeometry(pv: [number, number], tokenWidth: number): { width: number; fill: number; color: string } {
  const [atual, max] = pv;
  const fill = max > 0 ? Math.max(0, Math.min(100, (atual / max) * 100)) : 0;
  return { width: tokenWidth, fill, color: COR_PV };
}
