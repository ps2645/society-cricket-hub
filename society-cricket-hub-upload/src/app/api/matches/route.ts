import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveMember } from "@/lib/auth";
import { recordActivity } from "@/lib/events";
import { parseRules } from "@/lib/rules";

export const dynamic = "force-dynamic";

export async function GET() {
  const [matches, teams, players, config, balls] = await Promise.all([
    prisma.match.findMany({
      include: { innings: true },
      orderBy: [{ matchNumber: "asc" }],
    }),
    prisma.team.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.playerEntry.findMany({ include: { team: true } }),
    prisma.tournamentConfig.findUnique({ where: { id: "default" } }),
    prisma.ballEvent.findMany({ orderBy: { sequence: "asc" } }),
  ]);

  const rules = parseRules(config?.rulesJson);
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const playerMap = new Map(players.map((p) => [p.id, p]));

  // Points Table + NRR
  const standingsMap = new Map<
    string,
    {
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
      runsFor: number;
      ballsFaced: number;
      runsAgainst: number;
      ballsBowled: number;
      nrr: number;
    }
  >();

  for (const t of teams) {
    standingsMap.set(t.id, {
      teamId: t.id,
      teamName: t.name,
      shortName: t.shortName,
      color: t.color,
      played: 0,
      won: 0,
      lost: 0,
      tied: 0,
      nr: 0,
      points: 0,
      runsFor: 0,
      ballsFaced: 0,
      runsAgainst: 0,
      ballsBowled: 0,
      nrr: 0,
    });
  }

  for (const m of matches) {
    if (m.status !== "COMPLETED" && m.status !== "ABANDONED") continue;
    if (m.stage !== "LEAGUE") continue;
    const sA = standingsMap.get(m.teamAId);
    const sB = standingsMap.get(m.teamBId);
    if (!sA || !sB) continue;

    sA.played += 1;
    sB.played += 1;

    if (m.status === "ABANDONED") {
      sA.nr += 1;
      sB.nr += 1;
      sA.points += rules.pointsNR;
      sB.points += rules.pointsNR;
      continue;
    }

    if (!m.winnerTeamId) {
      sA.tied += 1;
      sB.tied += 1;
      sA.points += rules.pointsTie;
      sB.points += rules.pointsTie;
    } else if (m.winnerTeamId === m.teamAId) {
      sA.won += 1;
      sB.lost += 1;
      sA.points += rules.pointsWin;
    } else if (m.winnerTeamId === m.teamBId) {
      sB.won += 1;
      sA.lost += 1;
      sB.points += rules.pointsWin;
    }

    for (const inn of m.innings) {
      const batStat = standingsMap.get(inn.battingTeamId);
      const bowlStat = standingsMap.get(inn.bowlingTeamId);
      // Standard cricket NRR: if all out, use full quota of overs (oversPerInnings * 6)
      const teamPlayersCount = players.filter((p) => p.teamId === inn.battingTeamId).length || 11;
      const maxWickets = Math.max(1, teamPlayersCount - (rules.lastManBatting ? 0 : 1));
      const effectiveBalls =
        inn.wickets >= maxWickets ? m.oversPerInnings * 6 : inn.legalBalls;

      if (batStat) {
        batStat.runsFor += inn.totalRuns;
        batStat.ballsFaced += effectiveBalls;
      }
      if (bowlStat) {
        bowlStat.runsAgainst += inn.totalRuns;
        bowlStat.ballsBowled += effectiveBalls;
      }
    }
  }

  const pointsTable = Array.from(standingsMap.values())
    .map((s) => {
      const forRate = s.ballsFaced > 0 ? s.runsFor / (s.ballsFaced / 6) : 0;
      const againstRate = s.ballsBowled > 0 ? s.runsAgainst / (s.ballsBowled / 6) : 0;
      return {
        ...s,
        nrr: Number((forRate - againstRate).toFixed(3)),
      };
    })
    .sort((a, b) => b.points - a.points || b.nrr - a.nrr || b.won - a.won);

  // Leaderboards (Batting, Bowling, Fielding, MVP)
  const pStats = new Map<
    string,
    {
      playerId: string;
      name: string;
      playerCode: string;
      teamShort: string;
      teamColor: string;
      matches: Set<string>;
      runs: number;
      ballsFaced: number;
      fours: number;
      sixes: number;
      outs: number;
      highestScore: number;
      wickets: number;
      ballsBowled: number;
      runsConceded: number;
      catches: number;
      runOuts: number;
      stumpings: number;
      motmAwards: number;
    }
  >();

  const ensureStat = (pid: string) => {
    if (!pStats.has(pid)) {
      const pl = playerMap.get(pid);
      pStats.set(pid, {
        playerId: pid,
        name: pl?.name ?? "Unknown",
        playerCode: pl?.playerCode ?? "",
        teamShort: pl?.team?.shortName ?? "-",
        teamColor: pl?.team?.color ?? "#6b7280",
        matches: new Set(),
        runs: 0,
        ballsFaced: 0,
        fours: 0,
        sixes: 0,
        outs: 0,
        highestScore: 0,
        wickets: 0,
        ballsBowled: 0,
        runsConceded: 0,
        catches: 0,
        runOuts: 0,
        stumpings: 0,
        motmAwards: 0,
      });
    }
    return pStats.get(pid)!;
  };

  const matchInningsRuns = new Map<string, number>();

  for (const b of balls) {
    const bat = ensureStat(b.strikerId);
    bat.matches.add(b.matchId);
    if (b.extraType !== "WIDE") {
      bat.ballsFaced += 1;
    }
    bat.runs += b.runsBat;
    if (b.runsBat === 4) bat.fours += 1;
    if (b.runsBat === 6) bat.sixes += 1;

    const key = `${b.matchId}_${b.strikerId}`;
    matchInningsRuns.set(key, (matchInningsRuns.get(key) ?? 0) + b.runsBat);

    const bowl = ensureStat(b.bowlerId);
    bowl.matches.add(b.matchId);
    if (b.isLegalBall) bowl.ballsBowled += 1;
    if (b.extraType !== "BYE" && b.extraType !== "LEG_BYE") {
      bowl.runsConceded += b.totalBallRuns;
    }

    if (b.isWicket) {
      if (b.dismissedPlayerId) {
        ensureStat(b.dismissedPlayerId).outs += 1;
      }
      if (b.wicketType !== "RUN_OUT" && b.wicketType !== "RETIRED_OUT") {
        bowl.wickets += 1;
      }
      if (b.fielderId) {
        const fld = ensureStat(b.fielderId);
        fld.matches.add(b.matchId);
        if (b.wicketType === "CAUGHT") fld.catches += 1;
        if (b.wicketType === "RUN_OUT") fld.runOuts += 1;
        if (b.wicketType === "STUMPED") fld.stumpings += 1;
      }
    }
  }

  for (const [key, score] of matchInningsRuns.entries()) {
    const [, pid] = key.split("_");
    const st = pStats.get(pid);
    if (st && score > st.highestScore) st.highestScore = score;
  }

  for (const m of matches) {
    if (m.manOfTheMatchId) {
      ensureStat(m.manOfTheMatchId).motmAwards += 1;
    }
  }

  const leaderboard = Array.from(pStats.values()).map((s) => {
    const strikeRate = s.ballsFaced > 0 ? Number(((s.runs / s.ballsFaced) * 100).toFixed(1)) : 0;
    const economy = s.ballsBowled > 0 ? Number((s.runsConceded / (s.ballsBowled / 6)).toFixed(2)) : 0;
    const mvpPoints = Number(
      (
        s.runs * 1 +
        s.fours * 1 +
        s.sixes * 2 +
        s.wickets * 20 +
        (s.catches + s.runOuts + s.stumpings) * 10 +
        s.motmAwards * 25
      ).toFixed(1)
    );
    return {
      ...s,
      matchesCount: s.matches.size,
      strikeRate,
      economy,
      mvpPoints,
    };
  });

  const enrichedMatches = matches.map((m) => ({
    ...m,
    teamA: teamMap.get(m.teamAId) ?? null,
    teamB: teamMap.get(m.teamBId) ?? null,
  }));

  return NextResponse.json({
    matches: enrichedMatches,
    pointsTable,
    leaderboards: {
      orangeCap: [...leaderboard].filter((p) => p.runs > 0).sort((a, b) => b.runs - a.runs || b.strikeRate - a.strikeRate),
      purpleCap: [...leaderboard].filter((p) => p.wickets > 0).sort((a, b) => b.wickets - a.wickets || a.economy - b.economy),
      mvp: [...leaderboard].sort((a, b) => b.mvpPoints - a.mvpPoints),
      sixes: [...leaderboard].filter((p) => p.sixes > 0).sort((a, b) => b.sixes - a.sixes || b.runs - a.runs),
    },
    rules,
  });
}

export async function POST(req: NextRequest) {
  try {
    const actor = await getActiveMember(req);
    const body = await req.json();
    const config = await prisma.tournamentConfig.findUnique({ where: { id: "default" } });
    const rules = parseRules(config?.rulesJson);

    if (body.action === "generate_round_robin") {
      const teams = await prisma.team.findMany({ orderBy: { createdAt: "asc" } });
      if (teams.length < 2) {
        return NextResponse.json({ error: "Need at least 2 teams to generate fixtures" }, { status: 400 });
      }
      let matchNum = (await prisma.match.count()) + 1;
      const created = [];
      for (let i = 0; i < teams.length; i++) {
        for (let j = i + 1; j < teams.length; j++) {
          const m = await prisma.match.create({
            data: {
              matchNumber: matchNum,
              title: `Match ${matchNum}: ${teams[i].shortName} vs ${teams[j].shortName}`,
              stage: "LEAGUE",
              ground: body.ground || "Society Turf",
              teamAId: teams[i].id,
              teamBId: teams[j].id,
              oversPerInnings: Number(body.oversPerInnings ?? rules.oversPerInnings),
              maxOversPerBowler: Number(body.maxOversPerBowler ?? rules.maxOversPerBowler),
            },
          });
          created.push(m);
          matchNum += 1;
        }
      }

      await recordActivity({
        memberId: actor?.id ?? null,
        memberTag: actor?.tagCode ?? "ADMIN",
        memberName: actor?.name ?? "Organizer",
        module: "SCORING",
        action: `Generated ${created.length} Round-Robin Fixtures`,
        topic: "match",
      });

      return NextResponse.json({ count: created.length });
    }

    const { title, stage, ground, scheduledAt, teamAId, teamBId, oversPerInnings, maxOversPerBowler } = body;
    if (!teamAId || !teamBId || teamAId === teamBId) {
      return NextResponse.json({ error: "Select two distinct teams" }, { status: 400 });
    }

    const [teamA, teamB, count] = await Promise.all([
      prisma.team.findUnique({ where: { id: teamAId } }),
      prisma.team.findUnique({ where: { id: teamBId } }),
      prisma.match.count(),
    ]);
    if (!teamA || !teamB) return NextResponse.json({ error: "Teams not found" }, { status: 404 });

    const matchNumber = count + 1;
    const match = await prisma.match.create({
      data: {
        matchNumber,
        title: title?.trim() || `Match ${matchNumber}: ${teamA.shortName} vs ${teamB.shortName}`,
        stage: (stage || "LEAGUE").toUpperCase(),
        ground: ground?.trim() || "Society Turf",
        scheduledAt: scheduledAt || "",
        teamAId,
        teamBId,
        oversPerInnings: Number(oversPerInnings ?? rules.oversPerInnings),
        maxOversPerBowler: Number(maxOversPerBowler ?? rules.maxOversPerBowler),
      },
    });

    await recordActivity({
      memberId: actor?.id ?? null,
      memberTag: actor?.tagCode ?? "ADMIN",
      memberName: actor?.name ?? "Organizer",
      module: "SCORING",
      action: `Scheduled ${match.title}`,
      topic: "match",
    });

    return NextResponse.json({ match }, { status: 201 });
  } catch (error) {
    console.error("Matches POST error:", error);
    return NextResponse.json({ error: "Failed to create match" }, { status: 500 });
  }
}
