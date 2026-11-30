import React, { useEffect, useRef, useState } from 'react';
import { httpClient } from '../../../../shared/api/httpClient';
import { authenticatedWrite } from '../../services/authService';
import { refundReasonLabel } from '../../../../shared/ui/refundReasons';
import { statusLabel } from '../../../../shared/ui/displayText';

export function RefundRequest({ orderId, productKind, capturedAt, existing, onSubmitted }) {
  const [reason, setReason] = useState('');
  const [evidence, setEvidence] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const key = useRef(crypto.randomUUID());
  const [policy, setPolicy] = useState(null);
  const [reasonCategory, setReasonCategory] = useState('');
  const [submitted, setSubmitted] = useState(existing || null);

  useEffect(() => { setSubmitted(existing || null); }, [existing, orderId]);

  useEffect(() => {
    const c = new AbortController();
    httpClient.request('/me/refund-policy', { signal: c.signal })
      .then(r => setPolicy(r.data))
      .catch(e => { if (!c.signal.aborted) setMessage(e.message); });
    return () => c.abort();
  }, []);

  if (submitted) {
    return (
      <section aria-label="Refund request status" className="p-3.5 bg-[#F8FAFC] border border-[#E6E8EC] rounded-xl space-y-1">
        <h3 className="font-bold text-[#0A1D3F]">
          Refund review: {statusLabel(submitted.status)}
        </h3>
        <p className="text-xs text-[#667085]">
          Refund processing: {statusLabel(submitted.providerStatus)}
          {submitted.reviewReason ? ` — ${submitted.reviewReason}` : ''}
        </p>
      </section>
    );
  }

  const category = productKind ? policy?.policy?.categories?.[productKind] : null;
  const categories = Object.values(policy?.policy?.categories ?? {}).filter(c => c.enabled);
  const availableReasons = productKind
    ? (category?.enabled ? category.reasons : [])
    : [...new Set(categories.flatMap(c => c.reasons))];

  const expiredCourseWindow = Boolean(
    policy?.available &&
    productKind === 'course_plan' &&
    capturedAt &&
    policy.policy?.outsideWindow === 'deny' &&
    (Date.now() - Date.parse(capturedAt)) > (policy.policy.courseWindowDays * 86400000)
  );

  const ineligible = Boolean(
    policy && (
      !policy.available ||
      (productKind && (!category || !category.enabled)) ||
      expiredCourseWindow
    )
  );

  return (
    <form
      className="border border-[#E6E8EC] bg-[#F8FAFC] rounded-xl p-3.5 space-y-2.5"
      onSubmit={async e => {
        e.preventDefault();
        setBusy(true);
        setMessage('');
        try {
          const row = await authenticatedWrite('/me/orders/' + orderId + '/refund-requests', {
            reason,
            reasonCategory,
            evidence,
            idempotencyKey: key.current,
          });
          setSubmitted(row);
          onSubmitted?.(row);
          setMessage('Refund request ' + row.status + '; refund processing ' + row.providerStatus + '. Admin review does not complete a refund.');
        } catch (e) {
          setMessage(e.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3 className="font-bold text-[#0A1D3F]">Request manual refund review</h3>
      {!policy ? (
        <p className="text-xs text-[#667085]">Checking refund eligibility...</p>
      ) : ineligible ? (
        <p className="text-xs text-[#667085]">
          {!policy.available
            ? 'Online refund requests are not available yet. Please contact support for help.'
            : expiredCourseWindow
            ? `Refund requests for this course are only accepted within ${policy.policy.courseWindowDays} days of payment confirmation.`
            : 'Refund requests are not enabled for this product type under the current policy.'}
        </p>
      ) : (
        <>
          <p className="text-xs text-[#667085]">
            {productKind === 'course_plan'
              ? `Course requests: within ${policy.policy.courseWindowDays} days after payment confirmation.`
              : 'Staff review each request before manual refund processing.'}
          </p>
          <label className="block text-xs font-semibold text-[#0A1D3F]">
            Refund reason category
            <select
              aria-label="Refund reason category"
              required
              className="w-full border border-[#E6E8EC] bg-white rounded-lg p-2 mt-1 font-normal"
              value={reasonCategory}
              onChange={e => setReasonCategory(e.target.value)}
            >
              <option value="">Select configured reason</option>
              {availableReasons.map(r => (
                <option key={r} value={r}>{refundReasonLabel(r)}</option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-[#0A1D3F]">
            Reason
            <textarea
              required
              maxLength={2000}
              rows={2}
              className="w-full border border-[#E6E8EC] bg-white rounded-lg p-2 mt-1 font-normal"
              value={reason}
              onChange={e => setReason(e.target.value)}
            />
          </label>
          <label className="block text-xs font-semibold text-[#0A1D3F]">
            Supporting explanation (no sensitive document data)
            <textarea
              maxLength={2000}
              rows={2}
              className="w-full border border-[#E6E8EC] bg-white rounded-lg p-2 mt-1 font-normal"
              value={evidence}
              onChange={e => setEvidence(e.target.value)}
            />
          </label>
          <button
            disabled={busy}
            className="px-3.5 py-2 rounded-lg bg-[#0A1D3F] hover:bg-[#133C8B] text-white font-semibold text-xs disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Submitting...' : 'Submit refund request'}
          </button>
        </>
      )}
      {message && <p role="status" className="text-xs text-red-700 font-medium">{message}</p>}
    </form>
  );
}
