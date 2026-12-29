"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useApp } from "./AppProvider";
import { exportToExcel, exportToPdf } from "@/lib/exportUtils";
import { Crown, Download, FileSpreadsheet, Plus, Shield, Trash2, UserPlus } from "lucide-react";

interface TeamPlayer {
  id: string;
  playerCode: string;
  name: string;
  wing: string;
  flatNo: string;
  role: string;
  soldPrice?: number | null;
  auctionStatus: string;
  isCaptain: boolean;
}

interface Team {
  id: string;
  name: string;
  shortName: string;
  color: string;
  ownerName: string;
  captainName: string;
  purseTotal: number;
  purseSpent: number;
  notes: string;
  players: TeamPlayer[];
}

export function TeamsTab() {
  const { config, activeMember, lastEvent } = useApp();
  const [teams, setTeams] = useState<Team[]>([]);
  const [poolPlayers, setPoolPlayers] = useState<{ id: string; name: string; playerCode: string; teamId?: string | null }[]>([]);
  const [assignState, setAssignState] = useState<{ teamId: string; playerId: string; isCaptain: boolean; price: number }>({
    teamId: "",
    playerId: "",
    isCaptain: false,
    price: 0,
  });

  const [form, setForm] = useState({
    name: "",
    shortName: "",
    color: "#059669",
    ownerName: "",
    captainName: "",
    purseTotal: config?.rules?.auctionDefaultPurse ?? 10000,
    notes: "",
  });

  const loadData = useCallback(async () => {
    const [tRes, pRes] = await Promise.all([
      fetch("/api/teams", { cache: "no-store" }),
      fetch("/api/pool", { cache: "no-store" }),
    ]);
    if (tRes.ok) {
      const td = await tRes.json();
      setTeams(td.teams ?? []);
    }
    if (pRes.ok) {
      const pd = await pRes.json();
      setPoolPlayers(pd.players ?? []);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (lastEvent && ["team", "auction", "pool"].includes(lastEvent.topic)) {
      loadData();
    }
  }, [lastEvent, loadData]);

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const res = await fetch("/api/teams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setForm({
        name: "",
        shortName: "",
        color: "#2563eb",
        ownerName: "",
        captainName: "",
        purseTotal: config?.rules?.auctionDefaultPurse ?? 10000,
        notes: "",
      });
      loadData();
    }
  };

  const handleAssignPlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignState.teamId || !assignState.playerId) return;
    await fetch("/api/teams", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "assign_player",
        ...assignState,
      }),
    });
    setAssignState({ teamId: "", playerId: "", isCaptain: false, price: 0 });
    loadData();
  };

  const handleReleasePlayer = async (playerId: string) => {
    await fetch("/api/teams", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "assign_player", playerId, teamId: null, isCaptain: false, price: 0 }),
    });
    loadData();
  };

  const handleDeleteTeam = async (teamId: string) => {
    if (!window.confirm("Delete this team? Its players will return to the pool.")) return;
    await fetch(`/api/teams?teamId=${teamId}`, { method: "DELETE" });
    loadData();
  };

  const handleExportPdf = () => {
    exportToPdf(
      {
        societyName: config?.societyName,
        tournamentName: config?.tournamentName,
        title: "Teams, Squads & Purse Summary",
        generatedByTag: activeMember ? `${activeMember.tagCode} (${activeMember.name})` : "Public Viewer",
        filename: "teams-and-squads",
      },
      [
        {
          heading: "Teams Overview",
          headers: ["Team", "Code", "Owner", "Captain", "Squad Size", "Total Purse (₹)", "Spent (₹)", "Remaining (₹)"],
          rows: teams.map((t) => [
            t.name,
            t.shortName,
            t.ownerName || "—",
            t.captainName || "—",
            t.players.length,
            t.purseTotal,
            t.purseSpent,
            t.purseTotal - t.purseSpent,
          ]),
        },
        ...teams.map((t) => ({
          heading: `${t.name} (${t.shortName}) Squad`,
          headers: ["Code", "Player", "Flat", "Role", "Status", "Price (₹)"],
          rows: t.players.map((p) => [
            p.playerCode,
            p.isCaptain ? `${p.name} (C)` : p.name,
            `${p.wing}-${p.flatNo}`,
            p.role,
            p.auctionStatus,
            p.soldPrice ?? 0,
          ]),
        })),
      ]
    );
  };

  const handleExportExcel = () => {
    exportToExcel(
      {
        societyName: config?.societyName,
        tournamentName: config?.tournamentName,
        title: "Teams & Squads",
        generatedByTag: activeMember ? `${activeMember.tagCode} (${activeMember.name})` : "Public Viewer",
        filename: "teams-and-squads",
      },
      [
        {
          sheetName: "Teams Summary",
          headers: ["Team", "Short", "Owner", "Captain", "Squad Count", "Purse Total", "Purse Spent", "Purse Left"],
          rows: teams.map((t) => [
            t.name,
            t.shortName,
            t.ownerName,
            t.captainName,
            t.players.length,
            t.purseTotal,
            t.purseSpent,
            t.purseTotal - t.purseSpent,
          ]),
        },
        {
          sheetName: "All Squad Players",
          headers: ["Team", "Code", "Player", "Flat", "Role", "Captain", "Status", "Price"],
          rows: teams.flatMap((t) =>
            t.players.map((p) => [
              t.name,
              p.playerCode,
              p.name,
              `${p.wing}-${p.flatNo}`,
              p.role,
              p.isCaptain ? "Yes" : "No",
              p.auctionStatus,
              p.soldPrice ?? 0,
            ])
          ),
        },
      ]
    );
  };

  const unassignedPlayers = poolPlayers.filter((p) => !p.teamId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Teams & Squads</h2>
          <p className="text-xs text-slate-500">
            Add teams anytime, set auction purses, pre-assign captains/retained players, and inspect live squads.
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

      {/* Add Team & Direct Player Assign (Members Only) */}
      {activeMember && (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <form onSubmit={handleCreateTeam} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Shield className="h-4 w-4 text-emerald-600" />
            Add New Team
          </h3>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <input
              required
              placeholder="Team Name (e.g. Royal Strikers) *"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <input
                placeholder="Short (e.g. RS)"
                maxLength={5}
                value={form.shortName}
                onChange={(e) => setForm({ ...form, shortName: e.target.value.toUpperCase() })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="color"
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
                className="h-10 w-12 cursor-pointer rounded border border-slate-200 p-0.5"
              />
            </div>
            <input
              placeholder="Owner / Wing Sponsor"
              value={form.ownerName}
              onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              placeholder="Captain Name (optional)"
              value={form.captainName}
              onChange={(e) => setForm({ ...form, captainName: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="number"
              placeholder="Auction Purse (₹)"
              value={form.purseTotal}
              onChange={(e) => setForm({ ...form, purseTotal: Number(e.target.value) })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" /> Add Team
            </button>
          </div>
        </form>

        <form onSubmit={handleAssignPlayer} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <UserPlus className="h-4 w-4 text-blue-600" />
            Direct Assign / Retain Captain (Bypass Auction)
          </h3>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <select
              value={assignState.teamId}
              onChange={(e) => setAssignState({ ...assignState, teamId: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">Select Team...</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.shortName})
                </option>
              ))}
            </select>
            <select
              value={assignState.playerId}
              onChange={(e) => setAssignState({ ...assignState, playerId: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">Select Unassigned Player...</option>
              {unassignedPlayers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.playerCode})
                </option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              placeholder="Retention Price ₹ (0 if free)"
              value={assignState.price}
              onChange={(e) => setAssignState({ ...assignState, price: Number(e.target.value) })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={assignState.isCaptain}
                onChange={(e) => setAssignState({ ...assignState, isCaptain: e.target.checked })}
              />
              Mark as Captain / Icon
            </label>
            <button
              type="submit"
              className="col-span-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Assign to Squad
            </button>
          </div>
        </form>
      </div>
      )}

      {/* Team Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {teams.map((t) => {
          const remaining = t.purseTotal - t.purseSpent;
          return (
            <div key={t.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between px-4 py-3 text-white" style={{ backgroundColor: t.color }}>
                <div>
                  <div className="text-base font-bold">
                    {t.name} <span className="rounded bg-black/20 px-1.5 py-0.5 text-xs">{t.shortName}</span>
                  </div>
                  <div className="text-[11px] opacity-90">
                    {t.ownerName ? `Owner: ${t.ownerName}` : "Society Franchise"} {t.captainName ? `• C: ${t.captainName}` : ""}
                  </div>
                </div>
                {activeMember && (
                  <button
                    onClick={() => handleDeleteTeam(t.id)}
                    className="rounded p-1 hover:bg-black/20"
                    title="Delete Team"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 border-b border-slate-100 bg-slate-50 px-4 py-2 text-center text-xs">
                <div>
                  <div className="text-[10px] text-slate-500">Squad</div>
                  <div className="font-bold text-slate-900">{t.players.length}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Spent</div>
                  <div className="font-bold text-amber-700">₹{t.purseSpent}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Purse Left</div>
                  <div className="font-bold text-emerald-700">₹{remaining}</div>
                </div>
              </div>

              <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto px-4 py-2 text-xs">
                {t.players.length === 0 ? (
                  <div className="py-4 text-center text-slate-400">No players drafted yet</div>
                ) : (
                  t.players.map((p) => (
                    <div key={p.id} className="flex items-center justify-between py-2">
                      <div>
                        <div className="flex items-center gap-1 font-semibold text-slate-900">
                          {p.isCaptain && <Crown className="h-3.5 w-3.5 text-amber-500" />}
                          {p.name}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {p.role} • {p.wing}-{p.flatNo}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-700">₹{p.soldPrice ?? 0}</span>
                        {activeMember && (
                          <button
                            onClick={() => handleReleasePlayer(p.id)}
                            className="text-[10px] text-rose-500 hover:underline"
                          >
                            Release
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
        {teams.length === 0 && (
          <div className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            No teams added yet. Use the &quot;Add New Team&quot; form above whenever you&apos;re ready!
          </div>
        )}
      </div>
    </div>
  );
}
