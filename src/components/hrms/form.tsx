'use client';

import React from 'react';
import { cn } from '@/lib/utils/cn';

/** Small form pieces shared by the HRMS screens (same look as the Input component). */
export const fieldCls =
  'w-full h-9 rounded-lg bg-slate-800 border border-slate-700 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent disabled:opacity-60';

export function Label({ children, required }: { children: React.ReactNode; required?: boolean }) {
  return (
    <span className="block text-xs font-medium text-slate-400 mb-1.5">
      {children}
      {required && <span className="text-rose-400"> *</span>}
    </span>
  );
}

export function TextField({ label, required, value, onChange, type = 'text', placeholder, hint, disabled, maxLength }: {
  label: string; required?: boolean; value: string | number | undefined | null; onChange: (v: string) => void;
  type?: string; placeholder?: string; hint?: string; disabled?: boolean; maxLength?: number;
}) {
  return (
    <label className="block">
      <Label required={required}>{label}</Label>
      <input
        aria-label={label}
        className={fieldCls}
        type={type}
        value={value ?? ''}
        placeholder={placeholder}
        disabled={disabled}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <span className="mt-1 block text-[11px] text-slate-500">{hint}</span>}
    </label>
  );
}

export function SelectField({ label, required, value, onChange, options, placeholder = 'Choose…', hint, disabled }: {
  label: string; required?: boolean; value: string | undefined | null; onChange: (v: string) => void;
  options: { value: string; label: string; disabled?: boolean }[]; placeholder?: string; hint?: string; disabled?: boolean;
}) {
  return (
    <label className="block">
      <Label required={required}>{label}</Label>
      <select aria-label={label} className={fieldCls} value={value ?? ''} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>
        ))}
      </select>
      {hint && <span className="mt-1 block text-[11px] text-slate-500">{hint}</span>}
    </label>
  );
}

export function TextArea({ label, required, value, onChange, placeholder, rows = 3 }: {
  label: string; required?: boolean; value: string; onChange: (v: string) => void; placeholder?: string; rows?: number;
}) {
  return (
    <label className="block">
      <Label required={required}>{label}</Label>
      <textarea
        aria-label={label}
        rows={rows}
        className={cn(fieldCls, 'h-auto py-2')}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export function Section({ title, children, action, className }: { title: string; children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-2xl border border-white/10 bg-background/40 p-5 backdrop-blur-xl', className)}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-widest text-secondary-foreground">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <p className="text-[11px] uppercase tracking-widest text-secondary-foreground">{label}</p>
      <p className="text-sm text-white break-words">{value === null || value === undefined || value === '' ? '—' : value}</p>
    </div>
  );
}

export function Pill({ children, tone = 'slate' }: { children: React.ReactNode; tone?: 'slate' | 'green' | 'amber' | 'red' | 'sky' }) {
  const tones = {
    slate: 'bg-white/10 text-secondary-foreground',
    green: 'bg-emerald-500/15 text-emerald-300',
    amber: 'bg-amber-500/15 text-amber-300',
    red: 'bg-red-500/15 text-red-300',
    sky: 'bg-sky-500/15 text-sky-300',
  };
  return <span className={cn('inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold', tones[tone])}>{children}</span>;
}

export const statusTone = (s?: string | null): 'green' | 'amber' | 'red' | 'sky' | 'slate' =>
  ['Active', 'Confirmed'].includes(s ?? '') ? 'green'
    : ['Probation', 'Notice Period', 'On Leave'].includes(s ?? '') ? 'amber'
      : ['Exited', 'Resigned', 'Inactive', 'Suspended'].includes(s ?? '') ? 'red'
        : s === 'On Hold' ? 'sky' : 'slate';
