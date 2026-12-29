import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveMember } from "@/lib/auth";
import { DEFAULT_RULES, parseRules } from "@/lib/rules";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    let config = await prisma.tournamentConfig.findUnique({ where: { id: "default" } });
    if (!config) {
      config = await prisma.tournamentConfig.create({
        data: {
          id: "default",
          rulesJson: JSON.stringify(DEFAULT_RULES),
        },
      });
    }

    const activeMember = await getActiveMember(req);
    const [members, activities, playersCount, paidPlayersCount, teamsCount, matchesCount, tasksOpenCount] =
      await Promise.all([
        prisma.member.findMany({ orderBy: { tagCode: "asc" } }),
        prisma.activityLog.findMany({ orderBy: { createdAt: "desc" }, take: 40 }),
        prisma.playerEntry.count(),
        prisma.playerEntry.count({ where: { paymentStatus: "PAID" } }),
        prisma.team.count(),
        prisma.match.count(),
        prisma.taskItem.count({ where: { status: { not: "DONE" } } }),
      ]);

    let wings: string[] = ["A", "B", "C", "D"];
    try {
      wings = JSON.parse(config.wingsJson);
    } catch {
      wings = ["A", "B", "C", "D"];
    }

    const now = Date.now();
    const safeMembers = members.map((m) => ({
      id: m.id,
      name: m.name,
      tagCode: m.tagCode,
      role: m.role,
      phone: m.phone,
      color: m.color,
      isActive: m.isActive,
      currentView: m.currentView,
      lastSeenAt: m.lastSeenAt,
      isOnline: now - new Date(m.lastSeenAt).getTime() < 60000,
    }));

    return NextResponse.json({
      config: {
        ...config,
        wings,
        rules: parseRules(config.rulesJson),
      },
      activeMember: activeMember
        ? {
            id: activeMember.id,
            name: activeMember.name,
            tagCode: activeMember.tagCode,
            role: activeMember.role,
            color: activeMember.color,
            currentView: activeMember.currentView,
          }
        : null,
      members: activeMember ? safeMembers : [],
      activities: activeMember ? activities : [],
      counts: {
        players: playersCount,
        paidPlayers: paidPlayersCount,
        teams: teamsCount,
        matches: matchesCount,
        openTasks: tasksOpenCount,
      },
    });
  } catch (error) {
    console.error("Bootstrap error:", error);
    return NextResponse.json({ error: "Failed to load tournament bootstrap" }, { status: 500 });
  }
}
