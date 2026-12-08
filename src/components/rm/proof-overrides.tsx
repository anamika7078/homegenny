'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Trash2 } from 'lucide-react';
import { api } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

/**
 * Extra proof for one household (C4): e.g. a second medicine photo for a
 * patient on many tablets. Overrides only add photos to the Admin rule; one
 * active override per task type. Switched-off overrides stay listed.
 */

const TYPES = ['MEDICATION', 'MEAL', 'BATH', 'ACTIVITY', 'VITAL', 'PATIENT_CHECKIN', 'NIGHT_CHECK'];
const tc = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

export function ProofOverrides({ placementId }: { placementId: string }) {
  const q = useQuery({ queryKey: ['proof-overrides', placementId], queryFn: () => api.getProofOverrides(placementId) });
  const [type, setType] = useState('MEDICATION');
  const [extra, setExtra] = useState('1');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const active = (q.data?.items ?? []).filter((o: any) => o.active);

  const add = async () => {
    setBusy(true);
    try {
      await api.addProofOverride(placementId, { task_type: type, extra_photos: Number(extra), note });
      toast.success('Override saved');
      setNote('');
      q.refetch();
    } catch (e) {
      toast.error((e as Error).message || 'Could not save');
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string) => {
    try {
      await api.removeProofOverride(placementId, id);
      q.refetch();
    } catch (e) {
      toast.error((e as Error).message || 'Could not switch it off');
    }
  };

  return (
    <section className="glass-card rounded-xl p-5">
      <h2 className="mb-1 text-sm font-bold">Proof overrides</h2>
      <p className="mb-3 text-xs text-muted-foreground">Ask for more photos than the standard rule at this household. The caretaker sees the note.</p>
      {active.length === 0 && <p className="mb-3 text-sm text-muted-foreground">None — the standard rules apply.</p>}
      <div className="mb-3 divide-y divide-white/5">
        {active.map((o: any) => (
          <div key={o.id} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span>
              <span className="font-semibold">{tc(o.task_type)}</span>: +{o.extra_photos} photo{o.extra_photos > 1 ? 's' : ''}
              <span className="ml-2 text-xs text-muted-foreground">
                → {(q.data?.rules?.[o.task_type]?.photos ?? []).map(tc).join(' + ')} · {o.note}
              </span>
            </span>
            <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs text-rose-300" onClick={() => remove(o.id)}><Trash2 className="h-3.5 w-3.5" />Switch off</Button>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-44"><Select label="Task type" value={type} onValueChange={setType}>{TYPES.map((t) => <option key={t} value={t}>{tc(t)}</option>)}</Select></div>
        <div className="w-32"><Select label="Extra photos" value={extra} onValueChange={setExtra}>{['1', '2', '3'].map((n) => <option key={n} value={n}>{`+${n}`}</option>)}</Select></div>
        <div className="min-w-[220px] flex-1"><Input label="Why" aria-label="Override note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Many tablets — photo the strip and the tablets in hand" /></div>
        <Button size="sm" disabled={busy || !note.trim()} onClick={add}>Add</Button>
      </div>
    </section>
  );
}
