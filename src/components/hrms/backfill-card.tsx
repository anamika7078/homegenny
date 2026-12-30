'use client';

/**
 * HRMS P1 backfill: placed field staff without an employee record get one in
 * a single step (designation from their series, reporting manager = their RM).
 * They stay paid through their placement.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { hrmsApi, errMsg } from '@/lib/api/hrms';

export function BackfillCard() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<any | null>(null);
  const { data } = useQuery({ queryKey: ['hrms', 'backfill'], queryFn: hrmsApi.backfillPreview });
  const run = useMutation({
    mutationFn: () => hrmsApi.backfillRun(),
    onSuccess: (r: any) => {
      setResult(r);
      toast.success(`${r.created} employee record(s) created${r.failed ? `, ${r.failed} need attention` : ''}`);
      qc.invalidateQueries({ queryKey: ['hrms', 'backfill'] });
      qc.invalidateQueries({ queryKey: ['employees'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  if (!data?.count && !result) return null;
  return (
    <div className="rounded-2xl border border-sky-500/30 bg-sky-500/10 p-4 text-sm text-sky-100">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2"><Users className="h-4 w-4" />
          {data?.count ?? 0} placed field staff have no employee record yet. Create them all at once: designation from their service type, reporting manager = their RM.</p>
        <Button size="sm" disabled={!data?.count} onClick={() => { setResult(null); setOpen(true); }}>Create employee records</Button>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Create employee records for placed field staff" className="max-w-2xl">
        {!result ? (
          <div className="space-y-3">
            <p className="text-sm text-secondary-foreground">These people get an employee record and keep being paid through their placement:</p>
            <ul className="max-h-60 overflow-y-auto text-sm text-white">{(data?.items ?? []).map((c: any) => <li key={c.id}>{c.full_name} · {c.staff_code} · {c.series}</li>)}</ul>
            <div className="flex justify-end gap-2"><Button variant="outline" className="bg-transparent" onClick={() => setOpen(false)}>Cancel</Button>
              <Button disabled={run.isPending} onClick={() => run.mutate()}>{run.isPending ? 'Creating…' : `Create ${data?.count ?? 0}`}</Button></div>
          </div>
        ) : (
          <div className="space-y-2 text-sm">
            <p className="text-emerald-300">{result.created} created{result.failed ? `, ${result.failed} could not be created:` : '.'}</p>
            <ul className="max-h-60 overflow-y-auto">{result.results.filter((r: any) => !r.ok).map((r: any) => <li key={r.staff_id} className="text-rose-300">{r.staff_code}: {r.error}</li>)}</ul>
            <div className="flex justify-end"><Button onClick={() => setOpen(false)}>Done</Button></div>
          </div>
        )}
      </Modal>
    </div>
  );
}
