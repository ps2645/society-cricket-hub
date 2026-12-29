"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useApp } from "./AppProvider";
import { exportToExcel, exportToPdf } from "@/lib/exportUtils";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Gavel,
  RefreshCw,
  Shuffle,
  Undo2,
  XCircle,
} from "lucide-react";

interface AuctionTeam {
  id: string;
  name: string;
  shortName: string;
  color: string;
  purseTotal: number;
  purseSpent: number;
  remainingPurse: number;
  squadCount: number;
  maxAllowedBid: number;
  isSquadFull: boolean;
}

interface AuctionPlayer {
  id: string;
  playerCode: string;
  name: string;
  wing: string;
  flatNo: string;
  role: string;
  basePrice: number;
  soldPrice?: number | null;
  auctionStatus: string;
  sectionId?: string | null;
  section?: { id: string; name: string } | null;
  team?: { name: string; shortName: string } | null;
}

interface AuctionData {
  state: {
    status: string;
    activeSectionId?: string | null;
    currentPlayerId?: string | null;
    currentBid: number;
    highestBidderTeamId?: string | null;
    gavelCall: string;
    roundNumber: number;
    bidHistory: { teamId: string; teamName: string; teamShort: string; amount: number; byTag: string }[];
  };
  nextIncrement: number;
  currentPlayer: AuctionPlayer | null;
  teams: AuctionTeam[];
  players: AuctionPlayer[];
  sections: { id: string; name: string }[];
}

export function AuctionTab() {
  const { config, activeMember, lastEvent } = useApp();
  const [data, setData] = useState<AuctionData | null>(null);
  const [selectedSection, setSelectedSection] = useState<string>("");
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>("");
  const [customBid, setCustomBid] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const loadAuction = useCallback(async () => {
    const res = await fetch("/api/auction", { cache: "no-store" });
    if (!res.ok) return;
    const json = await res.json();
    setData(json);
  }, []);

  useEffect(() => {
    loadAuction();
  }, [loadAuction]);

  useEffect(() => {
    if (lastEvent && ["auction", "team", "pool"].includes(lastEvent.topic)) {
      loadAuction();
    }
  }, [lastEvent, loadAuction]);

  const act = async (payload: Record<string, unknown>) => {
    setError(null);
    const res = await fetch("/api/auction", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Auction action failed");
    } else {
      loadAuction();
    }
  };

  const state = data?.state;
  const currentPlayer = data?.currentPlayer;
  const teams = data?.teams ?? [];
  const players = data?.players ?? [];
  const poolEligible = players.filter(
    (p) => p.auctionStatus === "POOL" && (!selectedSection || p.sectionId === selectedSection)
  );
  const unsoldPlayers = players.filter((p) => p.auctionStatus === "UNSOLD");
  const soldPlayers = players.filter((p) => p.auctionStatus === "SOLD");
  const highestTeam = teams.find((t) => t.id === state?.highestBidderTeamId);

  const handleExportPdf = () => {
    exportToPdf(
      {
        societyName: config?.societyName,
        tournamentName: config?.tournamentName,
        title: `Auction Results & Purse Ledger (Round ${state?.roundNumber ?? 1})`,
        generatedByTag: activeMember ? `${activeMember.tagCode} (${activeMember.name})` : "Public Viewer",
        filename: "auction-results-summary",
      },
      [
        {
          heading: "Team Purse Summary",
          headers: ["Team", "Squad Count", "Purse Total (₹)", "Spent (₹)", "Remaining (₹)", "Max Safe Bid (₹)"],
          rows: teams.map((t) => [t.name, t.squadCount, t.purseTotal, t.purseSpent, t.remainingPurse, t.maxAllowedBid]),
        },
        {
          heading: "Sold Players Log",
          headers: ["Code", "Player", "Role", "Section", "Base (₹)", "Sold Price (₹)", "Team"],
          rows: soldPlayers.map((p) => [
            p.playerCode,
            p.name,
            p.role,
            p.section?.name || "Pool",
            p.basePrice,
            p.soldPrice ?? 0,
            p.team?.name || "—",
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
        title: "Auction Hub Summary",
        generatedByTag: activeMember ? `${activeMember.tagCode} (${activeMember.name})` : "Public Viewer",
        filename: "auction-results-summary",
      },
      [
        {
          sheetName: "Team Budgets",
          headers: ["Team", "Short", "Squad Size", "Total Purse", "Spent", "Remaining", "Max Safe Bid"],
          rows: teams.map((t) => [t.name, t.shortName, t.squadCount, t.purseTotal, t.purseSpent, t.remainingPurse, t.maxAllowedBid]),
        },
        {
          sheetName: "Auction Results",
          headers: ["Code", "Name", "Flat", "Role", "Section", "Status", "Base Price", "Sold Price", "Team"],
          rows: players.map((p) => [
            p.playerCode,
            p.name,
            `${p.wing}-${p.flatNo}`,
            p.role,
            p.section?.name || "Pool",
            p.auctionStatus,
            p.basePrice,
            p.soldPrice ?? 0,
            p.team?.name || "",
          ]),
        },
      ]
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Auction Hub (Manual Gavel & Live Projector View)</h2>
          <p className="text-xs text-slate-500">
            Round {state?.roundNumber ?? 1} • {poolEligible.length} in Pool • {soldPlayers.length} Sold • {unsoldPlayers.length} Unsold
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

      {/* Live Projector / Big-Screen Stage (Visible to Normal Viewers & Members) */}
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 p-6 text-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
            <Gavel className="h-3.5 w-3.5 text-amber-400" />
            MANUAL GAVEL AUCTION • {state?.status ?? "IDLE"}
          </span>
          <span
            className={`rounded-full px-3 py-1 text-xs font-extrabold tracking-wider ${
              state?.gavelCall === "SOLD"
                ? "bg-emerald-500 text-slate-950"
                : state?.gavelCall === "UNSOLD"
                ? "bg-rose-500 text-white"
                : state?.gavelCall === "GOING_TWICE"
                ? "bg-amber-400 text-slate-950"
                : state?.gavelCall === "GOING_ONCE"
                ? "bg-amber-200 text-slate-950"
                : "bg-white/15 text-white"
            }`}
          >
            {state?.gavelCall?.replace("_", " ") ?? "OPEN"}
          </span>
        </div>

        {currentPlayer ? (
          <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="md:col-span-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                {currentPlayer.section?.name || "Open Pool"} • {currentPlayer.playerCode}
              </div>
              <h3 className="mt-1 text-3xl font-extrabold tracking-tight">{currentPlayer.name}</h3>
              <div className="mt-2 flex flex-wrap gap-2 text-xs">
                <span className="rounded-md bg-white/10 px-2.5 py-1">{currentPlayer.role}</span>
                <span className="rounded-md bg-white/10 px-2.5 py-1">
                  Flat {currentPlayer.wing}-{currentPlayer.flatNo}
                </span>
                <span className="rounded-md bg-white/10 px-2.5 py-1">Base ₹{currentPlayer.basePrice}</span>
              </div>

              <div className="mt-6 flex flex-wrap items-end gap-6">
                <div>
                  <div className="text-xs uppercase text-slate-300">Current Bid</div>
                  <div className="text-4xl font-black text-amber-400">₹{state?.currentBid ?? 0}</div>
                </div>
                {highestTeam ? (
                  <div
                    className="rounded-xl px-4 py-2 text-white shadow"
                    style={{ backgroundColor: highestTeam.color }}
                  >
                    <div className="text-[10px] uppercase opacity-90">Highest Bidder</div>
                    <div className="text-lg font-extrabold">
                      {highestTeam.name} ({highestTeam.shortName})
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-white/20 px-4 py-2 text-xs text-slate-300">
                    Waiting for opening bid at ₹{currentPlayer.basePrice}
                  </div>
                )}
              </div>
            </div>

            {/* Live Bid Feed for current lot */}
            <div className="rounded-xl bg-black/30 p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-300">Live Bid Tape</div>
              <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto text-xs">
                {(state?.bidHistory ?? []).length === 0 ? (
                  <div className="text-slate-400">No bids placed yet for this lot.</div>
                ) : (
                  state?.bidHistory.map((b, idx) => (
                    <div key={idx} className="flex items-center justify-between rounded bg-white/10 px-2.5 py-1.5">
                      <span className="font-bold">{b.teamShort}</span>
                      <span className="font-bold text-amber-300">₹{b.amount}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="py-10 text-center text-slate-300">
            No player on the auction block yet. Auctioneer can draw a player below!
          </div>
        )}
      </div>

      {/* Member Auctioneer Controls */}
      {activeMember ? (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              Auctioneer Manual Gavel Console ({activeMember.tagCode} • {activeMember.name})
            </h3>
            {unsoldPlayers.length > 0 && (
              <button
                onClick={() => act({ action: "reset_unsold_round" })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-200"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Re-Auction Unsold ({unsoldPlayers.length})
              </button>
            )}
          </div>

          {error && <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</div>}

          {/* Pick Next Player */}
          <div className="grid grid-cols-1 gap-3 border-b border-slate-100 pb-4 md:grid-cols-4">
            <select
              value={selectedSection}
              onChange={(e) => setSelectedSection(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            >
              <option value="">All Pool Sections</option>
              {(data?.sections ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={selectedPlayerId}
              onChange={(e) => setSelectedPlayerId(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            >
              <option value="">Pick Specific Player ({poolEligible.length} eligible)...</option>
              {poolEligible.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.playerCode}) • Base ₹{p.basePrice}
                </option>
              ))}
            </select>
            <button
              onClick={() => selectedPlayerId && act({ action: "start_lot", playerId: selectedPlayerId })}
              disabled={!selectedPlayerId}
              className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-40"
            >
              Put Selected on Block
            </button>
            <button
              onClick={() => act({ action: "start_lot", random: true, sectionId: selectedSection || null })}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Shuffle className="h-3.5 w-3.5" /> Draw Random Player
            </button>
          </div>

          {/* Team Bid Buttons */}
          {currentPlayer && state?.gavelCall !== "SOLD" && state?.gavelCall !== "UNSOLD" && (
            <>
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span>
                    Tap a team to bid (Next increment: <b>+₹{data?.nextIncrement ?? 50}</b>)
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      placeholder="Custom bid ₹ (optional)"
                      value={customBid}
                      onChange={(e) => setCustomBid(e.target.value)}
                      className="w-36 rounded border border-slate-200 px-2 py-1 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                  {teams.map((t) => (
                    <button
                      key={t.id}
                      disabled={t.isSquadFull}
                      onClick={() => {
                        act({
                          action: "place_bid",
                          teamId: t.id,
                          ...(customBid ? { customAmount: Number(customBid) } : {}),
                        });
                        setCustomBid("");
                      }}
                      className="rounded-xl border border-slate-200 p-3 text-left transition hover:border-emerald-500 hover:bg-emerald-50/40 disabled:opacity-40"
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className="rounded px-2 py-0.5 text-xs font-bold text-white"
                          style={{ backgroundColor: t.color }}
                        >
                          {t.shortName}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500">Squad: {t.squadCount}</span>
                      </div>
                      <div className="mt-1.5 truncate text-xs font-bold text-slate-900">{t.name}</div>
                      <div className="text-[11px] text-emerald-700">
                        Purse: ₹{t.remainingPurse} • Max Bid: ₹{t.maxAllowedBid}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Manual Gavel Action Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => act({ action: "undo_bid" })}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Undo2 className="h-3.5 w-3.5" /> Undo Bid
                  </button>
                  <button
                    onClick={() => act({ action: "set_gavel", gavelCall: "GOING_ONCE" })}
                    className="rounded-lg bg-amber-100 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-200"
                  >
                    Going Once
                  </button>
                  <button
                    onClick={() => act({ action: "set_gavel", gavelCall: "GOING_TWICE" })}
                    className="rounded-lg bg-amber-300 px-3 py-2 text-xs font-bold text-amber-950 hover:bg-amber-400"
                  >
                    Going Twice
                  </button>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => act({ action: "mark_unsold" })}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
                  >
                    <XCircle className="h-3.5 w-3.5" /> UNSOLD
                  </button>
                  <button
                    onClick={() => act({ action: "mark_sold" })}
                    disabled={!state?.highestBidderTeamId}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-40"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> SOLD!
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-900">
          Viewing Auction Hub in <b>Normal Viewer Profile</b>. Sign in with a Member Tag to operate the manual gavel.
        </div>
      )}

      {/* Team Purse & Squad Tracker */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {teams.map((t) => (
          <div key={t.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="rounded px-2 py-0.5 text-xs font-bold text-white" style={{ backgroundColor: t.color }}>
                {t.shortName}
              </span>
              <span className="text-xs font-semibold text-slate-600">{t.squadCount} Players</span>
            </div>
            <div className="mt-1.5 font-bold text-slate-900">{t.name}</div>
            <div className="mt-1 text-xs text-slate-600">
              Remaining: <b className="text-emerald-700">₹{t.remainingPurse}</b> / ₹{t.purseTotal}
            </div>
            <div className="text-[11px] text-slate-500">Max Safe Bid: ₹{t.maxAllowedBid}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
