import React, { useState } from 'react';
import { AdminField, AdminInput } from './AdminFields';
import { useAuth } from '../../user/context/AuthContext';
import { useDialogFocus } from '../../../shared/ui/useDialogFocus';

/** Inline password confirmation shown when a sensitive staff action exceeds the 15-minute re-auth window. */
export function StaffReauthDialog({ open, onClose, onConfirmed }) {
  const { user, login } = useAuth();
  const ref = useDialogFocus(open, onClose);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const submit = async e => {
    e.preventDefault();
    if (!password) return;
    setBusy(true);
    setError('');
    try {
      const res = await login(user.email, password, false, 'admin');
      if (res?.success) {
        setPassword('');
        await onConfirmed?.();
      }
    } catch (err) {
      setError(err.message || 'Could not confirm your password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-[#0A1D3F]/50 flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="staff-reauth-title" tabIndex={-1} className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-5 space-y-4 text-[#0A1D3F]">
        <div>
          <h3 id="staff-reauth-title" className="text-base font-bold">Confirm your password to continue</h3>
          <p className="text-xs text-[#53647c] mt-1">Changing staff invitations, roles, or account status requires a recent sign-in for {user?.email}.</p>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <AdminField className="block">Password<AdminInput type="password" value={password} onChange={e => setPassword(e.target.value)} required autoComplete="current-password" className="block w-full border rounded-xl p-2" /></AdminField>
          {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
          <div className="flex flex-wrap gap-2 justify-end">
            <button type="button" disabled={busy} className="admin-btn admin-btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" disabled={busy || !password} className="admin-btn admin-btn-primary">{busy ? 'Confirming…' : 'Confirm & continue'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
