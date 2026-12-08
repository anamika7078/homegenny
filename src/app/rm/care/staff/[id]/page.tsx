'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { api } from '@/lib/api/client';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils/cn';
import { ScoreBadge, scoreTone } from '@/components/rm/care-score';

/**
 * Phase C5 — one staff member's accountability: completion score per day per
 * household, every task that went to review, and what the RM decided.
 */

const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const tc = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
const FLAG_LABEL: Record<string, string> = { LATE: 'Late', PARTIAL_PROOF: 'Proof incomplete', GPS_MISMATCH: 'GPS mismatch', OUTSIDE_WINDOW: 'Photo outside window', MISSED: 'Missed' };
const REVIEW_TONE: Record<string, string> = { PENDING: 'text-amber-300', APPROVED: 'text-emerald-300', ESCALATED: 'text-rose-300', EXCEPTION: 'text-sky-300' };

export default function StaffAccountabilityPage() {
  const { id } = useParams<{ id: string }>();
  const today = istToday();
  const [from, setFrom] = useState(addDays(today, -13));
  const [to, setTo] = useState(today);
  const q = useQuery({ queryKey: ['care-accountability', id, from, to], queryFn: () => api.getStaffAccountability(id, { from, to }) });
  const d = q.data;

  return (
    <div className="page-padding max-w-5xl mx-auto space-y-5">
      <Link href="/rm/care" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-3.5 w-3.5" /> Daily Care
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">{d?.staff?.name ?? 'Staff'}</h1>
          <p className="text-sm text-muted-foreground">
            Task accountability · score <ScoreBadge score={d?.average} />
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="h-9 w-40" />
          <span className="text-xs text-muted-foreground">to</span>
          <Input type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} className="h-9 w-40" />
        </div>
      </div>

      {q.isLoading && <p className="py-8 text-center text-sm text-muted-foreground">Loading…</p>}
      {q.isError && <p className="text-sm text-rose-300">{(q.error as Error).message}</p>}

      {d && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {(['pending', 'approved', 'escalated', 'exception'] as const).map((k) => (
              <div key={k} className="rounded-xl border border-white/10 bg-card/40 p-4">
                <p className="text-xs text-muted-foreground">{k === 'pending' ? 'Waiting for review' : tc(k)}</p>
                <p className={cn('mt-1 text-2xl font-bold', REVIEW_TONE[k.toUpperCase()])}>{d.decisions[k]}</p>
              </div>
            ))}
          </div>

          <section className="glass-card rounded-xl p-5">
            <h2 className="mb-3 text-sm font-bold">Score per day</h2>
            {d.placements.length === 0 && <p className="text-sm text-muted-foreground">No care tasks in this range.</p>}
            <div className="space-y-3 overflow-x-auto">
              {d.placements.map((p: any) => (
                <div key={p.placement_id}>
                  <p className="mb-1 text-sm">
                    <Link href={`/rm/care/${p.placement_id}`} className="font-semibold hover:underline">{p.client_name ?? 'Household'}</Link>
                    <span className="ml-2 text-xs text-muted-foreground">average <ScoreBadge score={p.average} /></span>
                  </p>
                  <div className="flex gap-1">
                    {p.days.map((x: any) => (
                      <div
                        key={x.date}
                        className="w-11 shrink-0 rounded border border-white/10 py-1 text-center"
                        title={`${x.date}: ${x.done_with_proof} proven of ${x.closed - x.excepted} · ${x.missed} missed · ${x.skipped} skipped · ${x.excepted} exception`}
                      >
                        <p className={cn('text-xs font-semibold tabular-nums', scoreTone(x.score))}>{x.score === null ? '—' : Math.round(x.score)}</p>
                        <p className="text-[10px] text-muted-foreground">{x.date.slice(8)}/{x.date.slice(5, 7)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="glass-card rounded-xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold">Tasks that went to review ({d.flagged.length})</h2>
              <Link href="/rm/care/review" className="text-xs text-sky-300 hover:underline">Open Proof Review</Link>
            </div>
            {d.flagged.length === 0 && <p className="text-sm text-muted-foreground">Nothing flagged, missed or skipped in this range.</p>}
            <div className="divide-y divide-white/5 text-sm">
              {d.flagged.map((f: any) => (
                <div key={f.task_id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2">
                  <span className="w-24 shrink-0 text-xs tabular-nums text-muted-foreground">{f.date.slice(8)}/{f.date.slice(5, 7)} {f.time}</span>
                  <span className="min-w-0 flex-1">
                    {f.title}
                    <span className="ml-2 text-xs text-muted-foreground">{f.client_name}</span>
                  </span>
                  <span className="text-xs text-amber-200/90">
                    {[tc(f.status), ...(f.flags ?? []).filter((x: string) => x !== 'MISSED').map((x: string) => FLAG_LABEL[x] ?? tc(x))].join(' · ')}
                  </span>
                  <span className={cn('w-full pl-[6.75rem] text-xs md:w-auto md:pl-0', REVIEW_TONE[f.review.status])}>
                    RM: {f.review.status === 'PENDING' ? 'to review' : tc(f.review.status).toLowerCase()}
                    {f.review.by ? ` by ${f.review.by}` : ''}
                    {f.review.note ? ` — ${f.review.note}` : ''}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
