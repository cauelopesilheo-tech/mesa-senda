export type Faixa = 'Reduzido' | 'Comum' | 'Elevado' | 'Alto' | 'Colossal';
export type Atributo = 'FOR' | 'AGI' | 'CON' | 'INT' | 'PER' | 'ESP';
export const ATRIBUTOS: readonly Atributo[] = ['FOR', 'AGI', 'CON', 'INT', 'PER', 'ESP'];
export const DATABOOK = ['Ninjutsu', 'Taijutsu', 'Genjutsu', 'Fuinjutsu', 'Bukijutsu', 'Iryō-ninjutsu'] as const;
export const FAIXAS: Record<Faixa, number> = { Reduzido: -1, Comum: 0, Elevado: 1, Alto: 2, Colossal: 3 };

export type Ficha = {
  nome: string; cla: string; vila: string; idade: string; altura: string;
  nivel: number; rank: string; br: number; ideal: string; insp: [number, number];
  pv: [number, number]; ch: [number, number]; rd: number; pt: number;
  faixa: Faixa; bonusPv: number; bonusCh: number;
  at: Record<Atributo, number>; db: Record<string, number>;
  nat: [string, string, string]; maest: number;
  talentos: string; kekkei: string; ninpo: string; estilos: string;
  masters: { n: string; tipo: string }[];
  tecs: { n: string; m: string | null; c: string[] }[];
  invoc: string; biju: string; armas: string; ryo: number;
  missoes: [number, number, number, number, number];
  txt: { nindo: string; hist: string; pers: string; lig: string; comp: string; cur: string };
  pouch: [string, number, number][];
};

export function emptyFicha(): Ficha {
  return {
    nome: '', cla: '', vila: '', idade: '', altura: '', nivel: 1, rank: '', br: 0, ideal: '', insp: [0, 2],
    pv: [0, 0], ch: [0, 0], rd: 0, pt: 0, faixa: 'Comum', bonusPv: 0, bonusCh: 0,
    at: { FOR: 0, AGI: 0, CON: 0, INT: 0, PER: 0, ESP: 0 },
    db: Object.fromEntries(DATABOOK.map(d => [d, 0])),
    nat: ['', '', ''], maest: 0, talentos: '', kekkei: '', ninpo: '', estilos: '',
    masters: [], tecs: [], invoc: '', biju: '', armas: '', ryo: 0, missoes: [0, 0, 0, 0, 0],
    txt: { nindo: '', hist: '', pers: '', lig: '', comp: '', cur: '' }, pouch: [],
  };
}

const int = (v: unknown, min = -1e7, max = 1e7): number => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.trunc(n))) : 0;
};
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const obj = (v: unknown): Record<string, any> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, any> : {});
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const par = (v: unknown): [number, number] => { const a = arr(v); return [int(a[0], 0), int(a[1], 0)]; };

/**
 * Qualquer JSON vindo do banco vira uma Ficha bem formada: números inteiros, textos, só as áreas fixas do Databook
 * e tetos nos contadores. Quem tem conta pode gravar o que quiser na própria ficha; ninguém pode quebrar a tela dos outros.
 */
export function normalizeFicha(raw: unknown): Ficha {
  const r = obj(raw), e = emptyFicha(), at = obj(r.at), db = obj(r.db), txt = obj(r.txt);
  const insp = arr(r.insp), nat = arr(r.nat), mis = arr(r.missoes);
  return {
    nome: str(r.nome), cla: str(r.cla), vila: str(r.vila), idade: str(r.idade), altura: str(r.altura),
    nivel: Math.max(1, int(r.nivel, 1, 100)), rank: str(r.rank), br: int(r.br, 0, 20), ideal: str(r.ideal),
    insp: [int(insp[0], 0, 10), insp.length > 1 ? int(insp[1], 0, 10) : e.insp[1]],
    pv: par(r.pv), ch: par(r.ch), rd: int(r.rd, 0), pt: int(r.pt, 0),
    faixa: (Object.keys(FAIXAS) as Faixa[]).includes(r.faixa) ? r.faixa : e.faixa,
    bonusPv: int(r.bonusPv), bonusCh: int(r.bonusCh),
    at: Object.fromEntries(ATRIBUTOS.map(a => [a, int(at[a], -100, 1000)])) as Ficha['at'],
    db: Object.fromEntries(DATABOOK.map(d => [d, int(db[d], 0, 5)])),
    nat: [str(nat[0]), str(nat[1]), str(nat[2])], maest: int(r.maest, 0, 5),
    talentos: str(r.talentos), kekkei: str(r.kekkei), ninpo: str(r.ninpo), estilos: str(r.estilos),
    masters: arr(r.masters).map(m => ({ n: str(obj(m).n), tipo: str(obj(m).tipo) })),
    tecs: arr(r.tecs).map(t => { const o = obj(t); return { n: str(o.n), m: typeof o.m === 'string' ? o.m : null, c: arr(o.c).map(str) }; }),
    invoc: str(r.invoc), biju: str(r.biju), armas: str(r.armas), ryo: int(r.ryo, 0, 1e9),
    missoes: [0, 1, 2, 3, 4].map(i => int(mis[i], 0, 1e5)) as Ficha['missoes'],
    txt: { nindo: str(txt.nindo), hist: str(txt.hist), pers: str(txt.pers), lig: str(txt.lig), comp: str(txt.comp), cur: str(txt.cur) },
    pouch: arr(r.pouch).slice(0, 100).map(p => { const a = arr(p); const max = int(a[2], 0, 1e5); return [str(a[0]), Math.min(int(a[1], 0, 1e5), max), max] as [string, number, number]; }),
  };
}
