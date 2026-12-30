import React, { useState } from "react";
import { Printer, Tag, X } from "lucide-react";
import { GarmentItem } from "../types";
import { formatCurrency } from "../utils/storage";
import { useI18n } from "../i18n/translations";

interface BarcodeTagModalProps {
  shopName: string;
  currency: string;
  garment: GarmentItem;
  onClose: () => void;
}

function buildBarcodePattern(code: string): Array<{ width: number; dark: boolean }> {
  const bars: Array<{ width: number; dark: boolean }> = [];
  for (let i = 0; i < code.length; i++) {
    const ch = code.charCodeAt(i);
    for (let bit = 0; bit < 5; bit++) {
      const dark = bit % 2 === 0;
      const wide = ((ch >> bit) & 1) === 1;
      bars.push({ width: wide ? 3 : 1.5, dark });
    }
    bars.push({ width: 1.5, dark: false });
  }
  return bars;
}

export function BarcodeTagModal({
  shopName,
  currency,
  garment,
  onClose,
}: BarcodeTagModalProps) {
  const { lang, t } = useI18n();
  const bn = lang === "bn";
  const sizes = Object.keys(garment.sizes);
  const [selectedSize, setSelectedSize] = useState(sizes[0] || "Free");
  const [copies, setCopies] = useState(2);

  const codeValue = `${garment.sku}-${selectedSize}`;
  const bars = buildBarcodePattern(codeValue);
  let cursor = 4;
  const positionedBars = bars.map((b, idx) => {
    const x = cursor;
    cursor += b.width;
    return { ...b, x, key: idx };
  });
  const svgWidth = Math.max(120, cursor + 4);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl animate-modal-enter">
        <div className="no-print px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#1E3A5F]" />
            <h3 className="text-base font-semibold text-slate-900">
              {bn ? "বারকোড ও প্রাইস ট্যাগ প্রিন্ট" : "Garment Hang Tag & Barcode"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="no-print grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {bn ? "সাইজ" : "Size"}
              </label>
              <select
                value={selectedSize}
                onChange={(e) => setSelectedSize(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#1E3A5F]"
              >
                {sizes.map((s) => (
                  <option key={s} value={s}>
                    {s} ({garment.sizes[s] ?? 0})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {bn ? "ট্যাগের সংখ্যা" : "Tag Copies"}
              </label>
              <input
                type="number"
                min={1}
                max={12}
                value={copies}
                onChange={(e) =>
                  setCopies(Math.max(1, Math.min(12, Math.round(Number(e.target.value) || 1))))
                }
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-xl focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
          </div>

          {/* Printable Tags Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200/80">
            {Array.from({ length: copies }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white border border-slate-300 rounded-xl p-3.5 text-center space-y-2 shadow-2xs"
              >
                <div className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                  {shopName}
                </div>
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {garment.name}
                </div>
                <div className="text-[11px] text-slate-500">
                  {garment.color} · Size <span className="font-mono font-bold text-slate-800">{selectedSize}</span>
                </div>
                <svg
                  viewBox={`0 0 ${svgWidth} 38`}
                  className="w-full h-10 mx-auto"
                  aria-label={`Barcode ${codeValue}`}
                >
                  {positionedBars
                    .filter((b) => b.dark)
                    .map((b) => (
                      <rect
                        key={b.key}
                        x={b.x}
                        y={2}
                        width={b.width}
                        height={34}
                        fill="#0F172A"
                      />
                    ))}
                </svg>
                <div className="text-[10px] font-mono text-slate-600">{codeValue}</div>
                <div className="text-sm font-bold font-mono tabular-nums text-slate-900 pt-1 border-t border-slate-100">
                  {formatCurrency(garment.retailPrice, currency)}
                </div>
              </div>
            ))}
          </div>

          <div className="no-print flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
            >
              {t.payroll.close}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] rounded-xl hover:bg-[#162C49] apple-press cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              {bn ? "ট্যাগ প্রিন্ট করুন" : "Print Tags"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
