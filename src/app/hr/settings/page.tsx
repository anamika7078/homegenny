'use client';

/** HRMS P1 settings: maker-checker, the employee ID format, and custom employee fields. */
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Settings2, Plus, Pencil } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { hrmsApi, errMsg } from '@/lib/api/hrms';
import { Pill, Section, SelectField, TextArea, TextField } from '@/components/hrms/form';

export default function HrSettingsPage() {
  const qc = useQueryClient();
  const { data: s } = useQuery({ queryKey: ['hrms', 'settings'], queryFn: hrmsApi.settings });
  const { data: defs = [] } = useQuery({ queryKey: ['hrms', 'custom-fields'], queryFn: hrmsApi.customFields });
  const [mc, setMc] = useState(false);
  const [fmt, setFmt] = useState({ FIELD: '', OFFICE: '', pad: '4' });
  const [reason, setReason] = useState('');
  const [def, setDef] = useState<any | null>(null);
  useEffect(() => { if (s) { setMc(!!s.employee_maker_checker); setFmt({ FIELD: s.employee_id_format.FIELD, OFFICE: s.employee_id_format.OFFICE, pad: String(s.employee_id_format.pad) }); } }, [s]);
  const changed = !!s && (mc !== s.employee_maker_checker || fmt.FIELD !== s.employee_id_format.FIELD || fmt.OFFICE !== s.employee_id_format.OFFICE || Number(fmt.pad) !== s.employee_id_format.pad);
  const save = useMutation({
    mutationFn: () => hrmsApi.saveSettings({ employee_maker_checker: mc, employee_id_format: { FIELD: fmt.FIELD, OFFICE: fmt.OFFICE, pad: Number(fmt.pad) }, reason }),
    onSuccess: () => { toast.success('Saved'); setReason(''); qc.invalidateQueries({ queryKey: ['hrms', 'settings'] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const saveDef = useMutation({
    mutationFn: () => {
      const body = { ...def, options: def.type === 'select' ? String(def.optionsText ?? '').split(',').map((x: string) => x.trim()).filter(Boolean) : undefined };
      delete body.optionsText;
      return def.id ? hrmsApi.updateCustomField(def.id, body) : hrmsApi.addCustomField(body);
    },
    onSuccess: () => { toast.success('Saved'); setDef(null); qc.invalidateQueries({ queryKey: ['hrms', 'custom-fields'] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const example = (p: string) => `${p}${'1'.padStart(Number(fmt.pad) || 4, '0')}`;

  return (
    <div className="page-padding max-w-[1200px] mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-violet-500/10 p-2.5"><Settings2 className="h-5 w-5 text-violet-400" /></div>
        <div><h1 className="text-xl font-bold text-white sm:text-2xl">HR settings</h1><p className="text-sm text-secondary-foreground">Every change needs a reason and is recorded.</p></div>
      </div>

      <Section title="Maker-checker">
        <label className="flex items-start gap-3 text-sm text-white">
          <input type="checkbox" className="mt-1" checked={mc} onChange={(e) => setMc(e.target.checked)} />
          <span>A new employee, and every change to one, waits for a second HR user to approve it before it applies.
            <span className="block text-xs text-secondary-foreground">Needs at least two HR users. Entries wait on HR → Approvals.</span></span>
        </label>
      </Section>

      <Section title="Employee ID">
        <div className="grid gap-3 sm:grid-cols-3">
          <TextField label="Office staff prefix" value={fmt.OFFICE} onChange={(v) => setFmt({ ...fmt, OFFICE: v.toUpperCase() })} hint={`e.g. ${example(fmt.OFFICE)}`} />
          <TextField label="Field staff prefix" value={fmt.FIELD} onChange={(v) => setFmt({ ...fmt, FIELD: v.toUpperCase() })} hint={`e.g. ${example(fmt.FIELD)}`} />
          <TextField label="Digits" type="number" value={fmt.pad} onChange={(v) => setFmt({ ...fmt, pad: v })} hint="3–8" />
        </div>
        <p className="mt-2 text-xs text-secondary-foreground">Numbers only go up and are never reused. IDs already given out do not change.</p>
      </Section>

      {changed && (
        <Section title="Save">
          <TextArea label="Reason for this change" required value={reason} onChange={setReason} rows={2} />
          <div className="mt-3 flex justify-end"><Button disabled={save.isPending || reason.trim().length < 5} onClick={() => save.mutate()}>Save settings</Button></div>
        </Section>
      )}

      <Section title="Custom employee fields" action={<Button size="sm" onClick={() => setDef({ key: '', label: '', type: 'text', required: false, appliesTo: 'ALL', optionsText: '' })}><Plus className="mr-1 h-4 w-4" /> Add field</Button>}>
        {(defs as any[]).length === 0 ? <p className="text-sm text-secondary-foreground">No custom fields. Add one when HR needs to record something the form does not have (at most 30).</p> : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-secondary-foreground"><tr><th className="py-2 pr-4">Label</th><th className="py-2 pr-4">Key</th><th className="py-2 pr-4">Type</th><th className="py-2 pr-4">For</th><th className="py-2 pr-4">Required</th><th className="py-2 pr-4">State</th><th /></tr></thead>
            <tbody>
              {(defs as any[]).map((d) => (
                <tr key={d.id} className="border-t border-white/5">
                  <td className="py-2 pr-4 text-white">{d.label}</td><td className="py-2 pr-4 font-mono text-xs">{d.key}</td>
                  <td className="py-2 pr-4">{d.type}{d.type === 'select' ? `: ${(d.options ?? []).join(', ')}` : ''}</td><td className="py-2 pr-4">{d.appliesTo}</td>
                  <td className="py-2 pr-4">{d.required ? 'Yes' : '—'}</td><td className="py-2 pr-4">{d.isActive ? <Pill tone="green">On</Pill> : <Pill>Off</Pill>}</td>
                  <td className="py-2 text-right"><button aria-label={`Edit ${d.label}`} className="text-sky-300" onClick={() => setDef({ ...d, optionsText: (d.options ?? []).join(', ') })}><Pencil className="h-4 w-4" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Modal open={!!def} onClose={() => setDef(null)} title={def?.id ? 'Edit custom field' : 'Add custom field'}>
        {def && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <TextField label="Label" required value={def.label} onChange={(v) => setDef({ ...def, label: v })} />
              <TextField label="Key" required value={def.key} onChange={(v) => setDef({ ...def, key: v.toLowerCase().replace(/[^a-z0-9_]/g, '_') })} disabled={!!def.id} hint="a–z, 0–9, _ ; cannot change later" />
              <SelectField label="Type" value={def.type} onChange={(v) => setDef({ ...def, type: v })} options={['text', 'number', 'date', 'select'].map((t) => ({ value: t, label: t }))} disabled={!!def.id} />
              <SelectField label="For" value={def.appliesTo} onChange={(v) => setDef({ ...def, appliesTo: v })} options={[{ value: 'ALL', label: 'Everyone' }, { value: 'OFFICE', label: 'Office staff' }, { value: 'FIELD', label: 'Field staff' }]} />
            </div>
            {def.type === 'select' && <TextField label="Options (comma separated)" value={def.optionsText} onChange={(v) => setDef({ ...def, optionsText: v })} />}
            <div className="flex gap-4 text-sm text-secondary-foreground">
              <label className="flex items-center gap-2"><input type="checkbox" checked={!!def.required} onChange={(e) => setDef({ ...def, required: e.target.checked })} /> Required</label>
              {def.id && <label className="flex items-center gap-2"><input type="checkbox" checked={!!def.isActive} onChange={(e) => setDef({ ...def, isActive: e.target.checked })} /> In use</label>}
            </div>
            <div className="flex justify-end gap-2"><Button variant="outline" className="bg-transparent" onClick={() => setDef(null)}>Cancel</Button><Button disabled={saveDef.isPending || !def.label || !def.key} onClick={() => saveDef.mutate()}>Save</Button></div>
          </div>
        )}
      </Modal>
    </div>
  );
}
