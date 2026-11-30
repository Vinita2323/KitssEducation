import { statusLabel } from '../../../shared/ui/displayText';
import { AdminField, AdminInput, AdminSelect, AdminTextarea } from '../components/AdminFields';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { httpClient } from '../../../shared/api/httpClient';
import { authenticatedWrite } from '../../user/services/authService';
import { useAuth } from '../../user/context/AuthContext';
import { useToast } from '../../user/context/ToastContext';
import { AlertCircle, Inbox, ShieldCheck } from 'lucide-react';
import { AdminCard, AdminEmpty, AdminMeta, AdminPageHeader, AdminStatus } from '../components/AdminUI';

const css = 'block w-full border border-[#E2E8F0] rounded-xl p-2.5 text-sm bg-white focus:outline-none focus:border-[#0A1D3F]';

export function AdminPolicyQueues({ access = false }) {
  const { can } = useAuth();
  const { showSuccess, showError } = useToast();
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [rows, setRows] = useState([]);
  const [policyApproved, setPolicyApproved] = useState(true);
  const [error, setError] = useState('');
  const [reason, setReason] = useState('');
  const [manualIdMode, setManualIdMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [form, setForm] = useState({ kind: 'book', userId: '', resourceId: '', expiresAt: '', reason: '' });
  const [resources, setResources] = useState({ books: [], courses: [] });
  const path = access ? '/admin/access-requests' : '/admin/refund-requests';

  useEffect(() => {
    setStatusFilter('');
    setPage(1);
    setError('');
    setReason('');
  }, [access]);

  useEffect(() => {
    const c = new AbortController();
    const qs = new URLSearchParams({ page: String(page), ...(statusFilter ? { status: statusFilter } : {}) });
    httpClient.request(path + '?' + qs, { signal: c.signal })
      .then(r => {
        setRows(r.data.items || []);
        setTotal(r.data.total || 0);
        if (access && typeof r.data.policyApproved === 'boolean') {
          setPolicyApproved(r.data.policyApproved);
        }
      })
      .catch(e => { if (!c.signal.aborted) setError(e.message); });
    return () => c.abort();
  }, [path, access, version, page, statusFilter]);

  useEffect(() => {
    if (!access) return;
    const c = new AbortController();
    Promise.all([
      httpClient.request('/books?pageSize=100', { signal: c.signal }).catch(() => ({ data: [] })),
      httpClient.request('/coaching/courses?pageSize=100', { signal: c.signal }).catch(() => ({ data: [] })),
    ]).then(([b, co]) => {
      if (!c.signal.aborted) setResources({ books: b.data || [], courses: co.data || [] });
    });
    return () => c.abort();
  }, [access]);

  const choices = form.kind === 'book' ? resources.books : resources.courses;
  const hasPending = rows.some(r => (access ? r.status : r.refundRequest?.status) === 'pending');

  const review = async (row, decision) => {
    const noteText = reason.trim();
    if (!noteText) {
      setError('Select or enter a Review reason before updating this request.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await authenticatedWrite(
        access ? path + '/' + row._id : '/admin/orders/' + row.id + '/refund-request',
        { expectedRevision: row.revision, reason: noteText, [access ? 'decision' : 'status']: decision },
        'PATCH'
      );
      setVersion(v => v + 1);
      setReason('');
      showSuccess(access ? `Access request marked ${decision}.` : `Refund request marked ${decision}.`);
    } catch (e) {
      setError(e.message);
      showError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const submitAccessRequest = async e => {
    e.preventDefault();
    setError('');
    if (!form.userId.trim()) {
      setError('Enter a student email address, User ID, or account reference.');
      return;
    }
    if (!form.resourceId.trim()) {
      setError(`Choose a published ${form.kind} first.`);
      return;
    }
    const parsedExpiry = Date.parse(form.expiresAt);
    if (!form.expiresAt || Number.isNaN(parsedExpiry) || parsedExpiry <= Date.now()) {
      setError('Select a future date and time for Access ends.');
      return;
    }
    setBusy(true);
    try {
      await authenticatedWrite(path, {
        ...form,
        userId: form.userId.trim(),
        resourceId: form.resourceId.trim(),
        expiresAt: new Date(parsedExpiry).toISOString(),
        idempotencyKey: crypto.randomUUID(),
      });
      setForm(f => ({ ...f, userId: '', resourceId: '', reason: '', expiresAt: '' }));
      setManualIdMode(false);
      setVersion(v => v + 1);
      showSuccess('Exceptional access request created.');
    } catch (e) {
      setError(e.message);
      showError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const tabs = access
    ? [['', 'All'], ['pending', 'Pending'], ['issued', 'Issued'], ['rejected', 'Rejected']]
    : [['', 'All'], ['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected']];

  return (
    <section className="space-y-5 text-sm text-[#0A1D3F]">
      <AdminPageHeader
        title={access ? 'Exceptional access requests' : 'Refund review'}
        description={
          access
            ? 'Grant time-bound nonpayment access to published books or courses. Existing order-linked rights are preserved.'
            : 'Approving a refund request logs staff review only. Complete the actual refund in Razorpay and review access separately.'
        }
        actions={
          <Link
            to={access ? '/admin/enrollments' : '/admin/orders'}
            className="admin-btn admin-btn-secondary admin-btn-sm inline-flex items-center gap-1.5"
          >
            <ShieldCheck aria-hidden="true" size={15} />
            <span>{access ? 'Enrollment Review' : 'Orders & Payments'}</span>
          </Link>
        }
      />

      {access && !policyApproved && (
        <div role="status" className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Exceptional access grants are currently disabled</strong> in Payment Settings. Requests can be logged, but cannot be issued until enabled.
            </span>
          </div>
          {can('settings.write') && (
            <Link to="/admin/settings?tab=payments" className="font-bold text-[#0A1D3F] underline">
              Enable in Settings
            </Link>
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {access && can('access.request') && (
        <AdminCard title="New exceptional access request">
          <form onSubmit={submitAccessRequest} className="grid gap-4 sm:grid-cols-2">
            <AdminField>
              Resource kind
              <AdminSelect
                className={css}
                value={form.kind}
                onChange={e => setForm(f => ({ ...f, kind: e.target.value, resourceId: '' }))}
              >
                <option value="book">Book</option>
                <option value="course">Course</option>
              </AdminSelect>
            </AdminField>

            <AdminField help="Accepts email address, public ID, or 24-char user ID.">
              Student email or User ID
              <AdminInput
                required
                className={css}
                placeholder="student@example.com or KITSS user ID"
                value={form.userId}
                onChange={e => setForm(f => ({ ...f, userId: e.target.value }))}
              />
            </AdminField>

            <div>
              {choices.length > 0 && !manualIdMode ? (
                <AdminField
                  help={
                    <button
                      type="button"
                      onClick={() => setManualIdMode(true)}
                      className="text-blue-700 underline text-[11px] cursor-pointer"
                    >
                      Or enter reference ID manually
                    </button>
                  }
                >
                  {form.kind === 'book' ? 'Published book' : 'Published course'}
                  <AdminSelect
                    required
                    aria-label={form.kind === 'book' ? 'Choose book' : 'Choose course'}
                    className={css}
                    value={choices.some(r => r.id === form.resourceId) ? form.resourceId : ''}
                    onChange={e => setForm(f => ({ ...f, resourceId: e.target.value }))}
                  >
                    <option value="">{form.kind === 'book' ? 'Choose a published book' : 'Choose a published course'}</option>
                    {choices.map(r => (
                      <option key={r.id} value={r.id}>{r.title}</option>
                    ))}
                  </AdminSelect>
                </AdminField>
              ) : (
                <AdminField
                  help={
                    choices.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setManualIdMode(false)}
                        className="text-blue-700 underline text-[11px] cursor-pointer"
                      >
                        Choose from published list
                      </button>
                    ) : 'Only published items can receive exceptional access.'
                  }
                >
                  Book or course reference
                  <AdminInput
                    required
                    className={css}
                    placeholder="24-char book or course ID"
                    value={form.resourceId}
                    onChange={e => setForm(f => ({ ...f, resourceId: e.target.value }))}
                  />
                </AdminField>
              )}
            </div>

            <AdminField>
              Access ends
              <AdminInput
                required
                className={css}
                type="datetime-local"
                value={form.expiresAt}
                onChange={e => setForm(f => ({ ...f, expiresAt: e.target.value }))}
              />
            </AdminField>

            <div className="sm:col-span-2">
              <AdminField>
                Reason
                <AdminInput
                  required
                  className={css}
                  placeholder="Why is free exceptional access being requested?"
                  value={form.reason}
                  onChange={e => setForm(f => ({ ...f, reason: e.target.value }))}
                />
              </AdminField>
            </div>

            <div className="sm:col-span-2">
              <button disabled={busy} className="admin-btn admin-btn-primary">
                Request exceptional access
              </button>
            </div>
          </form>
        </AdminCard>
      )}

      <AdminCard
        title={access ? 'Pending and recent requests' : 'Refund requests'}
        actions={
          <div className="flex flex-wrap gap-1.5">
            {tabs.map(([val, label]) => (
              <button
                key={label}
                type="button"
                onClick={() => { setStatusFilter(val); setPage(1); }}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  statusFilter === val
                    ? 'bg-[#0A1D3F] text-white'
                    : 'bg-[#F8FAFC] text-[#53647c] border border-[#E2E8F0]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
        bodyClassName="space-y-4"
      >
        {hasPending && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-[#53647c] mr-1">Quick reasons:</span>
              {(access
                ? ['Temporary complimentary access', 'Support resolution grant', 'Eligibility requirements not met']
                : ['Duplicate charge verified', 'Technical issue confirmed', 'Request rejected per policy']
              ).map(preset => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReason(preset)}
                  className="rounded-full border border-[#cbd6e5] bg-white px-2.5 py-0.5 text-xs text-[#0A1D3F] hover:bg-[#eef4fb] transition cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
            <AdminField
              help="Required for audit logs before approving, issuing, or rejecting a request."
              className="block"
            >
              Review reason
              <AdminTextarea
                className={css}
                rows={2}
                placeholder="Enter review reason (required)..."
                value={reason}
                onChange={e => setReason(e.target.value)}
                maxLength={2000}
              />
            </AdminField>
          </div>
        )}

        <div className="admin-list">
          {rows.map(row => {
            const state = access ? row.status : row.refundRequest?.status;
            const isPending = state === 'pending';
            return (
              <article key={row.id ?? row._id} className="admin-list-item break-words">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong>
                      {access
                        ? `${row.kind === 'book' ? 'Book' : 'Course'}: ${row.resourceTitle || row.resourceId}`
                        : row.reference}
                    </strong>
                    {state && <AdminStatus value={state} />}
                  </div>

                  {access ? (
                    <p className="text-xs font-semibold text-[#0A1D3F]">
                      Student: {row.userName || row.userPublicId || row.userId}
                      {row.userEmail ? ` (${row.userEmail})` : ''}
                    </p>
                  ) : (
                    row.product && (
                      <p className="text-xs font-semibold text-[#0A1D3F]">
                        {row.product.title} • {row.currency || 'INR'} {((row.amountMinor ?? 0) / 100).toFixed(2)}
                        {(row.studentName || row.studentEmail) ? ` • ${row.studentName || 'Student'}${row.studentEmail ? ` (${row.studentEmail})` : ''}` : ''}
                      </p>
                    )
                  )}

                  <p className="text-xs text-[#334155]">{access ? row.reason : row.refundRequest?.reason}</p>

                  <AdminMeta>
                    Status: {statusLabel(state)}
                    {access
                      ? ` • Expires ${new Date(row.expiresAt).toLocaleString('en-IN')}`
                      : ` • Provider refund: ${statusLabel(row.refundRequest?.providerStatus)}`}
                    {(access ? row.reviewReason : row.refundRequest?.reviewReason)
                      ? ` • Note: ${access ? row.reviewReason : row.refundRequest?.reviewReason}`
                      : ''}
                  </AdminMeta>

                  {!access && state === 'approved' && (
                    <div className="pt-1">
                      <Link
                        to={`/admin/enrollments?q=${encodeURIComponent(row.reference)}`}
                        className="text-xs font-semibold text-blue-700 underline"
                      >
                        Review or revoke student access →
                      </Link>
                    </div>
                  )}
                </div>

                {(access ? can('access.issue') : can('refunds.review')) && isPending && (
                  <div className="admin-actions">
                    {['issued', 'rejected'].map(decision => {
                      const mappedDecision = access ? decision : decision === 'issued' ? 'approved' : decision;
                      const isReject = decision === 'rejected';
                      return (
                        <button
                          key={decision}
                          disabled={busy || (isReject && !reason.trim())}
                          title={isReject && !reason.trim() ? 'Enter a decision reason above before rejecting' : undefined}
                          className={'admin-btn admin-btn-sm ' + (decision === 'issued' ? 'admin-btn-primary' : 'admin-btn-danger')}
                          onClick={() => review(row, mappedDecision)}
                        >
                          {decision === 'issued'
                            ? access ? 'Issue exceptional grant' : 'Approve request (refund not sent)'
                            : 'Reject request'}
                        </button>
                      );
                    })}
                  </div>
                )}
              </article>
            );
          })}
        </div>

        {!rows.length && <AdminEmpty icon={Inbox}><p>No requests.</p></AdminEmpty>}

        <div className="admin-pager">
          <button className="admin-btn admin-btn-secondary admin-btn-sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>
            Previous requests
          </button>
          <span className="admin-meta">Page {page}</span>
          <button className="admin-btn admin-btn-secondary admin-btn-sm" disabled={page * 20 >= total} onClick={() => setPage(p => p + 1)}>
            Next requests
          </button>
        </div>
      </AdminCard>
    </section>
  );
}
