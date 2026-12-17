// Configuration Supabase : renseigne l'URL et la clé publique anon de ton projet.
export const SUPABASE_URL = "https://yqqhvanwoxmnakmzaqya.supabase.co";
export const SUPABASE_ANON_KEY =  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlxcWh2YW53b3htbmFrbXphcXlhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjA1MjA4NzYsImV4cCI6MjA3NjA5Njg3Nn0.eEHQBsTKNP9_nQ6LqFBjVgx_9WX9pY1uyX7xaedvn0o'
;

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
