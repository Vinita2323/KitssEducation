import React, { useEffect, useState } from 'react';
import { AdminField, AdminInput, AdminTextarea } from '../AdminFields';
import { AdminCard } from '../AdminUI';
import { httpClient } from '../../../../shared/api/httpClient';
import { authenticatedWrite } from '../../../user/services/authService';
import { same } from './settingsFormat';

const groups = [
  ['support', 'Contact details', 'Shown to visitors who need help.', [
    ['email', 'Support email', 'email', 'support@kitsseducation.com'],
    ['phone', 'Support phone', 'tel', '+91 98765 43210'],
    ['address', 'Office address', 'text', 'Campus / office address'],
    ['hours', 'Support hours', 'text', 'Mon–Sat, 9:00 AM – 6:00 PM'],
  ]],
  ['brand', 'Portal brand', 'Shown in the student portal header and footer.', [
    ['name', 'Brand name', 'text', 'KITSS EDUCATION'],
    ['tagline', 'Tagline', 'text', 'Learn Today, Lead Tomorrow'],
  ]],
  ['footer', 'Footer', 'Shown at the bottom of every public page. The copyright line is added automatically.', [
    ['description', 'Footer description', 'textarea', 'Short summary shown in the footer...'],
  ]],
];

function Group({ group, title, intro, fields, row, canWrite, onSaved }) {
  const saved = row?.value ?? {}, [form, setForm] = useState(saved), [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('');
  useEffect(() => { setForm(row?.value ?? {}); }, [row]);
  const dirty = !same(form, saved);
  const save = async e => {
    e.preventDefault(); setBusy(true); setError(''); setMessage('');
    // Only fields shown here are saved; retired ones, such as an old copyright line or custom links, are cleared.
    const shown = fields.map(([key]) => key);
    const value = Object.fromEntries(shown.filter(k => form[k] !== undefined && (form[k].trim() !== '' || saved[k] !== undefined)).map(k => [k, form[k].trim()]));
    try { onSaved(group, await authenticatedWrite('/admin/settings/' + group, { value, expectedRevision: row?.revision ?? 0 }, 'PATCH')); setMessage(title + ' saved.'); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return <AdminCard title={title}><form onSubmit={save} className="space-y-3" aria-label={title + ' settings'}><p className="text-sm text-[#53647c]">{intro}</p>
    <fieldset disabled={busy || !canWrite} className="space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{fields.map(([key, label, type, placeholder]) => <AdminField key={key} help="" className={type === 'textarea' ? 'block md:col-span-2' : 'block'}>{label}{type === 'textarea'
        ? <AdminTextarea aria-label={label} placeholder={placeholder} rows={3} maxLength={1000} value={form[key] ?? ''} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))} />
        : <AdminInput aria-label={label} placeholder={placeholder} type={type ?? 'text'} maxLength={1000} value={form[key] ?? ''} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))} />}</AdminField>)}</div>
      {error && <p role="alert" className="text-red-700 text-sm">{error}</p>}{message && <p role="status" className="text-sm text-emerald-800">{message}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button className="admin-btn admin-btn-primary" disabled={busy || !dirty}>Save {title.toLowerCase()}</button>
        {dirty && <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" disabled={busy} onClick={() => setForm(saved)}>Discard changes</button>}
        {dirty && <span className="text-sm text-amber-800">Unsaved changes</span>}
      </div>
    </fieldset></form></AdminCard>;
}

export function GeneralSettings({ canWrite }) {
  const [rows, setRows] = useState(null), [error, setError] = useState('');
  useEffect(() => { const c = new AbortController(); httpClient.request('/admin/settings', { signal: c.signal }).then(r => { if (!c.signal.aborted) setRows(r.data); }).catch(e => { if (!c.signal.aborted) setError(e.message); }); return () => c.abort(); }, []);
  if (error) return <p role="alert">{error}</p>;
  if (!rows) return <p role="status">Loading settings…</p>;
  return <div className="space-y-5">
    {!canWrite && <p className="text-sm">You can view these settings. Saving needs the settings permission.</p>}
    {groups.map(([group, title, intro, fields]) => <Group key={group} group={group} title={title} intro={intro} fields={fields} row={rows[group]} canWrite={canWrite} onSaved={(key, row) => setRows(r => ({ ...r, [key]: row }))} />)}
  </div>;
}
