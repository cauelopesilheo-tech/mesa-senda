export type Tec = [nome: string, livro: 'T' | 'N' | 'I' | 'B', rank: string, alcance: string];
export type Match = { ok: true; tec: Tec } | { ok: false; candidatas: string[] };

const chave = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

const cache = new WeakMap<Tec[], { t: Tec; k: string }[]>();
const indice = (lista: Tec[]) => {
  let i = cache.get(lista);
  if (!i) { i = lista.map(t => ({ t, k: chave(t[0]) })); cache.set(lista, i); }
  return i;
};

/** Acha a técnica dos livros que corresponde ao texto da ficha. */
export function matchTec(raw: string, lista: Tec[]): Match {
  const base = (raw || '').replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  if (!base) return { ok: false, candidatas: [] };
  const idx = indice(lista);
  const tentativas = [base];
  const pre = base.match(/^[^:]{2,24}:\s*(.+)$/);
  if (pre) tentativas.push(pre[1]);
  for (const q of tentativas) {
    const k = chave(q);
    if (k.length < 3) continue;
    const exato = idx.find(x => x.k === k);
    if (exato) return { ok: true, tec: exato.t };
    const pontas = idx.filter(x => x.k.endsWith(' ' + k) || x.k.startsWith(k + ' '));
    if (pontas.length === 1) return { ok: true, tec: pontas[0].t };
  }
  const palavras = chave(tentativas[tentativas.length - 1]).split(' ').filter(w => w.length > 2);
  const candidatas = idx
    .map(x => ({ n: x.t[0], s: palavras.filter(w => x.k.includes(w)).length }))
    .filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 6).map(x => x.n);
  return { ok: false, candidatas };
}

let carregada: Promise<Tec[]> | null = null;
/** Carrega public/tecnicas.json uma vez. */
export function loadTecnicas(): Promise<Tec[]> {
  carregada ??= fetch('./tecnicas.json').then(r => {
    if (!r.ok) throw new Error('não deu para carregar a lista de técnicas');
    return r.json() as Promise<Tec[]>;
  });
  return carregada;
}
