import React from 'react';
import { AdminField, AdminTextarea } from '../AdminFields';
import { reasonPrompt, showStamp } from './settingsFormat';

export function Toggle({ checked, onChange, children, help, disabled }) {
  return <AdminField help={help ?? ''} className="flex items-start gap-2 font-semibold"><input type="checkbox" className="mt-1" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} /><span>{children}</span></AdminField>;
}

export function Notice({ tone = 'info', children }) {
  const tones = { info: 'bg-[#eef4fb] border-[#cfdcee] text-[#0A1D3F]', success: 'bg-emerald-50 border-emerald-200 text-emerald-900', warning: 'bg-amber-50 border-amber-200 text-amber-900' };
  return <div className={'rounded-xl border p-3 text-sm ' + tones[tone]}>{children}</div>;
}

// Shared footer for policy forms: a required change reason, the save action and the change history.
const defaultPresets = ['Policy update', 'Fee adjustment', 'Intake status changed'];
export function SaveBar({ reason, setReason, label, busy, disabled, dirty, history = [], extra, reasonPresets = defaultPresets }) {
  return <div className="space-y-3 border-t border-[#e1e7f0] pt-4">
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-[#53647c] mr-1">Quick reasons:</span>
        {reasonPresets.map(preset => (
          <button key={preset} type="button" onClick={() => setReason(preset)} className="rounded-full border border-[#cbd6e5] bg-white px-2.5 py-0.5 text-xs text-[#0A1D3F] hover:bg-[#eef4fb] transition">
            {preset}
          </button>
        ))}
      </div>
      <AdminField className="block" help={reasonPrompt}>
        Reason for this change
        <AdminTextarea
          aria-label="Reason for this change"
          placeholder="Briefly state what you changed and why (required to save changes)..."
          rows={2}
          maxLength={500}
          value={reason}
          onChange={e => setReason(e.target.value)}
        />
      </AdminField>
    </div>
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="submit"
        disabled={busy || disabled || !reason.trim()}
        className="admin-btn admin-btn-primary cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        title={!reason.trim() ? "Enter a reason above to enable saving" : undefined}
      >
        {label}
      </button>
      {extra}
      {dirty && (
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
            Unsaved changes
          </span>
          {!reason.trim() && (
            <span className="text-red-600 font-medium">
              (Please enter a change reason above to enable saving)
            </span>
          )}
        </div>
      )}
    </div>
    {history.length > 0 && <details className="text-sm"><summary className="cursor-pointer font-semibold">Change history</summary>
      <ol className="mt-2 space-y-1">{[...history].reverse().slice(0, 20).map(h => <li key={h.revision}><span className="font-semibold">{showStamp(h.at)}</span> · {h.reason}</li>)}</ol></details>}
  </div>;
}

export function Status({ tone, children }) {
  return <span className={'admin-status admin-status-' + tone}>{children}</span>;
}
