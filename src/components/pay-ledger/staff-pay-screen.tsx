'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api } from '@/lib/api/client';
import { TableSkeleton } from '@/components/ui/loading';

const unwrap = <T,>(r: any): T => (r?.data ?? r) as T;
const field = 'rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-foreground';
const btn = 'rounded-lg border border-white/15 px-2.5 py-1 text-xs font-semibold hover:bg-white/5 disabled:opacity-40';
const primary = 'rounded-lg bg-[#FF5A1F] px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40';
const rs = (n: unknown) => `₹${Number(n ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const fail = (e: Error) => toast.error(e.message);

const STATUS_TONE: Record<string, string> = {
  PENDING: 'bg-amber-500/15 text-amber-300',
  APPROVED: 'bg-sky-500/15 text-sky-300',
  PAID: 'bg-emerald-500/15 text-emerald-300',
  APPLIED: 'bg-emerald-500/15 text-emerald-300',
  REJECTED: 'bg-rose-500/15 text-rose-300',
  CANCELLED: 'bg-white/10 text-muted-foreground',
};
function Status({ status }: { status: string }) {
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_TONE[status] ?? 'bg-white/10'}`}>{status}</span>;
}

interface StaffOption { id: string; full_name: string; staff_code: string; placements: { id: string; client_name: string | null; status: string }[] }

/** Find a staff member by name, code or mobile. */
function StaffPicker({ value, onChange }: { value: StaffOption | null; onChange: (s: StaffOption | null) => void }) {
  const [search, setSearch] = useState('');
  const q = useQuery({ queryKey: ['ledger-staff', search], queryFn: () => api.searchLedgerStaff(search || undefined) });
  const items = unwrap<{ items: StaffOption[] }>(q.data)?.items ?? [];
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, code or mobile" aria-label="Search staff" className={`${field} w-56`} />
      <select
        aria-label="Staff member"
        value={value?.id ?? ''}
        onChange={(e) => onChange(items.find((s) => s.id === e.target.value) ?? null)}
        className={`${field} min-w-[240px]`}
      >
        <option value="">Choose a staff member…</option>
        {value && !items.some((s) => s.id === value.id) && <option value={value.id}>{value.full_name} · {value.staff_code}</option>}
        {items.map((s) => <option key={s.id} value={s.id}>{s.full_name} · {s.staff_code}</option>)}
      </select>
    </div>
  );
}

// ── Advances ─────────────────────────────────────────────────────────────

function AdvancesTab({ canManage, canWriteOff }: { canManage: boolean; canWriteOff: boolean }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  const [staff, setStaff] = useState<StaffOption | null>(null);
  const [amount, setAmount] = useState('');
  const [instalments, setInstalments] = useState(1);
  const [reason, setReason] = useState('');
  const [paying, setPaying] = useState<string | null>(null);
  const [mode, setMode] = useState('BANK');
  const [reference, setReference] = useState('');

  const list = useQuery({ queryKey: ['advances', status], queryFn: () => api.listAdvances(status ? { status } : {}) });
  const items = unwrap<{ items: any[] }>(list.data)?.items ?? [];
  const done = (msg: string) => { toast.success(msg); qc.invalidateQueries({ queryKey: ['advances'] }); };

  const request = useMutation({
    mutationFn: () => api.requestAdvance({ staff_id: staff!.id, amount: Number(amount), reason, instalments }),
    onSuccess: () => { done('Advance requested.'); setAmount(''); setReason(''); setInstalments(1); },
    onError: fail,
  });
  const approve = useMutation({ mutationFn: (id: string) => api.approveAdvance(id), onSuccess: () => done('Approved.'), onError: fail });
  const pay = useMutation({
    mutationFn: (id: string) => api.payAdvance(id, { mode, reference: reference.trim() || undefined }),
    onSuccess: () => { done('Payment recorded. Recovery starts with this month\'s salary.'); setPaying(null); setReference(''); },
    onError: fail,
  });
  const close = useMutation({
    mutationFn: ({ id, kind, why }: { id: string; kind: 'reject' | 'cancel' | 'write-off'; why: string }) =>
      kind === 'reject' ? api.rejectAdvance(id, why) : kind === 'cancel' ? api.cancelAdvance(id, why) : api.writeOffAdvance(id, why),
    onSuccess: () => done('Done.'),
    onError: fail,
  });
  const ask = (id: string, kind: 'reject' | 'cancel' | 'write-off', prompt: string) => {
    const why = window.prompt(prompt);
    if (why) close.mutate({ id, kind, why });
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-xl border border-white/10 p-4">
        <p className="text-sm font-semibold">New advance</p>
        <StaffPicker value={staff} onChange={setStaff} />
        <div className="flex flex-wrap items-center gap-2">
          <input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount ₹" aria-label="Amount" className={`${field} w-32`} />
          <select aria-label="Recovery" value={instalments} onChange={(e) => setInstalments(Number(e.target.value))} className={field}>
            <option value={1}>Recover in one go</option>
            <option value={2}>2 monthly instalments</option>
            <option value={3}>3 monthly instalments</option>
          </select>
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What is it for?" aria-label="Reason" className={`${field} min-w-[220px] flex-1`} />
          <button className={primary} disabled={!staff || !(Number(amount) > 0) || reason.trim().length < 3 || request.isPending} onClick={() => request.mutate()}>
            {request.isPending ? 'Sending…' : 'Request advance'}
          </button>
        </div>
        <p className="text-xs text-muted-foreground">Up to 50% of a month&apos;s salary, one open advance at a time. Each month&apos;s recovery takes at most 50% of that salary; the rest moves to the next month.</p>
      </div>

      <div className="flex items-center gap-2">
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={field}>
          <option value="">All</option>
          {['PENDING', 'APPROVED', 'PAID', 'REJECTED', 'CANCELLED'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {list.isLoading ? <TableSkeleton rows={4} /> : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No advances.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-white/5 text-xs text-muted-foreground">
              <tr>
                {['Staff', 'Amount', 'Recovered', 'Left', 'Status', 'For', 'Paid', ''].map((h) => <th key={h} className="whitespace-nowrap px-3 py-2 text-left">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.id} className="border-t border-white/5 align-top">
                  <td className="whitespace-nowrap px-3 py-2"><span className="font-medium">{a.staff_name}</span> <span className="text-xs text-muted-foreground">{a.staff_code}</span></td>
                  <td className="whitespace-nowrap px-3 py-2">{rs(a.amount)}{a.cap_exempt ? <span className="ml-1 text-[11px] text-sky-300">earned</span> : a.instalments > 1 ? <span className="ml-1 text-[11px] text-muted-foreground">{a.instalments} instalments</span> : null}</td>
                  <td className="whitespace-nowrap px-3 py-2">{rs(a.recovered)}</td>
                  <td className="whitespace-nowrap px-3 py-2">{rs(a.left_to_recover)}{a.written_off > 0 && <span className="ml-1 text-[11px] text-rose-300">{rs(a.written_off)} written off</span>}</td>
                  <td className="px-3 py-2"><Status status={a.status} /></td>
                  <td className="max-w-[220px] px-3 py-2 text-xs text-muted-foreground">{a.reason}{a.close_reason ? ` — ${a.close_reason}` : ''}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">{a.paid_at ? `${new Date(a.paid_at).toLocaleDateString('en-IN')} · ${a.payout_mode}${a.payout_ref ? ` ${a.payout_ref}` : ''}` : '—'}</td>
                  <td className="whitespace-nowrap px-3 py-2">
                    <div className="flex flex-wrap justify-end gap-1">
                      {canManage && a.status === 'PENDING' && (
                        <button
                          className={btn}
                          disabled={approve.isPending}
                          // Asked once more, and disabled while sending, so it cannot be approved twice (QA WP3.9).
                          onClick={() => { if (window.confirm(`Approve this advance of ₹${Number(a.amount).toLocaleString('en-IN')}? It is then paid out and recovered from salary.`)) approve.mutate(a.id); }}
                        >
                          {approve.isPending ? 'Approving…' : 'Approve'}
                        </button>
                      )}
                      {canManage && a.status === 'APPROVED' && <button className={btn} onClick={() => { setPaying(a.id); setMode('BANK'); setReference(''); }}>Record payment</button>}
                      {canManage && ['PENDING', 'APPROVED'].includes(a.status) && <button className={btn} onClick={() => ask(a.id, 'reject', 'Why is this being refused?')}>Reject</button>}
                      {!canManage && a.status === 'PENDING' && <button className={btn} onClick={() => ask(a.id, 'cancel', 'Why is this being withdrawn?')}>Withdraw</button>}
                      {canWriteOff && a.status === 'PAID' && a.left_to_recover > 0 && <button className={btn} onClick={() => ask(a.id, 'write-off', `Write off ${rs(a.left_to_recover)}? Say why.`)}>Write off</button>}
                    </div>
                    {paying === a.id && (
                      <div className="mt-2 flex flex-wrap items-center justify-end gap-1">
                        <select aria-label="Mode" value={mode} onChange={(e) => setMode(e.target.value)} className={field}>
                          <option value="BANK">Bank</option><option value="UPI">UPI</option><option value="CASH">Cash</option>
                        </select>
                        {mode !== 'CASH' && <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="UTR / reference" aria-label="Reference" className={`${field} w-36`} />}
                        <button className={primary} disabled={pay.isPending || (mode !== 'CASH' && reference.trim().length < 4)} onClick={() => pay.mutate(a.id)}>Save</button>
                        <button className={btn} onClick={() => setPaying(null)}>Back</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Incentives ───────────────────────────────────────────────────────────

function IncentivesTab() {
  const qc = useQueryClient();
  const now = new Date();
  const [staff, setStaff] = useState<StaffOption | null>(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [fundedBy, setFundedBy] = useState('MANAGEMENT');
  const [placementId, setPlacementId] = useState('');
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());

  const list = useQuery({ queryKey: ['incentives'], queryFn: () => api.listIncentives() });
  const items = unwrap<{ items: any[] }>(list.data)?.items ?? [];

  const add = useMutation({
    mutationFn: () => api.addIncentive({
      staff_id: staff!.id, amount: Number(amount), reason, funded_by: fundedBy,
      placement_id: fundedBy === 'CLIENT' ? placementId : undefined, target_month: month, target_year: year,
    }),
    onSuccess: (res: any) => {
      const out = unwrap<{ status: string }>(res);
      toast.success(out.status === 'APPLIED' ? 'Added to that month\'s salary.' : 'Added. It goes on the next salary written.');
      setAmount(''); setReason('');
      qc.invalidateQueries({ queryKey: ['incentives'] });
    },
    onError: fail,
  });
  const cancel = useMutation({
    mutationFn: ({ id, why }: { id: string; why: string }) => api.cancelIncentive(id, why),
    onSuccess: () => { toast.success('Cancelled.'); qc.invalidateQueries({ queryKey: ['incentives'] }); },
    onError: fail,
  });
  const ready = staff && Number(amount) > 0 && reason.trim().length >= 3 && (fundedBy !== 'CLIENT' || placementId);

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-xl border border-white/10 p-4">
        <p className="text-sm font-semibold">Add an incentive</p>
        <StaffPicker value={staff} onChange={(s) => { setStaff(s); setPlacementId(''); }} />
        <div className="flex flex-wrap items-center gap-2">
          <input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount ₹" aria-label="Amount" className={`${field} w-32`} />
          <select aria-label="Paid by" value={fundedBy} onChange={(e) => setFundedBy(e.target.value)} className={field}>
            <option value="MANAGEMENT">Management (not billed)</option>
            <option value="CLIENT">Client (on their invoice)</option>
          </select>
          {fundedBy === 'CLIENT' && (
            <select aria-label="Client" value={placementId} onChange={(e) => setPlacementId(e.target.value)} className={`${field} min-w-[200px]`}>
              <option value="">Which client?</option>
              {(staff?.placements ?? []).map((p) => <option key={p.id} value={p.id}>{p.client_name ?? 'Client'}</option>)}
            </select>
          )}
          <select aria-label="Month" value={month} onChange={(e) => setMonth(Number(e.target.value))} className={field}>
            {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{new Date(2000, i, 1).toLocaleString('en-IN', { month: 'long' })}</option>)}
          </select>
          <input type="number" aria-label="Year" value={year} onChange={(e) => setYear(Number(e.target.value))} className={`${field} w-24`} />
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What is it for?" aria-label="Reason" className={`${field} min-w-[200px] flex-1`} />
          <button className={primary} disabled={!ready || add.isPending} onClick={() => add.mutate()}>{add.isPending ? 'Adding…' : 'Add incentive'}</button>
        </div>
        <p className="text-xs text-muted-foreground">It shows on the salary slip as &quot;Incentive&quot;. If that month&apos;s salary is already released, it goes on the next one.</p>
      </div>

      {list.isLoading ? <TableSkeleton rows={4} /> : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No incentives yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-white/5 text-xs text-muted-foreground">
              <tr>{['Staff', 'Amount', 'Paid by', 'For month', 'Status', 'Reason', ''].map((h) => <th key={h} className="whitespace-nowrap px-3 py-2 text-left">{h}</th>)}</tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id} className="border-t border-white/5">
                  <td className="whitespace-nowrap px-3 py-2"><span className="font-medium">{i.staff_name}</span> <span className="text-xs text-muted-foreground">{i.staff_code}</span></td>
                  <td className="whitespace-nowrap px-3 py-2">{rs(i.amount)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs">{i.funded_by === 'CLIENT' ? `Client: ${i.client_name ?? ''}` : 'Management'}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs">{i.target_month}/{i.target_year}</td>
                  <td className="px-3 py-2"><Status status={i.status} /></td>
                  <td className="max-w-[260px] px-3 py-2 text-xs text-muted-foreground">{i.reason}{i.close_reason ? ` — ${i.close_reason}` : ''}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    {['PENDING', 'APPLIED'].includes(i.status) && !i.payroll_released_at && (
                      <button className={btn} onClick={() => { const why = window.prompt('Why is this being cancelled?'); if (why) cancel.mutate({ id: i.id, why }); }}>Cancel</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Partial slip ─────────────────────────────────────────────────────────

function PartialSlipTab({ canPay }: { canPay: boolean }) {
  const qc = useQueryClient();
  const today = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  const [staff, setStaff] = useState<StaffOption | null>(null);
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [amount, setAmount] = useState('');

  const enabled = !!staff && !!from && !!to;
  const slip = useQuery({ queryKey: ['partial-slip', staff?.id, from, to], queryFn: () => api.getPartialSlip(staff!.id, from, to), enabled, retry: false });
  const html = useQuery({ queryKey: ['partial-slip-html', staff?.id, from, to], queryFn: () => api.printPartialSlip(staff!.id, from, to), enabled, retry: false });
  const s = slip.data ? unwrap<any>(slip.data) : null;

  const printIt = () => {
    if (!html.data) return;
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(frame);
    const before = document.title;
    frame.onload = () => {
      document.title = `Partial slip ${staff?.staff_code ?? ''} ${from} to ${to}`;
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
      setTimeout(() => { document.title = before; frame.remove(); }, 1500);
    };
    frame.srcdoc = html.data;
  };

  const pay = useMutation({
    mutationFn: () => api.requestAdvance({ staff_id: staff!.id, amount: Number(amount), earned_from: from, earned_to: to }),
    onSuccess: () => {
      toast.success('Requested as earned wages. Approve and record it under Advances.');
      setAmount('');
      qc.invalidateQueries({ queryKey: ['advances'] });
      qc.invalidateQueries({ queryKey: ['partial-slip'] });
    },
    onError: fail,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 p-4">
        <StaffPicker value={staff} onChange={setStaff} />
        <label className="flex items-center gap-1 text-xs text-muted-foreground">From <input type="date" value={from} max={today} onChange={(e) => setFrom(e.target.value)} className={field} /></label>
        <label className="flex items-center gap-1 text-xs text-muted-foreground">To <input type="date" value={to} max={today} onChange={(e) => setTo(e.target.value)} className={field} /></label>
        <button className={primary} disabled={!html.data} onClick={printIt}>Print / PDF</button>
      </div>

      {!staff ? <p className="text-sm text-muted-foreground">Choose a staff member and the days.</p>
        : slip.isLoading ? <TableSkeleton rows={3} />
        : slip.error ? <p className="text-sm text-rose-400">{(slip.error as Error).message}</p>
        : s && (
          <>
            <div className="flex flex-wrap gap-x-6 gap-y-1 rounded-xl border border-white/10 p-3 text-sm">
              <span>Earned <strong>{rs(s.gross_salary)}</strong></span>
              <span>ESIC {rs(s.esic_employee)}</span>
              <span>PF {rs(s.pf_employee)}</span>
              <span>Net <strong>{rs(s.net_salary)}</strong></span>
              {s.already_paid_early > 0 && <span>Paid early {rs(s.already_paid_early)}</span>}
              {s.advance_balance > 0 && <span className="text-amber-300">Advance open {rs(s.advance_balance)}</span>}
            </div>
            {(s.problems ?? []).map((p: string) => <p key={p} className="text-xs text-amber-300">{p}</p>)}
            {html.data && <iframe title="Partial salary slip" srcDoc={html.data} sandbox="" className="h-[560px] w-full rounded-xl bg-white" />}
            {canPay && s.payable_now > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 p-3">
                <p className="text-sm">Pay against this slip (up to {rs(s.payable_now)}):</p>
                <input type="number" min={1} max={s.payable_now} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount ₹" aria-label="Amount to pay" className={`${field} w-32`} />
                <button className={primary} disabled={!(Number(amount) > 0) || Number(amount) > s.payable_now || pay.isPending} onClick={() => pay.mutate()}>Request payment</button>
                <p className="w-full text-xs text-muted-foreground">Goes through Advances as earned wages, and the month-end salary takes it back in full.</p>
              </div>
            )}
          </>
        )}
    </div>
  );
}

// ── The screen ───────────────────────────────────────────────────────────

/**
 * Staff pay outside the base salary: advances, incentives and partial slips.
 * The same screen for every role, showing what that role may do.
 */
export function StaffPayScreen({ role }: { role: 'FINANCE' | 'ADMIN' | 'RM' | 'BM' | 'HR' }) {
  const canManage = role === 'FINANCE' || role === 'ADMIN';
  const tabs = [
    ...(role !== 'HR' ? [{ key: 'advances', label: 'Advances' }] : []),
    ...(canManage ? [{ key: 'incentives', label: 'Incentives' }] : []),
    { key: 'partial', label: 'Partial salary slip' },
  ];
  const [tab, setTab] = useState(tabs[0].key);
  return (
    <div className="page-padding mx-auto max-w-[1400px] space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Staff pay</h1>
        <p className="text-sm text-muted-foreground">Advances, incentives and partial salary slips for caregivers and cooks.</p>
      </div>
      <div className="flex gap-1 border-b border-white/10">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold ${tab === t.key ? 'border-[#FF5A1F] text-[#FF5A1F]' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'advances' && <AdvancesTab canManage={canManage} canWriteOff={role === 'ADMIN'} />}
      {tab === 'incentives' && <IncentivesTab />}
      {tab === 'partial' && <PartialSlipTab canPay={canManage} />}
    </div>
  );
}
