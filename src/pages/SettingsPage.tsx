import { useEffect, useState } from 'react';
import { Save, Volume2, Moon, Sun } from 'lucide-react';
import { Page, Card, Button, Badge, Empty } from '../components/ui';
import { useClub } from '../lib/store';
import { useToast } from '../components/Toast';
import { useTapOverlay } from '../components/TapOverlay';
import * as api from '../lib/api';
import type { Settings as SettingsT, ClubTable } from '../lib/types';

export function SettingsPage() {
  const { settings, tiers, bonusRules, tables, ready, refresh } = useClub();
  const { toast } = useToast();
  const { muted, setMuted } = useTapOverlay();
  const [form, setForm] = useState<SettingsT | null>(null);
  const [tableRows, setTableRows] = useState<ClubTable[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (settings && !form) setForm({ ...settings });
    if (tables.length && tableRows.length === 0) setTableRows(tables);
  }, [settings, tables, form, tableRows.length]);

  if (!ready || !form) return <div className="h-64 animate-pulse rounded-2xl bg-night-700/40" />;

  const set = <K extends keyof SettingsT>(k: K, v: SettingsT[K]) => setForm({ ...form, [k]: v });

  const save = async () => {
    setBusy(true);
    try {
      const { id, updated_at, ...patch } = form;
      await api.updateSettings(patch);
      for (const t of tableRows) {
        await supabaseUpdateTable(t.id, t.name, t.table_type, t.status, t.hourly_rate_paise);
      }
      toast('success', 'Settings saved', 'New rates apply to the next session.');
      await refresh();
    } catch (e) {
      toast('error', 'Could not save settings', e instanceof Error ? e.message : 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      title="Settings"
      subtitle="Club identity, pricing rules and tables. Rules can be changed anytime."
      actions={
        <Button onClick={save} disabled={busy}><Save className="h-4 w-4" /> {busy ? 'Saving…' : 'Save all'}</Button>
      }
    >
      <div className="grid gap-4 xl:grid-cols-2">
        {/* identity */}
        <Card className="space-y-3">
          <h3 className="font-display text-base font-bold text-night-100">Club identity</h3>
          <Labeled label="Club name"><input value={form.club_name} onChange={(e) => set('club_name', e.target.value)} /></Labeled>
          <Labeled label="Logo emoji"><input value={form.club_logo_emoji} onChange={(e) => set('club_logo_emoji', e.target.value)} className="w-20 text-center text-xl" /></Labeled>
          <Labeled label="Receipt footer"><input value={form.receipt_footer} onChange={(e) => set('receipt_footer', e.target.value)} /></Labeled>
          <div className="flex items-center gap-3 pt-1">
            <Button variant="outline" size="sm" onClick={() => setMuted(!muted)}>
              <Volume2 className="h-3.5 w-3.5" /> {muted ? 'Sounds off' : 'Sounds on'}
            </Button>
            <Button variant="outline" size="sm" onClick={() => {
              const next = document.documentElement.classList.contains('light') ? 'dark' : 'light';
              document.documentElement.classList.toggle('light', next === 'light');
              localStorage.setItem('cueclub-theme', next);
            }}>
              <Sun className="h-3.5 w-3.5" /> Toggle theme
            </Button>
          </div>
        </Card>

        {/* pricing */}
        <Card className="space-y-3">
          <h3 className="font-display text-base font-bold text-night-100">Snooker pricing</h3>
          <Labeled label="Billing mode">
            <select value={form.billing_mode} onChange={(e) => set('billing_mode', e.target.value as SettingsT['billing_mode'])}>
              <option value="PER_MINUTE">Per minute (₹5/min default)</option>
              <option value="FIXED_SLOT">Fixed slot (per hour block)</option>
            </select>
          </Labeled>
          <div className="grid grid-cols-2 gap-3">
            <Labeled label="Per-minute rate (₹)"><input type="number" value={form.per_minute_paise / 100} onChange={(e) => set('per_minute_paise', Math.round(parseFloat(e.target.value || '0') * 100))} /></Labeled>
            <Labeled label="Slot price (₹)"><input type="number" value={form.slot_price_paise / 100} onChange={(e) => set('slot_price_paise', Math.round(parseFloat(e.target.value || '0') * 100))} /></Labeled>
            <Labeled label="Slot length (min)"><input type="number" value={form.slot_minutes} onChange={(e) => set('slot_minutes', parseInt(e.target.value || '60'))} /></Labeled>
            <Labeled label="Min charge (min)"><input type="number" value={form.min_charge_minutes} onChange={(e) => set('min_charge_minutes', parseInt(e.target.value || '0'))} /></Labeled>
            <Labeled label="Round up to (min)"><input type="number" value={form.rounding_minutes} onChange={(e) => set('rounding_minutes', parseInt(e.target.value || '1'))} /></Labeled>
            <Labeled label="Low-balance alert (min)"><input type="number" value={form.low_balance_alert_minutes} onChange={(e) => set('low_balance_alert_minutes', parseInt(e.target.value || '10'))} /></Labeled>
          </div>
        </Card>

        {/* winner stays */}
        <Card className="space-y-3">
          <h3 className="font-display text-base font-bold text-night-100">Winner Stays rules</h3>
          <p className="text-xs text-night-400">Rules can be changed anytime.</p>
          <div className="grid grid-cols-2 gap-3">
            <Labeled label="Frame fee (₹)"><input type="number" value={form.frame_fee_paise / 100} onChange={(e) => set('frame_fee_paise', Math.round(parseFloat(e.target.value || '0') * 100))} /></Labeled>
            <Labeled label="Who pays">
              <select value={form.frame_payer} onChange={(e) => set('frame_payer', e.target.value as SettingsT['frame_payer'])}>
                <option value="LOSER_PAYS">Loser pays</option>
                <option value="ALL_PLAYERS_PAY">Both players split</option>
              </select>
            </Labeled>
          </div>
          <label className="flex items-center gap-2 text-sm text-night-100">
            <input type="checkbox" checked={form.winner_stays_enabled} onChange={(e) => set('winner_stays_enabled', e.target.checked)} className="h-4 w-4 accent-[#e0b64f]" />
            Winner Stays game enabled
          </label>
        </Card>

        {/* tables */}
        <Card className="space-y-3">
          <h3 className="font-display text-base font-bold text-night-100">Tables</h3>
          {tableRows.map((t, i) => (
            <div key={t.id} className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-2">
              <input value={t.name} onChange={(e) => setTableRows((rs) => rs.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
              <select value={t.table_type} onChange={(e) => setTableRows((rs) => rs.map((x, j) => j === i ? { ...x, table_type: e.target.value as ClubTable['table_type'] } : x))}>
                <option value="SNOOKER">Snooker</option>
                <option value="WINNER_STAYS">Winner Stays</option>
              </select>
              <select value={t.status} onChange={(e) => setTableRows((rs) => rs.map((x, j) => j === i ? { ...x, status: e.target.value as ClubTable['status'] } : x))}>
                <option value="FREE">Free</option>
                <option value="PLAYING">Playing</option>
                <option value="RESERVED">Reserved</option>
                <option value="MAINTENANCE">Maintenance</option>
              </select>
              <input type="number" value={(t.hourly_rate_paise ?? 0) / 100} title="Hourly rate ₹"
                onChange={(e) => setTableRows((rs) => rs.map((x, j) => j === i ? { ...x, hourly_rate_paise: Math.round(parseFloat(e.target.value || '0') * 100) } : x))}
                className="w-20" />
            </div>
          ))}
          <p className="text-[11px] text-night-400">Columns: name, type, floor status, hourly rate (₹).</p>
        </Card>

        {/* bonus rules */}
        <Card className="space-y-3">
          <h3 className="font-display text-base font-bold text-night-100">Recharge bonus rules</h3>
          {bonusRules.map((r) => (
            <div key={r.id} className="flex items-center justify-between rounded-xl bg-night-700/40 px-4 py-2.5">
              <span className="text-sm text-night-100">{r.label}</span>
              <Badge color={r.active ? '#34d399' : '#7b8fa3'}>{r.active ? 'active' : 'off'}</Badge>
            </div>
          ))}
          <p className="text-[11px] text-night-400">Bonus credit is recorded as a separate BONUS ledger entry.</p>
        </Card>

        {/* loyalty tiers (read-only summary + editor lives in Customers) */}
        <Card className="space-y-3">
          <h3 className="font-display text-base font-bold text-night-100">Loyalty tiers</h3>
          {tiers.map((t) => (
            <div key={t.id} className="flex items-center justify-between rounded-xl bg-night-700/40 px-4 py-2.5">
              <Badge color={t.color}>{t.name}</Badge>
              <span className="text-xs text-night-300">from ₹{t.min_lifetime_spend_paise / 100} lifetime · {t.perks}</span>
            </div>
          ))}
          <p className="text-[11px] text-night-400">Edit thresholds and perks from Customers → Loyalty tiers.</p>
        </Card>
      </div>
    </Page>
  );
}

async function supabaseUpdateTable(id: string, name: string, type: ClubTable['table_type'], status: ClubTable['status'], rate: number | null) {
  const { supabase } = await import('../lib/supabase');
  const { error } = await supabase.from('club_tables').update({ name, table_type: type, status, hourly_rate_paise: rate }).eq('id', id);
  if (error) throw error;
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-night-300">{label}</label>
      {children}
    </div>
  );
}
