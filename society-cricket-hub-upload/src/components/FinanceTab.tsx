"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useApp } from "./AppProvider";
import { exportToExcel, exportToPdf } from "@/lib/exportUtils";
import { Download, FileSpreadsheet, IndianRupee, Plus, Trash2, Wallet } from "lucide-react";

interface Transaction {
  id: string;
  type: string;
  category: string;
  title: string;
  amount: number;
  mode: string;
  reference: string;
  relatedMemberTag: string;
  notes: string;
  recordedByTag: string;
  createdAt: string;
}

interface FinanceSummary {
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
  onlineBalance: number;
  cashBalance: number;
  cashHeldByCollectors: number;
  cashWithTreasurer: number;
}

export function FinanceTab() {
  const { config, activeMember, lastEvent } = useApp();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [filterType, setFilterType] = useState("ALL");

  const [form, setForm] = useState({
    type: "EXPENSE",
    category: "GROUND_RENT",
    title: "",
    amount: "",
    mode: "ONLINE",
    reference: "",
    notes: "",
  });

  const loadData = useCallback(async () => {
    const res = await fetch("/api/finance", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setTransactions(data.transactions ?? []);
    setSummary(data.summary ?? null);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (lastEvent && ["finance", "collection"].includes(lastEvent.topic)) {
      loadData();
    }
  }, [lastEvent, loadData]);

  const handleAddTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.amount) return;
    const res = await fetch("/api/finance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, amount: Number(form.amount) }),
    });
    if (res.ok) {
      setForm((f) => ({ ...f, title: "", amount: "", reference: "", notes: "" }));
      loadData();
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this financial transaction?")) return;
    await fetch(`/api/finance?id=${id}`, { method: "DELETE" });
    loadData();
  };

  const filtered = transactions.filter((t) => filterType === "ALL" || t.type === filterType);

  const handleExportPdf = () => {
    exportToPdf(
      {
        societyName: config?.societyName,
        tournamentName: config?.tournamentName,
        title: "Tournament Financial Ledger & Online/Cash Balance",
        subtitle: `Income: ₹${summary?.totalIncome ?? 0} | Expense: ₹${summary?.totalExpense ?? 0} | Net Balance: ₹${summary?.netBalance ?? 0}`,
        generatedByTag: activeMember ? `${activeMember.tagCode} (${activeMember.name})` : "Public Viewer",
        filename: "tournament-financial-ledger",
      },
      [
        {
          headers: ["Date", "Type", "Category", "Title", "Mode", "Amount (₹)", "Ref", "Recorded By"],
          rows: filtered.map((t) => [
            new Date(t.createdAt).toLocaleDateString(),
            t.type,
            t.category,
            t.title,
            t.mode,
            t.amount,
            t.reference,
            t.recordedByTag,
          ]),
        },
      ],
      true
    );
  };

  const handleExportExcel = () => {
    exportToExcel(
      {
        societyName: config?.societyName,
        tournamentName: config?.tournamentName,
        title: "Tournament Financial Ledger",
        generatedByTag: activeMember ? `${activeMember.tagCode} (${activeMember.name})` : "Public Viewer",
        filename: "tournament-financial-ledger",
      },
      [
        {
          sheetName: "Financial Ledger",
          headers: ["Date", "Type", "Category", "Title", "Mode", "Amount (₹)", "Reference", "Notes", "Recorded By"],
          rows: filtered.map((t) => [
            new Date(t.createdAt).toLocaleString(),
            t.type,
            t.category,
            t.title,
            t.mode,
            t.amount,
            t.reference,
            t.notes,
            t.recordedByTag,
          ]),
        },
      ]
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Financial & Settlement Hub</h2>
          <p className="text-xs text-slate-500">
            Unified Income (Entry Fees, Sponsors, Team Fees), Tournament Expenses & Online/Cash Balances.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-rose-600" /> PDF
          </button>
          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Excel
          </button>
        </div>
      </div>

      {/* Balance Cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
          <div className="text-xs font-medium text-emerald-800">Total Income</div>
          <div className="mt-1 text-xl font-bold text-emerald-900">₹{summary?.totalIncome ?? 0}</div>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4">
          <div className="text-xs font-medium text-rose-800">Total Expenses</div>
          <div className="mt-1 text-xl font-bold text-rose-900">₹{summary?.totalExpense ?? 0}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Net Balance</div>
          <div className="mt-1 text-xl font-bold text-slate-900">₹{summary?.netBalance ?? 0}</div>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
          <div className="text-xs font-medium text-blue-800">Online / Bank</div>
          <div className="mt-1 text-xl font-bold text-blue-900">₹{summary?.onlineBalance ?? 0}</div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
          <div className="text-xs font-medium text-amber-800">Cash w/ Treasurer</div>
          <div className="mt-1 text-xl font-bold text-amber-900">₹{summary?.cashWithTreasurer ?? 0}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Cash w/ Collectors</div>
          <div className="mt-1 text-xl font-bold text-rose-700">₹{summary?.cashHeldByCollectors ?? 0}</div>
        </div>
      </div>

      {/* Add Transaction Form */}
      <form onSubmit={handleAddTx} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Wallet className="h-4 w-4 text-emerald-600" />
          Record Income / Tournament Expense
        </h3>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-6">
          <select
            value={form.type}
            onChange={(e) => setForm({ ...form, type: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="EXPENSE">Expense (-)</option>
            <option value="INCOME">Income (+)</option>
          </select>
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="GROUND_RENT">Ground / Turf Rent</option>
            <option value="JERSEY_KIT">Jerseys & Kit</option>
            <option value="TROPHY">Trophies & Medals</option>
            <option value="REFRESHMENTS">Water & Refreshments</option>
            <option value="UMPIRE_EQUIPMENT">Balls / Stumps / Umpire</option>
            <option value="SPONSORSHIP">Sponsorship / Donation</option>
            <option value="TEAM_FEE">Team Franchise Fee</option>
            <option value="OTHER">Other</option>
          </select>
          <input
            required
            placeholder="Title / Description *"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="col-span-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            required
            type="number"
            min={1}
            placeholder="Amount (₹) *"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <select
            value={form.mode}
            onChange={(e) => setForm({ ...form, mode: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="ONLINE">Online / UPI</option>
            <option value="CASH">Cash</option>
          </select>
          <input
            placeholder="Reference / Bill No"
            value={form.reference}
            onChange={(e) => setForm({ ...form, reference: e.target.value })}
            className="col-span-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            placeholder="Notes"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            className="col-span-3 rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" /> Record
          </button>
        </div>
      </form>

      {/* Ledger Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <IndianRupee className="h-4 w-4 text-emerald-600" />
            Financial Ledger ({filtered.length})
          </div>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
          >
            <option value="ALL">All Transactions</option>
            <option value="INCOME">Income Only</option>
            <option value="EXPENSE">Expenses Only</option>
            <option value="SETTLEMENT">Cash Handovers</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Date</th>
                <th className="px-3 py-2.5 font-semibold">Type</th>
                <th className="px-3 py-2.5 font-semibold">Title & Category</th>
                <th className="px-3 py-2.5 font-semibold">Mode</th>
                <th className="px-3 py-2.5 font-semibold">Amount</th>
                <th className="px-3 py-2.5 font-semibold">Recorded By</th>
                <th className="px-3 py-2.5 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2.5 text-slate-500">
                    {new Date(t.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        t.type === "INCOME"
                          ? "bg-emerald-100 text-emerald-800"
                          : t.type === "EXPENSE"
                          ? "bg-rose-100 text-rose-800"
                          : "bg-blue-100 text-blue-800"
                      }`}
                    >
                      {t.type}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-slate-900">{t.title}</div>
                    <div className="text-[10px] text-slate-500">
                      {t.category} {t.reference ? `• Ref: ${t.reference}` : ""}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">{t.mode}</td>
                  <td
                    className={`px-3 py-2.5 font-bold ${
                      t.type === "EXPENSE" ? "text-rose-700" : "text-emerald-700"
                    }`}
                  >
                    {t.type === "EXPENSE" ? "-" : "+"}₹{t.amount}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {t.recordedByTag || "SYSTEM"}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {activeMember && (
                      <button
                        onClick={() => handleDelete(t.id)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No financial records yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
