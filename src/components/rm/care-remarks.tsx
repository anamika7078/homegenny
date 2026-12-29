'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { MessageSquarePlus, Pencil, Trash2 } from 'lucide-react';
import { api } from '@/lib/api/client';
import { useAuthStore } from '@/lib/store/auth.store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * Remarks under one care plan item (CARE_ROUTINES_PLAN.md R3). The family and
 * the office write them; caregivers only read them (in the app) and mark them
 * read, which shows here as "Read by …". Each author edits or deletes their own;
 * Admin may delete any.
 */

export type Remark = {
  id: string; text: string; author_label: string; author_role: string; created_at: string; edited: boolean; mine: boolean;
  read_by?: { staff_name: string; at: string }[];
};

const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });

export function RemarksThread({ placementId, itemType, itemId, remarks, onChanged }: {
  placementId: string;
  itemType: 'MEDICATION' | 'VITAL' | 'ACTIVITY';
  itemId: string;
  remarks: Remark[];
  onChanged: () => void;
}) {
  const isAdmin = useAuthStore((s) => s.user?.role) === 'ADMIN';
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      onChanged();
      return true;
    } catch (e) {
      toast.error((e as Error).message || 'Could not save');
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-1 space-y-1 pl-3">
      {remarks.map((r) => (
        <div key={r.id} className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-xs">
          {editId === r.id ? (
            <div className="flex gap-1">
              <Input aria-label="Edit remark" value={editText} maxLength={500} onChange={(e) => setEditText(e.target.value)} className="h-8" />
              <Button size="sm" className="h-8" disabled={busy || !editText.trim()} onClick={async () => { if (await run(() => api.editCareRemark(r.id, editText.trim()), 'Remark changed')) setEditId(null); }}>Save</Button>
              <Button size="sm" variant="outline" className="h-8" onClick={() => setEditId(null)}>Cancel</Button>
            </div>
          ) : (
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="whitespace-pre-wrap">{r.text}</p>
                <p className="text-[10px] text-muted-foreground">
                  {r.author_label} · {when(r.created_at)}{r.edited ? ' · edited' : ''}
                  {(r.read_by ?? []).length > 0
                    ? <span className="text-emerald-300"> · Read by {r.read_by!.map((x) => x.staff_name).join(', ')}</span>
                    : <span className="text-amber-300"> · Not read yet</span>}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                {r.mine && (
                  <button type="button" aria-label="Edit remark" className="text-muted-foreground hover:text-foreground" onClick={() => { setEditId(r.id); setEditText(r.text); }}>
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                )}
                {(r.mine || isAdmin) && (
                  <button
                    type="button"
                    aria-label="Delete remark"
                    className="text-rose-300 hover:text-rose-200"
                    onClick={() => { if (window.confirm('Delete this remark? The caregiver will no longer see it.')) run(() => api.deleteCareRemark(r.id), 'Remark deleted'); }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      ))}
      {adding ? (
        <div className="flex gap-1">
          <Input aria-label="New remark" value={text} maxLength={500} autoFocus onChange={(e) => setText(e.target.value)} placeholder="e.g. Give with warm water" className="h-8" />
          <Button
            size="sm"
            className="h-8"
            disabled={busy || !text.trim()}
            onClick={async () => { if (await run(() => api.addCareRemark(placementId, itemType, itemId, text.trim()), 'Remark added — the caregiver is told')) { setText(''); setAdding(false); } }}
          >
            Add
          </Button>
          <Button size="sm" variant="outline" className="h-8" onClick={() => { setAdding(false); setText(''); }}>Cancel</Button>
        </div>
      ) : (
        <button type="button" className="inline-flex items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200" onClick={() => setAdding(true)}>
          <MessageSquarePlus className="h-3.5 w-3.5" /> Add remark
        </button>
      )}
    </div>
  );
}
