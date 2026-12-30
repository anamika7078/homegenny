'use client';

/**
 * HRMS P1: add an employee directly. Office staff are created here. Field
 * staff (caretaker, cook, maid, driver) come through the pipeline and are
 * onboarded from HR → Pending Onboarding; creating one here needs a written
 * override reason, which is recorded.
 */
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, UserPlus, AlertTriangle, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/loading';
import { hrmsApi, todayIso, errMsg } from '@/lib/api/hrms';
import { Section, SelectField, TextArea, TextField } from '@/components/hrms/form';

type Contact = { name: string; relation: string; mobile: string };

export default function CreateEmployeePage() {
  const router = useRouter();
  const { data: ref, isLoading } = useQuery({ queryKey: ['hrms', 'reference'], queryFn: hrmsApi.reference });
  const { data: org } = useQuery({ queryKey: ['org'], queryFn: hrmsApi.orgStructure });
  const [f, setF] = useState<Record<string, string>>({ joiningDate: todayIso(), employmentType: 'Permanent', workArrangement: 'OFFICE', gender: '' });
  const [contacts, setContacts] = useState<Contact[]>([{ name: '', relation: '', mobile: '' }]);
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [sameAddress, setSameAddress] = useState(true);
  const set = (k: string) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  const category = useMemo(() => (ref?.categories ?? []).find((c: any) => c.id === f.categoryId), [ref, f.categoryId]);
  const isField = category?.kind === 'FIELD';
  const { data: fieldDefs = [] } = useQuery({ queryKey: ['hrms', 'custom-fields'], queryFn: hrmsApi.customFields });
  const activeDefs = (fieldDefs as any[]).filter((d) => d.isActive && (d.appliesTo === 'ALL' || d.appliesTo === (isField ? 'FIELD' : 'OFFICE')));

  const create = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = { ...f };
      for (const k of Object.keys(body)) if (body[k] === '') delete body[k];
      body.salary = f.salary ? Number(f.salary) : 0;
      if (f.probationMonths) body.probationMonths = Number(f.probationMonths);
      if (f.noticePeriodDays) body.noticePeriodDays = Number(f.noticePeriodDays);
      body.emergencyContacts = contacts.filter((c) => c.name || c.mobile);
      body.permanentAddress = sameAddress
        ? { line: f.address, city: f.city, state: f.state, pincode: f.pincode, same_as_current: true }
        : { line: f.permLine, city: f.permCity, state: f.permState, pincode: f.permPincode };
      for (const k of ['permLine', 'permCity', 'permState', 'permPincode']) delete body[k];
      if (Object.keys(custom).length) body.customFields = custom;
      return hrmsApi.createEmployee(body);
    },
    onSuccess: (r: any) => {
      if (r?.pending_approval) {
        toast.success('Saved for approval: a second HR user must approve it.');
        router.push('/hr/approvals');
        return;
      }
      toast.success(`Employee ${r?.employee?.employeeId} created`);
      router.push(`/hr/employees/${r?.employee?.id}`);
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  if (isLoading) return <div className="flex justify-center py-24"><Spinner /></div>;
  const active = (list: any[] = []) => list.filter((x) => x.isActive).map((x) => ({ value: x.id, label: x.name }));
  const officeDesigs = (org?.designations ?? []).filter((d: any) => d.isActive && (isField ? true : !d.staffSeries));
  const required = ['fullName', 'mobile', 'dateOfBirth', 'gender', 'address', 'city', 'state', 'pincode', 'joiningDate', 'categoryId', 'branchId', 'departmentId', 'designationId', 'employmentType'];
  const missing = required.filter((k) => !f[k]);
  const canSave = !missing.length && (!isField || (f.overrideReason ?? '').trim().length >= 10) && !create.isPending;

  return (
    <div className="page-padding max-w-[1200px] mx-auto space-y-6">
      <div className="flex items-start gap-3">
        <Link href="/hr/employees" className="mt-1 rounded-lg border border-white/10 bg-white/5 p-2 text-secondary-foreground hover:text-white"><ArrowLeft className="h-4 w-4" /></Link>
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-white sm:text-2xl"><UserPlus className="h-5 w-5 text-primary" /> Add employee</h1>
          <p className="text-sm text-secondary-foreground">
            For office staff. Field staff (caretaker, cook, maid, driver) come through the pipeline:{' '}
            <Link href="/hr/onboarding" className="text-primary hover:underline">HR → Pending Onboarding</Link>.
            Many at once? <Link href="/hr/employees/import" className="text-primary hover:underline">Bulk upload</Link>.
          </p>
        </div>
      </div>

      <Section title="Category">
        <div className="grid gap-3 sm:grid-cols-3">
          <SelectField label="Employee category" required value={f.categoryId} onChange={set('categoryId')}
            options={[...(ref?.categories ?? [])].sort((a: any, b: any) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'OFFICE' ? -1 : 1))
              .map((c: any) => ({ value: c.id, label: `${c.name}${c.kind === 'FIELD' ? ' (field)' : ''}` }))} />
        </div>
        {isField && (
          <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-100">
            <p className="flex gap-2"><AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              {category?.name} is a field category. Field staff should come through the pipeline (verification, agreement, training).
              Use <Link href="/hr/onboarding" className="underline">Pending Onboarding</Link>. Create directly only with a reason; it is recorded.</p>
            <div className="mt-3"><TextArea label="Override reason (at least 10 characters)" required value={f.overrideReason ?? ''} onChange={set('overrideReason')} /></div>
          </div>
        )}
      </Section>

      <Section title="Personal">
        <div className="grid gap-3 sm:grid-cols-3">
          <TextField label="Full name" required value={f.fullName} onChange={set('fullName')} />
          <TextField label="Mobile (their app login)" required value={f.mobile} onChange={(v) => set('mobile')(v.replace(/\D/g, '').slice(0, 10))} />
          <TextField label="Date of birth" type="date" required value={f.dateOfBirth} onChange={set('dateOfBirth')} />
          <SelectField label="Gender" required value={f.gender} onChange={set('gender')} options={['Female', 'Male', 'Other'].map((g) => ({ value: g, label: g }))} />
          <TextField label="Work email" value={f.email} onChange={set('email')} />
          <TextField label="Personal email" value={f.personalEmail} onChange={set('personalEmail')} />
          <SelectField label="Blood group" value={f.bloodGroup} onChange={set('bloodGroup')} options={['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((g) => ({ value: g, label: g }))} />
          <SelectField label="Marital status" value={f.maritalStatus} onChange={set('maritalStatus')} options={['Single', 'Married', 'Other'].map((g) => ({ value: g, label: g }))} />
        </div>
        <h3 className="mt-5 mb-2 text-xs font-semibold uppercase tracking-widest text-secondary-foreground">Current address</h3>
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-4"><TextField label="Address" required value={f.address} onChange={set('address')} /></div>
          <TextField label="City" required value={f.city} onChange={set('city')} />
          <TextField label="State" required value={f.state} onChange={set('state')} />
          <TextField label="Pincode" required value={f.pincode} onChange={(v) => set('pincode')(v.replace(/\D/g, '').slice(0, 6))} />
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm text-secondary-foreground">
          <input type="checkbox" checked={sameAddress} onChange={(e) => setSameAddress(e.target.checked)} /> Permanent address is the same
        </label>
        {!sameAddress && (
          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <div className="sm:col-span-4"><TextField label="Permanent address" value={f.permLine} onChange={set('permLine')} /></div>
            <TextField label="City" value={f.permCity} onChange={set('permCity')} />
            <TextField label="State" value={f.permState} onChange={set('permState')} />
            <TextField label="Pincode" value={f.permPincode} onChange={set('permPincode')} />
          </div>
        )}
      </Section>

      <Section title="Emergency contacts" action={contacts.length < 5 && (
        <Button size="sm" variant="outline" className="bg-transparent" onClick={() => setContacts([...contacts, { name: '', relation: '', mobile: '' }])}><Plus className="mr-1 h-4 w-4" /> Add</Button>
      )}>
        <div className="space-y-3">
          {contacts.map((c, i) => (
            <div key={i} className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] items-end">
              <TextField label="Name" value={c.name} onChange={(v) => setContacts(contacts.map((x, j) => (j === i ? { ...x, name: v } : x)))} />
              <TextField label="Relation" value={c.relation} onChange={(v) => setContacts(contacts.map((x, j) => (j === i ? { ...x, relation: v } : x)))} />
              <TextField label="Mobile" value={c.mobile} onChange={(v) => setContacts(contacts.map((x, j) => (j === i ? { ...x, mobile: v.replace(/\D/g, '').slice(0, 10) } : x)))} />
              <button aria-label="Remove contact" className="mb-2 text-rose-300" onClick={() => setContacts(contacts.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Employment">
        <div className="grid gap-3 sm:grid-cols-3">
          <TextField label="Date of joining" type="date" required value={f.joiningDate} onChange={set('joiningDate')} />
          <SelectField label="Branch / location" required value={f.branchId} onChange={set('branchId')} options={(ref?.branches ?? []).map((b: any) => ({ value: b.id, label: b.name }))} />
          <SelectField label="Legal entity" value={f.legalEntityId} onChange={set('legalEntityId')} options={active(org?.entities)} placeholder="The company (default)" />
          <SelectField label="Business unit" value={f.businessUnitId} onChange={set('businessUnitId')} options={active(org?.business_units)} placeholder="None" />
          <SelectField label="Department" required value={f.departmentId} onChange={set('departmentId')} options={active(org?.departments)} />
          <SelectField label="Designation" required value={f.designationId} onChange={set('designationId')}
            options={officeDesigs.map((d: any) => ({ value: d.id, label: d.name }))} hint={!officeDesigs.length ? 'Add designations on HR → Organisation' : undefined} />
          <SelectField label="Grade" value={f.gradeId} onChange={set('gradeId')} options={active(org?.grades)} placeholder="None" />
          <SelectField label="Employment type" required value={f.employmentType} onChange={set('employmentType')} options={(ref?.employment_types ?? []).map((t: string) => ({ value: t, label: t }))} />
          <SelectField label="Work arrangement" value={f.workArrangement} onChange={set('workArrangement')} options={['OFFICE', 'HYBRID', 'REMOTE'].map((t) => ({ value: t, label: t[0] + t.slice(1).toLowerCase() }))} />
          <SelectField label="Reporting manager" value={f.reportingManagerId} onChange={set('reportingManagerId')} placeholder="Choose (approvals go to HR if none)"
            options={(ref?.managers ?? []).map((m: any) => ({ value: m.id, label: `${m.fullName} · ${m.role}` }))} />
          <SelectField label="Functional manager" value={f.functionalManagerId} onChange={set('functionalManagerId')} placeholder="None"
            options={(ref?.managers ?? []).map((m: any) => ({ value: m.id, label: `${m.fullName} · ${m.role}` }))} />
          <SelectField label="HR business partner" value={f.hrbpId} onChange={set('hrbpId')} placeholder="None"
            options={(ref?.managers ?? []).filter((m: any) => ['HR', 'ADMIN'].includes(m.role)).map((m: any) => ({ value: m.id, label: m.fullName }))} />
          <TextField label="Probation (months)" type="number" value={f.probationMonths} onChange={set('probationMonths')} hint="Status starts as Probation when set" />
          <TextField label="Notice period (days)" type="number" value={f.noticePeriodDays} onChange={set('noticePeriodDays')} />
          <TextField label="Monthly salary (gross)" type="number" value={f.salary} onChange={set('salary')} />
        </div>
        <h3 className="mt-5 mb-2 text-xs font-semibold uppercase tracking-widest text-secondary-foreground">Employment contract</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <SelectField label="Contract type" value={f.contractType} onChange={set('contractType')} options={(ref?.contract_types ?? []).map((t: string) => ({ value: t, label: t.replace('_', ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase()) }))} placeholder="None" />
          <TextField label="Contract start" type="date" value={f.contractStart} onChange={set('contractStart')} />
          <TextField label="Contract end" type="date" value={f.contractEnd} onChange={set('contractEnd')} hint="For fixed-term" />
        </div>
      </Section>

      <Section title="Statutory">
        <div className="grid gap-3 sm:grid-cols-4">
          <TextField label="PAN" value={f.panNumber} onChange={(v) => set('panNumber')(v.toUpperCase().slice(0, 10))} />
          <TextField label="Aadhaar" value={f.aadhaarNumber} onChange={(v) => set('aadhaarNumber')(v.replace(/\D/g, '').slice(0, 12))}
            hint={ref?.aadhaar_storage_ready ? 'Stored encrypted' : 'Not set up on this server: leave blank'} disabled={!ref?.aadhaar_storage_ready} />
          <TextField label="UAN" value={f.uan} onChange={(v) => set('uan')(v.replace(/\D/g, '').slice(0, 12))} />
          <TextField label="ESIC number" value={f.esicNumber} onChange={(v) => set('esicNumber')(v.replace(/\D/g, '').slice(0, 17))} />
        </div>
        <p className="mt-2 text-xs text-secondary-foreground">Bank account and family / nominees are added on the employee's profile after saving.</p>
      </Section>

      {activeDefs.length > 0 && (
        <Section title="More details">
          <div className="grid gap-3 sm:grid-cols-3">
            {activeDefs.map((d: any) => d.type === 'select'
              ? <SelectField key={d.id} label={d.label} required={d.required} value={custom[d.key]} onChange={(v) => setCustom({ ...custom, [d.key]: v })} options={(d.options ?? []).map((o: string) => ({ value: o, label: o }))} />
              : <TextField key={d.id} label={d.label} required={d.required} type={d.type === 'number' ? 'number' : d.type === 'date' ? 'date' : 'text'} value={custom[d.key]} onChange={(v) => setCustom({ ...custom, [d.key]: v })} />)}
          </div>
        </Section>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        {missing.length > 0 && <span className="text-xs text-secondary-foreground">Still needed: {missing.length} required field(s)</span>}
        <Button variant="outline" className="bg-transparent" onClick={() => router.push('/hr/employees')}>Cancel</Button>
        <Button disabled={!canSave} onClick={() => create.mutate()}>{create.isPending ? 'Saving…' : 'Create employee'}</Button>
      </div>
    </div>
  );
}
