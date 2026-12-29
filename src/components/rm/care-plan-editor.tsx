'use client';

import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FileText, ListChecks, Moon, Plus, Sun, Trash2, Upload } from 'lucide-react';
import { api } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/utils/cn';

/**
 * The RM side writes the care plan too (CARE_PROOF_PLAN.md D1): medicines with
 * their calendar (daily / every other day / chosen weekdays, start and end,
 * prescription), checks, activities, patient details and notes.
 *
 * Every save is a new plan version; the caretaker and the family are told what
 * changed. Item ids are sent back so a medicine stays "the same medicine"
 * across versions and today's ticks stay attached to it.
 *
 * CARE_ROUTINES_PLAN.md: the plan is the home's (every caregiver there gets it);
 * each time sits in Day or Night (by the clock, or moved by hand here); and a
 * routine from the library can be added — it merges into what is typed, and is
 * saved only with the plan.
 */

const ROUTES = ['ORAL', 'INJECTION', 'DROPS', 'INHALER', 'TOPICAL', 'OTHER'];
const FOOD = ['ANY', 'BEFORE', 'AFTER', 'WITH'];
const ACTIVITY_TYPES = ['WALK', 'EXERCISE', 'PHYSIO', 'BATH', 'POSITION_CHANGE', 'OTHER'];
/** Radix Select refuses an empty value, so "not said" has its own. */
const NO_MOBILITY = 'NOT_SAID';
const MOBILITY = [NO_MOBILITY, 'INDEPENDENT', 'ASSISTED', 'WHEELCHAIR', 'BEDRIDDEN'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const tc = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

type Sec = 'DAY' | 'NIGHT';
type Sections = Record<string, Sec>;
type Med = {
  id?: string; name: string; dose: string; unit: string; route: string; times: string; food_relation: string;
  frequency: 'DAILY' | 'ALTERNATE' | 'WEEKLY'; days_of_week: number[]; start_date: string; end_date: string;
  instructions: string; prescription_file_id: string; sections: Sections;
};
type Vital = { id?: string; type: string; times: string; min: string; max: string; systolic_min: string; systolic_max: string; diastolic_min: string; diastolic_max: string; sections: Sections };
type Activity = { id?: string; type: string; title: string; times: string; duration_min: string; notes: string; sections: Sections };
export type SectionBounds = { day_starts: string; night_starts: string };
const DEFAULT_BOUNDS: SectionBounds = { day_starts: '08:00', night_starts: '20:00' };
type VitalType = { type: string; label: string; unit: string; default_min?: number; default_max?: number };

const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));
const newMed = (): Med => ({ name: '', dose: '', unit: '', route: 'ORAL', times: '', food_relation: 'ANY', frequency: 'DAILY', days_of_week: [], start_date: '', end_date: '', instructions: '', prescription_file_id: '', sections: {} });
const newVital = (type = 'BP'): Vital => ({ type, times: '', min: '', max: '', systolic_min: '', systolic_max: '', diastolic_min: '', diastolic_max: '', sections: {} });
const newActivity = (): Activity => ({ type: 'WALK', title: '', times: '', duration_min: '', notes: '', sections: {} });
const timesOut = (t: string) => t.split(',').map((x) => x.trim()).filter(Boolean);
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** Day from day_starts to night_starts, Night the rest — the same rule as the server. */
export function sectionByClock(t: string, b: SectionBounds = DEFAULT_BOUNDS): Sec {
  const x = mins(t);
  const d = mins(b.day_starts);
  const n = mins(b.night_starts);
  const inDay = d <= n ? x >= d && x < n : x >= d || x < n;
  return inDay ? 'DAY' : 'NIGHT';
}
/** Only the hand-set sections of times the item still has. */
const sectionsOut = (times: string, sections: Sections) =>
  Object.fromEntries(Object.entries(sections).filter(([t]) => timesOut(times).includes(t)));

const medsIn = (list: any[]): Med[] => (list ?? []).map((m: any) => ({
  id: m.id, name: str(m.name), dose: str(m.dose), unit: str(m.unit), route: m.route ?? 'ORAL', times: (m.times ?? []).join(', '),
  food_relation: m.food_relation ?? 'ANY', frequency: m.frequency ?? 'DAILY', days_of_week: m.days_of_week ?? [],
  start_date: str(m.start_date), end_date: str(m.end_date), instructions: str(m.instructions), prescription_file_id: str(m.prescription_file_id),
  sections: m.sections ?? {},
}));
const vitalsIn = (list: any[]): Vital[] => (list ?? []).map((v: any) => ({
  id: v.id, type: v.type, times: (v.times ?? []).join(', '), min: str(v.min), max: str(v.max),
  systolic_min: str(v.systolic_min), systolic_max: str(v.systolic_max), diastolic_min: str(v.diastolic_min), diastolic_max: str(v.diastolic_max),
  sections: v.sections ?? {},
}));
const actsIn = (list: any[]): Activity[] => (list ?? []).map((a: any) => ({
  id: a.id, type: a.type, title: str(a.title), times: (a.times ?? []).join(', '), duration_min: str(a.duration_min), notes: str(a.notes),
  sections: a.sections ?? {},
}));

/** One chip per time: ☀ Day / 🌙 Night. A click moves it to the other section; back to the clock's section clears the override. */
function SectionChips({ times, sections, bounds, onChange }: { times: string; sections: Sections; bounds: SectionBounds; onChange: (s: Sections) => void }) {
  const list = timesOut(times).filter((t) => HHMM.test(t));
  if (!list.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className="mr-1 text-[11px] text-slate-400">Section:</span>
      {list.map((t) => {
        const auto = sectionByClock(t, bounds);
        const cur = sections[t] ?? auto;
        const byHand = !!sections[t];
        const flip = () => {
          const next: Sec = cur === 'DAY' ? 'NIGHT' : 'DAY';
          const rest = { ...sections };
          if (next === auto) delete rest[t];
          else rest[t] = next;
          onChange(rest);
        };
        return (
          <button
            key={t}
            type="button"
            onClick={flip}
            title={byHand ? 'Moved by hand — click to move back' : 'By the clock — click to move to the other section'}
            aria-label={`${t} is in ${cur === 'DAY' ? 'Day' : 'Night'}${byHand ? ' (moved by hand)' : ''}`}
            className={cn(
              'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px]',
              cur === 'DAY' ? 'border-amber-400/40 bg-amber-400/10 text-amber-200' : 'border-indigo-400/40 bg-indigo-400/10 text-indigo-200',
              byHand && 'ring-1 ring-white/40',
            )}
          >
            {cur === 'DAY' ? <Sun className="h-3 w-3" /> : <Moon className="h-3 w-3" />}
            {t} {cur === 'DAY' ? 'Day' : 'Night'}{byHand ? ' ✎' : ''}
          </button>
        );
      })}
    </div>
  );
}

/** "Add from a routine": pick active routines, the server merges them into what is typed (nothing saved yet). */
function RoutinePicker({ placementId, base, onApply, onClose }: {
  placementId: string;
  base: Record<string, unknown>;
  onApply: (draft: any, added: any[], warnings: string[]) => void;
  onClose: () => void;
}) {
  const [list, setList] = useState<any[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.getCareRoutines().then((r: any) => setList(r?.items ?? [])).catch((e) => { toast.error((e as Error).message || 'Could not load routines'); setList([]); });
  }, []);
  const apply = async () => {
    setBusy(true);
    try {
      const r = await api.getRoutineDraft(placementId, picked, base);
      onApply(r?.draft, r?.added ?? [], r?.warnings ?? []);
    } catch (e) {
      toast.error((e as Error).message || 'Could not add the routine');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3 rounded-lg border border-sky-500/30 bg-sky-500/5 p-3">
      <p className="text-xs font-semibold text-sky-200">Add from a routine</p>
      {list === null && <p className="text-xs text-muted-foreground">Loading…</p>}
      {list?.length === 0 && <p className="text-xs text-muted-foreground">No routines are switched on yet. Admin turns them on under Care Routines.</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        {(list ?? []).map((r) => {
          const on = picked.includes(r.id);
          return (
            <label key={r.id} className={cn('flex cursor-pointer gap-2 rounded-lg border p-2 text-xs', on ? 'border-sky-400 bg-sky-400/10' : 'border-white/10')}>
              <input type="checkbox" checked={on} onChange={() => setPicked((xs) => (on ? xs.filter((x) => x !== r.id) : [...xs, r.id]))} className="mt-0.5" />
              <span>
                <span className="block font-semibold text-white">{r.name}</span>
                {r.suits && <span className="block text-muted-foreground">{r.suits}</span>}
                <span className="block text-muted-foreground">{r.counts?.checks ?? 0} checks · {r.counts?.activities ?? 0} activities</span>
              </span>
            </label>
          );
        })}
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="outline" onClick={onClose} disabled={busy}>Close</Button>
        <Button type="button" size="sm" onClick={apply} disabled={busy || !picked.length}>{busy ? 'Adding…' : 'Add to the plan'}</Button>
      </div>
    </div>
  );
}
const numOut = (v: string) => (v.trim() === '' ? undefined : Number(v));
const listOut = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);

function Field({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1 block text-[11px] font-medium text-slate-400">{label}</span>
      {children}
    </label>
  );
}

function Group({ title, onAdd, addLabel, children }: { title: string; onAdd?: () => void; addLabel?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-muted-foreground">{title}</p>
        {onAdd && <Button type="button" size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={onAdd}><Plus className="h-3.5 w-3.5" />{addLabel}</Button>}
      </div>
      {children}
    </div>
  );
}

export function CarePlanEditor({ placementId, plan, vitalTypes, sectionBounds, caregivers, onSaved, onCancel }: {
  placementId: string;
  plan: any | null;
  vitalTypes: VitalType[];
  sectionBounds?: SectionBounds;
  /** Everyone looking after the home: the plan is saved for all of them. */
  caregivers?: { staff_name: string; duty: string | null }[];
  onSaved: (data: any) => void;
  onCancel: () => void;
}) {
  const bounds = sectionBounds ?? plan?.section_bounds ?? DEFAULT_BOUNDS;
  const [meds, setMeds] = useState<Med[]>(() => medsIn(plan?.medications));
  const [vitals, setVitals] = useState<Vital[]>(() => vitalsIn(plan?.vitals));
  const [acts, setActs] = useState<Activity[]>(() => actsIn(plan?.activities));
  const [picking, setPicking] = useState(false);
  const [applied, setApplied] = useState<{ id: string; version: number; name: string }[]>([]);
  const [routineNote, setRoutineNote] = useState<{ added: any[]; warnings: string[] } | null>(null);
  const pt = plan?.patient ?? {};
  const [patient, setPatient] = useState({
    name: str(pt.name), age: str(pt.age), gender: str(pt.gender), mobility: str(pt.mobility),
    conditions: (pt.conditions ?? []).join(', '), allergies: (pt.allergies ?? []).join(', '),
    doctor_name: str(pt.doctor_name), doctor_phone: str(pt.doctor_phone),
    emergency_contact_name: str(pt.emergency_contact_name), emergency_contact_phone: str(pt.emergency_contact_phone),
  });
  const [notes, setNotes] = useState({ diet_notes: str(plan?.diet_notes), dos: str(plan?.dos), donts: str(plan?.donts) });
  // Night checks (D9): automatic from the shift unless set here.
  const [night, setNight] = useState<string>(plan?.night_checks === true ? 'ON' : plan?.night_checks === false ? 'OFF' : 'AUTO');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<number | null>(null);

  const setMed = (i: number, patch: Partial<Med>) => setMeds((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setVital = (i: number, patch: Partial<Vital>) => setVitals((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setAct = (i: number, patch: Partial<Activity>) => setActs((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const attach = async (i: number, file: File | undefined) => {
    if (!file) return;
    setUploading(i);
    try {
      const r = await api.uploadCareFile(placementId, 'PRESCRIPTION', file);
      setMed(i, { prescription_file_id: r.id });
      toast.success('Prescription attached');
    } catch (e) {
      toast.error((e as Error).message || 'Upload failed');
    } finally {
      setUploading(null);
    }
  };

  const bodyNow = () => ({
      patient: {
        ...patient,
        age: numOut(patient.age),
        conditions: listOut(patient.conditions),
        allergies: listOut(patient.allergies),
      },
      medications: meds.map((m) => ({
        ...(m.id ? { id: m.id } : {}),
        name: m.name, dose: m.dose, unit: m.unit || undefined, route: m.route, times: timesOut(m.times), food_relation: m.food_relation,
        frequency: m.frequency, ...(m.frequency === 'WEEKLY' ? { days_of_week: m.days_of_week } : {}),
        start_date: m.start_date || undefined, end_date: m.end_date || undefined,
        instructions: m.instructions || undefined, prescription_file_id: m.prescription_file_id || undefined,
        sections: sectionsOut(m.times, m.sections),
      })),
      vitals: vitals.map((v) => ({
        ...(v.id ? { id: v.id } : {}),
        type: v.type, times: timesOut(v.times),
        ...(v.type === 'BP'
          ? { systolic_min: numOut(v.systolic_min), systolic_max: numOut(v.systolic_max), diastolic_min: numOut(v.diastolic_min), diastolic_max: numOut(v.diastolic_max) }
          : { min: numOut(v.min), max: numOut(v.max) }),
        sections: sectionsOut(v.times, v.sections),
      })),
      activities: acts.map((a) => ({
        ...(a.id ? { id: a.id } : {}),
        type: a.type, title: a.title || undefined, times: timesOut(a.times), duration_min: numOut(a.duration_min), notes: a.notes || undefined,
        sections: sectionsOut(a.times, a.sections),
      })),
      ...notes,
      night_checks: night === 'ON' ? true : night === 'OFF' ? false : 'AUTO',
  });

  /** The routine draft replaces the editor's lists (it was built from them), nothing is saved yet. */
  const applyDraft = (draft: any, added: any[], warnings: string[]) => {
    if (!draft) return;
    setMeds(medsIn(draft.medications));
    setVitals(vitalsIn(draft.vitals));
    setActs(actsIn(draft.activities));
    setNotes((n) => ({ ...n, dos: str(draft.dos), donts: str(draft.donts) }));
    if (draft.night_checks === true) setNight('ON');
    setApplied((xs) => [...xs, ...(draft.applied_routines ?? []).filter((r: any) => !xs.some((x) => x.id === r.id))]);
    setRoutineNote({ added, warnings });
    setPicking(false);
    toast.success(added.length ? `${added.length} item(s) added — check them, then save` : 'Nothing new to add');
  };

  const save = async () => {
    const body = { ...bodyNow(), ...(applied.length ? { applied_routines: applied.map((r) => r.id) } : {}) };
    setSaving(true);
    try {
      const r = await api.saveCarePlan(placementId, body);
      toast.success(r?.plan?.version && r.plan.version !== plan?.version ? `Saved as v${r.plan.version} — caretaker and family told` : 'Nothing changed');
      onSaved(r);
    } catch (e) {
      toast.error((e as Error).message || 'Could not save the plan');
    } finally {
      setSaving(false);
    }
  };

  const typeLabel = (t: string) => vitalTypes.find((v) => v.type === t)?.label ?? t;

  return (
    <div className="space-y-5 text-sm">
      <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
        Saving makes a new version of the family&apos;s plan. The caretaker must read it again, and the family is told it was changed by HomeGenny.
        Times are 24-hour, comma separated (e.g. 08:00, 20:00). Each time falls in Day ({bounds.day_starts}–{bounds.night_starts}) or Night; click a time&apos;s chip to move it.
        {caregivers && caregivers.length > 1 && <> This plan is for the whole home: {caregivers.map((c) => `${c.staff_name}${c.duty ? ` (${c.duty})` : ''}`).join(', ')} — each gets the tasks of their own duty hours.</>}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" className="gap-1" onClick={() => setPicking((x) => !x)}><ListChecks className="h-3.5 w-3.5" />Add from a routine</Button>
        {applied.length > 0 && <span className="text-xs text-sky-200">Routine added: {applied.map((r) => r.name).join(', ')} — saved with the plan</span>}
      </div>
      {picking && <RoutinePicker placementId={placementId} base={bodyNow()} onApply={applyDraft} onClose={() => setPicking(false)} />}
      {routineNote && (routineNote.added.length > 0 || routineNote.warnings.length > 0) && (
        <div className="rounded-lg border border-white/10 bg-white/5 p-3 text-xs">
          {routineNote.added.map((a, i) => <p key={i}>+ {a.text} <span className="text-muted-foreground">({a.routine})</span></p>)}
          {routineNote.warnings.map((w, i) => <p key={`w${i}`} className="text-amber-300">! {w}</p>)}
        </div>
      )}

      <Group title="Medicines" onAdd={() => setMeds((xs) => [...xs, newMed()])} addLabel="Medicine">
        {meds.length === 0 && <p className="text-xs text-muted-foreground">No medicines.</p>}
        {meds.map((m, i) => (
          <div key={m.id ?? `new-${i}`} className="space-y-2 rounded-lg border border-white/10 p-3">
            <div className="grid gap-2 sm:grid-cols-4">
              <Field label="Name" className="sm:col-span-2"><Input aria-label="Medicine name" value={m.name} onChange={(e) => setMed(i, { name: e.target.value })} placeholder="Metformin" /></Field>
              <Field label="Dose"><Input aria-label="Dose" value={m.dose} onChange={(e) => setMed(i, { dose: e.target.value })} placeholder="500" /></Field>
              <Field label="Unit"><Input aria-label="Unit" value={m.unit} onChange={(e) => setMed(i, { unit: e.target.value })} placeholder="mg" /></Field>
              <Field label="Times"><Input aria-label="Medicine times" value={m.times} onChange={(e) => setMed(i, { times: e.target.value })} placeholder="08:00, 20:00" /></Field>
              <Field label="Route"><Select value={m.route} onValueChange={(v) => setMed(i, { route: v })}>{ROUTES.map((r) => <option key={r} value={r}>{tc(r)}</option>)}</Select></Field>
              <Field label="Food"><Select value={m.food_relation} onValueChange={(v) => setMed(i, { food_relation: v })}>{FOOD.map((r) => <option key={r} value={r}>{r === 'ANY' ? 'Any time' : `${tc(r)} food`}</option>)}</Select></Field>
              <Field label="How often">
                <Select value={m.frequency} onValueChange={(v) => setMed(i, { frequency: v as Med['frequency'] })}>
                  <option value="DAILY">Every day</option>
                  <option value="ALTERNATE">Every other day</option>
                  <option value="WEEKLY">Chosen weekdays</option>
                </Select>
              </Field>
              <Field label={m.frequency === 'ALTERNATE' ? 'First day (required)' : 'Start'}><Input aria-label="Start date" type="date" value={m.start_date} onChange={(e) => setMed(i, { start_date: e.target.value })} /></Field>
              <Field label="End"><Input aria-label="End date" type="date" value={m.end_date} onChange={(e) => setMed(i, { end_date: e.target.value })} /></Field>
              <Field label="Instructions" className="sm:col-span-2"><Input aria-label="Instructions" value={m.instructions} onChange={(e) => setMed(i, { instructions: e.target.value })} placeholder="Crush and mix in water" /></Field>
            </div>
            <SectionChips times={m.times} sections={m.sections} bounds={bounds} onChange={(sec) => setMed(i, { sections: sec })} />
            {m.frequency === 'WEEKLY' && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 text-[11px] text-slate-400">Days:</span>
                {DAYS.map((d, k) => {
                  const on = m.days_of_week.includes(k + 1);
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setMed(i, { days_of_week: on ? m.days_of_week.filter((x) => x !== k + 1) : [...m.days_of_week, k + 1].sort() })}
                      className={cn('rounded-md border px-2 py-1 text-xs', on ? 'border-brand-500 bg-brand-500/20 text-white' : 'border-white/10 text-muted-foreground')}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground hover:text-foreground">
                {m.prescription_file_id ? <FileText className="h-4 w-4 text-emerald-300" /> : <Upload className="h-4 w-4" />}
                {uploading === i ? 'Uploading…' : m.prescription_file_id ? 'Prescription attached · replace' : 'Attach prescription (photo or PDF)'}
                <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={(e) => attach(i, e.target.files?.[0])} />
              </label>
              <Button type="button" size="sm" variant="ghost" className="h-7 gap-1 text-xs text-rose-300" onClick={() => setMeds((xs) => xs.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" />Stop</Button>
            </div>
          </div>
        ))}
      </Group>

      <Group title="Checks (vitals)" onAdd={() => setVitals((xs) => [...xs, newVital(vitalTypes[0]?.type)])} addLabel="Check">
        {vitals.length === 0 && <p className="text-xs text-muted-foreground">No checks.</p>}
        {vitals.map((v, i) => (
          <div key={v.id ?? `new-${i}`} className="grid items-end gap-2 rounded-lg border border-white/10 p-3 sm:grid-cols-6">
            <Field label="Check" className="sm:col-span-2"><Select value={v.type} onValueChange={(t) => setVital(i, { type: t })}>{vitalTypes.map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}</Select></Field>
            <Field label="Times"><Input aria-label={`${typeLabel(v.type)} times`} value={v.times} onChange={(e) => setVital(i, { times: e.target.value })} placeholder="08:00" /></Field>
            {v.type === 'BP' ? (
              <>
                <Field label="Systolic min–max"><div className="flex gap-1"><Input aria-label="Systolic min" value={v.systolic_min} onChange={(e) => setVital(i, { systolic_min: e.target.value })} placeholder="90" /><Input aria-label="Systolic max" value={v.systolic_max} onChange={(e) => setVital(i, { systolic_max: e.target.value })} placeholder="140" /></div></Field>
                <Field label="Diastolic min–max"><div className="flex gap-1"><Input aria-label="Diastolic min" value={v.diastolic_min} onChange={(e) => setVital(i, { diastolic_min: e.target.value })} placeholder="60" /><Input aria-label="Diastolic max" value={v.diastolic_max} onChange={(e) => setVital(i, { diastolic_max: e.target.value })} placeholder="90" /></div></Field>
              </>
            ) : (
              <Field label={`Safe range (${vitalTypes.find((t) => t.type === v.type)?.unit ?? ''})`} className="sm:col-span-2">
                <div className="flex gap-1">
                  <Input aria-label="Min" value={v.min} onChange={(e) => setVital(i, { min: e.target.value })} placeholder={str(vitalTypes.find((t) => t.type === v.type)?.default_min ?? 'min')} />
                  <Input aria-label="Max" value={v.max} onChange={(e) => setVital(i, { max: e.target.value })} placeholder={str(vitalTypes.find((t) => t.type === v.type)?.default_max ?? 'max')} />
                </div>
              </Field>
            )}
            <Button type="button" size="sm" variant="ghost" className="h-9 gap-1 text-xs text-rose-300" onClick={() => setVitals((xs) => xs.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" />Remove</Button>
            <div className="sm:col-span-6"><SectionChips times={v.times} sections={v.sections} bounds={bounds} onChange={(sec) => setVital(i, { sections: sec })} /></div>
          </div>
        ))}
      </Group>

      <Group title="Activities" onAdd={() => setActs((xs) => [...xs, newActivity()])} addLabel="Activity">
        {acts.length === 0 && <p className="text-xs text-muted-foreground">No activities.</p>}
        {acts.map((a, i) => (
          <div key={a.id ?? `new-${i}`} className="grid items-end gap-2 rounded-lg border border-white/10 p-3 sm:grid-cols-6">
            <Field label="Type"><Select value={a.type} onValueChange={(t) => setAct(i, { type: t })}>{ACTIVITY_TYPES.map((t) => <option key={t} value={t}>{tc(t)}</option>)}</Select></Field>
            <Field label="Title" className="sm:col-span-2"><Input aria-label="Activity title" value={a.title} onChange={(e) => setAct(i, { title: e.target.value })} placeholder="Evening walk" /></Field>
            <Field label="Times"><Input aria-label="Activity times" value={a.times} onChange={(e) => setAct(i, { times: e.target.value })} placeholder="17:30" /></Field>
            <Field label="Minutes"><Input aria-label="Minutes" value={a.duration_min} onChange={(e) => setAct(i, { duration_min: e.target.value })} placeholder="20" /></Field>
            <Button type="button" size="sm" variant="ghost" className="h-9 gap-1 text-xs text-rose-300" onClick={() => setActs((xs) => xs.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" />Remove</Button>
            <Field label="Note for the caregiver" className="sm:col-span-6"><Input aria-label="Activity note" value={a.notes} onChange={(e) => setAct(i, { notes: e.target.value })} placeholder="Hold his left arm" /></Field>
            <div className="sm:col-span-6"><SectionChips times={a.times} sections={a.sections} bounds={bounds} onChange={(sec) => setAct(i, { sections: sec })} /></div>
          </div>
        ))}
      </Group>

      <Group title="Patient">
        <div className="grid gap-2 sm:grid-cols-4">
          <Field label="Name" className="sm:col-span-2"><Input aria-label="Patient name" value={patient.name} onChange={(e) => setPatient({ ...patient, name: e.target.value })} /></Field>
          <Field label="Age"><Input aria-label="Age" value={patient.age} onChange={(e) => setPatient({ ...patient, age: e.target.value })} /></Field>
          <Field label="Mobility"><Select value={patient.mobility || NO_MOBILITY} onValueChange={(v) => setPatient({ ...patient, mobility: v === NO_MOBILITY ? '' : v })}>{MOBILITY.map((m) => <option key={m} value={m}>{m === NO_MOBILITY ? '—' : tc(m)}</option>)}</Select></Field>
          <Field label="Conditions (comma separated)" className="sm:col-span-2"><Input aria-label="Conditions" value={patient.conditions} onChange={(e) => setPatient({ ...patient, conditions: e.target.value })} placeholder="Diabetes, Hypertension" /></Field>
          <Field label="Allergies (comma separated)" className="sm:col-span-2"><Input aria-label="Allergies" value={patient.allergies} onChange={(e) => setPatient({ ...patient, allergies: e.target.value })} placeholder="Penicillin" /></Field>
          <Field label="Doctor"><Input aria-label="Doctor name" value={patient.doctor_name} onChange={(e) => setPatient({ ...patient, doctor_name: e.target.value })} /></Field>
          <Field label="Doctor phone"><Input aria-label="Doctor phone" value={patient.doctor_phone} onChange={(e) => setPatient({ ...patient, doctor_phone: e.target.value })} /></Field>
          <Field label="Emergency contact"><Input aria-label="Emergency contact name" value={patient.emergency_contact_name} onChange={(e) => setPatient({ ...patient, emergency_contact_name: e.target.value })} /></Field>
          <Field label="Emergency phone"><Input aria-label="Emergency contact phone" value={patient.emergency_contact_phone} onChange={(e) => setPatient({ ...patient, emergency_contact_phone: e.target.value })} /></Field>
        </div>
      </Group>

      <Group title="Night checks">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-64">
            <Select value={night} onValueChange={setNight}>
              <option value="AUTO">Automatic (24-hour or overnight duty)</option>
              <option value="ON">On for this household</option>
              <option value="OFF">Off for this household</option>
            </Select>
          </div>
          <p className="text-xs text-muted-foreground">A photo check at 22:00, 00:00, 02:00, 04:00 and 06:00. Missed checks tell the family.</p>
        </div>
      </Group>

      <Group title="Notes">
        <div className="grid gap-2 sm:grid-cols-3">
          <Field label="Diet"><Input aria-label="Diet notes" value={notes.diet_notes} onChange={(e) => setNotes({ ...notes, diet_notes: e.target.value })} placeholder="Low salt" /></Field>
          <Field label="Do"><Input aria-label="Do" value={notes.dos} onChange={(e) => setNotes({ ...notes, dos: e.target.value })} /></Field>
          <Field label="Don't"><Input aria-label="Don't" value={notes.donts} onChange={(e) => setNotes({ ...notes, donts: e.target.value })} /></Field>
        </div>
      </Group>

      <div className="flex justify-end gap-2 border-t border-white/10 pt-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button>
        <Button type="button" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save new version'}</Button>
      </div>
    </div>
  );
}
