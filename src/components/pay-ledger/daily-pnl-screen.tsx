'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api } from '@/lib/api/client';
import { TableSkeleton } from '@/components/ui/loading';

const unwrap = <T,>(r: any): T => (r?.data ?? r) as T;
const field = 'rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-foreground';
const rs = (n: unknown) => `₹${Number(n ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const GROUPS = [
  { key: 'day', label: 'Day' }, { key: 'client', label: 'Client' }, { key: 'staff', label: 'Staff' }, { key: 'branch', label: 'Branch' },
];

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-white/10 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`text-xl font-bold ${tone ?? ''}`}>{value}</p>
    </div>
  );
}

function downloadCsv(name: string, rows: any[]) {
  const head = ['Group', 'Present', 'Half days', 'Absent', 'Leave', 'Not marked', 'Disputed', 'Billed', 'Salary', 'Statutory', 'Fee', 'Incentives', 'Written off', 'Margin'];
  const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const body = rows.map((g) => [g.label, g.present, g.half_days, g.absent, g.leave, g.not_marked, g.disputed, g.billable, g.salary, g.statutory, g.fee, g.incentives, g.written_off, g.margin].map(cell).join(','));
  const url = URL.createObjectURL(new Blob([[head.map(cell).join(','), ...body].join('\n')], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * The day-wise attendance snapshot and the profit and loss it adds up to. Earned
 * here is the management fee; salary and employer ESIC/PF pass through.
 */
export function DailyPnlScreen({ canRun }: { canRun: boolean }) {
  const qc = useQueryClient();
  const yesterday = new Date(Date.now() + 5.5 * 3_600_000 - 86_400_000).toISOString().slice(0, 10);
  const [from, setFrom] = useState(`${yesterday.slice(0, 7)}-01`);
  const [to, setTo] = useState(yesterday);
  const [group, setGroup] = useState('day');
  const [day, setDay] = useState<string | null>(null);

  const q = useQuery({ queryKey: ['pnl', from, to, group], queryFn: () => api.getPnl({ from, to, group }), retry: false });
  const p = q.data ? unwrap<any>(q.data) : null;
  const dayQ = useQuery({ queryKey: ['pnl-day', day], queryFn: () => api.getPnlAttendance(day as string), enabled: !!day });
  const dayItems = dayQ.data ? unwrap<{ items: any[] }>(dayQ.data).items : [];

  const run = useMutation({
    mutationFn: () => api.runPnlSnapshots(from, to),
    onSuccess: (res: any) => {
      const out = unwrap<{ days: unknown[]; problems: unknown[] }>(res);
      toast.success(`Built ${out.days.length} day(s)${out.problems.length ? `, ${out.problems.length} with a problem` : ''}.`);
      qc.invalidateQueries({ queryKey: ['pnl'] });
      qc.invalidateQueries({ queryKey: ['pnl-day'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const t = p?.totals;
  const groups: any[] = p?.groups ?? [];
  const off = (p?.reconciliation ?? []).filter((r: any) => !r.matches);

  return (
    <div className="page-padding mx-auto max-w-[1400px] space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Daily P&amp;L</h1>
        <p className="text-sm text-muted-foreground">Built every night for the day before. We earn the management fee; salary and employer ESIC/PF pass through.</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1 text-xs text-muted-foreground">From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={field} /></label>
        <label className="flex items-center gap-1 text-xs text-muted-foreground">To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={field} /></label>
        <div className="flex gap-1">
          {GROUPS.map((g) => (
            <button key={g.key} onClick={() => { setGroup(g.key); setDay(null); }} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${group === g.key ? 'bg-[#FF5A1F] text-white' : 'border border-white/10 text-muted-foreground hover:text-foreground'}`}>{g.label}</button>
          ))}
        </div>
        <div className="ml-auto flex gap-2">
          <button disabled={!groups.length} onClick={() => downloadCsv(`pnl-${from}-to-${to}-${group}.csv`, groups)} className="rounded-lg border border-white/15 px-3 py-1.5 text-sm font-semibold hover:bg-white/5 disabled:opacity-40">CSV</button>
          {canRun && <button disabled={run.isPending} onClick={() => run.mutate()} className="rounded-lg border border-white/15 px-3 py-1.5 text-sm font-semibold hover:bg-white/5 disabled:opacity-40">{run.isPending ? 'Building…' : 'Rebuild these dates'}</button>}
        </div>
      </div>

      {q.isLoading ? <TableSkeleton rows={6} />
        : q.error ? <p className="text-sm text-rose-400">{(q.error as Error).message}</p>
        : p && (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat label="Fee earned" value={rs(t.fee)} />
              <Stat label="Management incentives" value={rs(t.incentives)} />
              <Stat label="Advances written off" value={rs(t.written_off)} />
              <Stat label="Margin" value={rs(t.margin)} tone={t.margin < 0 ? 'text-rose-400' : 'text-emerald-400'} />
            </div>
            <p className="text-xs text-muted-foreground">
              Billed before GST {rs(t.billable)} · salary {rs(t.salary)} · employer ESIC/PF {rs(t.statutory)}
              {t.unallocated_costs > 0 ? ` · ${rs(t.unallocated_costs)} of costs not tied to a row below, included in the margin` : ''}
            </p>

            {off.length > 0 && (
              <div className="space-y-1 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                <p className="font-semibold">These differ from their approved invoice. The invoice is the true figure; rebuild the dates if attendance was corrected.</p>
                {off.map((r: any) => <p key={`${r.client_id}-${r.period_month}`}>{r.customer_name} · {r.period_month}/{r.period_year} · snapshot {rs(r.snapshot_fee)} vs invoice {rs(r.invoice_fee)} ({r.invoices})</p>)}
              </div>
            )}

            {groups.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing built for these dates yet.{canRun ? ' Use "Rebuild these dates".' : ''}</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-white/10">
                <table className="w-full min-w-[920px] text-sm">
                  <thead className="bg-white/5 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 text-left capitalize">{group}</th>
                      {['Present', '½', 'Absent', 'Leave', 'Not marked', 'Disputed', 'Billed', 'Fee', 'Incentives', 'Written off', 'Margin'].map((h) => <th key={h} className="whitespace-nowrap px-3 py-2 text-right">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {groups.map((g) => (
                      <tr key={g.key ?? g.label} onClick={() => group === 'day' && setDay(g.key === day ? null : g.key)} className={`border-t border-white/5 ${group === 'day' ? 'cursor-pointer hover:bg-white/5' : ''} ${g.key === day ? 'bg-white/5' : ''}`}>
                        <td className="whitespace-nowrap px-3 py-2 font-medium">{g.label}</td>
                        <td className="px-3 py-2 text-right">{g.present}</td>
                        <td className="px-3 py-2 text-right">{g.half_days || ''}</td>
                        <td className="px-3 py-2 text-right">{g.absent || ''}</td>
                        <td className="px-3 py-2 text-right">{g.leave || ''}</td>
                        <td className={`px-3 py-2 text-right ${g.not_marked ? 'text-amber-300' : ''}`}>{g.not_marked || ''}</td>
                        <td className={`px-3 py-2 text-right ${g.disputed ? 'text-rose-300' : ''}`}>{g.disputed || ''}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-right">{rs(g.billable)}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-right">{rs(g.fee)}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-right">{g.incentives ? rs(g.incentives) : ''}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-right">{g.written_off ? rs(g.written_off) : ''}</td>
                        <td className={`whitespace-nowrap px-3 py-2 text-right font-semibold ${g.margin < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>{rs(g.margin)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {group === 'day' && groups.length > 0 && !day && <p className="text-xs text-muted-foreground">Click a day to see who was where.</p>}

            {day && (
              <div className="space-y-2">
                <p className="text-sm font-semibold">{day}: who was where</p>
                {dayQ.isLoading ? <TableSkeleton rows={3} /> : (
                  <div className="overflow-x-auto rounded-xl border border-white/10">
                    <table className="w-full min-w-[760px] text-sm">
                      <thead className="bg-white/5 text-xs text-muted-foreground">
                        <tr>{['Staff', 'Client', 'Marked', 'By', 'Client OK', 'Salary', 'Fee'].map((h) => <th key={h} className="whitespace-nowrap px-3 py-2 text-left">{h}</th>)}</tr>
                      </thead>
                      <tbody>
                        {dayItems.map((d) => (
                          <tr key={d.placement_id} className="border-t border-white/5">
                            <td className="whitespace-nowrap px-3 py-2">{d.staff_name} <span className="text-xs text-muted-foreground">{d.staff_code}</span></td>
                            <td className="whitespace-nowrap px-3 py-2">{d.client_name ?? '—'}</td>
                            <td className={`whitespace-nowrap px-3 py-2 ${d.attendance_status === 'NOT_MARKED' ? 'text-amber-300' : d.attendance_status === 'ABSENT' ? 'text-rose-400' : ''}`}>{d.attendance_status}</td>
                            <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">{d.source ?? '—'}</td>
                            <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">{d.client_status ?? '—'}</td>
                            <td className="whitespace-nowrap px-3 py-2">{rs(d.salary)}</td>
                            <td className="whitespace-nowrap px-3 py-2">{rs(d.fee)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </>
        )}
    </div>
  );
}
