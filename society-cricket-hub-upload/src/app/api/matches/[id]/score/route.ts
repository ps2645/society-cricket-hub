import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveMember } from "@/lib/auth";
import { emitLiveEvent, recordActivity } from "@/lib/events";
import { formatOvers, parseRules } from "@/lib/rules";

export const dynamic = "force-dynamic";

async function buildMatchPayload(matchId: string) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      innings: {
        orderBy: { inningsNumber: "asc" },
        include: { balls: { orderBy: { sequence: "asc" } } },
      },
    },
  });
  if (!match) return null;

  const [teamA, teamB, teamAPlayers, teamBPlayers, config] = await Promise.all([
    prisma.team.findUnique({ where: { id: match.teamAId } }),
    prisma.team.findUnique({ where: { id: match.teamBId } }),
    prisma.playerEntry.findMany({ where: { teamId: match.teamAId }, orderBy: { name: "asc" } }),
    prisma.playerEntry.findMany({ where: { teamId: match.teamBId }, orderBy: { name: "asc" } }),
    prisma.tournamentConfig.findUnique({ where: { id: "default" } }),
  ]);

  const rules = parseRules(config?.rulesJson);
  const allPlayers = [...teamAPlayers, ...teamBPlayers];
  const playerMap = new Map(allPlayers.map((p) => [p.id, p]));

  const inningsDetails = match.innings.map((inn) => {
    const batMap = new Map<
      string,
      {
        playerId: string;
        name: string;
        runs: number;
        balls: number;
        fours: number;
        sixes: number;
        isOut: boolean;
        dismissalText: string;
        order: number;
      }
    >();
    const bowlMap = new Map<
      string,
      {
        playerId: string;
        name: string;
        legalBalls: number;
        runs: number;
        wickets: number;
        wides: number;
        noBalls: number;
      }
    >();
    const fallOfWickets: { wicketNo: number; score: number; over: string; batterName: string }[] = [];
    const overSummary: { over: number; runs: number; wickets: number; cumulative: number }[] = [];

    let orderCounter = 1;
    const getBat = (pid: string) => {
      if (!batMap.has(pid)) {
        batMap.set(pid, {
          playerId: pid,
          name: playerMap.get(pid)?.name ?? "Batter",
          runs: 0,
          balls: 0,
          fours: 0,
          sixes: 0,
          isOut: false,
          dismissalText: "not out",
          order: orderCounter++,
        });
      }
      return batMap.get(pid)!;
    };

    const getBowl = (pid: string) => {
      if (!bowlMap.has(pid)) {
        bowlMap.set(pid, {
          playerId: pid,
          name: playerMap.get(pid)?.name ?? "Bowler",
          legalBalls: 0,
          runs: 0,
          wickets: 0,
          wides: 0,
          noBalls: 0,
        });
      }
      return bowlMap.get(pid)!;
    };

    let runningTotal = 0;
    let runningWickets = 0;
    let runningLegalBalls = 0;

    for (const b of inn.balls) {
      const striker = getBat(b.strikerId);
      getBat(b.nonStrikerId);
      const bowler = getBowl(b.bowlerId);

      if (b.extraType !== "WIDE") striker.balls += 1;
      striker.runs += b.runsBat;
      if (b.runsBat === 4) striker.fours += 1;
      if (b.runsBat === 6) striker.sixes += 1;

      if (b.isLegalBall) {
        bowler.legalBalls += 1;
        runningLegalBalls += 1;
      }
      if (b.extraType === "WIDE") bowler.wides += 1;
      if (b.extraType === "NO_BALL") bowler.noBalls += 1;
      if (b.extraType !== "BYE" && b.extraType !== "LEG_BYE") {
        bowler.runs += b.totalBallRuns;
      }

      runningTotal += b.totalBallRuns;

      // Over chart bucket
      const overIdx = b.overNumber;
      while (overSummary.length <= overIdx) {
        overSummary.push({ over: overSummary.length + 1, runs: 0, wickets: 0, cumulative: runningTotal });
      }
      overSummary[overIdx].runs += b.totalBallRuns;
      overSummary[overIdx].cumulative = runningTotal;

      if (b.isWicket) {
        runningWickets += 1;
        overSummary[overIdx].wickets += 1;
        if (b.wicketType !== "RUN_OUT" && b.wicketType !== "RETIRED_OUT") {
          bowler.wickets += 1;
        }
        const dismissedId = b.dismissedPlayerId || b.strikerId;
        const dismissed = getBat(dismissedId);
        dismissed.isOut = true;
        const fielderName = b.fielderId ? playerMap.get(b.fielderId)?.name : "";
        dismissed.dismissalText =
          b.wicketType === "BOWLED"
            ? `b ${bowler.name}`
            : b.wicketType === "CAUGHT"
            ? `c ${fielderName || "sub"} b ${bowler.name}`
            : b.wicketType === "STUMPED"
            ? `st ${fielderName || "wk"} b ${bowler.name}`
            : b.wicketType === "RUN_OUT"
            ? `run out (${fielderName || "team"})`
            : b.wicketType === "LBW"
            ? `lbw b ${bowler.name}`
            : b.wicketType.toLowerCase();

        fallOfWickets.push({
          wicketNo: runningWickets,
          score: runningTotal,
          over: formatOvers(runningLegalBalls),
          batterName: dismissed.name,
        });
      }
    }

    return {
      ...inn,
      oversText: formatOvers(inn.legalBalls),
      battingCard: Array.from(batMap.values()).sort((a, b) => a.order - b.order),
      bowlingCard: Array.from(bowlMap.values()),
      fallOfWickets,
      overSummary,
      recentBalls: [...inn.balls].slice(-18).reverse(),
    };
  });

  return {
    match,
    teamA,
    teamB,
    teamAPlayers,
    teamBPlayers,
    rules,
    inningsDetails,
  };
}

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const payload = await buildMatchPayload(id);
  if (!payload) return NextResponse.json({ error: "Match not found" }, { status: 404 });
  return NextResponse.json(payload);
}

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id: matchId } = await context.params;
    const actor = await getActiveMember(req);
    const actorTag = actor?.tagCode ?? "SCORER";
    const actorName = actor?.name ?? "Scorer";
    const body = await req.json();

    const match = await prisma.match.findUnique({ where: { id: matchId } });
    if (!match) return NextResponse.json({ error: "Match not found" }, { status: 404 });

    const config = await prisma.tournamentConfig.findUnique({ where: { id: "default" } });
    const rules = parseRules(config?.rulesJson);

    if (body.action === "setup_toss_and_start") {
      const { tossWinnerId, tossDecision, strikerId, nonStrikerId, bowlerId } = body;
      const battingTeamId =
        tossDecision === "BAT"
          ? tossWinnerId
          : tossWinnerId === match.teamAId
          ? match.teamBId
          : match.teamAId;
      const bowlingTeamId = battingTeamId === match.teamAId ? match.teamBId : match.teamAId;

      await prisma.innings.upsert({
        where: { matchId_inningsNumber: { matchId, inningsNumber: 1 } },
        update: { battingTeamId, bowlingTeamId },
        create: { matchId, inningsNumber: 1, battingTeamId, bowlingTeamId },
      });

      await prisma.match.update({
        where: { id: matchId },
        data: {
          status: "LIVE",
          tossWinnerId,
          tossDecision,
          currentInnings: 1,
          battingTeamId,
          bowlingTeamId,
          strikerId,
          nonStrikerId,
          currentBowlerId: bowlerId,
          scorerTag: actorTag,
        },
      });

      await recordActivity({
        memberId: actor?.id ?? null,
        memberTag: actorTag,
        memberName: actorName,
        module: "SCORING",
        action: `Started Match: ${match.title}`,
        topic: "match",
      });

      return NextResponse.json(await buildMatchPayload(matchId));
    }

    if (body.action === "set_players") {
      await prisma.match.update({
        where: { id: matchId },
        data: {
          ...(body.strikerId !== undefined ? { strikerId: body.strikerId } : {}),
          ...(body.nonStrikerId !== undefined ? { nonStrikerId: body.nonStrikerId } : {}),
          ...(body.bowlerId !== undefined ? { currentBowlerId: body.bowlerId } : {}),
          scorerTag: actorTag,
        },
      });
      emitLiveEvent("match", { matchId });
      return NextResponse.json(await buildMatchPayload(matchId));
    }

    if (body.action === "swap_strike") {
      await prisma.match.update({
        where: { id: matchId },
        data: {
          strikerId: match.nonStrikerId,
          nonStrikerId: match.strikerId,
        },
      });
      emitLiveEvent("match", { matchId });
      return NextResponse.json(await buildMatchPayload(matchId));
    }

    if (body.action === "record_ball") {
      if (!match.strikerId || !match.nonStrikerId || !match.currentBowlerId) {
        return NextResponse.json({ error: "Select striker, non-striker, and bowler first" }, { status: 400 });
      }
      const innings = await prisma.innings.findUnique({
        where: { matchId_inningsNumber: { matchId, inningsNumber: match.currentInnings } },
        include: { balls: { orderBy: { sequence: "asc" } } },
      });
      if (!innings) return NextResponse.json({ error: "Innings not initialized" }, { status: 400 });

      const runsBat = Number(body.runsBat ?? 0);
      const extraType = String(body.extraType || "NONE").toUpperCase();
      const extraRuns = Number(body.extraRuns ?? 0);
      const isWicket = Boolean(body.isWicket);
      const wicketType = isWicket ? String(body.wicketType || "BOWLED").toUpperCase() : "NONE";
      const dismissedPlayerId = isWicket ? (body.dismissedPlayerId || match.strikerId) : null;
      const fielderId = isWicket ? (body.fielderId || null) : null;

      let isLegalBall = true;
      if (extraType === "WIDE" && rules.wideReball) isLegalBall = false;
      if (extraType === "NO_BALL" && rules.noBallReball) isLegalBall = false;

      let totalBallRuns = runsBat + extraRuns;
      if (isWicket && rules.negativeRunsOnOut > 0) {
        totalBallRuns -= rules.negativeRunsOnOut;
      }

      const currentOver = Math.floor(innings.legalBalls / 6);
      const ballsInCurrentOver = innings.balls.filter((b) => b.overNumber === currentOver).length + 1;
      const nextSeq = (innings.balls[innings.balls.length - 1]?.sequence ?? 0) + 1;

      const [striker, bowler] = await Promise.all([
        prisma.playerEntry.findUnique({ where: { id: match.strikerId } }),
        prisma.playerEntry.findUnique({ where: { id: match.currentBowlerId } }),
      ]);

      const overDisp = `${currentOver}.${(innings.legalBalls % 6) + (isLegalBall ? 1 : 0)}`;
      const outcomeLabel = isWicket
        ? `OUT (${wicketType})!`
        : extraType !== "NONE"
        ? `${extraType}${totalBallRuns > 1 ? ` + ${totalBallRuns - 1}` : ""}`
        : runsBat === 6
        ? "SIX!"
        : runsBat === 4
        ? "FOUR!"
        : runsBat === 0
        ? "dot ball"
        : `${runsBat} run${runsBat > 1 ? "s" : ""}`;

      const commentary = `${overDisp} ${bowler?.name ?? "Bowler"} to ${striker?.name ?? "Batter"}, ${outcomeLabel}`;

      await prisma.ballEvent.create({
        data: {
          matchId,
          inningsId: innings.id,
          overNumber: currentOver,
          ballInOver: ballsInCurrentOver,
          sequence: nextSeq,
          strikerId: match.strikerId,
          nonStrikerId: match.nonStrikerId,
          bowlerId: match.currentBowlerId,
          runsBat,
          extraType,
          extraRuns,
          totalBallRuns,
          isLegalBall,
          isWicket,
          wicketType,
          dismissedPlayerId,
          fielderId,
          shotZone: body.shotZone || "",
          commentary,
          scoredByTag: actorTag,
        },
      });

      const nextLegalBalls = innings.legalBalls + (isLegalBall ? 1 : 0);
      const nextTotalRuns = Math.max(0, innings.totalRuns + totalBallRuns);
      const nextWickets = innings.wickets + (isWicket ? 1 : 0);

      await prisma.innings.update({
        where: { id: innings.id },
        data: {
          totalRuns: nextTotalRuns,
          wickets: nextWickets,
          legalBalls: nextLegalBalls,
          ...(extraType === "WIDE" ? { extrasWide: { increment: extraRuns } } : {}),
          ...(extraType === "NO_BALL" ? { extrasNoBall: { increment: extraRuns } } : {}),
          ...(extraType === "BYE" ? { extrasByes: { increment: extraRuns } } : {}),
          ...(extraType === "LEG_BYE" ? { extrasLegByes: { increment: extraRuns } } : {}),
          ...(extraType === "PENALTY" ? { extrasPenalty: { increment: extraRuns } } : {}),
        },
      });

      // Strike rotation on odd runs (runsBat + byes/legByes) and end of over
      const runningRuns = extraType === "BYE" || extraType === "LEG_BYE" ? extraRuns : runsBat;
      let nextStriker = match.strikerId;
      let nextNonStriker = match.nonStrikerId;

      if (runningRuns % 2 === 1) {
        [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
      }

      const overEnded = isLegalBall && nextLegalBalls % 6 === 0;
      if (overEnded) {
        [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
      }

      // Check innings/match auto-completion
      const battingSquadCount = await prisma.playerEntry.count({ where: { teamId: innings.battingTeamId } });
      const maxWickets = Math.max(1, (battingSquadCount || 11) - (rules.lastManBatting ? 0 : 1));
      const allOut = nextWickets >= maxWickets;
      const oversDone = nextLegalBalls >= match.oversPerInnings * 6;
      const targetChased =
        match.currentInnings === 2 && innings.targetRuns !== null && nextTotalRuns >= innings.targetRuns;

      let matchStatus = match.status;
      let winnerTeamId = match.winnerTeamId;
      let resultSummary = match.resultSummary;

      if (targetChased) {
        await prisma.innings.update({ where: { id: innings.id }, data: { isCompleted: true } });
        const winTeam = await prisma.team.findUnique({ where: { id: innings.battingTeamId } });
        const wicketsLeft = Math.max(1, maxWickets - nextWickets);
        matchStatus = "COMPLETED";
        winnerTeamId = innings.battingTeamId;
        resultSummary = `${winTeam?.name ?? "Chasing Team"} won by ${wicketsLeft} wicket${wicketsLeft > 1 ? "s" : ""}`;
      } else if (allOut || oversDone) {
        await prisma.innings.update({ where: { id: innings.id }, data: { isCompleted: true } });
        if (match.currentInnings === 1) {
          matchStatus = "INNINGS_BREAK";
        } else {
          const inn1 = await prisma.innings.findUnique({
            where: { matchId_inningsNumber: { matchId, inningsNumber: 1 } },
          });
          const team1 = await prisma.team.findUnique({ where: { id: innings.bowlingTeamId } });
          const team2 = await prisma.team.findUnique({ where: { id: innings.battingTeamId } });
          matchStatus = "COMPLETED";
          if (inn1 && nextTotalRuns < inn1.totalRuns) {
            winnerTeamId = innings.bowlingTeamId;
            const margin = inn1.totalRuns - nextTotalRuns;
            resultSummary = `${team1?.name ?? "Team 1"} won by ${margin} run${margin > 1 ? "s" : ""}`;
          } else if (inn1 && nextTotalRuns === inn1.totalRuns) {
            winnerTeamId = null;
            resultSummary = `Match Tied (${nextTotalRuns} - ${inn1.totalRuns})`;
          } else {
            winnerTeamId = innings.battingTeamId;
            resultSummary = `${team2?.name ?? "Team 2"} won`;
          }
        }
      }

      await prisma.match.update({
        where: { id: matchId },
        data: {
          strikerId: isWicket && dismissedPlayerId === nextStriker ? null : nextStriker,
          nonStrikerId: isWicket && dismissedPlayerId === nextNonStriker ? null : nextNonStriker,
          ...(overEnded ? { currentBowlerId: null } : {}),
          status: matchStatus,
          winnerTeamId,
          resultSummary,
          scorerTag: actorTag,
        },
      });

      if (isWicket || runsBat >= 4 || matchStatus === "COMPLETED") {
        await recordActivity({
          memberId: actor?.id ?? null,
          memberTag: actorTag,
          memberName: actorName,
          module: "SCORING",
          action: matchStatus === "COMPLETED" ? `Match Completed: ${resultSummary}` : commentary,
          details: match.title,
          topic: "match",
        });
      } else {
        emitLiveEvent("match", { matchId });
      }

      return NextResponse.json(await buildMatchPayload(matchId));
    }

    if (body.action === "undo_ball") {
      const innings = await prisma.innings.findUnique({
        where: { matchId_inningsNumber: { matchId, inningsNumber: match.currentInnings } },
        include: { balls: { orderBy: { sequence: "asc" } } },
      });
      if (!innings || innings.balls.length === 0) {
        return NextResponse.json({ error: "No balls to undo in current innings" }, { status: 400 });
      }
      const lastBall = innings.balls[innings.balls.length - 1];
      await prisma.ballEvent.delete({ where: { id: lastBall.id } });

      const remaining = innings.balls.slice(0, -1);
      const totalRuns = Math.max(0, remaining.reduce((s, b) => s + b.totalBallRuns, 0));
      const wickets = remaining.filter((b) => b.isWicket).length;
      const legalBalls = remaining.filter((b) => b.isLegalBall).length;

      await prisma.innings.update({
        where: { id: innings.id },
        data: {
          totalRuns,
          wickets,
          legalBalls,
          extrasWide: remaining.filter((b) => b.extraType === "WIDE").reduce((s, b) => s + b.extraRuns, 0),
          extrasNoBall: remaining.filter((b) => b.extraType === "NO_BALL").reduce((s, b) => s + b.extraRuns, 0),
          extrasByes: remaining.filter((b) => b.extraType === "BYE").reduce((s, b) => s + b.extraRuns, 0),
          extrasLegByes: remaining.filter((b) => b.extraType === "LEG_BYE").reduce((s, b) => s + b.extraRuns, 0),
          extrasPenalty: remaining.filter((b) => b.extraType === "PENALTY").reduce((s, b) => s + b.extraRuns, 0),
          isCompleted: false,
        },
      });

      await prisma.match.update({
        where: { id: matchId },
        data: {
          status: "LIVE",
          strikerId: lastBall.strikerId,
          nonStrikerId: lastBall.nonStrikerId,
          currentBowlerId: lastBall.bowlerId,
          winnerTeamId: null,
          resultSummary: "",
        },
      });

      await recordActivity({
        memberId: actor?.id ?? null,
        memberTag: actorTag,
        memberName: actorName,
        module: "SCORING",
        action: `Undid Ball (${lastBall.commentary})`,
        topic: "match",
      });

      return NextResponse.json(await buildMatchPayload(matchId));
    }

    if (body.action === "start_second_innings") {
      const inn1 = await prisma.innings.findUnique({
        where: { matchId_inningsNumber: { matchId, inningsNumber: 1 } },
      });
      if (!inn1) return NextResponse.json({ error: "1st innings not found" }, { status: 400 });

      await prisma.innings.update({ where: { id: inn1.id }, data: { isCompleted: true } });

      await prisma.innings.upsert({
        where: { matchId_inningsNumber: { matchId, inningsNumber: 2 } },
        update: {
          battingTeamId: inn1.bowlingTeamId,
          bowlingTeamId: inn1.battingTeamId,
          targetRuns: inn1.totalRuns + 1,
        },
        create: {
          matchId,
          inningsNumber: 2,
          battingTeamId: inn1.bowlingTeamId,
          bowlingTeamId: inn1.battingTeamId,
          targetRuns: inn1.totalRuns + 1,
        },
      });

      await prisma.match.update({
        where: { id: matchId },
        data: {
          status: "LIVE",
          currentInnings: 2,
          battingTeamId: inn1.bowlingTeamId,
          bowlingTeamId: inn1.battingTeamId,
          strikerId: body.strikerId || null,
          nonStrikerId: body.nonStrikerId || null,
          currentBowlerId: body.bowlerId || null,
        },
      });

      await recordActivity({
        memberId: actor?.id ?? null,
        memberTag: actorTag,
        memberName: actorName,
        module: "SCORING",
        action: `Started 2nd Innings (Target: ${inn1.totalRuns + 1})`,
        details: match.title,
        topic: "match",
      });

      return NextResponse.json(await buildMatchPayload(matchId));
    }

    if (body.action === "complete_match") {
      await prisma.match.update({
        where: { id: matchId },
        data: {
          status: body.status || "COMPLETED",
          winnerTeamId: body.winnerTeamId ?? match.winnerTeamId,
          resultSummary: body.resultSummary ?? match.resultSummary,
          manOfTheMatchId: body.manOfTheMatchId ?? match.manOfTheMatchId,
        },
      });
      await recordActivity({
        memberId: actor?.id ?? null,
        memberTag: actorTag,
        memberName: actorName,
        module: "SCORING",
        action: `Finalized Match Result: ${body.resultSummary || match.title}`,
        topic: "match",
      });
      return NextResponse.json(await buildMatchPayload(matchId));
    }

    return NextResponse.json({ error: "Unknown match scoring action" }, { status: 400 });
  } catch (error) {
    console.error("Match scoring error:", error);
    return NextResponse.json({ error: "Match scoring action failed" }, { status: 500 });
  }
}
