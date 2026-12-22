'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { ImageIcon, MapPinOff, Video } from 'lucide-react';
import { api } from '@/lib/api/client';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { cn } from '@/lib/utils/cn';

export interface ProofFile {
  id: string;
  kind: 'PHOTO' | 'VIDEO';
  tag: string | null;
  captured_at: string | null;
  received_at: string;
  distance_m: number | null;
  gps: boolean;
  gps_mismatch: boolean;
  /** The camera's own time (EXIF). Absent: the app could not prove when it was taken (WP2.3). */
  camera_time?: string | null;
}
interface ProofGroup {
  task: { id: string; title: string; type?: string; time?: string; status?: string; flags?: string[]; removed?: boolean } | null;
  files: ProofFile[];
}
interface GalleryResponse { from: string; to: string; total: number; days: { date: string; groups: ProofGroup[] }[] }

const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const hhmm = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false }) : '—';
const tc = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

const FLAG_TEXT: Record<string, string> = {
  GPS_MISMATCH: 'GPS mismatch',
  OUTSIDE_WINDOW: 'Outside time window',
  NO_CAMERA_TIME: 'No camera time',
  LATE: 'Late',
  PARTIAL_PROOF: 'Partial proof',
  MISSED: 'Missed',
  SKIPPED: 'Skipped',
};
const STATUS_TEXT: Record<string, string> = {
  DONE: 'text-emerald-300',
  PENDING: 'text-muted-foreground',
  MISSED: 'text-rose-300',
  SKIPPED: 'text-amber-300',
};

/** Files are private: fetched with the RM's token and shown from a local object URL. */
function useFileUrl(id: string | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return;
    let u: string | null = null;
    let live = true;
    api.getCareFile(id).then((b) => { u = URL.createObjectURL(b); if (live) setUrl(u); }).catch(() => live && setUrl(null));
    return () => { live = false; if (u) URL.revokeObjectURL(u); };
  }, [id]);
  return url;
}

export function Thumb({ f, onOpen }: { f: ProofFile; onOpen: () => void }) {
  const url = useFileUrl(f.kind === 'PHOTO' ? f.id : null);
  return (
    <button type="button" onClick={onOpen} className="group w-28 text-left" aria-label={`Open ${f.tag ? tc(f.tag) : 'photo'} taken at ${hhmm(f.captured_at ?? f.received_at)}`}>
      <div className="relative h-28 w-28 overflow-hidden rounded-lg border border-white/10 bg-white/5">
        {f.kind === 'VIDEO' ? (
          <span className="flex h-full w-full items-center justify-center"><Video className="h-6 w-6 text-muted-foreground" /></span>
        ) : url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="h-full w-full object-cover transition-transform group-hover:scale-105" />
        ) : (
          <span className="flex h-full w-full items-center justify-center"><ImageIcon className="h-5 w-5 text-muted-foreground" /></span>
        )}
        {f.kind === 'PHOTO' && f.camera_time === null && (
          <span className="absolute bottom-1 left-1 rounded bg-amber-600/90 px-1.5 py-0.5 text-[10px] font-semibold text-white">No camera time</span>
        )}
        {f.gps_mismatch && (
          <span className="absolute left-1 top-1 inline-flex items-center gap-1 rounded bg-rose-600/90 px-1.5 py-0.5 text-[10px] font-semibold text-white">
            <MapPinOff className="h-3 w-3" /> GPS
          </span>
        )}
      </div>
      <p className="mt-1 truncate text-[11px] text-muted-foreground">
        {f.tag ? tc(f.tag) : 'Photo'} · {hhmm(f.captured_at ?? f.received_at)}
      </p>
    </button>
  );
}

export function Viewer({ f, onClose }: { f: ProofFile; onClose: () => void }) {
  const url = useFileUrl(f.id);
  return (
    <Modal open onClose={onClose} title={f.tag ? tc(f.tag) : 'Photo'} className="max-w-3xl">
      <div className="space-y-3">
        <div className="flex max-h-[65vh] items-center justify-center overflow-hidden rounded-lg bg-black/40">
          {!url ? (
            <p className="py-16 text-sm text-muted-foreground">Loading…</p>
          ) : f.kind === 'VIDEO' ? (
            <video src={url} controls className="max-h-[65vh] w-full" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="" className="max-h-[65vh] object-contain" />
          )}
        </div>
        {f.kind === 'PHOTO' && f.camera_time === null && (
          <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            No camera time: the phone could not prove when this photo was taken. It may be an old picture. Check it before approving.
          </p>
        )}
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-5">
          <div><dt className="text-xs text-muted-foreground">Camera time</dt><dd className={cn(f.camera_time === null && 'text-amber-300')}>{f.camera_time === undefined ? '—' : f.camera_time ? hhmm(f.camera_time) : 'none'}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Taken (app)</dt><dd>{hhmm(f.captured_at)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Uploaded</dt><dd>{hhmm(f.received_at)}</dd></div>
          <div>
            <dt className="text-xs text-muted-foreground">From home</dt>
            <dd className={cn(f.gps_mismatch && 'text-rose-300')}>{f.distance_m !== null ? `${f.distance_m} m` : f.gps ? 'home not set' : 'no GPS'}</dd>
          </div>
          <div><dt className="text-xs text-muted-foreground">Type</dt><dd>{f.kind === 'VIDEO' ? 'Video' : 'Photo'}</dd></div>
        </dl>
      </div>
    </Modal>
  );
}

/** Proof photos and videos of one placement, one day at a time, grouped by task. */
export function ProofGallery({ placementId }: { placementId: string }) {
  const [date, setDate] = useState(istToday());
  const [open, setOpen] = useState<ProofFile | null>(null);
  const q = useQuery<GalleryResponse>({
    queryKey: ['care-gallery', placementId, date],
    queryFn: () => api.getCareGallery(placementId, { from: date, to: date }),
  });
  const groups = q.data?.days?.[0]?.groups ?? [];

  return (
    <section className="glass-card rounded-xl p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold">Proof photos{q.data ? ` · ${q.data.total}` : ''}</h2>
        <div className="w-40">
          <Input type="date" aria-label="Day" value={date} max={istToday()} onChange={(e) => setDate(e.target.value)} className="h-9" />
        </div>
      </div>
      {q.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {q.isError && <p className="text-sm text-rose-300">{(q.error as Error).message}</p>}
      {q.data && groups.length === 0 && <p className="text-sm text-muted-foreground">No proof photos on this day.</p>}
      <div className="space-y-4">
        {groups.map((g, i) => (
          <div key={g.task?.id ?? `other-${i}`}>
            <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
              {g.task ? (
                <>
                  {g.task.time && <span className="font-mono text-xs text-muted-foreground">{g.task.time}</span>}
                  <span className={cn(g.task.removed && 'text-muted-foreground line-through')}>{g.task.title}</span>
                  {g.task.status && <span className={cn('text-xs font-semibold', STATUS_TEXT[g.task.status])}>{tc(g.task.status)}</span>}
                  {(g.task.flags ?? []).map((fl) => (
                    <span key={fl} className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[11px] font-medium text-rose-300">{FLAG_TEXT[fl] ?? tc(fl)}</span>
                  ))}
                </>
              ) : (
                <span className="text-muted-foreground">Other photos (daily report, meals)</span>
              )}
            </div>
            <div className="flex flex-wrap gap-3">
              {g.files.map((f) => <Thumb key={f.id} f={f} onOpen={() => setOpen(f)} />)}
            </div>
          </div>
        ))}
      </div>
      {/* Portal: the glass card's backdrop-filter would otherwise trap the fixed overlay inside it. */}
      {open && createPortal(<Viewer f={open} onClose={() => setOpen(null)} />, document.body)}
    </section>
  );
}
