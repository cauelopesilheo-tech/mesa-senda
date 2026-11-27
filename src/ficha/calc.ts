import { FAIXAS, type Ficha } from './types';

export const norm = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();

export type Maxes = {
  pv: number; ch: number; basePv: number; baseCh: number; cla: number;
  extras: { label: string; valor: number; alvo: 'pv' | 'ch' }[];
};

/** Máximos pelas fórmulas do Livro de Regras 3.0. */
export function maxes(f: Ficha): Maxes {
  const n = Math.max(1, f.nivel || 1), con = f.at.CON || 0, esp = f.at.ESP || 0;
  const basePv = (15 + con + (5 + Math.floor(con / 2)) * (n - 1)) * 10;
  const baseCh = (12 + esp + (4 + Math.floor(esp / 2)) * (n - 1)) * 10;
  const cla = (FAIXAS[f.faixa] ?? 0) * n * 10;
  const t = norm(f.talentos || '');
  const extras: Maxes['extras'] = [];
  if (t.includes('reserva ampla')) extras.push({ label: `Reserva Ampla (+20 × ${n})`, valor: 20 * n, alvo: 'ch' });
  if (t.includes('corpo de ferro')) extras.push({ label: `Corpo de Ferro (+20 × ${n})`, valor: 20 * n, alvo: 'pv' });
  if (f.bonusPv) extras.push({ label: 'Outros bônus', valor: f.bonusPv, alvo: 'pv' });
  if (f.bonusCh) extras.push({ label: 'Outros bônus', valor: f.bonusCh, alvo: 'ch' });
  const soma = (alvo: 'pv' | 'ch') => extras.filter(e => e.alvo === alvo).reduce((a, e) => a + e.valor, 0);
  return { pv: basePv + soma('pv'), ch: baseCh + cla + soma('ch'), basePv, baseCh, cla, extras };
}

/** "-300", "+1.200", " - 5 " → número com sinal; sem sinal ou inválido → null. */
export function parseDelta(input: string): number | null {
  const s = (input || '').replace(/\s/g, '').replace(/\./g, '').replace(/[\u2212\u2013\u2014]/g, '-');
  const m = s.match(/^([+-])(\d+)$/);
  if (!m) return null;
  return (m[1] === '-' ? -1 : 1) * Number(m[2]);
}
