import { statusLabel } from '../../../shared/ui/displayText';
import { AdminField, AdminSelect } from '../components/AdminFields';
import React, { useEffect, useRef, useState } from 'react';
import { contentService } from '../../user/services/contentService';
import { authenticatedWrite } from '../../user/services/authService';
import { Pagination } from '../../user/components/common/Pagination';
import { useAuth } from '../../user/context/AuthContext';
import { useToast } from '../../user/context/ToastContext';
import { useDebouncedValue } from '../../../shared/ui/useDebouncedValue';
import { Image as ImageIcon, Loader2, RefreshCw, Search, UploadCloud } from 'lucide-react';
import { AdminCard, AdminEmpty, AdminMeta, AdminPageHeader, AdminStatus, AdminTable, AdminToolbar } from '../components/AdminUI';

const PURPOSES = ['book_cover', 'book_full', 'book_preview', 'course_thumbnail', 'lesson_video', 'lesson_document', 'banner', 'faculty', 'cms'];
const acceptFor = purpose =>
  purpose === 'lesson_video' ? '.mp4,video/mp4'
    : (purpose.startsWith('book_') && purpose !== 'book_cover') || purpose === 'lesson_document' ? '.pdf'
    : '.png,.jpg,.jpeg,.webp';

const kindLabels = {
  Book: 'Book',
  Banner: 'Banner',
  FacultyProfile: 'Faculty',
  PageContent: 'Page',
  Course: 'Course',
  Lesson: 'Lesson',
  AdmissionApplication: 'Application',
  FranchiseApplication: 'Franchise',
  ExamRecord: 'Result',
};

const formatBytes = bytes => {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
};

export function AdminMediaPage() {
  const { can } = useAuth();
  const { showSuccess, showError } = useToast();
  const fileInputRef = useRef(null);
  const [rows, setRows] = useState([]), [meta, setMeta] = useState(null), [page, setPage] = useState(1);
  const [status, setStatus] = useState(''), [filterPurpose, setFilterPurpose] = useState(''), [search, setSearch] = useState('');
  const [uploadPurpose, setUploadPurpose] = useState('book_cover');
  const [scanner, setScanner] = useState(false), [scannerUp, setScannerUp] = useState(false);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [uploading, setUploading] = useState(false), [uploadProgress, setUploadProgress] = useState(''), [version, setVersion] = useState(0);
  const debouncedSearch = useDebouncedValue(search, 300);

  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    contentService.adminList('/admin/media', {
      page,
      includeRefs: '1',
      ...(status ? { status } : {}),
      ...(filterPurpose ? { purpose: filterPurpose } : {}),
      ...(debouncedSearch.trim() ? { q: debouncedSearch.trim() } : {}),
    }, controller.signal)
      .then(r => {
        setRows(r.data);
        setMeta(r.meta);
        setScanner(r.scannerConfigured);
        setScannerUp(r.scannerAvailable ?? r.scannerConfigured);
      })
      .catch(e => { if (e.code !== 'ABORTED') setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [page, status, filterPurpose, debouncedSearch, version]);

  const mutate = async (action, successMessage) => {
    setError('');
    setBusy(true);
    try {
      await action();
      setVersion(v => v + 1);
      if (successMessage) showSuccess(successMessage);
    } catch (e) {
      setError(e.message);
      showError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleUpload = async file => {
    if (!file) return;
    setError('');
    setUploading(true);
    setUploadProgress(`Uploading ${file.name}...`);
    try {
      const asset = await contentService.upload(file, uploadPurpose, crypto.randomUUID(), msg => {
        if (msg) setUploadProgress(msg);
      });
      showSuccess(asset.status === 'ready' ? `${file.name} uploaded and ready.` : `${file.name} uploaded (status: ${statusLabel(asset.status)}).`);
      setUploadProgress('');
      setVersion(v => v + 1);
    } catch (e) {
      setError(e.message || 'Upload failed');
      showError(e.message || 'Upload failed');
      setUploadProgress('');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-5 text-[#0A1D3F]">
      <AdminPageHeader
        title="Media Management"
        description={
          <>
            {scanner && scannerUp
              ? 'Security checks are available. Only files that pass can be used.'
              : scanner
              ? 'The virus scanner is offline. New uploads stay private until it is running again; rescans are paused until then.'
              : 'File security checks are unavailable. Uploads stay private and cannot be used until they pass a scan. Contact your site administrator.'}{' '}
            Catalog and CMS files only; registration, franchise, and result import files live in their own review sections.
          </>
        }
      />

      <AdminToolbar>
        <div className="relative flex-1 min-w-[200px]">
          <Search aria-hidden="true" className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            aria-label="Search media files"
            placeholder="Search filename..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
            className="w-full pl-9 pr-3 py-2 border border-[#E2E8F0] rounded-xl text-sm bg-white focus:outline-none focus:border-[#0A1D3F]"
          />
        </div>
        <AdminSelect
          aria-label="Filter by purpose"
          value={filterPurpose}
          onChange={e => { setFilterPurpose(e.target.value); setPage(1); }}
          className="p-2 border rounded-xl"
        >
          <option value="">All purposes</option>
          {PURPOSES.map(p => <option key={p} value={p}>{statusLabel(p)}</option>)}
        </AdminSelect>
        <AdminSelect
          aria-label="Media status"
          value={status}
          onChange={e => { setStatus(e.target.value); setPage(1); }}
          className="p-2 border rounded-xl"
        >
          <option value="">All active states</option>
          {['quarantined', 'ready', 'deleting', 'deleted', 'failed'].map(s => (
            <option key={s} value={s}>{statusLabel(s)}</option>
          ))}
        </AdminSelect>
        <button onClick={() => setVersion(v => v + 1)} className="admin-btn admin-btn-secondary admin-toolbar-end">
          <RefreshCw aria-hidden="true" size={15} />Refresh media
        </button>
      </AdminToolbar>

      {error && <p role="alert" className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-semibold">{error}</p>}
      {busy && <p role="status" className="admin-meta">Loading…</p>}

      <AdminTable>
        <table className="w-full text-sm">
          <thead>
            <tr>
              {['Preview / Name', 'Purpose & Size', 'State / Usage', 'Actions'].map(t => (
                <th key={t} className="p-3 text-left">{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(row => {
              const isImageReady = row.status === 'ready' && row.mime?.startsWith('image/');
              const isReferenced = row.inUse === true;
              const usageText = isReferenced
                ? `In use (${(row.referenceKinds ?? []).map(k => kindLabels[k] || k).join(', ') || `${row.referenceCount || 1} link`})`
                : row.inUse === false && !['deleted', 'failed'].includes(row.status)
                ? 'Unused'
                : null;
              const cannotDelete = busy || !can('media.write') || ['deleted', 'failed'].includes(row.status) || isReferenced;
              return (
                <tr key={row.id}>
                  <td>
                    <div className="flex items-center gap-3 min-w-0">
                      {isImageReady ? (
                        <img
                          src={'/api/v1/media/' + row.id + '/content'}
                          alt={row.originalName}
                          className="w-10 h-10 rounded-lg object-cover border border-[#E2E8F0] bg-white shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-[#F1F5F9] text-[#64748B] flex items-center justify-center shrink-0">
                          <ImageIcon className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold break-words [overflow-wrap:anywhere] text-[#0A1D3F]">{row.originalName}</p>
                        <p className="admin-meta font-mono text-[11px]" title={row.id}>{row.id.slice(-8)}</p>
                      </div>
                    </div>
                  </td>
                  <td>
                    <p className="font-medium text-xs text-[#0A1D3F]">{statusLabel(row.purpose)}</p>
                    <AdminMeta>{formatBytes(row.bytes)}</AdminMeta>
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-1.5">
                      <AdminStatus value={row.status} />
                      {row.scan?.status && <AdminStatus value={row.scan.status} />}
                      {usageText && (
                        <AdminStatus tone={isReferenced ? 'neutral' : 'warning'} value={isReferenced ? 'in_use' : 'unused'}>
                          {usageText}
                        </AdminStatus>
                      )}
                    </div>
                  </td>
                  <td>
                    <div className="admin-actions">
                      {row.status === 'quarantined' && (
                        <button
                          className="admin-btn admin-btn-secondary admin-btn-sm"
                          disabled={busy || !can('media.write') || !scanner || !scannerUp}
                          title={scanner && !scannerUp ? 'Virus scanner is offline. Rescans will work once it is running.' : undefined}
                          onClick={() => mutate(() => authenticatedWrite('/admin/media/' + row.id + '/scan', { expectedRevision: row.revision }), 'Rescan triggered.')}
                        >
                          Rescan
                        </button>
                      )}
                      {row.status === 'ready' && (
                        <a
                          className="admin-btn admin-btn-ghost admin-btn-sm"
                          href={'/api/v1/media/' + row.id + '/content'}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Inspect clean file
                        </a>
                      )}
                      <button
                        className="admin-btn admin-btn-danger admin-btn-sm"
                        disabled={cannotDelete}
                        title={isReferenced ? 'Detach this file from published or draft content before deleting.' : undefined}
                        onClick={() => {
                          if (confirm('Delete this unused media file permanently?')) {
                            mutate(() => authenticatedWrite('/media/' + row.id, { expectedRevision: row.revision }, 'DELETE'), 'Media deleted.');
                          }
                        }}
                      >
                        {isReferenced ? 'In use' : 'Delete'}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!rows.length && !busy && <AdminEmpty icon={ImageIcon}><p>No media records.</p></AdminEmpty>}
      </AdminTable>
      <Pagination meta={meta} onChange={setPage} loading={busy} />

      {can('media.write') && (
        <AdminCard title="Upload directly to library">
          <div className="flex flex-col sm:flex-row sm:items-end gap-3 justify-between">
            <div className="flex flex-col sm:flex-row sm:items-end gap-3 flex-1 min-w-0">
              <AdminField className="block text-xs sm:w-64">
                Upload purpose
                <AdminSelect
                  aria-label="Media purpose"
                  className="p-2 border border-[#E2E8F0] rounded-xl bg-white w-full mt-1"
                  value={uploadPurpose}
                  onChange={e => setUploadPurpose(e.target.value)}
                >
                  {PURPOSES.map(p => (
                    <option key={p} value={p}>{statusLabel(p)}</option>
                  ))}
                </AdminSelect>
              </AdminField>
              <p className="text-xs text-[#64748B] pb-1">
                {uploading ? uploadProgress : `Accepted: ${acceptFor(uploadPurpose)}. Tip: you can also upload directly inside Books, Coaching, and Content editors.`}
              </p>
            </div>
            <div className="shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                aria-label="Upload media file"
                accept={acceptFor(uploadPurpose)}
                className="hidden"
                disabled={uploading}
                onChange={e => handleUpload(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="admin-btn admin-btn-secondary inline-flex items-center gap-2 cursor-pointer"
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4 text-[#FF8A00]" />}
                <span>{uploading ? 'Uploading...' : 'Choose & Upload File'}</span>
              </button>
            </div>
          </div>
        </AdminCard>
      )}
    </div>
  );
}
