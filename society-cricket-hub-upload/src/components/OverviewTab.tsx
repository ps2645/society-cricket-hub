"use client";

import React from "react";
import { useApp } from "./AppProvider";
import { exportToExcel, exportToPdf } from "@/lib/exportUtils";
import {
  Activity,
  Award,
  CheckSquare,
  Download,
  FileSpreadsheet,
  Gavel,
  IndianRupee,
  Radio,
  Shield,
  Trophy,
  Users,
  Zap,
} from "lucide-react";

export function OverviewTab() {
  const { config, activeMember, members, activities, counts, connected, setCurrentTab } = useApp();

  const onlineMembers = members.filter((m) => m.isOnline);

  const handleExportActivityPdf = () => {
    exportToPdf(
      {
        societyName: config?.societyName,
        tournamentName: config?.tournamentName,
        title: "Live Committee Activity & Audit Log",
        generatedByTag: activeMember ? `${activeMember.tagCode} (${activeMember.name})` : "Public Viewer",
        filename: "activity-audit-log",
      },
      [
        {
          headers: ["Time", "Member Tag", "Member Name", "Module", "Action", "Details"],
          rows: activities.map((a) => [
            new Date(a.createdAt).toLocaleString(),
            a.memberTag,
            a.memberName,
            a.module,
            a.action,
            a.details,
          ]),
        },
      ],
      true
    );
  };

  const handleExportActivityExcel = () => {
    exportToExcel(
      {
        societyName: config?.societyName,
        tournamentName: config?.tournamentName,
        title: "Live Committee Activity & Audit Log",
        generatedByTag: activeMember ? `${activeMember.tagCode} (${activeMember.name})` : "Public Viewer",
        filename: "activity-audit-log",
      },
      [
        {
          sheetName: "Activity Log",
          headers: ["Time", "Member Tag", "Member Name", "Module", "Action", "Details"],
          rows: activities.map((a) => [
            new Date(a.createdAt).toLocaleString(),
            a.memberTag,
            a.memberName,
            a.module,
            a.action,
            a.details,
          ]),
        },
      ]
    );
  };

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-800 p-6 text-white shadow-lg">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-200">
              <Radio className={`h-3.5 w-3.5 ${connected ? "animate-pulse text-emerald-300" : "text-amber-300"}`} />
              <span>{connected ? "Live Sync Active" : "Reconnecting..."}</span>
              <span>•</span>
              <span>Season {config?.season ?? "2026"}</span>
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight md:text-3xl">
              {config?.societyName ?? "Society Cricket League"} — {config?.tournamentName ?? "Premier Cup"}
            </h1>
            <p className="mt-1 text-sm text-emerald-100">
              {activeMember
                ? `Logged in as Member ${activeMember.tagCode} (${activeMember.name} • ${activeMember.role}). Every action is stamped live with your tag.`
                : "Viewing in Normal Viewer Profile (Public). Browse live scores, teams, auction & standings, or sign in with your Member Tag to manage."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setCurrentTab("matches")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-sm font-semibold text-emerald-900 shadow hover:bg-emerald-50"
            >
              <Trophy className="h-4 w-4" />
              Live Matches
            </button>
            <button
              onClick={() => setCurrentTab("auction")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700/80 px-3.5 py-2 text-sm font-semibold text-white ring-1 ring-emerald-400/40 hover:bg-emerald-700"
            >
              <Gavel className="h-4 w-4" />
              Auction Hub
            </button>
            <button
              onClick={() => setCurrentTab("collection")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-2 text-sm font-semibold text-slate-950 shadow hover:bg-amber-300"
            >
              <Users className="h-4 w-4" />
              Register / Entries
            </button>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <button
          onClick={() => setCurrentTab("collection")}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-emerald-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Player Entries</span>
            <Users className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{counts.players}</div>
          <div className="mt-0.5 text-xs text-emerald-600">{counts.paidPlayers} Paid</div>
        </button>

        <button
          onClick={() => setCurrentTab("teams")}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-emerald-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Teams Ready</span>
            <Shield className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{counts.teams}</div>
          <div className="mt-0.5 text-xs text-slate-500">Add anytime</div>
        </button>

        <button
          onClick={() => setCurrentTab("matches")}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-emerald-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Matches</span>
            <Trophy className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{counts.matches}</div>
          <div className="mt-0.5 text-xs text-slate-500">CricHeroes scorer</div>
        </button>

        <button
          onClick={() => setCurrentTab("tasks")}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-emerald-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Open Tasks</span>
            <CheckSquare className="h-4 w-4 text-purple-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{counts.openTasks}</div>
          <div className="mt-0.5 text-xs text-slate-500">Task Optimizer</div>
        </button>

        <button
          onClick={() => setCurrentTab("finance")}
          className="col-span-2 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-emerald-300 md:col-span-1"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Live Members</span>
            <Zap className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{onlineMembers.length}</div>
          <div className="mt-0.5 text-xs text-slate-500">of {members.length} tagged</div>
        </button>
      </div>

      {/* Live Members Presence & Live Activity Feed */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Live Members */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Award className="h-4 w-4 text-emerald-600" />
              Committee Member Tags (Live)
            </h2>
            <button
              onClick={() => setCurrentTab("members")}
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              + Add Member
            </button>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Every committee member gets a unique Tag. Active members appear live with their current screen.
          </p>

          <div className="mt-4 space-y-2.5">
            {members.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="inline-flex items-center rounded-md px-2 py-0.5 text-xs font-bold text-white"
                    style={{ backgroundColor: m.color }}
                  >
                    {m.tagCode}
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-slate-800">{m.name}</div>
                    <div className="text-[11px] text-slate-500">{m.role}</div>
                  </div>
                </div>
                <div className="text-right">
                  {m.isOnline ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                      Live • {m.currentView}
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400">Offline</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Live Audit Activity Stream */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Activity className="h-4 w-4 text-blue-600" />
                Live Activity Feed (Who Is Doing What)
              </h2>
              <p className="text-xs text-slate-500">
                Real-time audit log across Collection, Finance, Tasks, Auction & Scoring.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleExportActivityPdf}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5 text-rose-600" /> PDF
              </button>
              <button
                onClick={handleExportActivityExcel}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Excel
              </button>
            </div>
          </div>

          <div className="mt-4 max-h-80 space-y-2 overflow-y-auto pr-1">
            {activities.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                No activity recorded yet. Start by adding a member, flat entry, team, or task!
              </div>
            ) : (
              activities.map((a) => (
                <div
                  key={a.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2 text-sm"
                >
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-bold text-white">
                      {a.memberTag}
                    </span>
                    <div>
                      <div className="font-medium text-slate-900">
                        <span className="text-slate-600">{a.memberName}:</span> {a.action}
                      </div>
                      {a.details && <div className="text-xs text-slate-500">{a.details}</div>}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                      {a.module}
                    </span>
                    <div className="mt-0.5 text-[10px] text-slate-400">
                      {new Date(a.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Quick Start Workflow Strip */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-bold text-slate-900">Tournament Stage Shortcuts</h3>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-6">
          {[
            { id: "members", label: "1. Member Tags", sub: "Add organizers" },
            { id: "collection", label: "2. Flat Collection", sub: "Online vs Cash" },
            { id: "pool", label: "3. Pool & Sections", sub: "Group players" },
            { id: "teams", label: "4. Add Teams", sub: "Purse & captains" },
            { id: "auction", label: "5. Manual Gavel", sub: "Live auction" },
            { id: "matches", label: "6. Live Scoring", sub: "CricHeroes mode" },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setCurrentTab(item.id)}
              className="rounded-lg border border-slate-200 p-3 text-left transition hover:border-emerald-400 hover:bg-emerald-50/40"
            >
              <div className="text-xs font-bold text-emerald-700">{item.label}</div>
              <div className="mt-0.5 text-[11px] text-slate-500">{item.sub}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
