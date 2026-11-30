import { AdminField, AdminInput } from './AdminFields';
import { PermissionSelector } from './PermissionSelector';
import { StaffReauthDialog } from './StaffReauthDialog';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../../user/context/AuthContext';
import { authService } from '../../user/services/authService';

export function StaffInvitations({ target, onClearTarget, onChanged }) {
  const { can, user } = useAuth();
  const [name, setName] = useState(''), [email, setEmail] = useState('');
  const [permissions, setPermissions] = useState([]), [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('');
  const [pendingAction, setPendingAction] = useState(null);
  // Reviewing a pending account prefills the form so the invitation can be resent or revoked.
  useEffect(() => { if (target) { setName(target.name); setEmail(target.email); setPermissions(target.permissions ?? []); setPending({ id: target.id, email: target.email.trim().toLowerCase() }); setMessage(''); setError(''); } }, [target]);
  if (!can('accounts.roles.manage')) return null;
  const reset = () => { setName(''); setEmail(''); setPermissions([]); setPending(null); setMessage(''); setError(''); onClearTarget?.(); };
  const matchingPending = pending && pending.email === email.trim().toLowerCase() ? pending : null;
  async function sendInvite() {
    setMessage(''); setError('');
    if (!permissions.length) { setError('Choose at least one role so this person can do something after signing in.'); return; }
    setBusy(true);
    try { const result = await authService.invite({ name, email, permissions }); setPending({ id: result.id, email: email.trim().toLowerCase() }); setMessage(result.message); onChanged?.(); }
    catch (err) {
      if (err.code === 'REAUTH_REQUIRED') { setPendingAction(() => sendInvite); return; }
      setError(err.message);
    } finally { setBusy(false); }
  }
  function submit(event) { event.preventDefault(); sendInvite(); }
  async function revoke(id = matchingPending?.id) {
    if (!id) return;
    setBusy(true); setMessage(''); setError('');
    try { const result = await authService.revokeInvitation(id); setPending(null); setName(''); setEmail(''); setPermissions([]); onClearTarget?.(); setMessage(result.message); onChanged?.(); }
    catch (err) {
      if (err.code === 'REAUTH_REQUIRED') { setPendingAction(() => () => revoke(id)); return; }
      setError(err.message);
    } finally { setBusy(false); }
  }
  return <section aria-label="Staff invitations" className="admin-card p-5 text-sm space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><h2 className="admin-card-title">Invite staff</h2>
        <p className="text-xs text-[#667085] mt-1">They receive a link to set a password and verify their email. Invitations can be resent after one minute.</p></div>
      {(name || email || permissions.length > 0 || pending) && <button type="button" disabled={busy} onClick={reset} className="admin-btn admin-btn-ghost admin-btn-sm">Clear form</button>}
    </div>
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <AdminField help="" className="block">Staff name<AdminInput className="block w-full border p-2 rounded-lg" value={name} onChange={e => setName(e.target.value)} maxLength={100} required /></AdminField>
        <AdminField help="" className="block">Staff email<AdminInput type="email" className="block w-full border p-2 rounded-lg" value={email} onChange={e => setEmail(e.target.value)} required /></AdminField>
      </div>
      <PermissionSelector available={user.permissions} value={permissions} onChange={setPermissions} disabled={busy} />
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {matchingPending && <p className="text-xs text-[#53647c] break-all">Invitation pending for {matchingPending.email}.</p>}
      <div className="flex flex-wrap gap-3"><button disabled={busy} className="admin-btn admin-btn-primary">{matchingPending ? 'Resend invitation' : 'Send invitation'}</button>
        {matchingPending && <button type="button" disabled={busy} onClick={() => revoke(matchingPending.id)} className="admin-btn admin-btn-danger">Revoke invitation</button>}</div>
    </form>
    {message && <p role="status">{message}</p>}
    <StaffReauthDialog open={Boolean(pendingAction)} onClose={() => setPendingAction(null)} onConfirmed={() => { const next = pendingAction; setPendingAction(null); return next?.(); }} />
  </section>;
}
