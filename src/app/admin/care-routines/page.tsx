'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ClipboardCheck, Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils/cn';

/**
 * Admin → Care Routines (CARE_ROUTINES_PLAN.md R4).
 *
 * Ready-made task lists the family (app) or the RM (web) can start a care plan
 * from. Checks, activities, dos and don'ts — never medicines, those come from
 * the doctor. Families see only routines that are switched ON. Every save is a
 * new version; a home that already used a routine keeps its own copy.
 */

const VITALS: { type: string; label: string }[] = [
  { type: 'BP', label: 'Blood pressure' },
  { type: 'SUGAR_FASTING', label: 'Sugar (fasting)' },
  { type: 'SUGAR_PP', label: 'Sugar (after meal)' },
  { type: 'SUGAR_RANDOM', label: 'Sugar (random)' },
  { type: 'TEMP', label: 'Temperature' },
  { type: 'SPO2', label: 'Oxygen (SpO2)' },
  { type: 'PULSE', label: 'Pulse' },
  { type: 'WEIGHT', label: 'Weight' },
];
// The types the staff app knows (D6). Anything else: OTHER with a clear title.
const ACTIVITY_TYPES = ['WALK', 'EXERCISE', 'PHYSIO', 'BATH', 'POSITION_CHANGE', 'OTHER'];
const tc = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
const timesOut = (t: string) => t.split(',').map((x) => x.trim()).filter(Boolean);
const vitalLabel = (t: string) => VITALS.find((v) => v.type === t)?.label ?? t;

type VRow = { type: string; times: string };
type ARow = { type: string; title: string; times: string; duration_min: string; notes: string };
type Form = { id?: string; name: string; suits: string; description: string; active: boolean; vitals: VRow[]; activities: ARow[]; dos: string; donts: string; night: string };

const empty = (): Form => ({ name: '', suits: '', description: '', active: false, vitals: [], activities: [], dos: '', donts: '', night: 'AUTO' });
const fromRoutine = (r: any): Form => ({
  id: r.id,
  name: r.name ?? '',
  suits: r.suits ?? '',
  description: r.description ?? '',
  active: !!r.active,
  vitals: (r.items?.vitals ?? []).map((v: any) => ({ type: v.type, times: (v.times ?? []).join(', ') })),
  activities: (r.items?.activities ?? []).map((a: any) => ({ type: a.type, title: a.title ?? '', times: (a.times ?? []).join(', '), duration_min: a.duration_min ? String(a.duration_min) : '', notes: a.notes ?? '' })),
  dos: r.items?.dos ?? '',
  donts: r.items?.donts ?? '',
  night: r.items?.night_checks === true ? 'ON' : r.items?.night_checks === false ? 'OFF' : 'AUTO',
});

function Editor({ initial, onDone }: { initial: Form; onDone: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState<Form>(initial);
  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: f.name.trim(),
        suits: f.suits.trim() || null,
        description: f.description.trim() || null,
        active: f.active,
        items: {
          vitals: f.vitals.map((v) => ({ type: v.type, times: timesOut(v.times) })),
          activities: f.activities.map((a) => ({
            type: a.type, title: a.title.trim() || undefined, times: timesOut(a.times),
            duration_min: a.duration_min.trim() ? Number(a.duration_min) : undefined, notes: a.notes.trim() || undefined,
          })),
          dos: f.dos.trim() || null,
          donts: f.donts.trim() || null,
          night_checks: f.night === 'ON' ? true : f.night === 'OFF' ? false : 'AUTO',
        },
      };
      return f.id ? api.adminUpdateCareRoutine(f.id, body) : api.adminCreateCareRoutine(body);
    },
    onSuccess: (r: any) => {
      toast.success(f.id ? `Saved as version ${r?.version}` : 'Routine created');
      qc.invalidateQueries({ queryKey: ['admin', 'care-routines'] });
      onDone();
    },
    onError: (e: Error) => toast.error(e.message || 'Could not save'),
  });
  const setV = (i: number, p: Partial<VRow>) => setF((x) => ({ ...x, vitals: x.vitals.map((v, j) => (j === i ? { ...v, ...p } : v)) }));
  const setA = (i: number, p: Partial<ARow>) => setF((x) => ({ ...x, activities: x.activities.map((a, j) => (j === i ? { ...a, ...p } : a)) }));

  return (
    <div className="space-y-4 text-sm">
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Name" aria-label="Routine name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Bed-ridden patient" />
        <Input label="Suits" aria-label="Who it suits" value={f.suits} onChange={(e) => setF({ ...f, suits: e.target.value })} placeholder="A patient who stays in bed most of the day" />
        <div className="sm:col-span-2"><Input label="Description (only Admin sees it)" aria-label="Description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-[#8D9AB5]">Checks (readings)</p>
          <Button type="button" size="sm" variant="outline" className="h-7 gap-1 bg-transparent text-xs" onClick={() => setF({ ...f, vitals: [...f.vitals, { type: 'BP', times: '' }] })}><Plus className="h-3.5 w-3.5" />Check</Button>
        </div>
        {f.vitals.length === 0 && <p className="text-xs text-[#8D9AB5]">None.</p>}
        {f.vitals.map((v, i) => (
          <div key={i} className="grid items-end gap-2 sm:grid-cols-6">
            <div className="sm:col-span-2"><Select value={v.type} onValueChange={(t) => setV(i, { type: t })}>{VITALS.map((x) => <option key={x.type} value={x.type}>{x.label}</option>)}</Select></div>
            <div className="sm:col-span-3"><Input aria-label={`${vitalLabel(v.type)} times`} value={v.times} onChange={(e) => setV(i, { times: e.target.value })} placeholder="08:00, 20:00" /></div>
            <Button type="button" size="sm" variant="ghost" className="h-9 text-rose-300" aria-label="Remove check" onClick={() => setF({ ...f, vitals: f.vitals.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
        <p className="text-[11px] text-[#8D9AB5]">Checks are taken by a Skilled Caretaker. In a home with only an Unskilled Caretaker they are left out when the routine is added.</p>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-[#8D9AB5]">Activities</p>
          <Button type="button" size="sm" variant="outline" className="h-7 gap-1 bg-transparent text-xs" onClick={() => setF({ ...f, activities: [...f.activities, { type: 'OTHER', title: '', times: '', duration_min: '', notes: '' }] })}><Plus className="h-3.5 w-3.5" />Activity</Button>
        </div>
        {f.activities.length === 0 && <p className="text-xs text-[#8D9AB5]">None.</p>}
        {f.activities.map((a, i) => (
          <div key={i} className="grid items-end gap-2 rounded-lg border border-border/60 p-2 sm:grid-cols-8">
            <div className="sm:col-span-2"><Select value={a.type} onValueChange={(t) => setA(i, { type: t })}>{ACTIVITY_TYPES.map((t) => <option key={t} value={t}>{tc(t)}</option>)}</Select></div>
            <div className="sm:col-span-3"><Input aria-label="Activity title" value={a.title} onChange={(e) => setA(i, { title: e.target.value })} placeholder="Diaper change" /></div>
            <div className="sm:col-span-2"><Input aria-label="Activity times" value={a.times} onChange={(e) => setA(i, { times: e.target.value })} placeholder="07:00, 13:00" /></div>
            <Button type="button" size="sm" variant="ghost" className="h-9 text-rose-300" aria-label="Remove activity" onClick={() => setF({ ...f, activities: f.activities.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" /></Button>
            <div className="sm:col-span-2"><Input aria-label="Minutes" value={a.duration_min} onChange={(e) => setA(i, { duration_min: e.target.value })} placeholder="Minutes" /></div>
            <div className="sm:col-span-6"><Input aria-label="Note for the caregiver" value={a.notes} onChange={(e) => setA(i, { notes: e.target.value })} placeholder="Note for the caregiver" /></div>
          </div>
        ))}
        <p className="text-[11px] text-[#8D9AB5]">Only these types work in the staff app. For anything else pick Other and write a clear title.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs text-[#8D9AB5]">Do (one per line)
          <textarea aria-label="Do" value={f.dos} onChange={(e) => setF({ ...f, dos: e.target.value })} rows={3} className="mt-1 w-full rounded-md border border-border/60 bg-transparent p-2 text-sm text-[#E8EDF8]" />
        </label>
        <label className="block text-xs text-[#8D9AB5]">Don&apos;t (one per line)
          <textarea aria-label="Don't" value={f.donts} onChange={(e) => setF({ ...f, donts: e.target.value })} rows={3} className="mt-1 w-full rounded-md border border-border/60 bg-transparent p-2 text-sm text-[#E8EDF8]" />
        </label>
        <div>
          <p className="mb-1 text-xs text-[#8D9AB5]">Night checks</p>
          <Select value={f.night} onValueChange={(v) => setF({ ...f, night: v })}>
            <option value="AUTO">Leave as the home has it</option>
            <option value="ON">Switch on</option>
            <option value="OFF">Leave off</option>
          </Select>
        </div>
        <label className="flex items-center gap-2 self-end text-sm">
          <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />
          Families can use it (switched on)
        </label>
      </div>

      <div className="flex justify-end gap-2 border-t border-border/60 pt-3">
        <Button type="button" variant="outline" className="bg-transparent" onClick={onDone} disabled={save.isPending}>Cancel</Button>
        <Button type="button" onClick={() => save.mutate()} disabled={save.isPending || !f.name.trim()}>{save.isPending ? 'Saving…' : f.id ? 'Save new version' : 'Create routine'}</Button>
      </div>
    </div>
  );
}

function Versions({ id }: { id: string }) {
  const { data } = useQuery({ queryKey: ['admin', 'care-routine', id], queryFn: () => api.adminGetCareRoutine(id) });
  if (!data) return <p className="text-xs text-[#8D9AB5]">Loading…</p>;
  return (
    <div className="space-y-1 text-xs">
      {(data.versions ?? []).map((v: any) => (
        <p key={v.version}>
          v{v.version} · {new Date(v.changed_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })}
          {v.changed_by ? ` · ${v.changed_by}` : ' · seeded'} · {v.active ? 'on' : 'off'} · {(v.items?.vitals ?? []).length} checks, {(v.items?.activities ?? []).length} activities
        </p>
      ))}
    </div>
  );
}

export default function CareRoutinesPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'care-routines'], queryFn: () => api.adminListCareRoutines() });
  const [editing, setEditing] = useState<Form | null>(null);
  const [history, setHistory] = useState<string | null>(null);
  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => api.adminSetCareRoutineActive(id, active),
    onSuccess: (r: any) => {
      toast.success(r?.active ? 'Switched on — families can pick it now' : 'Switched off');
      qc.invalidateQueries({ queryKey: ['admin', 'care-routines'] });
    },
    onError: (e: Error) => toast.error(e.message || 'Could not change it'),
  });

  return (
    <div className="page-padding min-h-screen space-y-6 text-[#E8EDF8]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-bold tracking-tight"><ClipboardCheck className="h-7 w-7 text-sky-400" /> Care Routines</h1>
          <p className="mt-1 text-sm text-[#8D9AB5]">
            Ready-made task lists the family or the RM can start a care plan from. No medicines. A home gets its own copy, so changing a routine here never changes a home&apos;s plan.
          </p>
        </div>
        {!editing && <Button className="gap-2" onClick={() => setEditing(empty())}><Plus className="h-4 w-4" />New routine</Button>}
      </div>

      {editing && (
        <Card className="border-border/60 bg-[#111A2E]">
          <CardHeader><CardTitle className="text-lg">{editing.id ? `Edit · ${editing.name}` : 'New routine'}</CardTitle></CardHeader>
          <CardContent><Editor initial={editing} onDone={() => setEditing(null)} /></CardContent>
        </Card>
      )}

      {isLoading && <p className="text-[#8D9AB5]">Loading…</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {(data?.items ?? []).map((r: any) => (
          <Card key={r.id} className="border-border/60 bg-[#111A2E]">
            <CardContent className="space-y-2 p-4 text-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{r.name} <span className="text-xs font-normal text-[#8D9AB5]">v{r.version}</span></p>
                  {r.suits && <p className="text-xs text-[#8D9AB5]">{r.suits}</p>}
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={r.active}
                  aria-label={`${r.name} for families`}
                  disabled={toggle.isPending}
                  onClick={() => {
                    if (!r.active && !window.confirm(`Switch on "${r.name}"? Families and RMs can then add it to care plans. Has a nurse checked it?`)) return;
                    toggle.mutate({ id: r.id, active: !r.active });
                  }}
                  className={cn('relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors', r.active ? 'bg-emerald-500' : 'bg-slate-600')}
                >
                  <span className={cn('inline-block h-4 w-4 rounded-full bg-white transition-transform', r.active ? 'translate-x-6' : 'translate-x-1')} />
                </button>
              </div>
              {r.description && <p className="text-xs text-amber-200/80">{r.description}</p>}
              <div className="text-xs">
                {(r.items?.vitals ?? []).map((v: any, i: number) => <p key={`v${i}`}>Check · {vitalLabel(v.type)} · {v.times.join(', ')}</p>)}
                {(r.items?.activities ?? []).map((a: any, i: number) => <p key={`a${i}`}>{a.title} · {a.times.join(', ')}{a.duration_min ? ` · ${a.duration_min} min` : ''}</p>)}
                {r.items?.dos && <p className="mt-1 text-emerald-200/80">Do: {r.items.dos.split('\n').join(' · ')}</p>}
                {r.items?.donts && <p className="text-rose-200/80">Don&apos;t: {r.items.donts.split('\n').join(' · ')}</p>}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-xs text-[#8D9AB5]">
                <span>{r.active ? <span className="text-emerald-400">On for families</span> : 'Off'} · used by {r.used_by_homes ?? 0} home(s)</span>
                <span className="flex gap-2">
                  <button type="button" className="hover:text-[#E8EDF8]" onClick={() => setHistory(history === r.id ? null : r.id)}>Versions</button>
                  <button type="button" className="inline-flex items-center gap-1 hover:text-[#E8EDF8]" onClick={() => setEditing(fromRoutine(r))}><Pencil className="h-3 w-3" />Edit</button>
                </span>
              </div>
              {history === r.id && <Versions id={r.id} />}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
