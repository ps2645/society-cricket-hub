"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { TournamentRules } from "@/lib/rules";

export interface MemberSummary {
  id: string;
  name: string;
  tagCode: string;
  role: string;
  phone: string;
  color: string;
  isActive: boolean;
  currentView: string;
  lastSeenAt: string;
  isOnline: boolean;
}

export interface ActivityItem {
  id: string;
  memberId?: string | null;
  memberTag: string;
  memberName: string;
  module: string;
  action: string;
  details: string;
  createdAt: string;
}

export interface TournamentConfigClient {
  id: string;
  societyName: string;
  tournamentName: string;
  season: string;
  defaultEntryFee: number;
  wings: string[];
  upiId: string;
  upiPayeeName: string;
  upiQrImage: string;
  rules: TournamentRules;
}

interface AppContextValue {
  config: TournamentConfigClient | null;
  activeMember: MemberSummary | null;
  members: MemberSummary[];
  activities: ActivityItem[];
  counts: {
    players: number;
    paidPlayers: number;
    teams: number;
    matches: number;
    openTasks: number;
  };
  connected: boolean;
  lastEvent: { topic: string; ts: number } | null;
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  refreshBootstrap: () => Promise<void>;
  loginMember: (tagCode: string, pin: string) => Promise<{ ok: boolean; error?: string }>;
  logoutMember: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfig] = useState<TournamentConfigClient | null>(null);
  const [activeMember, setActiveMember] = useState<MemberSummary | null>(null);
  const [members, setMembers] = useState<MemberSummary[]>([]);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [counts, setCounts] = useState({ players: 0, paidPlayers: 0, teams: 0, matches: 0, openTasks: 0 });
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<{ topic: string; ts: number } | null>(null);
  const [currentTab, setCurrentTab] = useState("matches");

  const refreshBootstrap = useCallback(async () => {
    try {
      const res = await fetch("/api/bootstrap", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setConfig((prev) =>
        JSON.stringify(prev) === JSON.stringify(data.config) ? prev : data.config
      );
      setActiveMember(data.activeMember);
      setMembers(data.members ?? []);
      setActivities(data.activities ?? []);
      if (data.counts) setCounts(data.counts);
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    refreshBootstrap();
  }, [refreshBootstrap]);

  // Real-time SSE connection
  useEffect(() => {
    const es = new EventSource("/api/events");
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.onmessage = (msg) => {
      try {
        const parsed = JSON.parse(msg.data) as { topic: string; ts: number };
        setConnected(true);
        if (parsed.topic !== "connected") {
          setLastEvent({ topic: parsed.topic, ts: parsed.ts || Date.now() });
          if (["activity", "member", "presence", "rules"].includes(parsed.topic)) {
            refreshBootstrap();
          }
        }
      } catch {
        // ignore
      }
    };
    return () => {
      es.close();
    };
  }, [refreshBootstrap]);

  // Live Member presence heartbeat
  useEffect(() => {
    if (!activeMember) return;
    const ping = () => {
      fetch("/api/members", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "heartbeat", currentView: currentTab }),
      }).catch(() => {});
    };
    ping();
    const id = setInterval(ping, 25000);
    return () => clearInterval(id);
  }, [activeMember, currentTab]);

  const loginMember = useCallback(
    async (tagCode: string, pin: string) => {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tagCode, pin }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error || "Login failed" };
      await refreshBootstrap();
      setCurrentTab("overview");
      return { ok: true };
    },
    [refreshBootstrap]
  );

  const logoutMember = useCallback(async () => {
    await fetch("/api/auth", { method: "DELETE" });
    await refreshBootstrap();
    setCurrentTab((prev) =>
      ["matches", "leaderboards", "teams", "auction"].includes(prev) ? prev : "matches"
    );
  }, [refreshBootstrap]);

  return (
    <AppContext.Provider
      value={{
        config,
        activeMember,
        members,
        activities,
        counts,
        connected,
        lastEvent,
        currentTab,
        setCurrentTab,
        refreshBootstrap,
        loginMember,
        logoutMember,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
