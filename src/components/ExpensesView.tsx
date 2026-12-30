import React, { useMemo, useState } from "react";
import { ArrowUpRight, CalendarDays, Download, Pencil, Plus, Receipt, Search, Trash2, Wallet, X } from "lucide-react";
import { ExpenseCategory, ExpenseRecord, PaymentMethod } from "../types";
import { exportToCsv, formatCurrency } from "../utils/storage";
import { useI18n } from "../i18n/translations";

interface ExpensesViewProps {
  currency: string;
  expenses: ExpenseRecord[];
  onSaveExpense: (expense: ExpenseRecord, isNew: boolean) => void;
  onDeleteExpense: (id: string) => void;
}

const CATEGORIES: ExpenseCategory[] = [
  "Rent",
  "Utilities",
  "Supplier",
  "Packaging & Bags",
  "Transport",
  "Maintenance",
  "Tea & Refreshment",
  "Other",
];

const PAYMENT_METHODS: PaymentMethod[] = [
  "Cash",
  "bKash",
  "Nagad",
  "Rocket",
  "Bank Transfer",
  "Card",
  "Other",
];

export function ExpensesView({
  currency,
  expenses = [],
  onSaveExpense,
  onDeleteExpense,
}: ExpensesViewProps) {
  const { lang, t } = useI18n();
  const bn = lang === "bn";

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<ExpenseRecord | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ExpenseRecord | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [methodFilter, setMethodFilter] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");

  const [category, setCategory] = useState<ExpenseCategory>("Utilities");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [paidBy, setPaidBy] = useState("Store Manager");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Cash");
  const [notes, setNotes] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));

  const translateCat = (cat: ExpenseCategory): string => {
    if (!bn) return cat;
    const map: Record<ExpenseCategory, string> = {
      Rent: "দোকান ভাড়া",
      Utilities: "বিদ্যুৎ ও ইউটিলিটি",
      Supplier: "সাপ্লায়ার পেমেন্ট",
      "Tea & Refreshment": "চা ও আপ্যায়ন",
      "Packaging & Bags": "প্যাকেজিং ও ব্যাগ",
      Transport: "যাতায়াত ও পরিবহন",
      Maintenance: "মেরামত ও রক্ষণাবেক্ষণ",
      Other: "অন্যান্য",
    };
    return map[cat] || cat;
  };

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expenses
      .filter((e) => {
        if (categoryFilter !== "All" && e.category !== categoryFilter) return false;
        if (methodFilter !== "All" && e.paymentMethod !== methodFilter) return false;
        if (q) {
          const hay = `${e.description} ${e.paidBy} ${e.category} ${e.notes || ""} ${e.date}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [expenses, categoryFilter, methodFilter, searchQuery]);

  const totalAmount = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const currentMonth = new Date().toISOString().slice(0, 7);
  const monthlyTotal = expenses
    .filter((e) => e.date.startsWith(currentMonth))
    .reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const cashExpenses = expenses
    .filter((e) => e.paymentMethod === "Cash")
    .reduce((s, e) => s + (Number(e.amount) || 0), 0);

  const categoryTotals = useMemo(() => {
    const map = new Map<ExpenseCategory, number>();
    for (const e of expenses) {
      map.set(e.category, (map.get(e.category) || 0) + (Number(e.amount) || 0));
    }
    return [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
  }, [expenses]);

  const maxCatVal = Math.max(1, ...categoryTotals.map(([, v]) => v));

  const openAdd = () => {
    setEditing(null);
    setDate(new Date().toISOString().slice(0, 10));
    setCategory("Utilities");
    setDescription("");
    setAmount("");
    setPaidBy("Store Manager");
    setPaymentMethod("Cash");
    setNotes("");
    setShowModal(true);
  };

  const openEdit = (exp: ExpenseRecord) => {
    setEditing(exp);
    setDate(exp.date);
    setCategory(exp.category);
    setDescription(exp.description);
    setAmount(String(exp.amount));
    setPaidBy(exp.paidBy);
    setPaymentMethod(exp.paymentMethod);
    setNotes(exp.notes || "");
    setShowModal(true);
  };

  const handleSubmit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const numericAmount = Number(amount);
    if (!description.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) return;

    const record: ExpenseRecord = {
      id: editing ? editing.id : `exp-${Date.now()}`,
      date,
      category,
      description: description.trim(),
      amount: Number(numericAmount.toFixed(2)),
      paidBy: paidBy.trim() || "Staff",
      paymentMethod,
      notes: notes.trim() || undefined,
    };

    onSaveExpense(record, !editing);
    setShowModal(false);
  };

  const handleExport = () => {
    exportToCsv(
      `expenses-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Date", "Category", "Description", "Paid By", "Method", "Amount", "Notes"],
      filteredExpenses.map((e) => [
        e.date,
        e.category,
        e.description,
        e.paidBy,
        e.paymentMethod,
        e.amount,
        e.notes || "",
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Page KPI Dashboard */}
      {(() => {
        const monthlySharePct =
          totalAmount > 0 ? Math.min(100, Math.round((monthlyTotal / totalAmount) * 100)) : 0;
        const cashSharePct =
          totalAmount > 0 ? Math.min(100, Math.round((cashExpenses / totalAmount) * 100)) : 0;

        return (
          <div className="apple-surface rounded-2xl overflow-hidden grid grid-cols-1 sm:grid-cols-3 gap-px bg-slate-200/70">
            <button
              type="button"
              onClick={() => {
                setCategoryFilter("All");
                setMethodFilter("All");
                setSearchQuery("");
              }}
              className="group text-left bg-white p-5 hover:bg-slate-50/90 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">
                  {bn ? "মোট রেকর্ডকৃত খরচ" : "Total Recorded Expenses"}
                </span>
                <span className="p-1.5 rounded-lg bg-slate-100 text-[#1E3A5F]">
                  <Receipt className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <span className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                  {formatCurrency(totalAmount, currency)}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <div className="mt-2 text-xs text-slate-500 tabular-nums">
                {expenses.length} {bn ? "টি ভাউচার এন্ট্রি" : "voucher entries"}
                {(categoryFilter !== "All" || methodFilter !== "All" || searchQuery) &&
                  (bn ? " · ফিল্টার রিসেট করুন" : " · click to reset filters")}
              </div>
            </button>

            <div className="bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">
                  {bn ? "চলতি মাসের খরচ" : "This Month Outflow"}
                </span>
                <span className="p-1.5 rounded-lg bg-rose-50 text-rose-700">
                  <CalendarDays className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="mt-1.5 text-2xl font-semibold text-rose-700 font-mono tabular-nums">
                {formatCurrency(monthlyTotal, currency)}
              </div>
              <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-rose-500 rounded-full transition-all duration-300"
                  style={{ width: `${monthlySharePct}%` }}
                />
              </div>
              <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
                {monthlySharePct}% {bn ? "মোট ব্যয়ের অংশ" : "of recorded total"}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMethodFilter((curr) => (curr === "Cash" ? "All" : "Cash"))}
              className={`group text-left p-5 transition-colors cursor-pointer ${
                methodFilter === "Cash"
                  ? "bg-amber-50/55 ring-2 ring-inset ring-amber-400/60"
                  : "bg-white hover:bg-slate-50/90"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">
                  {bn ? "নগদ ক্যাশ খরচ" : "Petty Cash Outflow"}
                </span>
                <span className="p-1.5 rounded-lg bg-amber-50 text-amber-700">
                  <Wallet className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <span className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                  {formatCurrency(cashExpenses, currency)}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-500 rounded-full transition-all duration-300"
                  style={{ width: `${cashSharePct}%` }}
                />
              </div>
              <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
                {cashSharePct}% {bn ? "নগদ পেমেন্ট" : "cash share"}
                {methodFilter === "Cash" ? (bn ? " · ফিল্টার চালু" : " · filtered") : ""}
              </div>
            </button>
          </div>
        );
      })()}

      {/* Header + Top Categories Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 apple-surface rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                <Receipt className="w-5 h-5 text-[#1E3A5F]" />
                {bn ? "দৈনিক খরচ ও ক্যাশ খাতা" : "Shop Expenses & Petty Cash"}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {bn
                  ? "দোকান ভাড়া, বিদ্যুৎ বিল, প্যাকেজিং, পরিবহন ও নগদ খরচ সংরক্ষণ করুন।"
                  : "Track store rent, utility bills, packaging, transport, and daily cash drawer vouchers."}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 apple-press whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {t.payroll.csv}
              </button>
              <button
                type="button"
                onClick={openAdd}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] rounded-xl hover:bg-[#162C49] apple-press whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {bn ? "নতুন খরচ যোগ" : "Record Expense"}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={bn ? "বিবরণ বা কর্মী খুঁজুন..." : "Search description, staff..."}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50/70 focus:bg-white focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#1E3A5F]"
            >
              <option value="All">{bn ? "সকল ক্যাটাগরি" : "All Categories"}</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {translateCat(cat)}
                </option>
              ))}
            </select>
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#1E3A5F]"
            >
              <option value="All">{bn ? "সকল পেমেন্ট মাধ্যম" : "All Methods"}</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="lg:col-span-5 apple-surface rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              {bn ? "শীর্ষ খরচের খাত" : "Top Expense Categories"}
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {categoryTotals.length} {bn ? "খাত" : "active"}
            </span>
          </div>
          {categoryTotals.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">
              {bn ? "কোনো খরচের তথ্য নেই।" : "No expense breakdown recorded yet."}
            </p>
          ) : (
            <div className="space-y-2">
              {categoryTotals.map(([cat, val]) => {
                const pct = Math.round((val / maxCatVal) * 100);
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter((curr) => (curr === cat ? "All" : cat))}
                    className={`w-full text-left p-2 -mx-2 rounded-xl transition-colors cursor-pointer ${
                      active ? "bg-slate-100 ring-1 ring-[#1E3A5F]/25" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-baseline justify-between text-xs mb-1">
                      <span className="font-medium text-slate-800">{translateCat(cat)}</span>
                      <span className="font-mono tabular-nums text-slate-700">
                        {formatCurrency(val, currency)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#1E3A5F] rounded-full transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Expenses Ledger Table */}
      <div className="apple-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4">{bn ? "তারিখ" : "Date"}</th>
                <th className="py-3 px-4">{bn ? "ক্যাটাগরি" : "Category"}</th>
                <th className="py-3 px-4">{bn ? "বিবরণ" : "Description"}</th>
                <th className="py-3 px-4">{bn ? "প্রদানকারী" : "Paid By"}</th>
                <th className="py-3 px-4">{bn ? "মাধ্যম" : "Method"}</th>
                <th className="py-3 px-4 text-right">{bn ? "পরিমাণ" : "Amount"}</th>
                <th className="py-3 px-4 text-right">{bn ? "কার্যক্রম" : "Actions"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    {bn ? "কোনো খরচের রেকর্ড পাওয়া যায়নি।" : "No expense records match your filters."}
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-slate-50/75 transition-colors">
                    <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap tabular-nums">
                      {exp.date}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">
                      {translateCat(exp.category)}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">
                      {exp.description}
                      {exp.notes && (
                        <span className="block text-[11px] font-normal text-slate-400 truncate max-w-xs">
                          {exp.notes}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">{exp.paidBy}</td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-600">{exp.paymentMethod}</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-rose-700 tabular-nums whitespace-nowrap">
                      {formatCurrency(exp.amount, currency)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(exp)}
                          className="p-1.5 text-slate-400 hover:text-[#1E3A5F] hover:bg-slate-100 rounded-lg apple-press cursor-pointer"
                          aria-label="Edit expense"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(exp)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg apple-press cursor-pointer"
                          aria-label="Delete expense"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Expense Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl animate-modal-enter">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editing
                  ? bn
                    ? "খরচ সম্পাদনা করুন"
                    : "Edit Expense"
                  : bn
                  ? "নতুন খরচ যোগ করুন"
                  : "Record New Expense"}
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
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {bn ? "তারিখ *" : "Date *"}
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1E3A5F]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {bn ? "ক্যাটাগরি *" : "Category *"}
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#1E3A5F]"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {translateCat(cat)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {bn ? "পরিমাণ" : "Amount"} ({currency}) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    placeholder="0"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-xl focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {bn ? "বিবরণ *" : "Description *"}
                </label>
                <input
                  type="text"
                  required
                  placeholder={bn ? "যেমন: বিদ্যুৎ বিল ডিসেম্বর" : "e.g., Monthly electricity bill"}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1E3A5F]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {bn ? "প্রদানকারী" : "Paid By"}
                  </label>
                  <input
                    type="text"
                    value={paidBy}
                    onChange={(e) => setPaidBy(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {bn ? "পেমেন্ট মাধ্যম" : "Payment Method"}
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#1E3A5F]"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {bn ? "নোট (ঐচ্ছিক)" : "Notes (Optional)"}
                </label>
                <input
                  type="text"
                  placeholder={bn ? "ভাউচার বা রসিদ নম্বর" : "Voucher or receipt reference"}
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
                  {bn ? "সংরক্ষণ করুন" : "Save Expense"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-sm p-6 shadow-2xl space-y-4 animate-modal-enter">
            <h3 className="text-base font-semibold text-slate-900">
              {bn ? "খরচের রেকর্ড মুছবেন?" : "Delete Expense Record?"}
            </h3>
            <p className="text-xs text-slate-600">
              {confirmDelete.description} ({formatCurrency(confirmDelete.amount, currency)})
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
                  onDeleteExpense(confirmDelete.id);
                  setConfirmDelete(null);
                }}
                className="px-4 py-2 text-xs font-medium text-white bg-rose-700 rounded-xl hover:bg-rose-800 cursor-pointer"
              >
                {t.inventory.deleteBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
