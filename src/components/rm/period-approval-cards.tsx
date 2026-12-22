'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { api } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { TableSkeleton } from '@/components/ui/loading';

interface CardDay {
  date: string; day_of_month: number; day_name: string; day_short: string; day_abbr: string;
  attendance: string; client_status: string | null; color: string; future: boolean;
}
interface PeriodCard {
  placement_id: string;
  client?: { id: string; name: string | null; uses_app: boolean };
  staff: { first_name: string | null; full_name?: string; staff_code?: string | null; series_label: string | null };
  days: CardDay[];
  summary: { present: number; half_day: number; absent: number; leave: number; none: number; marked: number; total_days: number };
  approval: {
    status: 'PENDING' | 'APPROVED' | 'NOT_DUE' | 'BLOCKED'; can_approve: boolean; blocked_reason: string | null;
    changed_after_approval: boolean; approved_at: string | null; approved_via: string | null; approved_by: string | null; note: string | null;
  };
}
interface CardsResponse {
  period: { type: 'WEEK' | 'MONTH'; from: string; to: string; label: string; ended: boolean };
  previous: string; next: string;
  counts: { pending: number; blocked: number; approved: number; not_due: number };
  cards: PeriodCard[];
}

const DOT: Record<string, string> = {
  GREEN: 'bg-emerald-500', AMBER: 'bg-amber-400', RED: 'bg-rose-500', BLUE: 'bg-sky-500', PURPLE: 'bg-violet-500', GREY: 'bg-white/15',
};
const STATUS: Record<string, { label: string; cls: string }> = {
  PENDING: { label: 'Waiting for client', cls: 'border-amber-500/40 bg-amber-500/10 text-amber-200' },
  APPROVED: { label: 'Approved', cls: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200' },
  NOT_DUE: { label: 'Period not over', cls: 'border-white/15 bg-white/5 text-muted-foreground' },
  BLOCKED: { label: 'Day disputed', cls: 'border-violet-500/40 bg-violet-500/10 text-violet-200' },
};
const field = 'rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-foreground';
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function Card({ c, period, from, month }: { c: PeriodCard; period: 'week' | 'month'; from?: string; month?: string }) {
  const qc = useQueryClient();
  const [note, setNote] = useState('');
  const approve = useMutation({
    mutationFn: () => api.approvePeriodOnBehalf({ placement_id: c.placement_id, period, from, month, note: note.trim() }),
    onSuccess: () => {
      toast.success(`${c.staff.full_name ?? c.staff.first_name}: approved for ${c.client?.name ?? 'the client'} — the client is told.`);
      setNote('');
      qc.invalidateQueries({ queryKey: ['rm-period-cards'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const st = STATUS[c.approval.status] ?? STATUS.PENDING;
  const rows: CardDay[][] = [];
  for (let i = 0; i < c.days.length; i += 7) rows.push(c.days.slice(i, i + 7));
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-500/20 font-semibold text-violet-200">
            {(c.staff.first_name ?? '?')[0]}
          </div>
          <div>
            <p className="font-semibold">
              {c.staff.full_name ?? c.staff.first_name} <span className="text-muted-foreground font-normal">· {c.staff.series_label ?? 'Staff'}</span>
            </p>
            <p className="text-xs text-muted-foreground">
              {c.client?.name ?? 'Client'}{c.client && !c.client.uses_app ? ' · does not use the app' : ''}
            </p>
          </div>
        </div>
        <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${st.cls}`}>{st.label}</span>
      </div>

      <div className="space-y-2">
        {rows.map((row, ri) => (
          <div key={ri} className="grid grid-cols-7 gap-1 text-center">
            {row.map((d) => (
              <div key={d.date} title={`${d.day_name} ${d.date}: ${d.attendance.toLowerCase().replace('_', ' ')}${d.client_status === 'DISPUTED' ? ' (disputed)' : ''}`}>
                <p className="text-[11px] text-muted-foreground">{period === 'week' ? d.day_short : d.day_of_month}</p>
                <span className={`mx-auto mt-1 block h-3.5 w-3.5 rounded-full ${DOT[d.color] ?? DOT.GREY}`} />
                {period === 'week' && <p className="mt-0.5 text-[10px] text-muted-foreground">{d.day_of_month}</p>}
              </div>
            ))}
          </div>
        ))}
      </div>

      <p className="text-xs text-muted-foreground">
        {c.summary.present} present{c.summary.half_day ? ` · ${c.summary.half_day} half day` : ''}
        {c.summary.absent ? ` · ${c.summary.absent} absent` : ''}{c.summary.leave ? ` · ${c.summary.leave} leave` : ''}
        {' '}· {c.summary.none} not marked
      </p>

      {c.approval.status === 'APPROVED' && (
        <p className="text-xs text-emerald-300">
          Approved {c.approval.approved_at ? when(c.approval.approved_at) : ''}
          {c.approval.approved_via === 'RM_ON_BEHALF' ? ` by ${c.approval.approved_by ?? 'RM'} for the client — ${c.approval.note ?? ''}` : ' by the client in the app'}
        </p>
      )}
      {c.approval.changed_after_approval && c.approval.status !== 'APPROVED' && (
        <p className="text-xs text-amber-300">Attendance changed after the last approval — it needs approving again.</p>
      )}
      {c.approval.blocked_reason && <p className="text-xs text-muted-foreground">{c.approval.blocked_reason}</p>}
      {c.approval.can_approve && (
        <div className="flex flex-wrap items-end gap-2 border-t border-white/10 pt-3">
          <div className="flex-1 min-w-[220px]">
            <label htmlFor={`pa-note-${c.placement_id}`} className="mb-1 block text-xs text-muted-foreground">How the client confirmed</label>
            <input id={`pa-note-${c.placement_id}`} value={note} onChange={(e) => setNote(e.target.value)} className={`${field} w-full`}
              placeholder="e.g. Confirmed on the phone / signed muster roll" />
          </div>
          <Button disabled={note.trim().length < 5 || approve.isPending} onClick={() => approve.mutate()}>
            {approve.isPending ? 'Saving…' : 'Approve for client'}
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * The client's week (Mon–Sun) and month approval cards, as the RM sees them.
 * The month's invoice is made only after the month is approved; the RM
 * approves for clients who do not use the app.
 */
export function PeriodApprovalCards() {
  const [period, setPeriod] = useState<'week' | 'month'>('week');
  const [from, setFrom] = useState<string | undefined>(undefined);
  const [month, setMonth] = useState<string | undefined>(undefined);
  const [filter, setFilter] = useState<'all' | 'PENDING' | 'BLOCKED' | 'APPROVED'>('all');
  const q = useQuery({
    queryKey: ['rm-period-cards', period, from, month],
    queryFn: () => api.getRmPeriodCards({ period, from, month }) as Promise<CardsResponse>,
  });
  const data = q.data;
  const go = (to: string | undefined) => {
    if (!to) return;
    if (period === 'week') setFrom(to); else setMonth(to);
  };
  const cards = (data?.cards ?? []).filter((c) => filter === 'all' || c.approval.status === filter);
  const curFrom = period === 'week' ? data?.period.from : undefined;
  const curMonth = period === 'month' ? data?.period.from.slice(0, 7) : undefined;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(['week', 'month'] as const).map((p) => (
          <button key={p} onClick={() => { setPeriod(p); setFrom(undefined); setMonth(undefined); }}
            className={`rounded-lg border px-3 py-1 text-sm font-semibold ${period === p ? 'border-[#FF5A1F] bg-[#FF5A1F]/15' : 'border-white/10 text-muted-foreground hover:bg-white/5'}`}>
            {p === 'week' ? 'Week (Mon–Sun)' : 'Month'}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-1">
          <button aria-label="Previous" onClick={() => go(data?.previous)} className="rounded-lg border border-white/10 p-1.5 hover:bg-white/5"><ChevronLeft className="h-4 w-4" /></button>
          <span className="min-w-[160px] text-center text-sm font-semibold">{data?.period.label ?? '…'}</span>
          <button aria-label="Next" onClick={() => go(data?.next)} className="rounded-lg border border-white/10 p-1.5 hover:bg-white/5"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>
      {data && (
        <div className="flex flex-wrap gap-2 text-xs">
          {([
            ['all', `All (${data.cards.length})`],
            ['PENDING', `Waiting (${data.counts.pending})`],
            ['BLOCKED', `Disputed (${data.counts.blocked})`],
            ['APPROVED', `Approved (${data.counts.approved})`],
          ] as const).map(([k, label]) => (
            <button key={k} onClick={() => setFilter(k)}
              className={`rounded-full border px-2.5 py-0.5 ${filter === k ? 'border-white/40 bg-white/10' : 'border-white/10 text-muted-foreground'}`}>{label}</button>
          ))}
          {!data.period.ended && <span className="text-muted-foreground">This {period} is not over yet — it can be approved after {data.period.to}.</span>}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        The client approves each week and month in the app. The month&apos;s invoice is made only after the month is approved
        (weekly/fortnightly clients: every week). For a client who does not use the app, approve here once they confirm.
      </p>
      {q.isLoading ? <TableSkeleton rows={3} /> : q.isError ? (
        <p className="text-sm text-rose-300">{(q.error as Error).message}</p>
      ) : cards.length === 0 ? (
        <p className="text-sm text-muted-foreground">No attendance on your placements in this {period}.</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {cards.map((c) => <Card key={c.placement_id} c={c} period={period} from={curFrom} month={curMonth} />)}
        </div>
      )}
    </div>
  );
}
