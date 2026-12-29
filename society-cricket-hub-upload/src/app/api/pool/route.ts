import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveMember } from "@/lib/auth";
import { recordActivity } from "@/lib/events";

export const dynamic = "force-dynamic";

export async function GET() {
  const [sections, players] = await Promise.all([
    prisma.section.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.playerEntry.findMany({
      include: { section: true, team: true },
      orderBy: [{ wing: "asc" }, { name: "asc" }],
    }),
  ]);
  return NextResponse.json({ sections, players });
}

export async function POST(req: NextRequest) {
  try {
    const actor = await getActiveMember(req);
    const body = await req.json();

    if (body.action === "assign_section") {
      const { playerIds, sectionId, updateBasePrice } = body as {
        playerIds: string[];
        sectionId: string | null;
        updateBasePrice?: boolean;
      };
      let defaultBasePrice = 100;
      let secName = "Ungrouped Pool";
      if (sectionId) {
        const sec = await prisma.section.findUnique({ where: { id: sectionId } });
        if (sec) {
          defaultBasePrice = sec.defaultBasePrice;
          secName = sec.name;
        }
      }

      await prisma.playerEntry.updateMany({
        where: { id: { in: playerIds } },
        data: {
          sectionId: sectionId || null,
          ...(updateBasePrice && sectionId ? { basePrice: defaultBasePrice } : {}),
        },
      });

      await recordActivity({
        memberId: actor?.id ?? null,
        memberTag: actor?.tagCode ?? "ADMIN",
        memberName: actor?.name ?? "Organizer",
        module: "POOL",
        action: `Grouped ${playerIds.length} Players into ${secName}`,
        topic: "pool",
      });

      return NextResponse.json({ updated: playerIds.length });
    }

    // Create section
    const { name, description, defaultBasePrice, color } = body;
    if (!name || !String(name).trim()) {
      return NextResponse.json({ error: "Section name required" }, { status: 400 });
    }

    const count = await prisma.section.count();
    const section = await prisma.section.create({
      data: {
        name: String(name).trim(),
        description: String(description || "").trim(),
        defaultBasePrice: Number(defaultBasePrice ?? 100),
        color: color || "#2563eb",
        sortOrder: count + 1,
      },
    });

    await recordActivity({
      memberId: actor?.id ?? null,
      memberTag: actor?.tagCode ?? "ADMIN",
      memberName: actor?.name ?? "Organizer",
      module: "POOL",
      action: `Created Pool Section: ${section.name}`,
      details: `Base Price ₹${section.defaultBasePrice}`,
      topic: "pool",
    });

    return NextResponse.json({ section }, { status: 201 });
  } catch (error) {
    console.error("Pool POST error:", error);
    return NextResponse.json({ error: "Failed to update pool/section" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const actor = await getActiveMember(req);
  const { searchParams } = new URL(req.url);
  const sectionId = searchParams.get("sectionId");
  if (!sectionId) return NextResponse.json({ error: "sectionId required" }, { status: 400 });

  await prisma.playerEntry.updateMany({ where: { sectionId }, data: { sectionId: null } });
  const deleted = await prisma.section.delete({ where: { id: sectionId } });

  await recordActivity({
    memberId: actor?.id ?? null,
    memberTag: actor?.tagCode ?? "ADMIN",
    memberName: actor?.name ?? "Organizer",
    module: "POOL",
    action: `Removed Section: ${deleted.name}`,
    topic: "pool",
  });

  return NextResponse.json({ ok: true });
}
