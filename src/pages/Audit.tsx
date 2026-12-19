import { ScrollText } from 'lucide-react';
import { Page, Card, Badge, Empty } from '../components/ui';
import { useClub } from '../lib/store';
import { fmtDateTime } from '../lib/time';

const ACTION_COLOR: Record<string, string> = {
  CARD_REPLACED: '#e0b64f', REFUND: '#60a5fa', ADJUSTMENT: '#fbbf24',
  CUSTOMER_CREATED: '#34d399', PACKAGE_SOLD: '#34d399',
};

export function Audit() {
  const { audit, ready } = useClub();

  if (!ready) return <div className="h-64 animate-pulse rounded-2xl bg-night-700/40" />;

  return (
    <Page title="Audit Log" subtitle="Every sensitive action: who, what, when, before and after">
      {audit.length === 0 ? (
        <Empty
          icon={<ScrollText className="h-7 w-7" />}
          title="No audit entries yet"
          detail="Sensitive actions (card replacement, refunds, adjustments, customer creation) are recorded here with before/after values."
        />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-night-600/40">
            {audit.slice(0, 100).map((a) => (
              <li key={a.id} className="px-5 py-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge color={ACTION_COLOR[a.action] ?? '#7b8fa3'}>{a.action}</Badge>
                  <span className="text-sm font-semibold text-night-100">{a.actor}</span>
                  <span className="text-xs text-night-400">on {a.entity}{a.entity_id ? ` · ${a.entity_id.slice(0, 8)}` : ''}</span>
                  <span className="ml-auto text-xs text-night-400">{fmtDateTime(a.created_at)}</span>
                </div>
                {a.reason && <p className="mt-1 text-xs text-night-300">Reason: {a.reason}</p>}
                {(a.before || a.after) && (
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {a.before && (
                      <div className="rounded-lg bg-danger/5 px-3 py-2 font-mono text-[11px] text-night-300">
                        <div className="mb-1 font-bold text-danger/80">before</div>
                        {JSON.stringify(a.before)}
                      </div>
                    )}
                    {a.after && (
                      <div className="rounded-lg bg-success/5 px-3 py-2 font-mono text-[11px] text-night-300">
                        <div className="mb-1 font-bold text-success/80">after</div>
                        {JSON.stringify(a.after)}
                      </div>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Page>
  );
}
