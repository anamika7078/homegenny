'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Download, UserRound } from 'lucide-react';
import { api } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils/cn';

/**
 * Phase C5 — the completion score (D8: done with proof ÷ closed tasks − RM
 * exceptions), the weekly audit PDF and the audit trail of one placement.
 */

const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const tc = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
const fmtWhen = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });

/** Green at or above the escalation bar, amber within 10 points, rose below. */
export function scoreTone(score: number | null | undefined, bar = 80) {
  if (score === null || score === undefined) return 'text-muted-foreground';
  if (score >= bar) return 'text-emerald-300';
  if (score >= bar - 10) return 'text-amber-300';
  return 'text-rose-300';
}

export function ScoreBadge({ score, bar = 80, label }: { score: number | null | undefined; bar?: number; label?: string }) {
  return (
    <span className={cn('font-semibold tabular-nums', scoreTone(score, bar))}>
      {label ? `${label} ` : ''}{score === null || score === undefined ? '—' : `${score}%`}
    </span>
  );
}

interface Day {
  date: string;
  frozen: boolean;
  scheduled: number;
  closed: number;
  done_with_proof: number;
  missed: number;
  skipped: number;
  excepted: number;
  flagged: number;
  pending: number;
  score: number | null;
}

export function ScoreCard({ placementId, staffId }: { placementId: string; staffId?: string }) {
  const today = istToday();
  const q = useQuery({
    queryKey: ['care-score', placementId],
    queryFn: () => api.getCareScore(placementId, { from: addDays(today, -13), to: today }),
    refetchInterval: 5 * 60_000,
  });
  const [week, setWeek] = useState(today);
  const [busy, setBusy] = useState(false);
  const days: Day[] = q.data?.days ?? [];
  const bar: number = q.data?.escalate_below ?? 80;
  const last7 = days.filter((d) => d.date > addDays(today, -7));
  const avg7 = (() => {
    const proven = last7.reduce((n, d) => n + d.done_with_proof, 0);
    const counted = last7.reduce((n, d) => n + d.closed - d.excepted, 0);
    return counted ? Math.round((proven / counted) * 10000) / 100 : null;
  })();

  const download = async () => {
    setBusy(true);
    try {
      const blob = await api.downloadCareAuditReport(placementId, week);
      const u = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = u;
      a.download = `care-audit-${week}.pdf`;
      a.click();
      URL.revokeObjectURL(u);
    } catch (e) {
      toast.error((e as Error).message || 'Could not build the audit report');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="glass-card rounded-xl p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold">
          Completion score · 7 days <ScoreBadge score={avg7} bar={bar} /> · 14 days <ScoreBadge score={q.data?.average} bar={bar} />
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {staffId && (
            <Link href={`/rm/care/staff/${staffId}`}>
              <Button size="sm" variant="outline" className="gap-1"><UserRound className="h-3.5 w-3.5" />Staff accountability</Button>
            </Link>
          )}
          <div className="w-36 shrink-0"><Input type="date" value={week} onChange={(e) => setWeek(e.target.value)} className="h-8" title="Any day of the week" /></div>
          <Button size="sm" variant="outline" className="gap-1" onClick={download} disabled={busy}>
            <Download className="h-3.5 w-3.5" />{busy ? 'Building…' : 'Weekly audit PDF'}
          </Button>
        </div>
      </div>
      <p className="mb-3 text-xs text-muted-foreground">
        Done with photo proof ÷ closed tasks, leaving out RM exceptions. Missed or skipped counts as not done. Under {bar}% for 3 days raises an escalation.
      </p>
      {q.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {!q.isLoading && days.length === 0 && <p className="text-sm text-muted-foreground">No tasks in the last 14 days.</p>}
      <div className="flex items-end gap-1.5 overflow-x-auto pb-1">
        {days.map((d) => (
          <div key={d.date} className="flex w-10 shrink-0 flex-col items-center gap-1" title={`${d.date}: ${d.done_with_proof} proven of ${d.closed - d.excepted} · ${d.missed} missed · ${d.skipped} skipped · ${d.excepted} exception · ${d.pending} open${d.frozen ? '' : ' (live)'}`}>
            <span className={cn('text-[10px] tabular-nums', scoreTone(d.score, bar))}>{d.score === null ? '—' : Math.round(d.score)}</span>
            <div className="flex h-16 w-full items-end rounded bg-white/5">
              <div
                className={cn('w-full rounded', d.score === null ? '' : d.score >= bar ? 'bg-emerald-500/70' : d.score >= bar - 10 ? 'bg-amber-400/70' : 'bg-rose-500/70', !d.frozen && 'opacity-60')}
                style={{ height: `${d.score ?? 0}%` }}
              />
            </div>
            <span className="text-[10px] text-muted-foreground">{d.date.slice(8)}/{d.date.slice(5, 7)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

const EVENT_TONE: Record<string, string> = {
  DONE: 'text-emerald-300',
  MISSED: 'text-rose-300',
  SKIPPED: 'text-amber-300',
  FLAGGED: 'text-amber-300',
  ESCALATED: 'text-rose-300',
  REVIEWED: 'text-sky-300',
  REMOVED: 'text-muted-foreground',
};

function payloadText(e: any) {
  const p = e.payload ?? {};
  const bits: string[] = [];
  if (p.flags?.length) bits.push(p.flags.map(tc).join(', '));
  if (p.action) bits.push(tc(p.action));
  if (p.reason) bits.push(`"${p.reason}"`);
  if (p.note) bits.push(`"${p.note}"`);
  if (p.consumption) bits.push(tc(p.consumption));
  if (p.missing?.length) bits.push(`missing: ${p.missing.join(', ')}`);
  return bits.join(' · ');
}

export function AuditTrail({ placementId }: { placementId: string }) {
  const today = istToday();
  const [from, setFrom] = useState(addDays(today, -2));
  const [to, setTo] = useState(today);
  const [type, setType] = useState('');
  const q = useQuery({ queryKey: ['care-audit', placementId, from, to], queryFn: () => api.getCareAudit(placementId, { from, to }) });
  const items: any[] = (q.data?.items ?? []).filter((e: any) => !type || e.event === type);
  const kinds: string[] = Array.from(new Set<string>((q.data?.items ?? []).map((e: any) => e.event as string))).sort();

  return (
    <section className="glass-card rounded-xl p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold">Audit trail</h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-36 shrink-0"><Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="h-8" /></div>
          <span className="text-xs text-muted-foreground">to</span>
          <div className="w-36 shrink-0"><Input type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} className="h-8" /></div>
          <select value={type} onChange={(e) => setType(e.target.value)} className="h-8 rounded-md border border-white/10 bg-transparent px-2 text-xs">
            <option value="">All events</option>
            {kinds.map((k) => <option key={k} value={k}>{tc(k)}</option>)}
          </select>
        </div>
      </div>
      {q.isError && <p className="text-sm text-rose-300">{(q.error as Error).message}</p>}
      {q.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {!q.isLoading && items.length === 0 && <p className="text-sm text-muted-foreground">Nothing recorded in this range.</p>}
      <div className="max-h-96 divide-y divide-white/5 overflow-y-auto text-sm">
        {items.map((e) => (
          <div key={e.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-1.5">
            <span className="w-28 shrink-0 text-xs text-muted-foreground">{fmtWhen(e.at)}</span>
            <span className={cn('w-20 shrink-0 text-xs font-semibold', EVENT_TONE[e.event] ?? 'text-foreground')}>{tc(e.event)}</span>
            <span className={cn('min-w-0 flex-1', e.task.removed && 'line-through opacity-60')}>
              {e.task.time ? `${e.task.time} ` : ''}{e.task.title ?? '—'}
              {e.task.date && e.task.date !== e.at.slice(0, 10) && <span className="text-xs text-muted-foreground"> ({e.task.date})</span>}
            </span>
            <span className="text-xs text-muted-foreground">
              {e.actor.name ?? tc(e.actor.role ?? '')}{e.actor.role && e.actor.role !== 'SYSTEM' ? ` · ${e.actor.role}` : ''}
              {payloadText(e) && <> · {payloadText(e)}</>}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
