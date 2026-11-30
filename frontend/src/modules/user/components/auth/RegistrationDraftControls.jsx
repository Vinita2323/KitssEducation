import { RegistrationSubmission } from './RegistrationSubmission';
import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { httpClient } from '../../../../shared/api/httpClient';
import { authenticatedWrite } from '../../services/authService';
import { contentService } from '../../services/contentService';
export function RegistrationDraftControls({ kind, formData, setFormData, showSubmission = true, onStatusChange, onApplicationChange, uploadSelected = false, beforeSubmit }) {
  const { user, loading: authLoading } = useAuth(); const [params, setParams] = useSearchParams();
  const [saved, setSaved] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const idem = useRef(crypto.randomUUID()), identity = useRef(user?.id), previousIdentity = useRef(user?.id);
  const identityInitialized = useRef(false);
  const generation = useRef(0), pending = useRef({});
  useEffect(() => () => { generation.current++; }, []);
  identity.current = user?.id;
  useEffect(() => { onStatusChange?.(saved?.status); }, [saved?.status, onStatusChange]);
  useEffect(() => { onApplicationChange?.(saved); }, [saved, onApplicationChange]);
  useEffect(() => {
    const controller = new AbortController(), value = params.get('application');
    setSaved(null); setError(''); pending.current = {};
    if (authLoading) return () => controller.abort();
    if (identityInitialized.current && previousIdentity.current && previousIdentity.current !== user?.id) { setFormData(f=>Object.fromEntries(Object.entries(f).map(([k,v])=>[k, typeof v === 'boolean' ? false : v === null ? null : '']))); idem.current=crypto.randomUUID(); }
    identityInitialized.current = true;
    previousIdentity.current=user?.id;
    if (user && value) httpClient.request('/registration-applications/' + encodeURIComponent(value) + '/status', { signal: controller.signal }).then(r => { if (controller.signal.aborted || r.data.kind !== kind) return; setSaved(r.data); setFormData(f => ({ ...f, ...r.data.applicant })); }).catch(e => { if (e.code !== 'ABORTED') setError(e.message); });
    return () => controller.abort();
  }, [user?.id, authLoading, kind]);
  const save = async () => {
    const actingIdentity = user?.id;
    const ticket = generation.current;
    const current = () => ticket === generation.current && identity.current === actingIdentity;
    setBusy(true); setError('');
    try {
      if (formData.aadharNumber) throw new Error('Identity numbers cannot be saved until the privacy policy is approved. Remove this number before saving a draft.');
      const applicant = Object.fromEntries(Object.entries(formData).filter(([name]) => !/File$|Preview$|^aadharNumber$/.test(name)));
      let data = saved ? await authenticatedWrite('/registration-applications/' + saved.id, { applicant, expectedRevision: saved.revision }, 'PATCH') : await authenticatedWrite('/registration-applications', { kind, applicant, idempotencyKey: idem.current });
      if (!current()) return;
      setSaved(data); setFormData(current=>Object.fromEntries(Object.entries(current).map(([key,value])=>[key,value===formData[key] && key in data.applicant ? data.applicant[key] : value]))); const next = new URLSearchParams(params); next.set('application', data.id); if (kind !== 'coaching-profile') next.set('type', kind); setParams(next, { replace: true });
      if (uploadSelected) {
        const config = (await httpClient.request('/public/registration-config')).data;
        if (!current()) return;
        for (const d of config.enabled?.[kind] ? config.policies[kind].documents : []) {
          const file = formData[d.key + 'File'];
          if (!file) continue;
          const cached = pending.current[d.key];
          let asset;
          if (cached?.file === file) {
            try {
              asset = (await httpClient.request('/media/' + cached.asset.id + '/metadata')).data;
              if (asset.status !== 'ready') throw new Error('Asset not ready');
            } catch {
              delete pending.current[d.key];
              asset = await contentService.upload(file, 'registration_document');
            }
          } else {
            asset = await contentService.upload(file, 'registration_document');
          }
          if (!current()) return;
          pending.current[d.key] = { file, asset };
          if (asset.status !== 'ready') throw new Error(d.label + ' is awaiting a security check. Save again to check and attach it.');
          data = await authenticatedWrite('/registration-applications/' + data.id + '/documents', { expectedRevision: data.revision, key: d.key, assetId: asset.id });
          if (!current()) return;
          setSaved(data); delete pending.current[d.key];
          setFormData(v => v[d.key + 'File'] === file ? { ...v, [d.key + 'File']: null, [d.key + 'Preview']: null } : v);
        }
      }
    } catch (e) { if (current()) setError(e.message); } finally { if (current()) setBusy(false); }
  };
  const selectedDocuments = uploadSelected && Object.entries(formData).some(([key,value])=>key.endsWith('File') && value instanceof File);
  const dirty = saved && (selectedDocuments || Object.entries(formData).filter(([key]) => !/File$|Preview$|^aadharNumber$/.test(key)).some(([key, value]) => value !== (saved.applicant?.[key] ?? (typeof value === 'boolean' ? false : ''))));
  return <aside className={showSubmission ? "p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm space-y-3" : "text-sm space-y-3"}>
    {error && <p role="alert" className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">{error}</p>}
    {saved && <p role="status" className="text-xs text-slate-700">Application reference: <strong className="font-mono text-[#0A1D3F]">{saved.reference}</strong>. <Link className="underline font-semibold text-blue-700" to="/my-applications">My applications</Link></p>}
    {user?.emailVerified ? (
      <button
        type="button"
        disabled={busy || (saved && !['draft', 'needs_changes'].includes(saved.status))}
        onClick={save}
        className="bg-[#0A1D3F] hover:bg-[#133C8B] text-white px-4 py-2 rounded-lg text-xs font-semibold disabled:opacity-50 cursor-pointer transition"
      >
        {busy ? 'Saving...' : saved ? 'Save changes' : 'Save & Continue to Submit'}
      </button>
    ) : (
      <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
        Verify your email and sign in above before saving your application.
      </p>
    )}
    {showSubmission && (saved ? busy ? <p role="status" className="text-xs text-slate-600">Saving your application and documents...</p> : dirty && ['draft', 'needs_changes'].includes(saved.status) ? <p className="text-xs text-amber-800">Click "Save changes" above before submitting.</p> : <RegistrationSubmission key={saved.id} application={saved} onChange={setSaved} beforeSubmit={beforeSubmit} /> : <p className="text-xs text-slate-500">Save your details above to attach/verify documents and submit for review.</p>)}
  </aside>;
}

export function useRegistrationFee(kind) {
  const [fee,setFee]=useState('Not configured');
  useEffect(()=>{const c=new AbortController();httpClient.request('/public/registration-config',{signal:c.signal}).then(r=>{const item=r.data.fees?.[kind];setFee(item?.approved ? (item.amountMinor/100).toFixed(2) : 'Not configured');}).catch(()=>{});return()=>c.abort();},[kind]);
  return fee;
}
