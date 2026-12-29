import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveMember } from "@/lib/auth";
import { emitLiveEvent, recordActivity } from "@/lib/events";
import { calcMaxAllowedBid, getNextBidIncrement, parseRules } from "@/lib/rules";

export const dynamic = "force-dynamic";

interface BidLogItem {
  teamId: string;
  teamName: string;
  teamShort: string;
  amount: number;
  byTag: string;
  ts: number;
}

export async function GET() {
  const [state, config, teams, players, sections] = await Promise.all([
    prisma.auctionState.upsert({
      where: { id: "live" },
      update: {},
      create: { id: "live" },
    }),
    prisma.tournamentConfig.findUnique({ where: { id: "default" } }),
    prisma.team.findMany({
      include: { players: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.playerEntry.findMany({
      include: { section: true, team: true },
      orderBy: [{ sectionId: "asc" }, { name: "asc" }],
    }),
    prisma.section.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);

  const rules = parseRules(config?.rulesJson);
  const minBasePrice = Math.min(100, ...sections.map((s) => s.defaultBasePrice));
  const currentPlayer = state.currentPlayerId
    ? players.find((p) => p.id === state.currentPlayerId) ?? null
    : null;

  const teamsWithBudget = teams.map((t) => {
    const remainingPurse = t.purseTotal - t.purseSpent;
    const maxBid = calcMaxAllowedBid({
      purseTotal: t.purseTotal,
      purseSpent: t.purseSpent,
      currentSquadSize: t.players.length,
      minSquad: rules.auctionMinSquad,
      minBasePrice,
    });
    return {
      ...t,
      remainingPurse,
      squadCount: t.players.length,
      maxAllowedBid: maxBid,
      isSquadFull: t.players.length >= rules.auctionMaxSquad,
    };
  });

  let bidHistory: BidLogItem[] = [];
  try {
    bidHistory = JSON.parse(state.bidHistoryJson || "[]");
  } catch {
    bidHistory = [];
  }

  return NextResponse.json({
    state: { ...state, bidHistory },
    rules,
    nextIncrement: getNextBidIncrement(state.currentBid, rules.auctionBidSlabs),
    currentPlayer,
    teams: teamsWithBudget,
    players,
    sections,
  });
}

export async function POST(req: NextRequest) {
  try {
    const actor = await getActiveMember(req);
    const actorTag = actor?.tagCode ?? "AUCTIONEER";
    const actorName = actor?.name ?? "Auctioneer";
    const body = await req.json();
    const { action } = body;

    const [state, config] = await Promise.all([
      prisma.auctionState.upsert({ where: { id: "live" }, update: {}, create: { id: "live" } }),
      prisma.tournamentConfig.findUnique({ where: { id: "default" } }),
    ]);
    const rules = parseRules(config?.rulesJson);

    if (action === "set_section") {
      await prisma.auctionState.update({
        where: { id: "live" },
        data: { activeSectionId: body.sectionId || null, updatedByTag: actorTag },
      });
      emitLiveEvent("auction");
      return NextResponse.json({ ok: true });
    }

    if (action === "set_status") {
      await prisma.auctionState.update({
        where: { id: "live" },
        data: { status: body.status, updatedByTag: actorTag },
      });
      await recordActivity({
        memberId: actor?.id ?? null,
        memberTag: actorTag,
        memberName: actorName,
        module: "AUCTION",
        action: `Auction Status: ${body.status}`,
        topic: "auction",
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "start_lot") {
      const { playerId, random, sectionId } = body as {
        playerId?: string;
        random?: boolean;
        sectionId?: string | null;
      };

      let targetPlayer = playerId
        ? await prisma.playerEntry.findUnique({ where: { id: playerId } })
        : null;

      if (!targetPlayer && random) {
        const candidates = await prisma.playerEntry.findMany({
          where: {
            auctionStatus: "POOL",
            ...(sectionId ? { sectionId } : {}),
          },
        });
        if (candidates.length === 0) {
          return NextResponse.json({ error: "No eligible players in pool for this filter" }, { status: 400 });
        }
        targetPlayer = candidates[Math.floor(Math.random() * candidates.length)];
      }

      if (!targetPlayer) {
        return NextResponse.json({ error: "No player found to put on the block" }, { status: 400 });
      }

      // Clear any stale ON_BLOCK
      await prisma.playerEntry.updateMany({
        where: { auctionStatus: "ON_BLOCK" },
        data: { auctionStatus: "POOL" },
      });

      await prisma.playerEntry.update({
        where: { id: targetPlayer.id },
        data: { auctionStatus: "ON_BLOCK" },
      });

      await prisma.auctionState.update({
        where: { id: "live" },
        data: {
          status: "LIVE",
          currentPlayerId: targetPlayer.id,
          currentBid: targetPlayer.basePrice,
          highestBidderTeamId: null,
          gavelCall: "OPEN",
          bidHistoryJson: "[]",
          updatedByTag: actorTag,
        },
      });

      await recordActivity({
        memberId: actor?.id ?? null,
        memberTag: actorTag,
        memberName: actorName,
        module: "AUCTION",
        action: `On the Block: ${targetPlayer.name} (${targetPlayer.playerCode})`,
        details: `Base Price ₹${targetPlayer.basePrice}`,
        topic: "auction",
      });

      return NextResponse.json({ player: targetPlayer });
    }

    if (action === "place_bid") {
      if (!state.currentPlayerId) {
        return NextResponse.json({ error: "No active player on the block" }, { status: 400 });
      }
      const { teamId, customAmount } = body as { teamId: string; customAmount?: number };
      const team = await prisma.team.findUnique({
        where: { id: teamId },
        include: { players: true },
      });
      if (!team) return NextResponse.json({ error: "Team not found" }, { status: 404 });

      if (team.players.length >= rules.auctionMaxSquad) {
        return NextResponse.json({ error: `${team.name} has already reached max squad size (${rules.auctionMaxSquad})` }, { status: 400 });
      }

      const bidHistory: BidLogItem[] = JSON.parse(state.bidHistoryJson || "[]");
      const nextAmount =
        typeof customAmount === "number" && customAmount > 0
          ? customAmount
          : bidHistory.length === 0 && !state.highestBidderTeamId
          ? state.currentBid
          : state.currentBid + getNextBidIncrement(state.currentBid, rules.auctionBidSlabs);

      if (bidHistory.length > 0 && nextAmount <= state.currentBid) {
        return NextResponse.json({ error: "Bid must exceed current highest bid" }, { status: 400 });
      }

      const sections = await prisma.section.findMany();
      const minBase = Math.min(100, ...sections.map((s) => s.defaultBasePrice));
      const maxAllowed = calcMaxAllowedBid({
        purseTotal: team.purseTotal,
        purseSpent: team.purseSpent,
        currentSquadSize: team.players.length,
        minSquad: rules.auctionMinSquad,
        minBasePrice: minBase,
      });

      if (nextAmount > maxAllowed) {
        return NextResponse.json(
          {
            error: `Purse Guardrail: ${team.name} max safe bid is ₹${maxAllowed} (must keep purse for ${Math.max(0, rules.auctionMinSquad - team.players.length - 1)} remaining min slots)`,
          },
          { status: 400 }
        );
      }

      const newEntry: BidLogItem = {
        teamId: team.id,
        teamName: team.name,
        teamShort: team.shortName,
        amount: nextAmount,
        byTag: actorTag,
        ts: Date.now(),
      };
      const updatedHistory = [newEntry, ...bidHistory].slice(0, 30);

      await prisma.auctionState.update({
        where: { id: "live" },
        data: {
          currentBid: nextAmount,
          highestBidderTeamId: team.id,
          gavelCall: "OPEN",
          bidHistoryJson: JSON.stringify(updatedHistory),
          updatedByTag: actorTag,
        },
      });

      emitLiveEvent("auction");
      return NextResponse.json({ currentBid: nextAmount, teamName: team.name });
    }

    if (action === "undo_bid") {
      const bidHistory: BidLogItem[] = JSON.parse(state.bidHistoryJson || "[]");
      if (bidHistory.length === 0) {
        return NextResponse.json({ error: "No bid to undo" }, { status: 400 });
      }
      const [, ...rest] = bidHistory;
      const player = state.currentPlayerId
        ? await prisma.playerEntry.findUnique({ where: { id: state.currentPlayerId } })
        : null;
      const prevTop = rest[0] ?? null;

      await prisma.auctionState.update({
        where: { id: "live" },
        data: {
          currentBid: prevTop ? prevTop.amount : player?.basePrice ?? 100,
          highestBidderTeamId: prevTop ? prevTop.teamId : null,
          gavelCall: "OPEN",
          bidHistoryJson: JSON.stringify(rest),
          updatedByTag: actorTag,
        },
      });
      emitLiveEvent("auction");
      return NextResponse.json({ ok: true });
    }

    if (action === "set_gavel") {
      await prisma.auctionState.update({
        where: { id: "live" },
        data: { gavelCall: body.gavelCall, updatedByTag: actorTag },
      });
      emitLiveEvent("auction");
      return NextResponse.json({ ok: true });
    }

    if (action === "mark_sold") {
      if (!state.currentPlayerId || !state.highestBidderTeamId) {
        return NextResponse.json({ error: "Need an active player and a highest bidder to mark SOLD" }, { status: 400 });
      }

      const [player, team] = await Promise.all([
        prisma.playerEntry.findUnique({ where: { id: state.currentPlayerId } }),
        prisma.team.findUnique({ where: { id: state.highestBidderTeamId } }),
      ]);

      if (!player || !team) return NextResponse.json({ error: "Invalid player or team" }, { status: 404 });

      await prisma.playerEntry.update({
        where: { id: player.id },
        data: {
          teamId: team.id,
          soldPrice: state.currentBid,
          auctionStatus: "SOLD",
        },
      });

      await prisma.team.update({
        where: { id: team.id },
        data: { purseSpent: { increment: state.currentBid } },
      });

      await prisma.auctionState.update({
        where: { id: "live" },
        data: {
          gavelCall: "SOLD",
          updatedByTag: actorTag,
        },
      });

      await recordActivity({
        memberId: actor?.id ?? null,
        memberTag: actorTag,
        memberName: actorName,
        module: "AUCTION",
        action: `SOLD: ${player.name} → ${team.shortName} for ₹${state.currentBid}`,
        details: `${team.name} (${player.playerCode})`,
        topic: "auction",
      });
      emitLiveEvent("team");
      return NextResponse.json({ ok: true });
    }

    if (action === "mark_unsold") {
      if (!state.currentPlayerId) {
        return NextResponse.json({ error: "No active player on block" }, { status: 400 });
      }
      const player = await prisma.playerEntry.update({
        where: { id: state.currentPlayerId },
        data: { auctionStatus: "UNSOLD", teamId: null, soldPrice: null },
      });

      await prisma.auctionState.update({
        where: { id: "live" },
        data: {
          gavelCall: "UNSOLD",
          highestBidderTeamId: null,
          updatedByTag: actorTag,
        },
      });

      await recordActivity({
        memberId: actor?.id ?? null,
        memberTag: actorTag,
        memberName: actorName,
        module: "AUCTION",
        action: `UNSOLD: ${player.name} (${player.playerCode})`,
        topic: "auction",
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "reset_unsold_round") {
      const res = await prisma.playerEntry.updateMany({
        where: { auctionStatus: "UNSOLD" },
        data: { auctionStatus: "POOL" },
      });
      await prisma.auctionState.update({
        where: { id: "live" },
        data: {
          roundNumber: { increment: 1 },
          currentPlayerId: null,
          currentBid: 0,
          highestBidderTeamId: null,
          gavelCall: "OPEN",
          bidHistoryJson: "[]",
          updatedByTag: actorTag,
        },
      });
      await recordActivity({
        memberId: actor?.id ?? null,
        memberTag: actorTag,
        memberName: actorName,
        module: "AUCTION",
        action: `Started Re-Auction Round (${res.count} Unsold Players Returned to Pool)`,
        topic: "auction",
      });
      return NextResponse.json({ count: res.count });
    }

    return NextResponse.json({ error: "Unknown auction action" }, { status: 400 });
  } catch (error) {
    console.error("Auction POST error:", error);
    return NextResponse.json({ error: "Auction action failed" }, { status: 500 });
  }
}
