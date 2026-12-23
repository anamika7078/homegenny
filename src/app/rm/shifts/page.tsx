'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api } from '@/lib/api/client';
import { RmPageHeader } from '@/components/rm/rm-page-header';
import { Button } from '@/components/ui/button';
import { TableSkeleton } from '@/components/ui/loading';

/**
 * Shift logs (QA_FIX_PLAN WP2.1 / WP2.2). A check-in or check-out away from
 * the house (over 300 m) or without a location waits here as Pending; the
 * day is billable only once the RM approves it.
 */
const STATUS_FILTERS = [
  { value: 'PENDING', label: 'Pending', hint: 'Waiting for your decision. Not billed until you approve.' },
  { value: 'HELD', label: 'Flagged', hint: 'Every shift that was away from the house or had no location, whatever its status.' },
  { value: 'FLAGGED', label: 'Kept aside', hint: 'Shifts you flagged to look at later. Still not billed.' },
  { value: 'APPROVED', label: 'Approved', hint: '' },
  { value: 'REJECTED', label: 'Rejected', hint: '' },
  { value: '', label: 'All', hint: '' },
];

type Visit = {
  in: string;
  out: string | null;
  in_distance_m: number | null;
  out_distance_m: number | null;
  in_hold: string | null;
  out_hold: string | null;
  selfie_in_url: string | null;
  selfie_out_url: string | null;
};
type ShiftLog = {
  id: string;
  shiftDate: string;
  status: string;
  notes: string | null;
  client_name: string | null;
  worked_hours: number | null;
  reviewable: boolean;
  visits: Visit[];
  staff?: { staffCode?: string; fullName?: string; mobile?: string };
};

const IST = 'Asia/Kolkata';
const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const time = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('en-IN', { timeZone: IST, hour: 'numeric', minute: '2-digit', hour12: true }) : '—';
const minutes = (v: Visit) =>
  v.out ? Math.max(0, Math.round((Date.parse(v.out) - Date.parse(v.in)) / 60000)) : null;
const hm = (min: number | null) => (min === null ? 'on duty' : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} m`);

function where(distance: number | null, hold: string | null): { text: string; bad: boolean } {
  if (hold === 'NO_LOCATION') return { text: 'No location', bad: true };
  // WP4.6: made with no signal on the phone and sent later.
  if (hold === 'LATE_SYNC') return { text: 'Offline check-in, sent late', bad: true };
  if (distance === null) return { text: 'House pin not saved', bad: false };
  const far = hold === 'FAR' || distance > 300;
  const text = distance >= 1000 ? `${(distance / 1000).toFixed(1)} km from the house` : `${distance} m from the house`;
  return { text: far ? text : `At the house (${distance} m)`, bad: far };
}

/** The selfie is served only with the RM's login, so it is fetched as a blob. */
function Selfie({ url, label }: { url: string | null; label: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const id = url?.split('/').pop() ?? null;
  useEffect(() => {
    if (!id) return;
    let made: string | null = null;
    api
      .getCareFile(id)
      .then((b: Blob) => {
        made = URL.createObjectURL(b);
        setSrc(made);
      })
      .catch(() => setFailed(true));
    return () => {
      if (made) URL.revokeObjectURL(made);
    };
  }, [id]);
  if (!id) return <div className="w-16 h-16 rounded-md bg-white/5 border border-white/10 grid place-items-center text-[10px] text-muted-foreground text-center px-1">No {label.toLowerCase()} selfie</div>;
  if (failed) return <div className="w-16 h-16 rounded-md bg-white/5 border border-white/10 grid place-items-center text-[10px] text-muted-foreground">Could not load</div>;
  return src ? (
    <a href={src} target="_blank" rel="noreferrer" title={`${label} selfie`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={`${label} selfie`} className="w-16 h-16 rounded-md object-cover border border-white/10" />
    </a>
  ) : (
    <div className="w-16 h-16 rounded-md bg-white/5 animate-pulse" />
  );
}

const STATUS_STYLE: Record<string, string> = {
  PENDING: 'bg-amber-500/15 text-amber-300',
  FLAGGED: 'bg-purple-500/15 text-purple-300',
  APPROVED: 'bg-emerald-500/15 text-emerald-300',
  REJECTED: 'bg-red-500/15 text-red-300',
};
const STATUS_LABEL: Record<string, string> = { PENDING: 'Pending', FLAGGED: 'Kept aside', APPROVED: 'Approved', REJECTED: 'Rejected' };

function ShiftRow({ log }: { log: ShiftLog }) {
  const [notes, setNotes] = useState('');
  const [action, setAction] = useState<'APPROVED' | 'REJECTED' | 'FLAGGED' | null>(null);
  const qc = useQueryClient();

  const review = useMutation({
    mutationFn: (a: 'APPROVED' | 'REJECTED' | 'FLAGGED') => api.reviewRmShift(log.id, { action: a, notes: notes.trim() || undefined }),
    onSuccess: (_d, a) => {
      qc.invalidateQueries({ queryKey: ['rm-shifts'] });
      toast.success(a === 'APPROVED' ? 'Shift approved: the day now counts' : a === 'REJECTED' ? 'Shift rejected: the staff member is told why' : 'Shift kept aside');
      setAction(null);
      setNotes('');
    },
    onError: (e: Error) => toast.error(e.message || 'Review failed'),
  });

  const needNote = action === 'REJECTED' && notes.trim().length < 3;
  const visits = log.visits ?? [];

  return (
    <div className="glass-card rounded-lg p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold">
            {log.staff?.fullName ?? 'Staff'} <span className="text-xs text-muted-foreground font-normal">{log.staff?.staffCode}</span>
          </p>
          <p className="text-sm text-muted-foreground">
            {log.client_name ?? 'Client'} · {day(log.shiftDate)}
            {log.worked_hours !== null ? ` · worked ${log.worked_hours} h` : ''}
          </p>
          {log.staff?.mobile && (
            <a href={`tel:${log.staff.mobile}`} className="text-xs text-[#FF5A1F] hover:underline">
              Call {log.staff.mobile}
            </a>
          )}
        </div>
        <span className={`px-2 py-1 rounded-md text-xs font-semibold ${STATUS_STYLE[log.status] ?? 'bg-white/5'}`}>{STATUS_LABEL[log.status] ?? log.status}</span>
      </div>

      <div className="space-y-2">
        {visits.map((v, i) => {
          const a = where(v.in_distance_m, v.in_hold);
          const b = v.out ? where(v.out_distance_m, v.out_hold) : null;
          return (
            <div key={i} className="flex flex-wrap items-center gap-3 rounded-md bg-white/[0.03] border border-white/8 p-2">
              <Selfie url={v.selfie_in_url} label="Check-in" />
              <div className="text-xs space-y-1 min-w-[220px] flex-1">
                <p className="font-semibold">
                  {visits.length > 1 ? `Visit ${i + 1}: ` : ''}
                  {time(v.in)} – {v.out ? time(v.out) : 'still on duty'} <span className="text-muted-foreground font-normal">({hm(minutes(v))})</span>
                </p>
                <p className={a.bad ? 'text-amber-300' : 'text-muted-foreground'}>In: {a.text}</p>
                {b && <p className={b.bad ? 'text-amber-300' : 'text-muted-foreground'}>Out: {b.text}</p>}
              </div>
              {v.selfie_out_url && <Selfie url={v.selfie_out_url} label="Check-out" />}
            </div>
          );
        })}
      </div>

      {log.notes && <p className="text-xs text-muted-foreground">Note: {log.notes}</p>}

      {log.reviewable && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={action === 'APPROVED' ? 'default' : 'outline'} onClick={() => setAction(action === 'APPROVED' ? null : 'APPROVED')}>Approve</Button>
            <Button size="sm" variant={action === 'REJECTED' ? 'default' : 'outline'} onClick={() => setAction(action === 'REJECTED' ? null : 'REJECTED')}>Reject</Button>
            {log.status !== 'FLAGGED' && (
              <Button size="sm" variant={action === 'FLAGGED' ? 'default' : 'outline'} onClick={() => setAction(action === 'FLAGGED' ? null : 'FLAGGED')}>Keep aside</Button>
            )}
          </div>
          {action && (
            <div className="flex flex-wrap gap-2 items-center">
              <input
                className="flex-1 min-w-[220px] bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-[#FF5A1F]/50"
                placeholder={action === 'REJECTED' ? 'Why is it rejected? The staff member sees this (required)' : 'Note (optional)'}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
              <Button size="sm" disabled={review.isPending || needNote} onClick={() => review.mutate(action)}>
                {review.isPending ? 'Saving…' : action === 'APPROVED' ? 'Confirm approve' : action === 'REJECTED' ? 'Confirm reject' : 'Confirm keep aside'}
              </Button>
              <p className="w-full text-[11px] text-muted-foreground">
                {action === 'APPROVED'
                  ? 'Approving makes the day count for the invoice and the salary, and asks the family to confirm it.'
                  : action === 'REJECTED'
                    ? 'Rejecting removes the day from billing. Write at least a few words.'
                    : 'The shift stays unbilled until you approve or reject it.'}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function RmShiftsPage() {
  const [status, setStatus] = useState('PENDING');
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['rm-shifts', status],
    queryFn: () => api.getRmShifts(status || undefined),
  });
  const items = (Array.isArray(data) ? data : ((data as { data?: unknown[] })?.data ?? [])) as ShiftLog[];
  const hint = STATUS_FILTERS.find((f) => f.value === status)?.hint;

  return (
    <div className="page-padding">
      <RmPageHeader title="Shift Logs" description="Check-ins away from the house or without a location wait here for you" />
      <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-white/5 border border-white/8 w-fit mb-2">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => setStatus(f.value)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
              status === f.value ? 'bg-[#FF5A1F] text-white shadow' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>
      {hint && <p className="text-xs text-muted-foreground mb-4">{hint}</p>}
      {isLoading ? (
        <TableSkeleton rows={6} />
      ) : isError ? (
        <div className="glass-card rounded-xl py-10 text-center space-y-3">
          <p className="text-sm text-red-300">{(error as Error)?.message || 'Could not load the shifts.'}</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>Try again</Button>
        </div>
      ) : items.length === 0 ? (
        <div className="glass-card rounded-xl py-16 text-center text-muted-foreground">No shifts here</div>
      ) : (
        <div className="space-y-3">
          {items.map((log) => (
            <ShiftRow key={log.id} log={log} />
          ))}
        </div>
      )}
    </div>
  );
}
