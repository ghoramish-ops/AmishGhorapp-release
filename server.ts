import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

interface EmployeeSnapshot {
  id: string;
  name: string;
  role: string;
  department: string;
  payType: "monthly" | "hourly";
  baseRate: number;
  commissionRate: number;
  status: string;
  attendanceToday: string;
  daysWorkedMonth: number;
  hoursWorkedMonth: number;
  monthlySales: number;
}

interface GarmentSnapshot {
  id: string;
  sku: string;
  name: string;
  category: string;
  subType: string;
  fabric: string;
  color: string;
  season: string;
  supplierId: string;
  costPrice: number;
  retailPrice: number;
  reorderLevel: number;
  sizes: Record<string, number>;
}

interface PayrollSnapshot {
  id: string;
  employeeId: string;
  employeeName: string;
  period: string;
  basePay: number;
  overtimeHours: number;
  overtimePay: number;
  commission: number;
  bonus: number;
  deductions: number;
  netPay: number;
  status: string;
}

interface SupplierSnapshot {
  id: string;
  name: string;
  contact: string;
  leadTimeDays: number;
  categories: string[];
}

interface ShopSnapshot {
  shopName?: string;
  currency?: string;
  currentPeriod?: string;
  employees: EmployeeSnapshot[];
  inventory: GarmentSnapshot[];
  payroll: PayrollSnapshot[];
  suppliers: SupplierSnapshot[];
}

interface ProposedAction {
  id: string;
  type: "adjust_stock" | "create_purchase_order" | "apply_payroll_bonus";
  title: string;
  summary: string;
  payload: Record<string, unknown>;
}

function getTotalUnits(sizes: Record<string, number> | undefined): number {
  if (!sizes) return 0;
  return Object.values(sizes).reduce((sum, qty) => sum + (Number(qty) || 0), 0);
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

const agentTools = [
  {
    type: "function" as const,
    name: "get_inventory_summary",
    description:
      "Inspect garment shop inventory, total units, cost and retail valuation, low-stock items, out-of-stock sizes, and category breakdowns.",
    parameters: {
      type: "object",
      properties: {
        category: {
          type: "string",
          description:
            "Optional category filter such as Men's, Women's, Kids, Ethnic & Formal, Outerwear, or Accessories.",
        },
        lowStockOnly: {
          type: "boolean",
          description: "If true, return only garments at or below their reorder level or with zero-stock sizes.",
        },
        query: {
          type: "string",
          description: "Optional keyword to match SKU, garment name, fabric, color, or sub-type.",
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "get_employee_overview",
    description:
      "Inspect garment shop staff directory, departments, attendance today, hours worked, days worked, and sales contributions.",
    parameters: {
      type: "object",
      properties: {
        department: {
          type: "string",
          description:
            "Optional department filter: Sales Floor, Tailoring & Alterations, Warehouse & Stock, or Management.",
        },
        status: {
          type: "string",
          description: "Optional status filter: Active, On Leave, or Inactive.",
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "get_payroll_summary",
    description:
      "Calculate payroll totals and per-employee breakdowns including base pay, overtime, commission, bonuses, deductions, and payment status.",
    parameters: {
      type: "object",
      properties: {
        period: {
          type: "string",
          description: "Optional payroll period label, e.g., December 2026.",
        },
        status: {
          type: "string",
          description: "Optional status filter: Draft, Approved, or Paid.",
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "propose_stock_adjustment",
    description:
      "Propose a ready-to-apply stock adjustment (restock, sale, or damaged write-off) for a specific garment SKU and size. The user confirms before applying.",
    parameters: {
      type: "object",
      properties: {
        garmentId: { type: "string", description: "Exact garment ID from inventory." },
        sku: { type: "string", description: "Garment SKU." },
        garmentName: { type: "string", description: "Garment display name." },
        size: { type: "string", description: "Exact size key (e.g., S, M, L, XL, 32, Free)." },
        delta: {
          type: "number",
          description: "Positive integer to add stock, negative integer to deduct stock.",
        },
        reason: { type: "string", description: "Short reason such as Restock, Floor sale, or Damaged item." },
      },
      required: ["garmentId", "sku", "garmentName", "size", "delta", "reason"],
    },
  },
  {
    type: "function" as const,
    name: "propose_purchase_order",
    description:
      "Propose a supplier purchase order draft to replenish a low-stock garment. The user confirms before creating the PO.",
    parameters: {
      type: "object",
      properties: {
        supplierId: { type: "string", description: "Exact supplier ID." },
        supplierName: { type: "string", description: "Supplier name." },
        garmentId: { type: "string", description: "Exact garment ID." },
        garmentName: { type: "string", description: "Garment name." },
        sku: { type: "string", description: "Garment SKU." },
        size: { type: "string", description: "Target size to replenish." },
        quantity: { type: "number", description: "Number of units to order (positive integer)." },
        unitCost: { type: "number", description: "Unit cost price." },
        notes: { type: "string", description: "Brief justification or delivery note." },
      },
      required: ["supplierId", "supplierName", "garmentId", "garmentName", "sku", "size", "quantity", "unitCost"],
    },
  },
  {
    type: "function" as const,
    name: "propose_payroll_bonus",
    description:
      "Propose adding a bonus or adjusting deductions on an employee's payroll entry for the active period.",
    parameters: {
      type: "object",
      properties: {
        employeeId: { type: "string", description: "Exact employee ID." },
        employeeName: { type: "string", description: "Employee full name." },
        period: { type: "string", description: "Payroll period label." },
        bonusDelta: { type: "number", description: "Amount to add to bonus (use 0 if none)." },
        deductionDelta: { type: "number", description: "Amount to add to deductions (use 0 if none)." },
        reason: { type: "string", description: "Clear explanation for the payroll adjustment." },
      },
      required: ["employeeId", "employeeName", "period", "bonusDelta", "deductionDelta", "reason"],
    },
  },
];

function executeTool(
  name: string,
  args: Record<string, unknown>,
  snapshot: ShopSnapshot,
  proposedActions: ProposedAction[]
): Record<string, unknown> {
  if (name === "get_inventory_summary") {
    const category = typeof args.category === "string" ? args.category.toLowerCase() : "";
    const query = typeof args.query === "string" ? args.query.toLowerCase() : "";
    const lowStockOnly = Boolean(args.lowStockOnly);

    const items = (snapshot.inventory || []).map((g) => {
      const units = getTotalUnits(g.sizes);
      const zeroSizes = Object.entries(g.sizes || {})
        .filter(([, q]) => Number(q) <= 0)
        .map(([s]) => s);
      const lowSizes = Object.entries(g.sizes || {})
        .filter(([, q]) => Number(q) > 0 && Number(q) <= 2)
        .map(([s]) => s);
      return {
        ...g,
        totalUnits: units,
        costValue: Number((units * g.costPrice).toFixed(2)),
        retailValue: Number((units * g.retailPrice).toFixed(2)),
        marginPct: g.retailPrice > 0 ? Number((((g.retailPrice - g.costPrice) / g.retailPrice) * 100).toFixed(1)) : 0,
        isLowStock: units <= g.reorderLevel,
        zeroSizes,
        lowSizes,
      };
    });

    const filtered = items.filter((g) => {
      if (category && !g.category.toLowerCase().includes(category)) return false;
      if (lowStockOnly && !g.isLowStock && g.zeroSizes.length === 0) return false;
      if (query) {
        const hay = `${g.sku} ${g.name} ${g.subType} ${g.fabric} ${g.color} ${g.category}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    const totalUnits = filtered.reduce((s, g) => s + g.totalUnits, 0);
    const totalCostValue = Number(filtered.reduce((s, g) => s + g.costValue, 0).toFixed(2));
    const totalRetailValue = Number(filtered.reduce((s, g) => s + g.retailValue, 0).toFixed(2));
    const lowStockCount = filtered.filter((g) => g.isLowStock).length;

    const categoryTotals: Record<string, { skus: number; units: number; retailValue: number }> = {};
    for (const g of filtered) {
      if (!categoryTotals[g.category]) {
        categoryTotals[g.category] = { skus: 0, units: 0, retailValue: 0 };
      }
      categoryTotals[g.category].skus += 1;
      categoryTotals[g.category].units += g.totalUnits;
      categoryTotals[g.category].retailValue = Number(
        (categoryTotals[g.category].retailValue + g.retailValue).toFixed(2)
      );
    }

    return {
      currency: snapshot.currency || "USD",
      matchedSkus: filtered.length,
      totalUnits,
      totalCostValue,
      totalRetailValue,
      lowStockCount,
      categoryTotals,
      suppliers: snapshot.suppliers || [],
      items: filtered.slice(0, 40),
    };
  }

  if (name === "get_employee_overview") {
    const department = typeof args.department === "string" ? args.department.toLowerCase() : "";
    const status = typeof args.status === "string" ? args.status.toLowerCase() : "";
    const filtered = (snapshot.employees || []).filter((e) => {
      if (department && !e.department.toLowerCase().includes(department)) return false;
      if (status && e.status.toLowerCase() !== status) return false;
      return true;
    });

    const attendanceBreakdown: Record<string, number> = {};
    let totalSales = 0;
    for (const e of filtered) {
      attendanceBreakdown[e.attendanceToday] = (attendanceBreakdown[e.attendanceToday] || 0) + 1;
      totalSales += Number(e.monthlySales) || 0;
    }

    return {
      totalMatched: filtered.length,
      attendanceBreakdown,
      totalMonthlySales: Number(totalSales.toFixed(2)),
      employees: filtered,
    };
  }

  if (name === "get_payroll_summary") {
    const period = typeof args.period === "string" ? args.period : snapshot.currentPeriod || "";
    const statusFilter = typeof args.status === "string" ? args.status.toLowerCase() : "";
    const filtered = (snapshot.payroll || []).filter((p) => {
      if (period && p.period.toLowerCase() !== period.toLowerCase()) return false;
      if (statusFilter && p.status.toLowerCase() !== statusFilter) return false;
      return true;
    });

    const totals = filtered.reduce(
      (acc, p) => {
        acc.basePay += Number(p.basePay) || 0;
        acc.overtimePay += Number(p.overtimePay) || 0;
        acc.commission += Number(p.commission) || 0;
        acc.bonus += Number(p.bonus) || 0;
        acc.deductions += Number(p.deductions) || 0;
        acc.netPay += Number(p.netPay) || 0;
        return acc;
      },
      { basePay: 0, overtimePay: 0, commission: 0, bonus: 0, deductions: 0, netPay: 0 }
    );

    const statusCounts: Record<string, number> = {};
    for (const p of filtered) {
      statusCounts[p.status] = (statusCounts[p.status] || 0) + 1;
    }

    return {
      currency: snapshot.currency || "USD",
      period: period || "All periods",
      recordCount: filtered.length,
      statusCounts,
      totals: {
        basePay: Number(totals.basePay.toFixed(2)),
        overtimePay: Number(totals.overtimePay.toFixed(2)),
        commission: Number(totals.commission.toFixed(2)),
        bonus: Number(totals.bonus.toFixed(2)),
        deductions: Number(totals.deductions.toFixed(2)),
        netPay: Number(totals.netPay.toFixed(2)),
      },
      records: filtered,
    };
  }

  if (name === "propose_stock_adjustment") {
    const actionId = `act-${Date.now()}-${proposedActions.length + 1}`;
    const delta = Math.round(Number(args.delta) || 0);
    const sku = String(args.sku || "");
    const size = String(args.size || "");
    const garmentName = String(args.garmentName || "");
    const reason = String(args.reason || "AI adjustment");
    proposedActions.push({
      id: actionId,
      type: "adjust_stock",
      title: `${delta >= 0 ? "Restock" : "Deduct"} ${Math.abs(delta)} × ${sku} (${size})`,
      summary: `${garmentName} · ${delta >= 0 ? "+" : ""}${delta} units · ${reason}`,
      payload: {
        garmentId: String(args.garmentId || ""),
        sku,
        garmentName,
        size,
        delta,
        reason,
      },
    });
    return { status: "queued_for_confirmation", actionId, delta, sku, size };
  }

  if (name === "propose_purchase_order") {
    const actionId = `act-${Date.now()}-${proposedActions.length + 1}`;
    const quantity = Math.max(1, Math.round(Number(args.quantity) || 10));
    const unitCost = Math.max(0, Number(args.unitCost) || 0);
    const sku = String(args.sku || "");
    const size = String(args.size || "");
    const garmentName = String(args.garmentName || "");
    const supplierName = String(args.supplierName || "");
    proposedActions.push({
      id: actionId,
      type: "create_purchase_order",
      title: `Draft PO: ${quantity} × ${sku} (${size})`,
      summary: `${supplierName} · $${(quantity * unitCost).toFixed(2)} est. · ${garmentName}`,
      payload: {
        supplierId: String(args.supplierId || ""),
        supplierName,
        garmentId: String(args.garmentId || ""),
        garmentName,
        sku,
        size,
        quantity,
        unitCost,
        notes: String(args.notes || "Created from AI replenishment review"),
      },
    });
    return { status: "queued_for_confirmation", actionId, quantity, sku, size, totalCost: quantity * unitCost };
  }

  if (name === "propose_payroll_bonus") {
    const actionId = `act-${Date.now()}-${proposedActions.length + 1}`;
    const bonusDelta = Number(args.bonusDelta) || 0;
    const deductionDelta = Number(args.deductionDelta) || 0;
    const employeeName = String(args.employeeName || "");
    const period = String(args.period || snapshot.currentPeriod || "");
    const reason = String(args.reason || "Payroll adjustment");
    const parts: string[] = [];
    if (bonusDelta !== 0) parts.push(`${bonusDelta > 0 ? "+" : ""}$${bonusDelta.toFixed(2)} bonus`);
    if (deductionDelta !== 0) parts.push(`${deductionDelta > 0 ? "+" : ""}$${deductionDelta.toFixed(2)} deduction`);
    proposedActions.push({
      id: actionId,
      type: "apply_payroll_bonus",
      title: `Adjust payroll: ${employeeName}`,
      summary: `${period} · ${parts.join(", ") || "Adjustment"} · ${reason}`,
      payload: {
        employeeId: String(args.employeeId || ""),
        employeeName,
        period,
        bonusDelta,
        deductionDelta,
        reason,
      },
    });
    return { status: "queued_for_confirmation", actionId, employeeName, bonusDelta, deductionDelta };
  }

  return { error: `Unknown tool: ${name}` };
}

function formatErrorMessage(err: unknown): string {
  if (err && typeof err === "object" && "message" in err && typeof err.message === "string") {
    const msg = err.message;
    if (msg.includes("API_KEY_INVALID") || msg.includes("PERMISSION_DENIED") || msg.includes("403")) {
      return "Your Gemini API key appears invalid or lacks permission. Please verify it in Settings > Secrets.";
    }
    if (msg.includes("RESOURCE_EXHAUSTED") || msg.includes("429")) {
      return "Rate limit or quota reached on the Gemini API. Please wait a moment and try again.";
    }
    return msg;
  }
  return "An unexpected error occurred while contacting the AI agent.";
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: "4mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, aiConfigured: Boolean(getGeminiClient()) });
  });

  app.post("/api/agent", async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: "Gemini API key is not configured yet. Please set GEMINI_API_KEY in Settings > Secrets.",
      });
      return;
    }

    const { message, history, snapshot, language } = req.body as {
      message?: string;
      history?: Array<{ role: "user" | "assistant"; text: string }>;
      snapshot?: ShopSnapshot;
      language?: "en" | "bn";
    };

    if (!message || typeof message !== "string" || !message.trim()) {
      res.status(400).json({
        error:
          language === "bn"
            ? "অনুগ্রহ করে শপ এজেন্টের জন্য একটি প্রশ্ন লিখুন।"
            : "Please provide a message for the shop agent.",
      });
      return;
    }

    const safeSnapshot: ShopSnapshot = {
      shopName: snapshot?.shopName || "LoomLedger Garments",
      currency: snapshot?.currency || "USD",
      currentPeriod: snapshot?.currentPeriod || "December 2026",
      employees: Array.isArray(snapshot?.employees) ? snapshot.employees : [],
      inventory: Array.isArray(snapshot?.inventory) ? snapshot.inventory : [],
      payroll: Array.isArray(snapshot?.payroll) ? snapshot.payroll : [],
      suppliers: Array.isArray(snapshot?.suppliers) ? snapshot.suppliers : [],
    };

    const langRule =
      language === "bn"
        ? "Respond in clear, natural Bengali (বাংলা). Keep SKU codes (like MEN-SH-014) and numbers easy to read."
        : "Respond in clear, concise English.";

    const systemInstruction = [
      `You are the operations analyst and AI agent for ${safeSnapshot.shopName}, a retail garments shop.`,
      `The active payroll period is ${safeSnapshot.currentPeriod}. Currency is ${safeSnapshot.currency}.`,
      langRule,
      `Always use the provided tools to look up real employee, attendance, payroll, and garment inventory data before answering quantitative questions.`,
      `Be concise, structured, and accurate with numbers (use clean plain text or short Markdown bullet points/tables, no fluff).`,
      `When the user asks to restock, adjust stock, create a purchase order, or add a payroll bonus/deduction, first verify exact IDs/SKUs/suppliers using the read tools, then call the corresponding propose_* tool so the user gets a one-click confirmation button in the UI.`,
      `Never fabricate SKUs, employee names, or dollar amounts.`,
    ].join(" ");

    const transcriptParts: string[] = [];
    if (Array.isArray(history) && history.length > 0) {
      const recent = history.slice(-6);
      for (const h of recent) {
        if (h && typeof h.text === "string" && h.text.trim()) {
          transcriptParts.push(`${h.role === "user" ? "User" : "Agent"}: ${h.text.trim()}`);
        }
      }
    }

    const combinedPrompt =
      transcriptParts.length > 0
        ? `Previous conversation:\n${transcriptParts.join("\n")}\n\nLatest user request:\n${message.trim()}`
        : message.trim();

    const proposedActions: ProposedAction[] = [];
    const toolsUsed: string[] = [];

    try {
      let runningInput: unknown = [
        {
          type: "user_input",
          content: [{ type: "text", text: combinedPrompt }],
        },
      ];

      let finalText = "";

      for (let round = 0; round < 5; round++) {
        const interaction = await ai.interactions.create({
          model: "gemini-helium",
          input: runningInput as never,
          system_instruction: systemInstruction,
          tools: agentTools,
          store: false,
        });

        const steps = interaction.steps ?? [];
        const functionCalls = steps.filter(
          (step): step is Extract<typeof step, { type: "function_call" }> =>
            step.type === "function_call"
        );

        if (functionCalls.length === 0) {
          finalText = interaction.output_text?.trim() || "";
          break;
        }

        const resultSteps = functionCalls.map((call) => {
          toolsUsed.push(call.name);
          const argsObj =
            call.arguments && typeof call.arguments === "object"
              ? (call.arguments as Record<string, unknown>)
              : {};
          const output = executeTool(call.name, argsObj, safeSnapshot, proposedActions);
          return {
            type: "function_result" as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(output),
          };
        });

        const currentArray = Array.isArray(runningInput) ? runningInput : [];
        runningInput = [...currentArray, ...steps, ...resultSteps];
      }

      if (!finalText) {
        finalText =
          proposedActions.length > 0
            ? "I prepared the requested action below. Review the details and confirm to apply it."
            : "I reviewed your shop records but could not produce a summary. Try rephrasing your question.";
      }

      res.json({
        reply: finalText,
        toolsUsed: Array.from(new Set(toolsUsed)),
        proposedActions,
      });
    } catch (err) {
      console.error("Agent API error:", err);
      res.status(502).json({ error: formatErrorMessage(err) });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`LoomLedger server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
