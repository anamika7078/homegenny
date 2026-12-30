"use client";

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { api } from '@/lib/api/client';
import { KeyRound } from 'lucide-react';

interface Row {
  id: string;
  at: string;
  success: boolean;
  fail_reason: string | null;
  ip_address: string | null;
  user_agent: string | null;
  device_id: string | null;
  user: { id: string; full_name: string | null; phone: string | null; role: string | null };
}

const ROLES = ['', 'ADMIN', 'HR', 'FINANCE', 'BM', 'RM', 'TRAINER', 'ASSESSOR', 'SUPPORT', 'STAFF', 'CLIENT'];
const LIMIT = 50;

/** "Chrome on Windows" from a user agent, enough to recognise a device. */
function device(ua: string | null): string {
  if (!ua) return '—';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : /Dart|okhttp/i.test(ua) ? 'App' : 'Other';
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad|iOS/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${browser} on ${os}` : browser;
}

export default function AdminLoginHistoryPage() {
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [result, setResult] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const params = { q: q.trim() || undefined, role: role || undefined, success: result || undefined, from: from || undefined, to: to || undefined, page, limit: LIMIT };

  const { data, isLoading } = useQuery<{ items: Row[]; total: number }>({
    queryKey: ['admin', 'login-history', params],
    queryFn: () => api.getLoginHistory(params),
  });
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / LIMIT));
  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };

  const selectCls = 'h-10 rounded-md border border-border/60 bg-[#0F172A] px-3 text-sm';

  return (
    <div className="page-padding space-y-6 min-h-screen text-[#E8EDF8]">
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
          <KeyRound className="h-7 w-7 text-sky-400" /> Login History
        </h1>
        <p className="text-[#8D9AB5] mt-1 text-sm">Every sign-in and failed sign-in attempt, on the web and in the app, newest first.</p>
      </div>

      <Card className="bg-[#111A2E] border-border/60">
        <CardContent className="pt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Input aria-label="Search name, phone or email" placeholder="Name, phone or email" value={q} onChange={(e) => reset(setQ)(e.target.value)} />
          <select aria-label="Role" className={selectCls} value={role} onChange={(e) => reset(setRole)(e.target.value)}>
            {ROLES.map((r) => <option key={r} value={r}>{r || 'All roles'}</option>)}
          </select>
          <select aria-label="Result" className={selectCls} value={result} onChange={(e) => reset(setResult)(e.target.value)}>
            <option value="">All results</option>
            <option value="true">Signed in</option>
            <option value="false">Failed</option>
          </select>
          <Input aria-label="From date" type="date" value={from} onChange={(e) => reset(setFrom)(e.target.value)} />
          <Input aria-label="To date" type="date" value={to} onChange={(e) => reset(setTo)(e.target.value)} />
        </CardContent>
      </Card>

      <Card className="bg-[#111A2E] border-border/60">
        <CardContent className="pt-6 overflow-x-auto">
          {isLoading ? (
            <p className="text-sm text-[#8D9AB5]">Loading…</p>
          ) : !data?.items.length ? (
            <p className="text-sm text-[#8D9AB5]">No sign-ins match these filters.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-[#8D9AB5] text-left">
                <tr>
                  <th className="py-2 pr-4">When</th>
                  <th className="py-2 pr-4">User</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2 pr-4">Result</th>
                  <th className="py-2 pr-4">Device</th>
                  <th className="py-2 pr-4">IP</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <tr key={r.id} className="border-t border-border/40">
                    <td className="py-2 pr-4 whitespace-nowrap">{new Date(r.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</td>
                    <td className="py-2 pr-4">
                      <div>{r.user.full_name ?? '—'}</div>
                      <div className="text-xs text-[#8D9AB5]">{r.user.phone ?? ''}</div>
                    </td>
                    <td className="py-2 pr-4 font-mono text-xs">{r.user.role ?? '—'}</td>
                    <td className="py-2 pr-4">
                      {r.success ? (
                        <Badge className="bg-emerald-950/60 text-emerald-300 border border-emerald-800/40">Signed in</Badge>
                      ) : (
                        <Badge className="bg-rose-950/60 text-rose-300 border border-rose-800/40">Failed{r.fail_reason ? `: ${r.fail_reason.replace(/_/g, ' ').toLowerCase()}` : ''}</Badge>
                      )}
                    </td>
                    <td className="py-2 pr-4" title={r.user_agent ?? ''}>{device(r.user_agent)}</td>
                    <td className="py-2 pr-4 font-mono text-xs">{r.ip_address ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="flex items-center justify-between mt-4 text-sm text-[#8D9AB5]">
            <span>{data?.total ?? 0} sign-in{data?.total === 1 ? '' : 's'}</span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" className="bg-transparent" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <span>Page {page} of {pages}</span>
              <Button size="sm" variant="outline" className="bg-transparent" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
