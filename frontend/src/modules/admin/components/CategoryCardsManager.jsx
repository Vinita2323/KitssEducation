import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Building2,
  ChevronRight,
  EyeOff,
  FileCheck,
  Globe,
  GraduationCap,
  Library,
  Plus,
  Save,
  Trash2,
  Users,
  Video,
} from 'lucide-react';
import { AdminField, AdminInput, AdminSelect, AdminTextarea } from './AdminFields';
import { AdminStatus } from './AdminUI';
import { MediaPicker } from './MediaPicker';
import { useAuth } from '../../user/context/AuthContext';
import { contentService } from '../../user/services/contentService';
import {
  resolveCategoryCards,
  categoryIcons,
  categoryColors,
  categoryRoutes,
  categoryThemes,
} from '../../user/pages/categories/categoryCards';

const path = '/admin/content/pages';
const previewIcons = { Video, Building2, FileCheck, BookOpen, GraduationCap, Globe, Library, Users };

function CategoryCardPreview({ card }) {
  const theme = categoryThemes[card.color] || categoryThemes.navy;
  const Icon = previewIcons[card.iconKey] || BookOpen;
  const tags = (card.tags || []).filter(Boolean).slice(0, 3);

  return (
    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-3 space-y-2">
      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
        <span>Live student preview</span>
        {card.hidden && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
            <EyeOff className="w-3 h-3" /> Hidden from students
          </span>
        )}
      </div>
      <div className={`flex items-center justify-between p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-2xs ${card.hidden ? 'opacity-60' : ''}`}>
        <div className="flex items-start gap-3 min-w-0 pr-2">
          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${theme.iconBg}`}>
            {card.imageAssetId ? (
              <img src={'/api/v1/media/' + card.imageAssetId + '/content'} alt="" className="w-full h-full object-cover rounded-2xl" />
            ) : (
              <Icon aria-hidden="true" className="w-5 h-5 stroke-[2.2]" />
            )}
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm font-bold text-[#0A1D3F] leading-tight truncate">
                {card.title || 'Untitled category'}
              </p>
              {card.badge && (
                <span className={`text-[9px] font-black px-1.5 py-0.5 rounded-md tracking-wider ${theme.badgeColor}`}>
                  {card.badge}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 leading-snug line-clamp-2">
              {card.subtitle || 'Add a short description for students.'}
            </p>
            {tags.length > 0 && (
              <div className="flex items-center gap-1 flex-wrap pt-0.5">
                {tags.map((tag, i) => (
                  <span key={`${tag}-${i}`} className="text-[10px] font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded-md">
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="w-8 h-8 rounded-xl bg-slate-50 text-slate-400 flex items-center justify-center shrink-0">
          <ChevronRight className="w-4 h-4 stroke-[2.5]" />
        </div>
      </div>
    </div>
  );
}

export function CategoryCardsManager() {
  const { can } = useAuth();
  const [loaded, setLoaded] = useState(false);
  const [record, setRecord] = useState(null), [cards, setCards] = useState([]), [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(true), [error, setError] = useState(''), [message, setMessage] = useState(''), [dirty, setDirty] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    contentService.adminList(path, { pageSize: 100 }, controller.signal).then(result => {
      const page = result.data.find(row => row.key === 'categories');
      setRecord(page || null);
      setCards(resolveCategoryCards(page || {}));
      setLoaded(true);
    }).catch(e => { if (!controller.signal.aborted) setError(e.message); }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, []);

  const locked = !loaded || busy || !can('content.write') || record?.status === 'archived';
  const changeCards = next => { setCards(next); setDirty(true); setMessage(''); };
  const update = (key, value) => changeCards(cards.map((card, i) => i === selected ? { ...card, [key]: value } : card));
  const run = async action => { setBusy(true); setError(''); setMessage(''); try { await action(); } catch (e) { setError(e.message); } finally { setBusy(false); } };

  const save = e => {
    e.preventDefault();
    run(async () => {
      const input = { key: 'categories', sections: record?.sections || [], categoryCards: cards };
      const saved = record ? await contentService.edit(path, record, input) : await contentService.create(path, input);
      setRecord(saved);
      setDirty(false);
      setMessage('Draft saved. Publish when ready to update the Categories page.');
    });
  };

  const publish = value => run(async () => {
    setRecord(await contentService.publish(path, record, value));
    setMessage(value ? 'Categories published.' : 'Categories unpublished. The default cards are shown.');
  });

  const card = cards[selected];
  const textField = (key, label, maxLength, multiline = false) => (
    <AdminField className="block text-xs font-bold text-[#0A1D3F]">
      {label}
      {multiline ? (
        <AdminTextarea aria-label={label} rows={2} value={card[key] || ''} maxLength={maxLength} onChange={e => update(key, e.target.value)} />
      ) : (
        <AdminInput aria-label={label} required={['title', 'tabLabel'].includes(key)} value={card[key] || ''} maxLength={maxLength} onChange={e => update(key, e.target.value)} />
      )}
    </AdminField>
  );
  const selectField = (key, label, values) => (
    <AdminField className="block text-xs font-bold text-[#0A1D3F]">
      {label}
      <AdminSelect aria-label={label} value={card[key]} onChange={e => update(key, e.target.value)}>
        {values.map(value => <option key={value}>{value}</option>)}
      </AdminSelect>
    </AdminField>
  );

  return (
    <section className="space-y-4" aria-label="Category cards manager">
      {/* Header & Lifecycle Actions */}
      <div className="bg-white border border-[#E6E8EC] rounded-2xl p-4 sm:p-5 space-y-3 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-extrabold text-[#0A1D3F]">Category cards</h2>
              <AdminStatus value={record ? record.status : 'draft'}>
                {record ? 'State: ' + record.status : 'Using default cards'}
              </AdminStatus>
              {dirty && (
                <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200">
                  Unsaved changes
                </span>
              )}
            </div>
            <p className="text-xs text-[#64748B]">
              Manage the cards and filter tabs on the student Categories page. Links open existing pages.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 items-center">
            <button
              type="button"
              className="admin-btn admin-btn-accent admin-btn-sm"
              disabled={locked || cards.length >= 30 || Boolean(error && !record && !cards.length)}
              onClick={() => {
                changeCards([
                  ...cards,
                  {
                    id: 'category-' + crypto.randomUUID(),
                    title: 'New category',
                    subtitle: '',
                    tabLabel: 'New category',
                    path: '/books',
                    iconKey: 'BookOpen',
                    color: 'blue',
                    badge: '',
                    tags: [],
                    imageAssetId: null,
                    hidden: false,
                  },
                ]);
                setSelected(cards.length);
              }}
            >
              <Plus aria-hidden="true" className="w-3.5 h-3.5" />
              Add category
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-primary admin-btn-sm"
              disabled={busy || dirty || !record || record.status === 'archived' || !can('content.publish')}
              onClick={() => publish(true)}
            >
              Publish categories
            </button>
            {record?.status === 'published' && (
              <button
                type="button"
                className="admin-btn admin-btn-secondary admin-btn-sm"
                disabled={busy || dirty || !can('content.publish')}
                onClick={() => publish(false)}
              >
                Unpublish categories
              </button>
            )}
          </div>
        </div>

        {error && <p role="alert" className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-medium text-red-700">{error}</p>}
        {message && <p role="status" className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-medium text-emerald-800">{message}</p>}
        {busy && <p role="status" className="text-xs text-[#64748B]">Loading...</p>}
        {record?.status === 'archived' && <p role="alert" className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-medium text-amber-900">This page was archived. Category editing is unavailable.</p>}
      </div>

      {/* Main Split Workspace */}
      <div className="grid gap-4 lg:grid-cols-[minmax(260px,1fr)_2fr] items-start">
        {/* Left: Compact Ordered Card List */}
        <div className="bg-white border border-[#E6E8EC] rounded-2xl p-3.5 space-y-2.5 shadow-2xs">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
              Cards ({cards.length})
            </span>
            <span className="text-[11px] text-[#64748B]">Select to edit</span>
          </div>

          <div className="space-y-2">
            {cards.map((item, index) => {
              const isSelected = selected === index;
              return (
                <div
                  key={item.id}
                  className={`rounded-xl border p-2.5 transition ${
                    isSelected
                      ? 'border-[#0A1D3F] bg-[#0A1D3F]/[0.04] ring-1 ring-[#0A1D3F]/10'
                      : 'border-[#E6E8EC] bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left cursor-pointer"
                      aria-pressed={isSelected}
                      onClick={() => setSelected(index)}
                    >
                      <span className={`block text-sm font-bold truncate ${isSelected ? 'text-[#0A1D3F]' : 'text-slate-800'}`}>
                        {item.title}{item.hidden ? ' (hidden)' : ''}
                      </span>
                      <span className="block text-[11px] text-[#64748B] truncate">
                        {item.path} · Tab: {item.tabLabel || item.title}
                      </span>
                    </button>
                  </div>

                  <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between gap-1.5 text-[11px]">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={'Move ' + item.title + ' up'}
                        disabled={locked || index === 0}
                        onClick={() => {
                          const next = [...cards];
                          [next[index - 1], next[index]] = [next[index], next[index - 1]];
                          changeCards(next);
                          setSelected(index - 1);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" /> Move up
                      </button>
                      <button
                        type="button"
                        aria-label={'Move ' + item.title + ' down'}
                        disabled={locked || index === cards.length - 1}
                        onClick={() => {
                          const next = [...cards];
                          [next[index + 1], next[index]] = [next[index], next[index + 1]];
                          changeCards(next);
                          setSelected(index + 1);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" /> Move down
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => {
                        if (window.confirm('Remove "' + item.title + '"? This takes effect after saving and publishing. Its image stays in Media.')) {
                          changeCards(cards.filter((_, i) => i !== index));
                          setSelected(0);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {!cards.length && (
            <p className="text-xs text-[#64748B] p-2">
              No category cards. Add a card or save and publish an empty list to hide all cards.
            </p>
          )}
        </div>

        {/* Right: Live Preview + Card Editor */}
        <form onSubmit={save} className="bg-white border border-[#E6E8EC] rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs" aria-label="Category editor">
          <fieldset disabled={locked} className="space-y-4">
            {card && (
              <>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#0A1D3F]">
                      Editing: {card.title || 'Untitled category'}
                    </h3>
                    <p className="text-[11px] text-[#64748B]">
                      Changes apply to the student page after you save draft and publish.
                    </p>
                  </div>
                </div>

                <CategoryCardPreview card={card} />

                <div className="grid sm:grid-cols-2 gap-3">
                  {textField('title', 'Card title', 100)}
                  {textField('tabLabel', 'Filter tab label', 60)}
                </div>

                {textField('subtitle', 'Description', 300, true)}

                <div className="grid sm:grid-cols-2 gap-3">
                  {selectField('path', 'Destination', categoryRoutes)}
                  {selectField('color', 'Colour', categoryColors)}
                  {selectField('iconKey', 'Icon', categoryIcons)}
                  {textField('badge', 'Badge (optional)', 30)}
                </div>

                <AdminField className="block text-xs font-bold text-[#0A1D3F]">
                  Tags (up to three, separated by commas)
                  <AdminInput
                    value={(card.tags || []).join(', ')}
                    onChange={e => update('tags', e.target.value.split(',').map(value => value.trim()))}
                  />
                </AdminField>

                <MediaPicker key={card.id} purpose="cms" label="Category image" value={card.imageAssetId} onChange={value => update('imageAssetId', value)} />
                <p className="text-xs text-[#64748B]">An attached image replaces the icon. Remove the attachment to use the icon again.</p>

                <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs font-semibold text-[#0A1D3F] cursor-pointer">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 text-[#0A1D3F]"
                    checked={Boolean(card.hidden)}
                    onChange={e => update('hidden', e.target.checked)}
                  />
                  <span>Hide this card and its filter tab</span>
                </label>
              </>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <button
                className="admin-btn admin-btn-accent"
                type="submit"
                disabled={locked || Boolean(error && !record && !cards.length)}
              >
                <Save aria-hidden="true" className="w-4 h-4" />
                Save categories draft
              </button>
              {dirty && (
                <span className="text-xs font-medium text-amber-700">
                  Save draft first, then click Publish categories above to go live.
                </span>
              )}
            </div>
          </fieldset>
        </form>
      </div>
    </section>
  );
}
