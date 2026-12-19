import { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { Page, Card, Badge, Button, Empty, Modal } from '../components/ui';
import { useClub } from '../lib/store';
import { useToast } from '../components/Toast';
import * as api from '../lib/api';
import { fmtTime, fmtDate } from '../lib/time';

export function Bookings() {
  const { tables, customers, bookings, ready, refresh } = useClub();
  const { toast } = useToast();
  const [view, setView] = useState<'day' | 'week'>('day');
  const [dayOffset, setDayOffset] = useState(0);
  const [addOpen, setAddOpen] = useState(false);

  const days = useMemo(() => {
    const base = new Date();
    base.setHours(0, 0, 0, 0);
    return Array.from({ length: view === 'day' ? 1 : 7 }, (_, i) => {
      const d = new Date(base);
      d.setDate(d.getDate() + dayOffset + i);
      return d;
    });
  }, [view, dayOffset]);

  const hours = Array.from({ length: 15 }, (_, i) => i + 9); // 9:00 – 23:00

  const upcoming = bookings.filter((b) => b.status === 'CONFIRMED' || b.status === 'SEATED');

  if (!ready) return <div className="h-64 animate-pulse rounded-2xl bg-night-700/40" />;

  return (
    <Page
      title="Bookings"
      subtitle="Reservations mark tables as Reserved on the Live Floor shortly before start"
      actions={
        <>
          <div className="flex rounded-xl border border-night-600 bg-night-800/60 p-1">
            {(['day', 'week'] as const).map((v) => (
              <button key={v} onClick={() => setView(v)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${view === v ? 'bg-brass-500/20 text-brass-300' : 'text-night-300'}`}
              >{v === 'day' ? 'Day' : 'Week'}</button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <button onClick={() => setDayOffset((d) => d - (view === 'day' ? 1 : 7))} className="rounded-lg border border-night-600 p-2 text-night-200 hover:border-brass-500"><ChevronLeft className="h-4 w-4" /></button>
            <button onClick={() => setDayOffset(0)} className="rounded-lg border border-night-600 px-3 py-2 text-xs text-night-200 hover:border-brass-500">Today</button>
            <button onClick={() => setDayOffset((d) => d + (view === 'day' ? 1 : 7))} className="rounded-lg border border-night-600 p-2 text-night-200 hover:border-brass-500"><ChevronRight className="h-4 w-4" /></button>
          </div>
          <Button onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> New booking</Button>
        </>
      }
    >
      <div className="overflow-x-auto">
        <div className={`grid min-w-[700px] gap-2`} style={{ gridTemplateColumns: `80px repeat(${tables.length}, minmax(120px, 1fr))` }}>
          <div />
          {tables.map((t) => (
            <div key={t.id} className="rounded-lg bg-night-700/40 px-3 py-2 text-center font-display text-sm font-bold text-night-100">{t.name}</div>
          ))}
          {hours.map((h) => (
            <MemoRow key={h} hour={h} tables={tables} bookings={bookings} days={days} />
          ))}
        </div>
      </div>

      <Card className="mt-5">
        <h3 className="mb-3 flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wider text-night-100">
          <CalendarDays className="h-4 w-4 text-brass-400" /> Upcoming reservations
        </h3>
        {upcoming.length === 0 ? (
          <p className="text-sm text-night-300">No upcoming bookings. Add one from the button above.</p>
        ) : (
          <ul className="space-y-2">
            {upcoming.slice(0, 10).map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-night-700/40 px-4 py-2.5">
                <div>
                  <div className="text-sm font-semibold text-night-100">{b.customer_name}</div>
                  <div className="text-xs text-night-400">{fmtDate(b.starts_at)} · {fmtTime(b.starts_at)} · {b.duration_minutes} min</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-night-300">{tables.find((t) => t.id === b.table_id)?.name}</span>
                  <Badge color={b.status === 'CONFIRMED' ? '#60a5fa' : '#34d399'}>{b.status}</Badge>
                  <button
                    onClick={async () => { await api.setBookingStatus(b.id, 'CANCELLED'); await refresh(); toast('info', 'Booking cancelled'); }}
                    className="rounded-lg px-2 py-1 text-[11px] font-bold text-danger hover:bg-danger/15"
                  >Cancel</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <NewBookingModal open={addOpen} onClose={() => setAddOpen(false)} />
    </Page>
  );
}

function MemoRow({ hour, tables, bookings, days }: {
  hour: number; tables: { id: string; name: string }[];
  bookings: { id: string; table_id: string; starts_at: string; customer_name: string; status: string; duration_minutes: number }[];
  days: Date[];
}) {
  return (
    <>
      <div className="flex items-center justify-end px-2 text-right text-[11px] text-night-400">{String(hour).padStart(2, '0')}:00</div>
      {tables.map((t) => {
        const b = bookings.find((bk) => {
          if (bk.table_id !== t.id) return false;
          const start = new Date(bk.starts_at);
          const d = days[0];
          const sameDay = start.toLocaleDateString('en-CA') === d.toLocaleDateString('en-CA');
          return sameDay && start.getHours() === hour;
        });
        return (
          <div key={t.id + hour} className="min-h-11 rounded-lg border border-night-600/40 bg-night-800/40 px-2 py-1">
            {b && (
              <div className="truncate rounded-md bg-info/15 px-2 py-1 text-[11px] font-semibold text-info" title={b.customer_name}>
                {b.customer_name}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

function NewBookingModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { tables, customers, refresh } = useClub();
  const { toast } = useToast();
  const [tableId, setTableId] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [date, setDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [time, setTime] = useState('19:00');
  const [duration, setDuration] = useState(60);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      const cust = customers.find((c) => c.id === customerId);
      await api.createBooking({
        table_id: tableId,
        customer_id: customerId || null,
        customer_name: cust?.name || name,
        phone: phone,
        starts_at: new Date(`${date}T${time}:00`).toISOString(),
        duration_minutes: duration,
        status: 'CONFIRMED',
      });
      toast('success', 'Booking created');
      await refresh();
      onClose();
    } catch (e) {
      toast('error', 'Could not create booking', e instanceof Error ? e.message : 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="New booking">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-night-300">Table</label>
          <select value={tableId} onChange={(e) => setTableId(e.target.value)} className="w-full">
            <option value="">Choose table…</option>
            {tables.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
        <div className="col-span-2">
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-night-300">Existing customer</label>
          <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="w-full">
            <option value="">Walk-in (enter name below)</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-night-300">Name</label>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Guest name" className="w-full" />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-night-300">Phone</label>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Optional" className="w-full" />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-night-300">Date</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full" />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-night-300">Time</label>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="w-full" />
        </div>
        <div className="col-span-2">
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-night-300">Duration: {duration} min</label>
          <input type="range" min={30} max={180} step={30} value={duration} onChange={(e) => setDuration(parseInt(e.target.value))} className="w-full" />
        </div>
      </div>
      <Button className="mt-4 w-full" disabled={!tableId || busy} onClick={submit}>Create booking</Button>
    </Modal>
  );
}
