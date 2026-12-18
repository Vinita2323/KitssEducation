import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { authService } from '../../services/authService';
import { useAuth } from '../../context/AuthContext';
export function EmailChangeForm() {
  const [newEmail, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [challengeId, setChallenge] = useState(''),
    [otp, setOtp] = useState(''),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [error, setError] = useState('');
  const {
    logout
  } = useAuth();
  const navigate = useNavigate();
  const submit = async e => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (!challengeId) {
        const result = await authService.requestEmailChange({
          newEmail,
          currentPassword: password
        });
        setChallenge(result.challengeId);
        setPassword('');
        setMessage(result.message);
      } else {
        await authService.confirmEmailChange({
          challengeId,
          otp
        });
        await logout();
        navigate('/login');
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return <form onSubmit={submit} className="bg-white border border-[#E6E8EC] rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
    <div>
      <h2 className="text-sm sm:text-base font-bold text-[#0A1D3F]">Change email securely</h2>
      <p className="text-xs text-[#667085] mt-1">Confirm your password, then enter the code sent to the new email. Confirmation signs out existing sessions.</p>
    </div>
    {error && <p role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">{error}</p>}
    {message && <p role="status" className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">{message}</p>}
    {!challengeId ? <div className="space-y-3">
      <label className="block text-xs font-bold text-[#0A1D3F]">New email<input aria-label="New email" type="email" required value={newEmail} onChange={e => setEmail(e.target.value)} className="mt-1 block w-full bg-[#F7F8FA] border border-[#E6E8EC] px-3 py-2.5 rounded-xl text-xs sm:text-sm text-[#0A1D3F] focus:outline-none focus:border-[#0A1D3F]" /></label>
      <label className="block text-xs font-bold text-[#0A1D3F]">Current password<input aria-label="Email change password" type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} className="mt-1 block w-full bg-[#F7F8FA] border border-[#E6E8EC] px-3 py-2.5 rounded-xl text-xs sm:text-sm text-[#0A1D3F] focus:outline-none focus:border-[#0A1D3F]" /></label>
    </div> : <label className="block text-xs font-bold text-[#0A1D3F]">Confirmation code<input aria-label="Email confirmation code" inputMode="numeric" pattern="[0-9]{6}" required value={otp} onChange={e => setOtp(e.target.value)} className="mt-1 block w-full bg-[#F7F8FA] border border-[#E6E8EC] px-3 py-2.5 rounded-xl text-xs sm:text-sm text-[#0A1D3F] focus:outline-none focus:border-[#0A1D3F]" /></label>}
    <div className="flex flex-wrap items-center gap-2 pt-1">
      <button disabled={busy} className="bg-[#0A1D3F] hover:bg-[#133C8B] text-white px-4 py-2.5 rounded-xl text-xs font-bold disabled:opacity-40 transition cursor-pointer">{busy ? 'Please wait...' : challengeId ? 'Confirm email change' : 'Send confirmation code'}</button>
      {challengeId && <button type="button" disabled={busy} onClick={() => {
        setChallenge('');
        setOtp('');
        setMessage('');
      }} className="px-3 py-2 text-xs font-semibold text-[#667085] hover:text-[#0A1D3F] cursor-pointer">Start again</button>}
    </div>
  </form>;
}
