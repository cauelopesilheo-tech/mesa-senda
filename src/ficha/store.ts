import { normalizeFicha, type Ficha } from './types';

export type Row = { id: string; owner: string | null; is_npc: boolean; token_id: string | null; data: Ficha };
export type Vital = { atual: number; max: number; aplicado: number };

type Res<T> = PromiseLike<{ data: T | null; error: { message: string } | null }>;
type Query = Res<any> & {
  select(cols?: string): Query; insert(v: object): Query; update(v: object): Query; delete(): Query;
  eq(col: string, v: unknown): Query; order(col: string, o?: object): Query; single(): Query;
};
type Channel = {
  on(ev: 'postgres_changes', filter: object, cb: (p: any) => void): Channel;
  subscribe(): Channel; unsubscribe(): Promise<unknown>;
};
/** Recorte do SupabaseClient que o store usa. */
export type DbLike = { from(t: 'fichas'): Query; rpc(fn: string, args: object): Res<any>; channel(name: string): Channel };

const norm = (r: any): Row => ({
  id: String(r?.id ?? ''), owner: r?.owner ?? null, is_npc: !!r?.is_npc,
  token_id: typeof r?.token_id === 'string' ? r.token_id : null, data: normalizeFicha(r?.data),
});

async function ok<T>(p: Res<T>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
}

let canais = 0;

export function createStore(db: DbLike) {
  return {
    list: async () => (await ok<any[]>(db.from('fichas').select('id, owner, is_npc, token_id, data').order('updated_at', { ascending: false })) ?? []).map(norm),
    /** Grava a ficha. Atualizar manda só data: dono, NPC e token mudam por funções do mestre. */
    async save(row: Omit<Row, 'id'> & { id?: string }): Promise<Row> {
      if (!row.id) {
        const { owner, is_npc, data } = row;
        return norm(await ok(db.from('fichas').insert({ owner, is_npc, token_id: null, data }).select().single()));
      }
      return norm(await ok(db.from('fichas').update({ data: row.data }).eq('id', row.id).select().single()));
    },
    /** Liga a ficha a um token (null solta). Só o mestre; solta qualquer outra ficha do mesmo token. */
    setToken: async (id: string, tokenId: string | null) => { await ok(db.rpc('set_ficha_token', { p_id: id, p_token: tokenId })); },
    remove: async (id: string) => { await ok(db.from('fichas').delete().eq('id', id)); },
    vital: (id: string, kind: 'pv' | 'ch', delta: number, useRd: boolean) =>
      ok<Vital>(db.rpc('apply_vital', { p_id: id, p_kind: kind, p_delta: delta, p_use_rd: useRd })),
    /** onChange recebe a linha nova; numa remoção recebe só o id e removida = true. */
    subscribe(onChange: (r: Row, removida?: boolean) => void): () => void {
      const ch = db.channel(`fichas-${++canais}-${Date.now().toString(36)}`).on('postgres_changes', { event: '*', schema: 'public', table: 'fichas' }, p => {
        if (p.eventType === 'DELETE') onChange({ id: p.old?.id } as Row, true);
        else onChange(norm(p.new), false);
      }).subscribe();
      return () => { void ch.unsubscribe(); };
    },
  };
}
export type Store = ReturnType<typeof createStore>;
