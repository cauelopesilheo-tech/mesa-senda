/**
 * Embrulha uma tarefa assíncrona para rodar uma de cada vez.
 * Pedidos que chegam durante uma execução viram uma única execução depois dela.
 */
export function umPorVez(fn: () => Promise<void>): () => Promise<void> {
  let atual: Promise<void> | null = null, proxima: Promise<void> | null = null;
  const rodar = (): Promise<void> => {
    atual = fn().finally(() => { atual = null; });
    return atual;
  };
  return () => {
    if (!atual) return rodar();
    proxima ??= atual.catch(() => {}).then(() => { proxima = null; return rodar(); });
    return proxima;
  };
}
