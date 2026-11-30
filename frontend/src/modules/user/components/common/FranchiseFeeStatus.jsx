import { statusLabel } from '../../../../shared/ui/displayText';
import React, { useEffect, useState } from 'react';
import { httpClient } from '../../../../shared/api/httpClient';
export function FranchiseFeeStatus() {
  const [state, setState] = useState(null), [error, setError] = useState('');
  useEffect(() => { const c = new AbortController(); httpClient.request('/public/franchise-fees', { signal: c.signal }).then(r => setState(r.data)).catch(e => { if (!c.signal.aborted) setError(e.message); }); return () => c.abort(); }, []);
  return (
    <section
      aria-label="Franchise fee and renewal status"
      className="px-4 py-3 bg-[#F8FAFC] border border-[#E6E8EC] rounded-2xl text-xs text-[#667085] flex flex-wrap items-center justify-between gap-2 break-words"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-bold text-[#0A1D3F]">Franchise Policy:</span>
        {error ? (
          <span role="status" className="text-red-600">{error}</span>
        ) : !state ? (
          <span>Loading fee details...</span>
        ) : (
          <>
            <span className="px-2 py-0.5 rounded-full bg-white border border-[#E2E8F0] font-semibold text-[#0A1D3F]">
              {statusLabel(state.state)}
            </span>
            {['joining', 'renewal'].map(k => state[k] && (
              <span key={k} className="px-2 py-0.5 rounded-full bg-white border border-[#E2E8F0]">
                {k === 'joining' ? 'Joining Fee' : 'Renewal Fee'}:{' '}
                <strong className="text-[#0A1D3F]">
                  {state[k].enabled ? `INR ${(state[k].amountMinor / 100).toFixed(2)}` : 'Not required'}
                </strong>
              </span>
            ))}
          </>
        )}
      </div>
      <p className="text-[11px] text-[#64748B]">
        Approval, agreement acceptance & any required payment complete activation.
      </p>
    </section>
  );
}
