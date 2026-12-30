'use client';

/** HRMS P1 (HRMS-007): bulk upload of office employees from the Excel template. */
import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Download, Upload, CheckCircle2, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { hrmsApi, saveBlob, errMsg } from '@/lib/api/hrms';
import { Pill, Section } from '@/components/hrms/form';

export default function EmployeeImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [check, setCheck] = useState<any | null>(null);
  const [done, setDone] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (mode: 'check' | 'commit') => {
    if (!file) return;
    setBusy(true);
    try {
      const r = await hrmsApi.importFile(file, mode);
      if (mode === 'check') { setCheck(r); setDone(null); }
      else if (r.committed) { setDone(r); toast.success(`${r.created} created${r.pending ? `, ${r.pending} waiting for approval` : ''}`); }
      else { setCheck(r); toast.error(r.message); }
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <div className="page-padding max-w-[1200px] mx-auto space-y-6">
      <div className="flex items-start gap-3">
        <Link href="/hr/employees" className="mt-1 rounded-lg border border-white/10 bg-white/5 p-2 text-secondary-foreground hover:text-white"><ArrowLeft className="h-4 w-4" /></Link>
        <div>
          <h1 className="text-xl font-bold text-white sm:text-2xl">Bulk upload employees</h1>
          <p className="text-sm text-secondary-foreground">Office staff only. Field staff come through the pipeline. Nothing is saved until every row is correct.</p>
        </div>
      </div>

      <Section title="1. Get the template">
        <Button variant="outline" className="bg-transparent" onClick={async () => {
          try { saveBlob(await hrmsApi.importTemplate(), 'employee_import_template.xlsx'); } catch (e) { toast.error(errMsg(e)); }
        }}><Download className="mr-2 h-4 w-4" /> Download Excel template</Button>
        <p className="mt-2 text-xs text-secondary-foreground">It has a "How to fill" sheet and a "Lists" sheet with the categories, branches, departments, designations and grades to use.</p>
      </Section>

      <Section title="2. Upload and check">
        <div className="flex flex-wrap items-center gap-3">
          <input aria-label="Filled template" type="file" accept=".xlsx,.csv" className="text-sm text-secondary-foreground"
            onChange={(e) => { setFile(e.target.files?.[0] ?? null); setCheck(null); setDone(null); }} />
          <Button disabled={!file || busy} onClick={() => run('check')}><Upload className="mr-2 h-4 w-4" /> {busy ? 'Checking…' : 'Check file'}</Button>
        </div>
        {check && (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap gap-2 text-sm">
              <Pill>{check.total} rows</Pill><Pill tone="green">{check.ok} ready</Pill>{check.errors > 0 && <Pill tone="red">{check.errors} with errors</Pill>}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wider text-secondary-foreground"><tr><th className="py-2 pr-4">Row</th><th className="py-2 pr-4">Name</th><th className="py-2 pr-4">Result</th></tr></thead>
                <tbody>
                  {check.rows.map((r: any) => (
                    <tr key={r.row} className="border-t border-white/5 align-top">
                      <td className="py-2 pr-4">{r.row}</td><td className="py-2 pr-4 text-white">{r.name || '—'}</td>
                      <td className="py-2 pr-4">{r.errors.length ? <ul className="list-disc pl-4 text-rose-300">{r.errors.map((e: string, i: number) => <li key={i}>{e}</li>)}</ul> : <span className="text-emerald-300"><CheckCircle2 className="mr-1 inline h-4 w-4" />Ready</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Section>

      <Section title="3. Save">
        {check && check.errors > 0 && <p className="mb-2 flex gap-2 text-sm text-amber-200"><AlertTriangle className="h-4 w-4" /> Fix the rows with errors in the file and check it again.</p>}
        <Button disabled={!file || busy || !check || check.errors > 0} onClick={() => run('commit')}>{busy ? 'Saving…' : `Create ${check?.ok ?? ''} employees`}</Button>
        {done && (
          <div className="mt-4 overflow-x-auto">
            <p className="mb-2 text-sm text-emerald-300">{done.created} created, {done.pending} waiting for approval, {done.failed} failed.</p>
            <table className="w-full text-sm">
              <tbody>
                {done.results.map((r: any) => (
                  <tr key={r.row} className="border-t border-white/5"><td className="py-1 pr-4">Row {r.row}</td><td className="py-1 pr-4 text-white">{r.name}</td>
                    <td className="py-1 pr-4 font-mono">{r.employee_id ?? (r.pending ? 'waiting for approval' : '')}</td><td className="py-1 text-rose-300">{r.error ?? ''}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}
