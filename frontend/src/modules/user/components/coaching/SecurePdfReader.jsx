import { PdfCanvas } from './PdfCanvas';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Bookmark, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, List } from 'lucide-react';
import { httpClient } from '../../../../shared/api/httpClient';
import { authenticatedWrite } from '../../services/authService';
import { useAuth } from '../../context/AuthContext';
export function SecurePdfReader({
  bookId,
  courseId
}) {
  const {
    user
  } = useAuth();
  const [state, setState] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [zoom, setZoom] = useState(100),
    [toc, setToc] = useState(false);
  const suffix = courseId ? '?courseId=' + encodeURIComponent(courseId) : '';
  useEffect(() => {
    const controller = new AbortController();
    setState(null);
    setError('');
    const load = async () => {
      try {
        const r = await httpClient.request('/me/books/' + bookId + '/state' + suffix, {
          signal: controller.signal
        });
        setState(r.data);
      } catch (e) {
        if (e.code !== 'ABORTED') {
          setState(null);
          setError(e.message);
        }
      }
    };
    load();
    const timer = setInterval(load, 60000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [bookId, courseId, user?.id]);
  async function mutate(path, method, fields) {
    setBusy(true);
    setError('');
    try {
      setState(await authenticatedWrite('/me/books/' + bookId + path, {
        ...fields,
        expectedRevision: state.revision,
        ...(courseId ? {
          courseId
        } : {})
      }, method));
    } catch (e) {
      setError(e.message);
      try {
        setState((await httpClient.request('/me/books/' + bookId + '/state' + suffix)).data);
      } catch {
        setState(null);
      }
    } finally {
      setBusy(false);
    }
  }
  function jumpToPage(rawValue) {
    if (busy || !state) return;
    const page = Number(rawValue);
    if (Number.isInteger(page) && page >= 1 && page <= state.pageCount && page !== state.currentPage) {
      mutate('/progress', 'PUT', { currentPage: page });
    }
  }
  if (!state) return <div className="p-6 bg-white rounded-2xl border border-[#E6E8EC] max-w-md mx-auto mt-8 space-y-3 text-center" role={error ? 'alert' : 'status'}><h1 className="font-bold text-[#0A1D3F]">{error ? 'Book unavailable' : 'Loading secure PDF…'}</h1>{error && <p className="text-xs text-[#667085]">{error}</p>}<Link className="inline-block text-xs font-bold text-[#FF8A00] hover:underline" to={courseId ? '/coaching/' + courseId + '/dashboard' : '/my-books'}>Back to library</Link></div>;
  return <div className="w-full h-full flex flex-col max-w-5xl mx-auto min-w-0">
    <div className="shrink-0 z-20 bg-white border-b sm:border sm:rounded-b-2xl border-[#E6E8EC] shadow-xs overflow-hidden">
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 px-3 py-2.5">
        <Link aria-label="Back to library" to={courseId ? '/coaching/' + courseId + '/dashboard' : '/my-books'} className="p-1.5 rounded-lg text-[#0A1D3F] hover:bg-slate-100 transition"><ArrowLeft size={18} /></Link>
        <h1 className="font-bold text-sm sm:text-base text-[#0A1D3F] basis-full sm:basis-auto order-first sm:order-none sm:flex-1 min-w-0 truncate">{state.title}</h1>
        <button aria-label="Contents and bookmarks" onClick={() => setToc(!toc)} className={`p-1.5 rounded-lg transition cursor-pointer ${toc ? 'bg-[#0A1D3F] text-white' : 'text-[#0A1D3F] hover:bg-slate-100'}`} title="Contents & bookmarks"><List size={18} /></button>
        <div className="flex items-center gap-1 bg-slate-50 border border-[#E6E8EC] rounded-xl px-1.5 py-0.5">
          <button aria-label="Previous page" disabled={busy || state.currentPage <= 1} onClick={() => mutate('/progress', 'PUT', {
            currentPage: state.currentPage - 1
          })} className="p-1 rounded-lg hover:bg-white disabled:opacity-35 cursor-pointer"><ChevronLeft size={16} /></button>
          <label className="text-xs font-medium text-[#475569] flex gap-1 items-center">Page <input aria-label="PDF page" type="number" key={state.currentPage} defaultValue={state.currentPage} min="1" max={state.pageCount} disabled={busy} onBlur={e => jumpToPage(e.target.value)} onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                jumpToPage(e.currentTarget.value);
              }
            }} className="w-12 text-center bg-white border border-slate-200 rounded-md py-0.5 text-xs font-bold text-[#0A1D3F]" /> / {state.pageCount}</label>
          <button aria-label="Next page" disabled={busy || state.currentPage >= state.pageCount} onClick={() => mutate('/progress', 'PUT', {
            currentPage: state.currentPage + 1
          })} className="p-1 rounded-lg hover:bg-white disabled:opacity-35 cursor-pointer"><ChevronRight size={16} /></button>
        </div>
        <button aria-label="Toggle bookmark" aria-pressed={state.bookmarkPages.includes(state.currentPage)} disabled={busy} onClick={() => mutate('/bookmarks/' + state.currentPage, state.bookmarkPages.includes(state.currentPage) ? 'DELETE' : 'PUT', {})} className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer" title="Bookmark page"><Bookmark size={18} fill={state.bookmarkPages.includes(state.currentPage) ? '#FF8A00' : 'none'} className={state.bookmarkPages.includes(state.currentPage) ? 'text-[#FF8A00]' : 'text-[#0A1D3F]'} /></button>
        <div className="flex items-center gap-0.5 bg-slate-50 border border-[#E6E8EC] rounded-xl px-1.5 py-0.5">
          <button aria-label="Zoom out" onClick={() => setZoom(v => Math.max(50, v - 10))} className="p-1 rounded-lg hover:bg-white cursor-pointer"><ZoomOut size={16} /></button>
          <span className="text-[11px] font-bold text-[#0A1D3F] w-9 text-center">{zoom}%</span>
          <button aria-label="Zoom in" onClick={() => setZoom(v => Math.min(200, v + 10))} className="p-1 rounded-lg hover:bg-white cursor-pointer"><ZoomIn size={16} /></button>
        </div>
      </div>
      <div className="h-1 w-full bg-slate-100" aria-hidden="true">
        <div className="h-full bg-[#FF8A00] transition-all duration-300" style={{ width: `${Math.min(100, Math.max(0, state.percentage || 0))}%` }} />
      </div>
    </div>
    <div className="flex-1 overflow-y-auto space-y-3 p-2.5 sm:p-4">
      {error && <p role="alert" className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">{error}</p>}
      {toc && <aside className="bg-white border border-[#E6E8EC] rounded-2xl p-3.5 flex flex-wrap gap-2 shadow-2xs"><h2 className="text-xs font-bold uppercase tracking-wider text-[#64748B] w-full">Contents &amp; Bookmarks</h2>{state.toc.map((item, i) => <button disabled={busy} key={i} onClick={() => mutate('/progress', 'PUT', {
          currentPage: item.page
        })} className="px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-medium text-[#0A1D3F] cursor-pointer">{item.title} · p.{item.page}</button>)}{state.bookmarkPages.map(page => <button disabled={busy} key={'b' + page} onClick={() => mutate('/progress', 'PUT', {
          currentPage: page
        })} className="px-2.5 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 border border-orange-200 text-xs font-semibold text-[#FF8A00] cursor-pointer">Bookmark p.{page}</button>)}{!state.toc.length && !state.bookmarkPages.length && <p className="text-xs text-[#667085]">No contents or bookmarks yet.</p>}</aside>}
      <PdfCanvas title="Secure book PDF" url={state.contentUrl} pageCount={state.pageCount} page={state.currentPage} zoom={zoom}/>
      <p className="text-[11px] text-[#667085] text-center pb-2">{state.percentage}% read · Progress &amp; bookmarks sync automatically across devices.</p>
    </div>
  </div>;
}
