'use client';

/** HRMS P1 maker-checker (HRMS-009): employee creates and changes waiting for a second HR user. */
import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardCheck, CheckCircle2, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Spinner } from '@/components/ui/loading';
import { useAuthStore } from '@/lib/store/auth.store';
import { hrmsApi, errMsg } from '@/lib/api/hrms';
import { Pill, Section, TextArea } from '@/components/hrms/form';

const SKIP = new Set(['reason', 'overrideReason', 'effectiveFrom']);

export default function HrApprovalsPage() {
  const qc = useQueryClient();
  const me = useAuthStore((s) => s.user?.id);
  const [status, setStatus] = useState('PENDING');
  const [decision, setDecision] = useState<{ id: string; approve: boolean } | null>(null);
  const [note, setNote] = useState('');
  const { data = [], isLoading } = useQuery({ queryKey: ['hrms', 'change-requests', status], queryFn: () => hrmsApi.changeRequests(status) });
  const { data: settings } = useQuery({ queryKey: ['hrms', 'settings'], queryFn: hrmsApi.settings });
  const decide = useMutation({
    mutationFn: () => decision!.approve ? hrmsApi.approveChange(decision!.id, note || undefined) : hrmsApi.rejectChange(decision!.id, note),
    onSuccess: () => { toast.success(decision?.approve ? 'Approved and applied' : 'Rejected'); setDecision(null); setNote(''); qc.invalidateQueries({ queryKey: ['hrms', 'change-requests'] }); },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <div className="page-padding max-w-[1400px] mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-emerald-500/10 p-2.5"><ClipboardCheck className="h-5 w-5 text-emerald-400" /></div>
          <div>
            <h1 className="text-xl font-bold text-white sm:text-2xl">Employee approvals</h1>
            <p className="text-sm text-secondary-foreground">
              Maker-checker is {settings?.employee_maker_checker ? <b className="text-emerald-300">ON</b> : <b>OFF</b>}: {settings?.employee_maker_checker ? 'a new employee or a change waits here for a second HR user.' : 'changes apply at once.'}{' '}
              <Link href="/hr/settings" className="text-primary hover:underline">Settings</Link>
            </p>
          </div>
        </div>
        <div className="flex gap-1 rounded-xl border border-white/10 bg-background/40 p-1">
          {['PENDING', 'APPROVED', 'REJECTED', 'ALL'].map((s) => (
            <button key={s} onClick={() => setStatus(s)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${status === s ? 'bg-primary text-primary-foreground' : 'text-secondary-foreground hover:bg-white/5'}`}>{s[0] + s.slice(1).toLowerCase()}</button>
          ))}
        </div>
      </div>
      <Section title={`${(data as any[]).length} request(s)`}>
        {isLoading ? <Spinner /> : (data as any[]).length === 0 ? <p className="text-sm text-secondary-foreground">Nothing here.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-secondary-foreground"><tr><th className="py-2 pr-4">When</th><th className="py-2 pr-4">What</th><th className="py-2 pr-4">Changes</th><th className="py-2 pr-4">By</th><th className="py-2 pr-4">Status</th><th /></tr></thead>
              <tbody>
                {(data as any[]).map((r) => (
                  <tr key={r.id} className="border-t border-white/5 align-top">
                    <td className="py-2 pr-4 whitespace-nowrap">{new Date(r.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</td>
                    <td className="py-2 pr-4">{r.action === 'CREATE' ? `New employee: ${r.payload?.fullName ?? ''}` : <>Change: <Link className="text-primary hover:underline" href={`/hr/employees/${r.employee?.id}`}>{r.employee?.fullName} ({r.employee?.employeeId})</Link></>}</td>
                    <td className="py-2 pr-4 text-xs">
                      {Object.entries(r.payload ?? {}).filter(([k, v]) => !SKIP.has(k) && v !== '' && v !== null && typeof v !== 'object').slice(0, 12).map(([k, v]) => (
                        <div key={k}><span className="text-secondary-foreground">{k}:</span> {r.before && k in r.before ? <><s className="text-secondary-foreground">{String(r.before[k] ?? '—')}</s> → </> : null}{String(v)}</div>
                      ))}
                      {(r.payload?.reason || r.payload?.overrideReason) && <div className="mt-1 text-amber-200">Reason: {r.payload.reason ?? r.payload.overrideReason}</div>}
                    </td>
                    <td className="py-2 pr-4">{r.requested_by_name ?? '—'}</td>
                    <td className="py-2 pr-4">{r.status === 'PENDING' ? <Pill tone="amber">Waiting</Pill> : r.status === 'APPROVED' ? <Pill tone="green">Approved</Pill> : <Pill tone="red">Rejected</Pill>}
                      {r.decided_by_name && <div className="mt-1 text-xs text-secondary-foreground">by {r.decided_by_name}{r.decisionNote ? `: ${r.decisionNote}` : ''}</div>}</td>
                    <td className="py-2 text-right whitespace-nowrap">{r.status === 'PENDING' && (r.requestedBy === me
                      ? <span className="text-xs text-secondary-foreground">Your entry: another HR user approves it</span>
                      : <><button aria-label="Approve" className="mr-2 text-emerald-300" onClick={() => { setDecision({ id: r.id, approve: true }); setNote(''); }}><CheckCircle2 className="h-5 w-5" /></button>
                        <button aria-label="Reject" className="text-rose-300" onClick={() => { setDecision({ id: r.id, approve: false }); setNote(''); }}><XCircle className="h-5 w-5" /></button></>)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
      <Modal open={!!decision} onClose={() => setDecision(null)} title={decision?.approve ? 'Approve and apply' : 'Reject'}>
        <div className="space-y-3">
          <TextArea label={decision?.approve ? 'Note (optional)' : 'Why it is rejected'} required={!decision?.approve} value={note} onChange={setNote} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" className="bg-transparent" onClick={() => setDecision(null)}>Cancel</Button>
            <Button disabled={decide.isPending || (!decision?.approve && note.trim().length < 5)} onClick={() => decide.mutate()}>{decision?.approve ? 'Approve' : 'Reject'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
