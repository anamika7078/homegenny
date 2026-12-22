'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ShieldCheck } from 'lucide-react';
import { api } from '@/lib/api/client';
import { RmPageHeader } from '@/components/rm/rm-page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Thumb, Viewer, type ProofFile } from '@/components/rm/proof-gallery';
import { cn } from '@/lib/utils/cn';

/**
 * Proof Review (CARE_PROOF_PLAN.md C4): every flagged, missed or skipped care
 * task in the RM's scope. Approve it (after a confirmation), Reject it with a
 * reason (counted as missed, hidden from the family, the caretaker is told),
 * Escalate it (the RM and the BM are told), or mark an Exception (it leaves
 * the completion score). A note is required for all but Approve.
 */

const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const daysAgo = (n: number) => new Date(Date.now() + 330 * 60_000 - n * 86_400_000).toISOString().slice(0, 10);
const tc = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
const TYPES = ['ALL', 'MEDICATION', 'MEAL', 'BATH', 'ACTIVITY', 'VITAL', 'PATIENT_CHECKIN', 'NIGHT_CHECK'];
const STATUSES = ['PENDING', 'ESCALATED', 'APPROVED', 'REJECTED', 'EXCEPTION', 'ALL'];
const FLAG_TEXT: Record<string, string> = {
  GPS_MISMATCH: 'GPS mismatch', OUTSIDE_WINDOW: 'Photo outside window', LATE: 'Late', PARTIAL_PROOF: 'Proof incomplete', MISSED: 'Missed',
  NO_CAMERA_TIME: 'No camera time',
};
const STATUS_TEXT: Record<string, string> = { DONE: 'text-emerald-300', MISSED: 'text-rose-300', SKIPPED: 'text-amber-300', PENDING: 'text-muted-foreground' };
const REVIEW_TEXT: Record<string, string> = { PENDING: 'text-amber-300', ESCALATED: 'text-rose-300', APPROVED: 'text-emerald-300', REJECTED: 'text-rose-300', EXCEPTION: 'text-sky-300' };

function Row({ it, onDone }: { it: any; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<ProofFile | null>(null);
  const t = it.task;
  // A flagged photo can arrive before the task is finished; decide once it is done, skipped or missed.
  const open_ = t.status === 'PENDING';
  const canAct = ['PENDING', 'ESCALATED'].includes(it.review.status) && !open_;

  const [confirming, setConfirming] = useState(false);
  const act = async (action: 'APPROVE' | 'REJECT' | 'ESCALATE' | 'EXCEPTION') => {
    if (action !== 'APPROVE' && note.trim().length < 3) {
      toast.error(`Write a note to ${action === 'ESCALATE' ? 'escalate' : action === 'REJECT' ? 'reject (the caretaker sees it)' : 'mark an exception'}`);
      return;
    }
    // Approving says the proof is genuine: one more click, so it is never by accident.
    if (action === 'APPROVE' && !confirming) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    setBusy(true);
    try {
      await api.reviewCareTask(t.id, { action, note: note.trim() || undefined });
      toast.success(
        action === 'APPROVE' ? 'Approved: the caretaker is told'
          : action === 'REJECT' ? 'Rejected: counted as missed, hidden from the family, caretaker told'
          : action === 'ESCALATE' ? 'Escalated: RM and BM told' : 'Exception: off the score',
      );
      onDone();
    } catch (e) {
      toast.error((e as Error).message || 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="glass-card space-y-3 rounded-lg p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm">
            <span className="mr-2 font-mono text-xs text-muted-foreground">{t.date.slice(5)} {t.time}</span>
            <span className="font-semibold">{t.title}</span>
            <span className="ml-2 text-xs text-muted-foreground">{tc(t.type)}</span>
          </p>
          <p className="text-xs text-muted-foreground">
            <Link href={`/rm/care/${it.placement_id}`} className="hover:text-foreground">{it.client.name}</Link> · {it.staff.name}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
            <span className={cn('font-semibold', STATUS_TEXT[t.status])}>{tc(t.status)}</span>
            {(t.flags ?? []).filter((f: string) => !(f === 'MISSED' && t.status === 'MISSED')).map((f: string) => (
              <span key={f} className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">{FLAG_TEXT[f] ?? tc(f)}</span>
            ))}
            {t.skip_reason && <span className="text-amber-300">Skipped: “{t.skip_reason}”</span>}
            {t.consumption === 'NOT_CONSUMED' && <span className="text-rose-300">Not eaten — {tc(t.not_consumed_reason ?? '')}</span>}
            {it.proof.missing.length > 0 && <span className="text-rose-200/80">Missing: {it.proof.missing.map(tc).join(', ')}</span>}
          </div>
        </div>
        <div className="text-right text-xs">
          <p className={cn('font-semibold', REVIEW_TEXT[it.review.status])}>{tc(it.review.status)}</p>
          {it.review.by && <p className="text-muted-foreground">{it.review.by}{it.review.note ? `: ${it.review.note}` : ''}</p>}
        </div>
      </div>

      {it.files.length > 0 ? (
        <div className="flex flex-wrap gap-3">{it.files.map((f: ProofFile) => <Thumb key={f.id} f={f} onOpen={() => setOpen(f)} />)}</div>
      ) : (
        <p className="text-xs text-muted-foreground">No proof uploaded.{it.proof.required.length ? ` Rule: ${it.proof.required.map(tc).join(' + ')}${it.proof.video_instead ? ' (or one video)' : ''}.` : ''}</p>
      )}

      {open_ && <p className="text-xs text-muted-foreground">Still open — decide once the caretaker marks it done or skips it, or it is missed.</p>}
      {canAct && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-[220px] flex-1">
            <Input aria-label={`Review note for ${t.title}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason (required for Reject / Escalate / Exception)" />
          </div>
          {confirming ? (
            <>
              <Button size="sm" variant="success" disabled={busy} onClick={() => act('APPROVE')}>Yes, the proof is genuine</Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirming(false)}>Cancel</Button>
            </>
          ) : (
            <Button size="sm" variant="success" disabled={busy} onClick={() => act('APPROVE')}>Approve</Button>
          )}
          <Button size="sm" variant="danger" disabled={busy || note.trim().length < 3} title={note.trim().length < 3 ? 'Write the reason first' : undefined} onClick={() => act('REJECT')}>Reject</Button>
          {it.review.status !== 'ESCALATED' && <Button size="sm" variant="outline" disabled={busy} onClick={() => act('ESCALATE')}>Escalate</Button>}
          <Button size="sm" variant="outline" disabled={busy} onClick={() => act('EXCEPTION')}>Exception</Button>
        </div>
      )}
      {open && <Viewer f={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

export default function ProofReviewPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('PENDING');
  const [type, setType] = useState('ALL');
  const [from, setFrom] = useState(daysAgo(6));
  const [to, setTo] = useState(istToday());
  const params = { status, ...(type !== 'ALL' ? { type } : {}), from, to };
  const { data, isLoading, error } = useQuery({
    queryKey: ['care-review', params],
    queryFn: () => api.getCareReview(params),
    refetchInterval: 60_000,
  });
  const items: any[] = data?.items ?? [];
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['care-review'] });
    qc.invalidateQueries({ queryKey: ['care-alerts'] });
  };

  return (
    <div className="page-padding mx-auto max-w-5xl space-y-4">
      <RmPageHeader
        title="Proof Review"
        description="Flagged, missed and skipped care tasks. Approve, escalate, or mark an exception (off the score)."
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="w-40"><Select label="Status" value={status} onValueChange={setStatus}>{STATUSES.map((s) => <option key={s} value={s}>{tc(s)}</option>)}</Select></div>
        <div className="w-44"><Select label="Task type" value={type} onValueChange={setType}>{TYPES.map((s) => <option key={s} value={s}>{s === 'ALL' ? 'All types' : tc(s)}</option>)}</Select></div>
        <div className="w-40"><Input label="From" aria-label="From date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="w-40"><Input label="To" aria-label="To date" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <div className="ml-auto flex gap-3 text-xs">
          <span className="rounded-lg border border-amber-500/30 px-3 py-2 text-amber-300">Waiting {data?.counts?.PENDING ?? 0}</span>
          <span className="rounded-lg border border-rose-500/30 px-3 py-2 text-rose-300">Escalated {data?.counts?.ESCALATED ?? 0}</span>
        </div>
      </div>

      {isLoading && <p className="py-8 text-center text-sm text-muted-foreground">Loading…</p>}
      {error && <p className="py-8 text-center text-sm text-rose-300">{(error as Error).message}</p>}
      {!isLoading && !error && items.length === 0 && (
        <div className="py-12 text-center text-sm text-muted-foreground">
          <ShieldCheck className="mx-auto mb-2 h-6 w-6" />
          Nothing to review for these filters.
        </div>
      )}
      <div className="space-y-3">{items.map((it) => <Row key={it.task.id} it={it} onDone={refresh} />)}</div>

      {data?.rules && (
        <section className="glass-card rounded-xl p-5">
          <h2 className="mb-3 text-sm font-bold">Proof rules</h2>
          <table className="w-full text-left text-xs">
            <thead className="text-muted-foreground">
              <tr><th className="py-1">Task</th><th>Photos</th><th>Time window</th><th>Family told when missed</th></tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {Object.entries(data.rules as Record<string, any>).map(([k, r]) => (
                <tr key={k}>
                  <td className="py-1.5">{tc(k)}</td>
                  <td>{r.photos.map(tc).join(' + ')}{r.video_instead ? ' (or one video)' : ''}</td>
                  <td>{data.windows?.[k] ? `−${data.windows[k].before} / +${data.windows[k].after} min` : '—'}</td>
                  <td>{r.alert_client ? 'Yes' : 'No'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-[11px] text-muted-foreground">Set by Admin in Care Settings. Per-household extra photos are set on the household page.</p>
        </section>
      )}
    </div>
  );
}
