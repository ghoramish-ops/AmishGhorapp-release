import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bot,
  DatabaseBackup,
  Languages,
  LayoutDashboard,
  Package,
  Plus,
  Receipt,
  Ruler,
  Search,
  ShoppingBag,
  ShoppingCart,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { AppView, ShopState } from "../types";
import { Language, useI18n } from "../i18n/translations";
import { formatCurrency, getGarmentTotalUnits } from "../utils/storage";

interface CommandPaletteProps {
  open: boolean;
  state: ShopState;
  assistantEnabled: boolean;
  onClose: () => void;
  onNavigate: (view: AppView) => void;
  onToggleLanguage: (next: Language) => void;
  onOpenQuickSale: () => void;
  onOpenAddEmployee: () => void;
  onOpenAddGarment: () => void;
  onExportBackup: () => void;
}

interface PaletteItem {
  id: string;
  group: string;
  title: string;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  state,
  assistantEnabled,
  onClose,
  onNavigate,
  onToggleLanguage,
  onOpenQuickSale,
  onOpenAddEmployee,
  onOpenAddGarment,
  onExportBackup,
}: CommandPaletteProps) {
  const { lang, t } = useI18n();
  const bn = lang === "bn";
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteItem[] = [
      {
        id: "act-lang",
        group: bn ? "দ্রুত কাজ" : "Quick Actions",
        title: bn ? "Switch to English (ইংরেজি)" : "বাংলা ভাষায় পরিবর্তন করুন (Bangla)",
        subtitle: bn ? "ইংরেজি এবং বাংলা মোড পরিবর্তন" : "Toggle interface language",
        icon: Languages,
        onSelect: () => {
          onToggleLanguage(bn ? "en" : "bn");
          onClose();
        },
      },
      {
        id: "act-sale",
        group: bn ? "দ্রুত কাজ" : "Quick Actions",
        title: t.overview.quickSaleBtn,
        subtitle: bn ? "তাৎক্ষণিক স্টক বিক্রয় এন্ট্রি" : "Deduct garment stock immediately",
        icon: ShoppingBag,
        onSelect: () => {
          onClose();
          onOpenQuickSale();
        },
      },
      {
        id: "act-emp",
        group: bn ? "দ্রুত কাজ" : "Quick Actions",
        title: t.header.addEmployee,
        subtitle: bn ? "কর্মচারী তালিকায় নতুন যোগ" : "Add a new staff member",
        icon: Plus,
        onSelect: () => {
          onNavigate("employees");
          onClose();
          onOpenAddEmployee();
        },
      },
      {
        id: "act-garment",
        group: bn ? "দ্রুত কাজ" : "Quick Actions",
        title: t.header.addGarment,
        subtitle: bn ? "নতুন পোশাক ও সাইজ যোগ করুন" : "Register a new SKU in catalog",
        icon: Package,
        onSelect: () => {
          onNavigate("inventory");
          onClose();
          onOpenAddGarment();
        },
      },
      {
        id: "act-backup",
        group: bn ? "দ্রুত কাজ" : "Quick Actions",
        title: bn ? "JSON ব্যাকআপ ডাউনলোড" : "Download JSON Backup",
        subtitle: bn ? "লোকাল ডাটা সংরক্ষণ" : "Export complete store snapshot",
        icon: DatabaseBackup,
        onSelect: () => {
          onExportBackup();
          onClose();
        },
      },
      {
        id: "nav-overview",
        group: bn ? "পেজ নেভিগেশন" : "Pages",
        title: t.nav.overview,
        icon: LayoutDashboard,
        onSelect: () => {
          onNavigate("overview");
          onClose();
        },
      },
      {
        id: "nav-employees",
        group: bn ? "পেজ নেভিগেশন" : "Pages",
        title: t.nav.employees,
        icon: Users,
        onSelect: () => {
          onNavigate("employees");
          onClose();
        },
      },
      {
        id: "nav-payroll",
        group: bn ? "পেজ নেভিগেশন" : "Pages",
        title: t.nav.payroll,
        icon: Wallet,
        onSelect: () => {
          onNavigate("payroll");
          onClose();
        },
      },
      {
        id: "nav-inventory",
        group: bn ? "পেজ নেভিগেশন" : "Pages",
        title: t.nav.inventory,
        icon: Package,
        onSelect: () => {
          onNavigate("inventory");
          onClose();
        },
      },
      {
        id: "nav-sales",
        group: bn ? "পেজ নেভিগেশন" : "Pages",
        title: t.nav.sales,
        icon: ShoppingCart,
        onSelect: () => {
          onNavigate("sales");
          onClose();
        },
      },
      {
        id: "nav-expenses",
        group: bn ? "পেজ নেভিগেশন" : "Pages",
        title: t.nav.expenses,
        icon: Receipt,
        onSelect: () => {
          onNavigate("expenses");
          onClose();
        },
      },
      {
        id: "nav-customers",
        group: bn ? "পেজ নেভিগেশন" : "Pages",
        title: t.nav.customers,
        icon: Ruler,
        onSelect: () => {
          onNavigate("customers");
          onClose();
        },
      },
      ...(assistantEnabled
        ? [
            {
              id: "nav-agent",
              group: bn ? "পেজ নেভিগেশন" : "Pages",
              title: t.nav.agent,
              icon: Bot,
              onSelect: () => {
                onNavigate("agent");
                onClose();
              },
            },
          ]
        : []),
    ];

    if (q) {
      for (const emp of state.employees) {
        if (`${emp.name} ${emp.role} ${emp.code}`.toLowerCase().includes(q)) {
          list.push({
            id: `emp-${emp.id}`,
            group: bn ? "কর্মচারী" : "Employees",
            title: emp.name,
            subtitle: `${emp.code} · ${emp.role} · ${emp.attendanceToday}`,
            icon: Users,
            onSelect: () => {
              onNavigate("employees");
              onClose();
            },
          });
        }
      }
      for (const g of state.inventory) {
        if (`${g.name} ${g.sku} ${g.color} ${g.category}`.toLowerCase().includes(q)) {
          list.push({
            id: `gar-${g.id}`,
            group: bn ? "পণ্য মজুদ" : "Inventory",
            title: g.name,
            subtitle: `${g.sku} · ${getGarmentTotalUnits(g)} pcs · ${formatCurrency(g.retailPrice, state.currency)}`,
            icon: Package,
            onSelect: () => {
              onNavigate("inventory");
              onClose();
            },
          });
        }
      }
      for (const c of state.customers || []) {
        if (`${c.name} ${c.phone} ${c.address || ""}`.toLowerCase().includes(q)) {
          list.push({
            id: `cust-${c.id}`,
            group: bn ? "গ্রাহক" : "Customers",
            title: c.name,
            subtitle: `${c.phone}${c.address ? ` · ${c.address}` : ""}`,
            icon: Ruler,
            onSelect: () => {
              onNavigate("customers");
              onClose();
            },
          });
        }
      }
    }

    return list
      .filter((item) => {
        if (!q) return true;
        return `${item.title} ${item.subtitle || ""} ${item.group}`.toLowerCase().includes(q);
      })
      .slice(0, 12);
  }, [
    query,
    bn,
    t,
    state,
    assistantEnabled,
    onClose,
    onNavigate,
    onToggleLanguage,
    onOpenQuickSale,
    onOpenAddEmployee,
    onOpenAddGarment,
    onExportBackup,
  ]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === "Enter" && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].onSelect();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-start justify-center pt-[12vh] p-4 animate-backdrop-fade"
      onClick={onClose}
    >
      <div
        className="bg-white/95 backdrop-blur-xl border border-slate-200 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200/80">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder={
              bn
                ? "পেজ, কর্মচারী, SKU, গ্রাহক বা কাজ খুঁজুন..."
                : "Search pages, SKUs, staff, customers, or actions..."
            }
            className="w-full text-sm bg-transparent focus:outline-none text-slate-900 placeholder-slate-400"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-1">
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              {bn ? "কোনো ফলাফল পাওয়া যায়নি।" : "No matching pages, records, or actions."}
            </div>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.onSelect}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                    active ? "bg-[#1E3A5F] text-white" : "hover:bg-slate-100 text-slate-800"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${active ? "text-white" : "text-slate-400"}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">{item.title}</div>
                      {item.subtitle && (
                        <div
                          className={`text-[11px] truncate ${
                            active ? "text-slate-200" : "text-slate-500"
                          }`}
                        >
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[10px] ${
                        active ? "text-slate-200" : "text-slate-400"
                      }`}
                    >
                      {item.group}
                    </span>
                    <ArrowRight className={`w-3.5 h-3.5 ${active ? "text-white" : "text-slate-300"}`} />
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between text-[11px] text-slate-500">
          <span>{bn ? "নেভিগেট করতে ↑↓ এবং নির্বাচন করতে Enter" : "↑↓ to navigate · Enter to open · Esc to close"}</span>
          <span className="font-mono">⌘K</span>
        </div>
      </div>
    </div>
  );
}
