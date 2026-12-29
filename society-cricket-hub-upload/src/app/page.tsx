"use client";

import React from "react";
import { useApp } from "@/components/AppProvider";
import { TopBarAndNav } from "@/components/TopBarAndNav";
import { OverviewTab } from "@/components/OverviewTab";
import { CollectionTab } from "@/components/CollectionTab";
import { FinanceTab } from "@/components/FinanceTab";
import { TasksTab } from "@/components/TasksTab";
import { PoolTab } from "@/components/PoolTab";
import { TeamsTab } from "@/components/TeamsTab";
import { AuctionTab } from "@/components/AuctionTab";
import { MatchesAndScoringTab } from "@/components/MatchesAndScoringTab";
import { LeaderboardsTab } from "@/components/LeaderboardsTab";
import { MembersAndRulesTab } from "@/components/MembersAndRulesTab";

export default function HomePage() {
  const { currentTab, activeMember } = useApp();

  const effectiveTab =
    activeMember || ["matches", "leaderboards", "teams", "auction"].includes(currentTab)
      ? currentTab
      : "matches";

  return (
    <div className="min-h-screen bg-slate-50">
      <TopBarAndNav />
      <main className="mx-auto max-w-7xl px-4 py-6">
        {effectiveTab === "overview" && <OverviewTab />}
        {effectiveTab === "collection" && <CollectionTab />}
        {effectiveTab === "finance" && <FinanceTab />}
        {effectiveTab === "tasks" && <TasksTab />}
        {effectiveTab === "pool" && <PoolTab />}
        {effectiveTab === "teams" && <TeamsTab />}
        {effectiveTab === "auction" && <AuctionTab />}
        {effectiveTab === "matches" && <MatchesAndScoringTab />}
        {effectiveTab === "leaderboards" && <LeaderboardsTab />}
        {effectiveTab === "members" && <MembersAndRulesTab />}
      </main>
    </div>
  );
}
