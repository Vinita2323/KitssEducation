import { useEffect, useState } from 'react';
import { httpClient } from '../../../../shared/api/httpClient';
import { readOptions } from '../../services/collegeService';
import { useAuth } from '../../context/AuthContext';

export function useOriginalRegistration(kind, formData, setFormData, setErrors) {
  const { user } = useAuth();
  const [config, setConfig] = useState(null), [taxonomy, setTaxonomy] = useState({}), [application, setApplication] = useState(null);
  useEffect(() => {
    const c = new AbortController();
    httpClient.request('/public/registration-config', { signal: c.signal }).then(r => { if (!c.signal.aborted) setConfig(r.data); }).catch(() => {});
    Promise.all(['state', 'class', 'board', 'program', 'language', 'experience'].map(async type => [type, await readOptions('/taxonomies', { kind: type }, c.signal)])).then(entries => { if (!c.signal.aborted) setTaxonomy(Object.fromEntries(entries)); }).catch(() => {});
    return () => c.abort();
  }, [kind]);
  useEffect(() => {
    if (user?.emailVerified) { const key = kind === 'tuition' ? 'emailId' : 'email'; setFormData(v => ({ ...v, [key]: v[key] || user.email })); }
  }, [user?.id, user?.emailVerified, kind]);
  const policy = config?.policies?.[kind], enabled = Boolean(config?.enabled?.[kind]);
  const norm = k => String(k || '').replace(/[-_\s]/g, '').toLowerCase();
  const findDoc = key => policy?.documents?.find(d => d.key === key || norm(d.key) === norm(key));
  const canChooseDocument = key => enabled && Boolean(findDoc(key));
  const chooseDocument = (key, file) => {
    const doc = findDoc(key);
    if (!file || !enabled || !doc) return;
    if (!(policy?.upload?.mime || ['application/pdf', 'image/png', 'image/jpeg']).includes(file.type) || file.size > (policy?.upload?.maxBytes || 10485760)) {
      setErrors(v => ({ ...v, [key]: 'Choose a document of the allowed type and size.', [doc.key]: 'Choose a document of the allowed type and size.' }));
      return;
    }
    setErrors(v => ({ ...v, [key]: '', [doc.key]: '' }));
    setFormData(v => ({
      ...v,
      [key + 'File']: file,
      [key + 'Preview']: null,
      [doc.key + 'File']: file,
      [doc.key + 'Preview']: null
    }));
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => setFormData(v => (v[key + 'File'] === file || v[doc.key + 'File'] === file) ? {
        ...v,
        [key + 'Preview']: reader.result,
        [doc.key + 'Preview']: reader.result
      } : v);
      reader.readAsDataURL(file);
    }
  };
  const choices = (type, selected, parentLabel) => {
    let items = taxonomy[type] || [];
    if (type === 'class' && parentLabel) {
      const board = (taxonomy.board || []).find(b => b.label === parentLabel);
      if (board) {
        const scoped = items.filter(c => c.parentIds?.includes(board.id));
        if (scoped.length) items = scoped;
      }
    }
    return [...new Set([...items.map(v => v.label), ...(selected ? [selected] : [])])];
  };
  return { kind, enabled, user, config, policy, application, setApplication, canChooseDocument, chooseDocument, choices };
}
