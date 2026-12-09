async function resolveSupabaseConfig() {
  let supabaseUrl =
    window.__ENV__?.SUPABASE_URL ||
    window.__SUPABASE_URL__ ||
    '';
  let supabaseAnonKey =
    window.__ENV__?.SUPABASE_ANON_KEY ||
    window.__SUPABASE_ANON_KEY__ ||
    '';

  if (!supabaseUrl || !supabaseAnonKey) {
    try {
      const response = await fetch('/api/config', { cache: 'no-store' });
      if (response.ok) {
        const apiEnv = await response.json();
        supabaseUrl = supabaseUrl || apiEnv.supabaseUrl || apiEnv.SUPABASE_URL || '';
        supabaseAnonKey =
          supabaseAnonKey || apiEnv.supabaseAnonKey || apiEnv.SUPABASE_ANON_KEY || '';
      }
    } catch (err) {
      console.error('Unable to load Supabase config from /api/config:', err);
    }
  }

  return { supabaseUrl, supabaseAnonKey };
}

async function initSupabaseClient() {
  const { supabaseUrl, supabaseAnonKey } = await resolveSupabaseConfig();

  if (!supabaseUrl || !supabaseAnonKey) {
    console.error('Missing Supabase URL or Anon Key from /api/config.');
    return null;
  }

  if (window.supabase?.createClient) {
    return window.supabase.createClient(supabaseUrl, supabaseAnonKey);
  }

  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
  return createClient(supabaseUrl, supabaseAnonKey);
}

export const supabaseClient = await initSupabaseClient();