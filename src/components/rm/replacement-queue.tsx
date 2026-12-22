'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { RefreshCcw } from 'lucide-react';
import { api } from '@/lib/api/client';
import { Button } from '@/components/ui/button';

interface Replacement {
  id: string;
  status: string;
  reason: string;
  preferred_date: string | null;
  raised_at: string;
  client_name: string | null;
  staff_name: string | null;
  staff_code: string | null;
  rm_name: string | null;
  staff_request_no: string | null;
}

function when(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

/**
 * Families' requests to replace a staff member (QA R11 / WP1.9). Until now the
 * app saved them but no office screen listed them. The RM either turns one
 * into a staff request (same kind of staff, same terms) or closes it with a
 * note the family sees.
 */
export function ReplacementQueue() {
  const router = useRouter();
  const qc = useQueryClient();
  const [closing, setClosing] = useState<string | null>(null);
  const [note, setNote] = useState('');

  const { data } = useQuery({
    queryKey: ['rm-replacements'],
    queryFn: () => api.listReplacements('UNDER_RM_REVIEW'),
    refetchInterval: 60_000,
  });
  const items: Replacement[] = data?.items ?? [];

  const convert = useMutation({
    mutationFn: (id: string) => api.convertReplacement(id),
    onSuccess: (res: { id?: string; request_no?: string }) => {
      toast.success(`Staff request ${res?.request_no ?? ''} created`);
      qc.invalidateQueries({ queryKey: ['rm-replacements'] });
      qc.invalidateQueries({ queryKey: ['staff-requests'] });
      if (res?.id) router.push(`/rm/requests/${res.id}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const reject = useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) => api.rejectReplacement(id, text),
    onSuccess: () => {
      toast.success('Closed — the family has been told');
      setClosing(null);
      setNote('');
      qc.invalidateQueries({ queryKey: ['rm-replacements'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (items.length === 0) return null;

  return (
    <section className="glass-card space-y-3 rounded-lg border border-amber-500/30 p-4">
      <div className="flex items-center gap-2">
        <RefreshCcw className="h-4 w-4 text-amber-300" />
        <h2 className="text-sm font-bold">Replacement requests from families ({items.length})</h2>
      </div>
      {items.map((r) => (
        <div key={r.id} className="rounded-md border border-white/10 bg-card/30 p-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold">
                {r.client_name ?? 'Family'} wants {r.staff_name ?? 'their staff member'} replaced
                {r.staff_code ? <span className="ml-1 font-mono text-xs text-muted-foreground">({r.staff_code})</span> : null}
              </p>
              <p className="mt-1 text-sm text-secondary-foreground">“{r.reason}”</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Raised {when(r.raised_at)}
                {r.preferred_date ? ` · wanted by ${r.preferred_date}` : ''}
                {r.rm_name ? ` · ${r.rm_name}` : ' · No RM'}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button
                size="sm"
                disabled={convert.isPending}
                onClick={() => convert.mutate(r.id)}
              >
                Find a replacement
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setClosing(closing === r.id ? null : r.id);
                  setNote('');
                }}
              >
                Close
              </Button>
            </div>
          </div>
          {closing === r.id && (
            <div className="mt-3 space-y-2">
              <label className="block text-xs font-semibold" htmlFor={`close-${r.id}`}>
                Note for the family (they will see it)
              </label>
              <textarea
                id={`close-${r.id}`}
                className="w-full rounded-md border border-white/15 bg-transparent p-2 text-sm"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Spoke to you on the phone; the staff member will stay"
              />
              <Button
                size="sm"
                variant="outline"
                disabled={note.trim().length < 5 || reject.isPending}
                onClick={() => reject.mutate({ id: r.id, text: note.trim() })}
              >
                Close request
              </Button>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
