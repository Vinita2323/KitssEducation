import { Link, useSearchParams } from 'react-router-dom';
import { HomeSectionFields } from '../components/HomeSectionFields';
import { FileText, Plus } from 'lucide-react';
import { AdminEmpty, AdminPageHeader, AdminStatus, AdminTable } from '../components/AdminUI';
import { CategoryCardsManager } from '../components/CategoryCardsManager';
import { AdminField, AdminInput, AdminSelect, AdminTextarea } from '../components/AdminFields';
import { useDialogFocus } from '../../../shared/ui/useDialogFocus';
import React, { useEffect, useState } from 'react';
import { contentService } from '../../user/services/contentService';
import { useAuth } from '../../user/context/AuthContext';
import { Pagination } from '../../user/components/common/Pagination';
import { MediaPicker } from '../components/MediaPicker';

const paths = { pages: '/admin/content/pages', banners: '/admin/content/banners', faculty: '/admin/content/faculty' };
const pageLabels = { home: 'Home Page', about: 'About Page', categories: 'Categories Page', navigation: 'Navigation (Legacy)' };
const bannerFieldLabels = { title: 'Title', subtitle: 'Subtitle', tag: 'Badge Tag', ctaText: 'Button Text', sortOrder: 'Display Order' };
const facultyFieldLabels = { name: 'Full Name', role: 'Teaching Role / Title', qualifications: 'Qualifications', experience: 'Experience', specialty: 'Subjects / Specialty', badge: 'Badge (e.g. KITSS Teacher)', sourceNote: 'Approved Source Evidence', sortOrder: 'Display Order' };
const placementLabels = { home: 'Home Hero Carousel', my_courses: 'Coaching & Courses Carousel', results_top: 'Results Page (Top)', results_bottom: 'Results Page (Bottom)' };
const empty = kind => kind === 'pages' ? { key: 'home', sections: [{ key: 'intro', type: 'text', heading: '', body: '', items: [], mediaAssetIds: [] }] } : kind === 'banners' ? { placement: 'home', title: '', subtitle: '', ctaText: '', tag: '', imageAssetId: null, link: { type: 'internal', target: '/books' }, variant: 'navy', sortOrder: 0 } : { name: '', role: '', qualifications: '', experience: '', specialty: '', badge: '', trackTags: [], portraitAssetId: null, sourceNote: '', sortOrder: 0 };
export function AdminContentPage() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [categoriesMode, setCategoriesMode] = useState(() => params.get('tab') === 'categories');
  const [kind, setKind] = useState(() => {
    const tab = params.get('tab');
    if (tab === 'banners') return 'banners';
    if (tab === 'faculty') return 'faculty';
    return 'pages';
  }), [rows, setRows] = useState([]), [meta, setMeta] = useState(null), [page, setPage] = useState(1), [status, setStatus] = useState('');
  // The ?tab= address is the source of truth, so links, refresh and Back/Forward all land on the right tab.
  const switchTab = k => setParams({ tab: k }, { replace: true });
  const tab = params.get('tab');
  useEffect(() => {
    setCategoriesMode(tab === 'categories');
    if (tab !== 'categories') setKind(tab === 'banners' || tab === 'faculty' ? tab : 'pages');
    setPage(1);
    setForm(null);
  }, [tab]);
  const [form, setForm] = useState(null), [editing, setEditing] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [version, setVersion] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const deleteDialog = useDialogFocus(Boolean(deleteTarget), () => { if (!busy) setDeleteTarget(null); });
  const deleteBanner = async () => {
    setBusy(true); setError('');
    try {
      await contentService.deleteBanner(deleteTarget);
      setDeleteTarget(null);
      if (rows.length === 1 && page > 1) setPage(value => value - 1); else setVersion(value => value + 1);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };
  useEffect(() => { const controller = new AbortController(); setBusy(true); setError(''); contentService.adminList(paths[kind], { page, status }, controller.signal).then(r => { setRows(r.data); setMeta(r.meta); }).catch(e => { if (e.code !== 'ABORTED') setError(e.message); }).finally(() => { if (!controller.signal.aborted) setBusy(false); }); return () => controller.abort(); }, [kind, page, status, version]);
  const refresh = () => setVersion(v => v + 1), change = (key, value) => setForm(f => ({ ...f, [key]: value }));
  const mutate = async action => { setBusy(true); setError(''); try { await action(); refresh(); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  const save = e => { e.preventDefault(); mutate(async () => { editing ? await contentService.edit(paths[kind], editing, form) : await contentService.create(paths[kind], form); setForm(null); }); };
  const edit = row => { const base = empty(kind); const data = Object.fromEntries(Object.keys(base).map(k => [k, row[k] ?? base[k]])); if (kind === 'banners') { if (row.startsAt) data.startsAt = row.startsAt; if (row.endsAt) data.endsAt = row.endsAt; } if (kind === 'pages' && row.categoryCards !== undefined) data.categoryCards = row.categoryCards; setEditing(row); setForm(data); };
  const field = (key, label, multiline = false) => <AdminField key={key} className="block text-xs font-bold">{label}{multiline ? <AdminTextarea aria-label={'Content ' + key} rows={3} className="mt-1 w-full p-2 border rounded-xl" value={form[key] || ''} onChange={e => change(key, e.target.value)} /> : <AdminInput aria-label={'Content ' + key} className="mt-1 w-full p-2 border rounded-xl" value={form[key] ?? ''} onChange={e => change(key, key === 'sortOrder' ? Number(e.target.value) : e.target.value)} />}</AdminField>;
  const editorDialog = useDialogFocus(Boolean(form), () => setForm(null));
  return <div className="space-y-4 text-[#0A1D3F]">
    <AdminPageHeader title="Content Management" description="Approved plain text and safe media. Saved draft edits do not replace published snapshots." actions={<button hidden={categoriesMode} disabled={!can('content.write')} className="admin-btn admin-btn-accent" onClick={() => { setEditing(null); setForm(empty(kind)); }}><Plus aria-hidden="true" size={16} />Add Content</button>} />
    <div className="flex flex-wrap items-center gap-3">
      <div className="admin-segmented">
        {Object.keys(paths).map(k => (
          <button
            aria-pressed={!categoriesMode && kind === k}
            key={k}
            className="px-4 py-2"
            onClick={() => switchTab(k)}
          >
            {k === 'faculty' ? 'Faculty' : k === 'pages' ? 'Page sections' : 'Banners'}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={categoriesMode}
          className="px-4 py-2"
          onClick={() => switchTab('categories')}
        >
          Categories
        </button>
      </div>
      {!categoriesMode && (
        <AdminSelect aria-label="Content status" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All states</option>
          {['draft','published','archived'].map(s => <option key={s}>{s}</option>)}
        </AdminSelect>
      )}
    </div>
    {!categoriesMode && (
      <div className="text-xs text-[#53647c]">
        {kind === 'banners' && 'Manage hero carousels and promotional campaign banners shown across the student portal.'}
        {kind === 'faculty' && <>Manage public faculty directory cards. Verified educators from registrations can also be reviewed in <Link to="/admin/registrations" className="underline font-semibold text-[#0A1D3F]">Registrations</Link>.</>}
        {kind === 'pages' && 'Manage approved text sections and card items for marketing pages (home, about).'}
      </div>
    )}
    {categoriesMode ? <CategoryCardsManager /> : <>
    {error && <p role="alert" className="p-3 bg-red-50 text-red-700 rounded-xl">{error}</p>}{busy && <p role="status">Loading…</p>}
    <AdminTable><table className="w-full text-sm"><thead><tr>{['Title / Page','State','Updated','Actions'].map(t => <th className="p-3 text-left" key={t}>{t}</th>)}</tr></thead><tbody>{rows.map(row => <tr key={row.id}><td className="p-3 font-semibold">{kind === 'pages' ? (pageLabels[row.key] || row.key) : (row.title || row.name || row.key)}{kind === 'banners' && row.placement && <span className="block text-[11px] font-normal text-[#64748B]">{placementLabels[row.placement] || row.placement}</span>}</td><td><AdminStatus value={row.status}>{row.status}</AdminStatus></td><td className="text-xs text-[#64748B]">Rev. {row.revision}</td><td className="p-3"><div className="admin-actions">{kind === 'pages' && row.key === 'categories' ? <button type="button" className="admin-btn admin-btn-secondary admin-btn-sm" onClick={() => switchTab('categories')}>Edit in Categories Tab</button> : <button className="admin-btn admin-btn-secondary admin-btn-sm" disabled={!can('content.write') || row.status === 'archived'} onClick={() => edit(row)}>Edit</button>}<button className="admin-btn admin-btn-primary admin-btn-sm" disabled={!can('content.publish') || row.status === 'archived' || busy} onClick={() => mutate(() => contentService.publish(paths[kind], row, row.status !== 'published'))}>{row.status === 'published' ? 'Unpublish' : 'Publish'}</button><button className="admin-btn admin-btn-secondary admin-btn-sm" disabled={!can('content.write') || row.status === 'archived' || busy} onClick={() => { if (confirm('Archive this content?')) mutate(() => contentService.archive(paths[kind], row)); }}>Archive</button>{kind === 'banners' && <button className="admin-btn admin-btn-danger admin-btn-sm" disabled={!can('content.write') || busy} onClick={() => { setError(''); setDeleteTarget(row); }}>Delete</button>}</div></td></tr>)}</tbody></table>{!rows.length && !busy && <AdminEmpty icon={FileText}><p>No content records.</p></AdminEmpty>}</AdminTable>
    <Pagination meta={meta} onChange={setPage} loading={busy} />
    {deleteTarget && <div className="fixed inset-0 z-50 bg-[#0A1D3F]/70 p-4 flex items-center justify-center">
      <section ref={deleteDialog} role="dialog" aria-modal="true" aria-labelledby="delete-banner-title" aria-describedby="delete-banner-description" tabIndex={-1} className="admin-dialog bg-white rounded-2xl p-6 w-full max-w-md space-y-4">
        <h2 id="delete-banner-title" className="font-bold text-xl">Delete banner?</h2>
        <p id="delete-banner-description">Remove <strong>{deleteTarget.title}</strong> from the banner list and public pages? Its uploaded image will stay in Media.</p>
        {error && <p role="alert">{error}</p>}
        <div className="flex justify-end gap-3"><button type="button" disabled={busy} onClick={() => setDeleteTarget(null)}>Cancel</button><button type="button" className="bg-red-700 text-white rounded-xl px-4 py-2" disabled={busy || !can('content.write')} onClick={deleteBanner}>{busy ? 'Deleting...' : 'Delete banner'}</button></div>
      </section>
    </div>}
    {form && <div className="fixed inset-0 bg-[#0A1D3F]/70 z-50 p-3 flex items-center justify-center"><form onSubmit={save} ref={editorDialog} aria-modal="true" tabIndex={-1} role="dialog" aria-label="Content editor" className="admin-dialog bg-white p-4 sm:p-6 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto space-y-4"><div className="flex justify-between"><h2 className="font-bold">{editing ? 'Edit' : 'Add'} {kind}</h2><button type="button" onClick={() => setForm(null)}>Close</button></div>{error && <p role="alert" className="text-red-700">{error}</p>}
      {kind === 'pages' && <><AdminField className="block text-xs">Page<AdminSelect aria-label="Content key" disabled={Boolean(editing)} className="w-full p-2 border rounded-xl" value={form.key} onChange={e => change('key', e.target.value)}>{['home','about','categories',...(editing?.key === 'navigation' ? ['navigation'] : [])].map(k => <option key={k} value={k}>{pageLabels[k] || k}</option>)}</AdminSelect></AdminField>{form.sections.map((section, index) => { const update = (k, v) => change('sections', form.sections.map((s, i) => i === index ? { ...s, [k]: v } : s)); return <fieldset key={index} className="p-3 border rounded-xl space-y-2"><legend className="font-semibold text-xs">Section {index + 1}</legend>{[['key','Section Key'],['heading','Heading'],['body','Body Text']].map(([k, lbl]) => <AdminField key={k} className="block text-xs">{lbl}<AdminTextarea aria-label={'Section ' + (index + 1) + ' ' + k} rows={k === 'body' ? 3 : 1} className="w-full p-2 border rounded-lg" value={section[k]} onChange={e => update(k, e.target.value)} /></AdminField>)}<AdminField className="block text-xs">Template<AdminSelect className="w-full p-2 border rounded-lg" value={section.type} onChange={e => update('type', e.target.value)}>{['text','cards','stats','founder','contact'].map(t => <option key={t}>{t}</option>)}</AdminSelect></AdminField><MediaPicker purpose="cms" label={'Section ' + (index + 1) + ' image'} value={section.mediaAssetIds?.[0]} onChange={v => update('mediaAssetIds', v ? [v] : [])} />{form.key === 'home' ? <HomeSectionFields section={section} update={update} /> : <AdminField className="block text-xs">Cards (one heading | body | optional link key per line)<AdminTextarea className="w-full border rounded-lg p-2" value={(section.items || []).map(i => i.heading + ' | ' + i.body + (i.linkKey ? ' | ' + i.linkKey : '')).join('\n')} onChange={e => update('items', e.target.value.split('\n').filter(Boolean).map(line => { const [heading, ...rest] = line.split('|'); const last = rest.at(-1)?.trim(); const linkKey = ['home','about','books','colleges','institutes','coaching','categories','results'].includes(last) && rest.length > 1 ? rest.pop().trim() : undefined; return { heading: heading.trim(), body: rest.join('|').trim(), ...(linkKey ? { linkKey } : {}) }; }))} /></AdminField>}<button type="button" className="text-xs text-rose-700 underline" onClick={() => change('sections', form.sections.filter((_, i) => i !== index))}>Remove section</button></fieldset>; })}<button type="button" className="admin-btn admin-btn-secondary admin-btn-sm" onClick={() => change('sections', [...form.sections, { key: 'section-' + (form.sections.length + 1), type: 'text', heading: '', body: '', items: [], mediaAssetIds: [] }])}>Add Section</button></>}
      {kind === 'banners' && <>{['title','subtitle','tag','ctaText','sortOrder'].map(k => field(k, bannerFieldLabels[k] || k))}<AdminField className="block text-xs">Placement<AdminSelect aria-label="Content placement" className="w-full p-2 border rounded-xl" value={form.placement} onChange={e => change('placement', e.target.value)}>{['home','my_courses','results_top','results_bottom'].map(p => <option key={p} value={p}>{placementLabels[p] || p}</option>)}</AdminSelect></AdminField><AdminField className="block text-xs">Colour theme<AdminSelect className="w-full p-2 border rounded-xl" value={form.variant} onChange={e => change('variant', e.target.value)}>{['navy','orange','teal'].map(v => <option key={v}>{v}</option>)}</AdminSelect></AdminField><MediaPicker purpose="banner" label="Banner image" value={form.imageAssetId} onChange={v => change('imageAssetId', v)} /><AdminField className="block text-xs">Link type<AdminSelect className="w-full p-2 border rounded-xl" value={form.link.type} onChange={e => change('link', { type: e.target.value, target: '' })}><option>internal</option><option>external</option></AdminSelect></AdminField><AdminField className="block text-xs">Link target<AdminInput aria-label="Content link target" className="w-full p-2 border rounded-xl" value={form.link.target} onChange={e => change('link', { ...form.link, target: e.target.value })} placeholder={form.link.type === 'internal' ? '/books' : 'https://example.com'} /></AdminField>{[['startsAt','Start Date & Time'],['endsAt','End Date & Time']].map(([k, lbl]) => <AdminField key={k} className="block text-xs">{lbl} (optional)<AdminInput type="datetime-local" className="w-full p-2 border rounded-xl" value={form[k] ? form[k].slice(0,16) : ''} onChange={e => { if (e.target.value) change(k, new Date(e.target.value).toISOString()); else setForm(f => { const next = { ...f }; delete next[k]; return next; }); }} /></AdminField>)}</>}
      {kind === 'faculty' && <>{['name','role','qualifications','experience','specialty','badge','sourceNote','sortOrder'].map(k => field(k, facultyFieldLabels[k] || k, ['sourceNote','qualifications'].includes(k)))}<p className="text-xs">Publish only owner-approved qualifications and claims with source evidence.</p><div className="flex gap-3 flex-wrap">{['jee','neet','admissions','school','founder'].map(tag => <AdminField key={tag} className="text-xs flex gap-1"><AdminInput type="checkbox" checked={form.trackTags.includes(tag)} onChange={e => change('trackTags', e.target.checked ? [...form.trackTags, tag] : form.trackTags.filter(t => t !== tag))} />{tag}</AdminField>)}</div><MediaPicker purpose="faculty" label="Faculty portrait" value={form.portraitAssetId} onChange={v => change('portraitAssetId', v)} /></>}
      <div className="flex gap-3"><button disabled={busy || !can('content.write')} className="p-2 px-5 rounded-xl bg-[#FF8A00] text-white">Save Content Draft</button><button type="button" onClick={() => setForm(null)}>Cancel</button></div>
    </form></div>}
    </>}
  </div>;
}
