"use client";

import React, { useState } from "react";
import { useApp } from "./AppProvider";
import {
  Activity,
  Award,
  CheckSquare,
  Eye,
  Gavel,
  IndianRupee,
  Layers,
  LogIn,
  LogOut,
  Settings,
  Shield,
  Trophy,
  Users,
  X,
} from "lucide-react";

const ALL_TABS = [
  { id: "overview", label: "Overview & Live", icon: Activity, memberOnly: true },
  { id: "collection", label: "Collection & Flats", icon: Users, memberOnly: true },
  { id: "finance", label: "Financial Hub", icon: IndianRupee, memberOnly: true },
  { id: "tasks", label: "Task Optimization", icon: CheckSquare, memberOnly: true },
  { id: "pool", label: "Pool & Sections", icon: Layers, memberOnly: true },
  { id: "matches", label: "Matches & Scores", icon: Trophy, memberOnly: false },
  { id: "leaderboards", label: "Standings & Caps", icon: Award, memberOnly: false },
  { id: "teams", label: "Teams", icon: Shield, memberOnly: false },
  { id: "auction", label: "Auction Hub", icon: Gavel, memberOnly: false },
  { id: "members", label: "Member Tags & Rules", icon: Settings, memberOnly: true },
];

export function TopBarAndNav() {
  const { config, activeMember, members, connected, currentTab, setCurrentTab, loginMember, logoutMember } =
    useApp();

  const [loginOpen, setLoginOpen] = useState(false);
  const [selectedTag, setSelectedTag] = useState("");
  const [pin, setPin] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);

  const onlineMembers = members.filter((m) => m.isOnline);
  const visibleTabs = activeMember ? ALL_TABS : ALL_TABS.filter((t) => !t.memberOnly);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const res = await loginMember(selectedTag, pin);
    if (!res.ok) {
      setLoginError(res.error || "Invalid credentials");
    } else {
      setLoginOpen(false);
      setPin("");
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 font-black text-white shadow-sm">
              SC
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <span>{config?.societyName ?? "Society Cricket Hub"}</span>
                <span
                  className={`inline-block h-2 w-2 rounded-full ${connected ? "bg-emerald-500" : "bg-amber-400"}`}
                  title={connected ? "Live SSE Connected" : "Connecting..."}
                />
              </div>
              <div className="text-[11px] text-slate-500">
                {config?.tournamentName ?? "Premier Cup"} • Season {config?.season ?? "2026"}
                {activeMember &&
                  ` • ${onlineMembers.length} live member${onlineMembers.length === 1 ? "" : "s"}`}
              </div>
            </div>
          </div>

          {/* Live Online Member Tags Strip (Members Only) */}
          {activeMember && (
            <div className="hidden items-center gap-1.5 lg:flex">
              {onlineMembers.slice(0, 5).map((m) => (
                <span
                  key={m.id}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                  title={`${m.name} (${m.role}) currently on ${m.currentView}`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: m.color }} />
                  <b>{m.tagCode}</b> {m.name.split(" ")[0]}
                  <span className="text-slate-400">• {m.currentView}</span>
                </span>
              ))}
            </div>
          )}

          {/* Profile Mode Switcher */}
          <div className="flex items-center gap-2">
            {activeMember ? (
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold text-white shadow-sm"
                  style={{ backgroundColor: activeMember.color }}
                >
                  <span>{activeMember.tagCode}</span>
                  <span>•</span>
                  <span>{activeMember.name}</span>
                  <span className="rounded bg-black/20 px-1.5 py-0.5 text-[10px]">{activeMember.role}</span>
                </span>
                <button
                  onClick={logoutMember}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  title="Switch to Normal Viewer Profile"
                >
                  <LogOut className="h-3.5 w-3.5" /> Viewer Mode
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700">
                  <Eye className="h-3.5 w-3.5 text-slate-500" /> Normal Viewer
                </span>
                <button
                  onClick={() => setLoginOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
                >
                  <LogIn className="h-3.5 w-3.5" /> Member Login
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2">
          {visibleTabs.map((t) => {
            const Icon = t.icon;
            const active = currentTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setCurrentTab(t.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Member Login Modal */}
      {loginOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Member Profile Login (Tag + PIN)</h3>
              <button onClick={() => setLoginOpen(false)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Sign in with your committee Member Tag so all collections, tasks, auction calls & ball scores are stamped live.
            </p>

            <form onSubmit={handleLogin} className="mt-4 space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                Member Tag
                <input
                  required
                  placeholder="Enter Member Tag (e.g. M-01)"
                  value={selectedTag}
                  onChange={(e) => setSelectedTag(e.target.value.toUpperCase())}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm uppercase"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Member PIN
                <input
                  type="password"
                  required
                  placeholder="Enter your PIN"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </label>

              {loginError && <div className="text-xs font-semibold text-rose-600">{loginError}</div>}

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  Sign In Live
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
