'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Pill } from 'lucide-react';
import { api } from '@/lib/api/client';

interface Alert {
  task_id: string;
  placement_id: string;
  date: string;
  time: string;
  title: string;
  staff_name: string | null;
  client_name: string | null;
}

/**
 * Missed medicine doses from today and yesterday that nobody has reviewed yet.
 * Shown only when there are some. One household → straight to it; several →
 * the Daily Care list.
 */
export function CareAlertsBanner() {
  const { data } = useQuery({ queryKey: ['care-alerts'], queryFn: () => api.getCareAlerts(), refetchInterval: 60_000, retry: false });
  const items: Alert[] = data?.items ?? [];
  if (!items.length) return null;
  const households = new Set(items.map((i) => i.placement_id));
  const href = households.size === 1 ? `/rm/care/${items[0].placement_id}` : '/rm/care';
  return (
    <Link href={href} className="mb-4 flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 hover:bg-rose-500/15">
      <Pill className="mt-0.5 h-5 w-5 flex-shrink-0 text-rose-400" />
      <div className="min-w-0 text-sm">
        <p className="font-semibold text-rose-300">
          {items.length} missed medicine dose{items.length === 1 ? '' : 's'} · {households.size} household{households.size === 1 ? '' : 's'}
        </p>
        {items.slice(0, 3).map((i) => (
          <p key={i.task_id} className="truncate text-rose-200/80">
            {i.date.slice(5)} {i.time} · {i.title} · {i.client_name ?? 'client'} ({i.staff_name ?? 'staff'})
          </p>
        ))}
        {items.length > 3 && <p className="text-rose-200/60">and {items.length - 3} more</p>}
      </div>
    </Link>
  );
}
