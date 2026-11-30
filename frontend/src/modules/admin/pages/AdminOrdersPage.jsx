import { statusLabel, userMessage } from '../../../shared/ui/displayText';
import { AdminSelect } from '../components/AdminFields';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { httpClient } from '../../../shared/api/httpClient';
import { authenticatedWrite } from '../../user/services/authService';
import { useAuth } from '../../user/context/AuthContext';
import { Pagination } from '../../user/components/common/Pagination';
import { RefreshCw, Receipt, Search } from 'lucide-react';
import { useDialogFocus } from '../../../shared/ui/useDialogFocus';
import { useDebouncedValue } from '../../../shared/ui/useDebouncedValue';
import { AdminCard, AdminEmpty, AdminMeta, AdminPageHeader, AdminStatus, AdminTable, AdminToolbar } from '../components/AdminUI';

export function AdminOrdersPage() {
  const {can}=useAuth();const [page,setPage]=useState(1),[status,setStatus]=useState(''),[queue,setQueue]=useState(''),[search,setSearch]=useState(''),[data,setData]=useState({data:[]}),[error,setError]=useState(''),[version,setVersion]=useState(0),[selected,setSelected]=useState(null);
  const debouncedSearch = useDebouncedValue(search, 300);
  useEffect(()=>{const c=new AbortController();setSelected(null);const q=new URLSearchParams({page:String(page),...(status?{status}:{}),...(queue?{reconciliation:queue}:{}),...(debouncedSearch.trim()?{q:debouncedSearch.trim()}:{})});httpClient.request('/admin/orders?'+q,{signal:c.signal}).then(setData).catch(e=>{if(e.code!=='ABORTED')setError(e.message);});return()=>c.abort();},[page,status,queue,debouncedSearch,version]);
  // A proper modal (focus kept inside, page behind inert, Escape closes) like the other admin dialogs.
  const detailsDialog=useDialogFocus(Boolean(selected),()=>setSelected(null));
  const detail=async row=>{try{setSelected((await httpClient.request('/admin/orders/'+row.id)).data);}catch(e){setError(e.message);}};
  const reconcile=async row=>{try{await authenticatedWrite('/admin/orders/'+row.id+'/reconcile',{});setVersion(v=>v+1);}catch(e){setError(e.message);}};
  return <div className="space-y-5 text-[#0A1D3F]">
    <AdminPageHeader title={<>Orders &amp; Payment Review</>} description="Test Mode only. Search student orders, inspect payment status with Razorpay, and retry pending checks. An unpaid order cannot be marked paid." />
    <AdminToolbar>
      <div className="relative flex-1 min-w-[220px]">
        <Search aria-hidden="true" className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          aria-label="Search orders"
          placeholder="Search reference, product, student name or email..."
          value={search}
          onChange={e => { setSearch(e.target.value); setPage(1); }}
          className="w-full pl-9 pr-3 py-2 border border-[#E2E8F0] rounded-xl text-sm bg-white focus:outline-none focus:border-[#0A1D3F]"
        />
      </div>
      <AdminSelect aria-label="Payment status filter" className="border rounded-xl p-2" value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}><option value="">All payment states</option>{['pending','authorized','failed','captured'].map(s=><option key={s} value={s}>{statusLabel(s)}</option>)}</AdminSelect>
      <AdminSelect aria-label="Payment check filter" className="border rounded-xl p-2" value={queue} onChange={e=>{setQueue(e.target.value);setPage(1);}}><option value="">All sync states</option>{['pending','leased','dead','done'].map(s=><option key={s} value={s}>{statusLabel(s)}</option>)}</AdminSelect>
      <button onClick={()=>setVersion(v=>v+1)} className="admin-btn admin-btn-secondary admin-toolbar-end"><RefreshCw aria-hidden="true" size={15}/>Refresh orders</button>
    </AdminToolbar>
    {error&&<p role="alert" className="text-red-700">{error}</p>}
    <AdminTable><table className="w-full text-sm"><thead><tr>{['Order & Student','Product & Amount','Payment & Access','Sync State','Actions'].map(t=><th key={t} className="p-3 text-left">{t}</th>)}</tr></thead><tbody>{data.data.map(row=>{
      const settled = row.orderStatus === 'captured' && row.activationStatus === 'applied' && row.reconciliation.state === 'done';
      return <tr key={row.id}>
      <td>
        <p className="font-mono font-semibold text-xs text-[#0A1D3F] break-all">{row.reference}</p>
        {(row.studentName || row.studentEmail) && <p className="text-xs font-medium text-[#0A1D3F] mt-0.5">{row.studentName || 'Student'}{row.studentEmail ? ` • ${row.studentEmail}` : ''}</p>}
        <AdminMeta>{row.simulated?'Simulated Test Mode':'Razorpay Test Mode'}</AdminMeta>
      </td>
      <td><p className="break-words">{row.product.title}</p><p className="font-semibold tabular-nums">INR {(row.amountMinor/100).toFixed(2)}</p></td>
      <td><p>{statusLabel(row.orderStatus)} / {statusLabel(row.activationStatus)}</p><AdminMeta>Payment: {statusLabel(row.paymentStatus)}</AdminMeta>{row.refundRequest && <div className="mt-1">{can('refunds.read') ? <Link to="/admin/refunds" className="inline-flex items-center text-[10px] font-bold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 hover:bg-amber-100">Refund: {statusLabel(row.refundRequest.status)}</Link> : <span className="inline-flex items-center text-[10px] font-bold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">Refund: {statusLabel(row.refundRequest.status)}</span>}</div>}</td>
      <td><AdminStatus value={row.reconciliation.state} /><AdminMeta>{userMessage(row.reconciliation.lastError)}</AdminMeta></td>
      <td><div className="admin-actions"><button onClick={()=>detail(row)} className="admin-btn admin-btn-ghost admin-btn-sm">Payment details</button>{!settled && <button disabled={!can('commerce.reconcile')} onClick={()=>reconcile(row)} className="admin-btn admin-btn-secondary admin-btn-sm">Check payment status</button>}</div></td>
    </tr>;})}</tbody></table>{!data.data.length&&<AdminEmpty icon={Receipt}><p>No matching orders.</p></AdminEmpty>}</AdminTable>
    <Pagination meta={data.meta} onChange={setPage}/>
    {selected && (
      <div
        className="fixed inset-0 z-50 bg-[#0A1D3F]/70 p-3 sm:p-4 flex items-center justify-center overflow-y-auto animate-in fade-in duration-150"
        onClick={e => { if (e.target === e.currentTarget) setSelected(null); }}
      >
        <AdminCard
          ref={detailsDialog}
          role="dialog"
          aria-modal="true"
          tabIndex={-1}
          aria-label="Payment details"
          title="Payment details"
          actions={<button type="button" onClick={() => setSelected(null)} className="admin-btn admin-btn-ghost admin-btn-sm" aria-label="Close payment details">Close</button>}
          bodyClassName="space-y-3 text-sm"
          className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-white rounded-2xl shadow-2xl text-left"
        >
          {(selected.studentName || selected.studentEmail) && (
            <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-200/70 text-xs">
              <span className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block">Student / Buyer</span>
              <p className="font-semibold text-[#0A1D3F] mt-0.5">
                {selected.studentName || 'Student'} {selected.studentEmail ? `(${selected.studentEmail})` : ''} {selected.studentPublicId ? `• ${selected.studentPublicId}` : ''}
              </p>
            </div>
          )}
          <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] space-y-1">
            <span className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block">Reference & Provider</span>
            <p className="font-mono text-xs break-all text-[#0A1D3F]">
              {selected.reference} / {selected.providerOrderId||'No Razorpay order'} / {selected.capturedPaymentId||'No confirmed payment'}
            </p>
          </div>
          {selected.investigation && <p className="p-2.5 rounded-lg bg-amber-50 text-amber-800 text-xs font-semibold">{selected.investigation}</p>}
          <div className="space-y-1.5">
            <span className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block">Payment Verification Attempts</span>
            {selected.attempts?.length ? selected.attempts.map((a,i)=><p key={i} className="text-xs text-[#53647c] break-all p-1.5 bg-gray-50 rounded-lg">{a.paymentId}: <strong className="text-[#0A1D3F]">{a.status}</strong>; verified through {a.source}</p>) : <p className="text-xs text-[#64748B]">No attempts recorded.</p>}
          </div>
          {selected.eventHistory?.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block">Event History</span>
              {selected.eventHistory.map(e=><p key={e.id} className="text-xs text-[#53647c] break-all p-1.5 bg-gray-50 rounded-lg">Event {e.id}: <strong className="text-[#0A1D3F]">{e.state}</strong>; attempts {e.attempts}; {e.lastError||'No processing error'}</p>)}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
            <AdminMeta>Tax invoices and automated refunds are not available here.</AdminMeta>
            <div className="flex items-center gap-2">
              {selected.refundRequest && can('refunds.read') && (
                <Link to="/admin/refunds" className="text-xs font-semibold text-blue-700 underline">
                  Open refund review
                </Link>
              )}
              {can('commerce.reconcile') && (
                <button type="button" onClick={() => reconcile(selected)} className="admin-btn admin-btn-secondary admin-btn-sm">
                  Check status now
                </button>
              )}
            </div>
          </div>
        </AdminCard>
      </div>
    )}
  </div>;
}
