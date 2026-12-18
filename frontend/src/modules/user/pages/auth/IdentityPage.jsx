import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { authService } from '../../services/authService';
const INVITE_KEY = 'kitss_staff_invite';
function readInvite(hash) {
  const raw = hash ? hash.slice(1) : (() => { try { return sessionStorage.getItem(INVITE_KEY) || ''; } catch { return ''; } })();
  return raw ? raw.split('.') : [];
}

export function IdentityPage({ invitation = false, verify = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [invite] = useState(() => invitation ? readInvite(location.hash) : []);
  React.useEffect(() => {
    if (invitation && location.hash) {
      try { sessionStorage.setItem(INVITE_KEY, location.hash.slice(1)); } catch { /* ignore storage errors */ }
    }
    if (location.hash) window.history.replaceState(null, '', location.pathname);
  }, [invitation, location.hash, location.pathname]);
  const [challengeId, setChallengeId] = useState(location.state?.challengeId ?? '');
  const [mode, setMode] = useState(verify ? 'verify' : 'create');
  const [email, setEmail] = useState(location.state?.email ?? '');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const missingInvite = invitation && mode === 'create' && (!invite[0] || !invite[1]);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      if (mode === 'verify') {
        const result = await authService.activate({ challengeId, otp });
        setOtp(''); navigate(result.user.roles?.some(role => ['admin', 'super_admin'].includes(role)) || invitation || location.state?.staff ? '/admin/login' : '/login', { state: { userId: result.user.email } });
      } else {
        const result = invitation ? await authService.acceptInvitation({ challengeId: invite[0] ?? '', token: invite[1] ?? '', newPassword: password }) : await authService.createAccount({ name, email, password });
        if (invitation) {
          try { sessionStorage.removeItem(INVITE_KEY); } catch { /* ignore storage errors */ }
          if (result.email) setEmail(result.email);
        }
        setChallengeId(result.challengeId); setPassword(''); setMode('verify'); setMessage(result.message);
      }
    } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  }
  async function resend() {
    setBusy(true); setError('');
    try { const result = await authService.resend(email, challengeId); setChallengeId(result.challengeId); setMessage(result.message); }
    catch (failure) { setError(failure.message); } finally { setBusy(false); }
  }
  const input = 'w-full p-2.5 bg-[#F7F8FA] border border-[#E6E8EC] rounded-xl text-sm';
  return <div className="bg-white p-6 sm:p-8 rounded-2xl border border-[#E6E8EC] shadow-sm max-w-md mx-auto space-y-4">
    <div className="flex justify-center">
      <img src="/KitssLogo.png" alt="KITSS Education" className="h-11 w-auto object-contain" />
    </div>
    <h2 className="text-xl font-bold text-[#0A1D3F] text-center">{mode === 'verify' ? 'Verify your email' : invitation ? 'Accept staff invitation' : 'Create student account'}</h2>
    <p className="text-xs text-[#667085]">{mode === 'verify' ? (invitation ? 'Step 2 of 2: Enter the 6-digit verification code sent to your staff email.' : 'Enter the email code. Verification grants no paid access.') : invitation ? 'Step 1 of 2: Choose your staff password. We will send a 6-digit confirmation code to your email next.' : 'Use a password of 6 to 128 characters. Email verification is required.'}</p>
    {missingInvite && <p role="alert" className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 font-medium">This invitation link is incomplete or expired. Ask your administrator to resend the invitation email.</p>}
    {message && <p role="status" className="text-sm text-emerald-700 font-medium">{message}</p>}
    {error && (
      <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-medium space-y-1">
        <p>{error}</p>
        {(error.toLowerCase().includes('sign in') || error.toLowerCase().includes('already registered') || error.toLowerCase().includes('already verified')) && (
          <Link
            to={invitation || location.state?.staff ? '/admin/login' : '/login'}
            state={{ userId: email }}
            className="inline-flex items-center gap-1 font-bold text-[#FF8A00] hover:underline mt-1"
          >
            <span>Proceed to Sign In &rarr;</span>
          </Link>
        )}
      </div>
    )}
    <form onSubmit={submit} className="space-y-3">
      {mode === 'create' && !invitation && <label className="block text-xs">Full name<input className={input} value={name} onChange={e => setName(e.target.value)} required maxLength={100} autoComplete="name" /></label>}
      {(!invitation || mode === 'verify') && <label className="block text-xs">Email<input type="email" className={input} value={email} onChange={e => setEmail(e.target.value)} required={mode === 'create'} autoComplete="email" /></label>}
      {mode === 'verify' ? <label className="block text-xs">Email OTP<input className={input} value={otp} onChange={e => setOtp(e.target.value)} pattern="[0-9]{6}" maxLength={6} inputMode="numeric" autoComplete="one-time-code" required /></label> : <label className="block text-xs">Password<input type="password" className={input} value={password} onChange={e => setPassword(e.target.value)} minLength={6} maxLength={128} required autoComplete="new-password" /></label>}
      <button disabled={busy || missingInvite} className="w-full bg-[#0A1D3F] text-white rounded-xl p-3 disabled:opacity-50">{busy ? 'Please wait…' : mode === 'verify' ? 'Verify email' : invitation ? 'Set password' : 'Create account'}</button>
    </form>
    {mode === 'verify' && <button disabled={busy || !email} onClick={resend} className="text-xs text-[#FF8A00]">Resend code (60-second cooldown)</button>}
    <Link to={invitation || location.state?.staff ? '/admin/login' : '/login'} className="block text-center text-xs font-semibold text-[#FF8A00] hover:underline pt-1">Back to login</Link>
  </div>;
}
