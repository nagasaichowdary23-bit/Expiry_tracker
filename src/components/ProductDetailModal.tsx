import React, { useEffect, useState } from 'react';
import { Archive, Check, Clock, Edit3, RotateCcw, Trash2, X, AlertTriangle } from 'lucide-react';
import { apiRequest } from '../api.ts';
import { formatDatePreference, formatMoney, formatTimestampInTz } from '../i18n.ts';
import type { FamilyRole, Product, ProductHistoryEntry } from '../types.ts';
import { ProductImage } from './BrandMark.tsx';

interface ProductDetailModalProps {
  productId: string;
  dateFormat: string;
  viewerTimezone: string;
  onClose: () => void;
  onEdit: (product: Product) => void;
  onChanged: () => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  productId,
  dateFormat,
  viewerTimezone,
  onClose,
  onEdit,
  onChanged,
}) => {
  const [product, setProduct] = useState<Product | null>(null);
  const [accessRole, setAccessRole] = useState<FamilyRole>('viewer');
  const [history, setHistory] = useState<ProductHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        product: Product;
        accessRole: FamilyRole;
        history: ProductHistoryEntry[];
      }>(`/api/products/${productId}`);
      setProduct(res.product);
      setAccessRole(res.accessRole);
      setHistory(res.history);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [productId]);

  const canModify = accessRole === 'owner' || accessRole === 'manager';
  const canDelete = accessRole === 'owner';

  const updateStatus = async (status: 'active' | 'consumed' | 'expired_discarded' | 'archived') => {
    if (!product) return;
    setBusy(true);
    try {
      await apiRequest(`/api/products/${product.id}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      onChanged();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const adjustQuantity = async (delta: number) => {
    if (!product) return;
    const next = Math.max(0, Number((product.quantity + delta).toFixed(2)));
    setBusy(true);
    try {
      await apiRequest(`/api/products/${product.id}`, {
        method: 'PUT',
        body: JSON.stringify({ quantity: next }),
      });
      await load();
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (permanent = false) => {
    if (!product) return;
    setBusy(true);
    try {
      await apiRequest(`/api/products/${product.id}?permanent=${permanent ? 'true' : 'false'}`, {
        method: 'DELETE',
      });
      onChanged();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async () => {
    if (!product) return;
    setBusy(true);
    try {
      await apiRequest(`/api/products/${product.id}/restore`, { method: 'POST' });
      onChanged();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-zinc-800">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100">
            Product Details &amp; History
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {loading || !product ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading product record...</div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row gap-5">
                <div className="w-full sm:w-40 h-40 rounded-xl overflow-hidden border border-slate-200 dark:border-zinc-800 shrink-0">
                  <ProductImage
                    src={product.imageUrl}
                    alt={product.name}
                    fallbackLabel={product.name}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    {product.category} · {product.storageLocation}
                    {product.brand ? ` · ${product.brand}` : ''}
                  </p>
                  <h3 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-zinc-100">
                    {product.name}
                  </h3>
                  <p
                    className={`mt-2 text-sm font-semibold tabular-nums ${
                      product.expiry.status === 'expired'
                        ? 'text-rose-600 dark:text-rose-400'
                        : product.expiry.status === 'expiring_today' ||
                            product.expiry.status === 'expiring_very_soon'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {product.expiry.label}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500 dark:text-zinc-400">Quantity:</span>
                      {canModify && product.status === 'active' ? (
                        <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 px-1.5 py-0.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void adjustQuantity(-1)}
                            className="px-2 py-0.5 font-bold hover:bg-slate-100 dark:hover:bg-zinc-800 rounded cursor-pointer"
                          >
                            -
                          </button>
                          <span className="px-2 font-mono tabular-nums font-semibold">
                            {product.quantity} {product.unit}
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void adjustQuantity(1)}
                            className="px-2 py-0.5 font-bold hover:bg-slate-100 dark:hover:bg-zinc-800 rounded cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      ) : (
                        <span className="font-mono tabular-nums font-semibold">
                          {product.quantity} {product.unit}
                        </span>
                      )}
                    </div>

                    {product.purchasePrice !== null && (
                      <div>
                        <span className="text-slate-500 dark:text-zinc-400">Price: </span>
                        <span className="font-mono tabular-nums font-semibold">
                          {formatMoney(product.purchasePrice, product.currency)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Safety reminder */}
              <div className="flex items-start gap-2.5 rounded-xl bg-slate-100 dark:bg-zinc-800/70 p-3 text-xs text-slate-600 dark:text-zinc-300">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Always inspect perishable food for odor/appearance and verify medicine storage conditions—even when the expiry date has not passed.
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 p-3">
                  <div className="text-slate-500 dark:text-zinc-400">Expiry Date</div>
                  <div className="mt-1 font-mono tabular-nums font-semibold text-slate-900 dark:text-zinc-100">
                    {formatDatePreference(product.expiryDate, dateFormat)}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 p-3">
                  <div className="text-slate-500 dark:text-zinc-400">Purchase Date</div>
                  <div className="mt-1 font-mono tabular-nums font-semibold text-slate-900 dark:text-zinc-100">
                    {formatDatePreference(product.purchaseDate, dateFormat)}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 p-3">
                  <div className="text-slate-500 dark:text-zinc-400">Mfg Date</div>
                  <div className="mt-1 font-mono tabular-nums font-semibold text-slate-900 dark:text-zinc-100">
                    {formatDatePreference(product.manufacturingDate, dateFormat)}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 p-3">
                  <div className="text-slate-500 dark:text-zinc-400">Barcode</div>
                  <div className="mt-1 font-mono tabular-nums font-semibold text-slate-900 dark:text-zinc-100 truncate">
                    {product.barcode || '—'}
                  </div>
                </div>
              </div>

              {(product.description || product.notes) && (
                <div className="space-y-2 text-sm text-slate-600 dark:text-zinc-300">
                  {product.description && (
                    <p>
                      <strong className="text-slate-800 dark:text-zinc-100">Description:</strong> {product.description}
                    </p>
                  )}
                  {product.notes && (
                    <p>
                      <strong className="text-slate-800 dark:text-zinc-100">Notes:</strong> {product.notes}
                    </p>
                  )}
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap gap-2.5 pt-2 border-t border-slate-200 dark:border-zinc-800">
                {canModify && product.status === 'active' && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void updateStatus('consumed')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Mark Used / Saved
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void updateStatus('expired_discarded')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                    >
                      Mark Expired / Discarded
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        onClose();
                        onEdit(product);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void updateStatus('archived')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      Archive
                    </button>
                  </>
                )}

                {canDelete && product.status !== 'deleted' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDelete(false)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900 px-3.5 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                )}

                {canDelete && (product.status === 'deleted' || product.status === 'archived') && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRestore()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore to Active
                  </button>
                )}

                {canDelete && product.status === 'deleted' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDelete(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    Permanently Delete
                  </button>
                )}
              </div>

              {/* History */}
              <div className="pt-4 border-t border-slate-200 dark:border-zinc-800">
                <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-zinc-100 mb-3 flex items-center gap-2">
                  <Clock className="h-4 w-4 text-slate-400" />
                  Product History
                </h4>
                <div className="space-y-2">
                  {history.map((h) => (
                    <div
                      key={h.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs py-2 border-b border-slate-100 dark:border-zinc-800/60 last:border-0"
                    >
                      <span className="text-slate-700 dark:text-zinc-300">
                        <strong>{h.actor_name}:</strong> {h.details}
                      </span>
                      <span className="font-mono tabular-nums text-slate-400 shrink-0">
                        {formatTimestampInTz(h.created_at, viewerTimezone)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
