// Adaptador fino: o único lugar que cria o cliente Supabase.
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config';

// flowType implicit: dentro do Owlbear o iframe e o pop-up têm armazenamentos separados,
// então o fluxo PKCE (que guarda um segredo no navegador) não fecharia.
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
});
