import React, { useMemo, useState } from "react";
import {
  Edit3,
  Mail,
  MapPin,
  Phone,
  Plus,
  Printer,
  Ruler,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Customer, OrderRecord, SaleRecord } from "../types";
import { formatCurrency, formatDateTime } from "../utils/storage";
import { useI18n } from "../i18n/translations";

interface CustomersViewProps {
  shopName: string;
  currency: string;
  customers: Customer[];
  sales: SaleRecord[];
  orders: OrderRecord[];
  onSaveCustomer: (customer: Omit<Customer, "id" | "createdAt"> & { id?: string }) => void;
  onDeleteCustomer: (id: string) => void;
}

export function CustomersView({
  shopName,
  currency,
  customers = [],
  sales = [],
  orders = [],
  onSaveCustomer,
  onDeleteCustomer,
}: CustomersViewProps) {
  const { lang, t } = useI18n();
  const bn = lang === "bn";

  const [searchQuery, setSearchQuery] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [printingCustomer, setPrintingCustomer] = useState<Customer | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [chest, setChest] = useState("");
  const [waist, setWaist] = useState("");
  const [sleeve, setSleeve] = useState("");
  const [length, setLength] = useState("");
  const [shoulders, setShoulders] = useState("");
  const [collar, setCollar] = useState("");
  const [hip, setHip] = useState("");
  const [fitPreference, setFitPreference] = useState<"Slim" | "Regular" | "Relaxed">("Regular");
  const [fitNotes, setFitNotes] = useState("");

  const customerStats = useMemo(() => {
    const stats = new Map<string, { spent: number; invoices: number; orders: number }>();
    for (const s of sales) {
      if (s.status !== "Completed" || !s.customerId) continue;
      const cur = stats.get(s.customerId) || { spent: 0, invoices: 0, orders: 0 };
      cur.spent += s.total || 0;
      cur.invoices += 1;
      stats.set(s.customerId, cur);
    }
    for (const o of orders) {
      if (!o.customerId) continue;
      const cur = stats.get(o.customerId) || { spent: 0, invoices: 0, orders: 0 };
      cur.orders += 1;
      stats.set(o.customerId, cur);
    }
    return stats;
  }, [sales, orders]);

  const measuredCount = customers.filter(
    (c) =>
      c.measurements &&
      Object.entries(c.measurements).some(
        ([k, v]) => k !== "fitPreference" && k !== "notes" && v !== undefined
      )
  ).length;

  const totalCustomerSpend = [...customerStats.values()].reduce((s, x) => s + x.spent, 0);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.address && c.address.toLowerCase().includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q))
    );
  }, [customers, searchQuery]);

  const handleOpenAdd = () => {
    setEditingCustomer(null);
    setName("");
    setPhone("");
    setEmail("");
    setAddress("");
    setNotes("");
    setChest("");
    setWaist("");
    setSleeve("");
    setLength("");
    setShoulders("");
    setCollar("");
    setHip("");
    setFitPreference("Regular");
    setFitNotes("");
    setShowModal(true);
  };

  const handleOpenEdit = (c: Customer) => {
    setEditingCustomer(c);
    setName(c.name);
    setPhone(c.phone);
    setEmail(c.email || "");
    setAddress(c.address || "");
    setNotes(c.notes || "");
    setChest(c.measurements?.chest !== undefined ? String(c.measurements.chest) : "");
    setWaist(c.measurements?.waist !== undefined ? String(c.measurements.waist) : "");
    setSleeve(c.measurements?.sleeve !== undefined ? String(c.measurements.sleeve) : "");
    setLength(c.measurements?.length !== undefined ? String(c.measurements.length) : "");
    setShoulders(c.measurements?.shoulders !== undefined ? String(c.measurements.shoulders) : "");
    setCollar(c.measurements?.collar !== undefined ? String(c.measurements.collar) : "");
    setHip(c.measurements?.hip !== undefined ? String(c.measurements.hip) : "");
    setFitPreference(c.measurements?.fitPreference || "Regular");
    setFitNotes(c.measurements?.notes || "");
    setShowModal(true);
  };

  const toNum = (val: string) => {
    if (!val.trim()) return undefined;
    const n = Number(val);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;

    onSaveCustomer({
      id: editingCustomer?.id,
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim() || undefined,
      address: address.trim() || undefined,
      notes: notes.trim() || undefined,
      measurements: {
        chest: toNum(chest),
        waist: toNum(waist),
        sleeve: toNum(sleeve),
        length: toNum(length),
        shoulders: toNum(shoulders),
        collar: toNum(collar),
        hip: toNum(hip),
        fitPreference,
        notes: fitNotes.trim() || undefined,
      },
    });
    setShowModal(false);
  };

  return (
    <div className="space-y-6">
      {/* Page KPI Dashboard */}
      <div className="grid grid-cols-1 sm:grid-cols-3 apple-surface rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-slate-100 overflow-hidden">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">
            {bn ? "মোট নিবন্ধিত গ্রাহক" : "Total CRM Profiles"}
          </div>
          <div className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {customers.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {bn ? "লোকাল স্টোর ডিরেক্টরি" : "Local store client directory"}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">
            {bn ? "সংরক্ষিত টেইলরিং মাপ" : "Saved Tailoring Fits"}
          </div>
          <div className="mt-1.5 text-2xl font-semibold text-[#1E3A5F] font-mono tabular-nums">
            {measuredCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {bn ? "বিসপোক ও অল্টারেশনের জন্য" : "Ready for bespoke & alterations"}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">
            {bn ? "গ্রাহক-ভিত্তিক বিক্রয়" : "Linked Client Revenue"}
          </div>
          <div className="mt-1.5 text-2xl font-semibold text-emerald-700 font-mono tabular-nums">
            {formatCurrency(totalCustomerSpend, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {bn ? "সম্পন্ন POS ইনভয়েস থেকে" : "From completed POS invoices"}
          </div>
        </div>
      </div>

      {/* Header & Search */}
      <div className="apple-surface rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-[#1E3A5F]" />
            {bn ? "গ্রাহক CRM ও টেইলরিং মাপের খাতা" : "Customer CRM & Tailoring Measurements"}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {bn
              ? "ক্রেতার যোগাযোগ, বিক্রয় ইতিহাস এবং পাঞ্জাবি/স্যুট/ব্লাউজের বডি মাপ সংরক্ষণ ও প্রিন্ট করুন।"
              : "Manage customer contacts, lifetime spend, and printable tailoring measurement cards."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={bn ? "নাম বা ফোন নম্বর..." : "Search name, phone, area..."}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50/70 focus:bg-white focus:outline-none focus:border-[#1E3A5F]"
            />
          </div>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] rounded-xl hover:bg-[#162C49] apple-press whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {bn ? "নতুন গ্রাহক" : "Add Customer"}
          </button>
        </div>
      </div>

      {/* Customers Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredCustomers.length === 0 ? (
          <div className="col-span-full apple-surface rounded-2xl p-12 text-center text-slate-400 text-xs">
            {bn ? "কোনো গ্রাহকের রেকর্ড পাওয়া যায়নি।" : "No customer profiles match your search."}
          </div>
        ) : (
          filteredCustomers.map((cust) => {
            const st = customerStats.get(cust.id) || { spent: 0, invoices: 0, orders: 0 };
            const m = cust.measurements;
            const hasMeasurements =
              m &&
              [m.chest, m.waist, m.sleeve, m.length, m.shoulders, m.collar, m.hip].some(
                (v) => v !== undefined
              );

            return (
              <div
                key={cust.id}
                className="apple-surface apple-surface-interactive rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 truncate">{cust.name}</h3>
                      <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        {st.invoices} {bn ? "বিক্রয়" : "sales"} · {st.orders}{" "}
                        {bn ? "অর্ডার" : "orders"} · {formatCurrency(st.spent, currency)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPrintingCustomer(cust)}
                        className="p-1.5 text-slate-400 hover:text-[#1E3A5F] hover:bg-slate-100 rounded-lg apple-press cursor-pointer"
                        title={bn ? "মাপ কার্ড প্রিন্ট" : "Print Measurement Card"}
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(cust)}
                        className="p-1.5 text-slate-400 hover:text-[#1E3A5F] hover:bg-slate-100 rounded-lg apple-press cursor-pointer"
                        title={bn ? "সম্পাদনা" : "Edit"}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCustomer(cust.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg apple-press cursor-pointer"
                        title={bn ? "মুছুন" : "Delete"}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-mono tabular-nums">{cust.phone}</span>
                    </div>
                    {cust.email && (
                      <div className="flex items-center gap-2">
                        <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{cust.email}</span>
                      </div>
                    )}
                    {cust.address && (
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{cust.address}</span>
                      </div>
                    )}
                  </div>

                  {hasMeasurements && m && (
                    <div className="pt-3 border-t border-slate-100">
                      <div className="flex items-center justify-between text-[11px] font-medium text-slate-700 mb-2">
                        <span className="inline-flex items-center gap-1.5">
                          <Ruler className="w-3.5 h-3.5 text-[#1E3A5F]" />
                          {bn ? "টেইলরিং মাপ (ইঞ্চি)" : "Tailoring Fit (inches)"}
                        </span>
                        {m.fitPreference && (
                          <span className="text-slate-500">{m.fitPreference} Fit</span>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono tabular-nums bg-slate-50 p-2.5 rounded-xl text-slate-700">
                        {m.chest !== undefined && <div>Chest: {m.chest}&quot;</div>}
                        {m.waist !== undefined && <div>Waist: {m.waist}&quot;</div>}
                        {m.sleeve !== undefined && <div>Sleeve: {m.sleeve}&quot;</div>}
                        {m.length !== undefined && <div>Len: {m.length}&quot;</div>}
                        {m.shoulders !== undefined && <div>Shld: {m.shoulders}&quot;</div>}
                        {m.collar !== undefined && <div>Col: {m.collar}&quot;</div>}
                        {m.hip !== undefined && <div>Hip: {m.hip}&quot;</div>}
                      </div>
                    </div>
                  )}
                </div>

                {(cust.notes || m?.notes) && (
                  <div className="text-[11px] text-slate-500 border-t border-slate-100 pt-2.5">
                    {m?.notes || cust.notes}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Add / Edit Customer Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl animate-modal-enter">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingCustomer
                  ? bn
                    ? "গ্রাহক ও মাপ সম্পাদনা"
                    : "Edit Customer & Tailoring Fit"
                  : bn
                  ? "নতুন গ্রাহক যোগ করুন"
                  : "Add New Customer"}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {bn ? "গ্রাহকের নাম *" : "Full Name *"}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Tariq Mahmud"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {bn ? "ফোন নম্বর *" : "Phone Number *"}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="+880 1711-000000"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-xl focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {bn ? "ইমেইল" : "Email"}
                  </label>
                  <input
                    type="email"
                    placeholder="client@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {bn ? "ঠিকানা" : "Address / Area"}
                  </label>
                  <input
                    type="text"
                    placeholder="Gulshan-2, Dhaka"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                    <Ruler className="w-3.5 h-3.5 text-[#1E3A5F]" />
                    {bn ? "টেইলরিং বডি মাপ (ইঞ্চি)" : "Tailoring Measurements (inches)"}
                  </h4>
                  <select
                    value={fitPreference}
                    onChange={(e) =>
                      setFitPreference(e.target.value as "Slim" | "Regular" | "Relaxed")
                    }
                    className="px-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  >
                    <option value="Slim">{bn ? "স্লিম ফিট" : "Slim Fit"}</option>
                    <option value="Regular">{bn ? "রেগুলার ফিট" : "Regular Fit"}</option>
                    <option value="Relaxed">{bn ? "লুজ/রিল্যাক্সড ফিট" : "Relaxed Fit"}</option>
                  </select>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                  {[
                    { label: bn ? "বুক (Chest)" : "Chest", val: chest, set: setChest },
                    { label: bn ? "কোমর (Waist)" : "Waist", val: waist, set: setWaist },
                    { label: bn ? "হাতা (Sleeve)" : "Sleeve", val: sleeve, set: setSleeve },
                    { label: bn ? "লম্বা (Length)" : "Length", val: length, set: setLength },
                    { label: bn ? "কাঁধ (Shoulder)" : "Shoulders", val: shoulders, set: setShoulders },
                    { label: bn ? "কলার (Collar)" : "Collar", val: collar, set: setCollar },
                    { label: bn ? "হিপ (Hip)" : "Hip", val: hip, set: setHip },
                  ].map((field) => (
                    <div key={field.label}>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1 truncate">
                        {field.label}
                      </label>
                      <input
                        type="number"
                        step="0.25"
                        min="0"
                        placeholder="—"
                        value={field.val}
                        onChange={(e) => field.set(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-xl focus:outline-none focus:border-[#1E3A5F]"
                      />
                    </div>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {bn ? "টেইলরিং নির্দেশনা" : "Tailoring Fit Notes"}
                  </label>
                  <input
                    type="text"
                    placeholder={bn ? "যেমন: কলার হাফ ইঞ্চি ঢিলা রাখবেন" : "e.g., Tapered sleeves, mandarin collar"}
                    value={fitNotes}
                    onChange={(e) => setFitNotes(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {bn ? "সাধারণ নোট" : "General Notes"}
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1E3A5F]"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 apple-press cursor-pointer"
                >
                  {t.employees.cancel}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] rounded-xl hover:bg-[#162C49] apple-press cursor-pointer"
                >
                  {bn ? "গ্রাহক সংরক্ষণ করুন" : "Save Customer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Measurement Card Modal */}
      {printingCustomer && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-modal-enter">
            <div className="no-print px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {bn ? "টেইলরিং মেজারমেন্ট কার্ড" : "Tailor Measurement Card"}
              </h3>
              <button
                type="button"
                onClick={() => setPrintingCustomer(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                <div>
                  <div className="text-xs font-medium text-slate-500">{shopName}</div>
                  <h4 className="text-lg font-bold text-slate-900 mt-0.5">
                    {printingCustomer.name}
                  </h4>
                  <div className="text-xs font-mono text-slate-600">
                    {printingCustomer.phone}
                  </div>
                </div>
                <div className="text-right text-xs text-slate-500">
                  <div>{printingCustomer.measurements?.fitPreference || "Regular"} Fit</div>
                  <div className="font-mono mt-0.5">
                    {formatDateTime(printingCustomer.createdAt, "en-GB", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs font-mono tabular-nums">
                {[
                  ["Chest", printingCustomer.measurements?.chest],
                  ["Waist", printingCustomer.measurements?.waist],
                  ["Sleeve", printingCustomer.measurements?.sleeve],
                  ["Length", printingCustomer.measurements?.length],
                  ["Shoulders", printingCustomer.measurements?.shoulders],
                  ["Collar", printingCustomer.measurements?.collar],
                  ["Hip", printingCustomer.measurements?.hip],
                ].map(([label, value]) => (
                  <div
                    key={String(label)}
                    className="flex items-center justify-between px-3 py-2 bg-slate-50 rounded-xl border border-slate-100"
                  >
                    <span className="text-slate-500 font-sans">{label}</span>
                    <span className="font-semibold text-slate-900">
                      {value !== undefined ? `${value}"` : "—"}
                    </span>
                  </div>
                ))}
              </div>

              {(printingCustomer.measurements?.notes || printingCustomer.notes) && (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs text-slate-700">
                  <span className="font-semibold">{bn ? "নির্দেশনা: " : "Notes: "}</span>
                  {printingCustomer.measurements?.notes || printingCustomer.notes}
                </div>
              )}

              <div className="no-print pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPrintingCustomer(null)}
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
                  {bn ? "প্রিন্ট করুন" : "Print Card"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
