import { AdminField, AdminInput, AdminSelect, AdminTextarea } from '../components/AdminFields';
import { useDialogFocus } from '../../../shared/ui/useDialogFocus';
import React, { useEffect, useState } from 'react';
import { httpClient } from '../../../shared/api/httpClient';
import { authenticatedWrite } from '../../user/services/authService';
import { useAuth } from '../../user/context/AuthContext';
import { useToast } from '../../user/context/ToastContext';
import { Pagination } from '../../user/components/common/Pagination';
import { Bell, Copy, Plus, Search, Send, X } from 'lucide-react';
import { AdminEmpty, AdminPageHeader, AdminStatus, AdminTable, AdminToolbar } from '../components/AdminUI';
import { useDebouncedValue } from '../../../shared/ui/useDebouncedValue';

const ROUTE_PRESETS = ['/books', '/coaching', '/results', '/orders', '/categories', '/about'];
const AUDIENCE_LABELS = { all_students: 'All Students', users: 'Selected Users', course: 'Course Enrolled' };

// Account IDs (as shown in User accounts) or database ids pasted into the search box are also accepted.
const looksLikeId = value => /^[a-f0-9]{24}$/i.test(value) || /^[A-Z]{3,10}[0-9A-F]{16}$/i.test(value);
const pastedIds = text => (text || '').split(/[\s,]+/).map(v => v.trim()).filter(looksLikeId);

function RecipientPicker({ recipients, query, onChange }) {
  const [results, setResults] = useState([]), [error, setError] = useState(''), [searching, setSearching] = useState(false);
  const term = useDebouncedValue(query.trim());
  useEffect(() => {
    setError('');
    if (term.length < 2 || looksLikeId(term)) { setResults([]); return undefined; }
    const c = new AbortController(); setSearching(true);
    httpClient.request('/admin/notification-recipients?q=' + encodeURIComponent(term), { signal: c.signal })
      .then(r => { if (!c.signal.aborted) setResults(r.data || []); })
      .catch(e => { if (!c.signal.aborted) { setResults([]); setError(e.message); } })
      .finally(() => { if (!c.signal.aborted) setSearching(false); });
    return () => c.abort();
  }, [term]);
  const chosen = new Set(recipients.map(r => r.id.toUpperCase()));
  const add = person => onChange({ recipients: [...recipients, person], query: '' });
  const remove = person => onChange({ recipients: recipients.filter(r => r !== person), query });
  return <div className="space-y-2 text-sm">
    <AdminField className="block text-sm">Recipients
      <AdminInput aria-label="Notification recipients" value={query} placeholder="Search by name, email or account ID" onChange={e => onChange({ recipients, query: e.target.value })} className="block w-full border p-2 rounded-xl" />
    </AdminField>
    {searching && <p role="status" className="text-xs">Searching…</p>}
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    {results.length > 0 && <ul aria-label="Recipient search results" className="border rounded-xl divide-y max-h-56 overflow-auto">{results.map(person => <li key={person.id} className="flex items-center justify-between gap-2 p-2"><span className="min-w-0 break-words"><strong>{person.name}</strong> <span className="text-xs text-[#667085]">{person.email} · {person.id}{person.student ? '' : ' · staff'}</span></span><button type="button" className="admin-btn admin-btn-secondary admin-btn-sm" disabled={chosen.has(person.id.toUpperCase())} onClick={() => add(person)} aria-label={'Add recipient ' + person.name}>{chosen.has(person.id.toUpperCase()) ? 'Added' : 'Add'}</button></li>)}</ul>}
    {term.length >= 2 && !looksLikeId(term) && !searching && !error && !results.length && <p className="text-xs text-[#667085]">No active accounts match “{term}”.</p>}
    {recipients.length > 0 && <ul aria-label="Selected recipients" className="flex flex-wrap gap-2">{recipients.map(person => <li key={person.id} className="inline-flex items-center gap-1 border rounded-full px-2 py-1 text-xs"><span>{person.name}{person.email ? ' (' + person.email + ')' : ''}</span><button type="button" className="px-1" onClick={() => remove(person)} aria-label={'Remove recipient ' + person.name}>×</button></li>)}</ul>}
  </div>;
}

export function AdminNotificationsPage() {
  const { can } = useAuth();
  const { showSuccess, showError } = useToast();
  const [rows, setRows] = useState([]),
    [page, setPage] = useState(1),
    [meta, setMeta] = useState(null),
    [sourceFilter, setSourceFilter] = useState('manual'),
    [statusFilter, setStatusFilter] = useState(''),
    [categoryFilter, setCategoryFilter] = useState(''),
    [search, setSearch] = useState(''),
    [form, setForm] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [courses, setCourses] = useState([]);
  const debouncedSearch = useDebouncedValue(search, 300);

  useEffect(() => {
    const c = new AbortController();
    httpClient.request('/coaching/courses?pageSize=100', { signal: c.signal })
      .then(r => { if (!c.signal.aborted) setCourses(r.data || []); })
      .catch(() => {});
    return () => c.abort();
  }, []);

  const queryUrl = () => {
    const qs = new URLSearchParams({
      page: String(page),
      ...(sourceFilter ? { source: sourceFilter } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(categoryFilter ? { category: categoryFilter } : {}),
      ...(debouncedSearch.trim() ? { q: debouncedSearch.trim() } : {}),
    });
    return '/admin/notifications?' + qs;
  };

  const load = async () => {
    const r = await httpClient.request(queryUrl());
    setRows(r.data);
    setMeta(r.meta);
  };

  useEffect(() => {
    const c = new AbortController();
    httpClient.request(queryUrl(), { signal: c.signal })
      .then(r => {
        if (!c.signal.aborted) {
          setRows(r.data);
          setMeta(r.meta);
        }
      })
      .catch(e => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [page, sourceFilter, statusFilter, categoryFilter, debouncedSearch]);

  const run = async (work, successMessage) => {
    setBusy(true);
    setError('');
    try {
      await work();
      await load();
      if (successMessage) showSuccess(successMessage);
    } catch (e) {
      setError(e.message);
      showError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const edit = (row, asDuplicate = false) => setForm({
    ...(asDuplicate ? {} : row),
    title: row?.title ?? '',
    message: row?.message ?? '',
    category: row?.category ?? 'general',
    link: row?.link ?? '',
    kind: row?.audience?.kind ?? 'all_students',
    recipients: row?.recipients ?? (row?.audience?.userIds ?? []).map(value => ({ id: String(value), name: String(value), email: '' })),
    recipientQuery: '',
    courseId: row?.audience?.courseId ?? ''
  });

  const saveForm = async (publishImmediately = false) => {
    await run(async () => {
      const audience = {
        kind: form.kind,
        ...(form.kind === 'users' ? {
          userIds: [...new Set([...form.recipients.map(r => r.id), ...pastedIds(form.recipientQuery)])]
        } : {}),
        ...(form.kind === 'course' ? { courseId: form.courseId } : {})
      };
      const saved = await authenticatedWrite('/admin/notifications' + (form.id ? '/' + form.id : ''), {
        title: form.title,
        message: form.message,
        category: form.category,
        link: form.link,
        audience,
        ...(form.id ? { expectedRevision: form.revision } : {})
      }, form.id ? 'PATCH' : 'POST');
      if (saved?.id) {
        // Persist draft identity immediately so retrying after a publish failure updates this draft instead of creating a duplicate.
        setForm(prev => prev ? { ...prev, ...saved, kind: prev.kind, recipients: prev.recipients, recipientQuery: prev.recipientQuery, courseId: prev.courseId } : prev);
      }
      if (publishImmediately && saved?.id) {
        try {
          await authenticatedWrite('/admin/notifications/' + saved.id + '/publish', {
            expectedRevision: saved.revision
          });
        } catch (err) {
          await load().catch(() => {});
          throw err;
        }
      }
      setForm(null);
    }, publishImmediately ? 'Notification published!' : 'Notification draft saved.');
  };

  const save = e => {
    e.preventDefault();
    saveForm(false);
  };

  const editorDialog = useDialogFocus(Boolean(form), () => setForm(null));

  return (
    <div className="space-y-5 min-w-0 text-[#0A1D3F]">
      <AdminPageHeader
        title="Notifications"
        description="Write short announcements for students, choose who receives them, then publish when ready."
        actions={can('notifications.write') && (
          <button disabled={busy} onClick={() => edit(null)} className="admin-btn admin-btn-accent">
            <Plus aria-hidden="true" size={16} />Compose notification
          </button>
        )}
      />

      {/* Tabs + Filters */}
      <div className="space-y-3">
        <div className="admin-segmented">
          {[
            ['manual', 'Admin Announcements'],
            ['system', 'System Alerts Log'],
            ['', 'All Notifications'],
          ].map(([val, lbl]) => (
            <button
              key={lbl}
              type="button"
              aria-pressed={sourceFilter === val}
              className="px-4 py-2"
              onClick={() => { setSourceFilter(val); setPage(1); }}
            >
              {lbl}
            </button>
          ))}
        </div>

        <AdminToolbar>
          <div className="relative flex-1 min-w-[200px]">
            <Search aria-hidden="true" className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Search notifications"
              placeholder="Search title or message..."
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); }}
              className="w-full pl-9 pr-3 py-2 border border-[#E2E8F0] rounded-xl text-sm bg-white focus:outline-none focus:border-[#0A1D3F]"
            />
          </div>
          <AdminSelect
            aria-label="Filter by status"
            value={statusFilter}
            onChange={e => { setStatusFilter(e.target.value); setPage(1); }}
            className="border rounded-xl p-2"
          >
            <option value="">All statuses</option>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </AdminSelect>
          <AdminSelect
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={e => { setCategoryFilter(e.target.value); setPage(1); }}
            className="border rounded-xl p-2"
          >
            <option value="">All categories</option>
            {['general', 'exam', 'course', 'promotion'].map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </AdminSelect>
        </AdminToolbar>
      </div>

      {error && <p role="alert" className="border rounded-xl bg-amber-50 p-3 text-xs font-medium text-amber-900">{error}</p>}

      <AdminTable>
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="p-3 text-left">Title &amp; Message</th>
              <th>Audience</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => {
              const isDraft = row.status === 'draft';
              const recipientNamesList = (row.recipients || []).map(r => r.name || r.email || r.id).filter(Boolean);
              return (
                <tr key={row.id}>
                  <td className="p-3 min-w-[220px] max-w-md">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold break-words">{row.title}</span>
                      {row.category && (
                        <span className="px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[10px] font-bold uppercase text-[#475569]">
                          {row.category}
                        </span>
                      )}
                    </div>
                    {row.message && (
                      <p className="text-xs text-[#64748B] line-clamp-2 mt-0.5">{row.message}</p>
                    )}
                  </td>
                  <td className="text-xs">
                    <span className="font-medium text-[#0A1D3F]">{AUDIENCE_LABELS[row.audience?.kind] || row.audience?.kind}</span>
                    {recipientNamesList.length > 0 && (
                      <p className="text-[11px] text-[#64748B] truncate max-w-[200px]" title={recipientNamesList.join(', ')}>
                        {recipientNamesList.slice(0, 2).join(', ')}{recipientNamesList.length > 2 ? ` +${recipientNamesList.length - 2}` : ''}
                      </p>
                    )}
                  </td>
                  <td><AdminStatus value={row.status}>{row.status}</AdminStatus></td>
                  <td>
                    <div className="admin-actions">
                      {isDraft && can('notifications.write') && (
                        <button className="admin-btn admin-btn-secondary admin-btn-sm" disabled={busy} onClick={() => edit(row)}>
                          Edit
                        </button>
                      )}
                      {isDraft && can('notifications.publish') && (
                        <button
                          className="admin-btn admin-btn-primary admin-btn-sm"
                          disabled={busy}
                          onClick={() => window.confirm('Publish to the selected recipients?') && run(() => authenticatedWrite('/admin/notifications/' + row.id + '/publish', { expectedRevision: row.revision }), 'Notification published.')}
                        >
                          Publish
                        </button>
                      )}
                      {!isDraft && row.sourceType !== 'system' && can('notifications.write') && (
                        <button
                          type="button"
                          className="admin-btn admin-btn-secondary admin-btn-sm inline-flex items-center gap-1"
                          disabled={busy}
                          onClick={() => edit(row, true)}
                        >
                          <Copy className="w-3 h-3" />
                          <span>Duplicate</span>
                        </button>
                      )}
                      {can('notifications.write') && row.status !== 'archived' && (
                        <button
                          className="admin-btn admin-btn-ghost admin-btn-sm"
                          disabled={busy}
                          onClick={() => window.confirm('Archive this notice?') && run(() => authenticatedWrite('/admin/notifications/' + row.id, { expectedRevision: row.revision }, 'DELETE'), 'Notification archived.')}
                        >
                          Archive
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!rows.length && <AdminEmpty icon={Bell}><p>No matching notifications.</p></AdminEmpty>}
      </AdminTable>

      <Pagination meta={meta} loading={busy} onChange={setPage} />

      {form && (
        <div className="fixed inset-0 z-50 bg-[#0A1D3F]/70 p-3 sm:p-4 flex items-center justify-center overflow-y-auto animate-in fade-in duration-150">
          <div ref={editorDialog} role="dialog" aria-modal="true" tabIndex={-1} aria-label={(form.id ? 'Edit' : 'Compose') + ' notification'} className="admin-dialog w-full max-w-2xl">
            <form onSubmit={save} aria-label="Notification editor" className="admin-card p-5 sm:p-6 space-y-4 w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-white rounded-2xl shadow-2xl text-left">
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E6E8EC]">
                <h2 className="admin-card-title text-base sm:text-lg font-bold text-[#0A1D3F]">{form.id ? 'Edit' : 'Compose'} notification</h2>
                <button type="button" onClick={() => setForm(null)} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition cursor-pointer" aria-label="Close notification editor">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <AdminField className="block text-sm">
                Title
                <AdminInput aria-label="Notification title" required value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} className="block w-full border rounded-xl p-2" />
              </AdminField>

              <AdminField className="block text-sm">
                Message
                <AdminTextarea aria-label="Notification message" required rows={3} value={form.message} onChange={e => setForm(p => ({ ...p, message: e.target.value }))} className="block w-full border rounded-xl p-2" />
              </AdminField>

              <div className="space-y-1.5">
                <AdminField className="block text-sm">
                  Internal Route Link (optional)
                  <AdminInput aria-label="Notification link" placeholder="e.g. /books or /coaching" value={form.link} onChange={e => setForm(p => ({ ...p, link: e.target.value }))} className="block w-full border rounded-xl p-2" />
                </AdminField>
                <div className="flex flex-wrap gap-1.5">
                  {ROUTE_PRESETS.map(route => (
                    <button
                      key={route}
                      type="button"
                      onClick={() => setForm(p => ({ ...p, link: route }))}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-mono border cursor-pointer ${form.link === route ? 'bg-[#0A1D3F] text-white border-[#0A1D3F]' : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] hover:bg-gray-100'}`}
                    >
                      {route}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <AdminField className="block text-sm">
                  Category
                  <AdminSelect aria-label="Notification category" value={form.category} onChange={e => setForm(p => ({ ...p, category: e.target.value }))} className="block w-full border rounded-xl p-2">
                    {['general', 'exam', 'course', 'promotion'].map(v => <option key={v}>{v}</option>)}
                  </AdminSelect>
                </AdminField>
                <AdminField className="block text-sm">
                  Audience
                  <AdminSelect aria-label="Notification audience" value={form.kind} onChange={e => setForm(p => ({ ...p, kind: e.target.value }))} className="block w-full border rounded-xl p-2">
                    {['all_students', 'users', 'course'].map(v => <option key={v} value={v}>{AUDIENCE_LABELS[v] || v}</option>)}
                  </AdminSelect>
                </AdminField>
              </div>

              {form.kind === 'users' && (
                <RecipientPicker recipients={form.recipients} query={form.recipientQuery} onChange={next => setForm(p => ({ ...p, recipients: next.recipients, recipientQuery: next.query }))} />
              )}

              {form.kind === 'course' && (
                <div className="space-y-2">
                  {courses.length > 0 && (
                    <AdminField className="block text-sm">
                      Course
                      <AdminSelect
                        aria-label="Notification course selector"
                        value={courses.some(c => c.id === form.courseId) ? form.courseId : ''}
                        onChange={e => setForm(p => ({ ...p, courseId: e.target.value }))}
                        className="block w-full border rounded-xl p-2 mt-1 bg-white"
                      >
                        <option value="">Choose a published course</option>
                        {courses.map(c => (
                          <option key={c.id} value={c.id}>
                            {c.title}{c.class ? ` (${c.class})` : ''}
                          </option>
                        ))}
                      </AdminSelect>
                    </AdminField>
                  )}
                  {(!courses.length || (form.courseId && !courses.some(c => c.id === form.courseId))) && (
                    <AdminField className="block text-sm">
                      Course ID
                      <AdminInput
                        aria-label="Notification course"
                        value={form.courseId}
                        onChange={e => setForm(p => ({ ...p, courseId: e.target.value }))}
                        className="block w-full border p-2 rounded-xl font-mono bg-white mt-1"
                      />
                    </AdminField>
                  )}
                </div>
              )}

              <p className="text-xs text-[#53647c]">Optional links use approved internal routes only.</p>

              <div className="admin-actions flex flex-wrap justify-end gap-2 pt-2">
                <button type="button" onClick={() => setForm(null)} className="admin-btn admin-btn-ghost">Cancel</button>
                <button type="submit" disabled={busy} className="admin-btn admin-btn-secondary">Save draft</button>
                {can('notifications.publish') && (
                  <button
                    type="button"
                    disabled={busy || !form.title?.trim() || !form.message?.trim()}
                    onClick={() => window.confirm('Save and immediately publish to the selected recipients?') && saveForm(true)}
                    className="admin-btn admin-btn-primary inline-flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Save &amp; Publish Now</span>
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
