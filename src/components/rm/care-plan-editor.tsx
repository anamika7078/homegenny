'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { FileText, Plus, Trash2, Upload } from 'lucide-react';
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
 */

const ROUTES = ['ORAL', 'INJECTION', 'DROPS', 'INHALER', 'TOPICAL', 'OTHER'];
const FOOD = ['ANY', 'BEFORE', 'AFTER', 'WITH'];
const ACTIVITY_TYPES = ['WALK', 'EXERCISE', 'PHYSIO', 'BATH', 'POSITION_CHANGE', 'OTHER'];
/** Radix Select refuses an empty value, so "not said" has its own. */
const NO_MOBILITY = 'NOT_SAID';
const MOBILITY = [NO_MOBILITY, 'INDEPENDENT', 'ASSISTED', 'WHEELCHAIR', 'BEDRIDDEN'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const tc = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

type Med = {
  id?: string; name: string; dose: string; unit: string; route: string; times: string; food_relation: string;
  frequency: 'DAILY' | 'ALTERNATE' | 'WEEKLY'; days_of_week: number[]; start_date: string; end_date: string;
  instructions: string; prescription_file_id: string;
};
type Vital = { id?: string; type: string; times: string; min: string; max: string; systolic_min: string; systolic_max: string; diastolic_min: string; diastolic_max: string };
type Activity = { id?: string; type: string; title: string; times: string; duration_min: string; notes: string };
type VitalType = { type: string; label: string; unit: string; default_min?: number; default_max?: number };

const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));
const newMed = (): Med => ({ name: '', dose: '', unit: '', route: 'ORAL', times: '', food_relation: 'ANY', frequency: 'DAILY', days_of_week: [], start_date: '', end_date: '', instructions: '', prescription_file_id: '' });
const newVital = (type = 'BP'): Vital => ({ type, times: '', min: '', max: '', systolic_min: '', systolic_max: '', diastolic_min: '', diastolic_max: '' });
const newActivity = (): Activity => ({ type: 'WALK', title: '', times: '', duration_min: '', notes: '' });
const timesOut = (t: string) => t.split(',').map((x) => x.trim()).filter(Boolean);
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

export function CarePlanEditor({ placementId, plan, vitalTypes, onSaved, onCancel }: {
  placementId: string;
  plan: any | null;
  vitalTypes: VitalType[];
  onSaved: (data: any) => void;
  onCancel: () => void;
}) {
  const [meds, setMeds] = useState<Med[]>(() => (plan?.medications ?? []).map((m: any) => ({
    id: m.id, name: str(m.name), dose: str(m.dose), unit: str(m.unit), route: m.route ?? 'ORAL', times: (m.times ?? []).join(', '),
    food_relation: m.food_relation ?? 'ANY', frequency: m.frequency ?? 'DAILY', days_of_week: m.days_of_week ?? [],
    start_date: str(m.start_date), end_date: str(m.end_date), instructions: str(m.instructions), prescription_file_id: str(m.prescription_file_id),
  })));
  const [vitals, setVitals] = useState<Vital[]>(() => (plan?.vitals ?? []).map((v: any) => ({
    id: v.id, type: v.type, times: (v.times ?? []).join(', '), min: str(v.min), max: str(v.max),
    systolic_min: str(v.systolic_min), systolic_max: str(v.systolic_max), diastolic_min: str(v.diastolic_min), diastolic_max: str(v.diastolic_max),
  })));
  const [acts, setActs] = useState<Activity[]>(() => (plan?.activities ?? []).map((a: any) => ({
    id: a.id, type: a.type, title: str(a.title), times: (a.times ?? []).join(', '), duration_min: str(a.duration_min), notes: str(a.notes),
  })));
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

  const save = async () => {
    const body = {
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
      })),
      vitals: vitals.map((v) => ({
        ...(v.id ? { id: v.id } : {}),
        type: v.type, times: timesOut(v.times),
        ...(v.type === 'BP'
          ? { systolic_min: numOut(v.systolic_min), systolic_max: numOut(v.systolic_max), diastolic_min: numOut(v.diastolic_min), diastolic_max: numOut(v.diastolic_max) }
          : { min: numOut(v.min), max: numOut(v.max) }),
      })),
      activities: acts.map((a) => ({
        ...(a.id ? { id: a.id } : {}),
        type: a.type, title: a.title || undefined, times: timesOut(a.times), duration_min: numOut(a.duration_min), notes: a.notes || undefined,
      })),
      ...notes,
      night_checks: night === 'ON' ? true : night === 'OFF' ? false : 'AUTO',
    };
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
        Times are 24-hour, comma separated (e.g. 08:00, 20:00).
      </p>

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
