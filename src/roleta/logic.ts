export const META = 'senda/roleta';
export const CANAL = 'senda/roleta-giro';
export const CORES = ['#e0662a', '#3c5044', '#7e9a78', '#b9411f', '#2f6f8f', '#8a6b4a'];
export const PADRAO = ['Faca', 'Avião de papel', 'Papel-bomba'];
export type Roleta = { itens: string[]; liberados: string[] };
export type Giro = { k: number; itens: string[]; voltas: number };

/** Mensagem de erro para um item novo, ou null se puder entrar. */
export function validarItem(texto: string, itens: string[]): string | null {
  const t = (texto || '').trim();
  if (!t) return 'Escreva um item primeiro';
  if (t.length > 40) return 'Até 40 caracteres';
  if (itens.length >= 12) return 'Máximo de 12 itens';
  return null;
}

/** Ângulo (graus, sentido horário) que deixa a fatia k sob o ponteiro, sempre girando para a frente. */
export function anguloFinal(k: number, n: number, atual: number, voltas: number): number {
  const alvo = 360 - ((k + 0.5) / n) * 360;
  const resto = ((atual % 360) + 360) % 360;
  return atual + voltas * 360 + (((alvo - resto) % 360) + 360) % 360;
}

/** Começa a animação: força o navegador a calcular o estilo atual antes, senão a roleta pula direto para o fim. */
export function aplicarGiro(svg: { style: { transition: string; transform: string }; getBoundingClientRect(): unknown }, angulo: number, ms: number): void {
  svg.getBoundingClientRect();
  svg.style.transition = `transform ${ms}ms cubic-bezier(.17,.67,.2,1)`;
  svg.style.transform = `rotate(${angulo}deg)`;
}

export const podeGirar = (papel: 'GM' | 'PLAYER', playerId: string, liberados: string[]) =>
  papel === 'GM' || liberados.includes(playerId);

/** Confere um giro recebido por broadcast contra os itens da sala. */
export function giroValido(msg: unknown, itens: string[]): msg is Giro {
  if (!msg || typeof msg !== 'object') return false;
  const m = msg as Record<string, unknown>;
  return Number.isInteger(m.k) && (m.k as number) >= 0 && (m.k as number) < itens.length &&
    Number.isInteger(m.voltas) && (m.voltas as number) >= 3 && (m.voltas as number) <= 8 &&
    Array.isArray(m.itens) && m.itens.length === itens.length && m.itens.every((x, i) => x === itens[i]);
}

/** Metadata da sala → roleta válida (itens de texto, até 12; liberados de texto). */
export function lerRoleta(v: unknown): Roleta {
  const o = v && typeof v === 'object' ? v as Record<string, unknown> : {};
  const itens = Array.isArray(o.itens) ? o.itens.filter((x): x is string => typeof x === 'string').map(x => x.slice(0, 40)).slice(0, 12) : [];
  const liberados = Array.isArray(o.liberados) ? o.liberados.filter((x): x is string => typeof x === 'string') : [];
  return { itens: itens.length ? itens : [...PADRAO], liberados };
}
