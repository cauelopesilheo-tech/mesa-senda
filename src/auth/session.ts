// Lógica de login sem dependência direta do Supabase: o cliente entra por parâmetro.

export type SessionTokens = { access_token: string; refresh_token: string };
type SessionMsg = SessionTokens & { type: 'senda-session' };

/** Só aceita a sessão vinda da página de retorno, na nossa própria origem. */
export function isSessionMessage(ev: MessageEvent, expectedOrigin: string): ev is MessageEvent<SessionMsg> {
  const d = ev.data as Partial<SessionMsg> | null;
  return ev.origin === expectedOrigin && !!d && d.type === 'senda-session'
    && typeof d.access_token === 'string' && d.access_token.length > 0
    && typeof d.refresh_token === 'string' && d.refresh_token.length > 0;
}

export type PopupDeps = {
  oauthUrl: () => Promise<string>;
  open: (url: string) => Window | null;
  /** Resolve com os tokens, ou null se a janela fechou sem login. */
  waitForSession: (win: Window) => Promise<SessionTokens | null>;
  setSession: (s: SessionTokens) => Promise<void>;
};

export async function loginWithDiscordPopup(deps: PopupDeps): Promise<'ok' | 'popup-blocked' | 'cancelled'> {
  const url = await deps.oauthUrl();
  const win = deps.open(url);
  if (!win) return 'popup-blocked';
  const s = await deps.waitForSession(win);
  if (!s) return 'cancelled';
  await deps.setSession(s);
  return 'ok';
}

/** Espera a mensagem da página de retorno; desiste quando a janela fecha. */
export function waitForSessionMessage(win: Window, origin: string, target: Window = window): Promise<SessionTokens | null> {
  return new Promise(resolve => {
    const onMsg = (ev: MessageEvent) => {
      if (!isSessionMessage(ev, origin)) return;
      done({ access_token: ev.data.access_token, refresh_token: ev.data.refresh_token });
    };
    const timer = setInterval(() => { if (win.closed) done(null); }, 500);
    const done = (v: SessionTokens | null) => { clearInterval(timer); target.removeEventListener('message', onMsg); resolve(v); };
    target.addEventListener('message', onMsg);
  });
}

type AuthEvents = { onAuthStateChange: (f: (event: string) => void) => { data: { subscription: { unsubscribe(): void } } } };

/** Avisa quando a sessão cai (saiu ou não conseguiu renovar). */
export function watchSession(auth: AuthEvents, onSessionLost: () => void): () => void {
  const { data } = auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') onSessionLost(); });
  return () => data.subscription.unsubscribe();
}

type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;

export async function ensureLinked(rpc: Rpc, obrPlayerId: string): Promise<{ role: 'gm' | 'player' }> {
  const { data, error } = await rpc('link_obr_player', { p_obr_id: obrPlayerId });
  if (error) throw new Error(error.message);
  const role = (data as { role?: string } | null)?.role === 'gm' ? 'gm' : 'player';
  return { role };
}
