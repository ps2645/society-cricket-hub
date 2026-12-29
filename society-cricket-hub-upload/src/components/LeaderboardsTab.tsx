"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useApp } from "./AppProvider";
import { exportToExcel, exportToPdf } from "@/lib/exportUtils";
import { formatOvers } from "@/lib/rules";
import { Award, Download, FileSpreadsheet, Flame, Medal, Trophy } from "lucide-react";

interface Standing {
  teamId: string;
  teamName: string;
  shortName: string;
  color: string;
  played: number;
  won: number;
  lost: number;
  tied: number;
  nr: number;
  points: number;
  nrr: number;
}

interface PlayerLeaderboardRow {
  playerId: string;
  name: string;
  playerCode: string;
  teamShort: string;
  matchesCount: number;
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  highestScore: number;
  strikeRate: number;
  wickets: number;
  ballsBowled: number;
  runsConceded: number;
  economy: number;
  mvpPoints: number;
}

export function LeaderboardsTab() {
  const { config, activeMember, lastEvent } = useApp();
  const [pointsTable, setPointsTable] = useState<Standing[]>([]);
  const [leaderboards, setLeaderboards] = useState<{
    orangeCap: PlayerLeaderboardRow[];
    purpleCap: PlayerLeaderboardRow[];
    mvp: PlayerLeaderboardRow[];
    sixes: PlayerLeaderboardRow[];
  }>({ orangeCap: [], purpleCap: [], mvp: [], sixes: [] });

  const loadData = useCallback(async () => {
    const res = await fetch("/api/matches", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setPointsTable(data.pointsTable ?? []);
    if (data.leaderboards) setLeaderboards(data.leaderboards);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (lastEvent && ["match", "team", "rules"].includes(lastEvent.topic)) {
      loadData();
    }
  }, [lastEvent, loadData]);

  const handleExportPdf = () => {
    exportToPdf(
      {
        societyName: config?.societyName,
        tournamentName: config?.tournamentName,
        title: "Tournament Standings (NRR) & Player Leaderboards",
        generatedByTag: activeMember ? `${activeMember.tagCode} (${activeMember.name})` : "Public Viewer",
        filename: "tournament-standings-leaderboards",
      },
      [
        {
          heading: "Points Table",
          headers: ["Pos", "Team", "P", "W", "L", "T", "NR", "Pts", "NRR"],
          rows: pointsTable.map((s, idx) => [
            idx + 1,
            `${s.teamName} (${s.shortName})`,
            s.played,
            s.won,
            s.lost,
            s.tied,
            s.nr,
            s.points,
            s.nrr >= 0 ? `+${s.nrr.toFixed(3)}` : s.nrr.toFixed(3),
          ]),
        },
        {
          heading: "Orange Cap (Top Run Scorers)",
          headers: ["Player", "Team", "M", "Runs", "HS", "4s", "6s", "SR"],
          rows: leaderboards.orangeCap.slice(0, 15).map((p) => [
            p.name,
            p.teamShort,
            p.matchesCount,
            p.runs,
            p.highestScore,
            p.fours,
            p.sixes,
            p.strikeRate,
          ]),
        },
        {
          heading: "Purple Cap (Top Wicket Takers)",
          headers: ["Player", "Team", "M", "Overs", "Wkts", "Runs", "Econ"],
          rows: leaderboards.purpleCap.slice(0, 15).map((p) => [
            p.name,
            p.teamShort,
            p.matchesCount,
            formatOvers(p.ballsBowled),
            p.wickets,
            p.runsConceded,
            p.economy,
          ]),
        },
        {
          heading: "MVP Rankings",
          headers: ["Rank", "Player", "Team", "Runs", "Wkts", "MVP Pts"],
          rows: leaderboards.mvp.slice(0, 15).map((p, i) => [
            i + 1,
            p.name,
            p.teamShort,
            p.runs,
            p.wickets,
            p.mvpPoints,
          ]),
        },
      ]
    );
  };

  const handleExportExcel = () => {
    exportToExcel(
      {
        societyName: config?.societyName,
        tournamentName: config?.tournamentName,
        title: "Standings & Leaderboards",
        generatedByTag: activeMember ? `${activeMember.tagCode} (${activeMember.name})` : "Public Viewer",
        filename: "tournament-standings-leaderboards",
      },
      [
        {
          sheetName: "Points Table",
          headers: ["Pos", "Team", "Short", "Played", "Won", "Lost", "Tied", "NR", "Points", "NRR"],
          rows: pointsTable.map((s, idx) => [idx + 1, s.teamName, s.shortName, s.played, s.won, s.lost, s.tied, s.nr, s.points, s.nrr]),
        },
        {
          sheetName: "MVP & Stats",
          headers: ["Player", "Code", "Team", "Matches", "Runs", "Balls", "4s", "6s", "SR", "Wickets", "Overs", "Econ", "MVP Pts"],
          rows: leaderboards.mvp.map((p) => [
            p.name,
            p.playerCode,
            p.teamShort,
            p.matchesCount,
            p.runs,
            p.ballsFaced,
            p.fours,
            p.sixes,
            p.strikeRate,
            p.wickets,
            formatOvers(p.ballsBowled),
            p.economy,
            p.mvpPoints,
          ]),
        },
      ]
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Points Table & Tournament Leaderboards</h2>
          <p className="text-xs text-slate-500">
            Live Net Run Rate (NRR), Orange Cap, Purple Cap, Super Sixes & MVP Impact Rankings.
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

      {/* Points Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-4 py-3 text-sm font-bold text-slate-900">
          League Standings (Sorted by Points, then NRR)
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-3 py-2.5">#</th>
              <th className="px-3 py-2.5">Team</th>
              <th className="px-3 py-2.5 text-right">P</th>
              <th className="px-3 py-2.5 text-right">W</th>
              <th className="px-3 py-2.5 text-right">L</th>
              <th className="px-3 py-2.5 text-right">T</th>
              <th className="px-3 py-2.5 text-right">NR</th>
              <th className="px-3 py-2.5 text-right">Pts</th>
              <th className="px-3 py-2.5 text-right">NRR</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pointsTable.map((s, idx) => (
              <tr key={s.teamId} className="hover:bg-slate-50">
                <td className="px-3 py-2.5 font-bold text-slate-500">{idx + 1}</td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-2 font-bold text-slate-900">
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: s.color }} />
                    {s.teamName} <span className="text-slate-400">({s.shortName})</span>
                  </div>
                </td>
                <td className="px-3 py-2.5 text-right">{s.played}</td>
                <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">{s.won}</td>
                <td className="px-3 py-2.5 text-right text-rose-600">{s.lost}</td>
                <td className="px-3 py-2.5 text-right">{s.tied}</td>
                <td className="px-3 py-2.5 text-right">{s.nr}</td>
                <td className="px-3 py-2.5 text-right font-black text-slate-900">{s.points}</td>
                <td className="px-3 py-2.5 text-right font-mono font-semibold">
                  {s.nrr >= 0 ? `+${s.nrr.toFixed(3)}` : s.nrr.toFixed(3)}
                </td>
              </tr>
            ))}
            {pointsTable.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                  Add teams and complete league matches to populate the Points Table.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Caps & MVP Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Orange Cap */}
        <div className="rounded-xl border border-orange-200 bg-white p-4 shadow-sm">
          <h3 className="flex items-center gap-2 text-sm font-bold text-orange-700">
            <Flame className="h-4 w-4" /> Orange Cap (Most Runs)
          </h3>
          <div className="mt-3 space-y-2 text-xs">
            {leaderboards.orangeCap.slice(0, 8).map((p, i) => (
              <div key={p.playerId} className="flex items-center justify-between rounded-lg bg-orange-50/50 px-3 py-2">
                <div>
                  <span className="font-bold text-slate-900">
                    {i + 1}. {p.name}
                  </span>{" "}
                  <span className="text-slate-500">({p.teamShort})</span>
                  <div className="text-[10px] text-slate-500">
                    {p.ballsFaced}b • 4s:{p.fours} • 6s:{p.sixes} • SR {p.strikeRate}
                  </div>
                </div>
                <div className="text-base font-black text-orange-700">{p.runs}</div>
              </div>
            ))}
            {leaderboards.orangeCap.length === 0 && <div className="text-slate-400">No batting stats yet.</div>}
          </div>
        </div>

        {/* Purple Cap */}
        <div className="rounded-xl border border-purple-200 bg-white p-4 shadow-sm">
          <h3 className="flex items-center gap-2 text-sm font-bold text-purple-700">
            <Trophy className="h-4 w-4" /> Purple Cap (Most Wickets)
          </h3>
          <div className="mt-3 space-y-2 text-xs">
            {leaderboards.purpleCap.slice(0, 8).map((p, i) => (
              <div key={p.playerId} className="flex items-center justify-between rounded-lg bg-purple-50/50 px-3 py-2">
                <div>
                  <span className="font-bold text-slate-900">
                    {i + 1}. {p.name}
                  </span>{" "}
                  <span className="text-slate-500">({p.teamShort})</span>
                  <div className="text-[10px] text-slate-500">
                    {formatOvers(p.ballsBowled)} ov • {p.runsConceded} runs • Econ {p.economy}
                  </div>
                </div>
                <div className="text-base font-black text-purple-700">{p.wickets}W</div>
              </div>
            ))}
            {leaderboards.purpleCap.length === 0 && <div className="text-slate-400">No bowling stats yet.</div>}
          </div>
        </div>

        {/* MVP Leaderboard */}
        <div className="rounded-xl border border-emerald-200 bg-white p-4 shadow-sm">
          <h3 className="flex items-center gap-2 text-sm font-bold text-emerald-700">
            <Medal className="h-4 w-4" /> MVP Impact Leaderboard
          </h3>
          <div className="mt-3 space-y-2 text-xs">
            {leaderboards.mvp.slice(0, 8).map((p, i) => (
              <div key={p.playerId} className="flex items-center justify-between rounded-lg bg-emerald-50/50 px-3 py-2">
                <div>
                  <span className="font-bold text-slate-900">
                    {i + 1}. {p.name}
                  </span>{" "}
                  <span className="text-slate-500">({p.teamShort})</span>
                  <div className="text-[10px] text-slate-500">
                    {p.runs}r • {p.wickets}w • {p.sixes} sixes
                  </div>
                </div>
                <div className="flex items-center gap-1 text-sm font-black text-emerald-700">
                  <Award className="h-3.5 w-3.5" /> {p.mvpPoints}
                </div>
              </div>
            ))}
            {leaderboards.mvp.length === 0 && <div className="text-slate-400">Score balls to compute MVP points.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
