'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { AlertTriangle, ArrowLeft, Download, ImageIcon, Mic, Moon, NotebookPen, Pencil, Sun } from 'lucide-react';
import { api } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils/cn';
import { ProofGallery } from '@/components/rm/proof-gallery';
import { CarePlanEditor } from '@/components/rm/care-plan-editor';
import { FoodProfileEditor } from '@/components/rm/food-profile-editor';
import { ProofOverrides } from '@/components/rm/proof-overrides';
import { AuditTrail, ScoreCard } from '@/components/rm/care-score';
import { RemarksThread } from '@/components/rm/care-remarks';

const TASK_STATUS: Record<string, string> = {
  DONE: 'text-emerald-300',
  PENDING: 'text-muted-foreground',
  MISSED: 'text-rose-300',
  SKIPPED: 'text-amber-300',
};
const INS_STATUS: Record<string, string> = {
  SENT: 'text-sky-300',
  ACKNOWLEDGED: 'text-violet-300',
  DONE: 'text-emerald-300',
  REFUSED: 'text-rose-300',
  CANCELLED: 'text-muted-foreground',
};
const tc = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const WEEKDAYS = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const ROLE_LABEL: Record<string, string> = { CLIENT: 'family', RM: 'RM', BM: 'BM', ADMIN: 'Admin' };
const FLAG_LABEL: Record<string, string> = { LATE: 'Late', PARTIAL_PROOF: 'Proof incomplete', GPS_MISMATCH: 'GPS mismatch', OUTSIDE_WINDOW: 'Photo outside window' };
/** "every other day from 10 Dec", "Mon, Thu", "" for daily — plus the end date if any. */
function medCalendar(m: any) {
  const parts: string[] = [];
  if (m.frequency === 'ALTERNATE') parts.push(`every other day from ${m.start_date}`);
  else if (m.frequency === 'WEEKLY') parts.push((m.days_of_week ?? []).map((d: number) => WEEKDAYS[d]).join(', '));
  else if (m.start_date) parts.push(`from ${m.start_date}`);
  if (m.end_date) parts.push(`until ${m.end_date}`);
  return parts.join(' ');
}
const UNCOVERED: Record<string, string> = { NO_CAREGIVER: 'No caregiver on duty', NEEDS_SC: 'Needs a Skilled Caretaker (the one on duty is Unskilled)' };
const ITEM_KIND: Record<string, 'MEDICATION' | 'VITAL' | 'ACTIVITY'> = { medications: 'MEDICATION', vitals: 'VITAL', activities: 'ACTIVITY' };

/** One time of a plan item, in its section. */
function SlotChip({ time, section, byHand }: { time: string; section: string; byHand?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px]', section === 'NIGHT' ? 'bg-indigo-400/15 text-indigo-200' : 'bg-amber-400/15 text-amber-200')}>
      {section === 'NIGHT' ? <Moon className="h-3 w-3" /> : <Sun className="h-3 w-3" />}{time}{byHand ? ' ✎' : ''}
    </span>
  );
}
const fmtWhen = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });

function Section({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="glass-card rounded-xl p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

/** Files are private — fetched with the RM's token, shown from a local object URL. */
function FileThumb({ id, kind }: { id: string; kind: 'PHOTO' | 'VOICE' }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null;
    api.getCareFile(id).then((b) => { u = URL.createObjectURL(b); setUrl(u); }).catch(() => setUrl(null));
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [id]);
  if (!url) {
    return (
      <span className="inline-flex h-12 w-12 items-center justify-center rounded border border-white/10">
        {kind === 'VOICE' ? <Mic className="h-4 w-4" /> : <ImageIcon className="h-4 w-4" />}
      </span>
    );
  }
  if (kind === 'VOICE') return <audio controls src={url} className="h-8 max-w-[220px]" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="" className="h-12 w-12 rounded border border-white/10 object-cover" /></a>;
}

export default function PlacementCarePage() {
  const { pid } = useParams<{ pid: string }>();
  const [date, setDate] = useState(istToday());
  const [month, setMonth] = useState(istToday().slice(0, 7));
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<'DAY' | 'NIGHT'>(() => {
    const h = new Date(Date.now() + 330 * 60_000).getUTCHours();
    return h >= 8 && h < 20 ? 'DAY' : 'NIGHT';
  });
  const qc = useQueryClient();

  // A placement is either a caretaker's (care plan) or a cook's (menu). The food
  // profile answers for both and says which.
  const plan = useQuery({ queryKey: ['care-plan', pid], queryFn: () => api.getCarePlan(pid), retry: false });
  const profile = useQuery({ queryKey: ['care-food', pid], queryFn: () => api.getPlacementFoodProfile(pid), retry: false });
  const isCare = plan.isSuccess;
  const isCook = profile.isSuccess && profile.data?.series === 'COOK';
  const [editingFood, setEditingFood] = useState(false);

  // The whole home's day: every caregiver's tasks, Day/Night, uncovered tasks, handovers (CARE_ROUTINES_PLAN R2/R6).
  const day = useQuery({ queryKey: ['care-day', pid, date], queryFn: () => api.getCareHomeDay(pid, date), enabled: isCare });
  const history = useQuery({ queryKey: ['care-history', pid], queryFn: () => api.getCareHistory(pid), enabled: isCare });
  const menu = useQuery({ queryKey: ['care-menu', pid], queryFn: () => api.getPlacementMenu(pid), enabled: isCook });
  const meals = useQuery({
    queryKey: ['care-meals', pid],
    queryFn: () => api.getPlacementMeals(pid, { from: new Date(Date.now() + 330 * 60_000 - 6 * 86_400_000).toISOString().slice(0, 10) }),
    enabled: isCook,
  });
  const instructions = useQuery({ queryKey: ['care-ins', pid], queryFn: () => api.getPlacementInstructions(pid), enabled: isCare || isCook });

  const download = async () => {
    try {
      const blob = await api.downloadCareReport(pid, month);
      const u = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = u;
      a.download = `care-report-${month}.pdf`;
      a.click();
      URL.revokeObjectURL(u);
    } catch (e) {
      toast.error((e as Error).message || 'Could not download the report');
    }
  };

  if (plan.isLoading || profile.isLoading) return <p className="page-padding py-8 text-center text-sm text-muted-foreground">Loading…</p>;
  if (!isCare && !isCook) {
    return (
      <div className="page-padding max-w-4xl mx-auto space-y-3">
        <Link href="/rm/care" className="inline-flex items-center gap-1 text-xs text-muted-foreground"><ArrowLeft className="h-3.5 w-3.5" /> Daily Care</Link>
        <p className="text-sm text-muted-foreground">No daily care for this placement — only caretaker (UC/SC) and cook placements have it.</p>
      </div>
    );
  }

  const p = plan.data?.plan;
  const head = isCare
    ? { client: plan.data?.client?.name, staff: plan.data?.staff?.name }
    : { client: profile.data?.client?.name, staff: null };

  return (
    <div className="page-padding max-w-5xl mx-auto space-y-5">
      <Link href="/rm/care" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-3.5 w-3.5" /> Daily Care
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">{head.client}</h1>
          <p className="text-sm text-muted-foreground">{isCare ? `Caretaker · ${head.staff}` : 'Cook'}</p>
        </div>
        <div className="flex items-center gap-2">
          <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="h-9 w-40" />
          <Button variant="outline" className="gap-2" onClick={download}><Download className="h-4 w-4" />Monthly PDF</Button>
        </div>
      </div>

      {isCare && (
        <>
          <Section
            title={editing ? `Edit care plan${p ? ` · v${p.version}` : ''}` : p ? `Care plan · v${p.version}` : 'Care plan'}
            right={!editing && (
              <div className="flex items-center gap-3">
                {p && (
                  <span className={cn('text-xs', plan.data?.staff_acknowledged_at ? 'text-emerald-300' : 'text-amber-300')}>
                    {plan.data?.staff_acknowledged_at ? 'Read by the caretaker' : 'Not yet read by the caretaker'}
                  </span>
                )}
                <Button size="sm" variant="outline" className="gap-1" onClick={() => setEditing(true)}>
                  <Pencil className="h-3.5 w-3.5" />{p ? 'Edit plan' : 'Write plan'}
                </Button>
              </div>
            )}
          >
            {editing ? (
              <CarePlanEditor
                placementId={pid}
                plan={p ?? null}
                vitalTypes={plan.data?.vital_types ?? []}
                sectionBounds={p?.section_bounds ?? plan.data?.home?.section_bounds}
                caregivers={plan.data?.home?.caregivers ?? []}
                onCancel={() => setEditing(false)}
                onSaved={(data) => {
                  qc.setQueryData(['care-plan', pid], data);
                  qc.invalidateQueries({ queryKey: ['care-day', pid] });
                  setEditing(false);
                }}
              />
            ) : !p ? (
              <p className="text-sm text-muted-foreground">The family has not written a care plan yet.</p>
            ) : (
              <div className="grid gap-4 text-sm md:grid-cols-2">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-muted-foreground">Patient</p>
                  <p>{[p.patient?.name, p.patient?.age ? `${p.patient.age} yrs` : null, p.patient?.mobility ? tc(p.patient.mobility) : null].filter(Boolean).join(' · ') || '—'}</p>
                  {p.patient?.conditions?.length > 0 && <p className="text-muted-foreground">Conditions: {p.patient.conditions.join(', ')}</p>}
                  {p.patient?.allergies?.length > 0 && <p className="text-rose-300">Allergies: {p.patient.allergies.join(', ')}</p>}
                  {p.diet_notes && <p>Diet: {p.diet_notes}</p>}
                  {p.dos && <p>Do: {p.dos}</p>}
                  {p.donts && <p>Don&apos;t: {p.donts}</p>}
                </div>
                <div className="space-y-1">
                  {plan.data?.home?.caregivers?.length > 1 && (
                    <p className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-xs text-sky-200">
                      One plan for the whole home: {plan.data.home.caregivers.map((c: any) => `${c.staff_name}${c.duty ? ` (${c.duty})` : ''}${c.relief ? ' · relief' : ''}`).join(', ')}
                    </p>
                  )}
                  {(p.applied_routines ?? []).length > 0 && (
                    <p className="text-xs text-sky-300">Started from: {p.applied_routines.map((r: any) => `${r.name} v${r.version}`).join(', ')}</p>
                  )}
                  {p.night_checks !== undefined && (
                    <p className="text-xs text-muted-foreground">Night checks: {p.night_checks === true ? 'on' : p.night_checks === false ? 'off' : 'automatic'}</p>
                  )}
                  {(['medications', 'vitals', 'activities'] as const).map((k) => (
                    <div key={k} className="pt-1">
                      <p className="text-xs font-semibold text-muted-foreground">{k === 'medications' ? 'Medicines' : k === 'vitals' ? 'Checks' : 'Activities'}</p>
                      {(p[k] ?? []).length === 0 && <p className="text-muted-foreground">None</p>}
                      {(p[k] ?? []).map((it: any) => (
                        <div key={it.id} className="py-1">
                          <p>
                            {k === 'medications' ? `${it.name} ${it.dose}${it.unit ? ` ${it.unit}` : ''}${it.food_relation !== 'ANY' ? ` · ${it.food_relation.toLowerCase()} food` : ''}` : k === 'vitals' ? it.label : it.title}
                            {k === 'medications' && medCalendar(it) && <span className="text-sky-300"> · {medCalendar(it)}</span>}
                            {k === 'medications' && it.prescription_file_id && <span className="ml-1 text-xs text-emerald-300">· prescription</span>}
                            {it.instructions && <span className="ml-1 text-xs text-muted-foreground">· {it.instructions}</span>}
                            {it.notes && <span className="ml-1 text-xs text-muted-foreground">· {it.notes}</span>}
                          </p>
                          <div className="mt-0.5 flex flex-wrap gap-1">
                            {(it.slots ?? it.times.map((t: string) => ({ time: t, section: 'DAY' }))).map((sl: any) => <SlotChip key={sl.time} time={sl.time} section={sl.section} byHand={sl.set_by_hand} />)}
                          </div>
                          <RemarksThread placementId={pid} itemType={ITEM_KIND[k]} itemId={it.id} remarks={it.remarks ?? []} onChanged={() => plan.refetch()} />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
                {p.changes?.length > 0 && p.version > 1 && (
                  <div className="md:col-span-2 rounded-lg border border-white/10 bg-white/5 p-3 text-xs">
                    <p className="mb-1 font-semibold">Changed in v{p.version}</p>
                    {p.changes.map((c: any, i: number) => <p key={i}>• {c.text}</p>)}
                  </div>
                )}
              </div>
            )}
          </Section>

          {(plan.data?.versions ?? []).length > 0 && !editing && (
            <Section title="Plan versions">
              <div className="divide-y divide-white/5 text-sm">
                {plan.data.versions.map((v: any) => (
                  <details key={v.id} className="py-2">
                    <summary className="cursor-pointer list-none">
                      <span className="font-semibold">v{v.version}</span>
                      <span className="ml-2 text-xs text-muted-foreground">{fmtWhen(v.created_at)}</span>
                      <span className="ml-2 text-xs">
                        by {v.created_by_name ?? (v.created_by_role === 'CLIENT' ? 'the family' : 'system')}
                        {v.created_by_role ? ` (${ROLE_LABEL[v.created_by_role] ?? v.created_by_role})` : ''}
                      </span>
                      {v.status === 'ACTIVE' && <span className="ml-2 text-xs text-emerald-300">current</span>}
                    </summary>
                    <div className="mt-1 space-y-0.5 pl-4 text-xs text-muted-foreground">
                      {(v.changes ?? []).map((c: any, i: number) => <p key={i}>• {c.text}</p>)}
                    </div>
                  </details>
                ))}
              </div>
            </Section>
          )}

          <Section
            title={(day.data?.caregivers ?? []).length > 1 ? 'Checklist · whole home' : 'Checklist'}
            right={<Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-9 w-40" />}
          >
            {(day.data?.caregivers ?? []).length > 0 && (
              <div className="mb-3 flex flex-wrap gap-2 text-xs">
                {day.data.caregivers.map((c: any) => (
                  <span key={c.placement_id} className={cn('rounded-md border px-2 py-1', c.on_duty_today ? 'border-emerald-500/40 text-emerald-200' : 'border-white/10 text-muted-foreground')}>
                    {c.staff_name} · {c.duty ?? 'duty time not set'}{c.relief ? ' · relief' : ''}{c.relief && !c.on_duty_today ? ' (not in today)' : ''}
                  </span>
                ))}
              </div>
            )}
            {(day.data?.warnings ?? []).map((w: string, i: number) => (
              <p key={i} className="mb-2 flex gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-xs text-amber-200"><AlertTriangle className="h-4 w-4 shrink-0" />{w}</p>
            ))}
            {(day.data?.uncovered ?? []).length > 0 && (
              <div className="mb-3 rounded-md border border-rose-500/30 bg-rose-500/10 p-2 text-xs">
                <p className="mb-1 font-semibold text-rose-200">Not covered today — nobody on duty will get these</p>
                {day.data.uncovered.map((u: any, i: number) => (
                  <p key={i}><span className="font-mono">{u.time}</span> {u.title} <span className="text-rose-300">· {UNCOVERED[u.reason] ?? u.reason}</span></p>
                ))}
              </div>
            )}
            <div className="mb-3 flex gap-2">
              {(['DAY', 'NIGHT'] as const).map((sec) => {
                const c = day.data?.sections?.[sec];
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setTab(sec)}
                    aria-pressed={tab === sec}
                    className={cn('inline-flex items-center gap-1 rounded-md border px-3 py-1 text-xs', tab === sec ? (sec === 'DAY' ? 'border-amber-400 bg-amber-400/15 text-amber-100' : 'border-indigo-400 bg-indigo-400/15 text-indigo-100') : 'border-white/10 text-muted-foreground')}
                  >
                    {sec === 'DAY' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                    {sec === 'DAY' ? 'Day' : 'Night'} {c ? `· ${c.done}/${c.total} done${c.missed ? ` · ${c.missed} missed` : ''}` : ''}
                  </button>
                );
              })}
            </div>
            <div className="divide-y divide-white/5">
              {(day.data?.tasks ?? []).filter((t: any) => (t.section ?? 'DAY') === tab).map((t: any) => (
                <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <div className="min-w-0">
                    <span className="mr-2 font-mono text-xs text-muted-foreground">{t.time}</span>
                    {t.title}
                    {(day.data?.caregivers ?? []).length > 1 && t.staff_name && <span className="ml-2 rounded bg-white/10 px-1.5 py-0.5 text-[10px]">{t.staff_name}</span>}
                    {(t.remarks ?? []).length > 0 && <span className="ml-2 text-[10px] text-sky-300">{t.remarks.length} remark{t.remarks.length > 1 ? 's' : ''}</span>}
                    {t.value && (t.value.systolic || t.value.value !== undefined) && (
                      <span className={cn('ml-2 font-semibold', t.out_of_range ? 'text-rose-300' : 'text-emerald-300')}>
                        {t.value.systolic ? `${t.value.systolic}/${t.value.diastolic}` : t.value.value} {t.value.unit ?? ''}
                      </span>
                    )}
                    {t.consumption && (
                      <span className={cn('ml-2 text-xs font-semibold', t.consumption === 'NOT_CONSUMED' ? 'text-rose-300' : t.consumption === 'PARTIAL' ? 'text-amber-300' : 'text-emerald-300')}>
                        {t.consumption === 'NOT_CONSUMED' ? `Not eaten — ${tc(t.not_consumed_reason ?? '')}` : t.consumption === 'PARTIAL' ? 'Ate part' : 'Ate all'}
                      </span>
                    )}
                    {t.skip_reason && <span className="ml-2 text-xs text-amber-300">“{t.skip_reason}”</span>}
                    {t.notes && <span className="ml-2 text-xs text-muted-foreground">{t.notes}</span>}
                    {(t.flags ?? []).filter((f: string) => f !== 'MISSED').map((f: string) => (
                      <span key={f} className="ml-2 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">{FLAG_LABEL[f] ?? tc(f)}</span>
                    ))}
                    {(t.photo_file_ids ?? []).length > 0 && (
                      <div className="mt-1 flex gap-1">{t.photo_file_ids.slice(0, 4).map((f: string) => <FileThumb key={f} id={f} kind="PHOTO" />)}</div>
                    )}
                  </div>
                  <span className={cn('text-xs font-semibold', TASK_STATUS[t.status])}>{tc(t.status)}{t.value?.late ? ' (late)' : ''}</span>
                </div>
              ))}
              {day.data && day.data.tasks.filter((t: any) => (t.section ?? 'DAY') === tab).length === 0 && <p className="py-2 text-sm text-muted-foreground">Nothing scheduled in this section.</p>}
            </div>
            {(day.data?.handovers ?? []).length > 0 && (
              <div className="mt-3 rounded-lg border border-white/10 bg-white/5 p-3 text-sm">
                <p className="mb-1 flex items-center gap-1 text-xs font-semibold text-muted-foreground"><NotebookPen className="h-3.5 w-3.5" />Handover notes</p>
                {day.data.handovers.map((h: any) => (
                  <p key={h.id} className="text-xs"><span className="text-muted-foreground">{fmtWhen(h.created_at)} · {h.from?.name ?? 'Caregiver'} ({h.section === 'NIGHT' ? 'night' : 'day'}):</span> {h.text}</p>
                ))}
              </div>
            )}
            {(day.data?.per_caregiver ?? []).filter((c: any) => c.report).map((c: any) => (
              <div key={c.placement_id} className="mt-3 rounded-lg border border-white/10 bg-white/5 p-3 text-sm">
                <p className="mb-1 text-xs font-semibold text-muted-foreground">{c.staff_name ? `${c.staff_name}'s report` : 'Caretaker\'s report'}</p>
                {c.report.meals?.map((m: any, i: number) => <p key={i}>{tc(m.meal || 'meal')}: {m.description} {m.quantity ? `(${m.quantity})` : ''}</p>)}
                <p className="text-muted-foreground">
                  {[c.report.fluid_intake_ml ? `Water ${c.report.fluid_intake_ml} ml` : null, c.report.sleep ? `Sleep: ${c.report.sleep}` : null, c.report.mood ? `Mood: ${c.report.mood}` : null].filter(Boolean).join(' · ')}
                </p>
                {c.report.notes && <p className="mt-1">{c.report.notes}</p>}
                <div className="mt-2 flex gap-2">{(c.report.photo_file_ids ?? []).map((f: string) => <FileThumb key={f} id={f} kind="PHOTO" />)}</div>
              </div>
            ))}
          </Section>

          <ScoreCard placementId={pid} staffId={plan.data?.staff?.id} />

          <Section title={`Last 7 days · medicines ${history.data?.medication_adherence_pct ?? '—'}% on time`}>
            <div className="flex flex-wrap gap-2">
              {(history.data?.days ?? []).map((d: any) => (
                <div key={d.date} className="rounded-lg border border-white/10 px-3 py-2 text-center text-xs">
                  <p className="text-muted-foreground">{d.date.slice(5)}</p>
                  <p className={cn('font-bold', d.missed ? 'text-rose-300' : 'text-emerald-300')}>{d.adherence_pct ?? '—'}%</p>
                </div>
              ))}
            </div>
            {(history.data?.vitals ?? []).filter((v: any) => v.out_of_range).length > 0 && (
              <div className="mt-3 text-xs">
                <p className="mb-1 font-semibold text-rose-300">Readings out of range</p>
                {history.data.vitals.filter((v: any) => v.out_of_range).map((v: any, i: number) => (
                  <p key={i}>{v.date} {v.time} · {v.title.replace(/^Check /, '')}: {v.value?.systolic ? `${v.value.systolic}/${v.value.diastolic}` : v.value?.value} {v.value?.unit ?? ''}</p>
                ))}
              </div>
            )}
          </Section>
        </>
      )}

      {profile.isSuccess && (
        <Section
          title={`Food profile${profile.data?.profile ? ` · v${profile.data.profile.version}` : ''}`}
          right={!editingFood && (
            <div className="flex items-center gap-3">
              {!profile.data?.food_chart?.allergies_declared && (
                <span className="rounded-md bg-rose-500/20 px-2 py-0.5 text-xs font-semibold text-rose-300">Allergies not declared</span>
              )}
              <Button size="sm" variant="outline" className="gap-1" onClick={() => setEditingFood(true)}>
                <Pencil className="h-3.5 w-3.5" />{profile.data?.profile ? 'Edit' : 'Fill in'}
              </Button>
            </div>
          )}
        >
          {editingFood ? (
            <FoodProfileEditor
              clientId={profile.data?.client?.id}
              profile={profile.data?.profile ?? null}
              onCancel={() => setEditingFood(false)}
              onSaved={() => {
                profile.refetch();
                qc.invalidateQueries({ queryKey: ['care-day', pid] });
                setEditingFood(false);
              }}
            />
          ) : !profile.data?.profile ? (
            <p className="text-sm text-muted-foreground">The family has not filled the food profile yet.</p>
          ) : (
            <div className="space-y-3 text-sm">
              <div className="flex flex-wrap gap-1.5">
                {(profile.data.food_chart?.red ?? []).map((r: any, i: number) => (
                  <span key={`r${i}`} className="rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-xs text-rose-200">{r.label}: {r.item}</span>
                ))}
                {(profile.data.food_chart?.amber ?? []).map((r: any, i: number) => (
                  <span key={`a${i}`} className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-200">{r.label}: {r.item}</span>
                ))}
                {profile.data.profile.no_known_allergies && <span className="rounded-md border border-emerald-500/40 px-2 py-0.5 text-xs text-emerald-300">No known allergies</span>}
              </div>
              <div className="grid gap-1 sm:grid-cols-2">
                <p>Diet: {tc(profile.data.profile.diet_type ?? '—')}{profile.data.profile.texture ? ` · ${tc(profile.data.profile.texture)} texture` : ''}</p>
                <p>Spice: {profile.data.profile.spice_level ?? '—'}/5 · Salt: {profile.data.profile.salt ?? '—'} · Oil: {profile.data.profile.oil ?? '—'}</p>
                <p>Meal times: {Object.entries(profile.data.profile.meal_times ?? {}).map(([m, t]) => `${tc(m)} ${t}`).join(', ') || '—'}</p>
                {isCook && <p>Cuisines: {(profile.data.profile.cuisines ?? []).join(', ') || '—'} · People: {profile.data.profile.family_size ?? '—'}</p>}
                {profile.data.profile.medical_diet_notes && <p className="sm:col-span-2">Medical: {profile.data.profile.medical_diet_notes}</p>}
              </div>
              {isCare && (
                <p className={cn('text-xs', profile.data.allergy_ack_today ? 'text-emerald-300' : 'text-amber-300')}>
                  {profile.data.allergy_ack_today ? 'The caretaker acknowledged today’s food chart' : 'The caretaker has not acknowledged today’s food chart'}
                </p>
              )}
            </div>
          )}
        </Section>
      )}

      {isCook && (
        <>
          <Section title={`Menu · ${menu.data?.week_start ?? ''} to ${menu.data?.week_end ?? ''}`}>
            {(menu.data?.items ?? []).length === 0 && <p className="text-sm text-muted-foreground">No menu set for this week.</p>}
            <div className="divide-y divide-white/5">
              {(menu.data?.items ?? []).map((m: any) => (
                <div key={m.id} className="flex flex-wrap items-start justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <span className="mr-2 font-mono text-xs text-muted-foreground">
                      {m.date} {m.meal.toLowerCase()}{m.meal_time ? ` · ${m.meal_time}` : ''}
                    </span>
                    {m.dishes.map((d: any) => d.name).join(', ')}
                    <span className="ml-2 text-xs text-muted-foreground">
                      {m.source === 'TEMPLATE' ? 'weekly template' : m.suggested_by_cook ? `cook's suggestion · ${tc(m.status)}` : ''}
                    </span>
                    {m.special_instruction && <span className="ml-2 text-xs">“{m.special_instruction}”</span>}
                    {m.health_warnings?.length > 0 && <p className="text-xs text-amber-300">Warning: {m.health_warnings.join('; ')}</p>}
                  </div>
                  {(m.photo_file_ids ?? []).length > 0 && (
                    <div className="flex gap-1">{m.photo_file_ids.map((f: string) => <FileThumb key={f} id={f} kind="PHOTO" />)}</div>
                  )}
                </div>
              ))}
            </div>
          </Section>

          <Section title={`Meals · last 7 days · rating ${meals.data?.rating?.avg_7d ?? '—'}/5`}>
            {(meals.data?.items ?? []).length === 0 && <p className="text-sm text-muted-foreground">No meals logged.</p>}
            <div className="divide-y divide-white/5">
              {(meals.data?.items ?? []).map((m: any) => (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <span className="mr-2 font-mono text-xs text-muted-foreground">{m.date} {m.meal.toLowerCase()}</span>
                    {m.dishes.map((d: any) => d.name).join(', ')}
                    {m.feedback && (
                      <span className={cn('ml-2 text-xs', m.feedback.rating < 3 ? 'text-rose-300' : 'text-emerald-300')}>
                        {m.feedback.rating}/5 {(m.feedback.tags ?? []).map(tc).join(', ')} {m.feedback.comment ? `— ${m.feedback.comment}` : ''}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-1">
                    {m.dishes.filter((d: any) => d.photo_file_id).map((d: any) => <FileThumb key={d.photo_file_id} id={d.photo_file_id} kind="PHOTO" />)}
                  </div>
                </div>
              ))}
            </div>
          </Section>
        </>
      )}

      <ProofGallery placementId={pid} />
      {isCare && <ProofOverrides placementId={pid} />}
      {isCare && <AuditTrail placementId={pid} />}

      <Section title="Instructions from the family">
        {(instructions.data?.items ?? []).length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
        <div className="divide-y divide-white/5">
          {(instructions.data?.items ?? []).map((i: any) => (
            <div key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
              <div className="min-w-0">
                {i.text ?? <span className="text-muted-foreground">Voice note</span>}
                {i.kind === 'RECURRING' && <span className="ml-2 text-xs text-muted-foreground">standing order</span>}
                {i.staff_note && <p className="text-xs text-muted-foreground">Staff: {i.staff_note}</p>}
                {i.rm_decision && <p className="text-xs">RM: {i.rm_decision === 'UPHELD' ? 'outside the job' : 'part of the job'} — {i.rm_note}</p>}
              </div>
              <div className="flex items-center gap-2">
                {i.voice_file_id && <FileThumb id={i.voice_file_id} kind="VOICE" />}
                <span className={cn('text-xs font-semibold', INS_STATUS[i.status])}>{tc(i.status)}</span>
              </div>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}
