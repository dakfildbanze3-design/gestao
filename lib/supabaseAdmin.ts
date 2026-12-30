import { createClient, SupabaseClient } from '@supabase/supabase-js';

let cachedAdminClient: SupabaseClient | null = null;
let cachedConfigFingerprint = '';

/**
 * Returns a server-only Supabase admin client using SUPABASE_SERVICE_ROLE_KEY.
 * Never import this module from Client Components.
 */
export function getSupabaseAdminClient(): SupabaseClient | null {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (
    !supabaseUrl ||
    !serviceRoleKey ||
    supabaseUrl.includes('your-project') ||
    serviceRoleKey.includes('your-service-role')
  ) {
    return null;
  }

  const fingerprint = `${supabaseUrl}::${serviceRoleKey}`;
  if (!cachedAdminClient || cachedConfigFingerprint !== fingerprint) {
    cachedAdminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    cachedConfigFingerprint = fingerprint;
  }

  return cachedAdminClient;
}

export function isSupabaseAdminConfigured(): boolean {
  return getSupabaseAdminClient() !== null;
}
