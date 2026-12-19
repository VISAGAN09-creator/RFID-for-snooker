import { useEffect, useState } from 'react';
import { UserCog, ShieldCheck, ShieldAlert } from 'lucide-react';
import { Page, Card, Badge, Avatar, Empty } from '../components/ui';
import { useClub } from '../lib/store';
import { formatPaise } from '../lib/money';
import { isToday } from '../lib/time';
import * as api from '../lib/api';
import type { StaffProfile } from '../lib/types';

export function Staff() {
  const { ledger, ready, customers } = useClub();
  const [staff, setStaff] = useState<StaffProfile[] | null>(null);

  useEffect(() => {
    api.fetchStaff().then(setStaff).catch(() => setStaff([]));
  }, []);

  if (!ready || staff === null) return <div className="h-64 animate-pulse rounded-2xl bg-night-700/40" />;

  return (
    <Page title="Staff & Roles" subtitle="Owner manages settings, refunds and staff. Staff run the counter, floor and canteen.">
      {staff.length === 0 ? (
        <Empty icon={<UserCog className="h-7 w-7" />} title="No staff profiles" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {staff.map((s) => {
            const todayTx = ledger.filter((l) => isToday(l.created_at) && l.staff_name.includes(s.full_name.split(' ')[0]));
            const cash = todayTx.filter((l) => l.method === 'CASH' && (l.txn_type === 'TOPUP')).reduce((a, l) => a + l.amount_paise, 0);
            const upi = todayTx.filter((l) => l.method === 'UPI' && (l.txn_type === 'TOPUP')).reduce((a, l) => a + l.amount_paise, 0);
            const topups = todayTx.filter((l) => l.txn_type === 'TOPUP').length;
            const refunds = todayTx.filter((l) => l.txn_type === 'REFUND').length;
            return (
              <Card key={s.id} className="space-y-4">
                <div className="flex items-center gap-4">
                  <Avatar name={s.full_name} size={52} color={s.role === 'OWNER' ? '#e0b64f' : undefined} />
                  <div className="flex-1">
                    <div className="font-display text-lg font-bold text-night-100">{s.full_name}</div>
                    <div className="flex items-center gap-2">
                      {s.role === 'OWNER'
                        ? <Badge color="#e0b64f"><ShieldCheck className="h-3 w-3" /> OWNER</Badge>
                        : <Badge color="#60a5fa"><ShieldAlert className="h-3 w-3" /> STAFF</Badge>}
                      <span className="text-xs text-night-400">{s.active ? 'on shift' : 'off shift'}</span>
                    </div>
                  </div>
                </div>
                <div>
                  <div className="mb-2 text-xs font-bold uppercase tracking-wider text-night-300">Today's shift summary</div>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="rounded-lg bg-night-700/50 px-2 py-2">
                      <div className="text-[9px] uppercase text-night-400">Cash</div>
                      <div className="text-sm font-bold text-success">{formatPaise(cash)}</div>
                    </div>
                    <div className="rounded-lg bg-night-700/50 px-2 py-2">
                      <div className="text-[9px] uppercase text-night-400">UPI</div>
                      <div className="text-sm font-bold text-info">{formatPaise(upi)}</div>
                    </div>
                    <div className="rounded-lg bg-night-700/50 px-2 py-2">
                      <div className="text-[9px] uppercase text-night-400">Top-ups</div>
                      <div className="text-sm font-bold text-night-100">{topups}</div>
                    </div>
                    <div className="rounded-lg bg-night-700/50 px-2 py-2">
                      <div className="text-[9px] uppercase text-night-400">Refunds</div>
                      <div className="text-sm font-bold text-night-100">{refunds}</div>
                    </div>
                  </div>
                </div>
                <p className="text-[11px] leading-relaxed text-night-400">
                  {s.role === 'OWNER'
                    ? 'Can do everything: edit settings, refund, adjust balances, manage staff and tables.'
                    : 'Can issue cards, recharge, start/stop sessions and sell canteen items.'}
                </p>
              </Card>
            );
          })}
        </div>
      )}
      <Card className="mt-4">
        <p className="text-xs text-night-300">
          Role-based access: refunds and balance adjustments are OWNER-only and always require a reason (see Ledger).
          This install currently has {customers.length} members tracked across {staff.length} staff accounts.
        </p>
      </Card>
    </Page>
  );
}
