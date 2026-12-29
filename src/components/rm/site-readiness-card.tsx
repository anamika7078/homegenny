'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { api } from '@/lib/api/client';
import { cn } from '@/lib/utils/cn';

/**
 * Before "care tasks only while checked in at the house" is switched on
 * (CARE_ROUTINES_PLAN.md R7): homes whose caregiver would be blocked because the
 * saved home pin is missing or wrong. Collapsed when every home is fine.
 */
const LABEL: Record<string, { text: string; cls: string }> = {
  NO_PIN: { text: 'No home pin', cls: 'text-rose-300' },
  FAR: { text: 'Check-ins far from the pin', cls: 'text-amber-300' },
  NO_CHECKINS: { text: 'No check-ins yet', cls: 'text-muted-foreground' },
  OK: { text: 'OK', cls: 'text-emerald-300' },
};

export function SiteReadinessCard() {
  const [open, setOpen] = useState(false);
  const { data } = useQuery({ queryKey: ['care-site-readiness'], queryFn: () => api.getSiteReadiness(), staleTime: 5 * 60_000 });
  if (!data) return null;
  const problems = (data.items ?? []).filter((i: any) => i.status === 'NO_PIN' || i.status === 'FAR');
  return (
    <div className={cn('rounded-xl border p-4 text-sm', problems.length ? 'border-amber-500/30 bg-amber-500/5' : 'border-white/10 bg-card/40')}>
      <button type="button" className="flex w-full items-center justify-between gap-2 text-left" onClick={() => setOpen((x) => !x)} aria-expanded={open}>
        <span className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-sky-300" />
          <span className="font-semibold">Home pins for &quot;tasks only at the house&quot;</span>
          <span className="text-xs text-muted-foreground">({data.switch_on ? 'switch is ON' : 'switch is off'})</span>
        </span>
        <span className={cn('text-xs', problems.length ? 'text-amber-300' : 'text-emerald-300')}>
          {problems.length ? `${problems.length} home(s) to fix` : 'All homes ready'} · {open ? 'hide' : 'show'}
        </span>
      </button>
      {open && (
        <div className="mt-3 divide-y divide-white/5">
          <p className="pb-2 text-xs text-muted-foreground">
            When the switch is on, a caregiver can tick tasks only while checked in within {data.far_meters} m of the saved home pin. Fix the pins below first.
          </p>
          {(data.items ?? []).map((i: any) => (
            <div key={i.placement_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
              <div className="min-w-0">
                <Link href={`/rm/care/${i.placement_id}`} className="font-semibold hover:underline">{i.client?.name}</Link>
                <span className="ml-2 text-muted-foreground">{i.staff_name}</span>
                {i.what_to_do && <p className="text-muted-foreground">{i.what_to_do}</p>}
              </div>
              <span className={LABEL[i.status]?.cls}>
                {LABEL[i.status]?.text ?? i.status}
                {i.median_distance_m !== null && i.median_distance_m !== undefined ? ` · usually ${i.median_distance_m} m away` : ''}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
