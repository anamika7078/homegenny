'use client';

import { useQuery } from '@tanstack/react-query';
import { Phone, UserX } from 'lucide-react';
import { api } from '@/lib/api/client';

type NoShow = {
  placement_id: string;
  staff_name: string;
  staff_phone: string;
  client_name: string | null;
  shift_start: string;
  late_min: number;
  late_text: string;
};

/**
 * Staff not checked in today, past their shift start (QA WP2.5). The RM is
 * alerted at 30 minutes and the family at 60; this list lets the RM call at once.
 */
export function NoShowAlert() {
  const { data } = useQuery({ queryKey: ['rm-no-shows'], queryFn: () => api.getRmNoShows(), refetchInterval: 60_000 });
  const items = ((data as any)?.items ?? (data as any)?.data?.items ?? []) as NoShow[];
  if (!items.length) return null;
  return (
    <section className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4">
      <div className="mb-2 flex items-center gap-2">
        <UserX className="h-5 w-5 text-rose-300" />
        <p className="text-sm font-semibold text-rose-200">
          {items.length} staff not checked in today
        </p>
      </div>
      <ul className="divide-y divide-white/5">
        {items.map((n) => (
          <li key={n.placement_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <div className="min-w-0">
              <p className="font-semibold">{n.staff_name}</p>
              <p className="text-xs text-muted-foreground">
                {n.client_name ?? 'Client'} · shift from {n.shift_start} · {n.late_text} late
              </p>
            </div>
            {n.staff_phone && (
              <a
                href={`tel:${n.staff_phone}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/40 px-3 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-500/20"
              >
                <Phone className="h-3.5 w-3.5" /> Call {n.staff_phone}
              </a>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
