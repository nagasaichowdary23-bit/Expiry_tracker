import React, { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { Camera, Search, X, AlertCircle, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../api.ts';

export interface BarcodeLookupResult {
  barcode: string;
  name: string;
  brand: string;
  category: string;
  imageUrl: string | null;
  description: string;
}

interface BarcodeScannerModalProps {
  onClose: () => void;
  onUseProduct: (data: BarcodeLookupResult) => void;
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  onClose,
  onUseProduct,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<{ stop: () => void } | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [foundResult, setFoundResult] = useState<
    (BarcodeLookupResult & { quantityNote?: string; expiryNote?: string }) | null
  >(null);

  const stopCamera = () => {
    if (controlsRef.current) {
      try {
        controlsRef.current.stop();
      } catch {
        // ignore
      }
      controlsRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const lookupBarcode = async (code: string) => {
    const clean = code.trim();
    if (!clean) return;
    setLookingUp(true);
    setLookupError(null);
    setFoundResult(null);
    try {
      const res = await apiRequest<{
        found: boolean;
        barcode: string;
        name: string;
        brand: string;
        category: string;
        quantityNote?: string;
        imageUrl: string | null;
        description: string;
        expiryNote: string;
      }>(`/api/barcode/${encodeURIComponent(clean)}`);

      setFoundResult({
        barcode: res.barcode,
        name: res.name,
        brand: res.brand,
        category: res.category,
        imageUrl: res.imageUrl,
        description: res.description,
        quantityNote: res.quantityNote,
        expiryNote: res.expiryNote,
      });
    } catch (err: unknown) {
      setLookupError(
        err instanceof Error
          ? err.message
          : 'Product not found in external database. You can continue with manual entry.'
      );
      setFoundResult({
        barcode: clean,
        name: '',
        brand: '',
        category: 'Packaged food',
        imageUrl: null,
        description: '',
        expiryNote: 'External database did not have a match. Enter product details and expiry date manually.',
      });
    } finally {
      setLookingUp(false);
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    setCameraActive(true);
    try {
      const reader = new BrowserMultiFormatReader();
      if (!videoRef.current) return;
      const controls = await reader.decodeFromVideoDevice(
        undefined,
        videoRef.current,
        (result) => {
          if (result) {
            const text = result.getText();
            setManualCode(text);
            stopCamera();
            void lookupBarcode(text);
          }
        }
      );
      controlsRef.current = controls;
    } catch (err: unknown) {
      setCameraActive(false);
      setCameraError(
        err instanceof Error
          ? `Camera unavailable (${err.message}). Enter the barcode digits manually below.`
          : 'Camera permission unavailable. Enter the barcode digits manually below.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scanner-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-zinc-800">
          <h2 id="scanner-title" className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100">
            Smart Barcode Scanner
          </h2>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close scanner"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Camera viewport */}
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-950 overflow-hidden relative aspect-video flex items-center justify-center">
            <video
              ref={videoRef}
              className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
              muted
              playsInline
            />
            {!cameraActive && (
              <div className="text-center p-6">
                <Camera className="h-10 w-10 text-emerald-400 mx-auto mb-2.5" />
                <p className="text-sm text-slate-200">
                  Point your camera at a retail barcode (EAN / UPC)
                </p>
                <button
                  type="button"
                  onClick={startCamera}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <Camera className="h-4 w-4" />
                  Start Camera Scan
                </button>
              </div>
            )}
            {cameraActive && (
              <button
                type="button"
                onClick={stopCamera}
                className="absolute bottom-3 right-3 rounded-lg bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-900"
              >
                Stop Camera
              </button>
            )}
          </div>

          {cameraError && (
            <div className="flex items-start gap-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-3 text-xs text-amber-900 dark:text-amber-200">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{cameraError}</span>
            </div>
          )}

          {/* Manual Barcode Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void lookupBarcode(manualCode);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Or enter barcode (e.g. 3017620422003)"
              className="flex-1 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2.5 font-mono text-sm"
            />
            <button
              type="submit"
              disabled={lookingUp || !manualCode.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              <Search className="h-4 w-4" />
              {lookingUp ? 'Looking up...' : 'Lookup'}
            </button>
          </form>

          {lookupError && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-3 text-xs text-amber-900 dark:text-amber-200">
              {lookupError}
            </div>
          )}

          {foundResult && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 space-y-3">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                    {foundResult.name || `Barcode ${foundResult.barcode}`}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-zinc-400">
                    {foundResult.brand ? `${foundResult.brand} · ` : ''}
                    {foundResult.category}
                    {foundResult.quantityNote ? ` · ${foundResult.quantityNote}` : ''}
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                {foundResult.expiryNote}
              </p>

              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  onUseProduct(foundResult);
                }}
                className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
              >
                Use Details &amp; Enter Expiry Date
              </button>
            </div>
          )}

          <div className="pt-2 border-t border-slate-200 dark:border-zinc-800 flex justify-between items-center text-xs text-slate-500 dark:text-zinc-400">
            <span>Scanning unavailable?</span>
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onUseProduct({
                  barcode: manualCode.trim(),
                  name: '',
                  brand: '',
                  category: 'Packaged food',
                  imageUrl: null,
                  description: '',
                });
              }}
              className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Switch to Manual Entry
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
