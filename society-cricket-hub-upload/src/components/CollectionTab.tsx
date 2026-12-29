"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useApp } from "./AppProvider";
import { exportToExcel, exportToPdf } from "@/lib/exportUtils";
import {
  Building2,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  HandCoins,
  IndianRupee,
  Plus,
  Search,
  Trash2,
  UserPlus,
} from "lucide-react";

interface FlatUnit {
  id: string;
  wing: string;
  floor: number;
  flatNo: string;
  uniqueKey: string;
  visitStatus: string;
  notes: string;
  updatedByTag: string;
}

interface PlayerEntry {
  id: string;
  playerCode: string;
  name: string;
  phone: string;
  wing: string;
  flatNo: string;
  age?: number | null;
  role: string;
  jerseySize: string;
  availability: string;
  sectionId?: string | null;
  section?: { id: string; name: string } | null;
  feeAmount: number;
  paymentStatus: string;
  paymentMode: string;
  transactionRef: string;
  collectedByTag: string;
  cashHandedOver: boolean;
}

interface CollectorStat {
  tag: string;
  name: string;
  cashCollected: number;
  cashHandedOver: number;
  cashInHand: number;
  onlineCollected: number;
  entriesCount: number;
}

interface CollectionSummary {
  totalEntries: number;
  paidCount: number;
  pendingCount: number;
  totalExpected: number;
  onlineCollected: number;
  cashCollected: number;
  cashHandedOver: number;
  cashHeldByCollectors: number;
  pendingAmount: number;
  totalCollected: number;
  collectorBreakdown: CollectorStat[];
}

export function CollectionTab() {
  const { config, activeMember, members, lastEvent } = useApp();
  const [flats, setFlats] = useState<FlatUnit[]>([]);
  const [players, setPlayers] = useState<PlayerEntry[]>([]);
  const [sections, setSections] = useState<{ id: string; name: string; defaultBasePrice: number }[]>([]);
  const [summary, setSummary] = useState<CollectionSummary | null>(null);
  const [selectedWing, setSelectedWing] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("ALL");
  const [subView, setSubView] = useState<"entries" | "flats" | "collectors">("entries");

  // Quick Entry Form
  const [form, setForm] = useState({
    name: "",
    phone: "",
    wing: config?.wings?.[0] || "A",
    flatNo: "",
    age: "",
    role: "ALL_ROUNDER",
    jerseySize: "L",
    availability: "BOTH",
    sectionId: "",
    feeAmount: config?.defaultEntryFee ?? 500,
    paymentStatus: "PAID",
    paymentMode: "ONLINE",
    transactionRef: "",
    collectedByTag: "",
  });

  // Flat generator form
  const [genFloors, setGenFloors] = useState(4);
  const [genUnits, setGenUnits] = useState(2);
  const [msg, setMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/collection", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setFlats(data.flats ?? []);
    setPlayers(data.players ?? []);
    setSections(data.sections ?? []);
    setSummary(data.summary ?? null);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (lastEvent && ["collection", "pool", "finance"].includes(lastEvent.topic)) {
      loadData();
    }
  }, [lastEvent, loadData]);

  useEffect(() => {
    if (config?.defaultEntryFee) {
      setForm((f) => ({ ...f, feeAmount: config.defaultEntryFee }));
    }
  }, [config?.defaultEntryFee]);

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setMsg(null);
    const res = await fetch("/api/collection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        collectedByTag: form.collectedByTag || activeMember?.tagCode || "SELF",
      }),
    });
    if (res.ok) {
      setForm((f) => ({ ...f, name: "", phone: "", flatNo: "", age: "", transactionRef: "" }));
      setMsg("Entry recorded & tallied live!");
      loadData();
    } else {
      const err = await res.json();
      setMsg(err.error || "Failed to add entry");
    }
  };

  const handleCycleFlatStatus = async (flat: FlatUnit) => {
    const order = ["NOT_VISITED", "VISITED_INTERESTED", "NOT_INTERESTED", "REGISTERED"];
    const nextStatus = order[(order.indexOf(flat.visitStatus) + 1) % order.length];
    await fetch("/api/collection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_flat", flatId: flat.id, visitStatus: nextStatus }),
    });
    loadData();
  };

  const handleGenerateFlats = async () => {
    const wings = config?.wings ?? ["A", "B", "C", "D"];
    await fetch("/api/collection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "generate_flats", wings, floors: genFloors, unitsPerFloor: genUnits }),
    });
    setMsg(`Generated flat matrix for wings ${wings.join(", ")}`);
    loadData();
  };

  const handleMarkPaid = async (playerId: string, mode: "ONLINE" | "CASH") => {
    const ref = mode === "ONLINE" ? window.prompt("Optional UPI / Transaction Ref:") ?? "" : "";
    await fetch("/api/collection", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        playerId,
        paymentStatus: "PAID",
        paymentMode: mode,
        transactionRef: ref,
        collectedByTag: activeMember?.tagCode || "ADMIN",
      }),
    });
    loadData();
  };

  const handleHandoverCash = async (collectorTag: string) => {
    await fetch("/api/collection", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "handover_cash", collectorTag }),
    });
    loadData();
  };

  const handleDeletePlayer = async (playerId: string) => {
    if (!window.confirm("Remove this player entry?")) return;
    await fetch(`/api/collection?playerId=${playerId}`, { method: "DELETE" });
    loadData();
  };

  const filteredPlayers = players.filter((p) => {
    if (selectedWing !== "ALL" && p.wing !== selectedWing) return false;
    if (paymentFilter !== "ALL") {
      if (paymentFilter === "ONLINE" && !(p.paymentStatus === "PAID" && p.paymentMode === "ONLINE")) return false;
      if (paymentFilter === "CASH" && !(p.paymentStatus === "PAID" && p.paymentMode === "CASH")) return false;
      if (paymentFilter === "PENDING" && p.paymentStatus !== "PENDING") return false;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.playerCode.toLowerCase().includes(q) ||
        `${p.wing}-${p.flatNo}`.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const exportCollectionPdf = () => {
    exportToPdf(
      {
        societyName: config?.societyName,
        tournamentName: config?.tournamentName,
        title: "Stage 1: Flat Entries & Payment Tally (Online vs Cash)",
        subtitle: `Total: ${summary?.totalEntries ?? 0} | Online: ₹${summary?.onlineCollected ?? 0} | Cash: ₹${summary?.cashCollected ?? 0} | Pending: ₹${summary?.pendingAmount ?? 0}`,
        generatedByTag: activeMember ? `${activeMember.tagCode} (${activeMember.name})` : "Public Viewer",
        filename: "collection-and-payment-tally",
      },
      [
        {
          heading: "Player Registration & Payment List",
          headers: ["Code", "Name", "Flat", "Role", "Jersey", "Section", "Fee (₹)", "Status", "Mode", "Ref", "Collected By"],
          rows: filteredPlayers.map((p) => [
            p.playerCode,
            p.name,
            `${p.wing}-${p.flatNo}`,
            p.role,
            p.jerseySize,
            p.section?.name || "Pool",
            p.feeAmount,
            p.paymentStatus,
            p.paymentMode,
            p.transactionRef,
            p.collectedByTag,
          ]),
        },
        ...(summary?.collectorBreakdown?.length
          ? [
              {
                heading: "Collector Cash vs Online Tally",
                headers: ["Collector Tag", "Name", "Entries", "Online (₹)", "Cash Total (₹)", "Handed Over (₹)", "Cash in Hand (₹)"],
                rows: summary.collectorBreakdown.map((c) => [
                  c.tag,
                  c.name,
                  c.entriesCount,
                  c.onlineCollected,
                  c.cashCollected,
                  c.cashHandedOver,
                  c.cashInHand,
                ]),
              },
            ]
          : []),
      ],
      true
    );
  };

  const exportCollectionExcel = () => {
    exportToExcel(
      {
        societyName: config?.societyName,
        tournamentName: config?.tournamentName,
        title: "Flat Entries & Payment Tally",
        generatedByTag: activeMember ? `${activeMember.tagCode} (${activeMember.name})` : "Public Viewer",
        filename: "collection-and-payment-tally",
      },
      [
        {
          sheetName: "Entries & Payments",
          headers: ["Code", "Name", "Phone", "Wing", "Flat", "Role", "Jersey Size", "Section", "Fee", "Status", "Mode", "Ref", "Collector Tag", "Cash Handed Over"],
          rows: filteredPlayers.map((p) => [
            p.playerCode,
            p.name,
            p.phone,
            p.wing,
            p.flatNo,
            p.role,
            p.jerseySize,
            p.section?.name || "Pool",
            p.feeAmount,
            p.paymentStatus,
            p.paymentMode,
            p.transactionRef,
            p.collectedByTag,
            p.cashHandedOver ? "Yes" : "No",
          ]),
        },
        {
          sheetName: "Collector Tally",
          headers: ["Collector Tag", "Name", "Entries", "Online (₹)", "Cash Total (₹)", "Handed Over (₹)", "Cash In Hand (₹)"],
          rows: (summary?.collectorBreakdown ?? []).map((c) => [
            c.tag,
            c.name,
            c.entriesCount,
            c.onlineCollected,
            c.cashCollected,
            c.cashHandedOver,
            c.cashInHand,
          ]),
        },
      ]
    );
  };

  const wings = config?.wings ?? ["A", "B", "C", "D"];

  return (
    <div className="space-y-6">
      {/* Header & Exports */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Collection & Flat-by-Flat Entry Tally</h2>
          <p className="text-xs text-slate-500">
            Replaces door-to-door Google Form + manual Online vs Cash sheet matching.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={exportCollectionPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-rose-600" /> Download PDF
          </button>
          <button
            onClick={exportCollectionExcel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Download Excel
          </button>
        </div>
      </div>

      {/* Live Reconciliation Cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="text-[11px] font-medium text-slate-500">Total Entries</div>
          <div className="mt-1 text-xl font-bold text-slate-900">{summary?.totalEntries ?? 0}</div>
          <div className="text-[11px] text-slate-500">{summary?.paidCount ?? 0} Paid / {summary?.pendingCount ?? 0} Due</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="text-[11px] font-medium text-slate-500">Total Collected</div>
          <div className="mt-1 text-xl font-bold text-emerald-700">₹{summary?.totalCollected ?? 0}</div>
          <div className="text-[11px] text-slate-500">of ₹{summary?.totalExpected ?? 0} expected</div>
        </div>
        <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-3.5 shadow-sm">
          <div className="text-[11px] font-medium text-blue-700">Online (UPI/Bank)</div>
          <div className="mt-1 text-xl font-bold text-blue-900">₹{summary?.onlineCollected ?? 0}</div>
          <div className="text-[11px] text-blue-600">Verified bank inflow</div>
        </div>
        <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-3.5 shadow-sm">
          <div className="text-[11px] font-medium text-amber-700">Cash Total</div>
          <div className="mt-1 text-xl font-bold text-amber-900">₹{summary?.cashCollected ?? 0}</div>
          <div className="text-[11px] text-amber-700">Handed: ₹{summary?.cashHandedOver ?? 0}</div>
        </div>
        <div className="rounded-xl border border-rose-100 bg-rose-50/50 p-3.5 shadow-sm">
          <div className="text-[11px] font-medium text-rose-700">Cash w/ Collectors</div>
          <div className="mt-1 text-xl font-bold text-rose-900">₹{summary?.cashHeldByCollectors ?? 0}</div>
          <div className="text-[11px] text-rose-600">Awaiting handover</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="text-[11px] font-medium text-slate-500">Pending Dues</div>
          <div className="mt-1 text-xl font-bold text-slate-700">₹{summary?.pendingAmount ?? 0}</div>
          <div className="text-[11px] text-slate-500">Unpaid entries</div>
        </div>
      </div>

      {/* Quick Door-to-Door / Self Registration Form */}
      <form onSubmit={handleAddEntry} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <UserPlus className="h-4 w-4 text-emerald-600" />
            Add Player Entry (Doorstep Quick Entry / Self-Registration)
          </h3>
          {activeMember && (
            <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
              Tagged to {activeMember.tagCode} • {activeMember.name}
            </span>
          )}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-6">
          <input
            required
            placeholder="Player Full Name *"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="col-span-2 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
          />
          <input
            placeholder="Mobile / WhatsApp"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
          />
          <select
            value={form.wing}
            onChange={(e) => setForm({ ...form, wing: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            {wings.map((w) => (
              <option key={w} value={w}>
                Wing {w}
              </option>
            ))}
          </select>
          <input
            placeholder="Flat No (e.g. 201)"
            value={form.flatNo}
            onChange={(e) => setForm({ ...form, flatNo: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
          />
          <select
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="ALL_ROUNDER">All-Rounder</option>
            <option value="BATSMAN">Batsman</option>
            <option value="BOWLER">Bowler</option>
            <option value="WICKETKEEPER">Wicketkeeper</option>
          </select>

          <select
            value={form.jerseySize}
            onChange={(e) => setForm({ ...form, jerseySize: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            {["XS", "S", "M", "L", "XL", "XXL"].map((s) => (
              <option key={s} value={s}>
                Jersey {s}
              </option>
            ))}
          </select>
          <select
            value={form.sectionId}
            onChange={(e) => setForm({ ...form, sectionId: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="">Section: Default Pool</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} (Base ₹{s.defaultBasePrice})
              </option>
            ))}
          </select>
          <input
            type="number"
            value={form.feeAmount}
            onChange={(e) => setForm({ ...form, feeAmount: Number(e.target.value) })}
            placeholder="Fee ₹"
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <select
            value={form.paymentStatus}
            onChange={(e) => setForm({ ...form, paymentStatus: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="PAID">Paid</option>
            <option value="PENDING">Pending</option>
            <option value="WAIVED">Waived</option>
          </select>
          {form.paymentStatus === "PAID" && (
            <>
              <select
                value={form.paymentMode}
                onChange={(e) => setForm({ ...form, paymentMode: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="ONLINE">Online (UPI/Bank)</option>
                <option value="CASH">Cash</option>
              </select>
              <input
                placeholder={form.paymentMode === "ONLINE" ? "UPI / UTR Ref" : "Receipt Note"}
                value={form.transactionRef}
                onChange={(e) => setForm({ ...form, transactionRef: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </>
          )}
          {form.paymentStatus === "PAID" && (
            <select
              value={form.collectedByTag}
              onChange={(e) => setForm({ ...form, collectedByTag: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">Collector: {activeMember ? activeMember.tagCode : "Auto"}</option>
              {members.map((m) => (
                <option key={m.id} value={m.tagCode}>
                  {m.tagCode} • {m.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" /> Save Entry
          </button>
        </div>
        {msg && <div className="mt-2 text-xs font-medium text-emerald-700">{msg}</div>}
      </form>

      {/* Sub-view Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          {[
            { id: "entries", label: `Entries & Payments (${players.length})` },
            { id: "flats", label: `Flat Matrix (${flats.length})` },
            { id: "collectors", label: "Collector Cash Reconciliation" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setSubView(t.id as typeof subView)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                subView === t.id ? "bg-emerald-600 text-white" : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              placeholder="Search name / flat..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs"
            />
          </div>
          <select
            value={selectedWing}
            onChange={(e) => setSelectedWing(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">All Wings</option>
            {wings.map((w) => (
              <option key={w} value={w}>
                Wing {w}
              </option>
            ))}
          </select>
          {subView === "entries" && (
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="ALL">All Payments</option>
              <option value="ONLINE">Online Only</option>
              <option value="CASH">Cash Only</option>
              <option value="PENDING">Pending Dues</option>
            </select>
          )}
        </div>
      </div>

      {/* Subview 1: Entries Table */}
      {subView === "entries" && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Player</th>
                <th className="px-3 py-2.5 font-semibold">Flat</th>
                <th className="px-3 py-2.5 font-semibold">Role / Jersey</th>
                <th className="px-3 py-2.5 font-semibold">Section</th>
                <th className="px-3 py-2.5 font-semibold">Fee & Payment</th>
                <th className="px-3 py-2.5 font-semibold">Collector Tag</th>
                <th className="px-3 py-2.5 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPlayers.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-slate-900">
                      {p.name} <span className="text-[10px] text-slate-400">({p.playerCode})</span>
                    </div>
                    {p.phone && <div className="text-[11px] text-slate-500">{p.phone}</div>}
                  </td>
                  <td className="px-3 py-2.5 font-medium text-slate-700">
                    {p.wing}-{p.flatNo || "—"}
                  </td>
                  <td className="px-3 py-2.5">
                    <div>{p.role}</div>
                    <div className="text-[10px] text-slate-500">Size: {p.jerseySize}</div>
                  </td>
                  <td className="px-3 py-2.5">{p.section?.name ?? "Unassigned Pool"}</td>
                  <td className="px-3 py-2.5">
                    <span className="font-semibold">₹{p.feeAmount}</span>{" "}
                    {p.paymentStatus === "PAID" ? (
                      <span
                        className={`ml-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          p.paymentMode === "ONLINE"
                            ? "bg-blue-100 text-blue-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {p.paymentMode}
                      </span>
                    ) : (
                      <span className="ml-1 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-800">
                        {p.paymentStatus}
                      </span>
                    )}
                    {p.transactionRef && <div className="text-[10px] text-slate-400">Ref: {p.transactionRef}</div>}
                  </td>
                  <td className="px-3 py-2.5">
                    {p.collectedByTag ? (
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {p.collectedByTag}
                      </span>
                    ) : (
                      "—"
                    )}
                    {p.paymentMode === "CASH" && p.paymentStatus === "PAID" && (
                      <div className="mt-0.5 text-[10px]">
                        {p.cashHandedOver ? (
                          <span className="text-emerald-700">Handed to Treasurer</span>
                        ) : (
                          <span className="text-rose-600">Cash in Collector Hand</span>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="flex justify-end gap-1">
                      {p.paymentStatus === "PENDING" && (
                        <>
                          <button
                            onClick={() => handleMarkPaid(p.id, "ONLINE")}
                            className="rounded bg-blue-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-blue-700"
                          >
                            +Online
                          </button>
                          <button
                            onClick={() => handleMarkPaid(p.id, "CASH")}
                            className="rounded bg-amber-500 px-2 py-1 text-[10px] font-semibold text-white hover:bg-amber-600"
                          >
                            +Cash
                          </button>
                        </>
                      )}
                      {activeMember && (
                        <button
                          onClick={() => handleDeletePlayer(p.id)}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete Entry"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredPlayers.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No entries match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Subview 2: Flat-by-Flat Door-to-Door Matrix */}
      {subView === "flats" && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Building2 className="h-4 w-4 text-emerald-600" />
                Door-to-Door Flat Visit Matrix (Click any flat to cycle status)
              </h3>
              <p className="text-xs text-slate-500">
                Gray = Not Visited • Amber = Visited/Interested • Slate = Not Interested • Green = Registered
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span>Floors:</span>
              <input
                type="number"
                min={1}
                max={30}
                value={genFloors}
                onChange={(e) => setGenFloors(Number(e.target.value))}
                className="w-14 rounded border border-slate-200 px-2 py-1"
              />
              <span>Flats/Floor:</span>
              <input
                type="number"
                min={1}
                max={20}
                value={genUnits}
                onChange={(e) => setGenUnits(Number(e.target.value))}
                className="w-14 rounded border border-slate-200 px-2 py-1"
              />
              <button
                onClick={handleGenerateFlats}
                className="rounded-lg bg-slate-800 px-3 py-1.5 font-semibold text-white hover:bg-slate-900"
              >
                Generate Matrix
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10">
            {flats
              .filter((f) => selectedWing === "ALL" || f.wing === selectedWing)
              .map((flat) => {
                const style =
                  flat.visitStatus === "REGISTERED"
                    ? "border-emerald-400 bg-emerald-50 text-emerald-900"
                    : flat.visitStatus === "VISITED_INTERESTED"
                    ? "border-amber-400 bg-amber-50 text-amber-900"
                    : flat.visitStatus === "NOT_INTERESTED"
                    ? "border-slate-300 bg-slate-200 text-slate-600"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-400";
                return (
                  <button
                    key={flat.id}
                    onClick={() => handleCycleFlatStatus(flat)}
                    className={`rounded-lg border p-2 text-center transition ${style}`}
                    title={`Status: ${flat.visitStatus} | By: ${flat.updatedByTag || "—"}`}
                  >
                    <div className="text-xs font-bold">{flat.uniqueKey}</div>
                    <div className="mt-0.5 truncate text-[10px]">
                      {flat.visitStatus === "NOT_VISITED"
                        ? "Pending"
                        : flat.visitStatus === "VISITED_INTERESTED"
                        ? "Interested"
                        : flat.visitStatus === "NOT_INTERESTED"
                        ? "Skip"
                        : "Registered"}
                    </div>
                  </button>
                );
              })}
          </div>
        </div>
      )}

      {/* Subview 3: Collector Cash-in-Hand Reconciliation */}
      {subView === "collectors" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <HandCoins className="h-4 w-4 text-amber-600" />
            Collector Cash vs Online Tally & Treasurer Handover
          </h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-semibold">Member Tag</th>
                  <th className="px-3 py-2 font-semibold">Name</th>
                  <th className="px-3 py-2 font-semibold">Entries</th>
                  <th className="px-3 py-2 font-semibold">Online (₹)</th>
                  <th className="px-3 py-2 font-semibold">Cash Collected (₹)</th>
                  <th className="px-3 py-2 font-semibold">Handed Over (₹)</th>
                  <th className="px-3 py-2 font-semibold">Cash In Hand (₹)</th>
                  <th className="px-3 py-2 text-right font-semibold">Settlement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(summary?.collectorBreakdown ?? []).map((c) => (
                  <tr key={c.tag}>
                    <td className="px-3 py-2.5">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {c.tag}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-semibold">{c.name}</td>
                    <td className="px-3 py-2.5">{c.entriesCount}</td>
                    <td className="px-3 py-2.5 font-medium text-blue-700">₹{c.onlineCollected}</td>
                    <td className="px-3 py-2.5 font-medium text-amber-700">₹{c.cashCollected}</td>
                    <td className="px-3 py-2.5 text-emerald-700">₹{c.cashHandedOver}</td>
                    <td className="px-3 py-2.5 font-bold text-rose-700">₹{c.cashInHand}</td>
                    <td className="px-3 py-2.5 text-right">
                      {c.cashInHand > 0 ? (
                        <button
                          onClick={() => handleHandoverCash(c.tag)}
                          className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Settle ₹{c.cashInHand}
                        </button>
                      ) : (
                        <span className="text-[11px] text-emerald-600">All Settled</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
