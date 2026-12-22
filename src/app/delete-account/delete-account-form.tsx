'use client';

import { useState } from 'react';
import { BASE_URL } from '@/lib/api/client';
import { Button } from '@/components/ui/button';

/** Plain fetch, not the signed-in API client: this page has no login, and a wrong code must not send anyone to the login page. */
async function post(path: string, body: Record<string, unknown>) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    let m = json?.message;
    if (m && typeof m === 'object' && !Array.isArray(m)) m = m.message;
    if (Array.isArray(m)) m = m[0];
    throw new Error(res.status === 429 ? 'Too many tries. Please wait a minute and try again.' : typeof m === 'string' ? m : 'Something went wrong. Please try again.');
  }
  return json?.data ?? json;
}

export function DeleteAccountForm() {
  const [step, setStep] = useState<'phone' | 'otp' | 'done'>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const digits = phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');

  const sendCode = async () => {
    setError('');
    if (!/^\d{10}$/.test(digits)) return setError('Enter your 10-digit mobile number.');
    setBusy(true);
    try {
      await post('/auth/otp/send', { phone: digits });
      setStep('otp');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    setError('');
    if (!/^\d{6}$/.test(otp.trim())) return setError('Enter the 6-digit code.');
    setBusy(true);
    try {
      const r = await post('/account-deletion/request', { phone: digits, otp: otp.trim(), reason: reason.trim() || undefined });
      setDone(r?.message || 'Your request has been received.');
      setStep('done');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const field = 'w-full rounded-lg border border-white/10 bg-background/60 px-3 py-2.5 text-white placeholder:text-slate-500';

  if (step === 'done') {
    return <div className="rounded-xl border border-green-500/30 bg-green-500/5 p-4 text-green-200">{done}</div>;
  }

  return (
    <div className="space-y-4 rounded-xl border border-white/10 bg-white/5 p-5">
      <label className="block">
        <span className="text-sm text-slate-300">Mobile number of the account</span>
        <input
          className={`${field} mt-1`}
          inputMode="numeric"
          autoComplete="tel"
          placeholder="10-digit number"
          value={phone}
          disabled={step === 'otp'}
          onChange={(e) => setPhone(e.target.value)}
        />
      </label>

      {step === 'otp' && (
        <>
          <label className="block">
            <span className="text-sm text-slate-300">Code sent to {digits}</span>
            <input className={`${field} mt-1`} inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit code" value={otp} onChange={(e) => setOtp(e.target.value)} />
          </label>
          <label className="block">
            <span className="text-sm text-slate-300">Why are you leaving? (optional)</span>
            <textarea className={`${field} mt-1`} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
        </>
      )}

      {error && <p className="text-sm text-red-300" role="alert">{error}</p>}

      <div className="flex flex-wrap gap-2">
        {step === 'phone' ? (
          <Button onClick={sendCode} disabled={busy}>{busy ? 'Sending…' : 'Send code'}</Button>
        ) : (
          <>
            <Button variant="danger" onClick={submit} disabled={busy}>{busy ? 'Sending…' : 'Request deletion'}</Button>
            <Button variant="ghost" onClick={() => { setStep('phone'); setOtp(''); setError(''); }} disabled={busy}>Change number</Button>
          </>
        )}
      </div>
    </div>
  );
}
