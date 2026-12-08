'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { api } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/utils/cn';

/**
 * The household food profile, written by the RM side (CARE_PROOF_PLAN.md D1).
 * It is one profile per client: the caretaker's meal tasks and food chart and
 * the cook's menu warnings all read it. Every save is a new version; the staff
 * must acknowledge the allergies again, and the family is told.
 */

const DIETS = ['VEG', 'EGG', 'NON_VEG', 'JAIN', 'VEGAN'];
const TEXTURES = ['REGULAR', 'SOFT', 'MASHED', 'PUREED', 'LIQUID'];
const NO_TEXTURE = 'NOT_SAID';
const LOW_NORMAL = ['NORMAL', 'LOW'];
const CONDITIONS = ['DIABETIC', 'LOW_SODIUM', 'LOW_FAT', 'NO_ONION_GARLIC'];
const MEALS = ['BREAKFAST', 'LUNCH', 'SNACKS', 'DINNER'];
const tc = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
const joined = (v: unknown) => (Array.isArray(v) ? v.join(', ') : '');
const listOut = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);

function Field({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1 block text-[11px] font-medium text-slate-400">{label}</span>
      {children}
    </label>
  );
}

export function FoodProfileEditor({ clientId, profile, onSaved, onCancel }: {
  clientId: string;
  profile: any | null;
  onSaved: (data: any) => void;
  onCancel: () => void;
}) {
  const p = profile ?? {};
  const [f, setF] = useState({
    diet_type: p.diet_type ?? 'VEG',
    texture: p.texture ?? NO_TEXTURE,
    salt: p.salt ?? 'NORMAL',
    oil: p.oil ?? 'NORMAL',
    spice_level: p.spice_level ? String(p.spice_level) : '',
    allergies: joined(p.allergies),
    no_known_allergies: !!p.no_known_allergies,
    intolerances: joined(p.intolerances),
    food_med_interactions: joined(p.food_med_interactions),
    restricted: joined(p.restricted),
    health_conditions: (p.health_conditions ?? []) as string[],
    medical_diet_notes: p.medical_diet_notes ?? '',
    dislikes: p.dislikes ?? '',
    notes: p.notes ?? '',
  });
  const [times, setTimes] = useState<Record<string, string>>({ ...(p.meal_times ?? {}) });
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));

  const save = async () => {
    const body = {
      // Fields this form does not show are sent back as they were.
      cuisines: p.cuisines ?? [],
      family_size: p.family_size ?? null,
      diet_type: f.diet_type,
      texture: f.texture === NO_TEXTURE ? null : f.texture,
      salt: f.salt,
      oil: f.oil,
      spice_level: f.spice_level || null,
      allergies: f.no_known_allergies ? [] : listOut(f.allergies),
      no_known_allergies: f.no_known_allergies,
      intolerances: listOut(f.intolerances),
      food_med_interactions: listOut(f.food_med_interactions),
      restricted: listOut(f.restricted),
      health_conditions: f.health_conditions,
      medical_diet_notes: f.medical_diet_notes,
      dislikes: f.dislikes,
      notes: f.notes,
      meal_times: Object.fromEntries(Object.entries(times).filter(([, t]) => t)),
    };
    setSaving(true);
    try {
      const r = await api.saveClientFoodProfile(clientId, body);
      toast.success(r?.profile?.version && r.profile.version !== p.version ? `Saved as v${r.profile.version} — staff and family told` : 'Nothing changed');
      onSaved(r);
    } catch (e) {
      toast.error((e as Error).message || 'Could not save the food profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 text-sm">
      <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
        One profile per household. Saving makes a new version: the caretaker and the cook must read the allergies again, and the family is told it was changed by HomeGenny.
        Lists are comma separated.
      </p>

      <div className="space-y-2 rounded-lg border border-rose-500/30 p-3">
        <p className="text-xs font-semibold text-rose-300">Red: never serve</p>
        <div className="grid gap-2 sm:grid-cols-3">
          <Field label="Allergies">
            <Input aria-label="Allergies" value={f.no_known_allergies ? '' : f.allergies} disabled={f.no_known_allergies} onChange={(e) => set({ allergies: e.target.value })} placeholder="Peanuts, Shellfish" />
          </Field>
          <Field label="Intolerances"><Input aria-label="Intolerances" value={f.intolerances} onChange={(e) => set({ intolerances: e.target.value })} placeholder="Lactose" /></Field>
          <Field label="Food–medicine interactions"><Input aria-label="Food-medicine interactions" value={f.food_med_interactions} onChange={(e) => set({ food_med_interactions: e.target.value })} placeholder="No grapefruit (BP medicine)" /></Field>
        </div>
        <label className="inline-flex items-center gap-2 text-xs">
          <input type="checkbox" aria-label="No known allergies" checked={f.no_known_allergies} onChange={(e) => set({ no_known_allergies: e.target.checked })} />
          No known allergies (the family has confirmed)
        </label>
      </div>

      <div className="space-y-2 rounded-lg border border-amber-500/30 p-3">
        <p className="text-xs font-semibold text-amber-300">Amber: limit or avoid</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Field label="Restricted items"><Input aria-label="Restricted items" value={f.restricted} onChange={(e) => set({ restricted: e.target.value })} placeholder="Sugar, Fried food" /></Field>
          <div>
            <span className="mb-1 block text-[11px] font-medium text-slate-400">Health conditions</span>
            <div className="flex flex-wrap gap-1">
              {CONDITIONS.map((c) => {
                const on = f.health_conditions.includes(c);
                return (
                  <button key={c} type="button" aria-pressed={on}
                    onClick={() => set({ health_conditions: on ? f.health_conditions.filter((x) => x !== c) : [...f.health_conditions, c] })}
                    className={cn('rounded-md border px-2 py-1 text-xs', on ? 'border-amber-400 bg-amber-500/20 text-white' : 'border-white/10 text-muted-foreground')}>
                    {tc(c)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-5">
        <Field label="Diet"><Select value={f.diet_type} onValueChange={(v) => set({ diet_type: v })}>{DIETS.map((d) => <option key={d} value={d}>{tc(d)}</option>)}</Select></Field>
        <Field label="Texture"><Select value={f.texture} onValueChange={(v) => set({ texture: v })}>{[NO_TEXTURE, ...TEXTURES].map((t) => <option key={t} value={t}>{t === NO_TEXTURE ? '—' : tc(t)}</option>)}</Select></Field>
        <Field label="Salt"><Select value={f.salt} onValueChange={(v) => set({ salt: v })}>{LOW_NORMAL.map((t) => <option key={t} value={t}>{tc(t)}</option>)}</Select></Field>
        <Field label="Oil"><Select value={f.oil} onValueChange={(v) => set({ oil: v })}>{LOW_NORMAL.map((t) => <option key={t} value={t}>{tc(t)}</option>)}</Select></Field>
        <Field label="Spice 1–5"><Input aria-label="Spice level" value={f.spice_level} onChange={(e) => set({ spice_level: e.target.value })} placeholder="2" /></Field>
      </div>

      <div>
        <span className="mb-1 block text-[11px] font-medium text-slate-400">Meal times (the caretaker gets a meal task at each, with before/after photos)</span>
        <div className="grid gap-2 sm:grid-cols-4">
          {MEALS.map((m) => (
            <Field key={m} label={tc(m)}><Input aria-label={`${tc(m)} time`} type="time" value={times[m] ?? ''} onChange={(e) => setTimes({ ...times, [m]: e.target.value })} /></Field>
          ))}
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <Field label="Medical diet notes"><Input aria-label="Medical diet notes" value={f.medical_diet_notes} onChange={(e) => set({ medical_diet_notes: e.target.value })} placeholder="Diabetic diet, 1500 kcal" /></Field>
        <Field label="Dislikes"><Input aria-label="Dislikes" value={f.dislikes} onChange={(e) => set({ dislikes: e.target.value })} /></Field>
        <Field label="Notes"><Input aria-label="Food notes" value={f.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
      </div>

      <div className="flex justify-end gap-2 border-t border-white/10 pt-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button>
        <Button type="button" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save new version'}</Button>
      </div>
    </div>
  );
}
