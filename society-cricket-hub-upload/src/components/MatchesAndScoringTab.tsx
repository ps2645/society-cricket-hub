"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useApp } from "./AppProvider";
import { exportToExcel, exportToPdf } from "@/lib/exportUtils";
import { formatOvers } from "@/lib/rules";
import {
  ArrowLeftRight,
  CalendarPlus,
  Download,
  FileSpreadsheet,
  Play,
  Trophy,
  Undo2,
  Zap,
} from "lucide-react";

interface TeamMin {
  id: string;
  name: string;
  shortName: string;
  color: string;
}

interface MatchSummary {
  id: string;
  matchNumber: number;
  title: string;
  stage: string;
  ground: string;
  status: string;
  oversPerInnings: number;
  maxOversPerBowler: number;
  teamAId: string;
  teamBId: string;
  teamA: TeamMin | null;
  teamB: TeamMin | null;
  resultSummary: string;
  innings: { inningsNumber: number; battingTeamId: string; totalRuns: number; wickets: number; legalBalls: number }[];
}

interface PlayerMin {
  id: string;
  name: string;
  playerCode: string;
  role: string;
}

interface MatchDetailPayload {
  match: MatchSummary & {
    tossWinnerId?: string | null;
    tossDecision?: string | null;
    currentInnings: number;
    battingTeamId?: string | null;
    bowlingTeamId?: string | null;
    strikerId?: string | null;
    nonStrikerId?: string | null;
    currentBowlerId?: string | null;
    winnerTeamId?: string | null;
    manOfTheMatchId?: string | null;
    scorerTag: string;
  };
  teamA: TeamMin | null;
  teamB: TeamMin | null;
  teamAPlayers: PlayerMin[];
  teamBPlayers: PlayerMin[];
  rules: { wideRuns: number; noBallRuns: number; lbwEnabled: boolean; wallRunsEnabled: boolean; wallRunsValue: number };
  inningsDetails: {
    id: string;
    inningsNumber: number;
    battingTeamId: string;
    bowlingTeamId: string;
    totalRuns: number;
    wickets: number;
    legalBalls: number;
    oversText: string;
    extrasWide: number;
    extrasNoBall: number;
    extrasByes: number;
    extrasLegByes: number;
    extrasPenalty: number;
    targetRuns?: number | null;
    isCompleted: boolean;
    battingCard: {
      playerId: string;
      name: string;
      runs: number;
      balls: number;
      fours: number;
      sixes: number;
      isOut: boolean;
      dismissalText: string;
    }[];
    bowlingCard: {
      playerId: string;
      name: string;
      legalBalls: number;
      runs: number;
      wickets: number;
      wides: number;
      noBalls: number;
    }[];
    fallOfWickets: { wicketNo: number; score: number; over: string; batterName: string }[];
    overSummary: { over: number; runs: number; wickets: number; cumulative: number }[];
    recentBalls: { id: string; runsBat: number; extraType: string; totalBallRuns: number; isWicket: boolean; commentary: string }[];
  }[];
}

export function MatchesAndScoringTab() {
  const { config, activeMember, lastEvent } = useApp();
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [teams, setTeams] = useState<TeamMin[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [detail, setDetail] = useState<MatchDetailPayload | null>(null);

  // Schedule form
  const [schedForm, setSchedForm] = useState({
    teamAId: "",
    teamBId: "",
    stage: "LEAGUE",
    ground: "Society Turf",
    oversPerInnings: config?.rules?.oversPerInnings ?? 6,
  });

  // Toss & Openers form
  const [tossForm, setTossForm] = useState({
    tossWinnerId: "",
    tossDecision: "BAT",
    strikerId: "",
    nonStrikerId: "",
    bowlerId: "",
  });

  // Wicket & Extra scoring states
  const [wicketMode, setWicketMode] = useState(false);
  const [wicketForm, setWicketForm] = useState({
    wicketType: "BOWLED",
    fielderId: "",
    runsBat: 0,
    extraType: "NONE",
    extraRuns: 0,
  });
  const [extraMenu, setExtraMenu] = useState<"NONE" | "WIDE" | "NO_BALL" | "BYE" | "LEG_BYE">("NONE");
  const [motmId, setMotmId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const loadMatches = useCallback(async () => {
    const [mRes, tRes] = await Promise.all([
      fetch("/api/matches", { cache: "no-store" }),
      fetch("/api/teams", { cache: "no-store" }),
    ]);
    if (mRes.ok) {
      const md = await mRes.json();
      setMatches(md.matches ?? []);
      if (!selectedMatchId && md.matches?.length > 0) {
        const liveOrFirst = md.matches.find((m: MatchSummary) => m.status === "LIVE") || md.matches[0];
        setSelectedMatchId(liveOrFirst.id);
      }
    }
    if (tRes.ok) {
      const td = await tRes.json();
      setTeams(td.teams ?? []);
    }
  }, [selectedMatchId]);

  const loadDetail = useCallback(async (id: string) => {
    const res = await fetch(`/api/matches/${id}/score`, { cache: "no-store" });
    if (res.ok) {
      const d = (await res.json()) as MatchDetailPayload;
      setDetail(d);
      if (!tossForm.tossWinnerId && d.teamA) {
        setTossForm((f) => ({ ...f, tossWinnerId: d.teamA!.id }));
      }
    }
  }, [tossForm.tossWinnerId]);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  useEffect(() => {
    if (selectedMatchId) loadDetail(selectedMatchId);
  }, [selectedMatchId, loadDetail]);

  useEffect(() => {
    if (lastEvent && ["match", "team"].includes(lastEvent.topic)) {
      loadMatches();
      if (selectedMatchId) loadDetail(selectedMatchId);
    }
  }, [lastEvent, selectedMatchId, loadMatches, loadDetail]);

  const handleScheduleMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/matches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(schedForm),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error || "Failed to create match");
    else {
      loadMatches();
      setSelectedMatchId(data.match.id);
    }
  };

  const handleGenerateRoundRobin = async () => {
    setError(null);
    const res = await fetch("/api/matches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "generate_round_robin" }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error || "Failed to generate fixtures");
    else loadMatches();
  };

  const scoreAct = async (payload: Record<string, unknown>) => {
    if (!selectedMatchId) return;
    setError(null);
    const res = await fetch(`/api/matches/${selectedMatchId}/score`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error || "Scoring action failed");
    else {
      setDetail(data);
      loadMatches();
    }
  };

  const currentInn = detail?.inningsDetails.find((i) => i.inningsNumber === detail.match.currentInnings);
  const battingPlayers =
    detail?.match.battingTeamId === detail?.teamA?.id
      ? detail?.teamAPlayers ?? []
      : detail?.teamBPlayers ?? [];
  const bowlingPlayers =
    detail?.match.bowlingTeamId === detail?.teamA?.id
      ? detail?.teamAPlayers ?? []
      : detail?.teamBPlayers ?? [];

  const tossBatPlayers =
    (tossForm.tossDecision === "BAT" ? tossForm.tossWinnerId : tossForm.tossWinnerId === detail?.teamA?.id ? detail?.teamB?.id : detail?.teamA?.id) ===
    detail?.teamA?.id
      ? detail?.teamAPlayers ?? []
      : detail?.teamBPlayers ?? [];
  const tossBowlPlayers =
    tossBatPlayers === detail?.teamAPlayers ? detail?.teamBPlayers ?? [] : detail?.teamAPlayers ?? [];

  const exportSchedulePdf = () => {
    exportToPdf(
      {
        societyName: config?.societyName,
        tournamentName: config?.tournamentName,
        title: "Tournament Fixtures & Results",
        generatedByTag: activeMember ? `${activeMember.tagCode} (${activeMember.name})` : "Public Viewer",
        filename: "tournament-fixtures",
      },
      [
        {
          headers: ["#", "Match", "Stage", "Ground", "Overs", "Status", "Result"],
          rows: matches.map((m) => [
            m.matchNumber,
            m.title,
            m.stage,
            m.ground,
            m.oversPerInnings,
            m.status,
            m.resultSummary || "—",
          ]),
        },
      ],
      true
    );
  };

  const exportMatchScorecardPdf = () => {
    if (!detail) return;
    exportToPdf(
      {
        societyName: config?.societyName,
        tournamentName: config?.tournamentName,
        title: `Official Scorecard: ${detail.match.title}`,
        subtitle: detail.match.resultSummary || `Status: ${detail.match.status} • Overs: ${detail.match.oversPerInnings}`,
        generatedByTag: activeMember ? `${activeMember.tagCode} (${activeMember.name})` : "Public Viewer",
        filename: `scorecard-match-${detail.match.matchNumber}`,
      },
      detail.inningsDetails.flatMap((inn) => {
        const batTeamName = inn.battingTeamId === detail.teamA?.id ? detail.teamA?.name : detail.teamB?.name;
        return [
          {
            heading: `Innings ${inn.inningsNumber}: ${batTeamName} — ${inn.totalRuns}/${inn.wickets} (${inn.oversText} ov)`,
            headers: ["Batter", "Dismissal", "R", "B", "4s", "6s", "SR"],
            rows: inn.battingCard.map((b) => [
              b.name,
              b.dismissalText,
              b.runs,
              b.balls,
              b.fours,
              b.sixes,
              b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : "0.0",
            ]),
          },
          {
            heading: `Bowling (${batTeamName} Innings)`,
            headers: ["Bowler", "O", "R", "W", "Econ", "WD", "NB"],
            rows: inn.bowlingCard.map((bw) => [
              bw.name,
              formatOvers(bw.legalBalls),
              bw.runs,
              bw.wickets,
              bw.legalBalls > 0 ? (bw.runs / (bw.legalBalls / 6)).toFixed(2) : "0.00",
              bw.wides,
              bw.noBalls,
            ]),
          },
        ];
      })
    );
  };

  const exportMatchScorecardExcel = () => {
    if (!detail) return;
    exportToExcel(
      {
        societyName: config?.societyName,
        tournamentName: config?.tournamentName,
        title: detail.match.title,
        generatedByTag: activeMember ? `${activeMember.tagCode} (${activeMember.name})` : "Public Viewer",
        filename: `scorecard-match-${detail.match.matchNumber}`,
      },
      detail.inningsDetails.map((inn) => ({
        sheetName: `Innings ${inn.inningsNumber} Batting`,
        headers: ["Batter", "Dismissal", "Runs", "Balls", "4s", "6s"],
        rows: inn.battingCard.map((b) => [b.name, b.dismissalText, b.runs, b.balls, b.fours, b.sixes]),
      }))
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Match Center & Live Scoring (CricHeroes Style)</h2>
          <p className="text-xs text-slate-500">
            Schedule fixtures, run fast ball-by-ball scoring with Undo & Swap Strike, and view live analytics.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={exportSchedulePdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-rose-600" /> Fixtures PDF
          </button>
          {detail && (
            <>
              <button
                onClick={exportMatchScorecardPdf}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5 text-rose-600" /> Scorecard PDF
              </button>
              <button
                onClick={exportMatchScorecardExcel}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Scorecard Excel
              </button>
            </>
          )}
        </div>
      </div>

      {error && <div className="rounded-lg bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">{error}</div>}

      {/* Member Match Scheduler */}
      {activeMember && (
        <form onSubmit={handleScheduleMatch} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <CalendarPlus className="h-4 w-4 text-emerald-600" />
              Schedule Match / Generate Round-Robin
            </h3>
            <button
              type="button"
              onClick={handleGenerateRoundRobin}
              className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900"
            >
              Auto-Generate League Fixtures
            </button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5 md:grid-cols-6">
            <select
              required
              value={schedForm.teamAId}
              onChange={(e) => setSchedForm({ ...schedForm, teamAId: e.target.value })}
              className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
            >
              <option value="">Team A...</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <select
              required
              value={schedForm.teamBId}
              onChange={(e) => setSchedForm({ ...schedForm, teamBId: e.target.value })}
              className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
            >
              <option value="">Team B...</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <select
              value={schedForm.stage}
              onChange={(e) => setSchedForm({ ...schedForm, stage: e.target.value })}
              className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
            >
              <option value="LEAGUE">League</option>
              <option value="QUARTERFINAL">Quarterfinal</option>
              <option value="SEMIFINAL">Semifinal</option>
              <option value="FINAL">Final</option>
              <option value="FRIENDLY">Friendly</option>
            </select>
            <input
              placeholder="Ground"
              value={schedForm.ground}
              onChange={(e) => setSchedForm({ ...schedForm, ground: e.target.value })}
              className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
            />
            <input
              type="number"
              min={1}
              max={50}
              value={schedForm.oversPerInnings}
              onChange={(e) => setSchedForm({ ...schedForm, oversPerInnings: Number(e.target.value) })}
              placeholder="Overs"
              className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
            />
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              + Add Match
            </button>
          </div>
        </form>
      )}

      {/* Matches Selector Strip */}
      <div className="flex gap-2.5 overflow-x-auto pb-1">
        {matches.map((m) => {
          const isSel = selectedMatchId === m.id;
          return (
            <button
              key={m.id}
              onClick={() => setSelectedMatchId(m.id)}
              className={`min-w-[220px] shrink-0 rounded-xl border p-3 text-left transition ${
                isSel ? "border-emerald-600 bg-emerald-50/70 shadow-sm" : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-bold">
                <span className="text-slate-500">
                  M{m.matchNumber} • {m.stage}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 ${
                    m.status === "LIVE"
                      ? "bg-rose-600 text-white"
                      : m.status === "COMPLETED"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {m.status}
                </span>
              </div>
              <div className="mt-1.5 text-xs font-bold text-slate-900">
                {m.teamA?.shortName ?? "T1"} vs {m.teamB?.shortName ?? "T2"}
              </div>
              <div className="mt-1 text-[11px] text-slate-600">
                {m.innings.length > 0
                  ? m.innings
                      .map((i) => `${i.totalRuns}/${i.wickets} (${formatOvers(i.legalBalls)})`)
                      .join(" • ")
                  : `${m.oversPerInnings} overs • ${m.ground}`}
              </div>
              {m.resultSummary && <div className="mt-1 truncate text-[10px] font-semibold text-emerald-700">{m.resultSummary}</div>}
            </button>
          );
        })}
        {matches.length === 0 && (
          <div className="w-full rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            No matches scheduled yet. Add teams first, then schedule or auto-generate fixtures above!
          </div>
        )}
      </div>

      {/* Selected Match Live Center + Scorer */}
      {detail && (
        <div className="space-y-5">
          {/* Live Scoreboard Hero */}
          <div className="rounded-2xl bg-slate-900 p-5 text-white shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span>
                {detail.match.title} • {detail.match.stage} • {detail.match.ground}
              </span>
              <span className="rounded bg-white/10 px-2 py-0.5 font-semibold">
                {detail.match.status} {detail.match.scorerTag ? `• Scorer: ${detail.match.scorerTag}` : ""}
              </span>
            </div>

            {currentInn ? (
              <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-emerald-300">
                    {currentInn.battingTeamId === detail.teamA?.id ? detail.teamA?.name : detail.teamB?.name} (Innings{" "}
                    {currentInn.inningsNumber})
                  </div>
                  <div className="mt-1 flex items-baseline gap-3">
                    <span className="text-4xl font-black">
                      {currentInn.totalRuns}/{currentInn.wickets}
                    </span>
                    <span className="text-lg font-semibold text-slate-300">
                      ({currentInn.oversText} / {detail.match.oversPerInnings} ov)
                    </span>
                  </div>
                  {currentInn.targetRuns && (
                    <div className="mt-1 text-xs font-semibold text-amber-300">
                      Target: {currentInn.targetRuns} • Need{" "}
                      {Math.max(0, currentInn.targetRuns - currentInn.totalRuns)} runs in{" "}
                      {Math.max(0, detail.match.oversPerInnings * 6 - currentInn.legalBalls)} balls
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {currentInn.recentBalls.slice(0, 12).map((b) => (
                    <span
                      key={b.id}
                      title={b.commentary}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${
                        b.isWicket
                          ? "bg-rose-600 text-white"
                          : b.runsBat === 6
                          ? "bg-amber-400 text-slate-950"
                          : b.runsBat === 4
                          ? "bg-emerald-500 text-slate-950"
                          : b.extraType !== "NONE"
                          ? "bg-blue-500 text-white"
                          : "bg-white/15 text-white"
                      }`}
                    >
                      {b.isWicket
                        ? "W"
                        : b.extraType === "WIDE"
                        ? `${b.totalBallRuns}wd`
                        : b.extraType === "NO_BALL"
                        ? `${b.totalBallRuns}nb`
                        : b.runsBat}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mt-3 text-sm text-slate-300">Match scheduled — ready for toss & opening batters.</div>
            )}

            {detail.match.resultSummary && (
              <div className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950">
                <Trophy className="h-4 w-4" /> {detail.match.resultSummary}
              </div>
            )}
          </div>

          {/* Member Scoring Console */}
          {activeMember && detail.match.status !== "COMPLETED" && (
            <div className="rounded-xl border border-emerald-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Zap className="h-4 w-4 text-emerald-600" />
                  Live Ball-by-Ball Scorer Console ({activeMember.tagCode})
                </h3>
                {detail.match.status === "LIVE" && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => scoreAct({ action: "swap_strike" })}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" /> Swap Strike
                    </button>
                    <button
                      onClick={() => scoreAct({ action: "undo_ball" })}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-200"
                    >
                      <Undo2 className="h-3.5 w-3.5" /> Undo Last Ball
                    </button>
                  </div>
                )}
              </div>

              {/* Phase 1: Toss & Openers */}
              {detail.match.status === "SCHEDULED" && (
                <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-6">
                  <select
                    value={tossForm.tossWinnerId}
                    onChange={(e) => setTossForm({ ...tossForm, tossWinnerId: e.target.value })}
                    className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                  >
                    <option value="">Toss Won By...</option>
                    {detail.teamA && <option value={detail.teamA.id}>{detail.teamA.name}</option>}
                    {detail.teamB && <option value={detail.teamB.id}>{detail.teamB.name}</option>}
                  </select>
                  <select
                    value={tossForm.tossDecision}
                    onChange={(e) => setTossForm({ ...tossForm, tossDecision: e.target.value })}
                    className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                  >
                    <option value="BAT">Elected to Bat</option>
                    <option value="BOWL">Elected to Bowl</option>
                  </select>
                  <select
                    value={tossForm.strikerId}
                    onChange={(e) => setTossForm({ ...tossForm, strikerId: e.target.value })}
                    className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                  >
                    <option value="">Opening Striker...</option>
                    {tossBatPlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={tossForm.nonStrikerId}
                    onChange={(e) => setTossForm({ ...tossForm, nonStrikerId: e.target.value })}
                    className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                  >
                    <option value="">Non-Striker...</option>
                    {tossBatPlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={tossForm.bowlerId}
                    onChange={(e) => setTossForm({ ...tossForm, bowlerId: e.target.value })}
                    className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                  >
                    <option value="">Opening Bowler...</option>
                    {tossBowlPlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => scoreAct({ action: "setup_toss_and_start", ...tossForm })}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <Play className="h-3.5 w-3.5" /> Start Match
                  </button>
                </div>
              )}

              {/* Phase 2: Innings Break */}
              {detail.match.status === "INNINGS_BREAK" && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-amber-50 p-4">
                  <div className="text-xs font-bold text-amber-900">
                    1st Innings Completed! Ready to start 2nd Innings chase.
                  </div>
                  <button
                    onClick={() => scoreAct({ action: "start_second_innings" })}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    Start 2nd Innings
                  </button>
                </div>
              )}

              {/* Phase 3: Active Live Scoring */}
              {detail.match.status === "LIVE" && (
                <div className="mt-4 space-y-4">
                  {/* Striker / Non-Striker / Bowler selectors */}
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <label className="block text-xs font-semibold text-slate-600">
                      Striker *
                      <select
                        value={detail.match.strikerId || ""}
                        onChange={(e) => scoreAct({ action: "set_players", strikerId: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-900"
                      >
                        <option value="">Select Striker...</option>
                        {battingPlayers.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block text-xs font-semibold text-slate-600">
                      Non-Striker
                      <select
                        value={detail.match.nonStrikerId || ""}
                        onChange={(e) => scoreAct({ action: "set_players", nonStrikerId: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-900"
                      >
                        <option value="">Select Non-Striker...</option>
                        {battingPlayers.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block text-xs font-semibold text-slate-600">
                      Current Bowler
                      <select
                        value={detail.match.currentBowlerId || ""}
                        onChange={(e) => scoreAct({ action: "set_players", bowlerId: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-900"
                      >
                        <option value="">Select Bowler...</option>
                        {bowlingPlayers.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {/* Run Buttons */}
                  <div>
                    <div className="mb-1.5 text-[11px] font-semibold text-slate-500">
                      1-Tap Runs (or toggle Extra / Wicket below)
                    </div>
                    <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                      {[0, 1, 2, 3, 4, 6].map((r) => (
                        <button
                          key={r}
                          onClick={() => {
                            if (extraMenu === "NONE") {
                              scoreAct({ action: "record_ball", runsBat: r, extraType: "NONE", extraRuns: 0 });
                            } else if (extraMenu === "WIDE") {
                              scoreAct({
                                action: "record_ball",
                                runsBat: 0,
                                extraType: "WIDE",
                                extraRuns: (detail.rules.wideRuns || 1) + r,
                              });
                              setExtraMenu("NONE");
                            } else if (extraMenu === "NO_BALL") {
                              scoreAct({
                                action: "record_ball",
                                runsBat: r,
                                extraType: "NO_BALL",
                                extraRuns: detail.rules.noBallRuns || 1,
                              });
                              setExtraMenu("NONE");
                            } else {
                              scoreAct({
                                action: "record_ball",
                                runsBat: 0,
                                extraType: extraMenu,
                                extraRuns: r,
                              });
                              setExtraMenu("NONE");
                            }
                          }}
                          className={`rounded-xl py-3 text-base font-black shadow-sm transition ${
                            r === 6
                              ? "bg-amber-400 text-slate-950 hover:bg-amber-300"
                              : r === 4
                              ? "bg-emerald-500 text-white hover:bg-emerald-600"
                              : "border border-slate-200 bg-slate-50 text-slate-900 hover:bg-slate-100"
                          }`}
                        >
                          {extraMenu !== "NONE" ? `${extraMenu}+${r}` : r === 0 ? "• (0)" : r}
                        </button>
                      ))}
                      <button
                        onClick={() => setExtraMenu(extraMenu === "WIDE" ? "NONE" : "WIDE")}
                        className={`rounded-xl py-3 text-xs font-bold ${
                          extraMenu === "WIDE" ? "bg-blue-600 text-white" : "bg-blue-50 text-blue-800"
                        }`}
                      >
                        WD
                      </button>
                      <button
                        onClick={() => setWicketMode(!wicketMode)}
                        className={`rounded-xl py-3 text-xs font-bold ${
                          wicketMode ? "bg-rose-700 text-white" : "bg-rose-600 text-white hover:bg-rose-700"
                        }`}
                      >
                        WICKET
                      </button>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-2">
                      {(["NO_BALL", "BYE", "LEG_BYE"] as const).map((ex) => (
                        <button
                          key={ex}
                          onClick={() => setExtraMenu(extraMenu === ex ? "NONE" : ex)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                            extraMenu === ex ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {ex.replace("_", " ")}
                        </button>
                      ))}
                      {detail.rules.wallRunsEnabled && (
                        <button
                          onClick={() =>
                            scoreAct({
                              action: "record_ball",
                              runsBat: detail.rules.wallRunsValue,
                              extraType: "NONE",
                              extraRuns: 0,
                            })
                          }
                          className="rounded-lg bg-purple-100 px-3 py-1.5 text-xs font-semibold text-purple-800"
                        >
                          +Wall Run ({detail.rules.wallRunsValue})
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Wicket Panel */}
                  {wicketMode && (
                    <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 md:grid-cols-5">
                      <select
                        value={wicketForm.wicketType}
                        onChange={(e) => setWicketForm({ ...wicketForm, wicketType: e.target.value })}
                        className="rounded border border-rose-200 bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="BOWLED">Bowled</option>
                        <option value="CAUGHT">Caught</option>
                        <option value="RUN_OUT">Run Out</option>
                        <option value="STUMPED">Stumped</option>
                        {detail.rules.lbwEnabled && <option value="LBW">LBW</option>}
                        <option value="HIT_WICKET">Hit Wicket</option>
                        <option value="RETIRED_OUT">Retired Out</option>
                      </select>
                      <select
                        value={wicketForm.fielderId}
                        onChange={(e) => setWicketForm({ ...wicketForm, fielderId: e.target.value })}
                        className="rounded border border-rose-200 bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="">Fielder (optional)...</option>
                        {bowlingPlayers.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={0}
                        placeholder="Runs completed"
                        value={wicketForm.runsBat}
                        onChange={(e) => setWicketForm({ ...wicketForm, runsBat: Number(e.target.value) })}
                        className="rounded border border-rose-200 bg-white px-2 py-1.5 text-xs"
                      />
                      <button
                        onClick={() => {
                          scoreAct({
                            action: "record_ball",
                            runsBat: wicketForm.runsBat,
                            extraType: wicketForm.extraType,
                            extraRuns: wicketForm.extraRuns,
                            isWicket: true,
                            wicketType: wicketForm.wicketType,
                            fielderId: wicketForm.fielderId || null,
                          });
                          setWicketMode(false);
                        }}
                        className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                      >
                        Confirm Wicket
                      </button>
                      <button
                        onClick={() => setWicketMode(false)}
                        className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Man of the Match Picker for Completed Matches */}
          {activeMember && detail.match.status === "COMPLETED" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
              <div className="text-xs font-bold text-amber-900">
                Assign Player of the Match (adds +25 MVP Bonus):
              </div>
              <div className="flex gap-2">
                <select
                  value={motmId || detail.match.manOfTheMatchId || ""}
                  onChange={(e) => setMotmId(e.target.value)}
                  className="rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-xs"
                >
                  <option value="">Select Player...</option>
                  {[...detail.teamAPlayers, ...detail.teamBPlayers].map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.playerCode})
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => scoreAct({ action: "complete_match", manOfTheMatchId: motmId })}
                  className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  Save Award
                </button>
              </div>
            </div>
          )}

          {/* Full Scorecards & Manhattan Over Chart */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {detail.inningsDetails.map((inn) => {
              const batTeam = inn.battingTeamId === detail.teamA?.id ? detail.teamA : detail.teamB;
              const maxOverRuns = Math.max(10, ...inn.overSummary.map((o) => o.runs));
              return (
                <div key={inn.id} className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <div className="text-sm font-bold text-slate-900">
                      {batTeam?.name} — {inn.totalRuns}/{inn.wickets} ({inn.oversText} ov)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Extras: WD {inn.extrasWide}, NB {inn.extrasNoBall}, B {inn.extrasByes}, LB {inn.extrasLegByes}
                    </div>
                  </div>

                  {/* Batting Card */}
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-2 py-1.5">Batter</th>
                        <th className="px-2 py-1.5 text-right">R</th>
                        <th className="px-2 py-1.5 text-right">B</th>
                        <th className="px-2 py-1.5 text-right">4s</th>
                        <th className="px-2 py-1.5 text-right">6s</th>
                        <th className="px-2 py-1.5 text-right">SR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {inn.battingCard.map((b) => (
                        <tr key={b.playerId}>
                          <td className="px-2 py-1.5">
                            <div className="font-semibold text-slate-900">
                              {b.name}
                              {detail.match.strikerId === b.playerId && !b.isOut ? " *" : ""}
                            </div>
                            <div className="text-[10px] text-slate-500">{b.dismissalText}</div>
                          </td>
                          <td className="px-2 py-1.5 text-right font-bold">{b.runs}</td>
                          <td className="px-2 py-1.5 text-right">{b.balls}</td>
                          <td className="px-2 py-1.5 text-right">{b.fours}</td>
                          <td className="px-2 py-1.5 text-right">{b.sixes}</td>
                          <td className="px-2 py-1.5 text-right">
                            {b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(0) : "0"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {/* Bowling Card */}
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-2 py-1.5">Bowler</th>
                        <th className="px-2 py-1.5 text-right">O</th>
                        <th className="px-2 py-1.5 text-right">R</th>
                        <th className="px-2 py-1.5 text-right">W</th>
                        <th className="px-2 py-1.5 text-right">Econ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {inn.bowlingCard.map((bw) => (
                        <tr key={bw.playerId}>
                          <td className="px-2 py-1.5 font-semibold text-slate-900">{bw.name}</td>
                          <td className="px-2 py-1.5 text-right">{formatOvers(bw.legalBalls)}</td>
                          <td className="px-2 py-1.5 text-right">{bw.runs}</td>
                          <td className="px-2 py-1.5 text-right font-bold text-emerald-700">{bw.wickets}</td>
                          <td className="px-2 py-1.5 text-right">
                            {bw.legalBalls > 0 ? (bw.runs / (bw.legalBalls / 6)).toFixed(2) : "0.00"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {/* Fall of Wickets */}
                  {inn.fallOfWickets.length > 0 && (
                    <div className="text-[11px] text-slate-600">
                      <b>Fall of Wickets:</b>{" "}
                      {inn.fallOfWickets.map((f) => `${f.wicketNo}-${f.score} (${f.batterName}, ${f.over})`).join(", ")}
                    </div>
                  )}

                  {/* Over-by-Over Manhattan Chart */}
                  {inn.overSummary.length > 0 && (
                    <div>
                      <div className="mb-1.5 text-[11px] font-bold text-slate-600">Manhattan (Runs per Over)</div>
                      <div className="flex h-24 items-end gap-2 rounded-lg bg-slate-50 p-2">
                        {inn.overSummary.map((o) => (
                          <div key={o.over} className="flex flex-1 flex-col items-center justify-end gap-1">
                            <span className="text-[10px] font-bold text-slate-700">
                              {o.runs}
                              {o.wickets > 0 ? `(${o.wickets}W)` : ""}
                            </span>
                            <div
                              className="w-full max-w-[28px] rounded-t bg-emerald-600"
                              style={{ height: `${Math.max(8, Math.round((o.runs / maxOverRuns) * 56))}px` }}
                            />
                            <span className="text-[10px] text-slate-400">O{o.over}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
