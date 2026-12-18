// Configuration Supabase : renseigne l'URL et la clé publique anon de ton projet.
export const SUPABASE_URL = "https://yqqhvanwoxmnakmzaqya.supabase.co";
export const SUPABASE_ANON_KEY = "COLLE_ICI_TA_CLE_ANON_PUBLIQUE";

// Le client est chargé depuis le CDN. Le jeu reste lançable sans connexion,
// mais les tirages de gages nécessitent une configuration Supabase valide.
let client = null;
export async function getSupabase() {
  if (client) return client;
  if (!SUPABASE_URL || SUPABASE_ANON_KEY.startsWith("COLLE_ICI")) return null;
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
  client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  return client;
}
