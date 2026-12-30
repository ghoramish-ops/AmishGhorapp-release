import React, { useMemo, useState } from "react";
import { ArrowUpRight, Plus, ReceiptText, RotateCcw, ShoppingBag, ShoppingCart, Trash2, Users, X } from "lucide-react";
import { Customer, GarmentItem, OrderRecord, OrderStatus, PaymentMethod, SaleLine, SaleRecord, SaleStatus } from "../types";
import { exportToCsv, formatCurrency, formatDateTime, getGarmentTotalUnits } from "../utils/storage";
import { useI18n } from "../i18n/translations";

interface Props {
  currency: string;
  inventory: GarmentItem[];
  customers: Customer[];
  sales: SaleRecord[];
  orders: OrderRecord[];
  onRecordSale: (sale: Omit<SaleRecord, "id" | "invoiceNumber" | "createdAt" | "status"> & { status?: SaleStatus }) => boolean | void;
  onReturnSale: (saleId: string) => void;
  onSaveCustomer: (c: Omit<Customer, "id" | "createdAt"> & { id?: string }) => void;
  onSaveOrder: (o: Omit<OrderRecord, "id" | "orderNumber" | "createdAt">) => void;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => void;
}

export function SalesView({ currency, inventory, customers, sales, orders, onRecordSale, onReturnSale, onSaveCustomer, onSaveOrder, onUpdateOrderStatus }: Props) {
  const { lang } = useI18n();
  const bn = lang === "bn";
  const [tab, setTab] = useState<"pos" | "history" | "customers" | "orders">("pos");
  const [customerId, setCustomerId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Cash");
  const [discount, setDiscount] = useState("0");
  const [note, setNote] = useState("");
  const [cart, setCart] = useState<SaleLine[]>([]);
  const [pickId, setPickId] = useState(inventory[0]?.id || "");
  const pick = inventory.find(g => g.id === pickId) || inventory[0];
  const [pickSize, setPickSize] = useState(Object.keys(pick?.sizes || { Free: 0 })[0] || "Free");
  const [pickQty, setPickQty] = useState("1");
  const [custName, setCustName] = useState(""); const [custPhone, setCustPhone] = useState(""); const [custAddr, setCustAddr] = useState("");
  const [orderChannel, setOrderChannel] = useState<"In-Store"|"Online">("In-Store");
  const [selectedSale, setSelectedSale] = useState<SaleRecord | null>(null);
  const [cartError, setCartError] = useState<string | null>(null);

  const customer = customers.find(c => c.id === customerId);
  const subtotal = cart.reduce((s,l)=>s+l.lineTotal,0);
  const discountAmount = Math.max(0, Math.min(subtotal, Number(discount)||0));
  const total = Math.max(0, subtotal - discountAmount);
  const cartIssues = useMemo(() => cart.map((l) => {
    const g = inventory.find((x) => x.id === l.garmentId);
    const avail = g?.sizes[l.size] ?? 0;
    if (!g) return { line: l, avail: 0, reason: "missing" as const };
    if (l.quantity > avail) return { line: l, avail, reason: "insufficient" as const };
    return null;
  }).filter(Boolean) as Array<{ line: SaleLine; avail: number; reason: "missing" | "insufficient" }>, [cart, inventory]);

  const addLine = () => {
    if (!pick) return;
    const qty = Math.max(1, Math.round(Number(pickQty)||1));
    const avail = pick.sizes[pickSize] ?? 0;
    if (qty > avail) return;
    setCartError(null);
    setCart(prev => {
      const idx = prev.findIndex(l => l.garmentId===pick.id && l.size===pickSize);
      if (idx >= 0) {
        const next = [...prev]; const nqty = Math.min(avail, next[idx].quantity + qty);
        next[idx] = { ...next[idx], quantity:nqty, lineTotal: Number((nqty*next[idx].unitPrice).toFixed(2)) }; return next;
      }
      return [...prev, { garmentId: pick.id, sku: pick.sku, garmentName: pick.name, size: pickSize, quantity: qty, unitPrice: pick.retailPrice, lineTotal: Number((qty*pick.retailPrice).toFixed(2)) }];
    });
  };

  const submitSale = () => {
    if (cart.length === 0) return;
    if (cartIssues.length > 0) {
      const first = cartIssues[0];
      setCartError((bn ? "স্টক পর্যাপ্ত নয়: " : "Insufficient stock: ") + first.line.sku + " / " + first.line.size + (bn ? ` (উপলব্ধ ${first.avail}, কার্টে ${first.line.quantity})` : ` (available ${first.avail}, in cart ${first.line.quantity})`));
      return;
    }
    const ok = onRecordSale({ customerId: customerId || undefined, customerName: customer?.name || (bn?"হাঁটা ক্রেতা":"Walk-in customer"), paymentMethod, items: cart, subtotal, discountAmount, total, note: note.trim() || undefined });
    if (ok === false) {
      setCartError(bn ? "বিক্রি রেকর্ড করা যায়নি। স্টক/আইটেম পরীক্ষা করুন।" : "Sale could not be recorded. Check stock/items.");
      return;
    }
    setCartError(null);
    setCart([]); setDiscount("0"); setNote("");
  };

  const submitOrder = () => {
    if (cart.length === 0) return;
    if (cartIssues.length > 0) {
      const first = cartIssues[0];
      setCartError((bn ? "স্টক/আইটেম সমস্যা: " : "Stock/item issue: ") + first.line.sku + " / " + first.line.size + (bn ? ` (উপলব্ধ ${first.avail}, কার্টে ${first.line.quantity})` : ` (available ${first.avail}, in cart ${first.line.quantity})`));
      return;
    }
    onSaveOrder({ customerId: customerId || undefined, customerName: customer?.name || (bn?"হাঁটা ক্রেতা":"Walk-in customer"), channel: orderChannel, status: "Pending", items: cart, total, note: note.trim() || undefined });
    setCartError(null);
    setCart([]); setDiscount("0"); setNote(""); setTab("orders");
  };

  const salesTotal = sales.filter(s=>s.status==="Completed").reduce((s,r)=>s+r.total,0);
  const completedCount = sales.filter(s=>s.status==="Completed").length;
  const openOrdersCount = orders.filter(o=>o.status!=="Delivered"&&o.status!=="Cancelled").length;
  const completedShare = sales.length > 0 ? Math.round((completedCount / sales.length) * 100) : 100;
  const avgTicket = completedCount > 0 ? salesTotal / completedCount : 0;
  const exportSales = () => exportToCsv(`sales-${new Date().toISOString().slice(0,10)}.csv`,
    ["Invoice","Date","Customer","Payment","Status","Subtotal","Discount","Total","Items"],
    sales.map(s=>[s.invoiceNumber, s.createdAt, s.customerName, s.paymentMethod, s.status, s.subtotal, s.discountAmount, s.total, s.items.map(i=>`${i.sku}/${i.size}x${i.quantity}`).join(" | ")]));

  return <div className="space-y-5">
    <div className="apple-surface rounded-2xl overflow-hidden grid grid-cols-1 sm:grid-cols-3 gap-px bg-slate-200/70">
      <button type="button" onClick={()=>setTab("history")} className={`group text-left p-4 transition-colors cursor-pointer ${tab==="history"?"bg-emerald-50/45 ring-2 ring-inset ring-emerald-500/35":"bg-white hover:bg-slate-50/90"}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">{bn?"POS বিক্রয় আয়":"POS Revenue"}</span>
          <span className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700"><ReceiptText className="w-3.5 h-3.5"/></span>
        </div>
        <div className="mt-1.5 flex items-baseline justify-between gap-2">
          <span className="text-xl font-semibold text-slate-900 font-mono tabular-nums">{formatCurrency(salesTotal,currency)}</span>
          <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity"/>
        </div>
        <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
          <div className="h-full bg-emerald-500 rounded-full transition-all duration-300" style={{width:`${completedShare}%`}}/>
        </div>
        <div className="text-[11px] text-slate-500 mt-1 tabular-nums">{completedCount} {bn?"টি ইনভয়েস · গড়":"invoices · avg"} {formatCurrency(avgTicket,currency)}</div>
      </button>

      <button type="button" onClick={()=>setTab("orders")} className={`group text-left p-4 transition-colors cursor-pointer ${tab==="orders"?"bg-amber-50/45 ring-2 ring-inset ring-amber-400/45":"bg-white hover:bg-slate-50/90"}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">{bn?"সক্রিয় / চলমান অর্ডার":"Active Orders"}</span>
          <span className="p-1.5 rounded-lg bg-amber-50 text-amber-700"><ShoppingBag className="w-3.5 h-3.5"/></span>
        </div>
        <div className="mt-1.5 flex items-baseline justify-between gap-2">
          <span className="text-xl font-semibold text-slate-900 font-mono tabular-nums">{openOrdersCount}</span>
          <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity"/>
        </div>
        <div className="text-[11px] text-slate-500 mt-1 tabular-nums">{orders.length} {bn?"টি মোট অর্ডার রেকর্ড":"total recorded orders"}</div>
      </button>

      <button type="button" onClick={()=>setTab("customers")} className={`group text-left p-4 transition-colors cursor-pointer ${tab==="customers"?"bg-slate-50 ring-2 ring-inset ring-[#1E3A5F]/35":"bg-white hover:bg-slate-50/90"}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">{bn?"নিবন্ধিত গ্রাহক":"Customer Directory"}</span>
          <span className="p-1.5 rounded-lg bg-slate-100 text-[#1E3A5F]"><Users className="w-3.5 h-3.5"/></span>
        </div>
        <div className="mt-1.5 flex items-baseline justify-between gap-2">
          <span className="text-xl font-semibold text-[#1E3A5F] font-mono tabular-nums">{customers.length}</span>
          <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity"/>
        </div>
        <div className="text-[11px] text-slate-500 mt-1">{bn?"POS ও অর্ডারে সংযুক্ত":"Linked to POS & orders"}</div>
      </button>
    </div>

    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
        {(["pos","history","customers","orders"] as const).map(k => (
          <button key={k} type="button" onClick={()=>setTab(k)} className={`px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${tab===k?"bg-white text-slate-900 shadow-sm":"text-slate-600"}`}>
            {k==="pos" ? (bn?"বিক্রয়/POS":"Sales / POS") : k==="history" ? (bn?`বিক্রয় ইতিহাস (${sales.length})`:`Sales History (${sales.length})`) : k==="customers" ? (bn?`গ্রাহক (${customers.length})`:`Customers (${customers.length})`) : (bn?`অর্ডার (${orders.length})`:`Orders (${orders.length})`)}
          </button>
        ))}
      </div>
      <div className="text-xs text-slate-600 font-mono">{bn?"সম্পন্ন বিক্রয় মোট":"Completed sales total"}: <span className="font-semibold text-slate-900">{formatCurrency(salesTotal,currency)}</span></div>
    </div>

    {tab==="pos" && <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <section className="lg:col-span-7 apple-surface rounded-2xl p-5 space-y-4">
        <h3 className="text-base font-semibold text-slate-900">{bn?"মাল্টি-আইটেম কার্ট (বাস্তব স্টক)":"Multi-item cart (real stock)"}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">{bn?"পণ্য/ভ্যারিয়েন্ট":"Product / variant"}</label>
            <select value={pickId} onChange={e=>{setPickId(e.target.value); const n=inventory.find(g=>g.id===e.target.value); if(n) setPickSize(Object.keys(n.sizes)[0]||"Free");}} className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg">
              {inventory.map(g=><option key={g.id} value={g.id}>{g.sku} — {g.name} ({getGarmentTotalUnits(g)} {bn?"পিস":"units"})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">{bn?"সাইজ":"Size"}</label>
            <select value={pickSize} onChange={e=>setPickSize(e.target.value)} className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg">
              {Object.keys(pick?.sizes||{Free:0}).map(s=><option key={s} value={s}>{s} ({pick?.sizes[s]??0})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">{bn?"পরিমাণ":"Qty"}</label>
            <input type="number" min={1} value={pickQty} onChange={e=>setPickQty(e.target.value)} className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg" />
          </div>
          <div className="flex items-end">
            <button type="button" onClick={addLine} className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-white bg-[#1E3A5F] rounded-lg cursor-pointer"><Plus className="w-4 h-4"/>{bn?"কার্টে যোগ":"Add to cart"}</button>
          </div>
        </div>

        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-sm"><thead><tr className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200"><th className="text-left px-3 py-2">{bn?"আইটেম":"Item"}</th><th className="text-right px-3 py-2">{bn?"দর":"Price"}</th><th className="text-right px-3 py-2">{bn?"পরিমাণ":"Qty"}</th><th className="text-right px-3 py-2">{bn?"মোট":"Line"}</th><th className="px-2 py-2"></th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {cart.length===0 ? <tr><td colSpan={5} className="px-3 py-6 text-center text-xs text-slate-500">{bn?"কার্ট খালি।":"Cart is empty."}</td></tr> : cart.map((l,i)=>(
              <tr key={`${l.garmentId}-${l.size}`}><td className="px-3 py-2"><div className="font-medium text-slate-900">{l.garmentName}</div><div className="text-xs text-slate-500 font-mono">{l.sku} · {l.size}</div></td><td className="px-3 py-2 text-right font-mono">{formatCurrency(l.unitPrice,currency)}</td><td className="px-3 py-2 text-right font-mono">{l.quantity}</td><td className="px-3 py-2 text-right font-mono font-medium">{formatCurrency(l.lineTotal,currency)}</td><td className="px-2 py-2 text-right"><button type="button" onClick={()=>setCart(p=>p.filter((_,x)=>x!==i))} className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"><Trash2 className="w-4 h-4"/></button></td></tr>
            ))}
          </tbody></table>
        </div>
      </section>

      <section className="lg:col-span-5 apple-surface rounded-2xl p-5 space-y-4">
        <h3 className="text-base font-semibold text-slate-900">{bn?"চেকআউট / ইনভয়েস":"Checkout / Invoice"}</h3>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">{bn?"গ্রাহক (ঐচ্ছিক)":"Customer (optional)"}</label>
          <select value={customerId} onChange={e=>setCustomerId(e.target.value)} className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"><option value="">{bn?"হাঁটা ক্রেতা":"Walk-in customer"}</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name} — {c.phone}</option>)}</select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="block text-xs font-medium text-slate-600 mb-1">{bn?"পেমেন্ট":"Payment"}</label><select value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value as PaymentMethod)} className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg">{["Cash","bKash","Nagad","Rocket","Bank Transfer","Card","Other"].map(m=><option key={m} value={m}>{m}</option>)}</select></div>
          <div><label className="block text-xs font-medium text-slate-600 mb-1">{bn?"ডিসকাউন্ট":"Discount"}</label><input type="number" min={0} value={discount} onChange={e=>setDiscount(e.target.value)} className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"/></div>
        </div>
        <div><label className="block text-xs font-medium text-slate-600 mb-1">{bn?"নোট":"Note"}</label><input value={note} onChange={e=>setNote(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"/></div>
        <div className="border-t border-slate-200 pt-3 space-y-1 text-sm font-mono"><div className="flex justify-between"><span className="text-slate-600">{bn?"সাবটোটাল":"Subtotal"}</span><span>{formatCurrency(subtotal,currency)}</span></div><div className="flex justify-between"><span className="text-slate-600">{bn?"ডিসকাউন্ট":"Discount"}</span><span>-{formatCurrency(discountAmount,currency)}</span></div><div className="flex justify-between text-base font-semibold text-slate-900"><span>{bn?"মোট":"Total"}</span><span>{formatCurrency(total,currency)}</span></div></div>
        {cartError && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">{cartError}</p>}
        {cartIssues.length > 0 && !cartError && <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">{bn ? "কার্টের কিছু আইটেম বর্তমান স্টকের সাথে মেলে না। বিক্রি করার আগে পরিমাণ ঠিক করুন।" : "Some cart items no longer match current stock. Adjust quantities before completing."}</p>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={cart.length===0 || cartIssues.length>0} onClick={submitSale} className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1E3A5F] rounded-lg disabled:opacity-50 cursor-pointer"><ReceiptText className="w-4 h-4"/>{bn?"বিক্রয় সম্পন্ন":"Complete sale"}</button>
          <button type="button" disabled={cart.length===0 || cartIssues.length>0} onClick={submitOrder} className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-lg disabled:opacity-50 cursor-pointer"><ShoppingCart className="w-4 h-4"/>{bn?"অর্ডার সংরক্ষণ":"Save as order"}</button>
        </div>
        <p className="text-[11px] text-slate-500">{bn?"বিক্রয় সম্পন্ন হলে বাস্তব স্টক ও মুভমেন্ট আপডেট হবে। পেমেন্ট গেটওয়ে/অনলাইন সিঙ্ক নেই।":"Completing a sale deducts real stock and logs movements. No payment gateway/online sync."}</p>
      </section>
    </div>}

    {tab==="history" && <section className="apple-surface rounded-2xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3"><div><h3 className="text-base font-semibold text-slate-900">{bn?"বিক্রয় ইতিহাস / ইনভয়েস":"Sales history / invoices"}</h3><p className="text-xs text-slate-500">{bn?"রিটার্ন/বাতিল করলে স্টক ফেরত যাবে।":"Return/cancel restores stock."}</p></div><button type="button" onClick={exportSales} className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg cursor-pointer">CSV</button></div>
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200"><th className="text-left px-4 py-3">Invoice</th><th className="text-left px-3 py-3">{bn?"তারিখ":"Date"}</th><th className="text-left px-3 py-3">{bn?"গ্রাহক":"Customer"}</th><th className="text-left px-3 py-3">{bn?"পেমেন্ট":"Payment"}</th><th className="text-right px-3 py-3">{bn?"মোট":"Total"}</th><th className="text-left px-3 py-3">Status</th><th className="text-right px-4 py-3">Action</th></tr></thead>
      <tbody className="divide-y divide-slate-100">{sales.length===0 ? <tr><td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-500">{bn?"এখনও কোনো বিক্রয় নেই।":"No sales recorded yet."}</td></tr> : sales.map(s=>(
        <tr key={s.id} className="hover:bg-slate-50/70"><td className="px-4 py-3 font-mono text-xs font-medium">{s.invoiceNumber}</td><td className="px-3 py-3 text-xs text-slate-600">{formatDateTime(s.createdAt,"en-GB",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"})}</td><td className="px-3 py-3">{s.customerName}</td><td className="px-3 py-3 text-xs">{s.paymentMethod}</td><td className="px-3 py-3 text-right font-mono font-medium">{formatCurrency(s.total,currency)}</td><td className={`px-3 py-3 text-xs font-semibold ${s.status==="Completed"?"text-emerald-700":s.status==="Returned"?"text-amber-700":"text-slate-500"}`}>{s.status}</td><td className="px-4 py-3 text-right"><div className="inline-flex gap-2"><button type="button" onClick={()=>setSelectedSale(s)} className="px-2.5 py-1.5 text-xs bg-slate-100 rounded-md cursor-pointer">{bn?"দেখুন":"View"}</button>{s.status==="Completed" && <button type="button" onClick={()=>onReturnSale(s.id)} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs bg-amber-50 text-amber-800 border border-amber-200 rounded-md cursor-pointer"><RotateCcw className="w-3.5 h-3.5"/>{bn?"রিটার্ন":"Return"}</button>}</div></td></tr>
      ))}</tbody></table></div>
    </section>}

    {tab==="customers" && <section className="apple-surface rounded-2xl p-5 space-y-4">
      <h3 className="text-base font-semibold text-slate-900">{bn?"গ্রাহক তালিকা (লোকাল)":"Customer records (local)"}</h3>
      <form className="grid grid-cols-1 sm:grid-cols-4 gap-3" onSubmit={e=>{e.preventDefault(); if(!custName.trim()||!custPhone.trim()) return; onSaveCustomer({name:custName.trim(), phone:custPhone.trim(), address:custAddr.trim()||undefined}); setCustName(""); setCustPhone(""); setCustAddr("");}}>
        <input value={custName} onChange={e=>setCustName(e.target.value)} placeholder={bn?"নাম *":"Name *"} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" />
        <input value={custPhone} onChange={e=>setCustPhone(e.target.value)} placeholder={bn?"ফোন *":"Phone *"} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" />
        <input value={custAddr} onChange={e=>setCustAddr(e.target.value)} placeholder={bn?"ঠিকানা":"Address"} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" />
        <button type="submit" className="px-3 py-2 text-sm font-medium text-white bg-[#1E3A5F] rounded-lg cursor-pointer">{bn?"গ্রাহক যোগ":"Add customer"}</button>
      </form>
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200"><th className="text-left px-3 py-2">{bn?"নাম":"Name"}</th><th className="text-left px-3 py-2">{bn?"ফোন":"Phone"}</th><th className="text-left px-3 py-2">{bn?"ঠিকানা":"Address"}</th><th className="text-left px-3 py-2">{bn?"তৈরি":"Created"}</th></tr></thead>
      <tbody className="divide-y divide-slate-100">{customers.length===0 ? <tr><td colSpan={4} className="px-3 py-6 text-center text-xs text-slate-500">{bn?"কোনো গ্রাহক নেই।":"No customers yet."}</td></tr> : customers.map(c=><tr key={c.id}><td className="px-3 py-2 font-medium">{c.name}</td><td className="px-3 py-2 font-mono text-xs">{c.phone}</td><td className="px-3 py-2 text-slate-600">{c.address||"—"}</td><td className="px-3 py-2 text-xs text-slate-500">{formatDateTime(c.createdAt,"en-GB",{day:"2-digit",month:"short",year:"numeric"})}</td></tr>)}</tbody></table></div>
      <p className="text-[11px] text-slate-500">{bn?"নোট: অনলাইন কাস্টমার অ্যাকাউন্ট/পেমেন্ট গেটওয়ে/বাহ্যিক সিঙ্ক এই লোকাল আর্কিটেকচারে নেই।":"Note: no online customer accounts, payment gateway, or external sync in this local architecture."}</p>
    </section>}

    {tab==="orders" && <section className="apple-surface rounded-2xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3"><div><h3 className="text-base font-semibold text-slate-900">{bn?"অর্ডার (লোকাল)":"Orders (local)"}</h3><p className="text-xs text-slate-500">{bn?"POS কার্ট থেকে অর্ডার সংরক্ষণ করুন; স্ট্যাটাস ট্র্যাক করুন।":"Save orders from POS cart; track status."}</p></div>
        <select value={orderChannel} onChange={e=>setOrderChannel(e.target.value as "In-Store"|"Online")} className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"><option value="In-Store">In-Store</option><option value="Online">Online</option></select>
      </div>
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200"><th className="text-left px-4 py-3">Order</th><th className="text-left px-3 py-3">{bn?"তারিখ":"Date"}</th><th className="text-left px-3 py-3">{bn?"গ্রাহক":"Customer"}</th><th className="text-left px-3 py-3">Channel</th><th className="text-right px-3 py-3">{bn?"মোট":"Total"}</th><th className="text-left px-4 py-3">Status</th></tr></thead>
      <tbody className="divide-y divide-slate-100">{orders.length===0 ? <tr><td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">{bn?"কোনো অর্ডার নেই।":"No orders yet."}</td></tr> : orders.map(o=>(
        <tr key={o.id}><td className="px-4 py-3 font-mono text-xs font-medium">{o.orderNumber}</td><td className="px-3 py-3 text-xs text-slate-600">{formatDateTime(o.createdAt,"en-GB",{day:"2-digit",month:"short",year:"numeric"})}</td><td className="px-3 py-3">{o.customerName}</td><td className="px-3 py-3 text-xs">{o.channel}</td><td className="px-3 py-3 text-right font-mono">{formatCurrency(o.total,currency)}</td><td className="px-4 py-3"><select value={o.status} onChange={e=>onUpdateOrderStatus(o.id, e.target.value as OrderStatus)} className="text-xs border border-slate-200 rounded-md px-2 py-1.5 bg-white">{["Pending","Processing","Ready","Delivered","Cancelled"].map(s=><option key={s} value={s}>{s}</option>)}</select></td></tr>
      ))}</tbody></table></div>
    </section>}

    {selectedSale && <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade"><div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg shadow-2xl animate-modal-enter"><div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between"><div><h3 className="font-semibold text-slate-900">{selectedSale.invoiceNumber}</h3><p className="text-xs text-slate-500">{formatDateTime(selectedSale.createdAt,"en-GB",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"})}</p></div><button type="button" onClick={()=>setSelectedSale(null)} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-4 h-4"/></button></div>
      <div className="p-5 space-y-3 text-sm"><div className="flex justify-between"><span className="text-slate-500">{bn?"গ্রাহক":"Customer"}</span><span className="font-medium">{selectedSale.customerName}</span></div><div className="flex justify-between"><span className="text-slate-500">{bn?"পেমেন্ট":"Payment"}</span><span>{selectedSale.paymentMethod} ({selectedSale.status})</span></div>
      <div className="border border-slate-200 rounded-lg overflow-hidden"><table className="w-full text-xs"><tbody className="divide-y divide-slate-100">{selectedSale.items.map((l,i)=><tr key={i}><td className="px-3 py-2">{l.sku} {l.garmentName} ({l.size}) x{l.quantity}</td><td className="px-3 py-2 text-right font-mono">{formatCurrency(l.lineTotal,currency)}</td></tr>)}</tbody></table></div>
      <div className="font-mono space-y-1"><div className="flex justify-between"><span>Subtotal</span><span>{formatCurrency(selectedSale.subtotal,currency)}</span></div><div className="flex justify-between"><span>Discount</span><span>-{formatCurrency(selectedSale.discountAmount,currency)}</span></div><div className="flex justify-between font-semibold text-base"><span>Total</span><span>{formatCurrency(selectedSale.total,currency)}</span></div></div>
      </div></div></div>}
  </div>;
}
