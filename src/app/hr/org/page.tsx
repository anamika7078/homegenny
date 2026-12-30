'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Plus, Pencil, Ban, CheckCircle2, XCircle, Clock } from 'lucide-react';
import toast from 'react-hot-toast';
import { Spinner } from '@/components/ui/loading';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { useAuthStore } from '@/lib/store/auth.store';
import { hrmsApi, OrgType, fmtDate, todayIso, errMsg } from '@/lib/api/hrms';
import { Pill, Section, SelectField, TextArea, TextField } from '@/components/hrms/form';

const TABS: { type: OrgType; key: string; label: string; structural: boolean }[] = [
  { type: 'entities', key: 'entities', label: 'Legal entity', structural: true },
  { type: 'business-units', key: 'business_units', label: 'Business units', structural: true },
  { type: 'departments', key: 'departments', label: 'Departments', structural: true },
  { type: 'designations', key: 'designations', label: 'Designations', structural: false },
  { type: 'grades', key: 'grades', label: 'Grades', structural: true },
];
const SERIES_LABEL: Record<string, string> = {
  MAID: 'Maid', UNSKILLED_CARE: 'Unskilled Caretaker', SKILLED_CARE: 'Skilled Caretaker', DRIVER: 'Driver', COOK: 'Cook',
};
const ACTION_LABEL: Record<string, string> = { CREATE: 'Create', UPDATE: 'Change', CLOSE: 'Close' };

type Draft = Record<string, string | boolean | undefined>;

export default function OrgSetupPage() {
  const qc = useQueryClient();
  const role = useAuthStore((s) => s.user?.role);
  const isAdmin = role === 'ADMIN';
  const [tab, setTab] = useState<string>('departments');
  const [edit, setEdit] = useState<{ type: OrgType; row?: any } | null>(null);
  const [draft, setDraft] = useState<Draft>({});
  const [closing, setClosing] = useState<{ type: OrgType; row: any } | null>(null);
  const [closeDate, setCloseDate] = useState(todayIso());
  const [reason, setReason] = useState('');
  const [decision, setDecision] = useState<{ id: string; approve: boolean } | null>(null);
  const [note, setNote] = useState('');

  const { data, isLoading } = useQuery({ queryKey: ['org'], queryFn: hrmsApi.orgStructure });
  const { data: requests = [] } = useQuery({ queryKey: ['org', 'requests'], queryFn: () => hrmsApi.orgRequests('ALL') });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['org'] }); };

  const save = useMutation({
    mutationFn: async () => {
      if (!edit) return null;
      const body: Record<string, unknown> = { ...draft, reason: reason || undefined };
      for (const k of Object.keys(body)) if (body[k] === '' && !['parent_id', 'department_id', 'grade_id', 'business_unit_id', 'staff_series', 'head_user_id'].includes(k)) delete body[k];
      return edit.row ? hrmsApi.orgUpdate(edit.type, edit.row.id, body) : hrmsApi.orgCreate(edit.type, body);
    },
    onSuccess: (r: any) => {
      toast.success(r?.pending_approval ? 'Sent to an Admin for approval' : 'Saved');
      setEdit(null); setReason(''); refresh();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const close = useMutation({
    mutationFn: async () => closing && hrmsApi.orgClose(closing.type, closing.row.id, { effective_to: closeDate, reason: reason || undefined }),
    onSuccess: (r: any) => { toast.success(r?.pending_approval ? 'Close request sent to an Admin' : 'Closed'); setClosing(null); setReason(''); refresh(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const decide = useMutation({
    mutationFn: async () => decision && (decision.approve ? hrmsApi.orgApprove(decision.id, note || undefined) : hrmsApi.orgReject(decision.id, note)),
    onSuccess: () => { toast.success(decision?.approve ? 'Approved and applied' : 'Rejected'); setDecision(null); setNote(''); refresh(); },
    onError: (e) => toast.error(errMsg(e)),
  });

  const current = TABS.find((t) => t.key === tab);
  const rows: any[] = (current && data?.[current.key]) ?? [];
  const pending = (requests as any[]).filter((r) => r.status === 'PENDING');
  const nameOf = useMemo(() => {
    const all = [...(data?.entities ?? []), ...(data?.business_units ?? []), ...(data?.departments ?? []), ...(data?.grades ?? []), ...(data?.designations ?? [])];
    return (id?: string | null) => all.find((x: any) => x.id === id)?.name ?? '—';
  }, [data]);

  if (isLoading) return <div className="flex justify-center py-24"><Spinner /></div>;

  const openEdit = (type: OrgType, row?: any) => {
    setEdit({ type, row });
    setReason('');
    setDraft(row ? {
      name: row.name, code: row.code, pan: row.pan ?? '', gstin: row.gstin ?? '', address: row.address ?? '', state: row.state ?? '',
      legal_entity_id: row.legalEntityId ?? '', business_unit_id: row.businessUnitId ?? '', parent_id: row.parentId ?? '',
      department_id: row.departmentId ?? '', grade_id: row.gradeId ?? '', staff_series: row.staffSeries ?? '', level: row.level !== undefined ? String(row.level) : '',
    } : { legal_entity_id: data?.entities?.[0]?.id ?? '' });
  };
  const set = (k: string) => (v: string) => setDraft((d) => ({ ...d, [k]: v }));
  const needsReason = (type: OrgType) => !isAdmin && TABS.find((t) => t.type === type)?.structural;
  const opts = (list: any[] = []) => list.filter((x) => x.isActive).map((x) => ({ value: x.id, label: `${x.name} (${x.code})` }));

  return (
    <div className="page-padding max-w-[1600px] mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-sky-500/10 p-2.5"><Building2 className="h-5 w-5 text-sky-400" /></div>
          <div>
            <h1 className="text-xl font-bold text-white sm:text-2xl">Organisation</h1>
            <p className="text-sm text-secondary-foreground">
              Legal entity, business units, departments, designations and grades. Nothing is deleted: a unit is closed from a date.
              {!isAdmin && ' Changes to an entity, business unit, department or grade go to an Admin for approval.'}
            </p>
          </div>
        </div>
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-xl border border-white/10 bg-background/40 p-1">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === t.key ? 'bg-primary text-primary-foreground' : 'text-secondary-foreground hover:bg-white/5 hover:text-white'}`}>
            {t.label} <span className="ml-1 text-xs opacity-70">{(data?.[t.key] ?? []).filter((x: any) => x.isActive).length}</span>
          </button>
        ))}
        <button onClick={() => setTab('requests')}
          className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === 'requests' ? 'bg-primary text-primary-foreground' : 'text-secondary-foreground hover:bg-white/5 hover:text-white'}`}>
          Approvals {pending.length > 0 && <span className="ml-1 rounded bg-amber-500/30 px-1.5 text-xs text-amber-200">{pending.length}</span>}
        </button>
      </div>

      {current && (
        <Section title={current.label} action={
          <Button size="sm" onClick={() => openEdit(current.type)}><Plus className="mr-1 h-4 w-4" /> Add</Button>
        }>
          {rows.length === 0 ? <p className="text-sm text-secondary-foreground">Nothing set up yet.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wider text-secondary-foreground">
                  <tr>
                    <th className="py-2 pr-4">Name</th><th className="py-2 pr-4">Code</th>
                    {current.type === 'business-units' && <th className="py-2 pr-4">Entity</th>}
                    {current.type === 'departments' && <th className="py-2 pr-4">Part of</th>}
                    {current.type === 'designations' && <><th className="py-2 pr-4">Department</th><th className="py-2 pr-4">Field series</th></>}
                    {current.type === 'grades' && <th className="py-2 pr-4">Level</th>}
                    <th className="py-2 pr-4">From</th><th className="py-2 pr-4">Employees</th><th className="py-2 pr-4">Status</th><th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-t border-white/5">
                      <td className="py-2 pr-4 text-white">{r.name}</td>
                      <td className="py-2 pr-4 font-mono text-xs">{r.code}</td>
                      {current.type === 'business-units' && <td className="py-2 pr-4">{nameOf(r.legalEntityId)}</td>}
                      {current.type === 'departments' && <td className="py-2 pr-4">{r.parentId ? nameOf(r.parentId) : r.businessUnitId ? nameOf(r.businessUnitId) : nameOf(r.legalEntityId)}</td>}
                      {current.type === 'designations' && <><td className="py-2 pr-4">{r.departmentId ? nameOf(r.departmentId) : '—'}</td><td className="py-2 pr-4">{r.staffSeries ? SERIES_LABEL[r.staffSeries] ?? r.staffSeries : '—'}</td></>}
                      {current.type === 'grades' && <td className="py-2 pr-4">{r.level}</td>}
                      <td className="py-2 pr-4 whitespace-nowrap">{fmtDate(r.effectiveFrom)}</td>
                      <td className="py-2 pr-4">{r.employee_count}</td>
                      <td className="py-2 pr-4">{r.isActive ? <Pill tone="green">Active</Pill> : <Pill tone="red">Closed {fmtDate(r.effectiveTo)}</Pill>}</td>
                      <td className="py-2 text-right whitespace-nowrap">
                        {r.isActive && (
                          <>
                            <button aria-label={`Edit ${r.name}`} className="mr-2 text-sky-300 hover:text-sky-200" onClick={() => openEdit(current.type, r)}><Pencil className="h-4 w-4" /></button>
                            <button aria-label={`Close ${r.name}`} className="text-rose-300 hover:text-rose-200 disabled:opacity-40" disabled={r.employee_count > 0}
                              title={r.employee_count > 0 ? 'Move its employees first' : 'Close from a date'}
                              onClick={() => { setClosing({ type: current.type, row: r }); setCloseDate(todayIso()); setReason(''); }}><Ban className="h-4 w-4" /></button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {current.type === 'designations' && (
            <p className="mt-3 text-xs text-secondary-foreground">
              A designation with a field series is the job title of field staff of that series (invoice, payslip, muster roll). One designation per series.
            </p>
          )}
        </Section>
      )}

      {tab === 'requests' && (
        <Section title="Structural changes waiting for an Admin">
          {(requests as any[]).length === 0 ? <p className="text-sm text-secondary-foreground">No requests.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wider text-secondary-foreground">
                  <tr><th className="py-2 pr-4">When</th><th className="py-2 pr-4">Change</th><th className="py-2 pr-4">Details</th><th className="py-2 pr-4">Asked by</th><th className="py-2 pr-4">Reason</th><th className="py-2 pr-4">Status</th><th /></tr>
                </thead>
                <tbody>
                  {(requests as any[]).map((r) => (
                    <tr key={r.id} className="border-t border-white/5 align-top">
                      <td className="py-2 pr-4 whitespace-nowrap">{new Date(r.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</td>
                      <td className="py-2 pr-4">{ACTION_LABEL[r.action] ?? r.action} {TABS.find((t) => t.type === r.entityType)?.label.toLowerCase() ?? r.entityType}</td>
                      <td className="py-2 pr-4 text-xs">
                        {r.targetId && <div>Unit: {nameOf(r.targetId)}</div>}
                        {Object.entries(r.payload ?? {}).filter(([k]) => !['isActive'].includes(k)).map(([k, v]) => <div key={k}><span className="text-secondary-foreground">{k}:</span> {String(v ?? '—').slice(0, 60)}</div>)}
                      </td>
                      <td className="py-2 pr-4">{r.requested_by_name ?? '—'}</td>
                      <td className="py-2 pr-4">{r.reason ?? '—'}</td>
                      <td className="py-2 pr-4">
                        {r.status === 'PENDING' ? <Pill tone="amber"><Clock className="mr-1 h-3 w-3" />Waiting</Pill>
                          : r.status === 'APPROVED' ? <Pill tone="green">Approved</Pill> : <Pill tone="red">Rejected</Pill>}
                        {r.decision_note && <div className="mt-1 text-xs text-secondary-foreground">{r.decision_note}</div>}
                      </td>
                      <td className="py-2 text-right whitespace-nowrap">
                        {isAdmin && r.status === 'PENDING' && (
                          <>
                            <button aria-label="Approve" className="mr-2 text-emerald-300" onClick={() => { setDecision({ id: r.id, approve: true }); setNote(''); }}><CheckCircle2 className="h-5 w-5" /></button>
                            <button aria-label="Reject" className="text-rose-300" onClick={() => { setDecision({ id: r.id, approve: false }); setNote(''); }}><XCircle className="h-5 w-5" /></button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!isAdmin && <p className="mt-3 text-xs text-secondary-foreground">An Admin approves or rejects these. You cannot approve your own request.</p>}
        </Section>
      )}

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit ? `${edit.row ? 'Change' : 'Add'} ${TABS.find((t) => t.type === edit.type)?.label.toLowerCase()}` : ''}>
        {edit && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <TextField label="Name" required value={draft.name as string} onChange={set('name')} />
              <TextField label="Code" required value={draft.code as string} onChange={(v) => set('code')(v.toUpperCase())} hint="A–Z, 0–9, _" maxLength={30} />
            </div>
            {edit.type === 'entities' && (
              <div className="grid grid-cols-2 gap-3">
                <TextField label="PAN" value={draft.pan as string} onChange={set('pan')} />
                <TextField label="GSTIN" value={draft.gstin as string} onChange={set('gstin')} />
                <TextField label="State" value={draft.state as string} onChange={set('state')} />
                <TextField label="Address" value={draft.address as string} onChange={set('address')} />
              </div>
            )}
            {edit.type === 'business-units' && (
              <SelectField label="Legal entity" required value={draft.legal_entity_id as string} onChange={set('legal_entity_id')} options={opts(data?.entities)} />
            )}
            {edit.type === 'departments' && (
              <div className="grid grid-cols-2 gap-3">
                <SelectField label="Legal entity" value={draft.legal_entity_id as string} onChange={set('legal_entity_id')} options={opts(data?.entities)} />
                <SelectField label="Business unit" value={draft.business_unit_id as string} onChange={set('business_unit_id')} options={opts(data?.business_units)} placeholder="None" />
                <SelectField label="Parent department" value={draft.parent_id as string} onChange={set('parent_id')} options={opts(data?.departments).filter((o) => o.value !== edit.row?.id)} placeholder="None" />
              </div>
            )}
            {edit.type === 'designations' && (
              <div className="grid grid-cols-2 gap-3">
                <SelectField label="Department" value={draft.department_id as string} onChange={set('department_id')} options={opts(data?.departments)} placeholder="None" />
                <SelectField label="Grade" value={draft.grade_id as string} onChange={set('grade_id')} options={opts(data?.grades)} placeholder="None" />
                <SelectField label="Field series" value={draft.staff_series as string} onChange={set('staff_series')} placeholder="None (office role)"
                  options={(data?.field_series ?? []).map((s: string) => ({ value: s, label: SERIES_LABEL[s] ?? s }))} hint="Only for the job title of field staff" />
              </div>
            )}
            {edit.type === 'grades' && <TextField label="Level" type="number" value={draft.level as string} onChange={set('level')} hint="0–99, higher is more senior" />}
            {!edit.row && <TextField label="Effective from" type="date" value={(draft.effective_from as string) ?? todayIso()} onChange={set('effective_from')} />}
            {needsReason(edit.type) && <TextArea label="Reason (goes to the Admin)" required value={reason} onChange={setReason} />}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" className="bg-transparent" onClick={() => setEdit(null)}>Cancel</Button>
              <Button disabled={save.isPending || !draft.name || !draft.code || (needsReason(edit.type) && reason.trim().length < 5)} onClick={() => save.mutate()}>
                {save.isPending ? 'Saving…' : needsReason(edit.type) ? 'Send for approval' : 'Save'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!closing} onClose={() => setClosing(null)} title={closing ? `Close ${closing.row.name}` : ''}>
        {closing && (
          <div className="space-y-3">
            <p className="text-sm text-secondary-foreground">It stays in history and on old records; nobody new can be put in it.</p>
            <TextField label="Closed from" type="date" value={closeDate} onChange={setCloseDate} />
            {needsReason(closing.type) && <TextArea label="Reason (goes to the Admin)" required value={reason} onChange={setReason} />}
            <div className="flex justify-end gap-2">
              <Button variant="outline" className="bg-transparent" onClick={() => setClosing(null)}>Cancel</Button>
              <Button disabled={close.isPending || (needsReason(closing.type) && reason.trim().length < 5)} onClick={() => close.mutate()}>Close it</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!decision} onClose={() => setDecision(null)} title={decision?.approve ? 'Approve this change' : 'Reject this change'}>
        <div className="space-y-3">
          <TextArea label={decision?.approve ? 'Note (optional)' : 'Why it is rejected'} required={!decision?.approve} value={note} onChange={setNote} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" className="bg-transparent" onClick={() => setDecision(null)}>Cancel</Button>
            <Button disabled={decide.isPending || (!decision?.approve && note.trim().length < 5)} onClick={() => decide.mutate()}>
              {decision?.approve ? 'Approve and apply' : 'Reject'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
