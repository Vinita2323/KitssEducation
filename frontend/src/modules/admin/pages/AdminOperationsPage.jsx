import { AdminField, AdminInput } from '../components/AdminFields';
import React, { useEffect, useState } from 'react';
import { httpClient } from '../../../shared/api/httpClient';
import { Pagination } from '../../user/components/common/Pagination';
import { AdminPageHeader, AdminToolbar } from '../components/AdminUI';

function useRecords(path, filters, version = 0) {
  const [result, setResult] = useState({ data: [], meta: null }), [error, setError] = useState(''), [loading, setLoading] = useState(true);
  const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => v !== '')).toString();
  useEffect(() => {
    const c = new AbortController(); setLoading(true); setError(''); setResult({ data: [], meta: null });
    httpClient.request(path + '?' + query, { signal: c.signal }).then(r => { if (!c.signal.aborted) setResult(r); }).catch(e => { if (!c.signal.aborted) setError(e.message); }).finally(() => { if (!c.signal.aborted) setLoading(false); });
    return () => c.abort();
  }, [path, query, version]);
  return { result, error, loading };
}
function State({ error, loading, count }) {
  return <>{error && <p role="alert" className="text-red-700">{error}</p>}{loading && <p role="status">Loading records...</p>}{!loading && !error && count === 0 && <p>No matching records.</p>}</>;
}

const quickAuditActions = [
  ['', 'All events'],
  ['account_roles_changed', 'Staff roles'],
  ['staff_invited', 'Staff invites'],
  ['account_status_changed', 'User status'],
  ['registration_note', 'Registration notes'],
];

const actionTitle = act => {
  if (act === 'account_roles_changed') return 'Staff role changed';
  if (act === 'account_status_changed') return 'Account status changed';
  if (act === 'staff_invited') return 'Staff invited';
  if (act === 'staff_invitation_issued') return 'Staff invitation sent';
  if (act === 'staff_invitation_accepted') return 'Staff invitation accepted';
  if (act === 'staff_invitation_revoked') return 'Staff invitation revoked';
  if (act === 'registration_note') return 'Registration note';
  return act;
};

export function AdminOperationsPage() {
  // ?resource= and ?action= let other pages (such as Staff management) open the audit log already filtered.
  const address = new URLSearchParams(window.location.search);
  const initial = { resource: address.get('resource') || '', ...(address.get('action') ? { action: address.get('action') } : {}) };
  const [page, setPage] = useState(1), [filters, setFilters] = useState(initial), [draft, setDraft] = useState(initial), [version, setVersion] = useState(0);
  const { result, error, loading } = useRecords('/admin/audit-logs', { page, ...filters }, version);
  return <section className="space-y-5 text-[#0A1D3F] text-sm">
    <AdminPageHeader
      title="Audit logs"
      description="Read-only committed audit events; resource and actor filters use exact references. Do not enter sensitive data in change reasons."
    />
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-semibold text-[#53647c]">Quick filters:</span>
      <div className="admin-segmented inline-flex">
        {quickAuditActions.map(([val, label]) => (
          <button
            key={val}
            type="button"
            aria-pressed={(draft.action || '') === val}
            className="px-3 py-1 text-xs"
            onClick={() => {
              const next = { ...draft, action: val };
              setDraft(next);
              setFilters(next);
              setPage(1);
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
    <AdminToolbar><form className="contents" onSubmit={e => { e.preventDefault(); setFilters(draft); setPage(1); }}>{['actor', 'action', 'resource', 'from', 'to'].map(key => <div key={key} className="min-w-[9rem] flex-1"><AdminField className="text-xs">{key}<AdminInput aria-label={'Audit ' + key} type={['from', 'to'].includes(key) ? 'date' : 'text'} maxLength={100} className="block border rounded-xl p-2 w-full" value={draft[key] || ''} onChange={e => setDraft(v => ({ ...v, [key]: e.target.value }))} /></AdminField></div>)}<div className="admin-actions"><button className="admin-btn admin-btn-primary">Apply filters</button><button type="button" className="admin-btn admin-btn-secondary" onClick={() => { setDraft({}); setFilters({}); setPage(1); setVersion(v => v + 1); }}>Reset / refresh</button></div></form></AdminToolbar>
    <State error={error} loading={loading} count={result.data.length} />
    <div className="admin-list">{result.data.map(row => <article key={row.id} className="admin-list-item space-y-1 break-all text-xs"><div className="min-w-0 flex-1 space-y-1"><div className="flex flex-wrap items-center gap-2"><strong className="text-sm">{actionTitle(row.action)}</strong>{row.action !== actionTitle(row.action) && <span className="text-xs text-[#53647c] font-mono">({row.action})</span>}</div><p>Actor: {row.actorId || 'System'}; resource: {row.resource || 'Unspecified'}</p><p className="text-[#53647c]">{row.at && new Date(row.at).toLocaleString()}</p>{row.reason && <p>Reason: {row.reason}</p>}{row.permissionChange && <p>Permissions: {(row.permissionChange.before||[]).join(', ') || 'none'} to {(row.permissionChange.after||[]).join(', ') || 'none'}</p>}</div></article>)}</div><Pagination meta={result.meta} onChange={setPage} loading={loading} />
  </section>;
}

