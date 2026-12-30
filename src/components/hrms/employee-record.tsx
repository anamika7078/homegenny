'use client';

/**
 * HRMS P1 tabs on the HR employee page: the full record (BRD §3.1), family and
 * nominees, and the effective-dated job history. Identity and bank numbers
 * arrive masked unless the signed-in role has full access (P0).
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2, ShieldCheck, Landmark, History, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Spinner } from '@/components/ui/loading';
import { useAuthStore } from '@/lib/store/auth.store';
import { hrmsApi, fmtDate, todayIso, errMsg } from '@/lib/api/hrms';
import { Info, Pill, Section, SelectField, TextArea, TextField, statusTone } from './form';

const FIELD_LABEL: Record<string, string> = {
  department: 'Department', designation: 'Designation', grade: 'Grade', reporting_manager: 'Reporting manager',
  functional_manager: 'Functional manager', hrbp: 'HR business partner', location: 'Location', entity: 'Legal entity',
  business_unit: 'Business unit', category: 'Category', salary: 'Salary', status: 'Status', employment_type: 'Employment type',
  work_arrangement: 'Work arrangement', joined: 'Joined',
};
const ln = (v?: string | null) => (v ? v.charAt(0) + v.slice(1).toLowerCase().replace(/_/g, ' ') : '—');

function useProfile(id: string) {
  return useQuery({ queryKey: ['employee-profile', id], queryFn: () => hrmsApi.profile(id), enabled: !!id });
}

// ── Employee record ─────────────────────────────────────────────────────────
export function EmployeeRecordTab({ employeeId }: { employeeId: string }) {
  const qc = useQueryClient();
  const role = useAuthStore((s) => s.user?.role);
  const canEdit = role === 'HR' || role === 'ADMIN';
  const { data: p, isLoading } = useProfile(employeeId);
  const { data: ref } = useQuery({ queryKey: ['hrms', 'reference'], queryFn: hrmsApi.reference, enabled: canEdit });
  const { data: org } = useQuery({ queryKey: ['org'], queryFn: hrmsApi.orgStructure, enabled: canEdit });
  const [mode, setMode] = useState<null | 'personal' | 'job' | 'status' | 'statutory' | 'bank'>(null);
  const [f, setF] = useState<Record<string, any>>({});
  const set = (k: string) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const refresh = () => { qc.invalidateQueries({ queryKey: ['employee-profile', employeeId] }); qc.invalidateQueries({ queryKey: ['employee', employeeId] }); qc.invalidateQueries({ queryKey: ['job-history', employeeId] }); };

  const save = useMutation({
    mutationFn: async (given?: Record<string, any>) => {
      const src = given ?? f;
      if (mode === 'bank') return hrmsApi.changeBank(employeeId, src);
      if (mode === 'status') return hrmsApi.setStatus(employeeId, { status: src.status, reason: src.reason, effectiveFrom: src.effectiveFrom });
      const body: Record<string, unknown> = { ...src };
      for (const k of ['salary', 'probationMonths', 'noticePeriodDays']) if (body[k] === '') body[k] = null; else if (body[k] !== undefined && body[k] !== null) body[k] = Number(body[k]);
      for (const k of Object.keys(body)) if (body[k] === '' && !['reason', 'effectiveFrom'].includes(k)) body[k] = null;
      if (mode === 'statutory' && !src.aadhaarNumber) delete body.aadhaarNumber;
      for (const k of Object.keys(body)) if (body[k] === undefined) delete body[k];
      return hrmsApi.updateEmployee(employeeId, body);
    },
    onSuccess: (r: any) => {
      toast.success(r?.pending_approval ? 'Saved for approval: a second HR user must approve it.' : 'Saved');
      setMode(null); refresh();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const verify = useMutation({
    mutationFn: (rowId: string) => hrmsApi.verifyBank(employeeId, rowId),
    onSuccess: () => { toast.success('Bank account verified'); refresh(); },
    onError: (e) => toast.error(errMsg(e)),
  });

  if (isLoading || !p) return <div className="flex justify-center py-16"><Spinner /></div>;
  const field = p.kind === 'FIELD';
  const exited = ['Exited', 'Resigned'].includes(p.status);
  const managers = (ref?.managers ?? []).map((m: any) => ({ value: m.id, label: `${m.fullName} · ${m.role}` }));
  const active = (list: any[] = []) => list.filter((x) => x.isActive).map((x) => ({ value: x.id, label: x.name }));
  const editBtn = (m: typeof mode, init: Record<string, any>) => canEdit && !exited && (
    <Button size="sm" variant="outline" className="bg-transparent" onClick={() => { setF(init); setMode(m); }}><Pencil className="mr-1 h-3.5 w-3.5" /> Edit</Button>
  );
  const pa = p.permanentAddress as any;
  const contacts: any[] = Array.isArray(p.emergencyContacts) && p.emergencyContacts.length ? p.emergencyContacts : p.emergencyContact?.name ? [p.emergencyContact] : [];

  return (
    <div className="space-y-4">
      {p.pending_change_requests > 0 && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-100">
          {p.pending_change_requests} change(s) to this record are waiting for approval (HR → Approvals).
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Personal" action={editBtn('personal', {
          fullName: p.fullName, mobile: p.mobile, email: p.email ?? '', personalEmail: p.personalEmail ?? '', dateOfBirth: p.dateOfBirth?.slice(0, 10),
          gender: p.gender, bloodGroup: p.bloodGroup ?? '', maritalStatus: p.maritalStatus ?? '', address: p.address, city: p.city, state: p.state, pincode: p.pincode,
          permLine: pa?.line ?? '', permCity: pa?.city ?? '', permState: pa?.state ?? '', permPincode: pa?.pincode ?? '',
          c1name: contacts[0]?.name ?? '', c1rel: contacts[0]?.relation ?? '', c1mob: contacts[0]?.mobile ?? '',
        })}>
          <div className="grid grid-cols-2 gap-4">
            <Info label="Mobile" value={p.mobile} /><Info label="Date of birth" value={fmtDate(p.dateOfBirth)} />
            <Info label="Gender" value={p.gender} /><Info label="Blood group" value={p.bloodGroup} />
            <Info label="Work email" value={p.email} /><Info label="Personal email" value={p.personalEmail} />
            <div className="col-span-2"><Info label="Current address" value={`${p.address}, ${p.city}, ${p.state} ${p.pincode}`} /></div>
            <div className="col-span-2"><Info label="Permanent address" value={pa ? (pa.same_as_current ? 'Same as current' : `${pa.line}, ${pa.city}, ${pa.state} ${pa.pincode}`) : null} /></div>
            <div className="col-span-2"><Info label="Emergency contacts" value={contacts.length ? contacts.map((c) => `${c.name}${c.relation ? ` (${c.relation})` : ''} ${c.mobile ?? ''}`).join(' · ') : null} /></div>
          </div>
        </Section>

        <Section title="Job" action={editBtn('job', {
          departmentId: p.departmentId ?? '', designationId: p.designationId ?? '', gradeId: p.gradeId ?? '', branchId: p.branchId, legalEntityId: p.legalEntityId ?? '',
          businessUnitId: p.businessUnitId ?? '', reportingManagerId: p.reportingManagerId ?? '', functionalManagerId: p.functionalManagerId ?? '', hrbpId: p.hrbpId ?? '',
          employmentType: p.employmentType, workArrangement: p.workArrangement ?? '', salary: String(Number(p.salary ?? 0)), probationMonths: p.probationMonths ?? '',
          noticePeriodDays: p.noticePeriodDays ?? '', confirmationDate: p.confirmationDate?.slice(0, 10) ?? '', contractType: p.contractType ?? '',
          contractStart: p.contractStart?.slice(0, 10) ?? '', contractEnd: p.contractEnd?.slice(0, 10) ?? '', effectiveFrom: todayIso(), reason: '',
        })}>
          <div className="grid grid-cols-2 gap-4">
            <Info label="Status" value={<span className="inline-flex items-center gap-2"><Pill tone={statusTone(p.status)}>{p.status}</Pill>
              {canEdit && !exited && <button className="text-xs text-primary hover:underline" onClick={() => { setF({ status: p.status, reason: '', effectiveFrom: todayIso() }); setMode('status'); }}>change</button>}</span>} />
            <Info label="Employee ID" value={<span className="font-mono">{p.employeeId}</span>} />
            <Info label="Category" value={`${p.category?.name ?? '—'} (${field ? 'field' : 'office'})`} />
            <Info label="Job title" value={p.job_title} />
            <Info label="Department" value={p.departmentRef?.name ?? p.department} /><Info label="Designation" value={p.designationRef?.name ?? p.designation} />
            <Info label="Grade" value={p.grade?.name} /><Info label="Location" value={p.branch?.name} />
            <Info label="Legal entity" value={p.legalEntity?.name} /><Info label="Business unit" value={p.businessUnit?.name} />
            <Info label="Reporting manager" value={p.reportingManagerUser ? `${p.reportingManagerUser.fullName} (${p.reportingManagerUser.role})` : p.reportingManager} />
            <Info label="Functional manager" value={p.functionalManagerUser?.fullName} />
            <Info label="HR business partner" value={p.hrbpUser?.fullName} /><Info label="Employment type" value={p.employmentType} />
            <Info label="Work arrangement" value={ln(p.workArrangement)} /><Info label="Joined" value={fmtDate(p.joiningDate)} />
            <Info label="Probation" value={p.probationMonths ? `${p.probationMonths} months, ends ${fmtDate(p.probationEndDate)}` : null} />
            <Info label="Confirmed on" value={fmtDate(p.confirmationDate)} />
            <Info label="Notice period" value={p.noticePeriodDays ? `${p.noticePeriodDays} days` : null} />
            <Info label="Contract" value={p.contractType ? `${ln(p.contractType)} ${fmtDate(p.contractStart)} – ${fmtDate(p.contractEnd)}` : null} />
            <Info label="Monthly salary" value={p.salary !== undefined ? `₹${Number(p.salary).toLocaleString('en-IN')}` : null} />
            {p.exitDate && <Info label="Exit date" value={fmtDate(p.exitDate)} />}
          </div>
          {field && <p className="mt-3 text-xs text-secondary-foreground">Field staff are paid through their placement; the salary here is a record only.</p>}
        </Section>

        <Section title="Statutory" action={editBtn('statutory', { panNumber: p.statutory?.pan_number ?? '', aadhaarNumber: '', uan: p.statutory?.uan ?? '', esicNumber: p.statutory?.esic_number ?? '', ptApplicable: p.statutory?.pt_applicable ?? '' })}>
          <div className="grid grid-cols-2 gap-4">
            <Info label="PAN" value={p.statutory?.pan_number} />
            <Info label="Aadhaar" value={p.statutory?.aadhaar_number ?? (p.statutory?.aadhaar_last4 ? `XXXX-XXXX-${p.statutory.aadhaar_last4}` : null)} />
            <Info label="UAN" value={p.statutory?.uan} /><Info label="ESIC number" value={p.statutory?.esic_number} />
            <Info label="Professional tax" value={p.statutory?.pt_applicable === null || p.statutory?.pt_applicable === undefined ? null : p.statutory.pt_applicable ? 'Applies' : 'Does not apply'} />
          </div>
          {field && <p className="mt-3 text-xs text-secondary-foreground">A field employee's Aadhaar is the one verified in the pipeline (eKYC).</p>}
        </Section>

        <Section title="Bank" action={canEdit && !exited && (
          <Button size="sm" variant="outline" className="bg-transparent" onClick={() => { setF({ accountHolderName: p.fullName, accountNumber: '', ifsc: '', bankName: '', effectiveFrom: todayIso(), reason: '' }); setMode('bank'); }}>
            <Landmark className="mr-1 h-3.5 w-3.5" /> Change account
          </Button>
        )}>
          {p.bank ? (
            <div className="grid grid-cols-2 gap-4">
              <Info label="Account holder" value={p.bank.account_holder_name} /><Info label="Account number" value={p.bank.account_number} />
              <Info label="IFSC" value={p.bank.ifsc} /><Info label="Bank" value={p.bank.bank_name} />
              <Info label="Verified" value={p.bank.verified ? <Pill tone="green"><ShieldCheck className="mr-1 h-3 w-3" />Verified</Pill>
                : <span className="inline-flex items-center gap-2"><Pill tone="amber">Not verified</Pill>
                  {(role === 'FINANCE' || role === 'ADMIN') && p.bank.id && <button className="text-xs text-primary hover:underline" onClick={() => verify.mutate(p.bank.id)}>verify</button>}</span>} />
              <Info label="Since" value={fmtDate(p.bank.effective_from)} />
            </div>
          ) : <p className="text-sm text-secondary-foreground">No bank account on record.</p>}
        </Section>
      </div>

      {(p.custom_field_defs ?? []).filter((d: any) => d.isActive).length > 0 && (
        <Section title="More details" action={editBtn('personal', { customOnly: true })}>
          <div className="grid gap-4 sm:grid-cols-3">
            {(p.custom_field_defs ?? []).filter((d: any) => d.isActive).map((d: any) => <Info key={d.id} label={d.label} value={p.customFields?.[d.key]} />)}
          </div>
        </Section>
      )}

      <Modal open={!!mode} onClose={() => setMode(null)} className="max-w-3xl" title={{ personal: 'Edit personal details', job: 'Change job details', status: 'Change status', statutory: 'Statutory details', bank: 'New bank account' }[mode ?? 'personal']}>
        <div className="max-h-[70vh] space-y-3 overflow-y-auto pr-1">
          {mode === 'personal' && !f.customOnly && (
            <div className="grid gap-3 sm:grid-cols-3">
              <TextField label="Full name" value={f.fullName} onChange={set('fullName')} />
              <TextField label="Mobile" value={f.mobile} onChange={set('mobile')} disabled={field} hint={field ? 'Change on the staff record' : undefined} />
              <TextField label="Date of birth" type="date" value={f.dateOfBirth} onChange={set('dateOfBirth')} />
              <SelectField label="Gender" value={f.gender} onChange={set('gender')} options={['Female', 'Male', 'Other', 'Not stated'].map((g) => ({ value: g, label: g }))} />
              <TextField label="Work email" value={f.email} onChange={set('email')} />
              <TextField label="Personal email" value={f.personalEmail} onChange={set('personalEmail')} />
              <div className="sm:col-span-3"><TextField label="Current address" value={f.address} onChange={set('address')} /></div>
              <TextField label="City" value={f.city} onChange={set('city')} /><TextField label="State" value={f.state} onChange={set('state')} /><TextField label="Pincode" value={f.pincode} onChange={set('pincode')} />
              <div className="sm:col-span-3"><TextField label="Permanent address" value={f.permLine} onChange={set('permLine')} /></div>
              <TextField label="City" value={f.permCity} onChange={set('permCity')} /><TextField label="State" value={f.permState} onChange={set('permState')} /><TextField label="Pincode" value={f.permPincode} onChange={set('permPincode')} />
              <TextField label="Emergency contact" value={f.c1name} onChange={set('c1name')} /><TextField label="Relation" value={f.c1rel} onChange={set('c1rel')} /><TextField label="Their mobile" value={f.c1mob} onChange={set('c1mob')} />
            </div>
          )}
          {mode === 'personal' && (p.custom_field_defs ?? []).filter((d: any) => d.isActive).length > 0 && (
            <div className="grid gap-3 sm:grid-cols-3">
              {(p.custom_field_defs ?? []).filter((d: any) => d.isActive).map((d: any) => d.type === 'select'
                ? <SelectField key={d.id} label={d.label} required={d.required} value={(f.customFields ?? p.customFields ?? {})[d.key]} onChange={(v) => setF((x) => ({ ...x, customFields: { ...(x.customFields ?? p.customFields ?? {}), [d.key]: v } }))} options={(d.options ?? []).map((o: string) => ({ value: o, label: o }))} />
                : <TextField key={d.id} label={d.label} required={d.required} type={d.type === 'number' ? 'number' : d.type === 'date' ? 'date' : 'text'} value={(f.customFields ?? p.customFields ?? {})[d.key]} onChange={(v) => setF((x) => ({ ...x, customFields: { ...(x.customFields ?? p.customFields ?? {}), [d.key]: v } }))} />)}
            </div>
          )}
          {mode === 'job' && (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <SelectField label="Department" value={f.departmentId} onChange={set('departmentId')} options={active(org?.departments)} />
                <SelectField label="Designation" value={f.designationId} onChange={set('designationId')} options={active(org?.designations)} />
                <SelectField label="Grade" value={f.gradeId} onChange={set('gradeId')} options={active(org?.grades)} placeholder="None" />
                <SelectField label="Location" value={f.branchId} onChange={set('branchId')} options={(ref?.branches ?? []).map((b: any) => ({ value: b.id, label: b.name }))} />
                <SelectField label="Legal entity" value={f.legalEntityId} onChange={set('legalEntityId')} options={active(org?.entities)} />
                <SelectField label="Business unit" value={f.businessUnitId} onChange={set('businessUnitId')} options={active(org?.business_units)} placeholder="None" />
                <SelectField label="Reporting manager" value={f.reportingManagerId} onChange={set('reportingManagerId')} options={managers} placeholder="None" />
                <SelectField label="Functional manager" value={f.functionalManagerId} onChange={set('functionalManagerId')} options={managers} placeholder="None" />
                <SelectField label="HR business partner" value={f.hrbpId} onChange={set('hrbpId')} options={managers} placeholder="None" />
                <SelectField label="Employment type" value={f.employmentType} onChange={set('employmentType')} options={(ref?.employment_types ?? []).map((t: string) => ({ value: t, label: t }))} />
                <SelectField label="Work arrangement" value={f.workArrangement} onChange={set('workArrangement')} options={(ref?.work_arrangements ?? []).map((t: string) => ({ value: t, label: ln(t) }))} placeholder="None" />
                <TextField label="Monthly salary" type="number" value={f.salary} onChange={set('salary')} />
                <TextField label="Probation (months)" type="number" value={f.probationMonths} onChange={set('probationMonths')} />
                <TextField label="Notice period (days)" type="number" value={f.noticePeriodDays} onChange={set('noticePeriodDays')} />
                <TextField label="Confirmed on" type="date" value={f.confirmationDate} onChange={set('confirmationDate')} />
                <SelectField label="Contract type" value={f.contractType} onChange={set('contractType')} options={(ref?.contract_types ?? []).map((t: string) => ({ value: t, label: ln(t) }))} placeholder="None" />
                <TextField label="Contract start" type="date" value={f.contractStart} onChange={set('contractStart')} />
                <TextField label="Contract end" type="date" value={f.contractEnd} onChange={set('contractEnd')} />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <TextField label="Effective from" type="date" required value={f.effectiveFrom} onChange={set('effectiveFrom')} hint="Today or earlier; goes into the job history" />
                <div className="sm:col-span-2"><TextArea label="Reason" required={Number(f.salary) !== Number(p.salary)} value={f.reason} onChange={set('reason')} rows={2} /></div>
              </div>
            </>
          )}
          {mode === 'status' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <SelectField label="New status" required value={f.status} onChange={set('status')} options={(ref?.settable_statuses ?? []).map((s: string) => ({ value: s, label: s }))} />
              <TextField label="Effective from" type="date" value={f.effectiveFrom} onChange={set('effectiveFrom')} />
              <div className="sm:col-span-2"><TextArea label="Reason" required value={f.reason} onChange={set('reason')} /></div>
              <p className="sm:col-span-2 text-xs text-secondary-foreground">An employee who leaves goes through the exit flow, not a status change.</p>
            </div>
          )}
          {mode === 'statutory' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField label="PAN" value={f.panNumber} onChange={(v) => set('panNumber')(v.toUpperCase().slice(0, 10))} hint="Leave as it is to keep" />
              <TextField label="Aadhaar (only to replace it)" value={f.aadhaarNumber} onChange={(v) => set('aadhaarNumber')(v.replace(/\D/g, '').slice(0, 12))}
                disabled={field || !ref?.aadhaar_storage_ready} hint={field ? 'Field staff: verified in the pipeline' : p.statutory?.aadhaar_on_file ? 'Blank keeps the number on file' : undefined} />
              <TextField label="UAN" value={f.uan} onChange={set('uan')} /><TextField label="ESIC number" value={f.esicNumber} onChange={set('esicNumber')} />
              <SelectField label="Professional tax" value={f.ptApplicable === '' || f.ptApplicable === null ? '' : String(f.ptApplicable)} onChange={(v) => setF((x) => ({ ...x, ptApplicable: v === '' ? null : v === 'true' }))}
                options={[{ value: 'true', label: 'Applies' }, { value: 'false', label: 'Does not apply' }]} placeholder="Not set" />
            </div>
          )}
          {mode === 'bank' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField label="Account holder" required value={f.accountHolderName} onChange={set('accountHolderName')} />
              <TextField label="Account number" required value={f.accountNumber} onChange={(v) => set('accountNumber')(v.replace(/\D/g, '').slice(0, 20))} />
              <TextField label="IFSC" required value={f.ifsc} onChange={(v) => set('ifsc')(v.toUpperCase().slice(0, 11))} />
              <TextField label="Bank" value={f.bankName} onChange={set('bankName')} />
              <TextField label="Effective from" type="date" value={f.effectiveFrom} onChange={set('effectiveFrom')} />
              <div className="sm:col-span-2"><TextArea label="Reason (e.g. employee asked, proof seen)" required value={f.reason} onChange={set('reason')} rows={2} /></div>
              <p className="sm:col-span-2 text-xs text-secondary-foreground">The old account stays in history. Finance verifies the new one before salary goes to it.</p>
            </div>
          )}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" className="bg-transparent" onClick={() => setMode(null)}>Cancel</Button>
          <Button disabled={save.isPending} onClick={() => {
            if (mode === 'personal' && !f.customOnly) {
              const { permLine, permCity, permState, permPincode, c1name, c1rel, c1mob, ...rest } = f;
              save.mutate({ ...rest, permanentAddress: permLine ? { line: permLine, city: permCity, state: permState, pincode: permPincode } : undefined,
                emergencyContacts: c1name || c1mob ? [{ name: c1name, relation: c1rel, mobile: c1mob }, ...contacts.slice(1)] : contacts.slice(1),
                ...(field ? { mobile: undefined } : {}) });
            } else if (f.customOnly) {
              const { customOnly: _c, ...rest } = f; save.mutate(rest);
            } else save.mutate(undefined);
          }}>{save.isPending ? 'Saving…' : 'Save'}</Button>
        </div>
      </Modal>
    </div>
  );
}

// ── Family and nominees ─────────────────────────────────────────────────────
export function FamilyTab({ employeeId }: { employeeId: string }) {
  const qc = useQueryClient();
  const role = useAuthStore((s) => s.user?.role);
  const canEdit = role === 'HR' || role === 'ADMIN';
  const { data: p, isLoading } = useProfile(employeeId);
  const [edit, setEdit] = useState<any | null>(null);
  const set = (k: string) => (v: any) => setEdit((x: any) => ({ ...x, [k]: v }));
  const refresh = () => qc.invalidateQueries({ queryKey: ['employee-profile', employeeId] });
  const save = useMutation({
    mutationFn: () => {
      const body = { ...edit, nomineeSharePct: edit.nomineeSharePct === '' ? null : edit.nomineeSharePct };
      return edit.id ? hrmsApi.updateFamily(employeeId, edit.id, body) : hrmsApi.addFamily(employeeId, body);
    },
    onSuccess: () => { toast.success('Saved'); setEdit(null); refresh(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => hrmsApi.removeFamily(employeeId, id),
    onSuccess: () => { toast.success('Removed'); refresh(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  if (isLoading || !p) return <div className="flex justify-center py-16"><Spinner /></div>;
  const members: any[] = p.familyMembers ?? [];
  const shares = members.filter((m) => m.isNominee).reduce((a, m) => a + Number(m.nomineeSharePct ?? 0), 0);

  return (
    <Section title="Family, dependents and nominees" action={canEdit && (
      <Button size="sm" onClick={() => setEdit({ name: '', relation: '', dateOfBirth: '', gender: '', mobile: '', isDependent: false, isNominee: false, nomineeSharePct: '', insuranceEligible: false })}>
        <Plus className="mr-1 h-4 w-4" /> Add
      </Button>
    )}>
      {members.length === 0 ? <p className="text-sm text-secondary-foreground"><Users className="mr-1 inline h-4 w-4" />No family members on record.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-secondary-foreground">
              <tr><th className="py-2 pr-4">Name</th><th className="py-2 pr-4">Relation</th><th className="py-2 pr-4">Born</th><th className="py-2 pr-4">Dependent</th><th className="py-2 pr-4">Nominee</th><th className="py-2 pr-4">Insurance</th><th /></tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id} className="border-t border-white/5">
                  <td className="py-2 pr-4 text-white">{m.name}</td><td className="py-2 pr-4">{ln(m.relation)}</td>
                  <td className="py-2 pr-4">{fmtDate(m.dateOfBirth)}</td><td className="py-2 pr-4">{m.isDependent ? 'Yes' : '—'}</td>
                  <td className="py-2 pr-4">{m.isNominee ? `${Number(m.nomineeSharePct ?? 0)}%` : '—'}</td><td className="py-2 pr-4">{m.insuranceEligible ? 'Yes' : '—'}</td>
                  <td className="py-2 text-right whitespace-nowrap">{canEdit && (<>
                    <button aria-label={`Edit ${m.name}`} className="mr-2 text-sky-300" onClick={() => setEdit({ ...m, dateOfBirth: m.dateOfBirth?.slice(0, 10) ?? '', nomineeSharePct: m.nomineeSharePct ?? '' })}><Pencil className="h-4 w-4" /></button>
                    <button aria-label={`Remove ${m.name}`} className="text-rose-300" onClick={() => remove.mutate(m.id)}><Trash2 className="h-4 w-4" /></button>
                  </>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-secondary-foreground">Nominee shares: {shares}% of 100%.</p>
        </div>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit family member' : 'Add family member'}>
        {edit && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <TextField label="Name" required value={edit.name} onChange={set('name')} />
              <SelectField label="Relation" required value={edit.relation} onChange={set('relation')} options={['SPOUSE', 'CHILD', 'FATHER', 'MOTHER', 'SIBLING', 'OTHER'].map((r) => ({ value: r, label: ln(r) }))} />
              <TextField label="Date of birth" type="date" value={edit.dateOfBirth} onChange={set('dateOfBirth')} />
              <TextField label="Mobile" value={edit.mobile} onChange={(v) => set('mobile')(v.replace(/\D/g, '').slice(0, 10))} />
              <TextField label="Nominee share %" type="number" value={edit.nomineeSharePct} onChange={set('nomineeSharePct')} hint="Leave blank if not a nominee" />
            </div>
            <div className="flex flex-wrap gap-4 text-sm text-secondary-foreground">
              <label className="flex items-center gap-2"><input type="checkbox" checked={!!edit.isDependent} onChange={(e) => set('isDependent')(e.target.checked)} /> Dependent</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={!!edit.insuranceEligible} onChange={(e) => set('insuranceEligible')(e.target.checked)} /> Covered by insurance</label>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" className="bg-transparent" onClick={() => setEdit(null)}>Cancel</Button>
              <Button disabled={save.isPending || !edit.name || !edit.relation} onClick={() => save.mutate()}>Save</Button>
            </div>
          </div>
        )}
      </Modal>
    </Section>
  );
}

// ── Job history ─────────────────────────────────────────────────────────────
export function JobHistoryTab({ employeeId }: { employeeId: string }) {
  const { data = [], isLoading } = useQuery({ queryKey: ['job-history', employeeId], queryFn: () => hrmsApi.jobHistory(employeeId) });
  const { data: bank } = useQuery({ queryKey: ['employee-bank', employeeId], queryFn: () => hrmsApi.bank(employeeId) });
  if (isLoading) return <div className="flex justify-center py-16"><Spinner /></div>;
  return (
    <div className="space-y-4">
      <Section title="Employment history">
        {(data as any[]).length === 0 ? <p className="text-sm text-secondary-foreground"><History className="mr-1 inline h-4 w-4" />No changes recorded yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-secondary-foreground">
                <tr><th className="py-2 pr-4">From</th><th className="py-2 pr-4">What</th><th className="py-2 pr-4">Before</th><th className="py-2 pr-4">After</th><th className="py-2 pr-4">Reason</th><th className="py-2 pr-4">By</th></tr>
              </thead>
              <tbody>
                {(data as any[]).map((h) => (
                  <tr key={h.id} className="border-t border-white/5 align-top">
                    <td className="py-2 pr-4 whitespace-nowrap">{fmtDate(h.effectiveFrom)}</td>
                    <td className="py-2 pr-4">{FIELD_LABEL[h.field] ?? h.field}</td>
                    <td className="py-2 pr-4 text-secondary-foreground">{h.oldValue ?? '—'}</td>
                    <td className="py-2 pr-4 text-white">{h.newValue ?? '—'}</td>
                    <td className="py-2 pr-4">{h.reason ?? '—'}</td>
                    <td className="py-2 pr-4 whitespace-nowrap">{h.changed_by_name ?? '—'}<div className="text-[11px] text-secondary-foreground">{new Date(h.createdAt).toLocaleDateString('en-IN')}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
      {bank?.history?.length > 0 && (
        <Section title="Bank account history">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-secondary-foreground">
              <tr><th className="py-2 pr-4">From</th><th className="py-2 pr-4">Account</th><th className="py-2 pr-4">IFSC</th><th className="py-2 pr-4">Reason</th><th className="py-2 pr-4">State</th></tr>
            </thead>
            <tbody>
              {bank.history.map((b: any) => (
                <tr key={b.id} className="border-t border-white/5">
                  <td className="py-2 pr-4">{fmtDate(b.effectiveFrom)}</td><td className="py-2 pr-4 font-mono">{b.accountNumber}</td><td className="py-2 pr-4">{b.ifsc}</td>
                  <td className="py-2 pr-4">{b.reason ?? '—'}</td>
                  <td className="py-2 pr-4">{b.isCurrent ? <Pill tone="green">Current</Pill> : <Pill>Earlier</Pill>} {b.verifiedAt && <Pill tone="sky">Verified</Pill>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}
    </div>
  );
}
