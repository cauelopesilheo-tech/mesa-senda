const MAPA: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Escapa texto para pôr dentro de HTML (conteúdo ou atributo). */
export const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, c => MAPA[c]);
