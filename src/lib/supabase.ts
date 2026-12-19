import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

if (!url || !anon) {
  // Fail loudly in dev; the shell env provides these automatically.
  console.warn('Supabase env vars missing — data layer will not reach the database.');
}

export const supabase = createClient(url || 'http://localhost:54321', anon || 'placeholder', {
  auth: { persistSession: false },
});
