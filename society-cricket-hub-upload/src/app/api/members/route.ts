import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveMember } from "@/lib/auth";
import { emitLiveEvent, recordActivity } from "@/lib/events";

export const dynamic = "force-dynamic";

const TAG_COLORS = ["#059669", "#2563eb", "#7c3aed", "#d97706", "#db2777", "#0891b2", "#dc2626", "#4f46e5"];

export async function GET() {
  const members = await prisma.member.findMany({ orderBy: { tagCode: "asc" } });
  const now = Date.now();
  return NextResponse.json({
    members: members.map((m) => ({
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
    })),
  });
}

export async function POST(req: NextRequest) {
  try {
    const actor = await getActiveMember(req);
    const body = await req.json();
    const { name, role, pin, phone, customTag, color } = body as {
      name: string;
      role?: string;
      pin?: string;
      phone?: string;
      customTag?: string;
      color?: string;
    };

    if (!name || !name.trim()) {
      return NextResponse.json({ error: "Member name is required" }, { status: 400 });
    }

    const existingAll = await prisma.member.findMany({ select: { tagCode: true } });
    let tagCode = customTag?.trim().toUpperCase();

    if (!tagCode) {
      let maxNum = 0;
      for (const m of existingAll) {
        const match = m.tagCode.match(/M-(\d+)/);
        if (match) {
          maxNum = Math.max(maxNum, parseInt(match[1], 10));
        }
      }
      tagCode = `M-${String(maxNum + 1).padStart(2, "0")}`;
    }

    const dup = existingAll.some((m) => m.tagCode === tagCode);
    if (dup) {
      return NextResponse.json({ error: `Tag ${tagCode} already exists` }, { status: 409 });
    }

    const assignedColor = color || TAG_COLORS[existingAll.length % TAG_COLORS.length];
    const cleanPin = (pin || String(1000 + ((existingAll.length + 1) * 111) % 8999)).trim();

    const created = await prisma.member.create({
      data: {
        name: name.trim(),
        tagCode,
        role: (role || "COORDINATOR").toUpperCase(),
        pin: cleanPin,
        phone: (phone || "").trim(),
        color: assignedColor,
        isActive: true,
        lastSeenAt: new Date(),
      },
    });

    await recordActivity({
      memberId: actor?.id ?? created.id,
      memberTag: actor?.tagCode ?? created.tagCode,
      memberName: actor?.name ?? created.name,
      module: "MEMBER",
      action: "Added Member & Generated Tag",
      details: `${created.tagCode} • ${created.name} (${created.role})`,
      topic: "member",
    });

    return NextResponse.json({ member: created }, { status: 201 });
  } catch (error) {
    console.error("Create member error:", error);
    return NextResponse.json({ error: "Failed to create member" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await getActiveMember(req);
    const body = await req.json();
    const { action, memberId, currentView, tagCode, role, isActive, pin, name, phone, color } = body as {
      action?: "heartbeat" | "update";
      memberId?: string;
      currentView?: string;
      tagCode?: string;
      role?: string;
      isActive?: boolean;
      pin?: string;
      name?: string;
      phone?: string;
      color?: string;
    };

    if (action === "heartbeat") {
      if (!actor) return NextResponse.json({ ok: true });
      await prisma.member.update({
        where: { id: actor.id },
        data: {
          lastSeenAt: new Date(),
          ...(currentView ? { currentView } : {}),
        },
      });
      emitLiveEvent("presence");
      return NextResponse.json({ ok: true });
    }

    if (!memberId) {
      return NextResponse.json({ error: "memberId is required" }, { status: 400 });
    }

    let nextTag: string | undefined;
    if (tagCode && tagCode.trim()) {
      nextTag = tagCode.trim().toUpperCase();
      const conflict = await prisma.member.findFirst({
        where: { tagCode: nextTag, NOT: { id: memberId } },
      });
      if (conflict) {
        return NextResponse.json({ error: `Tag ${nextTag} is already used by ${conflict.name}` }, { status: 409 });
      }
    }

    const updated = await prisma.member.update({
      where: { id: memberId },
      data: {
        ...(nextTag ? { tagCode: nextTag } : {}),
        ...(name ? { name: name.trim() } : {}),
        ...(role ? { role: role.toUpperCase() } : {}),
        ...(typeof isActive === "boolean" ? { isActive } : {}),
        ...(pin && pin.trim() ? { pin: pin.trim() } : {}),
        ...(typeof phone === "string" ? { phone: phone.trim() } : {}),
        ...(color ? { color } : {}),
      },
    });

    await recordActivity({
      memberId: actor?.id ?? null,
      memberTag: actor?.tagCode ?? "SYSTEM",
      memberName: actor?.name ?? "System",
      module: "MEMBER",
      action: "Updated Member Profile",
      details: `${updated.tagCode} • ${updated.name} (${updated.role})`,
      topic: "member",
    });

    return NextResponse.json({ member: updated });
  } catch (error) {
    console.error("Update member error:", error);
    return NextResponse.json({ error: "Failed to update member" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const actor = await getActiveMember(req);
    const { searchParams } = new URL(req.url);
    const memberId = searchParams.get("memberId");
    if (!memberId) {
      return NextResponse.json({ error: "memberId required" }, { status: 400 });
    }
    if (actor && actor.id === memberId) {
      return NextResponse.json({ error: "Cannot delete the currently logged-in member" }, { status: 400 });
    }
    const total = await prisma.member.count();
    if (total <= 1) {
      return NextResponse.json({ error: "At least one member must remain" }, { status: 400 });
    }

    const deleted = await prisma.member.delete({ where: { id: memberId } });
    await recordActivity({
      memberId: actor?.id ?? null,
      memberTag: actor?.tagCode ?? "SYSTEM",
      memberName: actor?.name ?? "System",
      module: "MEMBER",
      action: "Removed Member Tag",
      details: `${deleted.tagCode} • ${deleted.name}`,
      topic: "member",
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Delete member error:", error);
    return NextResponse.json({ error: "Failed to delete member" }, { status: 500 });
  }
}
