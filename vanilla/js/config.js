export const BRAND = {
  fullName: 'Best Snooker Academy',
  shortName: 'BS Academy',
  mark: 'BS',
  description: 'Live floor, booking, member and wallet operations for a snooker academy.',
  themeStorageKey: 'best-snooker-academy-theme-v2',
  receiptFooter: 'Thank you for playing at Best Snooker Academy!',
};

export function getSupabaseConfig() {
  const url = localStorage.getItem('bs_supabase_url') || '';
  const anon = localStorage.getItem('bs_supabase_anon') || '';
  return { url, anon };
}

export function saveSupabaseConfig(url, anon) {
  localStorage.setItem('bs_supabase_url', url.trim());
  localStorage.setItem('bs_supabase_anon', anon.trim());
}
