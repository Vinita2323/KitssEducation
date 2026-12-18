import React, { useState, useEffect } from "react";
import { BottomSheet } from "../common/Modal";
import { PrimaryButton } from "../common/PrimaryButton";
import { bookService } from "../../services/bookService";

export const BookPreviewModal = ({ isOpen, onClose, book }) => {
  const [assets, setAssets] = useState([]), [error, setError] = useState(''), [loading, setLoading] = useState(false);
  useEffect(() => { const controller = new AbortController(); if (isOpen && book?.id) { setLoading(true); setAssets([]); setError(''); bookService.getPreview(book.id, controller.signal).then(setAssets).catch(e => { if (!controller.signal.aborted) setError(e.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); }); } return () => controller.abort(); }, [isOpen, book?.id]);
  if (!book) return null;
  return <BottomSheet isOpen={isOpen} onClose={onClose} title={`Sample: ${book.title}`}><div className="space-y-4">
    <p className="text-xs text-[#667085]">You can preview the available sample pages. Full reading requires access to the book.</p>
    {loading && <p role="status">Loading public samples…</p>}{error && <p role="alert" className="text-red-700 text-sm">{error}</p>}
    {!loading && !error && !assets.length && <p>No public sample has been approved.</p>}
    {assets.map(asset => <div key={asset.id} className="border border-[#E6E8EC] rounded-xl p-3 bg-slate-50 space-y-2.5"><object aria-label="Public book sample" data={asset.url} type="application/pdf" className="w-full h-[46vh] min-h-56 rounded-lg bg-white"><div className="h-full flex flex-col items-center justify-center p-4 text-center text-xs text-[#667085] space-y-2"><p>Inline PDF preview is not supported in this browser.</p><a className="inline-flex items-center justify-center px-3 py-2 rounded-lg bg-[#0A1D3F] text-white font-semibold hover:bg-[#133C8B] transition" href={asset.url} target="_blank" rel="noopener noreferrer">Open approved public sample ({asset.pageCount} {asset.pageCount === 1 ? 'page' : 'pages'})</a></div></object><a className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A1D3F] hover:text-[#FF8A00] underline" href={asset.url} target="_blank" rel="noopener noreferrer">Open approved public sample ({asset.pageCount} {asset.pageCount === 1 ? 'page' : 'pages'})</a></div>)}
    <PrimaryButton variant="orange" fullWidth onClick={onClose}>Close Preview</PrimaryButton>
  </div></BottomSheet>;
};
