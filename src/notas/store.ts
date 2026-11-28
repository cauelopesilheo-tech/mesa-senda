export type Nota = { id: string; titulo: string; corpo: string; visivel: boolean; atualizada: string };

type Res = PromiseLike<{ data: any; error: { message: string } | null }>;
type Query = Res & {
  select(c?: string): Query; insert(v: object): Query; update(v: object): Query; delete(): Query;
  eq(c: string, v: unknown): Query; order(c: string, o?: object): Query; single(): Query;
};
type Channel = { on(ev: 'postgres_changes', f: object, cb: (p: any) => void): Channel; subscribe(): Channel; unsubscribe(): Promise<unknown> };
export type NotasDb = { from(t: 'notas'): Query; channel(nome: string): Channel };

const str = (v: unknown) => (typeof v === 'string' ? v : '');
export function normNota(v: unknown): Nota {
  const o = v && typeof v === 'object' ? v as Record<string, unknown> : {};
  return { id: str(o.id), titulo: str(o.titulo).slice(0, 80), corpo: str(o.corpo).slice(0, 4000), visivel: o.visivel === true, atualizada: str(o.atualizada) };
}
async function ok(p: Res): Promise<any> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
}
let canais = 0;

export function createNotas(db: NotasDb, o: { aoMudar?: () => void } = {}) {
  return {
    listar: async (): Promise<Nota[]> =>
      ((await ok(db.from('notas').select('*').order('atualizada', { ascending: false }))) ?? []).map(normNota),
    async salvar(n: Partial<Nota> & { titulo: string }): Promise<Nota> {
      const campos = { titulo: n.titulo.slice(0, 80), corpo: (n.corpo ?? '').slice(0, 4000), visivel: !!n.visivel };
      const r = !n.id ? await ok(db.from('notas').insert(campos).select().single())
        : await ok(db.from('notas').update(campos).eq('id', n.id).select().single());
      o.aoMudar?.();
      return normNota(r);
    },
    apagar: async (id: string) => { await ok(db.from('notas').delete().eq('id', id)); o.aoMudar?.(); },
    /** Qualquer mudança: o painel relê a lista (são poucas notas). */
    assinar(onMuda: () => void): () => void {
      const ch = db.channel(`notas-${++canais}-${Date.now().toString(36)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'notas' }, () => onMuda()).subscribe();
      return () => { void ch.unsubscribe(); };
    },
  };
}
export type Notas = ReturnType<typeof createNotas>;
