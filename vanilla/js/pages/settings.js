import { getSupabaseConfig, saveSupabaseConfig } from '../config.js';
import { resetSupabaseClient } from '../supabase.js';
import { escapeHtml, showToast } from '../utils.js';

export function renderSettings(container) {
  const { url, anon } = getSupabaseConfig();
  container.innerHTML = `
    <div class="card" style="max-width:560px;">
      <h3 style="margin-bottom:12px;">Supabase Connection</h3>
      <p style="font-size:13px;color:var(--color-muted);margin-bottom:16px;">
        Enter your Supabase Project URL and Anon Key to connect to the live Postgres database. Leave blank to use built-in demo data.
      </p>
      <div class="field">
        <label>Supabase URL</label>
        <input id="sb-url" class="input mono" value="${escapeHtml(url)}" placeholder="https://xxxx.supabase.co" />
      </div>
      <div class="field">
        <label>Supabase Anon Key</label>
        <input id="sb-anon" class="input mono" type="password" value="${escapeHtml(anon)}" placeholder="eyJ..." />
      </div>
      <button id="btn-save-sb" class="btn btn-primary">Save Settings</button>
    </div>
  `;

  container.querySelector('#btn-save-sb').addEventListener('click', () => {
    const newUrl = container.querySelector('#sb-url').value;
    const newAnon = container.querySelector('#sb-anon').value;
    saveSupabaseConfig(newUrl, newAnon);
    resetSupabaseClient();
    showToast('Supabase settings saved');
  });
}
