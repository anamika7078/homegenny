'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserX, CheckCircle2, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Spinner } from '@/components/ui/loading';

type Req = {
  id: string;
  status: 'PENDING' | 'COMPLETED' | 'REJECTED' | 'CANCELLED';
  role: string | null;
  phone: string;
  full_name: string | null;
  reason: string | null;
  source: 'APP' | 'WEB';
  requested_at: string;
  decided_at: string | null;
  decision_note: string | null;
  summary: { removed?: string[]; kept?: string[] } | null;
};

const TABS = ['PENDING', 'COMPLETED', 'REJECTED', 'CANCELLED', 'ALL'] as const;
const LABEL: Record<string, string> = { PENDING: 'Waiting', COMPLETED: 'Deleted', REJECTED: 'Rejected', CANCELLED: 'Withdrawn', ALL: 'All' };
const TONE: Record<string, string> = {
  PENDING: 'bg-orange-500/10 text-orange-300 border-orange-500/30',
  COMPLETED: 'bg-green-500/10 text-green-300 border-green-500/30',
  REJECTED: 'bg-red-500/10 text-red-300 border-red-500/30',
  CANCELLED: 'bg-white/5 text-slate-300 border-white/10',
};
const when = (d: string | null) => (d ? new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

/**
 * Account deletion requests from the apps and the website form (QA WP1.12).
 * Deleting removes the login and the personal profile and keeps the salary,
 * attendance and invoice records the law requires (D10).
 */
export function DeletionQueue() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<(typeof TABS)[number]>('PENDING');
  const [acting, setActing] = useState<{ req: Req; kind: 'complete' | 'reject' } | null>(null);
  const [note, setNote] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['account-deletions', tab],
    queryFn: () => api.getAccountDeletions(tab),
  });
  const rows: Req[] = data?.requests ?? [];
  const counts: Record<string, number> = data?.counts ?? {};

  const act = useMutation({
    mutationFn: ({ id, kind, note }: { id: string; kind: 'complete' | 'reject'; note: string }) =>
      kind === 'complete' ? api.completeAccountDeletion(id, note || undefined) : api.rejectAccountDeletion(id, note),
    onSuccess: (_r, v) => {
      toast.success(v.kind === 'complete' ? 'Account deleted. Legal records kept.' : 'Request rejected. The person is told why.');
      setActing(null);
      setNote('');
      qc.invalidateQueries({ queryKey: ['account-deletions'] });
    },
    onError: (e: Error) => toast.error(e.message || 'Could not save', { duration: 8000 }),
  });

  return (
    <div className="page-padding max-w-[1200px] mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-orange-500/10 p-2.5">
          <UserX className="h-5 w-5 text-orange-400" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-white sm:text-2xl">Account deletion requests</h1>
          <p className="text-sm text-secondary-foreground">
            From the staff and family apps and the website. Deleting removes the login and personal details; salary, attendance and invoice records are kept by law.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-lg border px-3 py-1.5 text-sm ${tab === t ? 'border-orange-500/50 bg-orange-500/10 text-white' : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'}`}
          >
            {LABEL[t]}
            {t !== 'ALL' && counts[t] ? <span className="ml-2 text-xs text-slate-400">{counts[t]}</span> : null}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner /></div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-background/40 p-12 text-center text-secondary-foreground">
          {tab === 'PENDING' ? 'No request is waiting.' : 'Nothing here.'}
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => (
            <div key={r.id} className="rounded-xl border border-white/10 bg-white/5 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">
                    {r.full_name || 'No name'} <span className="font-normal text-slate-400">· {r.role === 'STAFF' ? 'Staff' : 'Family'} · {r.phone}</span>
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Asked {when(r.requested_at)} from the {r.source === 'WEB' ? 'website' : 'app'}
                    {r.decided_at ? ` · decided ${when(r.decided_at)}` : ''}
                  </p>
                  {r.reason && <p className="mt-2 text-sm text-slate-200">“{r.reason}”</p>}
                  {r.decision_note && <p className="mt-2 text-sm text-slate-300">Office note: {r.decision_note}</p>}
                  {r.status === 'COMPLETED' && r.summary?.removed?.length ? (
                    <ul className="mt-2 list-disc pl-5 text-xs text-slate-400">
                      {r.summary.removed.map((x) => <li key={x}>{x}</li>)}
                    </ul>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full border px-2.5 py-0.5 text-xs ${TONE[r.status]}`}>{LABEL[r.status]}</span>
                  {r.status === 'PENDING' && (
                    <>
                      <Button size="sm" variant="outline" onClick={() => { setNote(''); setActing({ req: r, kind: 'reject' }); }}>
                        <XCircle className="mr-1.5 h-4 w-4" /> Reject
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => { setNote(''); setActing({ req: r, kind: 'complete' }); }}>
                        <CheckCircle2 className="mr-1.5 h-4 w-4" /> Delete account
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={!!acting}
        onClose={() => !act.isPending && setActing(null)}
        title={acting?.kind === 'complete' ? 'Delete this account?' : 'Reject this request?'}
      >
        {acting && (
          <div className="space-y-4">
            <p className="text-sm text-slate-300">
              {acting.req.full_name || acting.req.phone} ({acting.req.role === 'STAFF' ? 'staff' : 'family'})
            </p>
            {acting.kind === 'complete' ? (
              <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-sm text-slate-200">
                <p className="font-semibold text-red-300">This cannot be undone.</p>
                <p className="mt-1">Removed: phone login, email, password, address and location, Aadhaar number, emergency contact, document links. The person can no longer sign in.</p>
                <p className="mt-1">Kept by law: name and staff code on salary, attendance and invoice records; date of birth; GST / PAN on invoices.</p>
                <p className="mt-1 text-slate-400">Refused while the person still has an active placement: end it first.</p>
              </div>
            ) : (
              <p className="text-sm text-slate-300">The person sees this reason in the app.</p>
            )}
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              placeholder={acting.kind === 'complete' ? 'Note for the record (optional)' : 'Reason (required)'}
              className="w-full rounded-lg border border-white/10 bg-background/60 p-3 text-sm text-white placeholder:text-slate-500"
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setActing(null)} disabled={act.isPending}>Cancel</Button>
              <Button
                variant={acting.kind === 'complete' ? 'danger' : 'default'}
                disabled={act.isPending || (acting.kind === 'reject' && note.trim().length < 5)}
                onClick={() => act.mutate({ id: acting.req.id, kind: acting.kind, note: note.trim() })}
              >
                {act.isPending ? 'Saving…' : acting.kind === 'complete' ? 'Delete account' : 'Reject'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
