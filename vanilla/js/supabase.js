import { getSupabaseConfig } from './config.js';

let client = null;

export function getSupabase() {
  if (client) return client;
  const { url, anon } = getSupabaseConfig();
  if (!url || !anon || !window.supabase) {
    return null;
  }
  client = window.supabase.createClient(url, anon, {
    auth: { persistSession: false },
  });
  return client;
}

export function resetSupabaseClient() {
  client = null;
}
