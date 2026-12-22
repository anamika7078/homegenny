'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api/client';

interface LegalDoc { type: string; version: number; title: string; updated_at: string; body_html: string }

/**
 * The public Terms & Conditions / Privacy Policy page. The text comes from the
 * API (Admin → Terms & Consent publishes new versions), so the website, the
 * app and what people agreed to are always the same version.
 */
export function LegalDocumentPage({ type }: { type: 'client-terms' | 'staff-terms' | 'privacy' }) {
  const q = useQuery({ queryKey: ['legal', type], queryFn: () => api.getLegalDocument(type) as Promise<LegalDoc> });
  const doc = q.data;
  const tabs = [
    { key: 'client-terms', href: '/terms', label: 'Terms for Clients' },
    { key: 'staff-terms', href: '/terms/staff', label: 'Terms for Staff' },
    { key: 'privacy', href: '/privacy', label: 'Privacy Policy' },
  ];
  return (
    <main className="min-h-screen bg-white text-slate-800">
      <div className="mx-auto max-w-3xl px-5 py-10">
        <div className="mb-8 flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <span className="text-lg font-bold text-[#FF5A1F]">HomeGenny</span>
          <nav className="flex flex-wrap gap-3 text-sm">
            {tabs.map((t) => (
              <Link key={t.key} href={t.href}
                className={t.key === type ? 'font-semibold text-[#FF5A1F]' : 'font-medium text-slate-600 hover:text-[#FF5A1F]'}>{t.label}</Link>
            ))}
          </nav>
        </div>
        {q.isLoading && <p className="text-slate-500">Loading…</p>}
        {q.isError && <p className="text-rose-600">This page could not be loaded. Please try again in a moment.</p>}
        {doc && (
          <article>
            <h1 className="text-3xl font-bold text-slate-900">{doc.title}</h1>
            <p className="mt-1 text-sm text-slate-500">Version {doc.version} · last updated {new Date(`${doc.updated_at}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
            <div
              className="legal-body mt-6 space-y-4 leading-relaxed [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-slate-900 [&_h3]:mt-6 [&_h3]:font-semibold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6 [&_strong]:text-slate-900"
              // Server-rendered from Admin-published markdown; the server escapes the text.
              dangerouslySetInnerHTML={{ __html: doc.body_html }}
            />
          </article>
        )}
      </div>
    </main>
  );
}
