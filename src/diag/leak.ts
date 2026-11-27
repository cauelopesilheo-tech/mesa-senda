/** Nomes (ou ids) dos itens ocultos que chegaram a este navegador. */
export function hiddenItemsSeen(items: Array<{ id: string; visible: boolean; name?: string }>): string[] {
  return items.filter(i => i.visible === false).map(i => i.name || i.id);
}
