import { ATRIBUTOS, type Ficha } from '../ficha/types';

export type Termo = { n: number; d: number; sinal: 1 | -1 };
export type Expr = { termos: Termo[]; mod: number };
export type Vantagem = 'normal' | 'vantagem' | 'desvantagem';

export const LIMITES = { dados: 100, termos: 10, faceMin: 2, faceMax: 1000, mod: 1000 } as const;

/** "2d6 + 4", "1d20 − 1d4 + 3" → termos e modificador, ou {erro} com a mensagem para o jogador. */
export function parseExpr(entrada: string): Expr | { erro: string } {
  const s = (entrada || '').replace(/\s+/g, '').replace(/[−–—]/g, '-').toLowerCase();
  if (!s) return { erro: 'Escreva uma expressão, como 2d6 + 4' };
  const partes = s.match(/[+-]?[^+-]*/g)!.filter((p, i, a) => p !== '' || i < a.length - 1);
  const termos: Termo[] = [];
  let mod = 0, contagem = 0;
  for (const p of partes) {
    const sinal: 1 | -1 = p.startsWith('-') ? -1 : 1;
    const corpo = p.replace(/^[+-]/, '');
    if (!corpo) return { erro: 'Expressão incompleta' };
    const m = corpo.match(/^(\d*)d(\d+)$/);
    if (m) {
      const n = m[1] === '' ? 1 : Number(m[1]), d = Number(m[2]);
      if (n < 1) return { erro: 'Role pelo menos 1 dado' };
      if (d < LIMITES.faceMin || d > LIMITES.faceMax) return { erro: `O dado precisa ter de ${LIMITES.faceMin} a ${LIMITES.faceMax} lados` };
      termos.push({ n, d, sinal });
      contagem++;
    } else if (/^\d+$/.test(corpo)) {
      mod += sinal * Number(corpo);
      contagem++;
    } else return { erro: 'Não entendi a expressão. Use algo como 2d6 + 4' };
  }
  if (!termos.length) return { erro: 'Coloque pelo menos um dado, como 1d20' };
  if (contagem > LIMITES.termos) return { erro: `No máximo ${LIMITES.termos} partes por rolagem` };
  if (termos.reduce((a, t) => a + t.n, 0) > LIMITES.dados) return { erro: `No máximo ${LIMITES.dados} dados por rolagem` };
  if (Math.abs(mod) > LIMITES.mod) return { erro: `O modificador vai de −${LIMITES.mod} a +${LIMITES.mod}` };
  return { termos, mod };
}

/** Exibição: "2d6 − 1d4 + 2". */
export function formatExpr(e: Expr): string {
  let s = '';
  e.termos.forEach((t, i) => {
    const txt = `${t.n}d${t.d}`;
    s += i === 0 ? (t.sinal < 0 ? `−${txt}` : txt) : ` ${t.sinal < 0 ? '−' : '+'} ${txt}`;
  });
  if (e.mod) s += ` ${e.mod < 0 ? '−' : '+'} ${Math.abs(e.mod)}`;
  return s;
}

const d20 = (mod: number): Expr => ({ termos: [{ n: 1, d: 20, sinal: 1 }], mod });

/** Rolagens da ficha pelo Livro de Regras. */
export function autoRolagens(f: Ficha): { rotulo: string; expr: Expr }[] {
  const at = f.at, br = Number(f.br) || 0;
  return [
    { rotulo: 'Iniciativa', expr: d20(at.AGI) },
    { rotulo: 'Esquiva', expr: d20(at.AGI) },
    { rotulo: 'Bloqueio', expr: d20(at.CON) },
    ...ATRIBUTOS.map(a => ({ rotulo: `Teste de ${a}`, expr: d20(at[a]) })),
    ...(['AGI', 'CON', 'ESP'] as const).map(a => ({ rotulo: `TR de ${a}`, expr: d20(at[a] + br) })),
  ];
}
