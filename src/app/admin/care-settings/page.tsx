"use client";

import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api/client';
import { cn } from '@/lib/utils/cn';
import { HeartPulse, ShieldAlert, Save, History } from 'lucide-react';
import toast from 'react-hot-toast';

type Window = { before: number; after: number };
type ProofRule = { photos: string[]; video_instead?: boolean; alert_client: boolean };
interface Setting { key: string; label: string; value: unknown; default: unknown }
interface HistoryRow { key: string; old_value: unknown; new_value: unknown; changed_by: { id: string; name: string | null } | null; changed_at: string }
interface CareSettingsResponse { settings: Setting[]; task_types: string[]; proof_tags: string[]; history: HistoryRow[] }

const FLAGS: { key: string; title: string; on: string; warn: string }[] = [
  {
    key: 'proof_required',
    title: 'Proof photos required',
    on: 'A caretaker cannot mark a task done until its proof photos are uploaded.',
    warn: 'The staff app in use today sends no photos. Switch this on only after the new staff app is with every caretaker, or nobody will be able to tick a task.',
  },
  {
    key: 'allergy_required',
    title: 'Allergy declaration and daily acknowledgement required',
    on: 'Clients must declare allergies (or "no known allergies"), and staff must read the allergy warning each day before marking a meal done.',
    warn: 'The client and staff apps in use today do not have these screens yet. Switch this on only after the new apps are live.',
  },
  {
    key: 'route_by_duty',
    title: 'Give each task to the caregiver on duty',
    on: 'In a home with a day and a night caregiver, each task goes to whoever is on duty at its time. Off: every caregiver gets every task (as before), so the same dose shows on two phones.',
    warn: 'Switching this on splits tasks by each placement\'s shift start and hours. Make sure the shift start time is set on every caretaker placement, or those caregivers get everything.',
  },
];

const NUMBERS: { key: string; unit: string; type?: 'time' }[] = [
  { key: 'missed_after_min', unit: 'min' },
  { key: 'reminder_every_min', unit: 'min' },
  { key: 'gps_radius_m', unit: 'm' },
  { key: 'clock_skew_max_min', unit: 'min' },
  { key: 'score_escalate_below', unit: '%' },
  { key: 'score_escalate_days', unit: 'days' },
  { key: 'client_gallery_days', unit: 'days' },
  { key: 'client_summary_time', unit: 'IST', type: 'time' },
  // The task list's Day and Night sections (CARE_ROUTINES_PLAN D1).
  { key: 'day_starts', unit: 'IST', type: 'time' },
  { key: 'night_starts', unit: 'IST', type: 'time' },
];

const TYPE_LABEL: Record<string, string> = {
  MEDICATION: 'Medicine',
  MEAL: 'Meal',
  BATH: 'Bath / hygiene',
  ACTIVITY: 'Mobility / exercise',
  VITAL: 'Vitals',
  PATIENT_CHECKIN: 'Patient check-in',
  NIGHT_CHECK: 'Night check',
};

const show = (v: unknown) => (typeof v === 'boolean' ? (v ? 'On' : 'Off') : String(v));

/** "Meal after 45 → 50" for windows and proof rules; "200 → 250" for the rest. */
function describeChange(key: string, oldV: unknown, newV: unknown): string {
  if (key === 'windows' && oldV && newV && typeof oldV === 'object' && typeof newV === 'object') {
    const o = oldV as Record<string, Window>;
    const n = newV as Record<string, Window>;
    const parts: string[] = [];
    for (const t of Object.keys(n)) {
      for (const side of ['before', 'after'] as const) {
        if (o[t]?.[side] !== n[t]?.[side]) parts.push(`${TYPE_LABEL[t] ?? t} ${side} ${o[t]?.[side] ?? '—'} → ${n[t]?.[side]}`);
      }
    }
    return parts.join(', ') || 'no change';
  }
  if (key === 'proof_rules' && oldV && newV && typeof oldV === 'object' && typeof newV === 'object') {
    const o = oldV as Record<string, ProofRule>;
    const n = newV as Record<string, ProofRule>;
    const parts = Object.keys(n)
      .filter((t) => JSON.stringify(o[t]) !== JSON.stringify(n[t]))
      .map((t) => `${TYPE_LABEL[t] ?? t}: ${o[t]?.photos?.join(' + ') ?? '—'} → ${n[t].photos.join(' + ')}`);
    return parts.join(', ') || 'no change';
  }
  return `${show(oldV)} → ${show(newV)}`;
}

export default function AdminCareSettingsPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery<CareSettingsResponse>({
    queryKey: ['admin', 'care-settings'],
    queryFn: () => api.getCareSettings(),
  });

  const byKey = useMemo(() => new Map((data?.settings ?? []).map((s) => [s.key, s])), [data]);
  const [nums, setNums] = useState<Record<string, string>>({});
  const [wins, setWins] = useState<Record<string, Window>>({});
  const [confirmFlag, setConfirmFlag] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    setNums(Object.fromEntries(NUMBERS.map((n) => [n.key, String(byKey.get(n.key)?.value ?? '')])));
    setWins((byKey.get('windows')?.value as Record<string, Window>) ?? {});
  }, [data, byKey]);

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => api.updateCareSettings(body),
    onSuccess: (res: CareSettingsResponse) => {
      qc.setQueryData(['admin', 'care-settings'], res);
      toast.success('Saved');
      setConfirmFlag(null);
    },
    onError: (e: Error) => toast.error(e.message || 'Could not save'),
  });

  const numbersChanged = NUMBERS.filter((n) => nums[n.key] !== undefined && nums[n.key] !== String(byKey.get(n.key)?.value ?? ''));
  const windowsChanged = JSON.stringify(wins) !== JSON.stringify(byKey.get('windows')?.value ?? {});

  const saveNumbers = () => {
    const body: Record<string, unknown> = {};
    for (const n of numbersChanged) body[n.key] = n.type === 'time' ? nums[n.key] : Number(nums[n.key]);
    if (windowsChanged) body.windows = wins;
    save.mutate(body);
  };

  const flip = (key: string) => {
    const cur = byKey.get(key)?.value === true;
    if (!cur) setConfirmFlag(key);
    else save.mutate({ [key]: false });
  };

  const rules = (byKey.get('proof_rules')?.value as Record<string, ProofRule>) ?? {};
  const taskTypes = data?.task_types ?? Object.keys(TYPE_LABEL);

  return (
    <div className="page-padding space-y-6 min-h-screen text-[#E8EDF8]">
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
          <HeartPulse className="h-7 w-7 text-rose-400" /> Care Settings
        </h1>
        <p className="text-[#8D9AB5] mt-1 text-sm">
          Proof photos, medicine reminders, time windows and scores for daily care. Every change is recorded below.
        </p>
      </div>

      {isLoading && <p className="text-[#8D9AB5]">Loading…</p>}

      {data && (
        <>
          <Card className="bg-[#111A2E] border-border/60">
            <CardHeader><CardTitle className="text-lg">Rollout switches</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {FLAGS.map((f) => {
                const on = byKey.get(f.key)?.value === true;
                return (
                  <div key={f.key} className="rounded-lg border border-border/60 p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="font-semibold">{f.title}</p>
                        <p className="text-sm text-[#8D9AB5] mt-1">{f.on}</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={on}
                        aria-label={f.title}
                        disabled={save.isPending}
                        onClick={() => flip(f.key)}
                        className={cn(
                          'relative inline-flex h-7 w-14 shrink-0 items-center rounded-full transition-colors',
                          on ? 'bg-emerald-500' : 'bg-slate-600',
                        )}
                      >
                        <span className={cn('inline-block h-5 w-5 rounded-full bg-white transition-transform', on ? 'translate-x-8' : 'translate-x-1')} />
                      </button>
                    </div>
                    <p className={cn('text-xs mt-2 font-medium', on ? 'text-emerald-400' : 'text-[#8D9AB5]')}>{on ? 'ON' : 'OFF'}</p>
                    {confirmFlag === f.key && (
                      <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
                        <p className="text-sm text-amber-200 flex gap-2">
                          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" /> {f.warn}
                        </p>
                        <div className="flex gap-2 mt-3">
                          <Button size="sm" onClick={() => save.mutate({ [f.key]: true })} disabled={save.isPending}>
                            Yes, switch on
                          </Button>
                          <Button size="sm" variant="outline" className="bg-transparent" onClick={() => setConfirmFlag(null)}>
                            Cancel
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card className="bg-[#111A2E] border-border/60">
            <CardHeader><CardTitle className="text-lg">Numbers</CardTitle></CardHeader>
            <CardContent>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {NUMBERS.map((n) => (
                  <div key={n.key}>
                    <Input
                      label={`${byKey.get(n.key)?.label ?? n.key}`}
                      aria-label={`${byKey.get(n.key)?.label ?? n.key}`}
                      type={n.type === 'time' ? 'time' : 'number'}
                      value={nums[n.key] ?? ''}
                      onChange={(e) => setNums((p) => ({ ...p, [n.key]: e.target.value }))}
                    />
                    <p className="text-[11px] text-[#8D9AB5] mt-1">
                      {n.unit} · default {String(byKey.get(n.key)?.default ?? '')}
                    </p>
                  </div>
                ))}
              </div>

              <h3 className="font-semibold mt-6 mb-2">Time window per task type (minutes before / after the scheduled time)</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-[#8D9AB5] text-left">
                    <tr><th className="py-2 pr-4">Task</th><th className="py-2 pr-4">Before</th><th className="py-2 pr-4">After</th></tr>
                  </thead>
                  <tbody>
                    {taskTypes.map((t) => (
                      <tr key={t} className="border-t border-border/40">
                        <td className="py-2 pr-4">{TYPE_LABEL[t] ?? t}</td>
                        {(['before', 'after'] as const).map((side) => (
                          <td key={side} className="py-2 pr-4 w-32">
                            <Input
                              type="number"
                              aria-label={`${TYPE_LABEL[t] ?? t} ${side}`}
                              value={wins[t]?.[side] ?? ''}
                              onChange={(e) => setWins((p) => ({ ...p, [t]: { ...(p[t] ?? { before: 0, after: 0 }), [side]: Number(e.target.value) } }))}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end mt-4">
                <Button onClick={saveNumbers} disabled={save.isPending || (!numbersChanged.length && !windowsChanged)}>
                  <Save className="mr-2 h-4 w-4" /> Save changes
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-[#111A2E] border-border/60">
            <CardHeader><CardTitle className="text-lg">Proof each task needs</CardTitle></CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-[#8D9AB5] text-left">
                  <tr><th className="py-2 pr-4">Task</th><th className="py-2 pr-4">Photos</th><th className="py-2 pr-4">If missed, tell</th></tr>
                </thead>
                <tbody>
                  {taskTypes.map((t) => {
                    const r = rules[t];
                    return (
                      <tr key={t} className="border-t border-border/40">
                        <td className="py-2 pr-4">{TYPE_LABEL[t] ?? t}</td>
                        <td className="py-2 pr-4">
                          {r ? r.photos.join(' + ') : '—'}
                          {r?.video_instead ? ' (or one video)' : ''}
                        </td>
                        <td className="py-2 pr-4">{r?.alert_client ? 'RM + client' : 'RM'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="text-xs text-[#8D9AB5] mt-3">An RM can ask for extra photos for one client from that client&apos;s Daily Care page.</p>
            </CardContent>
          </Card>

          <Card className="bg-[#111A2E] border-border/60">
            <CardHeader><CardTitle className="text-lg flex items-center gap-2"><History className="h-4 w-4" /> Change history</CardTitle></CardHeader>
            <CardContent className="overflow-x-auto">
              {data.history.length === 0 ? (
                <p className="text-sm text-[#8D9AB5]">No changes yet.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="text-[#8D9AB5] text-left">
                    <tr><th className="py-2 pr-4">When</th><th className="py-2 pr-4">Who</th><th className="py-2 pr-4">Setting</th><th className="py-2 pr-4">Change</th></tr>
                  </thead>
                  <tbody>
                    {data.history.map((h, i) => (
                      <tr key={i} className="border-t border-border/40">
                        <td className="py-2 pr-4 whitespace-nowrap">{new Date(h.changed_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</td>
                        <td className="py-2 pr-4">{h.changed_by?.name ?? '—'}</td>
                        <td className="py-2 pr-4">{byKey.get(h.key)?.label ?? h.key}</td>
                        <td className="py-2 pr-4">{describeChange(h.key, h.old_value, h.new_value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
