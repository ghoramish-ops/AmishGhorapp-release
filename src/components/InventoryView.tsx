import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpRight,
  Boxes,
  Check,
  Download,
  Layers,
  Minus,
  PackageCheck,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { BarcodeTagModal } from "./BarcodeTagModal";
import {
  GarmentCategory,
  GarmentItem,
  PurchaseOrder,
  StockMovement,
  StockMovementType,
  Supplier,
} from "../types";
import {
  translateCategory,
  translateMovementType,
  translatePOStatus,
  useI18n,
} from "../i18n/translations";
import {
  exportToCsv,
  formatCurrency,
  formatDateTime,
  getGarmentTotalUnits,
  getMarginPercent,
  getZeroStockSizes,
  isLowStockGarment,
} from "../utils/storage";

interface InventoryViewProps {
  shopName?: string;
  currency: string;
  inventory: GarmentItem[];
  movements: StockMovement[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  showAddModal: boolean;
  adjustingTarget: GarmentItem | null;
  onOpenAddModal: () => void;
  onCloseAddModal: () => void;
  onSetAdjustingTarget: (item: GarmentItem | null) => void;
  onSaveGarment: (item: GarmentItem, isNew: boolean) => void;
  onDeleteGarment: (id: string) => void;
  onAdjustStock: (
    garmentId: string,
    size: string,
    delta: number,
    type: StockMovementType,
    note: string
  ) => void;
  onCreatePO: (po: Omit<PurchaseOrder, "id" | "poNumber" | "createdAt">) => void;
  onReceivePO: (poId: string, qty?: number) => void;
  onDeletePO: (poId: string) => void;
  onSaveSupplier: (supplier: Supplier) => void;
}

const CATEGORIES: Array<"All" | GarmentCategory> = [
  "All",
  "Men's",
  "Women's",
  "Ethnic & Formal",
  "Outerwear",
  "Kids",
  "Accessories",
];

const SIZE_PRESETS: Record<string, string[]> = {
  "XS–XXL": ["XS", "S", "M", "L", "XL", "XXL"],
  "30–38": ["30", "32", "34", "36", "38"],
  "4Y–12Y": ["4Y", "6Y", "8Y", "10Y", "12Y"],
  Free: ["Free"],
};

export function InventoryView({
  shopName = "AmishGhor IT",
  currency,
  inventory,
  movements,
  suppliers,
  purchaseOrders,
  showAddModal,
  adjustingTarget,
  onOpenAddModal,
  onCloseAddModal,
  onSetAdjustingTarget,
  onSaveGarment,
  onDeleteGarment,
  onAdjustStock,
  onCreatePO,
  onReceivePO,
  onDeletePO,
  onSaveSupplier,
}: InventoryViewProps) {
  const { lang, t } = useI18n();
  const [subTab, setSubTab] = useState<"catalog" | "movements" | "orders">("catalog");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"All" | GarmentCategory>("All");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [editing, setEditing] = useState<GarmentItem | null>(null);
  const [barcodeTarget, setBarcodeTarget] = useState<GarmentItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<GarmentItem | null>(null);
  const [confirmDeletePO, setConfirmDeletePO] = useState<PurchaseOrder | null>(null);
  const [showPOModal, setShowPOModal] = useState(false);
  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [movementQuery, setMovementQuery] = useState("");
  const [movementTypeFilter, setMovementTypeFilter] = useState<"All" | StockMovementType>("All");
  const [poStatusFilter, setPoStatusFilter] = useState<"All" | "Draft" | "Ordered" | "Partially Received" | "Received">("All");
  const [receiveQtyByPo, setReceiveQtyByPo] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter((g) => {
      if (categoryFilter !== "All" && g.category !== categoryFilter) return false;
      if (lowStockOnly && !isLowStockGarment(g) && getZeroStockSizes(g).length === 0) return false;
      if (q) {
        const hay = `${g.sku} ${g.name} ${g.fabric} ${g.color} ${g.subType} ${g.rackLocation} ${g.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [inventory, search, categoryFilter, lowStockOnly]);

  const inventoryStats = useMemo(() => {
    const totalSkus = inventory.length;
    const totalUnits = inventory.reduce((sum, g) => sum + getGarmentTotalUnits(g), 0);
    const costValue = inventory.reduce((sum, g) => sum + getGarmentTotalUnits(g) * g.costPrice, 0);
    const retailValue = inventory.reduce((sum, g) => sum + getGarmentTotalUnits(g) * g.retailPrice, 0);
    const lowStockCount = inventory.filter((g) => isLowStockGarment(g) || getZeroStockSizes(g).length > 0).length;
    const outOfSizeCount = inventory.filter((g) => getZeroStockSizes(g).length > 0).length;
    return { totalSkus, totalUnits, costValue, retailValue, lowStockCount, outOfSizeCount };
  }, [inventory]);

  const filteredMovements = useMemo(() => {
    const q = movementQuery.trim().toLowerCase();
    return movements.filter((m) => {
      if (movementTypeFilter !== "All" && m.type !== movementTypeFilter) return false;
      if (q) {
        const hay = `${m.sku} ${m.garmentName} ${m.size} ${m.type} ${m.note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [movements, movementQuery, movementTypeFilter]);

  const filteredPurchaseOrders = useMemo(() => {
    return purchaseOrders.filter((po) => (poStatusFilter === "All" ? true : po.status === poStatusFilter));
  }, [purchaseOrders, poStatusFilter]);

  const poSummary = useMemo(() => {
    const ordered = purchaseOrders.filter((p) => p.status === "Ordered");
    const partial = purchaseOrders.filter((p) => p.status === "Partially Received");
    const received = purchaseOrders.filter((p) => p.status === "Received");
    const draft = purchaseOrders.filter((p) => p.status === "Draft");
    const sum = (rows: PurchaseOrder[]) => rows.reduce((acc, p) => acc + (Number(p.totalCost) || 0), 0);
    const receivedValueActual = purchaseOrders.reduce((acc, p) => acc + ((Number(p.receivedQuantity) || 0) * (Number(p.unitCost) || 0)), 0);
    const outstandingValue = purchaseOrders.reduce((acc, p) => {
      const remaining = Math.max(0, (Number(p.quantity) || 0) - (Number(p.receivedQuantity) || 0));
      return acc + (remaining * (Number(p.unitCost) || 0));
    }, 0);
    return {
      orderedCount: ordered.length + partial.length,
      receivedCount: received.length,
      draftCount: draft.length,
      orderedValue: outstandingValue,
      receivedValue: receivedValueActual,
      draftValue: sum(draft),
      partialCount: partial.length,
    };
  }, [purchaseOrders]);

  const supplierTotals = useMemo(() => {
    const map = new Map<string, { ordered: number; received: number; draft: number; count: number }>();
    for (const po of purchaseOrders) {
      const entry = map.get(po.supplierId) || { ordered: 0, received: 0, draft: 0, count: 0 };
      entry.count += 1;
      const receivedQty = Math.max(0, Math.min(Number(po.quantity) || 0, Number(po.receivedQuantity) || 0));
      const remainingQty = Math.max(0, (Number(po.quantity) || 0) - receivedQty);
      const unitCost = Number(po.unitCost) || 0;
      entry.received += receivedQty * unitCost;
      if (po.status === "Draft") entry.draft += remainingQty * unitCost;
      else entry.ordered += remainingQty * unitCost;
      map.set(po.supplierId, entry);
    }
    return map;
  }, [purchaseOrders]);

  const handleExport = () => {
    exportToCsv(
      "amishghor-inventory.csv",
      [
        "SKU",
        "Name",
        "Category",
        "Sub-Type",
        "Fabric",
        "Color",
        "Season",
        "Rack",
        "Cost Price",
        "Retail Price",
        "Margin %",
        "Total Units",
        "Reorder Level",
        "Sizes Breakdown",
      ],
      filtered.map((g) => [
        g.sku,
        g.name,
        g.category,
        g.subType,
        g.fabric,
        g.color,
        g.season,
        g.rackLocation,
        g.costPrice,
        g.retailPrice,
        getMarginPercent(g.costPrice, g.retailPrice),
        getGarmentTotalUnits(g),
        g.reorderLevel,
        Object.entries(g.sizes)
          .map(([k, v]) => `${k}:${v}`)
          .join(" "),
      ])
    );
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex max-w-full overflow-x-auto items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setSubTab("catalog")}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === "catalog"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.inventory.tabGarments} ({inventory.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("movements")}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === "movements"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.inventory.tabMovements} ({movements.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("orders")}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === "orders"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.inventory.tabOrders} ({purchaseOrders.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {subTab === "catalog" && (
            <>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.inventory.searchPlaceholder}
                  className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg w-60 focus:outline-none focus:border-[#1E3A5F]"
                />
              </div>
              <button
                type="button"
                onClick={() => setLowStockOnly((v) => !v)}
                className={`px-3 py-2 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  lowStockOnly
                    ? "bg-amber-50 text-amber-800 border-amber-300"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                {t.inventory.lowStockOnly}
              </button>
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {t.inventory.exportCsv}
              </button>
            </>
          )}
          {subTab === "orders" && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowSupplierModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.inventory.newSupplier}
              </button>
              <button
                type="button"
                onClick={() => setShowPOModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.inventory.newPO}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Catalog Sub-Tab */}
      {subTab === "catalog" && (
        <>
          {(() => {
            const healthyPct =
              inventoryStats.totalSkus > 0
                ? Math.max(
                    0,
                    Math.min(
                      100,
                      Math.round(
                        ((inventoryStats.totalSkus - inventoryStats.lowStockCount) /
                          inventoryStats.totalSkus) *
                          100
                      )
                    )
                  )
                : 100;
            const grossMarginPct =
              inventoryStats.retailValue > 0
                ? Math.max(
                    0,
                    Math.min(
                      100,
                      Math.round(
                        ((inventoryStats.retailValue - inventoryStats.costValue) /
                          inventoryStats.retailValue) *
                          100
                      )
                    )
                  )
                : 0;

            return (
              <div className="apple-surface rounded-2xl overflow-hidden grid grid-cols-2 lg:grid-cols-5 gap-px bg-slate-200/70">
                <button
                  type="button"
                  onClick={() => {
                    setCategoryFilter("All");
                    setLowStockOnly(false);
                    setSearch("");
                  }}
                  className="group text-left bg-white p-4 hover:bg-slate-50/90 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">
                      {lang === "bn" ? "SKU ভ্যারিয়েন্ট" : "SKU variants"}
                    </span>
                    <span className="p-1.5 rounded-lg bg-slate-100 text-slate-600 group-hover:bg-slate-200/70 transition-colors">
                      <Layers className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono tabular-nums">
                    {inventoryStats.totalSkus}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {lang === "bn"
                      ? "রঙ ও ক্যাটাগরি ভ্যারিয়েন্ট"
                      : "Colour/size variants tracked separately"}
                  </div>
                </button>

                <div className="bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">
                      {lang === "bn" ? "মোট মজুদ" : "Units on hand"}
                    </span>
                    <span className="p-1.5 rounded-lg bg-slate-100 text-[#1E3A5F]">
                      <Boxes className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono tabular-nums">
                    {inventoryStats.totalUnits}
                  </div>
                  <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#1E3A5F] rounded-full transition-all duration-300"
                      style={{ width: `${healthyPct}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                    {lang === "bn" ? `স্বাভাবিক স্টক ${healthyPct}%` : `${healthyPct}% SKUs healthy`}
                  </div>
                </div>

                <div className="bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">
                      {lang === "bn" ? "ক্রয়মূল্য স্টক" : "Cost valuation"}
                    </span>
                    <span className="p-1.5 rounded-lg bg-slate-100 text-slate-600">
                      <PackageCheck className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono tabular-nums">
                    {formatCurrency(inventoryStats.costValue, currency)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {lang === "bn" ? "মজুদ × ক্রয়মূল্য" : "Units × cost (recorded)"}
                  </div>
                </div>

                <div className="bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">
                      {lang === "bn" ? "বিক্রয়মূল্য স্টক" : "Retail valuation"}
                    </span>
                    <span className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700">
                      <TrendingUp className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono tabular-nums">
                    {formatCurrency(inventoryStats.retailValue, currency)}
                  </div>
                  <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                      style={{ width: `${grossMarginPct}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-emerald-700 mt-1 font-mono tabular-nums">
                    {grossMarginPct}% {lang === "bn" ? "গ্রস মার্জিন" : "gross retail margin"}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setLowStockOnly((v) => !v)}
                  className={`group col-span-2 lg:col-span-1 text-left p-4 transition-colors cursor-pointer ${
                    lowStockOnly
                      ? "bg-amber-50/75 ring-2 ring-inset ring-amber-400/70"
                      : "bg-white hover:bg-amber-50/35"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-600">
                      {lang === "bn" ? "কম স্টক সতর্কতা" : "Low / out-of-size"}
                    </span>
                    <span
                      className={`p-1.5 rounded-lg transition-colors ${
                        inventoryStats.lowStockCount > 0
                          ? "bg-amber-100 text-amber-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between gap-2">
                    <span
                      className={`text-xl font-semibold font-mono tabular-nums ${
                        inventoryStats.lowStockCount > 0 ? "text-amber-700" : "text-slate-900"
                      }`}
                    >
                      {inventoryStats.lowStockCount}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {lang === "bn"
                      ? `${inventoryStats.outOfSizeCount}টি SKU-তে খালি সাইজ${lowStockOnly ? " · ফিল্টার চালু" : ""}`
                      : `${inventoryStats.outOfSizeCount} SKU(s) have zero-size rows${lowStockOnly ? " · filtered" : ""}`}
                  </div>
                </button>
              </div>
            );
          })()}

          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-3">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  categoryFilter === cat
                    ? "bg-[#1E3A5F] text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-200/60 hover:text-slate-900"
                }`}
              >
                {cat === "All" ? t.inventory.allCats : translateCategory(cat, lang)}
              </button>
            ))}
          </div>

          <div className="apple-surface rounded-2xl overflow-hidden">
            {filtered.length === 0 ? (
              <div className="p-12 text-center">
                <p className="text-sm text-slate-600">{t.inventory.emptyGarments}</p>
                <button
                  type="button"
                  onClick={onOpenAddModal}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t.inventory.addGarmentSku}
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/60 text-xs font-medium text-slate-500">
                      <th className="text-left px-5 py-3.5">{t.inventory.colGarmentSpec}</th>
                      <th className="text-left px-3 py-3.5">{t.inventory.colSizeMatrix} <span className="font-normal text-slate-400">(per size)</span></th>
                      <th className="text-right px-3 py-3.5">{t.inventory.colUnits}</th>
                      <th className="text-right px-3 py-3.5">{t.inventory.colCostRetail}</th>
                      <th className="text-right px-3 py-3.5">{t.inventory.colMargin}</th>
                      <th className="text-right px-5 py-3.5">{t.inventory.colActions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map((item) => {
                      const total = getGarmentTotalUnits(item);
                      const low = isLowStockGarment(item);
                      const margin = getMarginPercent(item.costPrice, item.retailPrice);
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="px-5 py-3.5">
                            <div className="font-medium text-slate-900">{item.name}</div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              <span className="font-mono">{item.sku}</span> ·{" "}
                              {translateCategory(item.category, lang)} · <span className="text-slate-700">{item.color}</span> ·{" "}
                              {t.overview.rack} {item.rackLocation}
                            </div>
                            <div className="text-xs text-slate-400 mt-0.5">
                              {item.fabric} · {item.season} · {item.subType}
                            </div>
                            {getZeroStockSizes(item).length > 0 && (
                              <div className="text-[11px] text-red-700 mt-1">
                                Out of stock sizes: {getZeroStockSizes(item).join(", ")}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3.5">
                            <div className="flex flex-wrap gap-1.5 font-mono text-xs tabular-nums">
                              {Object.entries(item.sizes).map(([size, qty]) => (
                                <div
                                  key={size}
                                  className="inline-flex items-center border border-slate-200 rounded-md bg-slate-50/70 overflow-hidden"
                                >
                                  <button
                                    type="button"
                                    disabled={qty <= 0}
                                    onClick={() =>
                                      onAdjustStock(item.id, size, -1, "Sale", "Quick floor sale (-1)")
                                    }
                                    title={`-1 ${size}`}
                                    aria-label={`Decrease ${item.name} size ${size}`}
                                    className="px-1.5 py-1 text-slate-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-30 cursor-pointer"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <span
                                    className={`px-1.5 py-0.5 ${
                                      qty <= 0
                                        ? "text-red-700 font-semibold"
                                        : qty <= 2
                                        ? "text-amber-700 font-medium"
                                        : "text-slate-800"
                                    }`}
                                  >
                                    {size}:{qty}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onAdjustStock(item.id, size, 1, "Restock", "Quick restock (+1)")
                                    }
                                    title={`+1 ${size}`}
                                    aria-label={`Increase ${item.name} size ${size}`}
                                    className="px-1.5 py-1 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700 cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                            <div
                              className={
                                low ? "font-semibold text-amber-700" : "font-medium text-slate-900"
                              }
                            >
                              {total}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {low
                                ? `${t.inventory.reorderAt}${item.reorderLevel}`
                                : `${t.inventory.minPrefix} ${item.reorderLevel}`}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                            <div className="text-slate-900">
                              {formatCurrency(item.retailPrice, currency)}
                            </div>
                            <div className="text-xs text-slate-400">
                              {formatCurrency(item.costPrice, currency)} {t.inventory.costSuffix}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                            {margin}%
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onSetAdjustingTarget(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#1E3A5F] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors apple-press cursor-pointer"
                              >
                                <ArrowLeftRight className="w-3.5 h-3.5" />
                                {t.inventory.stockBtn}
                              </button>
                              <button
                                type="button"
                                onClick={() => setBarcodeTarget(item)}
                                aria-label={`Print barcode tag for ${item.name}`}
                                title={lang === "bn" ? "ট্যাগ ও বারকোড প্রিন্ট" : "Print Hang Tag"}
                                className="p-2 text-slate-500 hover:text-[#1E3A5F] hover:bg-slate-100 rounded-lg apple-press cursor-pointer"
                              >
                                <Tag className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditing(item)}
                                aria-label={`Edit ${item.name}`}
                                className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg apple-press cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDelete(item)}
                                aria-label={`Delete ${item.name}`}
                                className="p-2 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg apple-press cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Stock Movements Sub-Tab */}
      {subTab === "movements" && (
        <div className="apple-surface rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-end justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">{t.inventory.tabMovements}</h3>
              <p className="text-xs text-slate-500 mt-0.5">Recorded stock adjustments and movement history (per SKU/size).</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={movementQuery}
                onChange={(e) => setMovementQuery(e.target.value)}
                placeholder="Search SKU, garment, note..."
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg w-56 focus:outline-none focus:border-[#1E3A5F]"
              />
              <select
                value={movementTypeFilter}
                onChange={(e) => setMovementTypeFilter(e.target.value as "All" | StockMovementType)}
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              >
                <option value="All">All types</option>
                <option value="Restock">{translateMovementType("Restock", lang)}</option>
                <option value="Sale">{translateMovementType("Sale", lang)}</option>
                <option value="Damaged">{translateMovementType("Damaged", lang)}</option>
                <option value="Return">{translateMovementType("Return", lang)}</option>
                <option value="Adjustment">{translateMovementType("Adjustment", lang)}</option>
              </select>
            </div>
          </div>
          {filteredMovements.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              {movements.length === 0 ? t.inventory.emptyMovements : "No movements match the current filter."}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/60 text-xs font-medium text-slate-500">
                    <th className="text-left px-5 py-3.5">{t.inventory.colDate}</th>
                    <th className="text-left px-3 py-3.5">{t.overview.colGarment}</th>
                    <th className="text-left px-3 py-3.5">{t.inventory.colSize}</th>
                    <th className="text-left px-3 py-3.5">{t.inventory.colType}</th>
                    <th className="text-right px-3 py-3.5">{t.inventory.colChange}</th>
                    <th className="text-right px-3 py-3.5">{t.inventory.colBalance}</th>
                    <th className="text-left px-5 py-3.5">{t.inventory.colNote}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMovements.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 text-xs font-mono text-slate-500 whitespace-nowrap">
                        {formatDateTime(m.createdAt, "en-GB", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-slate-900">{m.garmentName}</div>
                        <div className="text-xs font-mono text-slate-400">{m.sku}</div>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-slate-700">{m.size}</td>
                      <td className="px-3 py-3 text-xs font-medium text-slate-700">
                        {translateMovementType(m.type, lang)}
                      </td>
                      <td
                        className={`px-3 py-3 text-right font-mono tabular-nums font-semibold ${
                          m.delta >= 0 ? "text-emerald-700" : "text-red-700"
                        }`}
                      >
                        {m.delta >= 0 ? `+${m.delta}` : m.delta}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700">
                        {m.balanceAfter}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-600">{m.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Suppliers & POs Sub-Tab */}
      {subTab === "orders" && (
        <div className="space-y-6">
          <div className="apple-surface rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-3 gap-px bg-slate-200/70">
            <button
              type="button"
              onClick={() => setPoStatusFilter((curr) => (curr === "Ordered" ? "All" : "Ordered"))}
              className={`group text-left p-5 transition-colors cursor-pointer ${
                poStatusFilter === "Ordered"
                  ? "bg-slate-50 ring-2 ring-inset ring-[#1E3A5F]/40"
                  : "bg-white hover:bg-slate-50/90"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">
                  {lang === "bn" ? "অর্ডারকৃত (অপেক্ষমাণ)" : "Ordered (recorded)"}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono tabular-nums">
                {formatCurrency(poSummary.orderedValue, currency)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {poSummary.orderedCount}{" "}
                {lang === "bn" ? "টি PO গ্রহণের অপেক্ষায়" : "PO(s) awaiting receipt"}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setPoStatusFilter((curr) => (curr === "Received" ? "All" : "Received"))}
              className={`group text-left p-5 transition-colors cursor-pointer ${
                poStatusFilter === "Received"
                  ? "bg-emerald-50/50 ring-2 ring-inset ring-emerald-500/40"
                  : "bg-white hover:bg-emerald-50/30"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">
                  {lang === "bn" ? "গৃহীত স্টক মূল্য" : "Received (recorded)"}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <div className="mt-1.5 text-xl font-semibold text-emerald-700 font-mono tabular-nums">
                {formatCurrency(poSummary.receivedValue, currency)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {poSummary.receivedCount}{" "}
                {lang === "bn" ? "টি PO স্টকে যুক্ত হয়েছে" : "PO(s) received into stock"}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setPoStatusFilter((curr) => (curr === "Draft" ? "All" : "Draft"))}
              className={`group text-left p-5 transition-colors cursor-pointer ${
                poStatusFilter === "Draft"
                  ? "bg-amber-50/50 ring-2 ring-inset ring-amber-400/50"
                  : "bg-white hover:bg-slate-50/90"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">
                  {lang === "bn" ? "খসড়া PO মূল্য" : "Draft PO value"}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono tabular-nums">
                {formatCurrency(poSummary.draftValue, currency)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {poSummary.draftCount}{" "}
                {lang === "bn" ? "টি খসড়া PO (স্টক প্রভাব নেই)" : "draft PO(s) (no stock impact)"}
              </div>
            </button>
          </div>

          <div className="apple-surface rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-end justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">{t.inventory.poTitle}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{t.inventory.poSubtitle} "Receive" records the remaining quantity for that PO and updates stock/movement history.</p>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs text-slate-500">Status</label>
                <select
                  value={poStatusFilter}
                  onChange={(e) => setPoStatusFilter(e.target.value as "All" | "Draft" | "Ordered" | "Partially Received" | "Received")}
                  className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                >
                  <option value="All">All</option>
                  <option value="Draft">Draft</option>
                  <option value="Ordered">Ordered</option>
                  <option value="Partially Received">Partially Received</option>
                  <option value="Received">Received</option>
                </select>
              </div>
            </div>
            {filteredPurchaseOrders.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                {purchaseOrders.length === 0 ? t.inventory.emptyPOs : "No purchase orders match this filter."}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/60 text-xs font-medium text-slate-500">
                      <th className="text-left px-5 py-3.5">{t.inventory.colPoNumber}</th>
                      <th className="text-left px-3 py-3.5">{t.inventory.colGarmentSize}</th>
                      <th className="text-left px-3 py-3.5">{t.inventory.colSupplier}</th>
                      <th className="text-right px-3 py-3.5">{t.inventory.colQty}</th>
                      <th className="text-right px-3 py-3.5">{t.inventory.colTotalCost}</th>
                      <th className="text-left px-3 py-3.5">{t.payroll.colStatus}</th>
                      <th className="text-right px-5 py-3.5">{t.overview.colAction}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPurchaseOrders.map((po) => (
                      <tr key={po.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                          <div>{po.poNumber}</div>
                          <div className="text-[11px] text-slate-400 font-normal">{formatDateTime(po.createdAt, "en-GB", { month: "short", day: "numeric", year: "numeric" })}</div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-medium text-slate-900">{po.garmentName}</div>
                          <div className="text-xs text-slate-500 font-mono">
                            {po.sku} · {t.inventory.sizeLabel} {po.size}
                          </div>
                          {po.notes && <div className="text-[11px] text-slate-400 mt-0.5">{po.notes}</div>}
                        </td>
                        <td className="px-3 py-3 text-slate-700 whitespace-nowrap">
                          {po.supplierName}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-800">
                          <div>{po.receivedQuantity ?? 0}/{po.quantity}</div>
                          <div className="text-[11px] text-slate-400">{Math.max(0, po.quantity - (po.receivedQuantity ?? 0))} left</div>
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                          {formatCurrency(po.totalCost, currency)}
                        </td>
                        <td className="px-3 py-3 text-xs font-semibold whitespace-nowrap">
                          <span
                            className={
                              po.status === "Received"
                                ? "text-emerald-700"
                                : po.status === "Ordered"
                                ? "text-[#1E3A5F]"
                                : "text-amber-700"
                            }
                          >
                            {translatePOStatus(po.status, lang)}
                          </span>
                          {po.receivedAt && (
                            <div className="text-[11px] font-normal text-slate-400 mt-0.5">
                              {formatDateTime(po.receivedAt, "en-GB", { month: "short", day: "numeric" })}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          {(() => {
                            const received = po.receivedQuantity ?? 0;
                            const outstanding = Math.max(0, po.quantity - received);
                            const raw = receiveQtyByPo[po.id] ?? String(outstanding);
                            const parsed = Math.round(Number(raw));
                            const qtyValid = Number.isFinite(parsed) && parsed > 0 && parsed <= outstanding;
                            return (
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            {po.status !== "Received" && (
                              <>
                                <input
                                  type="number"
                                  min={1}
                                  max={outstanding}
                                  value={raw}
                                  onChange={(e) => setReceiveQtyByPo((prev) => ({ ...prev, [po.id]: e.target.value }))}
                                  disabled={outstanding <= 0}
                                  aria-label={`Receive quantity for ${po.poNumber}`}
                                  className="w-20 px-2 py-1.5 text-xs font-mono border border-slate-200 rounded-md bg-white disabled:bg-slate-50 disabled:text-slate-400"
                                  title={`Outstanding: ${outstanding}`}
                                />
                                <button
                                  type="button"
                                  disabled={outstanding <= 0 || !qtyValid}
                                  onClick={() => {
                                    if (!qtyValid) return;
                                    onReceivePO(po.id, parsed);
                                    setReceiveQtyByPo((prev) => {
                                      const next = { ...prev };
                                      delete next[po.id];
                                      return next;
                                    });
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                  title="Receives entered quantity and updates stock/movement history."
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  {t.inventory.receiveBtn}
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePO(po)}
                              aria-label={`Delete ${po.poNumber}`}
                              className="p-1.5 text-slate-400 hover:text-red-700 rounded-md cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                            );
                          })()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-3 mb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Suppliers</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">PO totals below are derived from recorded purchase orders only (no payment ledger/balance tracking in shared model).</p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {suppliers.map((sup) => {
                const totals = supplierTotals.get(sup.id) || { ordered: 0, received: 0, draft: 0, count: 0 };
                const totalSupplierVal = totals.ordered + totals.received;
                const receivedShare = totalSupplierVal > 0 ? Math.round((totals.received / totalSupplierVal) * 100) : 0;
                return (
                  <div key={sup.id} className="apple-surface apple-surface-interactive rounded-2xl p-5 flex flex-col justify-between">
                    <div>
                      <div className="text-base font-semibold text-slate-900">{sup.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {sup.city} · {t.inventory.leadTime} {sup.leadTimeDays} {t.inventory.days}
                      </div>
                      <div className="mt-3 pt-3 border-t border-slate-100 space-y-1 text-xs text-slate-600">
                        <div>
                          {t.inventory.contact}: {sup.contact}
                        </div>
                        <div>{sup.email}</div>
                        <div>{sup.phone}</div>
                        <div className="pt-1 text-slate-500">
                          {sup.categories.map((c) => translateCategory(c, lang)).join(" · ")}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 pt-3 border-t border-slate-100 space-y-2.5">
                      {totalSupplierVal > 0 && (
                        <div>
                          <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                            <span>{lang === "bn" ? "ডেলিভারি সম্পন্ন" : "Fulfillment"}</span>
                            <span className="font-mono tabular-nums text-emerald-700 font-medium">{receivedShare}%</span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-emerald-500 rounded-full transition-all duration-300" style={{ width: `${receivedShare}%` }} />
                          </div>
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div className="bg-slate-50 rounded-xl px-2.5 py-2">
                          <div className="text-slate-500">Ordered (POs)</div>
                          <div className="font-mono tabular-nums text-slate-900 mt-0.5">{formatCurrency(totals.ordered, currency)}</div>
                        </div>
                        <div className="bg-emerald-50 rounded-xl px-2.5 py-2">
                          <div className="text-emerald-700">Received (POs)</div>
                          <div className="font-mono tabular-nums text-emerald-800 mt-0.5">{formatCurrency(totals.received, currency)}</div>
                        </div>
                        <div className="col-span-2 text-slate-500">Recorded POs: <span className="font-mono text-slate-700">{totals.count}</span> · Draft: <span className="font-mono text-slate-700">{formatCurrency(totals.draft, currency)}</span></div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Garment Modal */}
      {(showAddModal || editing) && (
        <GarmentModal
          initial={editing}
          suppliers={suppliers}
          onClose={() => {
            setEditing(null);
            onCloseAddModal();
          }}
          onSubmit={(item, isNew) => {
            onSaveGarment(item, isNew);
            setEditing(null);
            onCloseAddModal();
          }}
        />
      )}

      {/* Stock Adjustment Modal */}
      {adjustingTarget && (
        <AdjustStockModal
          item={adjustingTarget}
          onClose={() => onSetAdjustingTarget(null)}
          onSubmit={(size, delta, type, note) => {
            onAdjustStock(adjustingTarget.id, size, delta, type, note);
            onSetAdjustingTarget(null);
          }}
        />
      )}

      {/* New Purchase Order Modal */}
      {showPOModal && (
        <PurchaseOrderModal
          inventory={inventory}
          suppliers={suppliers}
          onClose={() => setShowPOModal(false)}
          onSubmit={(po) => {
            onCreatePO(po);
            setShowPOModal(false);
          }}
        />
      )}

      {/* Safe Delete Garment Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-sm p-6 shadow-2xl space-y-4 animate-modal-enter">
            <h3 className="text-base font-semibold text-slate-900">
              {t.inventory.confirmDeleteTitle}
            </h3>
            <p className="text-sm text-slate-600">
              {t.inventory.confirmDeleteBody}{" "}
              <span className="font-semibold text-slate-900">
                ({confirmDelete.sku} · {confirmDelete.name})
              </span>
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
              >
                {t.employees.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteGarment(confirmDelete.id);
                  setConfirmDelete(null);
                }}
                className="px-4 py-2 text-xs font-medium text-white bg-red-700 rounded-xl hover:bg-red-800 cursor-pointer"
              >
                {t.inventory.deleteBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Safe Delete Purchase Order Modal */}
      {confirmDeletePO && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-sm p-6 shadow-2xl space-y-4 animate-modal-enter">
            <h3 className="text-base font-semibold text-slate-900">
              {t.inventory.confirmDeletePoTitle}
            </h3>
            <p className="text-sm text-slate-600">
              {t.inventory.confirmDeletePoBody}{" "}
              <span className="font-semibold text-slate-900">
                ({confirmDeletePO.poNumber} · {confirmDeletePO.garmentName})
              </span>
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeletePO(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
              >
                {t.employees.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeletePO(confirmDeletePO.id);
                  setConfirmDeletePO(null);
                }}
                className="px-4 py-2 text-xs font-medium text-white bg-red-700 rounded-xl hover:bg-red-800 cursor-pointer"
              >
                {t.inventory.deleteBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Supplier Modal */}
      {showSupplierModal && (
        <SupplierModal
          onClose={() => setShowSupplierModal(false)}
          onSubmit={(sup) => {
            onSaveSupplier(sup);
            setShowSupplierModal(false);
          }}
        />
      )}

      {/* Garment Hang Tag & Barcode Modal */}
      {barcodeTarget && (
        <BarcodeTagModal
          shopName={shopName}
          currency={currency}
          garment={barcodeTarget}
          onClose={() => setBarcodeTarget(null)}
        />
      )}
    </div>
  );
}

function GarmentModal({
  initial,
  suppliers,
  onClose,
  onSubmit,
}: {
  initial: GarmentItem | null;
  suppliers: Supplier[];
  onClose: () => void;
  onSubmit: (item: GarmentItem, isNew: boolean) => void;
}) {
  const { lang, t } = useI18n();
  const [name, setName] = useState(initial?.name || "");
  const [sku, setSku] = useState(initial?.sku || "");
  const [category, setCategory] = useState<GarmentCategory>(initial?.category || "Men's");
  const [subType, setSubType] = useState(initial?.subType || "Shirts");
  const [fabric, setFabric] = useState(initial?.fabric || "100% Cotton");
  const [color, setColor] = useState(initial?.color || "");
  const [season, setSeason] = useState(initial?.season || "All-Season");
  const [supplierId, setSupplierId] = useState(initial?.supplierId || suppliers[0]?.id || "");
  const [costPrice, setCostPrice] = useState(String(initial?.costPrice ?? 25));
  const [retailPrice, setRetailPrice] = useState(String(initial?.retailPrice ?? 72));
  const [reorderLevel, setReorderLevel] = useState(String(initial?.reorderLevel ?? 15));
  const [rackLocation, setRackLocation] = useState(initial?.rackLocation || "A1-01");
  const [sizes, setSizes] = useState<Record<string, number>>(
    initial?.sizes || { XS: 4, S: 6, M: 8, L: 6, XL: 4, XXL: 2 }
  );

  const applyPreset = (presetKey: string) => {
    const keys = SIZE_PRESETS[presetKey];
    if (!keys) return;
    const next: Record<string, number> = {};
    keys.forEach((k) => {
      next[k] = sizes[k] ?? 4;
    });
    setSizes(next);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !sku.trim()) return;
    onSubmit(
      {
        id: initial?.id || `gar-${Date.now()}`,
        sku: sku.trim().toUpperCase(),
        name: name.trim(),
        category,
        subType: subType.trim() || "Apparel",
        fabric: fabric.trim() || "Cotton Blend",
        color: color.trim() || "Neutral",
        season: season.trim() || "All-Season",
        supplierId,
        costPrice: Math.max(0, Number(costPrice) || 0),
        retailPrice: Math.max(0, Number(retailPrice) || 0),
        reorderLevel: Math.max(0, Math.round(Number(reorderLevel) || 0)),
        rackLocation: rackLocation.trim() || "A1-01",
        sizes,
        updatedAt: new Date().toISOString(),
      },
      !initial
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl animate-modal-enter">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">
            {initial ? t.inventory.modalEditTitle : t.inventory.modalAddTitle}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.payroll.close}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.inventory.garmentName}
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.inventory.garmentNamePlaceholder}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.inventory.sku}
              </label>
              <input
                required
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="WMN-KN-030"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.inventory.category}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as GarmentCategory)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              >
                {CATEGORIES.filter((c) => c !== "All").map((c) => (
                  <option key={c} value={c}>
                    {translateCategory(c as GarmentCategory, lang)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.inventory.subType}
              </label>
              <input
                value={subType}
                onChange={(e) => setSubType(e.target.value)}
                placeholder={t.inventory.subTypePlaceholder}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.inventory.colorway} (variant)
              </label>
              <input
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder={t.inventory.colorwayPlaceholder}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.inventory.fabric} / Material
              </label>
              <input
                value={fabric}
                onChange={(e) => setFabric(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.inventory.season}
              </label>
              <input
                value={season}
                onChange={(e) => setSeason(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.inventory.supplier}
              </label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.inventory.costPrice}
              </label>
              <input
                type="number"
                min={0}
                step="0.5"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.inventory.retailPrice}
              </label>
              <input
                type="number"
                min={0}
                step="0.5"
                value={retailPrice}
                onChange={(e) => setRetailPrice(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.inventory.reorderLevelLabel}
              </label>
              <input
                type="number"
                min={0}
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.inventory.rackBin}
              </label>
              <input
                value={rackLocation}
                onChange={(e) => setRackLocation(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <label className="text-xs font-semibold text-slate-700">
                {t.inventory.stockBySize}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {Object.keys(SIZE_PRESETS).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="px-2 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
              {Object.entries(sizes).map(([sizeKey, qty]) => (
                <div key={sizeKey}>
                  <label className="block text-[11px] font-mono text-slate-500 mb-1 text-center">
                    {sizeKey}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={qty}
                    onChange={(e) =>
                      setSizes((prev) => ({
                        ...prev,
                        [sizeKey]: Math.max(0, Math.round(Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-full text-center px-2 py-1.5 text-sm font-mono border border-slate-200 rounded-md focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              {t.employees.cancel}
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] cursor-pointer"
            >
              {initial ? t.employees.saveChanges : t.inventory.addGarmentSku}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function AdjustStockModal({
  item,
  onClose,
  onSubmit,
}: {
  item: GarmentItem;
  onClose: () => void;
  onSubmit: (size: string, delta: number, type: StockMovementType, note: string) => void;
}) {
  const { lang, t } = useI18n();
  const sizeKeys = Object.keys(item.sizes);
  const [size, setSize] = useState(sizeKeys[0] || "");
  const [type, setType] = useState<StockMovementType>("Restock");
  const [qty, setQty] = useState("5");
  const [note, setNote] = useState("");

  const isOutgoing = type === "Sale" || type === "Damaged";
  const safeSize = sizeKeys.includes(size) ? size : (sizeKeys[0] || "");
  const currentQty = safeSize ? (item.sizes[safeSize] ?? 0) : 0;
  const numericQty = Math.max(1, Math.round(Number(qty) || 0));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!safeSize) return;
    const delta = isOutgoing ? -numericQty : numericQty;
    onSubmit(safeSize, delta, type, note.trim() || `${type} adjustment`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl animate-modal-enter">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{t.inventory.adjustTitle}</h3>
            <p className="text-xs text-slate-500 font-mono mt-0.5">
              {item.sku} · {item.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.payroll.close}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.inventory.sizeLabel}
              </label>
              <select
                value={safeSize}
                onChange={(e) => setSize(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              >
                {sizeKeys.map((k) => (
                  <option key={k} value={k}>
                    {k} ({t.inventory.currentLabel}: {item.sizes[k]})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.inventory.movementType}
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as StockMovementType)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              >
                <option value="Restock">{translateMovementType("Restock", lang)}</option>
                <option value="Return">{translateMovementType("Return", lang)}</option>
                <option value="Sale">{translateMovementType("Sale", lang)}</option>
                <option value="Damaged">{translateMovementType("Damaged", lang)}</option>
                <option value="Adjustment">{translateMovementType("Adjustment", lang)}</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.inventory.quantityLabel}
            </label>
            <input
              type="number"
              min={1}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
            />
            <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
              {safeSize
                ? `${t.inventory.newBalancePrefix} ${safeSize}: ${Math.max(0, currentQty + (isOutgoing ? -numericQty : numericQty))}`
                : (lang === "bn" ? "এই SKU-তে কোনো সাইজ নেই।" : "No size rows available for this SKU.")}
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.inventory.noteLabel}
            </label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.inventory.notePlaceholder}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
            />
          </div>

          <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              {t.employees.cancel}
            </button>
            <button
              type="submit"
              disabled={!safeSize}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] disabled:opacity-50 cursor-pointer"
            >
              {t.inventory.applyAdj}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function PurchaseOrderModal({
  inventory,
  suppliers,
  onClose,
  onSubmit,
}: {
  inventory: GarmentItem[];
  suppliers: Supplier[];
  onClose: () => void;
  onSubmit: (po: Omit<PurchaseOrder, "id" | "poNumber" | "createdAt">) => void;
}) {
  const { t } = useI18n();
  const [garmentId, setGarmentId] = useState(inventory[0]?.id || "");
  const garment = inventory.find((g) => g.id === garmentId) || inventory[0];
  const garmentSizeKeys = Object.keys(garment?.sizes || {});
  const [size, setSize] = useState(garmentSizeKeys[0] || "");
  const [quantity, setQuantity] = useState("10");
  const [notes, setNotes] = useState("");

  const mappedSupplier = suppliers.find((s) => s.id === garment?.supplierId);
  const supplier = mappedSupplier || (!garment?.supplierId ? suppliers[0] : undefined);
  const safeSize = garment && garmentSizeKeys.includes(size) ? size : (garmentSizeKeys[0] || "");
  const qty = Math.max(1, Math.round(Number(quantity) || 1));

  const handleGarmentChange = (id: string) => {
    setGarmentId(id);
    const next = inventory.find((g) => g.id === id);
    if (next) {
      setSize(Object.keys(next.sizes)[0] || "");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!garment || !supplier || !safeSize) return;
    onSubmit({
      supplierId: supplier.id,
      supplierName: supplier.name,
      garmentId: garment.id,
      sku: garment.sku,
      garmentName: garment.name,
      size: safeSize,
      quantity: qty,
      unitCost: garment.costPrice,
      totalCost: Number((qty * garment.costPrice).toFixed(2)),
      status: "Ordered",
      notes: notes.trim() || "Standard replenishment order",
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl animate-modal-enter">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">{t.inventory.createPoTitle}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.payroll.close}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.inventory.garmentSkuLabel}
            </label>
            <select
              value={garmentId}
              onChange={(e) => handleGarmentChange(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
            >
              {inventory.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.sku} — {g.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.inventory.sizeLabel}
              </label>
              <select
                value={safeSize}
                onChange={(e) => setSize(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              >
                {garmentSizeKeys.length === 0 ? (
                  <option value="">No sizes</option>
                ) : (
                  garmentSizeKeys.map((s) => (
                    <option key={s} value={s}>
                      {s} ({garment?.sizes[s] ?? 0})
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.inventory.orderQtyLabel}
              </label>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
          </div>

          <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3 font-mono tabular-nums">
            {t.inventory.supplier}: {supplier?.name || "—"} · {t.inventory.unitLabel}{" "}
            {formatCurrency(garment?.costPrice || 0)} · {t.inventory.estTotal}{" "}
            {formatCurrency(qty * (garment?.costPrice || 0))}
          </div>
          {(!garment || !supplier || !safeSize) && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              {!garment
                ? "Add a garment SKU before creating a purchase order."
                : !supplier
                ? "Add/select a supplier before creating a purchase order."
                : "Selected garment has no size rows. Add sizes before ordering."}
            </p>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.inventory.noteLabel}
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.inventory.poNotePlaceholder}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
            />
          </div>

          <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              {t.employees.cancel}
            </button>
            <button
              type="submit"
              disabled={!garment || !supplier || !safeSize}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] disabled:opacity-50 cursor-pointer"
            >
              {t.inventory.issuePo}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function SupplierModal({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (supplier: Supplier) => void;
}) {
  const { lang, t } = useI18n();
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [leadTime, setLeadTime] = useState("7");
  const [selectedCats, setSelectedCats] = useState<GarmentCategory[]>(["Men's"]);

  const allCategories: GarmentCategory[] = [
    "Men's",
    "Women's",
    "Kids",
    "Ethnic & Formal",
    "Outerwear",
    "Accessories",
  ];

  const toggleCat = (cat: GarmentCategory) => {
    setSelectedCats((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const sup: Supplier = {
      id: `sup-${Date.now()}`,
      name: name.trim(),
      contact: contact.trim() || "Operations",
      email: email.trim() || "orders@supplier.example",
      phone: phone.trim() || "+1 (555) 000-0000",
      city: city.trim() || "Local Hub",
      leadTimeDays: Math.max(1, Math.round(Number(leadTime) || 7)),
      categories: selectedCats.length > 0 ? selectedCats : ["Men's"],
    };
    onSubmit(sup);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl animate-modal-enter">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">
            {lang === "bn" ? "নতুন সাপ্লায়ার যোগ করুন" : "Add New Supplier"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.payroll.close}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {lang === "bn" ? "সাপ্লায়ার / মিলের নাম *" : "Supplier / Mill Name *"}
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Bengal Loom Mills"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {lang === "bn" ? "যোগাযোগকারী ব্যক্তি" : "Contact Person"}
              </label>
              <input
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="Manager name"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {lang === "bn" ? "শহর / ঠিকানা" : "City / Location"}
              </label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g., Dhaka, BD"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.employees.email}
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="orders@mill.com"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.employees.phone}
              </label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+880 1700..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {lang === "bn" ? "ডেলিভারি সময় (দিন)" : "Lead Time (days)"}
            </label>
            <input
              type="number"
              min={1}
              value={leadTime}
              onChange={(e) => setLeadTime(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-2">
              {lang === "bn" ? "সরবরাহকৃত ক্যাটাগরি" : "Supplied Categories"}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {allCategories.map((cat) => {
                const active = selectedCats.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCat(cat)}
                    className={`px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                      active
                        ? "bg-[#1E3A5F] text-white border-[#1E3A5F]"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {translateCategory(cat, lang)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              {t.employees.cancel}
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] cursor-pointer"
            >
              {lang === "bn" ? "সাপ্লায়ার সংরক্ষণ করুন" : "Save Supplier"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

