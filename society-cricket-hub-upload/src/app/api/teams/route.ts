import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveMember } from "@/lib/auth";
import { recordActivity } from "@/lib/events";

export const dynamic = "force-dynamic";

export async function GET() {
  const teams = await prisma.team.findMany({
    include: {
      players: {
        include: { section: true },
        orderBy: [{ isCaptain: "desc" }, { soldPrice: "desc" }, { name: "asc" }],
      },
    },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json({ teams });
}

export async function POST(req: NextRequest) {
  try {
    const actor = await getActiveMember(req);
    const body = await req.json();
    const { name, shortName, color, ownerName, captainName, purseTotal, notes } = body;

    if (!name || !String(name).trim()) {
      return NextResponse.json({ error: "Team name is required" }, { status: 400 });
    }

    const cleanName = String(name).trim();
    const cleanShort = (shortName || cleanName.slice(0, 3)).toUpperCase().slice(0, 5);

    const team = await prisma.team.create({
      data: {
        name: cleanName,
        shortName: cleanShort,
        color: color || "#059669",
        ownerName: String(ownerName || "").trim(),
        captainName: String(captainName || "").trim(),
        purseTotal: Number(purseTotal ?? 10000),
        notes: String(notes || "").trim(),
      },
      include: { players: true },
    });

    await recordActivity({
      memberId: actor?.id ?? null,
      memberTag: actor?.tagCode ?? "ADMIN",
      memberName: actor?.name ?? "Organizer",
      module: "TEAM",
      action: `Added Team: ${team.name} (${team.shortName})`,
      details: `Purse ₹${team.purseTotal}`,
      topic: "team",
    });

    return NextResponse.json({ team }, { status: 201 });
  } catch (error) {
    console.error("Teams POST error:", error);
    return NextResponse.json({ error: "Failed to create team (name might already exist)" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await getActiveMember(req);
    const body = await req.json();

    if (body.action === "assign_player") {
      const { playerId, teamId, isCaptain, price } = body;
      const player = await prisma.playerEntry.findUnique({ where: { id: playerId } });
      if (!player) return NextResponse.json({ error: "Player not found" }, { status: 404 });

      // Refund old team if reassigning
      if (player.teamId && player.soldPrice) {
        await prisma.team.update({
          where: { id: player.teamId },
          data: { purseSpent: { decrement: player.soldPrice } },
        });
      }

      const assignedPrice = Number(price ?? 0);
      await prisma.playerEntry.update({
        where: { id: playerId },
        data: {
          teamId: teamId || null,
          isCaptain: Boolean(isCaptain),
          auctionStatus: teamId ? (isCaptain ? "RETAINED" : "SOLD") : "POOL",
          soldPrice: teamId ? assignedPrice : null,
        },
      });

      if (teamId && assignedPrice > 0) {
        await prisma.team.update({
          where: { id: teamId },
          data: { purseSpent: { increment: assignedPrice } },
        });
      }

      await recordActivity({
        memberId: actor?.id ?? null,
        memberTag: actor?.tagCode ?? "ADMIN",
        memberName: actor?.name ?? "Organizer",
        module: "TEAM",
        action: teamId ? `Assigned ${player.name} to Team` : `Released ${player.name} to Pool`,
        topic: "team",
      });
      return NextResponse.json({ ok: true });
    }

    const { teamId, name, shortName, color, ownerName, captainName, purseTotal, notes } = body;
    if (!teamId) return NextResponse.json({ error: "teamId required" }, { status: 400 });

    const updated = await prisma.team.update({
      where: { id: teamId },
      data: {
        ...(name ? { name: String(name).trim() } : {}),
        ...(shortName ? { shortName: String(shortName).toUpperCase().slice(0, 5) } : {}),
        ...(color ? { color } : {}),
        ...(ownerName !== undefined ? { ownerName } : {}),
        ...(captainName !== undefined ? { captainName } : {}),
        ...(purseTotal !== undefined ? { purseTotal: Number(purseTotal) } : {}),
        ...(notes !== undefined ? { notes } : {}),
      },
    });

    await recordActivity({
      memberId: actor?.id ?? null,
      memberTag: actor?.tagCode ?? "ADMIN",
      memberName: actor?.name ?? "Organizer",
      module: "TEAM",
      action: `Updated Team ${updated.name}`,
      topic: "team",
    });

    return NextResponse.json({ team: updated });
  } catch (error) {
    console.error("Teams PATCH error:", error);
    return NextResponse.json({ error: "Failed to update team" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const actor = await getActiveMember(req);
  const { searchParams } = new URL(req.url);
  const teamId = searchParams.get("teamId");
  if (!teamId) return NextResponse.json({ error: "teamId required" }, { status: 400 });

  await prisma.playerEntry.updateMany({
    where: { teamId },
    data: { teamId: null, auctionStatus: "POOL", soldPrice: null, isCaptain: false },
  });

  const deleted = await prisma.team.delete({ where: { id: teamId } });
  await recordActivity({
    memberId: actor?.id ?? null,
    memberTag: actor?.tagCode ?? "ADMIN",
    memberName: actor?.name ?? "Organizer",
    module: "TEAM",
    action: `Deleted Team ${deleted.name}`,
    topic: "team",
  });
  return NextResponse.json({ ok: true });
}
