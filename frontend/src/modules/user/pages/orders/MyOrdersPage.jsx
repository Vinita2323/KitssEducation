import { RefundRequest } from '../../components/common/RefundRequest';
import { useAuth } from '../../context/AuthContext';
import React, { useState, useEffect, useRef } from "react";
import { ShoppingBag, Download, CreditCard, RotateCcw } from "lucide-react";
import { orderService, orderView } from "../../services/orderService";
import { openRazorpayCheckout } from "../../services/razorpayService";
import { useToast } from "../../context/ToastContext";
import { statusLabel } from "../../../../shared/ui/displayText";
import { Modal } from "../../components/common/Modal";
import { PrimaryButton, SecondaryButton } from "../../components/common/PrimaryButton";
import { SkeletonLoader, EmptyState } from "../../components/common/EmptyState";

export const MyOrdersPage = () => {
  const { user } = useAuth();
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [orders, setOrders] = useState([]);
  const latestOrders = useRef([]); latestOrders.current = orders;
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [receiptSeller, setReceiptSeller] = useState(null);
  const [resumingId, setResumingId] = useState('');
  const { showSuccess, showError } = useToast();

  useEffect(() => {
    setReceiptSeller(null);
    if (!selectedOrder || selectedOrder.orderStatus !== 'captured') return undefined;
    let alive = true;
    orderService.receipt(selectedOrder.id).then(r => {
      if (alive) setReceiptSeller(r?.invoiceDraft?.seller ?? null);
    }).catch(() => {});
    return () => { alive = false; };
  }, [selectedOrder]);

  const reloadOrders = async (signal) => {
    const data = await orderService.getOrders({ page }, signal);
    setOrders(data);
    return data;
  };

  useEffect(() => {
    const controller = new AbortController(); setOrders([]); setSelectedOrder(null);
    const fetchOrders = async (background = false) => {
      try {
        if (!background) setLoading(true);
        const data = await orderService.getOrders({ page }, controller.signal);
        if (!controller.signal.aborted) setOrders(data);
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    const settled = row => row.orderStatus === 'captured' && row.activationStatus === 'applied' && row.refundRequest?.status !== 'pending';
    fetchOrders();
    const timer = setInterval(() => {
      if (document.visibilityState === 'hidden' || (latestOrders.current.length && latestOrders.current.every(settled))) return;
      fetchOrders(true);
    }, 15000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [user?.id, page]);

  const handleResumePayment = async order => {
    setError('');
    setResumingId(order.id);
    try {
      await openRazorpayCheckout({
        orderId: order.id,
        attemptKey: order.attemptId || crypto.randomUUID(),
        onSuccess: async updated => {
          const mapped = orderView(updated);
          setOrders(prev => prev.map(item => item.id === mapped.id ? mapped : item));
          setSelectedOrder(curr => curr?.id === mapped.id ? mapped : curr);
          showSuccess(updated.orderStatus === 'captured' ? 'Payment confirmed! Updating access...' : 'Payment status updated.');
          await reloadOrders().catch(() => {});
        },
        onDismiss: () => setError('Checkout closed. You can retry payment anytime from My Orders.'),
        onFailure: e => {
          setError(e.message);
          showError(e.message);
        }
      });
    } catch (e) {
      setError(e.message);
      showError(e.message);
    } finally {
      setResumingId('');
    }
  };

  const handleDownloadInvoice = async order => {
    try {
      const receipt = await orderService.receipt(order.id);
      const url = URL.createObjectURL(new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = order.reference + '-test-receipt.json'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-[#0A1D3F] tracking-tight">
          My Orders
        </h1>
        <p className="text-xs sm:text-sm text-[#667085] mt-0.5">
          View authoritative Test Mode orders, complete pending checkouts, and download payment receipts. Official tax invoices are unavailable.
        </p>
      </div>

      {error && <p role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">{error}</p>}
      {(orders.length > 0 || page > 1) && (
        <div className="flex gap-3 text-xs items-center">
          <button className="px-2.5 py-1 rounded-lg border border-[#E6E8EC] bg-white disabled:opacity-40 cursor-pointer" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous orders</button>
          <span className="text-[#667085]">Page {page}</span>
          <button className="px-2.5 py-1 rounded-lg border border-[#E6E8EC] bg-white disabled:opacity-40 cursor-pointer" disabled={orders.length < 20} onClick={() => setPage(p => p + 1)}>Next orders</button>
        </div>
      )}
      {/* Orders List */}
      {loading ? (
        <SkeletonLoader type="card" count={3} />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="No Orders Yet"
          description="You haven't purchased any books or coaching passes yet."
        />
      ) : (
        <div className="space-y-3.5">
          {orders.map((order) => {
            const isPaid = order.orderStatus === 'captured';
            return (
              <div
                key={order.id}
                className="bg-white rounded-3xl border border-[#E6E8EC] p-4 sm:p-5 shadow-2xs hover:shadow-xs transition-all space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E6E8EC] pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono font-bold text-[#0A1D3F]">
                      {order.reference || order.id}
                    </span>
                    <span className="text-xs text-[#667085]">• {order.date}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                    <span className={`px-2.5 py-0.5 rounded-full border ${
                      isPaid ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}>
                      {order.simulated ? 'Simulated Test Mode' : 'Test Mode'} • {statusLabel(order.orderStatus)}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                      Access: {statusLabel(order.activationStatus)}
                    </span>
                    {order.refundRequest && (
                      <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                        Refund: {statusLabel(order.refundRequest.status)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-bold px-2 py-0.2 rounded-full bg-blue-50 text-[#0A1D3F]">
                      {order.category}
                    </span>
                    <h3 className="text-sm sm:text-base font-bold text-[#0A1D3F] mt-1">
                      {order.productName}
                    </h3>
                    <p className="text-xs text-[#667085] mt-0.5">
                      Payment: <span className="font-semibold text-[#0A1D3F]">{order.paymentMethod}</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 sm:self-center">
                    <span className="text-base sm:text-lg font-bold text-[#0A1D3F] mr-1">
                      ₹{order.amount}
                    </span>

                    {!isPaid && !order.simulated && order.creationStatus !== 'unknown' && (
                      <button
                        type="button"
                        disabled={resumingId === order.id}
                        onClick={() => handleResumePayment(order)}
                        className="px-3.5 py-1.5 bg-[#FF8A00] hover:bg-[#e57c00] text-white text-xs font-bold rounded-xl transition active:scale-95 shadow-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>{resumingId === order.id ? 'Opening...' : 'Complete Payment'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setSelectedOrder(order)}
                      className="px-3.5 py-1.5 bg-[#0A1D3F] hover:bg-[#133C8B] text-white text-xs font-bold rounded-xl transition active:scale-95 shadow-xs cursor-pointer"
                    >
                      {isPaid ? 'Receipt & Refund' : 'Order Details'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Order Details & Receipt Modal */}
      <Modal
        isOpen={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title="Test Mode Order Details - Not a Tax Invoice"
      >
        {selectedOrder && (
          <div className="space-y-4 text-xs text-[#0A1D3F]">
            {/* Header info */}
            <div className="p-3.5 bg-[#F7F8FA] rounded-2xl border border-[#E6E8EC] space-y-1.5">
              <div className="flex justify-between gap-2">
                <span className="text-[#667085]">Order Reference:</span>
                <span className="font-mono font-bold">{selectedOrder.reference || selectedOrder.id}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#667085]">Date & Time:</span>
                <span>{selectedOrder.date}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#667085]">Payment Method:</span>
                <span>{selectedOrder.paymentMethod}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#667085]">Transaction ID:</span>
                <span className="font-mono">{selectedOrder.transactionId}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#667085]">Status:</span>
                <span>{statusLabel(selectedOrder.orderStatus)} • Access: {statusLabel(selectedOrder.activationStatus)}</span>
              </div>
            </div>

            {/* Line Items */}
            <div>
              <h4 className="font-bold mb-2 uppercase text-[11px] text-[#667085]">
                Purchased Item(s)
              </h4>
              <div className="border border-[#E6E8EC] rounded-xl overflow-hidden divide-y divide-[#E6E8EC]">
                {selectedOrder.items?.map((item, idx) => (
                  <div key={idx} className="p-3 flex justify-between items-center bg-white">
                    <span className="font-bold">{item.name}</span>
                    <span className="font-mono font-bold">₹{item.price}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Totals */}
            <div className="p-3 bg-[#F7F8FA] rounded-xl border border-[#E6E8EC] space-y-1">
              <div className="flex justify-between text-[#667085]">
                <span>Total Amount:</span>
                <span>₹{selectedOrder.originalAmount || selectedOrder.amount}</span>
              </div>
              {selectedOrder.discountAmount > 0 && (
                <div className="flex justify-between text-[#17B26A]">
                  <span>Discount Applied:</span>
                  <span>-₹{selectedOrder.discountAmount}</span>
                </div>
              )}
              <div className="border-t border-[#E6E8EC] pt-1.5 flex justify-between font-bold text-sm text-[#0A1D3F]">
                <span>Order Amount:</span>
                <span className="text-[#FF8A00]">₹{selectedOrder.amount}</span>
              </div>
            </div>

            {(receiptSeller?.sellerName || receiptSeller?.gstin || receiptSeller?.sellerAddress) && (
              <div className="p-3 bg-[#F7F8FA] rounded-xl border border-[#E6E8EC] space-y-0.5 text-[11px] text-[#53647c]">
                <p className="font-bold text-[#0A1D3F] uppercase text-[10px]">Seller / Receipt Details</p>
                {receiptSeller.sellerName && <p className="font-semibold text-[#0A1D3F]">{receiptSeller.sellerName}</p>}
                {receiptSeller.gstin && <p>GSTIN: <span className="font-mono">{receiptSeller.gstin}</span></p>}
                {receiptSeller.sellerAddress && <p>{receiptSeller.sellerAddress}</p>}
              </div>
            )}

            {selectedOrder.orderStatus === 'captured' && (
              <RefundRequest
                key={selectedOrder.id}
                orderId={selectedOrder.id}
                productKind={selectedOrder.product?.kind}
                capturedAt={selectedOrder.capturedAt || selectedOrder.updatedAt || selectedOrder.createdAt}
                existing={selectedOrder.refundRequest}
                onSubmitted={req => {
                  setOrders(prev => prev.map(item => item.id === selectedOrder.id ? { ...item, refundRequest: req } : item));
                  setSelectedOrder(curr => curr ? { ...curr, refundRequest: req } : curr);
                }}
              />
            )}
            {/* Action */}
            <div className="flex flex-wrap gap-2 pt-2">
              {selectedOrder.orderStatus !== 'captured' && !selectedOrder.simulated && selectedOrder.creationStatus !== 'unknown' && (
                <PrimaryButton
                  variant="orange"
                  size="md"
                  fullWidth
                  onClick={() => handleResumePayment(selectedOrder)}
                  icon={CreditCard}
                >
                  Complete Payment Now
                </PrimaryButton>
              )}
              {selectedOrder.orderStatus === 'captured' && (
                <PrimaryButton
                  variant="orange"
                  size="md"
                  fullWidth
                  onClick={() => handleDownloadInvoice(selectedOrder)}
                  icon={Download}
                >
                  Download Test Payment Receipt (JSON)
                </PrimaryButton>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
