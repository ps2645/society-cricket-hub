import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveMember } from "@/lib/auth";
import { recordActivity } from "@/lib/events";

export const dynamic = "force-dynamic";

export async function GET() {
  const [flats, players, sections, members] = await Promise.all([
    prisma.flatUnit.findMany({ orderBy: [{ wing: "asc" }, { floor: "asc" }, { flatNo: "asc" }] }),
    prisma.playerEntry.findMany({
      include: { section: true, team: true },
      orderBy: [{ createdAt: "desc" }],
    }),
    prisma.section.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.member.findMany({ orderBy: { tagCode: "asc" } }),
  ]);

  let totalExpected = 0;
  let onlineCollected = 0;
  let cashCollected = 0;
  let cashHandedOver = 0;
  let cashHeldByCollectors = 0;
  let pendingAmount = 0;

  const collectorMap = new Map<
    string,
    { tag: string; name: string; cashCollected: number; cashHandedOver: number; cashInHand: number; onlineCollected: number; entriesCount: number }
  >();

  for (const m of members) {
    collectorMap.set(m.tagCode, {
      tag: m.tagCode,
      name: m.name,
      cashCollected: 0,
      cashHandedOver: 0,
      cashInHand: 0,
      onlineCollected: 0,
      entriesCount: 0,
    });
  }

  for (const p of players) {
    if (p.paymentStatus !== "WAIVED") {
      totalExpected += p.feeAmount;
    }
    if (p.paymentStatus === "PAID") {
      const collectorKey = p.collectedByTag || "UNASSIGNED";
      if (!collectorMap.has(collectorKey)) {
        collectorMap.set(collectorKey, {
          tag: collectorKey,
          name: collectorKey,
          cashCollected: 0,
          cashHandedOver: 0,
          cashInHand: 0,
          onlineCollected: 0,
          entriesCount: 0,
        });
      }
      const stat = collectorMap.get(collectorKey)!;
      stat.entriesCount += 1;

      if (p.paymentMode === "ONLINE") {
        onlineCollected += p.feeAmount;
        stat.onlineCollected += p.feeAmount;
      } else if (p.paymentMode === "CASH") {
        cashCollected += p.feeAmount;
        stat.cashCollected += p.feeAmount;
        if (p.cashHandedOver) {
          cashHandedOver += p.feeAmount;
          stat.cashHandedOver += p.feeAmount;
        } else {
          cashHeldByCollectors += p.feeAmount;
          stat.cashInHand += p.feeAmount;
        }
      }
    } else if (p.paymentStatus === "PENDING") {
      pendingAmount += p.feeAmount;
    }
  }

  return NextResponse.json({
    flats,
    players,
    sections,
    summary: {
      totalEntries: players.length,
      paidCount: players.filter((p) => p.paymentStatus === "PAID").length,
      pendingCount: players.filter((p) => p.paymentStatus === "PENDING").length,
      totalExpected,
      onlineCollected,
      cashCollected,
      cashHandedOver,
      cashHeldByCollectors,
      pendingAmount,
      totalCollected: onlineCollected + cashCollected,
      collectorBreakdown: Array.from(collectorMap.values()).filter((c) => c.entriesCount > 0 || c.tag !== "UNASSIGNED"),
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const actor = await getActiveMember(req);
    const body = await req.json();

    if (body.action === "generate_flats") {
      const { wings, floors, unitsPerFloor } = body as { wings: string[]; floors: number; unitsPerFloor: number };
      const createdKeys: string[] = [];
      for (const wing of wings) {
        for (let f = 1; f <= floors; f++) {
          for (let u = 1; u <= unitsPerFloor; u++) {
            const flatNo = `${f}${String(u).padStart(2, "0")}`;
            const uniqueKey = `${wing}-${flatNo}`;
            await prisma.flatUnit.upsert({
              where: { uniqueKey },
              update: {},
              create: {
                wing,
                floor: f,
                flatNo,
                uniqueKey,
                visitStatus: "NOT_VISITED",
                updatedByTag: actor?.tagCode ?? "",
              },
            });
            createdKeys.push(uniqueKey);
          }
        }
      }

      await recordActivity({
        memberId: actor?.id ?? null,
        memberTag: actor?.tagCode ?? "SYSTEM",
        memberName: actor?.name ?? "Organizer",
        module: "COLLECTION",
        action: "Generated Flat Matrix",
        details: `${createdKeys.length} flats across wings ${wings.join(", ")}`,
        topic: "collection",
      });
      return NextResponse.json({ count: createdKeys.length });
    }

    if (body.action === "update_flat") {
      const { flatId, visitStatus, notes } = body as { flatId: string; visitStatus: string; notes?: string };
      const flat = await prisma.flatUnit.update({
        where: { id: flatId },
        data: {
          visitStatus,
          ...(notes !== undefined ? { notes } : {}),
          updatedByTag: actor?.tagCode ?? "VIEWER",
        },
      });
      await recordActivity({
        memberId: actor?.id ?? null,
        memberTag: actor?.tagCode ?? "VIEWER",
        memberName: actor?.name ?? "Volunteer",
        module: "COLLECTION",
        action: `Marked Flat ${flat.uniqueKey} as ${visitStatus}`,
        details: notes || "",
        topic: "collection",
      });
      return NextResponse.json({ flat });
    }

    // Create Player Entry
    const count = await prisma.playerEntry.count();
    const playerCode = `P-${String(count + 1).padStart(3, "0")}`;
    const feeAmount = Number(body.feeAmount ?? 500);
    const paymentStatus = (body.paymentStatus || "PENDING").toUpperCase();
    const paymentMode = paymentStatus === "PAID" ? (body.paymentMode || "CASH").toUpperCase() : "NONE";
    const wing = String(body.wing || "A").toUpperCase();
    const flatNo = String(body.flatNo || "").trim();

    let basePrice = Number(body.basePrice ?? 100);
    if (body.sectionId && !body.basePrice) {
      const sec = await prisma.section.findUnique({ where: { id: body.sectionId } });
      if (sec) basePrice = sec.defaultBasePrice;
    }

    const player = await prisma.playerEntry.create({
      data: {
        playerCode,
        name: String(body.name || "").trim(),
        phone: String(body.phone || "").trim(),
        wing,
        flatNo,
        age: body.age ? Number(body.age) : null,
        role: body.role || "ALL_ROUNDER",
        battingStyle: body.battingStyle || "Right-Hand",
        bowlingStyle: body.bowlingStyle || "Right-Arm Medium",
        jerseySize: body.jerseySize || "L",
        jerseyNumber: String(body.jerseyNumber || ""),
        availability: body.availability || "BOTH",
        sectionId: body.sectionId || null,
        feeAmount,
        paymentStatus,
        paymentMode,
        transactionRef: String(body.transactionRef || "").trim(),
        collectedByMemberId: paymentStatus === "PAID" ? (body.collectedByMemberId || actor?.id || null) : null,
        collectedByTag: paymentStatus === "PAID" ? (body.collectedByTag || actor?.tagCode || "SELF") : "",
        collectedAt: paymentStatus === "PAID" ? new Date() : null,
        cashHandedOver: paymentMode === "ONLINE",
        basePrice,
      },
      include: { section: true, team: true },
    });

    if (flatNo) {
      const uniqueKey = `${wing}-${flatNo}`;
      await prisma.flatUnit.upsert({
        where: { uniqueKey },
        update: { visitStatus: "REGISTERED", updatedByTag: actor?.tagCode ?? "SELF" },
        create: {
          wing,
          floor: parseInt(flatNo.charAt(0), 10) || 1,
          flatNo,
          uniqueKey,
          visitStatus: "REGISTERED",
          updatedByTag: actor?.tagCode ?? "SELF",
        },
      });
    }

    if (paymentStatus === "PAID" && feeAmount > 0) {
      await prisma.financialTransaction.create({
        data: {
          type: "INCOME",
          category: "ENTRY_FEE",
          title: `Entry Fee: ${player.name} (${wing}-${flatNo || "?"})`,
          amount: feeAmount,
          mode: paymentMode === "ONLINE" ? "ONLINE" : "CASH",
          reference: player.transactionRef,
          relatedMemberId: player.collectedByMemberId,
          relatedMemberTag: player.collectedByTag,
          recordedByTag: actor?.tagCode ?? "SELF",
        },
      });
    }

    await recordActivity({
      memberId: actor?.id ?? null,
      memberTag: actor?.tagCode ?? "RESIDENT",
      memberName: actor?.name ?? "Self Registration",
      module: "COLLECTION",
      action: `Registered ${player.name} (${player.playerCode})`,
      details: `${wing}-${flatNo || "?"} • ${paymentStatus}${paymentStatus === "PAID" ? ` via ${paymentMode} ₹${feeAmount}` : ""}`,
      topic: "collection",
    });

    return NextResponse.json({ player }, { status: 201 });
  } catch (error) {
    console.error("Collection POST error:", error);
    return NextResponse.json({ error: "Failed to save collection entry" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await getActiveMember(req);
    const body = await req.json();

    if (body.action === "handover_cash") {
      const { collectorTag } = body as { collectorTag: string };
      const pendingCashEntries = await prisma.playerEntry.findMany({
        where: {
          collectedByTag: collectorTag,
          paymentStatus: "PAID",
          paymentMode: "CASH",
          cashHandedOver: false,
        },
      });
      const total = pendingCashEntries.reduce((sum, p) => sum + p.feeAmount, 0);
      await prisma.playerEntry.updateMany({
        where: {
          collectedByTag: collectorTag,
          paymentStatus: "PAID",
          paymentMode: "CASH",
          cashHandedOver: false,
        },
        data: { cashHandedOver: true, cashHandedOverAt: new Date() },
      });

      if (total > 0) {
        await prisma.financialTransaction.create({
          data: {
            type: "SETTLEMENT",
            category: "CASH_HANDOVER",
            title: `Cash Handover from ${collectorTag} to Treasurer`,
            amount: total,
            mode: "CASH",
            relatedMemberTag: collectorTag,
            recordedByTag: actor?.tagCode ?? "TREASURER",
          },
        });
      }

      await recordActivity({
        memberId: actor?.id ?? null,
        memberTag: actor?.tagCode ?? "TREASURER",
        memberName: actor?.name ?? "Treasurer",
        module: "FINANCE",
        action: `Settled ₹${total} Cash Handover from ${collectorTag}`,
        details: `${pendingCashEntries.length} cash entries marked handed over`,
        topic: "collection",
      });

      return NextResponse.json({ settledAmount: total, count: pendingCashEntries.length });
    }

    const { playerId, ...updates } = body;
    if (!playerId) {
      return NextResponse.json({ error: "playerId required" }, { status: 400 });
    }

    const existing = await prisma.playerEntry.findUnique({ where: { id: playerId } });
    if (!existing) {
      return NextResponse.json({ error: "Player not found" }, { status: 404 });
    }

    const becomingPaid = existing.paymentStatus !== "PAID" && updates.paymentStatus === "PAID";
    const nextMode = becomingPaid ? (updates.paymentMode || "CASH") : updates.paymentMode ?? existing.paymentMode;

    const updated = await prisma.playerEntry.update({
      where: { id: playerId },
      data: {
        ...(updates.name !== undefined ? { name: updates.name } : {}),
        ...(updates.phone !== undefined ? { phone: updates.phone } : {}),
        ...(updates.wing !== undefined ? { wing: updates.wing } : {}),
        ...(updates.flatNo !== undefined ? { flatNo: updates.flatNo } : {}),
        ...(updates.role !== undefined ? { role: updates.role } : {}),
        ...(updates.jerseySize !== undefined ? { jerseySize: updates.jerseySize } : {}),
        ...(updates.availability !== undefined ? { availability: updates.availability } : {}),
        ...(updates.sectionId !== undefined ? { sectionId: updates.sectionId || null } : {}),
        ...(updates.basePrice !== undefined ? { basePrice: Number(updates.basePrice) } : {}),
        ...(updates.feeAmount !== undefined ? { feeAmount: Number(updates.feeAmount) } : {}),
        ...(updates.paymentStatus !== undefined ? { paymentStatus: updates.paymentStatus } : {}),
        ...(updates.paymentMode !== undefined ? { paymentMode: updates.paymentMode } : {}),
        ...(updates.transactionRef !== undefined ? { transactionRef: updates.transactionRef } : {}),
        ...(becomingPaid
          ? {
              collectedByMemberId: actor?.id ?? null,
              collectedByTag: updates.collectedByTag || actor?.tagCode || "ADMIN",
              collectedAt: new Date(),
              cashHandedOver: nextMode === "ONLINE",
            }
          : {}),
      },
      include: { section: true, team: true },
    });

    if (becomingPaid && updated.feeAmount > 0) {
      await prisma.financialTransaction.create({
        data: {
          type: "INCOME",
          category: "ENTRY_FEE",
          title: `Entry Fee: ${updated.name} (${updated.wing}-${updated.flatNo || "?"})`,
          amount: updated.feeAmount,
          mode: nextMode === "ONLINE" ? "ONLINE" : "CASH",
          reference: updated.transactionRef,
          relatedMemberTag: updated.collectedByTag,
          recordedByTag: actor?.tagCode ?? "ADMIN",
        },
      });
    }

    await recordActivity({
      memberId: actor?.id ?? null,
      memberTag: actor?.tagCode ?? "ADMIN",
      memberName: actor?.name ?? "Member",
      module: "COLLECTION",
      action: `Updated Player ${updated.name} (${updated.playerCode})`,
      details: becomingPaid ? `Marked PAID (${nextMode} ₹${updated.feeAmount})` : "Details updated",
      topic: "collection",
    });

    return NextResponse.json({ player: updated });
  } catch (error) {
    console.error("Collection PATCH error:", error);
    return NextResponse.json({ error: "Failed to update entry" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const actor = await getActiveMember(req);
  const { searchParams } = new URL(req.url);
  const playerId = searchParams.get("playerId");
  if (!playerId) return NextResponse.json({ error: "playerId required" }, { status: 400 });

  const player = await prisma.playerEntry.delete({ where: { id: playerId } });
  await recordActivity({
    memberId: actor?.id ?? null,
    memberTag: actor?.tagCode ?? "ADMIN",
    memberName: actor?.name ?? "Admin",
    module: "COLLECTION",
    action: `Removed Entry ${player.name}`,
    details: player.playerCode,
    topic: "collection",
  });
  return NextResponse.json({ ok: true });
}
