"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { CheckCircle2, Copy, ExternalLink, QrCode, X } from "lucide-react";

interface UpiQrModalProps {
  open: boolean;
  amount: number;
  flatLabel: string;
  playerSummary: string;
  upiId?: string;
  upiPayeeName?: string;
  uploadedQrImage?: string;
  onConfirm: (transactionRef: string) => void;
  onClose: () => void;
}

export function UpiQrModal({
  open,
  amount,
  flatLabel,
  playerSummary,
  upiId,
  upiPayeeName,
  uploadedQrImage,
  onConfirm,
  onClose,
}: UpiQrModalProps) {
  const [dynamicQrDataUrl, setDynamicQrDataUrl] = useState<string>("");
  const [txRef, setTxRef] = useState("");
  const [copied, setCopied] = useState(false);

  const cleanUpi = (upiId || "").trim();
  const cleanName = (upiPayeeName || "Society Cricket Committee").trim();
  const note = `${flatLabel} ${playerSummary}`.trim().slice(0, 50);

  const upiDeepLink = cleanUpi
    ? `upi://pay?pa=${encodeURIComponent(cleanUpi)}&pn=${encodeURIComponent(cleanName)}&am=${amount}&cu=INR&tn=${encodeURIComponent(note)}`
    : "";

  useEffect(() => {
    if (!open || !upiDeepLink) {
      setDynamicQrDataUrl("");
      return;
    }
    QRCode.toDataURL(upiDeepLink, { width: 260, margin: 2 })
      .then((url) => setDynamicQrDataUrl(url))
      .catch(() => setDynamicQrDataUrl(""));
  }, [open, upiDeepLink]);

  useEffect(() => {
    if (open) {
      setTxRef("");
      setCopied(false);
    }
  }, [open]);

  if (!open) return null;

  const handleCopyUpi = () => {
    if (!cleanUpi) return;
    navigator.clipboard?.writeText(cleanUpi);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-blue-600" />
            <h3 className="text-base font-bold text-slate-900">UPI Online Payment</h3>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 rounded-xl bg-blue-50 p-3 text-center">
          <div className="text-xs font-semibold text-blue-800">
            Flat {flatLabel} • {playerSummary}
          </div>
          <div className="mt-1 text-3xl font-black text-blue-950">₹{amount}</div>
          <div className="text-[11px] text-blue-700">
            {cleanUpi
              ? "Dynamic UPI QR — pre-fills exact amount on scan"
              : "Scan society QR & pay exact amount"}
          </div>
        </div>

        <div className="mt-4 flex flex-col items-center justify-center gap-3">
          {dynamicQrDataUrl ? (
            <div className="rounded-xl border-2 border-blue-200 bg-white p-2 shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={dynamicQrDataUrl} alt="Dynamic UPI QR Code" className="h-52 w-52 object-contain" />
            </div>
          ) : uploadedQrImage ? (
            <div className="rounded-xl border-2 border-slate-200 bg-white p-2 shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={uploadedQrImage} alt="Society Uploaded QR" className="h-52 w-52 object-contain" />
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50 p-4 text-center text-xs text-amber-900">
              No UPI ID or QR uploaded yet. Go to <b>Member Tags & Rules → Society & Registration</b> to set your UPI ID (for Dynamic QR) or upload a QR image.
            </div>
          )}

          {dynamicQrDataUrl && uploadedQrImage && (
            <details className="w-full text-center text-xs text-slate-500">
              <summary className="cursor-pointer font-semibold text-slate-600">View uploaded static QR</summary>
              <div className="mt-2 flex justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={uploadedQrImage} alt="Static Society QR" className="h-40 w-40 rounded border object-contain" />
              </div>
            </details>
          )}

          {cleanUpi && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleCopyUpi}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Copy className="h-3.5 w-3.5" /> {copied ? "Copied!" : cleanUpi}
              </button>
              <a
                href={upiDeepLink}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open UPI App
              </a>
            </div>
          )}
        </div>

        <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
          <input
            placeholder="Optional UTR / Transaction Ref (last 4-6 digits)"
            value={txRef}
            onChange={(e) => setTxRef(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onConfirm(txRef)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
            >
              <CheckCircle2 className="h-4 w-4" /> Confirm Paid
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
