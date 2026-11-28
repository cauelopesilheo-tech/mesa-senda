import type { Expr, Vantagem } from './expr';

export type Detalhe = {
  termos: { n: number; d: number; sinal: 1 | -1; dados: number[] }[];
  mod: number; vantagem: Vantagem; d20: number[] | null; natural: number | null;
};
export type Linha = {
  id: number; criado: string; autor: string; autorNome: string; autorMestre: boolean; modo: 'publica' | 'mestre'; revelada: boolean;
  rotulo: string | null; expr: string | null; total: number | null; detalhe: Detalhe | null;
};

type Res = PromiseLike<{ data: any; error: { message: string } | null }>;
type Query = Res & { select(c?: string): Query; order(c: string, o?: object): Query; limit(n: number): Query };
type Channel = { on(ev: 'postgres_changes', f: object, cb: (p: any) => void): Channel; subscribe(): Channel; unsubscribe(): Promise<unknown> };
/** Recorte do SupabaseClient usado aqui. */
export type DadosDb = { from(t: 'rolagens' | 'rolagens_segredo'): Query; rpc(fn: string, args?: object): Res; channel(nome: string): Channel };

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : null);
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const obj = (v: unknown): Record<string, any> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, any> : {});
const nums = (v: unknown): number[] | null => (Array.isArray(v) && v.every(x => typeof x === 'number') ? v.map(x => Math.trunc(x)) : null);

function normDetalhe(v: unknown): Detalhe | null {
  const d = obj(v);
  if (!Array.isArray(d.termos)) return null;
  return {
    termos: d.termos.map((t: unknown) => {
      const o = obj(t);
      return { n: num(o.n) ?? 0, d: num(o.d) ?? 0, sinal: (o.sinal === -1 ? -1 : 1) as 1 | -1, dados: nums(o.dados) ?? [] };
    }),
    mod: num(d.mod) ?? 0,
    vantagem: d.vantagem === 'vantagem' || d.vantagem === 'desvantagem' ? d.vantagem : 'normal',
    d20: nums(d.d20), natural: num(d.natural),
  };
}

/** Linha do banco (e o segredo, se houver) → Linha bem formada. */
export function normLinha(raw: unknown, segredo?: unknown): Linha {
  const r = obj(raw), s = segredo ? obj(segredo) : null;
  const fonte = s && r.total == null ? s : r;
  return {
    id: num(r.id) ?? 0, criado: str(r.criado) ?? '', autor: str(r.autor) ?? '', autorNome: str(r.autor_nome) ?? 'Alguém', autorMestre: r.autor_mestre === true,
    modo: r.modo === 'mestre' ? 'mestre' : 'publica', revelada: r.revelada === true,
    rotulo: str(fonte.rotulo), expr: str(fonte.expr), total: num(fonte.total), detalhe: normDetalhe(fonte.detalhe),
  };
}

async function ok(p: Res): Promise<any> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
}
let canais = 0;

export function createDados(db: DadosDb) {
  return {
    async rolar(expr: Expr, o: { rotulo?: string; modo: 'publica' | 'mestre'; vantagem?: Vantagem }): Promise<Linha> {
      const r = await ok(db.rpc('rolar', {
        p_termos: expr.termos, p_mod: expr.mod, p_vantagem: o.vantagem ?? 'normal', p_rotulo: o.rotulo ?? null, p_modo: o.modo,
      }));
      return normLinha({ ...obj(r), modo: o.modo });
    },
    async listar(limite = 50): Promise<Linha[]> {
      const [linhas, segredos] = await Promise.all([
        ok(db.from('rolagens').select('*').order('id', { ascending: false }).limit(limite)),
        ok(db.from('rolagens_segredo').select('*').order('id', { ascending: false }).limit(limite)),
      ]);
      const seg = new Map<number, unknown>((Array.isArray(segredos) ? segredos : []).map(s => [num(obj(s).id) ?? 0, s]));
      return (Array.isArray(linhas) ? linhas : []).map(l => normLinha(l, seg.get(num(obj(l).id) ?? 0)))
        .sort((a, b) => b.id - a.id);
    },
    /** Avisa cada linha nova ou mudada (já com o segredo, se a pessoa puder ler) e cada remoção. */
    assinar(onLinha: (l: Linha) => void, onRemovida: (id: number) => void): () => void {
      const linhas = new Map<number, unknown>(), segredos = new Map<number, unknown>();
      const sufixo = `${++canais}-${Date.now().toString(36)}`;
      const a = db.channel(`rolagens-${sufixo}`).on('postgres_changes', { event: '*', schema: 'public', table: 'rolagens' }, p => {
        if (p.eventType === 'DELETE') {
          const id = num(obj(p.old).id) ?? 0;
          linhas.delete(id); segredos.delete(id); onRemovida(id);
          return;
        }
        const id = num(obj(p.new).id) ?? 0;
        linhas.set(id, p.new);
        onLinha(normLinha(p.new, segredos.get(id)));
      }).subscribe();
      const b = db.channel(`rolagens-segredo-${sufixo}`).on('postgres_changes', { event: '*', schema: 'public', table: 'rolagens_segredo' }, p => {
        if (p.eventType === 'DELETE') return;
        const id = num(obj(p.new).id) ?? 0;
        segredos.set(id, p.new);
        const l = linhas.get(id);
        if (l) onLinha(normLinha(l, p.new));
      }).subscribe();
      return () => { void a.unsubscribe(); void b.unsubscribe(); };
    },
    revelar: async (id: number) => { await ok(db.rpc('revelar_rolagem', { p_id: id })); },
    limpar: async () => { await ok(db.rpc('limpar_rolagens')); },
  };
}
export type Dados = ReturnType<typeof createDados>;
