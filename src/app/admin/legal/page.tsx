'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { FileText, ShieldCheck, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api/client';

interface Doc {
  type: DocType; version: number; title: string; published_at: string; body_md: string; body_html: string;
  is_current: boolean; published_by: string | null; accepted_count: number;
}
interface Consent {
  id: string; type: string; version: number; context: string; staff_request_id: string | null; ip: string | null;
  accepted_at: string; user: { name: string; phone: string; role: string };
}
type DocType = 'CLIENT_TERMS' | 'STAFF_TERMS' | 'PRIVACY';
const DOC_LABEL: Record<DocType, string> = { CLIENT_TERMS: 'Terms for Clients', STAFF_TERMS: 'Terms for Staff', PRIVACY: 'Privacy Policy' };
const DOC_PAGE: Record<DocType, string> = { CLIENT_TERMS: '/terms', STAFF_TERMS: '/terms/staff', PRIVACY: '/privacy' };
interface Settings { consent_gate_enabled: boolean; period_approval_required: boolean }

const field = 'rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-foreground';
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inl = (t: string) => esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
/** The same small markdown the server renders: ## headings, - lists, **bold**, paragraphs. */
function mdToHtml(md: string) {
  const out: string[] = []; let list: string[] = []; let para: string[] = [];
  const flushList = () => { if (list.length) out.push(`<ul>${list.map((l) => `<li>${inl(l)}</li>`).join('')}</ul>`); list = []; };
  const flushPara = () => { if (para.length) out.push(`<p>${inl(para.join(' '))}</p>`); para = []; };
  for (const raw of md.replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    if (!line) { flushPara(); flushList(); continue; }
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) { flushPara(); flushList(); out.push(`<h${h[1].length}>${inl(h[2])}</h${h[1].length}>`); continue; }
    const li = /^[-*]\s+(.*)$/.exec(line);
    if (li) { flushPara(); list.push(li[1]); continue; }
    flushList(); para.push(line);
  }
  flushPara(); flushList();
  return out.join('');
}
const CONTEXT: Record<string, string> = { SIGNUP: 'Sign-up', RECONSENT: 'New version', STAFF_REQUEST: 'Staff request' };

function Switch({ on, onChange, disabled }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? 'bg-emerald-500' : 'bg-white/15'} disabled:opacity-50`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${on ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  );
}

function DocEditor({ type, current }: { type: DocType; current: Doc | undefined }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [preview, setPreview] = useState(false);
  const publish = useMutation({
    mutationFn: () => api.publishLegalDocument({ type, body_md: text }),
    onSuccess: (d: any) => {
      toast.success(`${d?.title ?? type} version ${d?.version} published — app users will be asked to agree again.`);
      setEditing(false);
      qc.invalidateQueries({ queryKey: ['admin-legal-docs'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const label = DOC_LABEL[type];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
          <span className="flex items-center gap-2"><FileText className="h-4 w-4" /> {label}</span>
          {current && (
            <span className="text-xs font-normal text-muted-foreground">
              Version {current.version} · {when(current.published_at)}{current.published_by ? ` · ${current.published_by}` : ''} · accepted by {current.accepted_count}
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <a href={DOC_PAGE[type]} target="_blank" rel="noreferrer"><Button variant="outline">Open public page</Button></a>
          {!editing && (
            <Button onClick={() => { setText(current?.body_md ?? ''); setPreview(false); setEditing(true); }}>Edit & publish new version</Button>
          )}
        </div>
        {editing && (
          <div className="space-y-2">
            <div className="flex gap-2 text-xs">
              <button onClick={() => setPreview(false)} className={`rounded-full border px-2.5 py-0.5 ${!preview ? 'border-white/40 bg-white/10' : 'border-white/10'}`}>Write</button>
              <button onClick={() => setPreview(true)} className={`rounded-full border px-2.5 py-0.5 ${preview ? 'border-white/40 bg-white/10' : 'border-white/10'}`}>Preview</button>
              <span className="text-muted-foreground">Use “## Heading”, “- point” and **bold**.</span>
            </div>
            {preview ? (
              <div className="max-h-[420px] overflow-auto rounded-lg border border-white/10 bg-white p-4 text-sm text-slate-800 [&_h2]:mt-4 [&_h2]:font-semibold [&_ul]:list-disc [&_ul]:pl-5"
                dangerouslySetInnerHTML={{ __html: mdToHtml(text) }} />
            ) : (
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={16} aria-label={`${label} text`}
                className={`${field} w-full font-mono text-xs`} />
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button disabled={text.trim().length < 50 || text === current?.body_md || publish.isPending}
                onClick={() => { if (window.confirm(`Publish a new ${label} version? Every app user will be asked to agree again before they can continue.`)) publish.mutate(); }}>
                {publish.isPending ? 'Publishing…' : `Publish version ${(current?.version ?? 0) + 1}`}
              </Button>
              <Button variant="outline" onClick={() => setEditing(false)}>Cancel</Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** Admin: the Terms & Conditions and Privacy Policy texts, who agreed, and the two switches. */
export default function AdminLegalPage() {
  const qc = useQueryClient();
  const docs = useQuery({ queryKey: ['admin-legal-docs'], queryFn: () => api.getAdminLegalDocuments() as Promise<{ documents: Doc[] }> });
  const settings = useQuery({ queryKey: ['admin-legal-settings'], queryFn: () => api.getLegalSettings() as Promise<Settings> });
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const consents = useQuery({
    queryKey: ['admin-consents', search, type],
    queryFn: () => api.getAdminConsents({ search: search || undefined, type: type || undefined, limit: 200 }) as Promise<{ items: Consent[] }>,
  });
  const save = useMutation({
    mutationFn: (b: Partial<Settings>) => api.updateLegalSettings(b),
    onSuccess: () => { toast.success('Saved.'); qc.invalidateQueries({ queryKey: ['admin-legal-settings'] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const current = (t: string) => docs.data?.documents.find((d) => d.type === t && d.is_current);
  const s = settings.data;

  return (
    <div className="page-padding max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Terms & Consent</h1>
        <p className="text-sm text-muted-foreground">
          The Terms & Conditions (separate for clients and for staff) and the Privacy Policy that app users agree to — at sign-up, when a version changes, and (clients) on every staff request — and who agreed.
        </p>
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="h-4 w-4" /> Switches</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start gap-3">
            <Switch on={!!s?.consent_gate_enabled} disabled={!s || save.isPending} onChange={(v) => save.mutate({ consent_gate_enabled: v })} />
            <div>
              <p className="font-medium">Ask for “I agree and continue” before app users can act</p>
              <p className="text-xs text-muted-foreground">
                On: a client or staff member who has not agreed to the current versions can only look, not act; a staff request needs the Terms tick.
              </p>
              <p className="text-xs text-amber-300">Switch on only when the new app (with the agree screen) is with users — the app in use today cannot agree.</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Switch on={!!s?.period_approval_required} disabled={!s || save.isPending} onChange={(v) => save.mutate({ period_approval_required: v })} />
            <div>
              <p className="font-medium">Invoice waits for the client&apos;s attendance approval</p>
              <p className="text-xs text-muted-foreground">
                On: a client&apos;s invoice is made only after the month is approved (weekly/fortnightly: every week), by the client in the app or the RM for them.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4">
        <DocEditor type="CLIENT_TERMS" current={current('CLIENT_TERMS')} />
        <DocEditor type="STAFF_TERMS" current={current('STAFF_TERMS')} />
        <DocEditor type="PRIVACY" current={current('PRIVACY')} />
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Users className="h-4 w-4" /> Who agreed</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or phone" aria-label="Search" className={`${field} min-w-[220px]`} />
            <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Document" className={field}>
              <option value="">Both documents</option>
              <option value="CLIENT_TERMS">Terms for Clients</option>
              <option value="STAFF_TERMS">Terms for Staff</option>
              <option value="PRIVACY">Privacy Policy</option>
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr><th className="py-2 pr-3">When</th><th className="pr-3">Who</th><th className="pr-3">Document</th><th className="pr-3">Where</th><th>IP</th></tr>
              </thead>
              <tbody>
                {(consents.data?.items ?? []).map((c) => (
                  <tr key={c.id} className="border-t border-white/5">
                    <td className="py-2 pr-3 whitespace-nowrap">{when(c.accepted_at)}</td>
                    <td className="pr-3">{c.user.name} <span className="text-xs text-muted-foreground">{c.user.phone} · {c.user.role}</span></td>
                    <td className="pr-3">{DOC_LABEL[c.type as DocType] ?? c.type} v{c.version}</td>
                    <td className="pr-3">{CONTEXT[c.context] ?? c.context}</td>
                    <td className="text-xs text-muted-foreground">{c.ip ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {consents.data && consents.data.items.length === 0 && <p className="py-3 text-sm text-muted-foreground">No one has agreed yet.</p>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
