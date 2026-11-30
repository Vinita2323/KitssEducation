import { AdminField, AdminInput, AdminSelect } from '../components/AdminFields';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { httpClient } from '../../../shared/api/httpClient';
import { Pagination } from '../../user/components/common/Pagination';
import { AdminCard, AdminPageHeader, AdminStatus, AdminToolbar } from '../components/AdminUI';

const control = 'border rounded-xl p-2 bg-white text-xs w-full sm:w-auto';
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
const scannerStatus = status => ({
  ready: ['success', 'Ready'],
  signatures_stale: ['warning', 'Signatures outdated'],
  invalid_response: ['danger', 'Invalid response'],
  unavailable: ['danger', 'Unavailable'],
  disabled_uploads_blocked: ['danger', 'Disabled (uploads blocked)'],
}[status] || ['danger', status || 'Unavailable']);
const workerName = name => ({ commerce_notifications: 'Payments & notifications', audit_media: 'Maintenance & cleanup' }[name] || name);
const formatBytes = bytes => {
  if (!Number.isFinite(bytes)) return null;
  if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(1) + ' GB free';
  if (bytes >= 1048576) return Math.round(bytes / 1048576) + ' MB free';
  return bytes + ' B free';
};

function OperationalStatus({ version }) {
  const [health,setHealth]=useState(null),[error,setError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();setHealth(null);setError('');
    httpClient.request('/admin/operations/health',{signal:controller.signal}).then(r=>setHealth(r.data)).catch(e=>{if(!controller.signal.aborted)setError(e.message||'Operational diagnostics unavailable');});
    return()=>controller.abort();
  },[version]);
  const pendingJobs = health?.queues?.filter(q => q.state === 'pending').reduce((n, q) => n + q.count, 0) ?? 0;
  const deadJobs = health?.queues?.filter(q => q.state === 'dead').reduce((n, q) => n + q.count, 0) ?? 0;
  const pendingOrders = health?.reconciliation?.filter(r => ['pending', 'leased'].includes(r.state)).reduce((n, r) => n + r.count, 0) ?? 0;
  const deadOrders = health?.reconciliation?.filter(r => r.state === 'dead').reduce((n, r) => n + r.count, 0) ?? 0;
  const [scannerTone, scannerLabel] = health ? scannerStatus(health.scanner?.status) : ['neutral', 'Checking'];
  const freeDisk = formatBytes(health?.storage?.freeBytes);
  return <AdminCard aria-label="Operational readiness" title="Operational readiness" titleAs="h2" bodyClassName="space-y-4">
    <p className="text-xs text-[#53647c] -mt-2">Real-time health telemetry of database, storage, virus scanner, video processors, and async workers.</p>
    {health?.uploadSafety === 'blocked_or_degraded' && (
      <div role="status" className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
        Upload scanning or media processing is currently unavailable ({scannerLabel}). Student document uploads and media checks may be paused until resolved.
      </div>
    )}
    {error?<p role="alert">{error}</p>:!health?<p role="status">Checking dependencies...</p>:<>
      <dl className="admin-dl">
        <div className="min-w-0"><dt className="font-medium">Database</dt><dd className="text-xs"><AdminStatus tone={health.database?.ready ? 'success' : 'danger'}>{health.database?.ready ? 'Ready' : 'Unavailable'}</AdminStatus></dd></div>
        <div className="min-w-0"><dt className="font-medium">Storage</dt><dd className="text-xs flex flex-wrap items-center gap-1.5"><AdminStatus tone={health.storage?.ready ? 'success' : 'danger'}>{health.storage?.ready ? 'Ready' : 'Unavailable'}</AdminStatus>{freeDisk && <span className="text-[#53647c]">{freeDisk}</span>}</dd></div>
        <div className="min-w-0"><dt className="font-medium">Scanner</dt><dd className="text-xs"><AdminStatus tone={scannerTone}>{scannerLabel}</AdminStatus></dd></div>
        <div className="min-w-0"><dt className="font-medium">Video processors</dt><dd className="text-xs"><AdminStatus tone={health.processors?.ffmpeg?.ready && health.processors?.ffprobe?.ready ? 'success' : 'danger'}>{health.processors?.ffmpeg?.ready && health.processors?.ffprobe?.ready ? 'Ready' : 'Unavailable'}</AdminStatus></dd></div>
        <div className="min-w-0"><dt className="font-medium">Pending / Dead jobs</dt><dd className="text-xs font-semibold">{pendingJobs} pending · {deadJobs} dead{(health.expiredLeases ?? 0) > 0 ? ` · ${health.expiredLeases} expired` : ''}</dd></div>
        <div className="min-w-0"><dt className="font-medium">Order reconciliation</dt><dd className="text-xs font-semibold">{pendingOrders} pending · {deadOrders} stalled</dd></div>
        <div className="min-w-0"><dt className="font-medium">Pending audit records</dt><dd className="text-xs font-semibold">{String(health.pendingAuditRecords ?? 0)}</dd></div>
        <div className="min-w-0 sm:col-span-2"><dt className="font-medium">Workers</dt><dd className="flex flex-wrap gap-1.5 text-xs pt-0.5">{health.workers?.length ? health.workers.map(w => <span key={w.name} className="inline-flex items-center gap-1.5 rounded-full bg-[#F7F8FA] border border-[#e1e7f0] px-2.5 py-0.5"><AdminStatus tone={w.failures > 0 ? 'warning' : w.stopping ? 'neutral' : 'success'}>{workerName(w.name)}: {w.stopping ? 'draining' : w.running ? 'running' : 'idle'}</AdminStatus><span className="text-[#53647c]">{w.failures} failures</span></span>) : <AdminStatus tone="danger">Telemetry unavailable</AdminStatus>}</dd></div>
      </dl>
    </>}
  </AdminCard>;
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

const quickJobStates = [
  ['', 'All tasks'],
  ['pending', 'Pending'],
  ['dead', 'Failed / dead'],
  ['done', 'Completed'],
];

const jobTitle = kind => ({
  payment_event: 'Payment webhook processing',
  result_import: 'Result batch import',
  notification_event: 'Notification event check',
  notification_push: 'Push notification delivery',
}[kind] || kind);

export function AdminOperationsPage({ audit = false }) {
  // ?resource= and ?action= let other pages (such as Staff management) open the audit log already filtered.
  const address = new URLSearchParams(window.location.search);
  const initial = { resource: address.get('resource') || '', ...(audit && address.get('action') ? { action: address.get('action') } : {}) };
  const [page, setPage] = useState(1), [filters, setFilters] = useState(initial), [draft, setDraft] = useState(initial), [version, setVersion] = useState(0);
  const { result, error, loading } = useRecords(audit ? '/admin/audit-logs' : '/admin/jobs', { page, ...filters }, version);
  return <section className="space-y-5 text-[#0A1D3F] text-sm">
    <AdminPageHeader
      title={audit ? 'Audit logs' : 'Job monitoring'}
      description={audit ? 'Read-only committed audit events; resource and actor filters use exact references. Do not enter sensitive data in change reasons.' : 'Monitor system health and background queues. To retry payment reconciliation on an order, open Orders / Payments.'}
      actions={!audit && <Link to="/admin/orders" className="admin-btn admin-btn-secondary">Open Orders / Payments</Link>}
    />
    {!audit && <OperationalStatus version={version} />}
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-semibold text-[#53647c]">Quick filters:</span>
      <div className="admin-segmented inline-flex">
        {(audit ? quickAuditActions : quickJobStates).map(([val, label]) => (
          <button
            key={val}
            type="button"
            aria-pressed={(audit ? (draft.action || '') : (draft.state || '')) === val}
            className="px-3 py-1 text-xs"
            onClick={() => {
              const next = audit ? { ...draft, action: val } : { ...draft, state: val };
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
    <AdminToolbar><form className="contents" onSubmit={e => { e.preventDefault(); setFilters(draft); setPage(1); }}>{(audit ? ['actor', 'action', 'resource', 'from', 'to'] : ['kind', 'state']).map(key => audit ? <div key={key} className="min-w-[9rem] flex-1"><AdminField className="text-xs">{key}<AdminInput aria-label={'Audit ' + key} type={['from', 'to'].includes(key) ? 'date' : 'text'} maxLength={100} className="block border rounded-xl p-2 w-full" value={draft[key] || ''} onChange={e => setDraft(v => ({ ...v, [key]: e.target.value }))} /></AdminField></div> : <AdminSelect key={key} aria-label={'Job ' + key} className={control} value={draft[key] || ''} onChange={e => setDraft(v => ({ ...v, [key]: e.target.value }))}><option value="">All {key}s</option>{(key === 'kind' ? ['payment_event', 'result_import', 'notification_event', 'notification_push'] : ['pending', 'leased', 'done', 'dead']).map(v => <option key={v}>{v}</option>)}</AdminSelect>)}<div className="admin-actions"><button className="admin-btn admin-btn-primary">Apply filters</button><button type="button" className="admin-btn admin-btn-secondary" onClick={() => { setDraft({}); setFilters({}); setPage(1); setVersion(v => v + 1); }}>Reset / refresh</button></div></form></AdminToolbar>
    <State error={error} loading={loading} count={result.data.length} />
    <div className="admin-list">{result.data.map(row => <article key={row.id} className="admin-list-item space-y-1 break-all text-xs"><div className="min-w-0 flex-1 space-y-1">{audit ? <><div className="flex flex-wrap items-center gap-2"><strong className="text-sm">{actionTitle(row.action)}</strong>{row.action !== actionTitle(row.action) && <span className="text-xs text-[#53647c] font-mono">({row.action})</span>}</div><p>Actor: {row.actorId || 'System'}; resource: {row.resource || 'Unspecified'}</p><p className="text-[#53647c]">{row.at && new Date(row.at).toLocaleString()}</p>{row.reason && <p>Reason: {row.reason}</p>}{row.permissionChange && <p>Permissions: {(row.permissionChange.before||[]).join(', ') || 'none'} to {(row.permissionChange.after||[]).join(', ') || 'none'}</p>}</> : <><div className="flex flex-wrap items-center gap-2"><strong className="text-sm">{jobTitle(row.kind)}</strong><span className="text-xs text-[#53647c] font-mono">{row.kind} / {row.state}</span><AdminStatus value={row.state} />{row.errorCode && <AdminStatus tone="warning">{row.errorCode}</AdminStatus>}</div><p className="text-[#53647c]">Attempts: {row.attempts} · {row.state === 'done' ? 'Recorded' : 'Scheduled'}: {row.availableAt ? new Date(row.availableAt).toLocaleString() : 'Not scheduled'}</p><p className="text-[11px] text-[#667085] font-mono">Task ID: {row.id}</p></>}</div></article>)}</div><Pagination meta={result.meta} onChange={setPage} loading={loading} />
  </section>;
}

