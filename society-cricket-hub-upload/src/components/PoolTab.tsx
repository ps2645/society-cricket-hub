"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useApp } from "./AppProvider";
import { exportToExcel, exportToPdf } from "@/lib/exportUtils";
import { Download, FileSpreadsheet, FolderKanban, Layers, Plus, Shirt, Trash2 } from "lucide-react";

interface Section {
  id: string;
  name: string;
  description: string;
  defaultBasePrice: number;
  color: string;
}

interface PoolPlayer {
  id: string;
  playerCode: string;
  name: string;
  wing: string;
  flatNo: string;
  gender: string;
  role: string;
  jerseySize: string;
  availability: string;
  paymentStatus: string;
  sectionId?: string | null;
  section?: Section | null;
  team?: { name: string; shortName: string } | null;
  basePrice: number;
  auctionStatus: string;
}

export function PoolTab() {
  const { config, activeMember, lastEvent } = useApp();
  const [sections, setSections] = useState<Section[]>([]);
  const [players, setPlayers] = useState<PoolPlayer[]>([]);
  const [activeSectionFilter, setActiveSectionFilter] = useState<string>("ALL");
  const [genderFilter, setGenderFilter] = useState<string>("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [targetSectionId, setTargetSectionId] = useState<string>("");
  const [updateBase, setUpdateBase] = useState(true);

  const [secForm, setSecForm] = useState({ name: "", description: "", defaultBasePrice: 200, color: "#2563eb" });

  const loadData = useCallback(async () => {
    const res = await fetch("/api/pool", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setSections(data.sections ?? []);
    setPlayers(data.players ?? []);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (lastEvent && ["pool", "collection", "auction", "team"].includes(lastEvent.topic)) {
      loadData();
    }
  }, [lastEvent, loadData]);

  const handleCreateSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secForm.name.trim()) return;
    const res = await fetch("/api/pool", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(secForm),
    });
    if (res.ok) {
      setSecForm({ name: "", description: "", defaultBasePrice: 200, color: "#2563eb" });
      loadData();
    }
  };

  const handleDeleteSection = async (id: string) => {
    if (!window.confirm("Remove this section? Players will return to Ungrouped Pool.")) return;
    await fetch(`/api/pool?sectionId=${id}`, { method: "DELETE" });
    loadData();
  };

  const handleBulkAssign = async () => {
    if (selectedIds.length === 0) return;
    await fetch("/api/pool", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "assign_section",
        playerIds: selectedIds,
        sectionId: targetSectionId || null,
        updateBasePrice: updateBase,
      }),
    });
    setSelectedIds([]);
    loadData();
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const filteredPlayers = players.filter((p) => {
    if (genderFilter !== "ALL" && p.gender !== genderFilter) return false;
    if (activeSectionFilter === "ALL") return true;
    if (activeSectionFilter === "UNGROUPED") return !p.sectionId;
    return p.sectionId === activeSectionFilter;
  });

  // Jersey Size summary
  const jerseyCounts = ["XS", "S", "M", "L", "XL", "XXL"].map((sz) => ({
    size: sz,
    count: players.filter((p) => p.jerseySize === sz).length,
  }));

  const handleExportPdf = () => {
    exportToPdf(
      {
        societyName: config?.societyName,
        tournamentName: config?.tournamentName,
        title: "Player Pool & Sectioned Catalog",
        subtitle: `Filter: ${activeSectionFilter === "ALL" ? "Full Pool" : activeSectionFilter} • Total Players: ${filteredPlayers.length}`,
        generatedByTag: activeMember ? `${activeMember.tagCode} (${activeMember.name})` : "Public Viewer",
        filename: "player-pool-sections",
      },
      [
        {
          heading: "Player Pool List",
          headers: ["Code", "Name", "Gender", "Flat", "Role", "Section", "Base Price (₹)", "Payment", "Auction / Team", "Jersey"],
          rows: filteredPlayers.map((p) => [
            p.playerCode,
            p.name,
            p.gender,
            `${p.wing}-${p.flatNo}`,
            p.role,
            p.section?.name || "Ungrouped",
            p.basePrice,
            p.paymentStatus,
            p.team ? `${p.team.shortName} (${p.auctionStatus})` : p.auctionStatus,
            p.jerseySize,
          ]),
        },
        {
          heading: "Jersey Size Tally",
          headers: ["Size", "Count"],
          rows: jerseyCounts.map((j) => [j.size, j.count]),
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
        title: "Player Pool & Sections",
        generatedByTag: activeMember ? `${activeMember.tagCode} (${activeMember.name})` : "Public Viewer",
        filename: "player-pool-sections",
      },
      [
        {
          sheetName: "Player Pool",
          headers: ["Code", "Name", "Gender", "Wing", "Flat", "Role", "Section", "Base Price", "Payment", "Auction Status", "Team", "Jersey", "Availability"],
          rows: filteredPlayers.map((p) => [
            p.playerCode,
            p.name,
            p.gender,
            p.wing,
            p.flatNo,
            p.role,
            p.section?.name || "Ungrouped",
            p.basePrice,
            p.paymentStatus,
            p.auctionStatus,
            p.team?.name || "",
            p.jerseySize,
            p.availability,
          ]),
        },
        {
          sheetName: "Jersey Summary",
          headers: ["Jersey Size", "Total Players"],
          rows: jerseyCounts.map((j) => [j.size, j.count]),
        },
      ]
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Master Player Pool & Section Grouping</h2>
          <p className="text-xs text-slate-500">
            Create custom sections (by Skill Tier, Age Group, or Role) and group players out of the unified pool.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-rose-600" /> PDF
          </button>
          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Excel
          </button>
        </div>
      </div>

      {/* Sections Grid + Create Section */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Layers className="h-4 w-4 text-blue-600" />
            Sections / Buckets (Click to Filter Pool)
          </h3>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              onClick={() => setActiveSectionFilter("ALL")}
              className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                activeSectionFilter === "ALL"
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-700"
              }`}
            >
              All Pool ({players.length})
            </button>
            <button
              onClick={() => setActiveSectionFilter("UNGROUPED")}
              className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                activeSectionFilter === "UNGROUPED"
                  ? "border-amber-600 bg-amber-600 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-700"
              }`}
            >
              Ungrouped ({players.filter((p) => !p.sectionId).length})
            </button>
            <select
              value={genderFilter}
              onChange={(e) => setGenderFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
            >
              <option value="ALL">All Genders</option>
              <option value="MALE">Male ({players.filter((p) => p.gender !== "FEMALE").length})</option>
              <option value="FEMALE">Female ({players.filter((p) => p.gender === "FEMALE").length})</option>
            </select>
            {sections.map((s) => {
              const cnt = players.filter((p) => p.sectionId === s.id).length;
              const isSelected = activeSectionFilter === s.id;
              return (
                <div
                  key={s.id}
                  className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs ${
                    isSelected ? "border-emerald-600 bg-emerald-50" : "border-slate-200 bg-white"
                  }`}
                >
                  <button onClick={() => setActiveSectionFilter(s.id)} className="flex items-center gap-2 font-semibold">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                    <span>{s.name}</span>
                    <span className="text-slate-500">
                      ({cnt} • Base ₹{s.defaultBasePrice})
                    </span>
                  </button>
                  {activeMember && (
                    <button onClick={() => handleDeleteSection(s.id)} className="ml-1 text-slate-400 hover:text-rose-600">
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Jersey Vendor Summary */}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs">
            <span className="flex items-center gap-1 font-semibold text-slate-600">
              <Shirt className="h-3.5 w-3.5 text-emerald-600" /> Jersey Size Summary:
            </span>
            {jerseyCounts.map((j) => (
              <span key={j.size} className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                {j.size}: <b>{j.count}</b>
              </span>
            ))}
          </div>
        </div>

        <form onSubmit={handleCreateSection} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <FolderKanban className="h-4 w-4 text-emerald-600" />
            Create Custom Section
          </h3>
          <div className="mt-3 space-y-2.5">
            <input
              required
              placeholder="Section Name (e.g. Platinum / Women / U-14)"
              value={secForm.name}
              onChange={(e) => setSecForm({ ...secForm, name: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="flex gap-2">
              <input
                type="number"
                placeholder="Base Price ₹"
                value={secForm.defaultBasePrice}
                onChange={(e) => setSecForm({ ...secForm, defaultBasePrice: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="color"
                value={secForm.color}
                onChange={(e) => setSecForm({ ...secForm, color: e.target.value })}
                className="h-9 w-12 cursor-pointer rounded border border-slate-200 p-0.5"
              />
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" /> Add Section
            </button>
          </div>
        </form>
      </div>

      {/* Bulk Group Toolbar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs">
          <div className="font-bold text-blue-900">{selectedIds.length} players selected</div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={targetSectionId}
              onChange={(e) => setTargetSectionId(e.target.value)}
              className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="">Move to Ungrouped Pool</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (Base ₹{s.defaultBasePrice})
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1 text-blue-900">
              <input type="checkbox" checked={updateBase} onChange={(e) => setUpdateBase(e.target.checked)} />
              Apply section base price
            </label>
            <button
              onClick={handleBulkAssign}
              className="rounded-lg bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-700"
            >
              Assign Section
            </button>
          </div>
        </div>
      )}

      {/* Pool Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={filteredPlayers.length > 0 && selectedIds.length === filteredPlayers.length}
                  onChange={(e) =>
                    setSelectedIds(e.target.checked ? filteredPlayers.map((p) => p.id) : [])
                  }
                />
              </th>
              <th className="px-3 py-2.5 font-semibold">Player</th>
              <th className="px-3 py-2.5 font-semibold">Flat</th>
              <th className="px-3 py-2.5 font-semibold">Role</th>
              <th className="px-3 py-2.5 font-semibold">Section</th>
              <th className="px-3 py-2.5 font-semibold">Base Price</th>
              <th className="px-3 py-2.5 font-semibold">Payment</th>
              <th className="px-3 py-2.5 font-semibold">Auction / Team</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredPlayers.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50">
                <td className="px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(p.id)}
                    onChange={() => toggleSelect(p.id)}
                  />
                </td>
                <td className="px-3 py-2.5">
                  <div className="font-semibold text-slate-900">
                    {p.name} <span className="text-[10px] text-slate-400">({p.playerCode})</span>
                  </div>
                  <div className="text-[10px] text-slate-500">
                    <span className={p.gender === "FEMALE" ? "font-bold text-pink-700" : "font-bold text-blue-700"}>
                      {p.gender === "FEMALE" ? "Female" : "Male"}
                    </span>{" "}
                    • Jersey {p.jerseySize} • {p.availability}
                  </div>
                </td>
                <td className="px-3 py-2.5">
                  {p.wing}-{p.flatNo || "—"}
                </td>
                <td className="px-3 py-2.5">{p.role}</td>
                <td className="px-3 py-2.5">
                  {p.section ? (
                    <span
                      className="rounded px-2 py-0.5 text-[10px] font-bold text-white"
                      style={{ backgroundColor: p.section.color }}
                    >
                      {p.section.name}
                    </span>
                  ) : (
                    <span className="text-slate-400">Ungrouped</span>
                  )}
                </td>
                <td className="px-3 py-2.5 font-semibold">₹{p.basePrice}</td>
                <td className="px-3 py-2.5">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      p.paymentStatus === "PAID" ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-700"
                    }`}
                  >
                    {p.paymentStatus}
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  {p.team ? (
                    <span className="font-semibold text-emerald-700">
                      {p.team.shortName} ({p.auctionStatus})
                    </span>
                  ) : (
                    <span className="text-slate-500">{p.auctionStatus}</span>
                  )}
                </td>
              </tr>
            ))}
            {filteredPlayers.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                  No players in this section yet. Add entries in Collection & Flats!
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
