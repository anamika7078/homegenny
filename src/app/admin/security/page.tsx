"use client";

import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api/client';
import { Lock, Save, History, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';

type Category = 'aadhaar' | 'pan' | 'bank_account';
interface Policy {
  mandatory_2fa_roles: string[];
  short_session_roles: string[];
  short_session_hours: number;
  sensitive_full_access: Record<Category, string[]>;
}
interface PolicyResponse {
  policy: Policy;
  roles: string[];
  two_fa_eligible_roles: string[];
  sensitive_categories: Category[];
  app_roles: string[];
}
interface HistoryRow {
  id: string;
  createdAt: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  metadata: { reason?: string | null; fields?: string[] } | null;
  actor: { fullName: string | null; role: string } | null;
}

const CATEGORY_LABEL: Record<Category, string> = { aadhaar: 'Aadhaar', pan: 'PAN', bank_account: 'Bank account' };
const FIELD_LABEL: Record<string, string> = {
  mandatory_2fa_roles: '2FA required for',
  short_session_roles: 'Short session for',
  short_session_hours: 'Short session length (hours)',
  sensitive_full_access: 'Full numbers visible to',
};

const show = (v: unknown): string => {
  if (Array.isArray(v)) return v.join(', ') || '—';
  if (v && typeof v === 'object') {
    return Object.entries(v as Record<string, unknown>)
      .map(([k, x]) => `${CATEGORY_LABEL[k as Category] ?? k}: ${Array.isArray(x) ? x.join(', ') : String(x)}`)
      .join(' · ');
  }
  return v === null || v === undefined ? '—' : String(v);
};

const toggle = (list: string[], role: string) => (list.includes(role) ? list.filter((r) => r !== role) : [...list, role]);

export default function AdminSecurityPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery<PolicyResponse>({ queryKey: ['admin', 'security'], queryFn: () => api.getSecurityPolicy() });
  const { data: history } = useQuery<{ items: HistoryRow[] }>({
    queryKey: ['admin', 'security', 'history'],
    queryFn: () => api.getSecurityPolicyHistory({ limit: 30 }),
  });

  const [draft, setDraft] = useState<Policy | null>(null);
  const [reason, setReason] = useState('');
  useEffect(() => {
    if (data) setDraft(structuredClone(data.policy));
  }, [data]);

  const changed = useMemo(() => !!data && !!draft && JSON.stringify(data.policy) !== JSON.stringify(draft), [data, draft]);

  const save = useMutation({
    mutationFn: () => api.updateSecurityPolicy({ ...draft, reason: reason.trim() }),
    onSuccess: () => {
      toast.success('Security policy saved');
      setReason('');
      qc.invalidateQueries({ queryKey: ['admin', 'security'] });
    },
    onError: (e: Error) => toast.error(e.message || 'Could not save'),
  });

  if (isLoading || !data || !draft) return <div className="page-padding text-[#8D9AB5]">Loading…</div>;

  const appRoles = new Set(data.app_roles);
  const newly2fa = draft.mandatory_2fa_roles.filter((r) => !data.policy.mandatory_2fa_roles.includes(r));
  const shortAppRoles = draft.short_session_roles.filter((r) => appRoles.has(r));

  const RoleBox = ({ role, checked, locked, onChange, note }: { role: string; checked: boolean; locked?: boolean; onChange: () => void; note?: string }) => (
    <label className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${checked ? 'border-emerald-600/50 bg-emerald-500/10' : 'border-border/60'} ${locked ? 'opacity-70' : 'cursor-pointer'}`}>
      <input type="checkbox" checked={checked} disabled={locked} onChange={onChange} aria-label={role} />
      <span className="font-mono">{role}</span>
      {note && <span className="text-[11px] text-[#8D9AB5]">{note}</span>}
    </label>
  );

  return (
    <div className="page-padding space-y-6 min-h-screen text-[#E8EDF8]">
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
          <Lock className="h-7 w-7 text-sky-400" /> Security
        </h1>
        <p className="text-[#8D9AB5] mt-1 text-sm">
          Who must use an authenticator app, how long a sign-in lasts, and who sees Aadhaar, PAN and bank account numbers in full.
          Every change needs a reason and is recorded below.
        </p>
      </div>

      <Card className="bg-[#111A2E] border-border/60">
        <CardHeader><CardTitle className="text-lg">Two-factor sign-in (authenticator app)</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-[#8D9AB5]">
            These roles must enter a 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator…) when they sign in on the web.
            A role added here is shown a QR code to scan at its next login.
          </p>
          <div className="flex flex-wrap gap-2">
            {data.roles.map((r) => {
              const eligible = data.two_fa_eligible_roles.includes(r);
              return (
                <RoleBox
                  key={r}
                  role={r}
                  checked={r === 'ADMIN' || draft.mandatory_2fa_roles.includes(r)}
                  locked={r === 'ADMIN' || !eligible}
                  note={r === 'ADMIN' ? 'always' : !eligible ? 'uses the app' : undefined}
                  onChange={() => setDraft({ ...draft, mandatory_2fa_roles: toggle(draft.mandatory_2fa_roles, r) })}
                />
              );
            })}
          </div>
          <p className="text-xs text-[#8D9AB5]">
            {data.app_roles.join(', ')} sign in to the mobile app, which has no authenticator step yet, so they cannot be required to use 2FA.
          </p>
          {newly2fa.length > 0 && (
            <p className="text-sm text-amber-200 flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
              {newly2fa.join(', ')} will be asked to scan a QR code at their next login. Tell them first, and make sure each has an authenticator app on their phone.
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="bg-[#111A2E] border-border/60">
        <CardHeader><CardTitle className="text-lg">Short sessions</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-[#8D9AB5]">
            A sign-in for these roles ends after a fixed number of hours and cannot be extended; they sign in again. Everyone else stays signed in for up to 7 days.
          </p>
          <div className="flex flex-wrap gap-2">
            {data.roles.map((r) => (
              <RoleBox
                key={r}
                role={r}
                checked={r === 'ADMIN' || draft.short_session_roles.includes(r)}
                locked={r === 'ADMIN'}
                note={r === 'ADMIN' ? 'always' : undefined}
                onChange={() => setDraft({ ...draft, short_session_roles: toggle(draft.short_session_roles, r) })}
              />
            ))}
          </div>
          <div className="max-w-[200px]">
            <Input
              label="Session length (hours, 1–24)"
              aria-label="Session length in hours"
              type="number"
              min={1}
              max={24}
              value={String(draft.short_session_hours)}
              onChange={(e) => setDraft({ ...draft, short_session_hours: Number(e.target.value) })}
            />
          </div>
          {shortAppRoles.length > 0 && (
            <p className="text-sm text-amber-200 flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
              {shortAppRoles.join(', ')} use the mobile app: they will be signed out of the app every {draft.short_session_hours} hours.
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="bg-[#111A2E] border-border/60">
        <CardHeader><CardTitle className="text-lg">Who sees full Aadhaar, PAN and bank numbers</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto space-y-3">
          <p className="text-sm text-[#8D9AB5]">
            Everyone else sees them masked (XXXX-XXXX-1234). Each time a full number is shown, it is recorded in the audit log as SENSITIVE_VIEW.
          </p>
          <table className="w-full text-sm">
            <thead className="text-[#8D9AB5] text-left">
              <tr>
                <th className="py-2 pr-4">Role</th>
                {data.sensitive_categories.map((c) => <th key={c} className="py-2 pr-4">{CATEGORY_LABEL[c]}</th>)}
              </tr>
            </thead>
            <tbody>
              {data.roles.map((r) => (
                <tr key={r} className="border-t border-border/40">
                  <td className="py-2 pr-4 font-mono">{r}</td>
                  {data.sensitive_categories.map((c) => (
                    <td key={c} className="py-2 pr-4">
                      <input
                        type="checkbox"
                        aria-label={`${r} sees full ${CATEGORY_LABEL[c]}`}
                        checked={r === 'ADMIN' || draft.sensitive_full_access[c].includes(r)}
                        disabled={r === 'ADMIN'}
                        onChange={() =>
                          setDraft({
                            ...draft,
                            sensitive_full_access: { ...draft.sensitive_full_access, [c]: toggle(draft.sensitive_full_access[c], r) },
                          })
                        }
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card className="bg-[#111A2E] border-border/60">
        <CardContent className="pt-6 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Input
              label="Reason for this change (required)"
              aria-label="Reason for this change"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Management asked for 2FA on Finance"
            />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="bg-transparent" disabled={!changed || save.isPending} onClick={() => setDraft(structuredClone(data.policy))}>
              Undo changes
            </Button>
            <Button disabled={!changed || reason.trim().length < 5 || save.isPending} onClick={() => save.mutate()}>
              <Save className="mr-2 h-4 w-4" /> {save.isPending ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="bg-[#111A2E] border-border/60">
        <CardHeader><CardTitle className="text-lg flex items-center gap-2"><History className="h-4 w-4" /> Change history</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          {!history?.items?.length ? (
            <p className="text-sm text-[#8D9AB5]">No changes yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-[#8D9AB5] text-left">
                <tr><th className="py-2 pr-4">When</th><th className="py-2 pr-4">Who</th><th className="py-2 pr-4">Change</th><th className="py-2 pr-4">Reason</th></tr>
              </thead>
              <tbody>
                {history.items.map((h) => (
                  <tr key={h.id} className="border-t border-border/40 align-top">
                    <td className="py-2 pr-4 whitespace-nowrap">{new Date(h.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</td>
                    <td className="py-2 pr-4">{h.actor?.fullName ?? '—'}</td>
                    <td className="py-2 pr-4 space-y-1">
                      {(h.metadata?.fields ?? Object.keys(h.after ?? {})).map((f) => (
                        <div key={f}>
                          <span className="text-[#8D9AB5]">{FIELD_LABEL[f] ?? f}:</span> {show(h.before?.[f])} → {show(h.after?.[f])}
                        </div>
                      ))}
                    </td>
                    <td className="py-2 pr-4">{h.metadata?.reason ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
