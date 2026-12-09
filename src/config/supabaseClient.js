let cachedClient = null;
let initPromise = null;

async function fetchConfigFromApi() {
  try {
    const res = await fetch('/api/config', { cache: 'no-store' });
    if (!res.ok) return {};
    return await res.json();
  } catch (err) {
    console.error('Failed to fetch /api/config:', err);
    return {};
  }
}

export async function getSupabaseClient() {
  if (cachedClient) return cachedClient;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    let supabaseUrl =
      window.__ENV__?.SUPABASE_URL ||
      window.__SUPABASE_URL__ ||
      '';
    let supabaseAnonKey =
      window.__ENV__?.SUPABASE_ANON_KEY ||
      window.__SUPABASE_ANON_KEY__ ||
      '';

    if (!supabaseUrl || !supabaseAnonKey) {
      const apiEnv = await fetchConfigFromApi();
      supabaseUrl = supabaseUrl || apiEnv.supabaseUrl || apiEnv.SUPABASE_URL || '';
      supabaseAnonKey =
        supabaseAnonKey || apiEnv.supabaseAnonKey || apiEnv.SUPABASE_ANON_KEY || '';
    }

    if (!supabaseUrl || !supabaseAnonKey) {
      console.error('Supabase config missing from /api/config');
      return null;
    }

    if (window.supabase?.createClient) {
      cachedClient = window.supabase.createClient(supabaseUrl, supabaseAnonKey);
      return cachedClient;
    }

    const mod = await import('https://esm.sh/@supabase/supabase-js@2');
    cachedClient = mod.createClient(supabaseUrl, supabaseAnonKey);
    return cachedClient;
  })();

  const client = await initPromise;
  initPromise = null;
  return client;
}