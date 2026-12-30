"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "./AppProvider";
import { exportToExcel, exportToPdf } from "@/lib/exportUtils";
import { UpiQrModal } from "./UpiQrModal";
import {
  Building2,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  HandCoins,
  Plus,
  QrCode,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";

interface FlatPlayerMini {
  id: string;
  name: string;
  playerCode: string;
  gender: string;
  paymentStatus: string;
}

interface FlatUnit {
  id: string;
  wing: string;
  floor: number;
  flatNo: string;
  uniqueKey: string;
  visitStatus: string;
  notes: string;
  updatedByTag: string;
  entryCount: number;
  players: FlatPlayerMini[];
}

interface PlayerEntry {
  id: string;
  playerCode: string;
  name: string;
  phone: string;
  wing: string;
  flatNo: string;
  age?: number | null;
  gender: string;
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

interface FlatStats {
  totalFlats: number;
  activeFlats: number;
  doneFlats: number;
  visitAgainFlats: number;
  remainingFlats: number;
  abandonedFlats: number;
  doubleFlats: number;
}

interface CollectionSummary {
  totalEntries: number;
  maleCount: number;
  femaleCount: number;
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

interface DraftPlayer {
  name: string;
  phone: string;
  gender: "MALE" | "FEMALE";
  role: string;
  jerseySize: string;
  sectionId: string;
}

export function CollectionTab() {
  const { config, activeMember, members, lastEvent } = useApp();
  const [flats, setFlats] = useState<FlatUnit[]>([]);
  const [flatStats, setFlatStats] = useState<FlatStats | null>(null);
  const [players, setPlayers] = useState<PlayerEntry[]>([]);
  const [sections, setSections] = useState<{ id: string; name: string; defaultBasePrice: number }[]>([]);
  const [summary, setSummary] = useState<CollectionSummary | null>(null);
  const [fixedFee, setFixedFee] = useState<number>(config?.defaultEntryFee ?? 500);

  const [selectedWing, setSelectedWing] = useState<string>("ALL");
  const [genderFilter, setGenderFilter] = useState<string>("ALL");
  const [paymentFilter, setPaymentFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [subView, setSubView] = useState<"flats" | "entries" | "collectors">("flats");
  const [flatStatusFilter, setFlatStatusFilter] = useState<string>("ALL");

  // Entry form & multi-entry flat batch
  const entryFormRef = useRef<HTMLFormElement | null>(null);
  const [entryWing, setEntryWing] = useState<string>(config?.wings?.[0] || "A");
  const [entryFlatNo, setEntryFlatNo] = useState<string>("");
  const [customFlatNo, setCustomFlatNo] = useState<string>("");
  const [draftBatch, setDraftBatch] = useState<DraftPlayer[]>([]);
  const [playerDraft, setPlayerDraft] = useState<DraftPlayer>({
    name: "",
    phone: "",
    gender: "MALE",
    role: "ALL_ROUNDER",
    jerseySize: "L",
    sectionId: "",
  });

  // Payment toggle — defaults to CASH as requested!
  const [payOption, setPayOption] = useState<"CASH" | "ONLINE" | "PENDING">("CASH");
  const [collectedByTag, setCollectedByTag] = useState<string>("");
  const [upiModalOpen, setUpiModalOpen] = useState(false);
  const [pendingPayTarget, setPendingPayTarget] = useState<PlayerEntry | null>(null);

  // Selected flat modal/drawer in Visual Flat Pool
  const [selectedFlatModal, setSelectedFlatModal] = useState<FlatUnit | null>(null);
  const [flatNoteInput, setFlatNoteInput] = useState("");

  // Flat generator per wing
  const [genWing, setGenWing] = useState("A");
  const [genFloors, setGenFloors] = useState(17);
  const [genUnits, setGenUnits] = useState(4);

  const [msg, setMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/collection", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setFlats(data.flats ?? []);
    setFlatStats(data.flatStats ?? null);
    setPlayers(data.players ?? []);
    setSections(data.sections ?? []);
    setSummary(data.summary ?? null);
    if (typeof data.fixedFee === "number") setFixedFee(data.fixedFee);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (lastEvent && ["collection", "pool", "finance", "rules"].includes(lastEvent.topic)) {
      loadData();
    }
  }, [lastEvent, loadData]);

  useEffect(() => {
    if (typeof config?.defaultEntryFee === "number") {
      setFixedFee(config.defaultEntryFee);
    }
  }, [config?.defaultEntryFee]);

  const wings = useMemo(() => config?.wings ?? ["A", "B"], [config?.wings]);

  const wingFlatsDropdown = useMemo(
    () =>
      flats
        .filter((f) => f.wing === entryWing && f.visitStatus !== "ABANDONED" && f.visitStatus !== "DOUBLE_FLAT")
        .sort((a, b) => a.floor - b.floor || a.flatNo.localeCompare(b.flatNo)),
    [flats, entryWing]
  );

  const effectiveFlatNo = entryFlatNo === "__CUSTOM__" ? customFlatNo.trim() : entryFlatNo;

  const combinedBatchPlayers = useMemo(() => {
    const list = [...draftBatch];
    if (playerDraft.name.trim()) {
      list.push({ ...playerDraft, name: playerDraft.name.trim() });
    }
    return list;
  }, [draftBatch, playerDraft]);

  const totalBatchAmount = combinedBatchPlayers.length * fixedFee;

  const handleAddAnotherFromFlat = () => {
    setErrMsg(null);
    if (!playerDraft.name.trim()) {
      setErrMsg("Enter the player's name first before adding another from the same flat.");
      return;
    }
    setDraftBatch((prev) => [...prev, { ...playerDraft, name: playerDraft.name.trim() }]);
    setPlayerDraft((prev) => ({
      ...prev,
      name: "",
      role: "ALL_ROUNDER",
      jerseySize: "L",
    }));
  };

  const submitBatch = async (
    modeChoice: "CASH" | "ONLINE" | "PENDING",
    txRef = ""
  ) => {
    setMsg(null);
    setErrMsg(null);
    if (!effectiveFlatNo) {
      setErrMsg("Please select a Flat Number from the dropdown pool.");
      return;
    }
    if (combinedBatchPlayers.length === 0) {
      setErrMsg("Please enter at least one player's name.");
      return;
    }

    const res = await fetch("/api/collection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_batch",
        wing: entryWing,
        flatNo: effectiveFlatNo,
        paymentStatus: modeChoice === "PENDING" ? "PENDING" : "PAID",
        paymentMode: modeChoice === "PENDING" ? "NONE" : modeChoice,
        transactionRef: txRef,
        collectedByTag: collectedByTag || activeMember?.tagCode || "SELF",
        players: combinedBatchPlayers,
      }),
    });

    const data = await res.json();
    if (res.ok) {
      const cnt = data.players?.length ?? combinedBatchPlayers.length;
      setDraftBatch([]);
      setPlayerDraft({
        name: "",
        phone: "",
        gender: "MALE",
        role: "ALL_ROUNDER",
        jerseySize: "L",
        sectionId: "",
      });
      setCustomFlatNo("");
      setPayOption("CASH");
      setUpiModalOpen(false);
      setMsg(
        `Saved ${cnt} player${cnt > 1 ? "s" : ""} for ${entryWing}-${effectiveFlatNo} (${
          modeChoice === "PENDING" ? "Pending Due" : `${modeChoice} ₹${cnt * fixedFee}`
        }) & marked flat Done!`
      );
      loadData();
    } else {
      setErrMsg(data.error || "Failed to save entries");
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    if (!effectiveFlatNo) {
      setErrMsg("Please select a Flat Number from the dropdown pool.");
      return;
    }
    if (combinedBatchPlayers.length === 0) {
      setErrMsg("Please enter a player name.");
      return;
    }
    if (payOption === "ONLINE") {
      setPendingPayTarget(null);
      setUpiModalOpen(true);
      return;
    }
    await submitBatch(payOption);
  };

  const handleQuickMarkFlatVisitAgain = async () => {
    if (!effectiveFlatNo) {
      setErrMsg("Select a flat number first to mark it Visit Again.");
      return;
    }
    const targetFlat = flats.find((f) => f.wing === entryWing && f.flatNo === effectiveFlatNo);
    if (!targetFlat) {
      setErrMsg("Flat not found in matrix.");
      return;
    }
    const note = window.prompt(`Optional note for ${targetFlat.uniqueKey} (e.g. Come after 7 PM):`) ?? "";
    await handleUpdateFlatStatus(targetFlat.id, "VISIT_AGAIN", note);
    setMsg(`Marked ${targetFlat.uniqueKey} as Visit Again.`);
  };

  const handleUpdateFlatStatus = async (flatId: string, visitStatus: string, notes?: string) => {
    await fetch("/api/collection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_flat", flatId, visitStatus, notes }),
    });
    setSelectedFlatModal(null);
    loadData();
  };

  const jumpToFlatEntry = (flat: FlatUnit) => {
    setEntryWing(flat.wing);
    setEntryFlatNo(flat.flatNo);
    setSelectedFlatModal(null);
    entryFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleGenerateFlats = async () => {
    await fetch("/api/collection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "generate_flats", wing: genWing, floors: genFloors, unitsPerFloor: genUnits }),
    });
    setMsg(`Generated ${genFloors * genUnits} flats for Wing ${genWing}.`);
    loadData();
  };

  const handleMarkPaid = async (player: PlayerEntry, mode: "ONLINE" | "CASH", txRef = "") => {
    await fetch("/api/collection", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        playerId: player.id,
        paymentStatus: "PAID",
        paymentMode: mode,
        transactionRef: txRef,
        collectedByTag: activeMember?.tagCode || "ADMIN",
      }),
    });
    setPendingPayTarget(null);
    setUpiModalOpen(false);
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
    if (genderFilter !== "ALL" && p.gender !== genderFilter) return false;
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

  const filteredFlats = useMemo(() => {
    return flats.filter((f) => {
      if (selectedWing !== "ALL" && f.wing !== selectedWing) return false;
      if (flatStatusFilter !== "ALL") {
        if (flatStatusFilter === "VISIT_AGAIN") {
          return f.visitStatus === "VISIT_AGAIN" || f.visitStatus === "VISITED_INTERESTED";
        }
        return f.visitStatus === flatStatusFilter;
      }
      return true;
    });
  }, [flats, selectedWing, flatStatusFilter]);

  const flatsByWingAndFloor = useMemo(() => {
    const grouped = new Map<string, Map<number, FlatUnit[]>>();
    for (const f of filteredFlats) {
      if (!grouped.has(f.wing)) grouped.set(f.wing, new Map());
      const floorMap = grouped.get(f.wing)!;
      if (!floorMap.has(f.floor)) floorMap.set(f.floor, []);
      floorMap.get(f.floor)!.push(f);
    }
    return grouped;
  }, [filteredFlats]);

  const exportCollectionPdf = () => {
    exportToPdf(
      {
        societyName: config?.societyName,
        tournamentName: config?.tournamentName,
        title: "Stage 1: Flat Entries & Payment Tally (Online vs Cash)",
        subtitle: `Flats Done: ${flatStats?.doneFlats ?? 0}/${flatStats?.activeFlats ?? 0} | Entries: ${summary?.totalEntries ?? 0} (M:${summary?.maleCount ?? 0} F:${summary?.femaleCount ?? 0}) | Online: ₹${summary?.onlineCollected ?? 0} | Cash: ₹${summary?.cashCollected ?? 0} | Pending: ₹${summary?.pendingAmount ?? 0}`,
        generatedByTag: activeMember ? `${activeMember.tagCode} (${activeMember.name})` : "Public Viewer",
        filename: "collection-and-payment-tally",
      },
      [
        {
          heading: "Player Registration & Payment List",
          headers: ["Code", "Name", "Gender", "Flat", "Role", "Jersey", "Section", "Fee (₹)", "Status", "Mode", "Collected By"],
          rows: filteredPlayers.map((p) => [
            p.playerCode,
            p.name,
            p.gender,
            `${p.wing}-${p.flatNo}`,
            p.role,
            p.jerseySize,
            p.section?.name || "Pool",
            p.feeAmount,
            p.paymentStatus,
            p.paymentMode,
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
          headers: ["Code", "Name", "Gender", "Phone", "Wing", "Flat", "Role", "Jersey Size", "Section", "Fee", "Status", "Mode", "Ref", "Collector Tag", "Cash Handed Over"],
          rows: filteredPlayers.map((p) => [
            p.playerCode,
            p.name,
            p.gender,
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
          sheetName: "Flat Pool Status",
          headers: ["Flat", "Wing", "Floor", "Status", "Entries Count", "Players", "Notes"],
          rows: flats.map((f) => [
            f.uniqueKey,
            f.wing,
            f.floor,
            f.visitStatus,
            f.entryCount,
            f.players.map((pl) => pl.name).join(", "),
            f.notes,
          ]),
        },
      ]
    );
  };

  const completionPct =
    flatStats && flatStats.activeFlats > 0
      ? Math.round((flatStats.doneFlats / flatStats.activeFlats) * 100)
      : 0;

  return (
    <div className="space-y-5">
      {/* Header & Exports */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 md:text-xl">Collection & Flat-by-Flat Tracker</h2>
          <p className="text-xs text-slate-500">
            Fixed Fee: <b>₹{fixedFee}/player</b> • Male: <b>{summary?.maleCount ?? 0}</b> • Female:{" "}
            <b>{summary?.femaleCount ?? 0}</b>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={exportCollectionPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-rose-600" /> PDF
          </button>
          <button
            onClick={exportCollectionExcel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Excel
          </button>
        </div>
      </div>

      {/* Flat Completion Progress & Financial Tally Cards */}
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-6">
        <div className="col-span-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-bold text-emerald-900">
            <span>Flats Done vs Remaining</span>
            <span>{completionPct}% Complete</span>
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-xl font-black text-emerald-800">{flatStats?.doneFlats ?? 0} Done</span>
            <span className="text-xs font-semibold text-slate-600">
              • {flatStats?.remainingFlats ?? 0} Left • {flatStats?.visitAgainFlats ?? 0} Visit Again
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white">
            <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${completionPct}%` }} />
          </div>
          <div className="mt-1 text-[10px] text-slate-500">
            Active: {flatStats?.activeFlats ?? 0} • Abandoned/Double: {(flatStats?.abandonedFlats ?? 0) + (flatStats?.doubleFlats ?? 0)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="text-[11px] font-medium text-slate-500">Total Collected</div>
          <div className="mt-1 text-xl font-bold text-emerald-700">₹{summary?.totalCollected ?? 0}</div>
          <div className="text-[11px] text-slate-500">{summary?.paidCount ?? 0} Paid ({summary?.totalEntries ?? 0} total)</div>
        </div>

        <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-3.5 shadow-sm">
          <div className="text-[11px] font-medium text-blue-700">Online (UPI)</div>
          <div className="mt-1 text-xl font-bold text-blue-900">₹{summary?.onlineCollected ?? 0}</div>
          <div className="text-[11px] text-blue-600">Direct to bank</div>
        </div>

        <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-3.5 shadow-sm">
          <div className="text-[11px] font-medium text-amber-700">Cash Collected</div>
          <div className="mt-1 text-xl font-bold text-amber-900">₹{summary?.cashCollected ?? 0}</div>
          <div className="text-[11px] text-rose-600">In Hand: ₹{summary?.cashHeldByCollectors ?? 0}</div>
        </div>

        <div className="rounded-xl border border-rose-100 bg-rose-50/50 p-3.5 shadow-sm">
          <div className="text-[11px] font-medium text-rose-700">Pending Dues</div>
          <div className="mt-1 text-xl font-bold text-rose-900">₹{summary?.pendingAmount ?? 0}</div>
          <div className="text-[11px] text-rose-600">{summary?.pendingCount ?? 0} entries due</div>
        </div>
      </div>

      {/* Door-to-Door Multi-Entry Flat Form */}
      <form ref={entryFormRef} onSubmit={handleFormSubmit} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <UserPlus className="h-4 w-4 text-emerald-600" />
            Flat Entry Form (Supports Multiple Entries per Flat)
          </h3>
          <div className="flex items-center gap-2">
            {effectiveFlatNo && (
              <button
                type="button"
                onClick={handleQuickMarkFlatVisitAgain}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900 hover:bg-amber-200"
              >
                <Clock className="h-3.5 w-3.5" /> Mark {entryWing}-{effectiveFlatNo} Visit Again
              </button>
            )}
          </div>
        </div>

        {/* Step 1: Wing & Flat Dropdown Pool */}
        <div className="mt-3 grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-3">
          <label className="block text-xs font-semibold text-slate-700">
            Wing
            <select
              value={entryWing}
              onChange={(e) => {
                setEntryWing(e.target.value);
                setEntryFlatNo("");
              }}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              {wings.map((w) => (
                <option key={w} value={w}>
                  Wing {w}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-semibold text-slate-700 sm:col-span-2">
            Flat Number Dropdown Pool ({wingFlatsDropdown.length} active flats in Wing {entryWing})
            <select
              value={entryFlatNo}
              onChange={(e) => setEntryFlatNo(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold"
            >
              <option value="">-- Select Flat No --</option>
              {wingFlatsDropdown.map((f) => {
                const statusTag =
                  f.visitStatus === "REGISTERED"
                    ? `Done (${f.entryCount})`
                    : f.visitStatus === "VISIT_AGAIN" || f.visitStatus === "VISITED_INTERESTED"
                    ? "Visit Again"
                    : "Remaining";
                return (
                  <option key={f.id} value={f.flatNo}>
                    {f.uniqueKey} — {statusTag}
                  </option>
                );
              })}
              <option value="__CUSTOM__">+ Other / Custom Flat No</option>
            </select>
          </label>

          {entryFlatNo === "__CUSTOM__" && (
            <input
              placeholder="Enter Custom Flat No (e.g. G-01)"
              value={customFlatNo}
              onChange={(e) => setCustomFlatNo(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm sm:col-span-3"
            />
          )}
        </div>

        {/* Already added players in this flat batch */}
        {draftBatch.length > 0 && (
          <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
            <div className="text-xs font-bold text-emerald-900">
              Queued for {entryWing}-{effectiveFlatNo || "?"} ({draftBatch.length} player{draftBatch.length > 1 ? "s" : ""}):
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {draftBatch.map((d, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-800 shadow-sm"
                >
                  <span>
                    {d.name} ({d.gender === "FEMALE" ? "F" : "M"} • {d.role} • {d.jerseySize})
                  </span>
                  <button
                    type="button"
                    onClick={() => setDraftBatch((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-rose-500 hover:text-rose-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Current Player Fields */}
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-6">
          <input
            placeholder="Player Full Name *"
            value={playerDraft.name}
            onChange={(e) => setPlayerDraft({ ...playerDraft, name: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm md:col-span-2"
          />

          {/* Gender Toggle: Male / Female */}
          <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-1">
            {(["MALE", "FEMALE"] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setPlayerDraft({ ...playerDraft, gender: g })}
                className={`rounded-md py-1.5 text-xs font-bold transition ${
                  playerDraft.gender === g
                    ? g === "FEMALE"
                      ? "bg-pink-600 text-white shadow-sm"
                      : "bg-blue-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-white"
                }`}
              >
                {g === "MALE" ? "Male" : "Female"}
              </button>
            ))}
          </div>

          <input
            placeholder="Mobile / WhatsApp"
            value={playerDraft.phone}
            onChange={(e) => setPlayerDraft({ ...playerDraft, phone: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />

          <select
            value={playerDraft.role}
            onChange={(e) => setPlayerDraft({ ...playerDraft, role: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="ALL_ROUNDER">All-Rounder</option>
            <option value="BATSMAN">Batsman</option>
            <option value="BOWLER">Bowler</option>
            <option value="WICKETKEEPER">Wicketkeeper</option>
          </select>

          <select
            value={playerDraft.jerseySize}
            onChange={(e) => setPlayerDraft({ ...playerDraft, jerseySize: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            {["XS", "S", "M", "L", "XL", "XXL"].map((s) => (
              <option key={s} value={s}>
                Jersey {s}
              </option>
            ))}
          </select>
        </div>

        {/* Add another from same flat + Payment Toggle (Default Cash!) */}
        <div className="mt-3 flex flex-col gap-3 border-t border-slate-100 pt-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAddAnotherFromFlat}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
            >
              <Plus className="h-4 w-4" /> Add More from Same Flat
            </button>
            <select
              value={playerDraft.sectionId}
              onChange={(e) => setPlayerDraft({ ...playerDraft, sectionId: e.target.value })}
              className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
            >
              <option value="">Section: Default Pool</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {/* Payment Toggle — Default CASH */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
              {[
                { id: "CASH", label: "Cash" },
                { id: "ONLINE", label: "Online (UPI QR)" },
                { id: "PENDING", label: "Pending Due" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPayOption(opt.id as typeof payOption)}
                  className={`rounded-md px-3 py-1.5 text-xs font-bold transition ${
                    payOption === opt.id
                      ? opt.id === "ONLINE"
                        ? "bg-blue-600 text-white shadow-sm"
                        : opt.id === "PENDING"
                        ? "bg-rose-600 text-white shadow-sm"
                        : "bg-amber-500 text-white shadow-sm"
                      : "text-slate-600"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {payOption !== "PENDING" && (
              <select
                value={collectedByTag}
                onChange={(e) => setCollectedByTag(e.target.value)}
                className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
              >
                <option value="">By: {activeMember ? activeMember.tagCode : "Auto"}</option>
                {members.map((m) => (
                  <option key={m.id} value={m.tagCode}>
                    {m.tagCode} • {m.name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
            >
              {payOption === "ONLINE" ? (
                <>
                  <QrCode className="h-4 w-4" /> Pay UPI ₹{totalBatchAmount}
                </>
              ) : payOption === "PENDING" ? (
                <>Save Pending Due (₹{totalBatchAmount})</>
              ) : (
                <>Save Cash (₹{totalBatchAmount})</>
              )}
            </button>
          </div>
        </div>

        {errMsg && <div className="mt-2 text-xs font-semibold text-rose-600">{errMsg}</div>}
        {msg && <div className="mt-2 text-xs font-semibold text-emerald-700">{msg}</div>}
      </form>

      {/* Sub-view Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-white p-1">
          {[
            { id: "flats", label: `Visual Flat Pool (${flatStats?.doneFlats ?? 0}/${flatStats?.activeFlats ?? 0})` },
            { id: "entries", label: `Entries & Payments (${players.length})` },
            { id: "collectors", label: "Cash Handover" },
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

          {subView === "flats" && (
            <select
              value={flatStatusFilter}
              onChange={(e) => setFlatStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="ALL">All Flats</option>
              <option value="NOT_VISITED">Remaining ({flatStats?.remainingFlats ?? 0})</option>
              <option value="VISIT_AGAIN">Visit Again ({flatStats?.visitAgainFlats ?? 0})</option>
              <option value="REGISTERED">Done ({flatStats?.doneFlats ?? 0})</option>
              <option value="ABANDONED">Abandoned ({flatStats?.abandonedFlats ?? 0})</option>
              <option value="DOUBLE_FLAT">Double Flats ({flatStats?.doubleFlats ?? 0})</option>
            </select>
          )}

          {subView === "entries" && (
            <>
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
                value={genderFilter}
                onChange={(e) => setGenderFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">Male & Female</option>
                <option value="MALE">Male Only ({summary?.maleCount ?? 0})</option>
                <option value="FEMALE">Female Only ({summary?.femaleCount ?? 0})</option>
              </select>
              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">All Payments</option>
                <option value="CASH">Cash Only</option>
                <option value="ONLINE">Online Only</option>
                <option value="PENDING">Pending Dues</option>
              </select>
            </>
          )}
        </div>
      </div>

      {/* Subview 1: Visual Flat Pool (Floor by Floor!) */}
      {subView === "flats" && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Building2 className="h-4 w-4 text-emerald-600" />
                Visual Flat Pool (Tap any flat to Add Entry, Visit Again, or Mark Abandoned/Double)
              </h3>
              <div className="mt-1 flex flex-wrap gap-2 text-[11px]">
                <span className="rounded bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">Done (Entries)</span>
                <span className="rounded bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">Visit Again</span>
                <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">Remaining</span>
                <span className="rounded bg-slate-800 px-2 py-0.5 font-semibold text-white">Abandoned / Double</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <select
                value={genWing}
                onChange={(e) => setGenWing(e.target.value)}
                className="rounded border border-slate-200 px-2 py-1"
              >
                {wings.map((w) => (
                  <option key={w} value={w}>
                    Wing {w}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={40}
                value={genFloors}
                onChange={(e) => setGenFloors(Number(e.target.value))}
                className="w-14 rounded border border-slate-200 px-2 py-1"
                title="Floors"
              />
              <span>fl ×</span>
              <input
                type="number"
                min={1}
                max={20}
                value={genUnits}
                onChange={(e) => setGenUnits(Number(e.target.value))}
                className="w-12 rounded border border-slate-200 px-2 py-1"
                title="Flats per floor"
              />
              <button
                type="button"
                onClick={handleGenerateFlats}
                className="rounded-lg bg-slate-800 px-2.5 py-1.5 font-semibold text-white hover:bg-slate-900"
              >
                Generate Wing Flats
              </button>
            </div>
          </div>

          <div className="space-y-5">
            {Array.from(flatsByWingAndFloor.entries()).map(([wingName, floorMap]) => {
              const wingAll = flats.filter((f) => f.wing === wingName);
              const wingDone = wingAll.filter((f) => f.visitStatus === "REGISTERED").length;
              const wingActive = wingAll.filter(
                (f) => f.visitStatus !== "ABANDONED" && f.visitStatus !== "DOUBLE_FLAT"
              ).length;
              const wingLeft = wingAll.filter((f) => f.visitStatus === "NOT_VISITED").length;

              return (
                <div key={wingName} className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800">
                    <span>Wing {wingName}</span>
                    <span>
                      {wingDone} Done • {wingLeft} Remaining • {wingActive} Active Flats
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {Array.from(floorMap.entries())
                      .sort((a, b) => a[0] - b[0])
                      .map(([floorNo, floorFlats]) => (
                        <div key={floorNo} className="flex items-center gap-2">
                          <span className="w-10 shrink-0 text-right text-[11px] font-bold text-slate-400">
                            F{floorNo}
                          </span>
                          <div className="grid flex-1 grid-cols-4 gap-1.5 sm:grid-cols-4 md:grid-cols-8">
                            {floorFlats.map((flat) => {
                              const isDone = flat.visitStatus === "REGISTERED";
                              const isVisitAgain =
                                flat.visitStatus === "VISIT_AGAIN" || flat.visitStatus === "VISITED_INTERESTED";
                              const isExcluded =
                                flat.visitStatus === "ABANDONED" || flat.visitStatus === "DOUBLE_FLAT";

                              const cardStyle = isDone
                                ? "border-emerald-400 bg-emerald-50 text-emerald-950"
                                : isVisitAgain
                                ? "border-amber-400 bg-amber-50 text-amber-950"
                                : isExcluded
                                ? "border-slate-700 bg-slate-800 text-slate-200 line-through opacity-80"
                                : "border-slate-200 bg-white text-slate-700 hover:border-slate-400";

                              return (
                                <button
                                  key={flat.id}
                                  type="button"
                                  onClick={() => {
                                    setFlatNoteInput(flat.notes || "");
                                    setSelectedFlatModal(flat);
                                  }}
                                  className={`rounded-lg border px-2 py-2 text-center transition ${cardStyle}`}
                                >
                                  <div className="text-xs font-extrabold">{flat.flatNo}</div>
                                  <div className="mt-0.5 truncate text-[10px] font-semibold">
                                    {isDone
                                      ? `${flat.entryCount} ${flat.entryCount === 1 ? "entry" : "entries"}`
                                      : isVisitAgain
                                      ? "Visit Again"
                                      : flat.visitStatus === "ABANDONED"
                                      ? "Abandoned"
                                      : flat.visitStatus === "DOUBLE_FLAT"
                                      ? "Double"
                                      : "Left"}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Subview 2: Entries & Payments Table */}
      {subView === "entries" && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Player</th>
                <th className="px-3 py-2.5 font-semibold">Flat</th>
                <th className="px-3 py-2.5 font-semibold">Gender / Role</th>
                <th className="px-3 py-2.5 font-semibold">Fee & Status</th>
                <th className="px-3 py-2.5 font-semibold">Collector</th>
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
                  <td className="px-3 py-2.5 font-bold text-slate-700">
                    {p.wing}-{p.flatNo || "—"}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`mr-1.5 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        p.gender === "FEMALE" ? "bg-pink-100 text-pink-800" : "bg-blue-100 text-blue-800"
                      }`}
                    >
                      {p.gender === "FEMALE" ? "Female" : "Male"}
                    </span>
                    <span className="text-[11px] text-slate-600">
                      {p.role} • {p.jerseySize}
                    </span>
                  </td>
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
                        PENDING DUE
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
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="flex flex-wrap justify-end gap-1">
                      {p.flatNo && (
                        <button
                          type="button"
                          onClick={() => {
                            setEntryWing(p.wing);
                            setEntryFlatNo(p.flatNo);
                            entryFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                          }}
                          className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-800 hover:bg-emerald-100"
                        >
                          + Same Flat
                        </button>
                      )}
                      {p.paymentStatus === "PENDING" && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setPendingPayTarget(p);
                              setUpiModalOpen(true);
                            }}
                            className="rounded bg-blue-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-blue-700"
                          >
                            UPI QR
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMarkPaid(p, "CASH")}
                            className="rounded bg-amber-500 px-2 py-1 text-[10px] font-semibold text-white hover:bg-amber-600"
                          >
                            +Cash
                          </button>
                        </>
                      )}
                      {activeMember && (
                        <button
                          type="button"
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
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No entries match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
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
                  <th className="px-3 py-2 font-semibold">Cash Total (₹)</th>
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

      {/* Flat Action Modal when tapping any flat in Visual Flat Pool */}
      {selectedFlatModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Flat {selectedFlatModal.uniqueKey}</h3>
                <div className="text-xs text-slate-500">
                  Status: <b>{selectedFlatModal.visitStatus}</b> • {selectedFlatModal.entryCount} entries
                </div>
              </div>
              <button
                onClick={() => setSelectedFlatModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {selectedFlatModal.players.length > 0 && (
              <div className="mt-3 rounded-lg bg-emerald-50 p-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                  <Users className="h-3.5 w-3.5" /> Registered Players in {selectedFlatModal.uniqueKey}:
                </div>
                <ul className="mt-1.5 space-y-1 text-xs text-emerald-900">
                  {selectedFlatModal.players.map((pl) => (
                    <li key={pl.id} className="flex justify-between">
                      <span>
                        {pl.name} ({pl.gender === "FEMALE" ? "Female" : "Male"})
                      </span>
                      <span className="font-semibold">{pl.paymentStatus}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-3 space-y-3">
              <button
                type="button"
                onClick={() => jumpToFlatEntry(selectedFlatModal)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" />
                {selectedFlatModal.entryCount > 0 ? "Add More Entries to This Flat" : "Add Entry for This Flat"}
              </button>

              <input
                placeholder="Note for flat (e.g. Visit at 8 PM / Merged with 102)"
                value={flatNoteInput}
                onChange={(e) => setFlatNoteInput(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />

              <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => handleUpdateFlatStatus(selectedFlatModal.id, "VISIT_AGAIN", flatNoteInput)}
                  className="rounded-lg bg-amber-100 px-3 py-2 text-amber-900 hover:bg-amber-200"
                >
                  Mark Visit Again
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateFlatStatus(selectedFlatModal.id, "NOT_VISITED", flatNoteInput)}
                  className="rounded-lg bg-slate-100 px-3 py-2 text-slate-700 hover:bg-slate-200"
                >
                  Reset Remaining
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateFlatStatus(selectedFlatModal.id, "ABANDONED", flatNoteInput)}
                  className="rounded-lg bg-slate-800 px-3 py-2 text-white hover:bg-slate-900"
                >
                  Mark Abandoned
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateFlatStatus(selectedFlatModal.id, "DOUBLE_FLAT", flatNoteInput)}
                  className="rounded-lg bg-purple-700 px-3 py-2 text-white hover:bg-purple-800"
                >
                  Mark Double Flat
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dynamic UPI QR Code Modal */}
      <UpiQrModal
        open={upiModalOpen}
        amount={pendingPayTarget ? pendingPayTarget.feeAmount : totalBatchAmount}
        flatLabel={
          pendingPayTarget ? `${pendingPayTarget.wing}-${pendingPayTarget.flatNo}` : `${entryWing}-${effectiveFlatNo || "?"}`
        }
        playerSummary={
          pendingPayTarget
            ? pendingPayTarget.name
            : combinedBatchPlayers.map((p) => p.name).join(", ")
        }
        upiId={config?.upiId}
        upiPayeeName={config?.upiPayeeName}
        uploadedQrImage={config?.upiQrImage}
        onClose={() => {
          setUpiModalOpen(false);
          setPendingPayTarget(null);
        }}
        onConfirm={(ref) => {
          if (pendingPayTarget) {
            handleMarkPaid(pendingPayTarget, "ONLINE", ref);
          } else {
            submitBatch("ONLINE", ref);
          }
        }}
      />
    </div>
  );
}
